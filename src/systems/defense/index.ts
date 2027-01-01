/** System 19: `02-systems/19-defense-and-traps.md`. */
import { C } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext, type WorldLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { callOffUnclaimed, type JobSink, type JobsReader } from '@systems/jobs';
import { updatePlate } from './plates';
import { PLATE_RESET_TICKS } from '@systems/buildings/constants';
import type { DefenseReader } from './reader';
import { retreatTile } from './retreat';
import { fireLineTiles } from './fire-line';
import { FIRE_LINE_REFRESH_TICKS } from './constants';
import type { DefenseStateV1, PlateRecord, TrapKind, TrapRecord } from './state';
import { triggerTrap } from './traps';
import { blastTrapHazards, blastTrapLoad, fireBlastTrap } from './blast-trap';
import { spottedBySentry } from '@systems/threats/ai';
import { SPOT_RADIUS_DOG } from '@systems/threats/constants';

export type { DefenseReader } from './reader';
export type { TrapKind, TrapMode } from './state';
export * from './constants';

/** `11` § Standing orders: "`autoRearmTraps` (19)". */
const AUTO_REARM = 'autoRearmTraps';
const TRAP_KINDS: readonly TrapKind[] = ['stone_fall', 'spike', 'cage', 'weapon', 'blast'];

export class DefenseSystem extends BaseSystem<DefenseStateV1> {
  readonly id = '19';
  readonly order = 19;
  override readonly subscribes: readonly EventType[] = ['EntitiesMoved', 'BuildingCompleted', 'BuildingRemoved', 'BuildingStateChanged', 'FluidsChanged', 'JobCompleted', 'AlertChanged', 'CreatureDied', 'MechanismToggled'];
  override readonly ownsCommands: readonly CommandType[] = ['SetTrapMode', 'PullLever'];
  readonly traps = new Map<EntityId, TrapRecord>();
  readonly trapTiles = new Map<TileIndex, EntityId>();
  readonly plates = new Map<EntityId, PlateRecord>();
  readonly chains = new Map<EntityId, EntityId>();
  /** The tile each sheltering civilian keeps while the `hearth` alert lasts (§ Hearth alert retreat). */
  readonly retreats = new Map<EntityId, TileIndex>();
  /** § Hearth alert retreat, the line of fire: the tiles hostile shooters can shoot into, at the last look. */
  private fireTiles: TileIndex[] = [];
  private readonly fireSet = new Set<TileIndex>();
  /** Those of them under heavy fire (more than `RESCUE_MAX_SHOOTERS` shooters), at the last look. */
  private heavyTiles: TileIndex[] = [];
  private readonly heavySet = new Set<TileIndex>();
  /** Those of them on the ground a great beast let be keeps, at the last look. */
  private beastTiles: TileIndex[] = [];
  private readonly beastSet = new Set<TileIndex>();
  private world: WorldLike | null = null;
  private initCtx: InitContext | null = null;
  private rng: RngStream | null = null;

  override init(ctx: InitContext): void {
    this.world = ctx.world;
    this.initCtx = ctx;
    this.rng = ctx.rng;
    ctx.register.jobProducer({
      id: 'defense',
      produce: (tick) => this.produce(tick),
      onComplete: (job, tick) => this.completeJob(job as { key: string; target: { ref: number }; inputs: { delivered: EntityId[] }[] }, tick),
      // 11 § Standing orders: with the rearming off, the traps nobody has begun on stay as they are.
      onStandingOrder: (name, on) => { if (name === AUTO_REARM && !on) this.leaveTraps(ctx.world.services.jobs as unknown as JobSink); },
    });
    // A blast trap set off with no dry powder in it (§ Trap kinds) says so, ahead of the plain line.
    ctx.register.announcement('TrapTriggered', { severity: 'alert', stringKey: 'announce.blast_trap_dud', oneOf: { field: 'outcome', values: ['dud'] } });
    ctx.register.announcement('TrapTriggered', { severity: 'note', stringKey: 'announce.trap_triggered', category: 'combat' });
    ctx.register.announcement('TrapJammed', { severity: 'alert', stringKey: 'announce.trap_jammed' });
    ctx.register.announcement('TrapSpent', { severity: 'note', stringKey: 'announce.trap_spent' });
    ctx.register.announcement('LeverIdle', { severity: 'note', stringKey: 'announce.lever_idle.unlinked', oneOf: { field: 'linked', values: [false] } });
    ctx.register.announcement('LeverIdle', { severity: 'note', stringKey: 'announce.lever_idle' });
    ctx.register.announcement('CreatureCaged', { severity: 'alert', stringKey: 'announce.creature_caged' });
    ctx.register.inspector('building', { id: 'trap', order: 30 });
    ctx.register.inspector('building', { id: 'plate', order: 31 });
  }

  override reader(): DefenseReader {
    return {
      trapAt: (tile) => this.trapTiles.get(tile) ?? 0,
      trapState: (id) => this.traps.get(id)?.state ?? null,
      trapMode: (id) => this.traps.get(id)?.mode ?? null,
      trapArms: (id) => { const t = this.traps.get(id); return t?.kind === 'weapon' || t?.kind === 'spike' ? t.loaded.slice() : []; },
      trapLoadAt: (tile) => (this.world === null ? [] : blastTrapLoad({ world: this.world as TickContext['world'] }, this.traps.get(this.trapTiles.get(tile) ?? 0))),
      retreatTile: (id) => this.retreatOf(id),
      underFire: (tile) => this.fireSet.size > 0 && this.fireSet.has(tile),
      heavyFire: (tile) => this.heavySet.size > 0 && this.heavySet.has(tile),
      beastGround: (tile) => this.beastSet.size > 0 && this.beastSet.has(tile),
      fireLine: () => this.fireTiles,
      plateActive: (id) => this.plates.get(id)?.lastState ?? false,
      stationOf: (animalId) => this.world?.entities.get(animalId, C.Tame)?.assignedTo ?? 0,
    };
  }

  /**
   * The retreat tile of a dwarf: under a `hearth` alert the tile it was given at its first ask
   * (the alert's start for a civilian), kept while a hall stays out of reach and the dwarf reaches it.
   */
  private retreatOf(id: EntityId): TileIndex {
    const ctx = this.initCtx;
    if (ctx === null) return -1;
    const fire = this.fireSet.size === 0 ? undefined : (tile: TileIndex): boolean => this.fireSet.has(tile);
    if (ctx.world.fortress.alert !== 'hearth') return retreatTile(ctx, id, -1, fire);
    const kept = this.retreats.get(id) ?? -1;
    // The others' shelters, gathered once, at the first tile the search tests (thousands, in a crowded hall).
    let others: Set<TileIndex> | null = null;
    const taken = (at: TileIndex): boolean => {
      if (others === null) {
        others = new Set();
        for (const [other, shelter] of this.retreats) if (other !== id) others.add(shelter);
      }
      return others.has(at);
    };
    const tile = retreatTile(ctx, id, kept, fire, taken);
    if (tile !== kept) {
      if (tile >= 0) this.retreats.set(id, tile);
      else this.retreats.delete(id);
    }
    return tile;
  }

  private registerBuilding(id: EntityId, ctx: TickContext): void {
    const b = ctx.world.entities.get(id, C.Building);
    if (b?.state !== 'built') return;
    const row = ctx.registry.table<{ id: string; tags: readonly string[] }>('buildings').byIndex(b.type);
    const tag = row?.tags.find((candidate) => candidate.startsWith('trap:'));
    const kind = tag?.slice(5) as TrapKind | undefined;
    if (kind !== undefined && TRAP_KINDS.includes(kind)) {
      // A ruin's armed trap (14 § Wrecks) comes in `anyone`: no faction owns it.
      this.traps.set(id, { kind, mode: b.mode === 'all' || b.mode === 'anyone' ? b.mode : 'enemies', state: 'armed', loaded: ((b.settings['trapLoaded'] as EntityId[] | undefined) ?? []).slice() });
      for (const tile of b.footprint) this.trapTiles.set(tile, id);
    }
    if (row?.tags.includes('plate')) this.plates.set(id, { lastState: false, lastEdgeTick: -PLATE_RESET_TICKS });
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'AlertChanged') {
      if (event['to'] !== 'hearth') this.retreats.clear();
      return;
    }
    if (event.type === 'CreatureDied') { this.retreats.delete(event['id'] as EntityId); return; }
    if (event.type === 'BuildingCompleted') { this.registerBuilding(event['id'] as EntityId, ctx); return; }
    if (event.type === 'BuildingRemoved') {
      const id = event['id'] as EntityId;
      const tile = Array.from(this.trapTiles.entries()).find(([, trapId]) => trapId === id)?.[0] ?? -1;
      if (tile >= 0) for (const item of this.traps.get(id)?.loaded ?? []) ctx.world.services.items?.uninstall?.(item, tile);
      this.traps.delete(id);
      this.plates.delete(id);
      this.chains.delete(id);
      for (const [tile, trapId] of Array.from(this.trapTiles.entries())) if (trapId === id) this.trapTiles.delete(tile);
      return;
    }
    if (event.type === 'BuildingStateChanged' && event['state'] === 'extended') {
      const id = event['id'] as EntityId;
      const record = this.traps.get(id);
      const building = ctx.world.entities.get(id, C.Building);
      if (record?.kind === 'spike' && building !== undefined) {
        for (const creatureId of ctx.readers.entities.at(building.origin)) triggerTrap(ctx, id, creatureId, record);
      }
    }
    if (event.type === 'EntitiesMoved') {
      for (const move of (event['moves'] as [EntityId, TileIndex, TileIndex][])) {
        const [id, , to] = move;
        const trapId = this.trapTiles.get(to);
        const record = trapId === undefined ? undefined : this.traps.get(trapId);
        if (trapId !== undefined && record !== undefined) triggerTrap(ctx, trapId, id, record);
      }
    }
    if (event.type === 'MechanismToggled' && event['newState'] === 'fired') {
      // § Trap kinds, the blast trap: its lever or plate set it off (14 applied the link).
      const id = event['id'] as EntityId;
      const record = this.traps.get(id);
      if (record !== undefined) fireBlastTrap(ctx, id, record, 'trap');
      return;
    }
    if (event.type === 'JobCompleted' && event['jobType'] === 'pull_lever') {
      const id = event['target'];
      const b = typeof id === 'number' ? ctx.world.entities.get(id, C.Building) : undefined;
      if (b === undefined) return;
      // § Levers: a pull turns over what the lever is linked to, wherever the lever stood; with nothing
      // to turn, only the lever moves, and a pull that sets off no blast trap either says so.
      const turn = ctx.readers.of<BuildingsReader>('14').leverTurn(id as EntityId);
      const on = turn ?? !b.toggled;
      ctx.world.entities.add(id as EntityId, C.Building, { ...b, toggled: on });
      ctx.emit({ type: 'MechanismTriggered', sourceId: id, on });
      if (turn === null && !b.linkedIds.some((target) => this.traps.get(target)?.kind === 'blast' && this.traps.get(target)?.state === 'armed')) {
        ctx.emit({ type: 'LeverIdle', leverId: id, linked: b.linkedIds.length > 0, tile: b.origin });
      }
    }
    if (event.type === 'FluidsChanged') {
      for (const id of Array.from(this.plates.keys()).sort((a, b) => a - b)) updatePlate(ctx, id, this.plates.get(id) as PlateRecord);
    }
  }

  /** Whether a hostile shooter can shoot into a tile (the pathfinder's hook, 22 § Costs). */
  underFire(tile: TileIndex): boolean {
    return this.fireSet.size > 0 && this.fireSet.has(tile);
  }

  /** Whether any tile is in a hostile shooter's line of fire. */
  fireActive(): boolean {
    return this.fireSet.size > 0;
  }

  private setFireLine(tiles: readonly TileIndex[], heavy: readonly TileIndex[], beast: readonly TileIndex[]): void {
    this.beastTiles = beast.slice();
    this.beastSet.clear();
    for (const tile of beast) this.beastSet.add(tile);
    this.fireTiles = tiles.slice();
    this.fireSet.clear();
    for (const tile of tiles) this.fireSet.add(tile);
    this.heavyTiles = heavy.slice();
    this.heavySet.clear();
    for (const tile of heavy) this.heavySet.add(tile);
  }

  override tick(ctx: TickContext): void {
    if (ctx.tick % FIRE_LINE_REFRESH_TICKS === 0) {
      const fire = fireLineTiles(ctx);
      if (fire.tiles.length > 0 || this.fireSet.size > 0) this.setFireLine(fire.tiles, fire.heavy, fire.shunned);
    }
    for (const id of Array.from(this.plates.keys()).sort((a, b) => a - b)) updatePlate(ctx, id, this.plates.get(id) as PlateRecord);
    blastTrapHazards(ctx, this.traps);
    this.chains.clear();
    const buildings = ctx.readers.of<BuildingsReader>('14');
    for (const animalId of ctx.world.entities.with(C.Tame)) {
      const station = ctx.world.entities.get(animalId, C.Tame)?.assignedTo ?? 0;
      if (station !== 0 && buildings.get(station)?.state === 'built' && buildings.byTag('chain').includes(station)) {
        this.chains.set(station, animalId);
        const at = ctx.world.services.movement?.tileOf(animalId) ?? -1;
        if (at < 0) continue;
        for (const hostileId of ctx.world.entities.with(C.Hostile)) {
          const hostile = ctx.world.entities.get(hostileId, C.Hostile);
          const pos = ctx.world.entities.get(hostileId, C.Position);
          if (hostile?.stealthed !== true || pos === undefined || pos.z !== ctx.world.map.zOf(at)) continue;
          if (Math.max(Math.abs(pos.x - ctx.world.map.xOf(at)), Math.abs(pos.y - ctx.world.map.yOf(at))) <= SPOT_RADIUS_DOG && ctx.readers.pathing.lineOfSight(at, ctx.world.map.index(pos.x, pos.y, pos.z))) {
            // 18 § Stealth: as its bark does it, so a thief runs, an ambush is sprung and told of, and nobody else is called a thief.
            spottedBySentry(hostileId, ctx, animalId);
          }
        }
      }
    }
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    if (cmd.type === 'SetTrapMode') {
      const id = cmd['trapId'];
      const trap = typeof id === 'number' ? this.traps.get(id) : undefined;
      if (trap === undefined) return reject('not_found');
      if (cmd['mode'] !== 'enemies' && cmd['mode'] !== 'all') return reject('bad_setting');
      trap.mode = cmd['mode'];
      return OK;
    }
    if (cmd.type === 'PullLever') {
      const id = cmd['leverId'];
      const b = typeof id === 'number' ? ctx.readers.of<BuildingsReader>('14').get(id) : undefined;
      if (b === undefined) return reject('not_found');
      if (b.state !== 'built' || !ctx.readers.of<BuildingsReader>('14').byTag('lever').includes(id as number)) return reject('no_tag');
      ctx.jobs.create(`pull_lever:${id}:${ctx.tick}`, { type: 'pull_lever', target: { kind: 'building', ref: id as number }, workTile: 'adjacent', data: { anchorTile: b.origin } });
      return OK;
    }
    return reject('not_found');
  }

  /** The rearming of each trap that nobody is at is called off. */
  private leaveTraps(sink: JobSink): void {
    callOffUnclaimed(sink, Array.from(this.traps.keys()).sort((a, b) => a - b).map((id) => `rearm_trap:${id}`));
  }

  private produce(ctx: TickContext): void {
    const jobs = ctx.readers.of<JobsReader>('11');
    const auto = jobs.standingOrder(AUTO_REARM);
    // One that was given back since is called off too.
    if (!auto) this.leaveTraps(ctx.jobs as unknown as JobSink);
    const buildings = ctx.readers.of<BuildingsReader>('14');
    for (const id of Array.from(this.traps.keys()).sort((a, b) => a - b)) {
      const trap = this.traps.get(id) as TrapRecord;
      const b = buildings.get(id);
      // An old trap no one owns is not kept: no rearming and no cleaning until the fortress sets its mode.
      if (b === undefined || trap.mode === 'anyone') continue;
      if (trap.state === 'spent' && auto && !ctx.jobs.exists(`rearm_trap:${id}`)) {
        const row = ctx.registry.table<{ id: string; inputs: readonly { match: string }[] }>('buildings').byIndex(b.type);
        const types = buildings.inputTypes(row?.inputs[1]?.match ?? '');
        ctx.jobs.create(`rearm_trap:${id}`, { type: 'rearm_trap', target: { kind: 'building', ref: id }, workTile: 'adjacent',
          inputs: types.length > 0 ? [{ filter: { types, ...(trap.kind === 'cage' ? { unoccupied: true } : {}) }, count: 1 }] : [], data: { anchorTile: b.origin } });
      }
      if (trap.state === 'jammed' && !ctx.jobs.exists(`clean_trap:${id}`)) {
        ctx.jobs.create(`clean_trap:${id}`, { type: 'clean_trap', target: { kind: 'building', ref: id }, workTile: 'adjacent', data: { anchorTile: b.origin } });
      }
    }
  }

  private completeJob(job: { key: string; target: { ref: number }; inputs: { delivered: EntityId[] }[] }, ctx: TickContext): void {
    const id = job.target.ref;
    const trap = this.traps.get(id);
    if (trap === undefined) return;
    if (job.key.startsWith('rearm_trap:')) {
      const item = job.inputs[0]?.delivered[0];
      if (item === undefined) return;
      ctx.world.services.items?.install?.(item);
      trap.loaded = [item];
      trap.state = 'armed';
      ctx.emit({ type: 'TrapRearmed', trapId: id });
    } else if (job.key.startsWith('clean_trap:')) {
      const b = ctx.world.entities.get(id, C.Building);
      if (b === undefined) return;
      trap.state = 'armed';
    }
  }

  serialize(): DefenseStateV1 {
    return { stateVersion: 1,
      traps: Array.from(this.traps.entries()).sort((a, b) => a[0] - b[0]).map(([id, value]) => [id, { ...value, loaded: value.loaded.slice() }]),
      trapTiles: Array.from(this.trapTiles.entries()).sort((a, b) => a[0] - b[0]),
      plates: Array.from(this.plates.entries()).sort((a, b) => a[0] - b[0]).map(([id, value]) => [id, { ...value }]),
      chains: Array.from(this.chains.entries()).sort((a, b) => a[0] - b[0]),
      ...(this.retreats.size === 0 ? {} : { retreats: Array.from(this.retreats.entries()).sort((a, b) => a[0] - b[0]) }),
      ...(this.fireTiles.length === 0 ? {} : { fireLine: this.fireTiles.slice() }),
      ...(this.heavyTiles.length === 0 ? {} : { heavyFire: this.heavyTiles.slice() }),
      ...(this.beastTiles.length === 0 ? {} : { beastGround: this.beastTiles.slice() }),
      rng: (this.rng as RngStream).state() };
  }
  deserialize(state: DefenseStateV1, ctx: InitContext): void {
    if (this.rng === null) this.init(ctx);
    this.traps.clear(); for (const [id, record] of state.traps) this.traps.set(id, { ...record, loaded: record.loaded.slice() });
    this.trapTiles.clear(); for (const [tile, id] of state.trapTiles) this.trapTiles.set(tile, id);
    this.plates.clear(); for (const [id, record] of state.plates) this.plates.set(id, { ...record });
    this.chains.clear(); for (const [id, animal] of state.chains) this.chains.set(id, animal);
    this.retreats.clear(); for (const [id, tile] of state.retreats ?? []) this.retreats.set(id, tile);
    this.setFireLine(state.fireLine ?? [], state.heavyFire ?? [], state.beastGround ?? []);
    this.rng?.setState(state.rng);
  }
}
