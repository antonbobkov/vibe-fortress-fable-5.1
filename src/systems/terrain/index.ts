/**
 * 03 Terrain & mining: the system. `02-systems/03-terrain-and-mining.md` (designations, the tile
 * API, discovery, support, restricted traffic), `04-implementation/tick-order.md` (03 terrain runs
 * first, every tick) and `schemas/system-state.md` `TerrainState`.
 *
 * Local map generation is `./generate` and runs before the world exists; this system owns the map
 * afterwards. It installs its terrain API in place of the core's M0 one (D-017, D-049).
 */

import type { Command, CommandResult } from '@core/commands';
import { reject } from '@core/commands';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import { Designation, TileFlag } from '@core/map3d';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import { ARTIFACT_STREAMS } from '@systems/items/artifacts';
import { cavernOver, TerrainCore, type BlastCharge } from './api';
import {
  applyConfirmBarrow, applyConfirmDeepsilver, applyConfirmIgnite,
  applyDesignate,
  applyPriority,
  applyStairwell,
  applyTraffic,
  applyUndo,
  type CommandHost,
} from './commands';
import { TerrainFacts } from './facts';
import { TerrainProducer } from './producer';
import { copyMere, makeReader, type TerrainReader } from './reader';
import { wagonTileOf } from './shore';
import { cutsUnderBuilding, precondition, SEEN_DESIGNATIONS } from './rules/transitions';
import type { BarrowState, Engraving, FarShoreSaved, TerrainStateV1, VaultState } from './state';
import type { BarrowRecord } from './generate/barrows';
import type { MereRecord } from './generate/mere';
import { VAULT_KINDS, type VaultRecord } from './generate/vaults';
import { vaultCarving } from './generate/vault-artifacts';
import type { StackLayer } from './generate/common';
import { BLAST_STREAM, misfirePermille, misfireShape, rollMisfire } from './blast';
import { chargeDrowned, fireTiles, powderIgnitesAt } from './powder';
import { BURST_RUNE_LENGTH, FAR_SHORE_REST_DAYS, FUSE_TICKS, GROVE_AGAIN_DAYS, GROVE_SEEN, VAULT_CARVING_SKILL } from './constants';
import { hallLabel } from './cavern-way';
import { farShoreOf, onFarShore } from './far-shore';
import { hiddenDeepsilver } from './hearsay';
import { cavernFloor, GROVE_CAVERN, LANTERNWOOD } from './grove';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { jobKey } from './producer';
import type { JobsReader } from '@systems/jobs';
import { C } from '@core/components';

export { TerrainCore, cavernAt, CAVERN_BANDS, BLASTING_OIL, BURST_RUNE, POWDER_KEG_ITEM, type BlastCharge, type Charge, type IntendedDrop } from './api';
export {
  BLAST_DIRECTIONS, BLAST_STREAM, blastBox, blastTiles, cubeSize, detonate, joinChain, fuseZone, holdsBlast, lineStop, lineTiles, misfirePermille, misfireShape, rollMisfire, runePressureOfOneBar,
  type BlastOutcome, type BlastShape, type BlastSpec, type LineStop,
} from './blast';
export { FIRE_BUILDING_TAG, chargeDrowned, fireTiles, nearFire, powderIgnitesAt, powderWetAt, tooHot } from './powder';
export { TerrainFacts } from './facts';
export { TerrainProducer, JOB_TYPE_OF, jobKey, workTileOf, workCentiTicksFor } from './producer';
export { rollQuality } from './rules/engrave';
export { UNKNOWN_ROCK, type ChargeSeen, type OreSignSeen, type DesignationWork, type TerrainReader, type TileInspection, type VaultSeen } from './reader';
export { designationOf, stairwellTiles, type TrafficMode } from './commands';
export * from './rules/transitions';

/** The id 03 registers its reader under. */
export const TERRAIN_ID = '03';
/** `03` § Tile transitions: the soil drop's own rng stream. */
export const SOIL_DROP_STREAM = '03.soil_drop';

export interface TerrainOptions {
  /** The spec the map was generated from (`FLAT_TEST_SPEC` for the fixture). */
  readonly spec?: LocalMapSpec | null;
  /** The rolled rock stack of generation, top first. */
  readonly layerStack?: readonly StackLayer[];
  /** A `starfall` map's crater tiles (`LocalMapResult.craterTiles`). */
  readonly craterTiles?: readonly TileIndex[];
  /** A boneyard map's skull groups (`LocalMapResult.giantSkulls`). */
  readonly giantSkulls?: readonly (readonly TileIndex[])[];
  /** A boneyard map's cages (`LocalMapResult.boneyards`). */
  readonly boneyards?: readonly (readonly TileIndex[])[];
  /** The map's sealed vaults (`LocalMapResult.vaults`, 03 § Sealed vaults). */
  readonly vaults?: readonly VaultRecord[];
  /** A `barrow_downs` map's barrows (`LocalMapResult.barrows`, 03 § Barrows). */
  readonly barrows?: readonly BarrowRecord[];
  /** A `black_mere` map's mere (`LocalMapResult.mere`, 03 § The black mere). */
  readonly mere?: MereRecord | null;
}

type Move = readonly [EntityId, TileIndex, TileIndex];

/** 03's command table (`command-catalog.md`). */
const COMMAND_HANDLERS: Partial<Record<CommandType, (host: CommandHost, cmd: Command) => CommandResult>> = {
  Designate: applyDesignate,
  UndoDesignation: applyUndo,
  SetDesignationPriority: applyPriority,
  SetTraffic: applyTraffic,
  DesignateStairwell: applyStairwell,
  ConfirmDeepsilver: (host) => applyConfirmDeepsilver(host),
  ConfirmIgnite: (host) => applyConfirmIgnite(host),
  ConfirmBarrow: (host) => applyConfirmBarrow(host),
};

export class TerrainSystem extends BaseSystem<TerrainStateV1> {
  readonly id = TERRAIN_ID;
  readonly order = 3;
  override readonly subscribes: readonly EventType[] = ['JobCompleted', 'JobCancelled', 'JobStarted', 'EntitiesMoved', 'BuildingPlaced', 'BuildingCompleted', 'RibsEntered', 'Embarked', 'HourPassed', 'TreeFelled'];
  override readonly ownsCommands: readonly CommandType[] = [
    'Designate',
    'UndoDesignation',
    'SetDesignationPriority',
    'SetTraffic',
    'DesignateStairwell',
    'ConfirmDeepsilver',
    'ConfirmIgnite',
    'ConfirmBarrow',
  ];

  private readonly options: TerrainOptions;
  private coreRef: TerrainCore | null = null;
  /** 03's job producer (T-M1-10). */
  producer: TerrainProducer | null = null;
  private readerRef: TerrainReader | null = null;
  private commandHost: CommandHost | null = null;
  private rng: RngStream | null = null;
  private registryMaterials: ((id: string) => number) | null = null;
  private specValue: LocalMapSpec | null;
  private layerStack: { material: number; thickness: number }[] = [];
  private bigDigCounter = 0;
  /** `EntitiesMoved` batches waiting for this system's next tick (`tick-order.md`). */
  private pendingMoves: Move[] = [];
  /**
   * The progress of the job carrying a designation. 03's job producer (T-M1-10) installs the
   * lookup; with no jobs there is no progress.
   */
  progressOf: (tile: TileIndex) => number = () => 0;

  constructor(options: TerrainOptions = {}) {
    super();
    this.options = options;
    this.specValue = options.spec ?? null;
  }

  /** The live core; valid after `init`. */
  get core(): TerrainCore {
    if (this.coreRef === null) throw new Error('03 terrain: used before init');
    return this.coreRef;
  }

  override init(ctx: InitContext): void {
    const world = ctx.world;
    const facts = new TerrainFacts(ctx.registry);
    const materials = ctx.registry.table('materials');
    const items = ctx.registry.table('items');
    this.registryMaterials = (id) => materials.index(id);
    this.layerStack = (this.options.layerStack ?? []).map((l) => ({ material: materials.index(l.material), thickness: l.thickness }));
    this.rng = ctx.rng;
    const core = new TerrainCore({
      map: world.map,
      entities: world.entities,
      facts,
      services: world.services,
      tick: () => world.calendar.tick,
      emit: (event) => world.emit(event),
      entitiesAt: (i) => ctx.readers.entities.at(i),
      // `03` § Digging as a job: "spawn the item on the tile" through the spawn API (T-M1-11).
      spawnItem: (type, material, count, tile, quality) => {
        const m = typeof material === 'number' ? material : materials.has(material) ? materials.index(material) : 0;
        if (quality === undefined) return world.services.spawn.item(items.index(type), m, tile, count);
        return world.services.spawn.item(items.index(type), m, tile, count, quality);
      },
      itemTile: (id) => (ctx.readers.has('13') ? ctx.readers.of<{ tileOf(id: EntityId): TileIndex }>('13').tileOf(id) : -1),
      blastRng: () => world.rngFor(BLAST_STREAM),
    });
    this.coreRef = core;
    core.lanternwood = materials.has(LANTERNWOOD) ? materials.index(LANTERNWOOD) : -1;
    // `03` § Discovery: whether a breach lets a walker in, by 22's steps as they stand now.
    core.walkerStep = (from, to) => {
      if (!ctx.readers.has('pathing')) return true;
      return ctx.readers.pathing.edges(from, 'walker').some(([m]) => m === to);
    };
    // § Discovery, open or shut: the walks as 22 labels them, and where the dwarves stand.
    const dwarves = (): EntityId[] => world.entities.with(C.Skills, C.Position).filter((id) => core.isFortressCreature(id));
    const tileOf = (id: EntityId): TileIndex => {
      const p = world.entities.get(id, C.Position);
      return p === undefined || !world.map.inBounds(p.x, p.y, p.z) ? -1 : world.map.index(p.x, p.y, p.z);
    };
    core.hallView = () => (ctx.readers.has('pathing') ? { map: world.map, pathing: ctx.readers.pathing, dwarves, tileOf } : null);
    const byKind = core.walkable;
    core.walkable = (i) => (ctx.readers.has('pathing') ? ctx.readers.pathing.passable(i, 'walker') : byKind(i));
    core.craterTiles.push(...[...(this.options.craterTiles ?? [])].sort((a, b) => a - b));
    for (const group of this.options.giantSkulls ?? []) if (group.length > 0) core.giantSkulls.push([...group].sort((a, b) => a - b));
    for (const cage of this.options.boneyards ?? []) core.boneyards.push([...cage].sort((a, b) => a - b));
    for (const v of this.options.vaults ?? []) core.vaults.push(vaultState(v));
    for (const b of this.options.barrows ?? []) core.barrows.push(barrowState(b));
    core.mere = this.options.mere ? copyMere(this.options.mere) : null;
    world.services.terrain = core;
    this.commandHost = { core, fortress: world.fortress, progressOf: (tile) => this.progressOf(tile), now: () => world.calendar.tick };
    this.readerRef = makeReader(core, () => this.specValue, (tile) => this.progressOf(tile), (tile) => this.producer?.workOf(tile) ?? null);
    // `03` § Registrations: job producer `terrain` (designation jobs, T-M1-10).
    const producer = new TerrainProducer(core, ctx.readers, ctx.rng, () => world.rngFor(SOIL_DROP_STREAM), () => world.rngFor(ARTIFACT_STREAMS.gemLuck));
    this.producer = producer;
    core.plantClearer = (tile, ripe) => producer.clearPlant(tile, ripe);
    this.progressOf = (tile) => producer.progressOf(tile);
    ctx.register.jobProducer(producer);
    ctx.register.inspector('tile', { id: 'tile', order: 0 });
    ctx.register.overlay({ id: 'designations', label: 'Designations', defaultOn: true });
    // `03` § Registrations: "Announcements: `VeinFound` as a note naming the finder and the
    // material; `CavernBreached` as an alert; `DeepsilverMined` first occurrence as a
    // danger-severity announcement that pauses; `ConstructionCollapsed` as an alert."
    ctx.register.announcement('VeinFound', { severity: 'note', stringKey: 'announce.vein_found' });
    // § Discovery: the first sight of a cavern is an alert with a line of wonder (T-1637), whether a walker
    // can cross into it or not; one that opens later has a plainer line (`CavernOpened`).
    ctx.register.announcement('CavernBreached', { severity: 'alert', stringKey: 'announce.cavern_first.shut', oneOf: { field: 'open', values: [false] } });
    ctx.register.announcement('CavernBreached', { severity: 'alert', stringKey: 'announce.cavern_first.open' });
    ctx.register.announcement('CavernOpened', { severity: 'alert', stringKey: 'announce.cavern_hole', oneOf: { field: 'hole', values: [true] } });
    ctx.register.announcement('CavernOpened', { severity: 'alert', stringKey: 'announce.cavern_breached' });
    // § Discovery: a further hall of a cavern breached before (T-1764).
    ctx.register.announcement('CavernHallSeen', { severity: 'alert', stringKey: 'announce.cavern_hall', keyField: 'cavern' });
    ctx.register.announcement('DeepsilverMined', { severity: 'alert', stringKey: 'announce.deepsilver_mined', once: true });
    ctx.register.announcement('ConstructionCollapsed', { severity: 'alert', stringKey: 'announce.construction_collapsed' });
    // "`FossilFound`: note, string key `announce.first_fossil`".
    // § Digging as a job, Water let in (T-1740).
    ctx.register.announcement('WaterStruck', { severity: 'alert', stringKey: 'announce.water_struck' });
    ctx.register.announcement('WaterOverhead', { severity: 'note', stringKey: 'announce.water_overhead' });
    ctx.register.announcement('FossilFound', { severity: 'note', stringKey: 'announce.first_fossil' });
    // `03` § Registrations, blasting: the charge packed, its fuse lit, a misfire, and the blast of a charge.
    ctx.register.announcement('ChargePacked', { severity: 'note', stringKey: 'announce.charge_packed' });
    ctx.register.announcement('FuseLit', { severity: 'alert', stringKey: 'announce.fuse_lit' });
    ctx.register.announcement('ChargeMisfired', { severity: 'alert', stringKey: 'announce.charge_misfired' });
    ctx.register.announcement('Blasted', { severity: 'note', stringKey: 'announce.blasted', oneOf: { field: 'cause', values: ['charge'] } });
    // `03` § Discovery, the word at the brink; § The lanternwood grove: one an older save's cavern had all along, and its end.
    // `03` § Discovery, ore signs.
    ctx.register.announcement('OreNoticed', { severity: 'note', stringKey: 'announce.ore_noticed' });
    ctx.register.announcement('FarShoreSeen', { severity: 'note', stringKey: 'announce.far_shore' });
    ctx.register.announcement('FarShoreReached', { severity: 'note', stringKey: 'announce.far_shore_reached' });
    ctx.register.announcement('CavernWord', { severity: 'note', stringKey: 'announce.cavern_word', keyField: 'cavern', oneOf: { field: 'cavern', values: [1, 2, 3] } });
    ctx.register.announcement('DeepsilverWord', { severity: 'alert', stringKey: 'announce.deepsilver_word' });
    ctx.register.announcement('GroveLit', { severity: 'note', stringKey: 'announce.grove_lit', oneOf: { field: 'late', values: [true] } });
    ctx.register.announcement('GroveSeen', { severity: 'note', stringKey: 'announce.grove_seen', oneOf: { field: 'first', values: [true] } });
    ctx.register.announcement('GroveDark', { severity: 'note', stringKey: 'announce.grove_dark', keyField: 'how', oneOf: { field: 'how', values: ['felled', 'blast'] } });
    // § Blasting, the hazards: powder or a charge set off by fire or heat, and a charge that water reached.
    ctx.register.announcement('Blasted', { severity: 'alert', stringKey: 'announce.powder_ignited', oneOf: { field: 'cause', values: ['fire'] } });
    // § Blasting, a stair broken: told when nothing else joins its two ends.
    ctx.register.announcement('StairsBlown', { severity: 'alert', stringKey: 'announce.stairs_blown' });
    ctx.register.announcement('ChargeDrowned', { severity: 'alert', stringKey: 'announce.charge_drowned' });
    // `03` § Sealed vaults: a vault's wardstone seen, its carving read (by kind), and its opening (by kind).
    ctx.register.announcement('VaultFound', { severity: 'note', stringKey: 'announce.vault_found' });
    const kinds = VAULT_KINDS.map(([kind]) => kind);
    ctx.register.announcement('VaultCarvingRead', { severity: 'note', stringKey: 'announce.vault_read', keyField: 'kind', oneOf: { field: 'kind', values: kinds } });
    ctx.register.announcement('VaultOpened', { severity: 'alert', stringKey: 'announce.vault_opened', keyField: 'kind', oneOf: { field: 'kind', values: kinds } });
    // The first dwarf to stand in one.
    ctx.register.announcement('VaultEntered', { severity: 'alert', stringKey: 'announce.vault_entered', keyField: 'kind', oneOf: { field: 'kind', values: kinds } });
    // `03` § Barrows, § The black mere: the first tick's notes that name them.
    ctx.register.announcement('BarrowsKnown', { severity: 'note', stringKey: 'announce.barrows.known' });
    // Its opening, its goods put back, and its robbing again, each with the Hillfolk's standing.
    ctx.register.announcement('BarrowOpened', { severity: 'alert', stringKey: 'announce.barrow.opened' });
    ctx.register.announcement('BarrowQuieted', { severity: 'note', stringKey: 'announce.barrow.quiet' });
    ctx.register.announcement('BarrowDisturbed', { severity: 'alert', stringKey: 'announce.barrow.disturbed' });
    ctx.register.announcement('MereKnown', { severity: 'note', stringKey: 'announce.mere.known' });
    // § Blasting, the burst rune and blasting oil: a rune's line, and oil set off by a jolt to its carrier.
    ctx.register.announcement('Blasted', { severity: 'note', stringKey: 'announce.rune_burst', oneOf: { field: 'cause', values: ['rune'] } });
    ctx.register.announcement('Blasted', { severity: 'alert', stringKey: 'announce.oil_jolted', oneOf: { field: 'cause', values: ['jolt'] } });
    // 19 § Trap kinds: a blast trap set off by its lever or plate.
    ctx.register.announcement('Blasted', { severity: 'alert', stringKey: 'announce.blast_trap', oneOf: { field: 'cause', values: ['trap'] } });
  }

  /**
   * `tick-order.md` 03: "discovery from last tick's EntitiesMoved". A fortress creature entering a
   * tile whose neighbours are not all discovered discovers them (`03` § Discovery).
   */
  override tick(ctx: TickContext): void {
    const core = this.core;
    if (core.greatDigs.some((g) => g.left.length === 0)) this.tellGreatDigs(ctx);
    if (core.misfires.size > 0) this.checkMisfires(ctx);
    if (core.charges.length > 0) this.burnFuses(ctx);
    if (core.vaults.length > 0) this.watchVaults(ctx);
    core.barrows.forEach((b, k) => { if (!b.opened && b.openAt >= 0) core.openBarrow(k); });
    if (ctx.tick % TICKS_PER_HOUR === 0 && core.cavernBreached.some((b) => b)) this.watchCaverns(ctx);
    if (this.pendingMoves.length === 0) return;
    const moves = this.pendingMoves;
    this.pendingMoves = [];
    const waiting = core.vaults.some((v) => v.unentered !== undefined);
    for (const [id, , to] of moves) {
      if (to < 0 || !core.isFortressCreature(id)) continue;
      if (!core.allDiscoveredAround(to)) core.discoverAround(to, id);
      if (waiting) this.watchThreshold(id, to, ctx);
      this.watchFarShore(id, to, ctx);
    }
    this.lookRound(moves, ctx);
  }

  /** `03` § Digging as a job, *A great digging*: those with no tile left to dig are done. */
  private tellGreatDigs(ctx: TickContext): void {
    const { greatDigs } = this.core;
    for (const g of greatDigs.filter((d) => d.left.length === 0)) {
      greatDigs.splice(greatDigs.indexOf(g), 1);
      ctx.emit({ type: 'GreatDiggingDone', dug: g.dug });
    }
  }

  /** `03` § Sealed vaults: the first dwarf of the hall on a floor of an open vault's chamber. */
  private watchThreshold(id: EntityId, to: TileIndex, ctx: TickContext): void {
    const core = this.core;
    if (!ctx.world.entities.has(id, C.Worker)) return;
    core.vaults.forEach((v, k) => { if (v.unentered !== undefined && core.stepsIntoVault(v, to)) core.enterVault(k, id, to); });
  }

  /** `03` § Discovery, the far shore: the first dwarf to stand on one that was named. */
  private watchFarShore(id: EntityId, to: TileIndex, ctx: TickContext): void {
    const core = this.core;
    for (let k = 0; k < core.farShores.length; k += 1) {
      const f = core.farShores[k] as (typeof core.farShores)[number];
      if (f.reached !== false || !onFarShore(core.host.map, f, to) || !ctx.world.entities.has(id, C.Worker)) continue;
      core.farShores[k] = { ...f, reached: true };
      ctx.emit({ type: 'FarShoreReached', cavern: f.cavern, dwarfId: id, tile: to, shore: f.shore });
    }
  }

  /** `03` § Discovery, the word at the brink, and § The lanternwood grove: the first dwarf on a cavern's own floor, and the dwarves by the grove. */
  private lookRound(moves: readonly Move[], ctx: TickContext): void {
    const core = this.core;
    const map = core.host.map;
    const grove = core.grove === null || core.grove.length === 0 ? [] : core.standingGrove();
    if (grove.length === 0 && [1, 2, 3].every((c) => core.cavernBreached[c - 1] !== true || core.brinks.includes(c))) return;
    for (const [id, , to] of moves) {
      if (to < 0 || !core.isFortressCreature(id) || !ctx.world.entities.has(id, C.Skills)) continue;
      const cavern = cavernOver(map, to);
      if (cavern > 0 && core.cavernBreached[cavern - 1] === true && !core.brinks.includes(cavern) && cavernFloor(map, to)) {
        core.brinks.push(cavern);
        core.brinks.sort((a, b) => a - b);
        // § Discovery, the pale metal: who stands in the third cavern first says where it lies too.
        const vein = cavern === 3 && !core.paleWord ? hiddenDeepsilver(core, to) : -1;
        if (cavern === 3) core.paleWord = true;
        ctx.emit({ type: 'CavernWord', cavern, dwarfId: id, tile: to, ...(vein < 0 ? {} : { vein }) });
      }
      if (cavern !== GROVE_CAVERN || ctx.tick - (core.groveSeen.get(id) ?? -Infinity) < GROVE_AGAIN_DAYS * TICKS_PER_DAY) continue;
      if (!grove.some((t) => Math.abs(map.xOf(t) - map.xOf(to)) <= GROVE_SEEN && Math.abs(map.yOf(t) - map.yOf(to)) <= GROVE_SEEN && Math.abs(map.zOf(t) - map.zOf(to)) <= 1)) continue;
      const first = core.groveSeen.size === 0;
      core.groveSeen.set(id, ctx.tick);
      ctx.emit({ type: 'GroveSeen', dwarfId: id, tile: to, first });
    }
  }

  /** `03` § Discovery, the pale metal, in a hall that opened the third cavern before there was a word on it: its best miner says where, once. */
  private sayPale(ctx: TickContext): void {
    const core = this.core;
    const mining = ctx.registry.table('skills').index('mining');
    const skill = (id: EntityId): number => ctx.world.entities.get(id, C.Skills)?.level[mining] ?? 0;
    const miner = ctx.world.entities.with(C.Skills, C.Position).filter((id) => core.isFortressCreature(id)).sort((a, b) => skill(b) - skill(a) || a - b)[0];
    const at = miner === undefined ? undefined : ctx.world.entities.get(miner, C.Position);
    if (miner === undefined || at === undefined) return;
    core.paleWord = true;
    const vein = hiddenDeepsilver(core, core.host.map.index(at.x, at.y, at.z));
    if (vein >= 0) ctx.emit({ type: 'DeepsilverWord', dwarfId: miner, vein });
  }

  /**
   * `03` § Discovery, the far shore (T-1785): once an hour, a dwarf on a cavern's ground in the hall's own piece says where
   * the cavern goes on and what would reach it. One word at a time for each cavern: the next when the hall walks there.
   */
  private lookAcross(ctx: TickContext): void {
    const core = this.core;
    if (!ctx.readers.has('pathing')) return;
    const { map } = ctx.world;
    const { pathing } = ctx.readers;
    const view = core.hallView();
    if (view === null) return;
    let hall = 0;
    // An older save does not say whether anybody has been over there: where no walk leads yet, nobody has.
    for (let k = 0; k < core.farShores.length; k += 1) {
      const f = core.farShores[k] as (typeof core.farShores)[number];
      if (f.reached !== undefined) continue;
      hall ||= hallLabel(view);
      core.farShores[k] = { ...f, reached: pathing.labelOf(f.shore, 'walker') === hall };
    }
    if (core.farShores.some((f) => ctx.tick - f.tick < FAR_SHORE_REST_DAYS * TICKS_PER_DAY)) return;
    for (const cavern of [1, 2, 3]) {
      if (core.cavernBreached[cavern - 1] !== true) continue;
      const below = view.dwarves().filter((id) => { const at = view.tileOf(id); return at >= 0 && cavernOver(map, at) === cavern; });
      if (below.length === 0) continue;
      hall ||= hallLabel(view);
      if (core.farShores.some((f) => f.cavern === cavern && pathing.labelOf(f.shore, 'walker') !== hall)) continue;
      const far = farShoreOf(map, pathing, cavern, hall);
      if (far === null) continue;
      const off = (id: EntityId): number => Math.max(Math.abs(map.xOf(view.tileOf(id)) - map.xOf(far.at)), Math.abs(map.yOf(view.tileOf(id)) - map.yOf(far.at)));
      const scout = below.filter((id) => pathing.labelOf(view.tileOf(id), 'walker') === hall).sort((a, b) => off(a) - off(b) || a - b)[0];
      if (scout === undefined) continue;
      core.farShores.push({ ...far, tick: ctx.tick, reached: false });
      ctx.emit({ type: 'FarShoreSeen', cavern, dwarfId: scout, tile: far.at, shore: far.shore, floors: far.floors, rock: far.rock });
      return;
    }
  }

  /**
   * `03` § Blasting, the misfire: a charge whose roll came up goes off when its packing reaches the
   * rolled point: the face tile under half packed, a 3×3×1 slab past it, centred on the keg, where
   * the miner stands. The kegs are spent and the designation goes.
   */
  private checkMisfires(ctx: TickContext): void {
    const core = this.core;
    if (!ctx.readers.has('11')) return;
    const jobs = ctx.readers.of<JobsReader>('11');
    for (const [tile, at] of [...core.misfires].sort((a, b) => a[0] - b[0])) {
      if (at <= 0) continue;
      const job = jobs.byKey(jobKey(Designation.Blast, tile));
      if (job === undefined || job.state !== 'working' || job.progress < at) continue;
      const worker = job.workerId;
      const kegs = typeof job.data['kegs'] === 'number' ? job.data['kegs'] : (core.blastKegs.get(tile) ?? 1);
      const centre = ctx.world.services.movement?.tileOf(worker) ?? -1;
      const items = ctx.world.services.items;
      for (const input of job.inputs) {
        for (const id of input.delivered) {
          if (!ctx.world.entities.alive(id)) continue;
          if (items !== null) items.destroy(id, 'misfired');
          else ctx.world.entities.destroy(id);
        }
      }
      core.clearDesignation(tile);
      ctx.jobs.cancel(job.id, 'misfire');
      const shape = misfireShape(job.progress, tile);
      ctx.emit({ type: 'ChargeMisfired', tile, dwarfId: worker, slab: shape.kind === 'slab' });
      core.blast({ centre: centre >= 0 ? centre : core.besideTile(tile), shape, strength: kegs, cause: 'misfire', byId: worker }, ctx);
    }
  }

  /**
   * `03` § Blasting, the fuse: a packed charge's fuse is lit once no dwarf stands in its zone, and an
   * hour later the charge blows. Its zone stays closed to the fortress until then.
   */
  private burnFuses(ctx: TickContext): void {
    const core = this.core;
    const map = core.host.map;
    const fires = fireTiles(ctx.readers);
    for (const charge of core.charges.slice()) {
      if (core.chargeAt(charge.tile) !== charge) continue;
      // § Blasting, the hazards: water beside the face drowns the charge, lit or not; a fire near it,
      // or the heat, sets it off at once. Blasting oil does not drown; a burst rune heeds neither. A
      // Gloam crew's charge is watched for water by 18, which tells its line (18 § Siege breakers).
      if (charge.hostile !== true && charge.rune === undefined && charge.item === undefined && chargeDrowned(ctx.readers, map, charge.tile)) {
        core.removeCharge(charge.tile);
        ctx.emit({ type: 'ChargeDrowned', tile: charge.tile, dwarfId: charge.byId, kegs: charge.kegs });
        continue;
      }
      if (charge.rune === undefined && powderIgnitesAt(ctx.readers, map, charge.tile, fires)) {
        core.removeCharge(charge.tile);
        core.blast({ centre: charge.tile, shape: { kind: 'cube' }, strength: charge.kegs, cause: 'fire', byId: charge.byId }, ctx);
        continue;
      }
      if (charge.litAt < 0) {
        const key = charge.tile + 1;
        const inside = ctx.world.entities.with(C.Brain, C.Position).some((id) => {
          const p = ctx.world.entities.get(id, C.Position);
          return p !== undefined && core.isFortressCreature(id) && core.closedZoneAt(map.index(p.x, p.y, p.z)) === key;
        });
        if (inside) continue;
        charge.litAt = ctx.tick;
        ctx.emit({ type: 'FuseLit', tile: charge.tile, dwarfId: charge.byId });
      } else if (ctx.tick - charge.litAt >= FUSE_TICKS) {
        core.removeCharge(charge.tile);
        core.blast(charge.rune === undefined
          ? { centre: charge.tile, shape: { kind: 'cube' }, strength: charge.kegs, cause: charge.hostile === true ? 'hostile' : 'charge', byId: charge.byId }
          : { centre: charge.tile, shape: { kind: 'line', dir: charge.rune, length: BURST_RUNE_LENGTH }, strength: 0, cause: 'rune', byId: charge.byId }, ctx);
      }
    }
  }

  /**
   * `03` § Sealed vaults: a found vault whose chamber has a discovered tile is open; and once an hour
   * a dwarf of engraving skill `VAULT_CARVING_SKILL` or more standing beside a found vault's shell
   * (within a tile of it, inside or out) reads its carving, the lowest entity id first; one who smooths
   * or engraves there reads it when the work is done (`onEvent`).
   */
  private watchVaults(ctx: TickContext): void {
    const core = this.core;
    core.vaults.forEach((v, k) => {
      if (v.opened || v.openAt < 0) return;
      // A chamber seen before its wardstone (a blast that cleared the whole face) finds the vault too.
      if (v.seenAt < 0) {
        v.seenAt = v.openAt;
        ctx.emit({ type: 'VaultFound', vault: k, tile: v.openAt });
      }
      core.openVault(k, v.openAt);
    });
    if (ctx.tick % TICKS_PER_HOUR === 0) this.readCarvings(ctx);
  }

  /** Reads the carving of each found vault that has one of the readers beside its shell; `only`: that dwarf alone, who has just smoothed or engraved. */
  private readCarvings(ctx: TickContext, only?: EntityId): void {
    const core = this.core;
    const unread = core.vaults.some((v) => v.seenAt >= 0 && !v.read);
    if (!unread) return;
    const skills = ctx.registry.table('skills');
    if (!skills.has('engraving')) return;
    const engraving = skills.index('engraving');
    const readers = ctx.world.entities.with(C.Skills, C.Position)
      .filter((id) => (only === undefined || id === only) && core.isFortressCreature(id) && ((ctx.world.entities.get(id, C.Skills)?.level[engraving] ?? 0) as number) >= VAULT_CARVING_SKILL)
      .sort((a, b) => a - b);
    if (readers.length === 0) return;
    core.vaults.forEach((v, k) => {
      if (v.seenAt < 0 || v.read) return;
      for (const id of readers) {
        const p = ctx.world.entities.get(id, C.Position);
        if (p === undefined || p.x < v.x0 - 1 || p.x > v.x1 + 1 || p.y < v.y0 - 1 || p.y > v.y1 + 1 || p.z < v.z0 - 1 || p.z > v.z1 + 1) continue;
        v.read = true;
        ctx.emit({ type: 'VaultCarvingRead', vault: k, kind: v.kind, dwarfId: id, tile: v.seenAt, ...vaultCarving(v, ctx.registry) });
        return;
      }
    });
  }

  /**
   * `03` § Discovery, once an hour: whether each breached cavern lies open to the hall. One that never did is told
   * (`CavernOpened`) by whatever way it was joined: a stair ended on its floor, a ramp built, a cave of the rock (T-1663).
   * One shut again, by a wall or a floor over the hole, is noted and not told, and so is one that a bridge lowered opens again.
   */
  private watchCaverns(ctx: TickContext): void {
    const core = this.core;
    if (!ctx.readers.has('pathing')) return;
    for (const cavern of [1, 2, 3]) {
      if (core.cavernBreached[cavern - 1] !== true) continue;
      const tile = core.cavernWayNow(cavern);
      const first = core.cavernWatch.some(([c]) => c === cavern);
      if (tile >= 0) core.openAt(cavern, tile);
      else if (!first) core.cavernWays.set(cavern, -1);
      if (tile >= 0 && first) ctx.emit({ type: 'CavernOpened', cavern, tile, first });
    }
  }

  /**
   * `03` § Blasting, the misfire: rolled once, when the packing first starts, by the miner's mining
   * skill. Powder kegs only: blasting oil and a burst rune never misfire, and draw nothing.
   */
  private rollCharge(event: GameEvent, ctx: TickContext): void {
    const core = this.core;
    const tile = event['target'] as TileIndex;
    if (!core.host.map.validIndex(tile) || core.host.map.designationAt(tile) !== Designation.Blast || core.misfires.has(tile)) return;
    if (core.blastCharges.has(tile)) return;
    const worker = event['workerId'] as EntityId;
    const skills = ctx.world.entities.get(worker, C.Skills);
    const table = ctx.registry.table('skills');
    const level = skills === undefined || !table.has('mining') ? 0 : ((skills.level[table.index('mining')] ?? 0) as number);
    core.misfires.set(tile, rollMisfire(ctx.world.rngFor(BLAST_STREAM), misfirePermille(level, core.blastKegs.get(tile) ?? 1)));
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'EntitiesMoved') {
      const moves = event['moves'] as readonly Move[];
      for (const m of moves) this.pendingMoves.push(m);
    } else if (event.type === 'BuildingPlaced') {
      this.clearCutsUnder(event['tiles'] as readonly TileIndex[]);
    } else if (event.type === 'BuildingCompleted') {
      this.clearBlockedDesignations(event['id'] as EntityId, ctx);
    } else if (event.type === 'JobStarted' && event['jobType'] === 'pack_charge') {
      this.rollCharge(event, ctx);
    } else if (event.type === 'RibsEntered') {
      // `03` § State: 10 found the first dwarf in this boneyard's ribs; the record is marked.
      const b = Number(event['boneyard']);
      if (b >= 0 && b < this.core.boneyards.length) this.core.boneyardsEntered[b] = true;
    } else if (event.type === 'TreeFelled') {
      // `03` § The lanternwood grove: the last of it is down.
      if (event['species'] === LANTERNWOOD) this.core.groveLost(event['tile'] as TileIndex, 'felled');
    } else if (event.type === 'HourPassed') {
      // `03` § The lanternwood grove: an older save's second cavern was seen before it had one.
      if (this.core.grove === null && this.core.cavernBreached[GROVE_CAVERN - 1] === true) this.core.lightGrove(-1);
      // `03` § Discovery, the pale metal: an older save's third cavern was walked into before anyone spoke of it.
      if (!this.core.paleWord && this.core.brinks.includes(3)) this.sayPale(ctx);
      this.lookAcross(ctx);
      // `03` § Barrows: sunrise finds the goods put back, sunset finds them taken again.
      if (!this.core.barrows.some((b) => b.opened)) return;
      const [sunrise, sunset] = ctx.readers.has('06') ? ctx.readers.of<{ daylightHours(): readonly [number, number] }>('06').daylightHours() : [6, 18];
      if (event['hour'] === sunrise || event['hour'] === sunset) this.core.settleBarrows(event['hour'] === sunrise);
    } else if (event.type === 'Embarked') {
      // `03` § Barrows, § The black mere: the arrival's notes tell the player what this land holds.
      const sealed = this.core.barrows.filter((b) => !b.opened);
      if (sealed.length > 0) ctx.emit({ type: 'BarrowsKnown', count: sealed.length, tile: (sealed[0] as BarrowState).stone });
      if (this.core.mere !== null) ctx.emit({ type: 'MereKnown', tile: this.core.mereLanding(wagonTileOf(ctx.readers)) });
    } else if (event.type === 'JobCompleted' && (event['jobType'] === 'smooth' || event['jobType'] === 'engrave') && this.core.vaults.length > 0) {
      this.readCarvings(ctx, Number(event['workerId'] ?? 0));
    }
    // `JobCompleted` and `JobCancelled` reach 03's job producer (T-M1-10) through the jobs system;
    // `BuildingCompleted` re-checks support once 14 builds constructions (M2).
  }

  /**
   * `03` § Tile transitions: a building placed on a tile that holds a stair or channel designation
   * clears it, and a ramp designation on the wall beneath it, with its job (the producer cancels it
   * on its next scan): nothing is cut under a building.
   */
  private clearCutsUnder(tiles: readonly TileIndex[]): void {
    const map = this.core.host.map;
    const facts = this.core.host.facts;
    for (const tile of tiles) {
      if (!map.validIndex(tile)) continue;
      const d = map.designationAt(tile);
      if (cutsUnderBuilding(d) && !precondition(map, tile, d, facts)) this.core.clearDesignation(tile);
      const below = map.below(tile);
      if (below >= 0 && map.designationAt(below) === Designation.Ramp && !precondition(map, below, Designation.Ramp, facts)) {
        this.core.clearDesignation(below);
      }
    }
  }

  /**
   * `03` § Tile transitions: a designation worked from its own tile is cleared when a building that
   * blocks walking is built there (the producer's rule); its job goes on the producer's next scan.
   */
  private clearBlockedDesignations(buildingId: EntityId, ctx: TickContext): void {
    const producer = this.producer;
    if (producer === null || !ctx.readers.has('14')) return;
    const footprint = ctx.readers.of<{ get(id: EntityId): { readonly footprint: readonly TileIndex[] } | undefined }>('14').get(buildingId)?.footprint ?? [];
    for (const tile of footprint) if (producer.standBlocked(tile)) this.core.clearDesignation(tile);
  }

  override applyCommand(cmd: Command, _ctx: TickContext): CommandResult {
    const host = this.commandHost;
    if (host === null) return reject('not_found');
    const handler = COMMAND_HANDLERS[cmd.type];
    return handler === undefined ? reject('not_found') : handler(host, cmd);
  }

  override reader(): TerrainReader {
    if (this.readerRef === null) throw new Error('03 terrain: reader before init');
    return this.readerRef;
  }

  serialize(): TerrainStateV1 {
    const core = this.core;
    const engravings = Array.from(core.engravings.keys())
      .sort((a, b) => a - b)
      .map((tile): [TileIndex, Engraving] => [tile, { ...(core.engravings.get(tile) as Engraving) }]);
    const pendingTerrain = core.savePending();
    return {
      stateVersion: 1,
      designations: this.reader().designations(),
      engravings,
      forbiddenTiles: core.forbidden.slice(),
      cavernBreached: [core.cavernBreached[0], core.cavernBreached[1], core.cavernBreached[2]],
      ...(core.cavernWays.size > 0 ? { cavernWays: Array.from(core.cavernWays).sort((a, b) => a[0] - b[0]) } : {}),
      ...(core.cavernWatch.length > 0 ? { cavernWatch: core.cavernWatch.map((w): [number, TileIndex, TileIndex] => [w[0], w[1], w[2]]) } : {}),
      ...(core.cavernBreached.some((b) => b) ? { cavernsWhole: true as const } : {}),
      layerStack: this.layerStack.map((l) => ({ ...l })),
      rng: (this.rng as RngStream).state(),
      bigDigCounter: this.bigDigCounter,
      veinsFound: core.veinsFound.slice(),
      ...(core.fossilFound ? { fossilFound: true } : {}),
      ...(core.rockDug ? { rockDug: true } : {}),
      ...(core.craterTiles.length > 0 ? { craterTiles: core.craterTiles.slice() } : {}),
      ...(core.giantSkulls.length > 0 ? { giantSkulls: core.giantSkulls.map((g) => g.slice()) } : {}),
      ...(core.boneyards.length > 0 ? { boneyards: core.boneyards.map((b) => b.slice()) } : {}),
      ...(core.boneyardsEntered.some((e) => e) ? { boneyardsEntered: core.boneyards.map((_, b) => core.boneyardsEntered[b] === true) } : {}),
      ...(core.iceCut.size > 0 ? { iceCut: Array.from(core.iceCut).sort((a, b) => a[0] - b[0]) } : {}),
      ...(core.greatDigs.length > 0 ? { greatDigs: core.greatDigs.map((g): [number, TileIndex[]] => [g.dug, g.left.slice()]) } : {}),
      ...(core.blastKegs.size > 0 ? { blastKegs: Array.from(core.blastKegs).sort((a, b) => a[0] - b[0]) } : {}),
      ...(core.blastCharges.size > 0 ? { blastCharges: Array.from(core.blastCharges).sort((a, b) => a[0] - b[0]).map(([t, c]): [TileIndex, BlastCharge] => [t, { ...c }]) } : {}),
      ...(core.misfires.size > 0 ? { misfires: Array.from(core.misfires).sort((a, b) => a[0] - b[0]) } : {}),
      ...(core.charges.length > 0 ? { charges: core.charges.map((c) => ({ ...c })) } : {}),
      ...(core.vaults.length > 0 ? { vaults: core.vaults.map((v) => ({ ...v, contents: v.contents.map((c) => ({ ...c })), blasted: v.blasted.slice(), ...(v.unentered === undefined ? {} : { unentered: v.unentered.slice() }) })) } : {}),
      ...(core.barrows.length > 0 ? { barrows: core.barrows.map(copyBarrow) } : {}),
      ...(core.mere !== null ? { mere: copyMere(core.mere) } : {}),
      ...(core.grove !== null ? { grove: core.grove.slice() } : {}),
      ...(core.groveSeen.size > 0 ? { groveSeen: Array.from(core.groveSeen).sort((a, b) => a[0] - b[0]) } : {}),
      ...(core.brinks.length > 0 ? { brinks: core.brinks.slice() } : {}),
      ...(core.paleWord ? { paleWord: true } : {}),
      ...(core.farShores.length > 0 ? { farShores: core.farShores.map((f): FarShoreSaved => (f.reached === undefined ? [f.cavern, f.at, f.shore, f.floors, f.rock, f.tick] : [f.cavern, f.at, f.shore, f.floors, f.rock, f.tick, f.reached ? 1 : 0])) } : {}),
      ...(core.oreSigns.length > 0 ? { oreSigns: core.oreSigns.map((s): [TileIndex, TileIndex, TileIndex, 0 | 1, Tick] => [s.tile, s.vein, s.to, s.plain ? 1 : 0, s.tick]) } : {}),
      spec: this.specValue,
      pendingMoves: this.pendingMoves.map((m) => [m[0], m[1], m[2]] as [EntityId, TileIndex, TileIndex]),
      producerCurrent: this.producer?.current ?? false,
      ...(pendingTerrain === undefined ? {} : { pendingTerrain }),
    };
  }

  deserialize(state: TerrainStateV1, ctx: InitContext): void {
    if (this.coreRef === null) this.init(ctx);
    const core = this.core;
    core.loadPending(state.pendingTerrain);
    core.designated.length = 0;
    for (const d of state.designations) core.designated.push(d.tile);
    core.designated.sort((a, b) => a - b);
    core.engravings.clear();
    for (const [tile, e] of state.engravings) core.engravings.set(tile, { ...e });
    core.forbidden.length = 0;
    for (const tile of state.forbiddenTiles) core.forbidden.push(tile);
    core.cavernBreached[0] = state.cavernBreached[0];
    core.cavernBreached[1] = state.cavernBreached[1];
    core.cavernBreached[2] = state.cavernBreached[2];
    core.cavernWays.clear();
    for (const [cavern, tile] of state.cavernWays ?? []) core.cavernWays.set(cavern, tile);
    core.cavernWatch.length = 0;
    for (const w of state.cavernWatch ?? []) core.cavernWatch.push([w[0], w[1], w[2]]);
    core.veinsFound.length = 0;
    core.veinsFound.push(...state.veinsFound);
    core.grove = state.grove === undefined ? null : state.grove.slice();
    core.groveSeen.clear();
    for (const [id, tick] of state.groveSeen ?? []) core.groveSeen.set(id, tick);
    core.brinks.length = 0;
    core.brinks.push(...(state.brinks ?? []));
    core.paleWord = state.paleWord === true;
    core.paleShown = undefined;
    core.farShores.length = 0;
    for (const [cavern, at, shore, floors, rock, tick, reached] of state.farShores ?? []) core.farShores.push({ cavern, at, shore, floors, rock, tick, ...(reached === undefined ? {} : { reached: reached === 1 }) });
    core.oreSigns.length = 0;
    for (const [tile, vein, to, plain, tick] of state.oreSigns ?? []) core.oreSigns.push({ tile, vein, to, plain: plain === 1, tick });
    core.fossilFound = state.fossilFound === true;
    core.rockDug = state.rockDug === true;
    core.craterTiles.length = 0;
    core.craterTiles.push(...(state.craterTiles ?? []));
    core.giantSkulls.length = 0;
    for (const group of state.giantSkulls ?? []) core.giantSkulls.push(group.slice());
    core.boneyards.length = 0;
    for (const cage of state.boneyards ?? []) core.boneyards.push(cage.slice());
    core.boneyardsEntered.length = 0;
    for (const entered of state.boneyardsEntered ?? []) core.boneyardsEntered.push(entered === true);
    core.iceCut.clear();
    for (const [tile, at] of state.iceCut ?? []) core.iceCut.set(tile, at);
    core.greatDigs.length = 0;
    for (const [dug, left] of state.greatDigs ?? []) core.greatDigs.push({ dug, left: left.slice() });
    core.blastKegs.clear();
    for (const [tile, kegs] of state.blastKegs ?? []) core.blastKegs.set(tile, kegs);
    core.blastCharges.clear();
    for (const [tile, charge] of state.blastCharges ?? []) core.blastCharges.set(tile, { ...charge });
    core.misfires.clear();
    for (const [tile, at] of state.misfires ?? []) core.misfires.set(tile, at);
    core.charges.length = 0;
    for (const c of state.charges ?? []) core.charges.push({ ...c });
    core.vaults.length = 0;
    for (const v of state.vaults ?? []) core.vaults.push({ ...v, contents: v.contents.map((c) => ({ ...c })), blasted: v.blasted.slice(), ...(v.unentered === undefined ? {} : { unentered: v.unentered.slice() }) });
    core.barrows.length = 0;
    for (const b of state.barrows ?? []) core.barrows.push(copyBarrow(b));
    core.mere = state.mere === undefined ? null : copyMere(state.mere);
    core.rebuildZones();
    this.layerStack = state.layerStack.map((l) => ({ ...l }));
    this.bigDigCounter = state.bigDigCounter;
    this.specValue = state.spec;
    this.pendingMoves = (state.pendingMoves ?? []).map((m) => [m[0], m[1], m[2]] as const);
    if (this.producer !== null) this.producer.current = state.producerCurrent === true;
    // § Discovery: an older save may hold a tree or a plant marked on a tile nobody has seen; its job goes with the mark.
    for (const tile of core.designated.slice()) {
      if (SEEN_DESIGNATIONS.includes(core.host.map.designationAt(tile)) && !core.host.map.hasFlag(tile, TileFlag.Discovered)) core.clearDesignation(tile);
    }
    // § Discovery: an older build saw a cavern without its lakes, and none of its halls but the first.
    if (state.cavernsWhole !== true) core.finishCaverns();
    // § Sealed vaults: an older build opened a vault in the dark.
    for (const v of core.vaults) if (v.opened) core.seeVault(v);
    this.rng?.setState(state.rng);
  }

  /** The material index of a content id (for producers that drop by id). */
  materialIndex(id: string): number {
    if (this.registryMaterials === null) throw new Error('03 terrain: used before init');
    return this.registryMaterials(id);
  }
}

/** A barrow generation laid, as 03 keeps it: shut, and with no keeper set in it. */
export function barrowState(b: BarrowRecord): BarrowState {
  return { centre: b.centre, stone: b.stone, goods: b.goods.map((g) => ({ ...g })), openAt: -1, byId: 0, opened: b.opened === true };
}

function copyBarrow(b: BarrowState): BarrowState {
  return { ...b, goods: b.goods.map((g) => ({ ...g })), ...(b.laid === undefined ? {} : { laid: [...b.laid] }) };
}

/** A vault generation laid, as 03 keeps it: not yet seen, read or opened. */
export function vaultState(v: VaultRecord): VaultState {
  return {
    kind: v.kind, x0: v.x0, y0: v.y0, z0: v.z0, x1: v.x1, y1: v.y1, z1: v.z1,
    contents: v.contents.map((c) => ({ ...c })), seenAt: -1, read: false, openAt: -1, opened: false, blasted: [],
    ...(v.guardian === undefined ? {} : { guardian: v.guardian }),
  };
}
