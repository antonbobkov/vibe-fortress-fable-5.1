/** 09 Hunting, Gathering & Fishing, §§ Gathering, Fishing, Butchery; 08 § Slaughter. */
import { C, ItemFlag } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import { PRIORITY_DEFAULT } from '@core/constants';
import { Designation, TileFlag, type Map3D } from '@core/map3d';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import { BaseSystem, type InitContext, type TickContext, type JobProducer, type WorldLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { RngStream } from '@core/rng';
import type { AnimalsReader, SpeciesRow } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { Job, JobSink, JobsReader } from '@systems/jobs';
import type { ItemsReader } from '@systems/items';
import type { PlantsReader } from '@systems/plants';
import { butcherParts, butcherYields, fieldYields } from './butcher';
import { cardinal, waterOfBank, floodBodies, type WaterBody } from './fishing';
import { AUTO_BUTCHER, BUTCHER_ROT_LIMIT, BUTCHER_TICKS, FIELD_BUTCHER_PERCENT, FISH_BASE_PERMILLE, FISH_PER_SKILL, FISH_PER_TILE, FISH_REGEN_PERCENT,
  FISH_RETRY_TICKS, FISH_TICKS, HUNT_COMPANY_TILES, HUNT_MIN_SIZE, HUNT_SKILL, HUNT_SPARED_TICKS, MIN_FISHING_TILES, NETTLE_STING_PERMILLE, FISH_ITEM, FISH_MATERIAL } from './constants';

/** `09` § Gathering: the stream of the nettle's sting, its own so no other draw moves. */
export const STINGS_STREAM = '09.stings';
import type { ForagingReader } from './reader';
import type { ForagingStateV1 } from './state';

export * from './constants';
export { butcherParts, butcherYields, fieldYields, type ButcherPart, type ButcherYields, type ButcherYieldsWithParts } from './butcher';
export { floodBodies, fishingWater, type WaterBody } from './fishing';
export type { ForagingReader } from './reader';
export const FORAGING_ID = '09';


export class ForagingSystem extends BaseSystem<ForagingStateV1> {
  readonly id = FORAGING_ID;
  readonly order = 9;
  override readonly subscribes: readonly EventType[] = ['DayPassed', 'TilesChanged', 'FluidsChanged', 'ZoneChanged', 'CreatureDied', 'JobStarted', 'JobCompleted', 'JobCancelled', 'HuntKill', 'AnimalLeft', 'HabitActed', 'CreatureCaged'];
  override readonly ownsCommands: readonly CommandType[] = ['SetHuntable'];
  private world: WorldLike | null = null;
  private initCtx: InitContext | null = null;
  private rng: RngStream | null = null;
  private readerRef: ForagingReader | null = null;
  readonly huntable = new Set<number>();
  /** § Hunting, *What fights back*: the species the player sends anybody after. */
  readonly anybody = new Set<number>();
  readonly hunterAssignments = new Map<EntityId, EntityId>();
  readonly bodies: WaterBody[] = [];
  readonly bodyOfTile = new Map<TileIndex, number>();
  readonly nextFishTick = new Map<EntityId, number>();
  /** § Hunting: animals whose hunt the player cancelled in Jobs, each with the tick until which it is left alone. */
  readonly spared = new Map<EntityId, number>();
  bodiesStale = true;
  version = 0;
  nextBodyId = 1;
  dailyDue = false;
  /**
   * There may be hunts of what is hunted no more: since a species was turned off, while a hunter whose quarry was on
   * him is let be, and on a load. Not saved: a look that finds none clears it, and a second look changes nothing.
   */
  private callOffDue = true;
  private launcherTypes: readonly number[] | null = null;
  private launcherSkills: readonly number[] | null = null;
  private readonly producer: JobProducer = {
    id: 'foraging',
    produce: (ctx, sink) => this.produce(ctx, sink),
    onComplete: (job, ctx) => this.onComplete(job, ctx),
    onJobEvent: (event) => {
      if (event.type !== 'JobCancelled' || event['jobType'] !== 'hunt' || event['reason'] !== 'player') return;
      const quarry = event['target'] as EntityId;
      if (this.animals.wildList().includes(quarry)) this.spared.set(quarry, this.ctx.readers.calendar.tick + HUNT_SPARED_TICKS);
    },
    workCentiTicks: (job) => this.workCentiTicks(job),
    // 11 § Standing orders: with the butchering off, the bodies nobody has begun on are left.
    onStandingOrder: (name, on) => { if (name === AUTO_BUTCHER && !on) this.leaveBodies(); },
  };

  private get ctx(): InitContext { if (this.initCtx === null) throw new Error('09 before init'); return this.initCtx; }
  private get map(): Map3D { if (this.world === null) throw new Error('09 before init'); return this.world.map; }
  private get buildings(): BuildingsReader { return this.ctx.readers.of<BuildingsReader>('14'); }
  private get items(): ItemsReader { return this.ctx.readers.of<ItemsReader>('13'); }
  private get plants(): PlantsReader { return this.ctx.readers.of<PlantsReader>('07'); }
  private get animals(): AnimalsReader { return this.ctx.readers.of<AnimalsReader>('08'); }
  private speciesIndex(s: string | number): number { return typeof s === 'number' ? s : this.ctx.registry.table('creatures').index(s); }
  private row(s: string | number): SpeciesRow | undefined { return this.animals.def(s); }

  override init(ctx: InitContext): void {
    this.world = ctx.world; this.initCtx = ctx; this.rng = ctx.rng;
    const species = ctx.registry.table<SpeciesRow>('creatures');
    for (let i = 1; i <= species.size; i += 1) {
      const row = species.byIndex(i) as SpeciesRow;
      // What leaves no corpse is no game: a barrow's keeper is `wild` and `neutral` by its row. The only one of its kind (08 § The pale hart) is the player's to choose.
      if (row.factionDefault === 'wild' && row.flags?.noCorpse !== true && row.flags?.only !== true && (row.temper === 'timid' || row.temper === 'neutral') && row.size >= HUNT_MIN_SIZE) this.huntable.add(i);
    }
    this.rebuildBodies();
    this.readerRef = {
      isHuntable: (s) => this.huntable.has(this.speciesIndex(s)),
      armed: () => this.armed(),
      huntTargets: () => this.animals.wildList().filter((id) => this.huntable.has(this.world?.entities.get(id, C.Creature)?.species ?? 0) && !this.hunterAssignments.has(id)),
      huntSkill: (s) => this.huntSkill(s),
      shooting: (id) => this.shooting(id),
      anybodyHunts: (s) => this.anybody.has(this.speciesIndex(s)),
      mayHunt: (id, animal) => {
        const species = this.world?.entities.get(animal, C.Creature)?.species ?? 0;
        const need = this.huntSkill(species);
        return need === 0 || this.anybody.has(species) || (this.shooting(id) >= need && this.company(animal) === 0);
      },
      company: (id) => this.company(id),
      waterBodyAt: (tile) => { this.ensureBodies(); const id = this.bodyOfTile.get(tile); return id === undefined ? undefined : this.body(id); },
      fishPool: (id) => { this.ensureBodies(); return this.body(id)?.fishPool ?? 0; },
      canFishAt: (tile) => this.canFishAt(tile),
      bankBody: (tile) => {
        const water = this.canFishAt(tile) ? this.waterOfBank(tile) : -1;
        const id = water < 0 ? undefined : this.bodyOfTile.get(water);
        return id === undefined ? undefined : this.body(id);
      },
      fishableWater: () => this.fishableWater(),
      butcherYields: (s) => {
        const row = this.row(s);
        return { ...butcherYields(row?.size ?? 0, row?.shell === true, false, false, (row?.meatValue ?? 0) > 0, (row?.hideValue ?? 0) > 0),
          parts: butcherParts(row?.butcherParts) };
      },
    };
    ctx.register.jobProducer(this.producer);
    ctx.register.announcement('FishPoolDepleted', { severity: 'note', stringKey: 'announce.fish_pool_depleted' });
    // `09` § Registrations: "`HuntKill` note, … `HuntAbandoned { no_ammo }` and `{ no_weapon }` alerts" (T-M7-10).
    ctx.register.announcement('HuntKill', { severity: 'note', stringKey: 'announce.hunt_kill' });
    ctx.register.announcement('HuntAbandoned', { severity: 'alert', stringKey: 'announce.hunt_no_ammo',
      oneOf: { field: 'reason', values: ['no_ammo'] } });
    ctx.register.announcement('HuntAbandoned', { severity: 'alert', stringKey: 'announce.hunt_no_weapon',
      oneOf: { field: 'reason', values: ['no_weapon'] } });
    ctx.register.announcement('HuntAbandoned', { severity: 'note', stringKey: 'announce.hunt_escaped',
      oneOf: { field: 'reason', values: ['escaped'] } });
    ctx.register.announcement('HuntAbandoned', { severity: 'note', stringKey: 'announce.hunt_held',
      oneOf: { field: 'reason', values: ['held'] } });
    ctx.register.inspector('zone', { id: 'fishing', order: 30 });
    ctx.register.inspector('zone', { id: 'gather', order: 31 });
  }

  private rebuildBodies(): void {
    const old = this.bodies.slice();
    const oldAt = new Map(this.bodyOfTile);
    const built = floodBodies(this.map, ++this.version);
    const overlap = new Map<number, Map<number, number>>();
    for (const [tile, tempId] of built.bodyOfTile) {
      const oldId = oldAt.get(tile);
      if (oldId === undefined) continue;
      const counts = overlap.get(tempId) ?? new Map<number, number>();
      counts.set(oldId, (counts.get(oldId) ?? 0) + 1);
      overlap.set(tempId, counts);
    }
    const stable = new Map<number, number>();
    const used = new Set<number>();
    for (const body of built.bodies) {
      const candidates = Array.from(overlap.get(body.id) ?? []).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
      const prior = candidates.find(([id]) => !used.has(id))?.[0];
      const id = prior ?? this.nextBodyId++;
      stable.set(body.id, id); used.add(id);
      const previous = prior === undefined ? undefined : old.find((b) => b.id === prior);
      if (previous !== undefined && previous.tileCount >= MIN_FISHING_TILES) {
        body.fishPool = Math.min(body.fishPool, body.fishPool * previous.fishPool / (previous.tileCount * FISH_PER_TILE));
      }
      body.id = id;
    }
    this.bodies.splice(0, this.bodies.length, ...built.bodies);
    this.bodyOfTile.clear();
    for (const [tile, tempId] of built.bodyOfTile) this.bodyOfTile.set(tile, stable.get(tempId) as number);
    this.bodiesStale = false;
  }
  private body(id: number): WaterBody | undefined { return this.bodies.find((b) => b.id === id); }
  private ensureBodies(): void { if (this.bodiesStale) this.rebuildBodies(); }

  private waterOfBank(tile: TileIndex): number {
    return waterOfBank(this.map, tile);
  }
  private fishableWater(): 'river' | 'lake' | 'sea' | null {
    const { bodies, bodyOfTile } = floodBodies(this.map, 0);
    const banked = new Set<number>();
    for (const [tile, body] of bodyOfTile) {
      if (!banked.has(body) && cardinal(this.map, tile).some((n) => this.canFishAt(n))) banked.add(body);
    }
    let best: WaterBody | undefined;
    for (const body of bodies) {
      if (body.kind === 'cavern' || body.tileCount < MIN_FISHING_TILES || !banked.has(body.id)) continue;
      if (best === undefined || body.tileCount > best.tileCount) best = body;
    }
    return best === undefined ? null : best.kind === 'river' || best.kind === 'sea' ? best.kind : 'lake';
  }
  private canFishAt(tile: TileIndex): boolean {
    return this.map.validIndex(tile) && this.ctx.readers.pathing.passable(tile, 'walker') && this.waterOfBank(tile) >= 0;
  }

  override tick(ctx: TickContext): void {
    if (!this.dailyDue) return;
    this.dailyDue = false;
    for (const body of this.bodies) {
      if (body.tileCount < MIN_FISHING_TILES) continue;
      const capacity = body.tileCount * FISH_PER_TILE;
      body.fishPool = Math.min(capacity, body.fishPool + capacity * FISH_REGEN_PERCENT * (body.kind === 'river' || body.kind === 'sea' ? 2 : 1) / 100);
    }
    for (const id of this.buildings.zonesOfType('gather')) {
      const zone = this.buildings.zone(id);
      if (zone === undefined) continue;
      const priority = typeof zone.settings['priority'] === 'number' ? zone.settings['priority'] as number : PRIORITY_DEFAULT;
      // 09 § Gathering: mature shrubs, and every web (a spider ranch's silk, collected daily).
      for (const tile of zone.tiles) {
        if (this.map.designationAt(tile) !== Designation.None) continue;
        if (this.plants.shrubReady(tile) || this.map.hasFlag(tile, TileFlag.Web)) ctx.terrain.setDesignation(tile, Designation.Gather, priority);
      }
    }
  }

  override handle(event: GameEvent, ctx?: TickContext): void {
    if (event.type === 'JobCompleted' && event['jobType'] === 'gather' && ctx !== undefined) this.sting(event, ctx);
    if (event.type === 'HabitActed') {
      // 08 § Habits, `fish`: an animal's catch comes out of its water's pool.
      const body = typeof event['bodyId'] === 'number' ? this.body(event['bodyId']) : undefined;
      if (body !== undefined) body.fishPool = Math.max(0, body.fishPool - 1);
    } else if (event.type === 'DayPassed') this.dailyDue = true;
    else if (event.type === 'ZoneChanged' && event['zoneType'] === 'gather' && ctx !== undefined) {
      this.bodiesStale = true;
      // § Gathering: what was marked in a zone that is gone, or on the tiles cut off it, is gathered no more.
      const left = event['change'] === 'removed' ? event['tiles'] : event['left'];
      for (const tile of Array.isArray(left) ? left as TileIndex[] : []) {
        if (this.map.designationAt(tile) === Designation.Gather) ctx.terrain.setDesignation(tile, Designation.None, 0);
      }
    }
    else if (event.type === 'TilesChanged' || event.type === 'FluidsChanged' || event.type === 'ZoneChanged') this.bodiesStale = true;
    else if (event.type === 'JobStarted' && event['jobType'] === 'fish') this.ensureBodies();
    else if (event.type === 'JobStarted' && event['jobType'] === 'hunt') this.hunterAssignments.set(event['target'] as number, event['workerId'] as number);
    else if ((event.type === 'JobCompleted' || event.type === 'JobCancelled') && event['jobType'] === 'hunt') this.hunterAssignments.delete(event['target'] as number);
    else if (event.type === 'HuntKill') this.hunterAssignments.delete(event['targetId'] as number);
    else if (event.type === 'CreatureCaged' && ctx !== undefined && ctx.readers.has('11')) {
      // § Hunting: one in a cage is no quarry; a hunter already after it finds that out himself.
      const job = ctx.readers.of<JobsReader>('11').byKey(`hunt:${event['creatureId'] as number}`);
      if (job !== undefined && job.workerId === 0) ctx.jobs.cancel(job.id, 'target_gone');
    } else if (event.type === 'CreatureDied' || event.type === 'AnimalLeft') this.hunterAssignments.delete(event['id'] as number);
  }

  /**
   * `09` § Gathering: `gather` on a shrub whose row is tagged `stings` (the wild nettle) stings the
   * gatherer with `NETTLE_STING_PERMILLE`, on its own stream (`09.stings`), drawn only for such a
   * shrub, so a game without nettles draws the same numbers.
   */
  private sting(event: GameEvent, ctx: TickContext): void {
    const tile = event['target'];
    const worker = event['workerId'];
    if (typeof tile !== 'number' || typeof worker !== 'number' || !ctx.readers.has('07')) return;
    const plants = this.plants;
    const row = plants.def(plants.speciesAt(tile));
    if (row?.kind !== 'shrub' || row.tags?.includes('stings') !== true) return;
    if (!ctx.world.rngFor(STINGS_STREAM).chance(NETTLE_STING_PERMILLE)) return;
    ctx.emit({ type: 'Stung', id: worker, source: 'nettle' });
  }

  override applyCommand(cmd: Command): CommandResult {
    if (cmd.type !== 'SetHuntable') return reject('not_found');
    const s = cmd['species']; const on = cmd['on'];
    if ((typeof s !== 'string' && typeof s !== 'number') || typeof on !== 'boolean' || (cmd['anybody'] !== undefined && typeof cmd['anybody'] !== 'boolean')) return reject('not_found');
    if (typeof s === 'string' && !this.ctx.registry.table('creatures').has(s)) return reject('not_found');
    const idx = this.speciesIndex(s);
    const row = this.row(idx);
    if (row === undefined) return reject('not_found');
    // 09 § Hunting: every species with wild members may be hunted, a domestic kind that lives wild in
    // herds too (a wild yak, a reindeer); its tame members are never quarry (`huntTargets` lists the wild).
    if (on && !this.canBeWild(idx, row)) return reject('precondition_failed');
    if (on && cmd['anybody'] === true && this.huntSkill(idx) > 0) this.anybody.add(idx);
    else this.anybody.delete(idx);
    if (on) {
      this.huntable.add(idx);
      this.ctx.world.services.jobs.trigger?.('no_hunter');
      // Turned on anew, it is said of each of them.
      for (const id of [...this.spared.keys()]) if (this.world?.entities.get(id, C.Creature)?.species === idx) this.spared.delete(id);
    } else {
      this.huntable.delete(idx);
      this.callOffDue = true;
      this.callOffHunts();
    }
    return OK;
  }

  /** A species whose row is wild, that lives wild in herds, or that has wild members on the map now. */
  private canBeWild(idx: number, row: SpeciesRow): boolean {
    if (row.factionDefault === 'wild' || row.herd !== undefined) return true;
    const entities = this.world?.entities;
    return this.animals.wildList().some((id) => entities?.get(id, C.Creature)?.species === idx);
  }

  /** § Hunting, *What fights back*: by the temper of its row (08 § Wild behavior); a `neutral` or `timid` animal runs from who strikes it. */
  private huntSkill(species: string | number): number {
    return HUNT_SKILL[this.row(species)?.temper ?? ''] ?? 0;
  }

  private shooting(id: EntityId): number {
    const levels = this.world?.entities.get(id, C.Skills)?.level;
    this.launcherSkills ??= ['crossbow', 'bow'].map((skill) => this.ctx.registry.table('skills').index(skill));
    return Math.max(0, ...this.launcherSkills.map((k) => levels?.[k] ?? 0));
  }

  private company(id: EntityId): number {
    const entities = this.ctx.world.entities;
    const species = entities.get(id, C.Creature)?.species ?? 0;
    const at = entities.get(id, C.Position);
    if (at === undefined || this.huntSkill(species) === 0) return 0;
    return this.animals.bySpecies(species, true).filter((other) => {
      const p = other === id || !entities.alive(other) ? undefined : entities.get(other, C.Position);
      return p !== undefined && p.z === at.z && Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) <= HUNT_COMPANY_TILES;
    }).length;
  }

  /** `foraging.armed()`: the hall has a bow or a crossbow, in stock, in hand or given to a soldier. */
  private armed(): boolean {
    if (!this.ctx.readers.has('13')) return true;
    this.launcherTypes ??= this.ctx.registry.table<{ id: string; category?: string }>('items').ids()
      .map((id) => this.ctx.registry.table('items').index(id)).filter((i) => this.ctx.registry.table<{ id: string; category?: string }>('items').byIndex(i)?.category === 'weapon/ranged');
    return this.items.ofTypes(this.launcherTypes).some((id) => ((this.items.get(id)?.flags ?? 0) & (ItemFlag.Merchant | ItemFlag.Foreign)) === 0);
  }

  /** The hunts made while the hall had a weapon for them, and that nobody has begun. */
  private dropHunts(ctx: TickContext): void {
    if (!ctx.readers.has('11')) return;
    const jobs = ctx.readers.of<JobsReader>('11');
    for (const id of this.animals.wildList()) {
      const state = jobs.stateByKey(`hunt:${id}`);
      if (state === 'open' || state === 'blocked') ctx.jobs.cancel(jobs.byKey(`hunt:${id}`)?.id ?? 0, 'target_invalid');
    }
  }

  /**
   * § Hunting (play-test 61): the hunts of the kinds the player hunts no more end, those under way too, and the hunter
   * comes home with his dogs. Two are let be: one whose quarry is dead, which is brought in, and one whose hunter the
   * quarry or another of its kind has turned on, until it lets go of him: he does not turn his back on it.
   */
  private callOffHunts(): void {
    this.callOffDue = false;
    if (!this.ctx.readers.has('11')) return;
    const { entities, services } = this.ctx.world;
    const jobs = this.ctx.readers.of<JobsReader>('11');
    const wild = this.animals.wildList();
    for (const id of wild) {
      const species = entities.get(id, C.Creature)?.species ?? 0;
      if (this.huntable.has(species) || !entities.alive(id) || jobs.stateByKey(`hunt:${id}`) === null) continue;
      const job = jobs.byKey(`hunt:${id}`) as Job;
      const hunter = job.workerId;
      if (hunter !== 0) {
        if (typeof job.data['diedTick'] === 'number') continue;
        const on = wild.some((beast) => services.combat?.targetOf(beast) === hunter && entities.get(beast, C.Creature)?.species === species);
        if (on) {
          this.callOffDue = true;
          continue;
        }
        for (const dog of entities.with(C.Tame)) {
          const tame = entities.get(dog, C.Tame);
          if ((tame?.petOf === hunter || tame?.assignedTo === hunter) && tame.trained === 'hunting' && services.combat?.targetOf(dog) === id) services.combat.setTarget(dog, 0);
        }
      }
      services.jobs.cancel(job.id, 'target_invalid');
    }
  }

  /** Whether some dwarf at home can walk to the tile. */
  private reached(ctx: TickContext, tile: TileIndex): boolean {
    const { pathing } = ctx.readers;
    return ctx.readers.has('10') && ctx.readers.of<DwarvesReader>('10').adults().some((id) => {
      const p = ctx.world.entities.get(id, C.Position);
      return p !== undefined && pathing.reachable(this.map.index(p.x, p.y, p.z), tile, 'walker');
    });
  }

  /** The bank a zone is fished from: its first that a dwarf can walk to (a zone over a river has two sides), else its first, whose job says that nobody can. */
  private bankOf(ctx: TickContext, tiles: readonly TileIndex[]): { bank: TileIndex; reached: boolean } | undefined {
    let first: TileIndex | undefined;
    for (const tile of tiles) {
      if (!this.canFishAt(tile)) continue;
      if (this.reached(ctx, tile)) return { bank: tile, reached: true };
      first ??= tile;
    }
    return first === undefined ? undefined : { bank: first, reached: false };
  }

  /** The butcher's shop that bodies are brought to: the first that a dwarf can walk to, else the first; none built: undefined. */
  private shop(ctx: TickContext): { id: EntityId; tile: TileIndex; reached: boolean } | undefined {
    const built = this.buildings.byType('butcher').flatMap((id) => {
      const b = this.buildings.get(id);
      return b?.state === 'built' && b.origin >= 0 ? [{ id, tile: b.origin }] : [];
    });
    const near = built.find((b) => this.reached(ctx, b.tile));
    return near !== undefined ? { ...near, reached: true } : built[0] === undefined ? undefined : { ...built[0], reached: false };
  }

  /** Job producer: one fishing job per zone; butcher every eligible corpse at a built workshop. */
  produce(ctx: TickContext, sinkIn: unknown): void {
    const sink = sinkIn as JobSink;
    // T-1677: without a bow or a crossbow in the hall nobody hunts, and no hunt waits for one.
    const armed = this.armed();
    if (!armed) this.dropHunts(ctx);
    if (this.callOffDue) this.callOffHunts();
    for (const [id, until] of this.spared) if (ctx.tick >= until || !ctx.world.entities.alive(id)) this.spared.delete(id);
    for (const animalId of armed ? this.readerRef?.huntTargets() ?? [] : []) {
      if (!ctx.world.entities.alive(animalId) || this.spared.has(animalId)) continue;
      const key = `hunt:${animalId}`;
      if (sink.exists(key)) continue;
      const pos = ctx.world.entities.get(animalId, C.Position);
      if (pos === undefined) continue;
      const targetTile = this.map.index(pos.x, pos.y, pos.z);
      sink.create(key, {
        type: 'hunt',
        target: { kind: 'entity', ref: animalId },
        workTile: 'ranged',
        tool: 'ranged',
        data: { animal: animalId, anchorTile: targetTile },
      });
    }

    for (const id of this.buildings.zonesOfType('fishing')) {
      if (ctx.tick < (this.nextFishTick.get(id) ?? 0)) continue;
      const zone = this.buildings.zone(id);
      const found = this.bankOf(ctx, zone?.tiles ?? []);
      if (found === undefined) continue;
      const { bank } = found;
      const water = this.waterOfBank(bank);
      let bodyId = this.bodyOfTile.get(water);
      if (bodyId === undefined && this.bodiesStale) { this.ensureBodies(); bodyId = this.bodyOfTile.get(water); }
      const body = bodyId === undefined ? undefined : this.body(bodyId);
      if (body === undefined || body.fishPool < 1) continue;
      const key = `fish:${id}`;
      const old = sink.byKey(key);
      if (old !== undefined) {
        // It waits at a bank that nobody can walk to, with one that somebody can.
        if (old.workerId !== 0 || old.blockedReason !== 'unreachable' || !found.reached || old.data['bank'] === bank) continue;
        sink.cancel(old.id, 'target_invalid');
      }
      sink.create(key, { type: 'fish', target: { kind: 'zone', ref: id }, workTile: bank, data: { bank, anchorTile: bank } });
    }
    if (ctx.readers.has('11') && !ctx.readers.of<JobsReader>('11').standingOrder(AUTO_BUTCHER)) {
      // One that its butcher gave back since is called off too.
      this.leaveBodies();
      return;
    }
    const shop = this.shop(ctx);
    for (const corpse of ctx.world.entities.with(C.Corpse, C.Item)) {
      const key = `butcher:${corpse}`;
      const old = sink.byKey(key);
      // Its shop has been taken apart, or nobody can walk there and there is one where they can.
      if (old !== undefined && old.workerId === 0 && old.data['workshop'] !== shop?.id &&
        (this.buildings.get(old.data['workshop'] as EntityId)?.state !== 'built' || (old.blockedReason === 'unreachable' && shop?.reached === true))) sink.cancel(old.id, 'target_invalid');
      if (shop === undefined) continue;
      const c = ctx.world.entities.get(corpse, C.Corpse);
      const row = c === undefined ? undefined : this.row(c.species);
      if (row?.flags['butcherable'] !== true) continue;
      // `items.md` § Refuse: an animal skeleton still yields `bone_pile` when butchered.
      if (this.items.rotStage(corpse) > BUTCHER_ROT_LIMIT && this.items.def(this.items.get(corpse)?.type ?? 0)?.id !== 'skeleton') continue;
      if (sink.exists(key)) continue;
      sink.create(key, { type: 'butcher', target: { kind: 'entity', ref: corpse }, workTile: shop.tile,
        inputs: [{ filter: { itemId: corpse }, count: 1 }], data: { corpse, workshop: shop.id, anchorTile: shop.tile, deliveryTile: shop.tile } });
    }
  }

  /** The butchering of each body that nobody is at is called off. */
  private leaveBodies(): void {
    if (!this.ctx.readers.has('11')) return;
    const jobs = this.ctx.readers.of<JobsReader>('11');
    for (const corpse of this.ctx.world.entities.with(C.Corpse, C.Item)) {
      const job = jobs.byKey(`butcher:${corpse}`);
      if (job !== undefined && (job.state === 'open' || job.state === 'blocked')) this.ctx.world.services.jobs.cancel(job.id, 'target_invalid');
    }
  }

  onComplete(jobIn: unknown, ctx: TickContext): void {
    const job = jobIn as Job;
    const type = this.ctx.registry.table('jobTypes').idOf(job.type);
    if (type === 'fish') this.completeFish(job, ctx);
    else if (type === 'butcher') this.completeButcher(job, ctx);
    else if (type === 'hunt' && typeof job.data['fieldButcher'] === 'number') this.completeFieldButcher(job, ctx);
  }
  private completeFish(job: Job, ctx: TickContext): void {
    this.ensureBodies();
    const bank = job.data['bank'] as number;
    const water = this.waterOfBank(bank);
    const bodyId = this.bodyOfTile.get(water);
    const body = bodyId === undefined ? undefined : this.body(bodyId);
    const skillIndex = ctx.registry.table('skills').index('fishing');
    const skill = ctx.world.entities.get(job.workerId, C.Skills)?.level[skillIndex] ?? 0;
    if (body === undefined || body.fishPool < 1 || !this.canFishAt(bank) || !(this.rng as RngStream).chance(FISH_BASE_PERMILLE + skill * FISH_PER_SKILL)) {
      this.nextFishTick.set(job.target.ref, ctx.tick + FISH_RETRY_TICKS);
      return;
    }
    body.fishPool -= 1;
    const material = ctx.registry.table('materials').index(FISH_MATERIAL[body.kind]);
    ctx.spawn.item(ctx.registry.table('items').index(FISH_ITEM), material, bank, 1);
    ctx.emit({ type: 'FishCaught', fisherId: job.workerId, bodyId: body.id, species: FISH_MATERIAL[body.kind].replace('_meat', '') });
    if (body.fishPool < 1) ctx.emit({ type: 'FishPoolDepleted', bodyId: body.id });
  }
  private completeButcher(job: Job, ctx: TickContext): void {
    this.butcher(ctx, job.data['corpse'] as number, job.data['anchorTile'] as number, 100, job.data['workshop']);
  }
  /** 09 § Hunting: the hunter butchered its quarry where it lay, too big to carry, at `FIELD_BUTCHER_PERCENT`. */
  private completeFieldButcher(job: Job, ctx: TickContext): void {
    const corpse = job.data['fieldButcher'] as number;
    const tile = this.items.tileOf(corpse);
    if (!ctx.world.entities.alive(corpse) || tile < 0) return;
    this.butcher(ctx, corpse, tile, FIELD_BUTCHER_PERCENT, 0);
  }
  /** 09 § Butchery: the corpse's products on `tile`, meat, hide, bone and fat at `percent`; `ButcheryDone`. */
  private butcher(ctx: TickContext, corpse: number, tile: number, percent: number, workshopId: unknown): void {
    const c = ctx.world.entities.get(corpse, C.Corpse);
    const row = c === undefined ? undefined : this.row(c.species);
    if (c === undefined || row === undefined) return;
    const rotten = this.items.rotStage(corpse) >= BUTCHER_ROT_LIMIT;
    // 09 § Butchery: a species with no meat or hide in its row gives none; its butcher parts come
    // whole, and none from a rotten corpse.
    const whole = butcherYields(row.size, row.shell === true, c.juvenile === true, rotten, row.meatValue > 0, row.hideValue > 0);
    const counts = percent === 100 ? whole : fieldYields(whole, percent);
    const parts = butcherParts(row.butcherParts, rotten);
    const yieldCounts = { ...counts, parts };
    const itemTypes = ctx.registry.table('items'); const materials = ctx.registry.table('materials');
    const spawn = (type: string, material: string, count: number): void => { if (count > 0) ctx.spawn.item(itemTypes.index(type), materials.index(material), tile, count); };
    spawn('raw_meat', `${row.id}_meat`, yieldCounts.meat);
    spawn('raw_hide', `${row.id}_hide`, yieldCounts.hide);
    spawn('bone_pile', 'bone', yieldCounts.bone);
    spawn('fat', 'tallow', yieldCounts.fat);
    spawn('skull', 'skull_bone', yieldCounts.skull);
    spawn('shell_piece', `${row.id}_shell`, yieldCounts.shell);
    for (const part of parts) spawn(part.item, part.material, part.count);
    ctx.world.services.items?.destroy(corpse, 'butchered');
    ctx.emit({ type: 'ButcheryDone', workshopId, species: row.id, yields: yieldCounts });
  }
  workCentiTicks(jobIn: unknown): number | undefined {
    const job = jobIn as Job;
    const type = this.ctx.registry.table('jobTypes').idOf(job.type);
    return type === 'fish' ? FISH_TICKS * 100 : type === 'butcher' ? BUTCHER_TICKS * 100 : undefined;
  }

  override reader(): ForagingReader { if (this.readerRef === null) throw new Error('09 reader before init'); return this.readerRef; }
  serialize(): ForagingStateV1 {
    return { stateVersion: 1, huntable: Array.from(this.huntable).sort((a,b)=>a-b), ...(this.anybody.size === 0 ? {} : { anybody: Array.from(this.anybody).sort((a, b) => a - b) }),
      hunterAssignments: Array.from(this.hunterAssignments).sort((a,b)=>a[0]-b[0]),
      waterBodies: this.bodies.map((b)=>({...b})), bodyOfTile: Array.from(this.bodyOfTile).sort((a,b)=>a[0]-b[0]),
      bodiesStale: this.bodiesStale, version: this.version, nextBodyId: this.nextBodyId,
      nextFishTick: Array.from(this.nextFishTick).sort((a,b)=>a[0]-b[0]),
      dailyDue: this.dailyDue, ...(this.spared.size === 0 ? {} : { spared: Array.from(this.spared).sort((a, b) => a[0] - b[0]) }), rng: (this.rng as RngStream).state() };
  }
  deserialize(state: ForagingStateV1, ctx: InitContext): void {
    if (this.world === null) this.init(ctx);
    this.huntable.clear(); for (const s of state.huntable) this.huntable.add(s);
    this.anybody.clear(); for (const s of state.anybody ?? []) this.anybody.add(s);
    this.callOffDue = true;
    this.hunterAssignments.clear(); for (const [a,b] of state.hunterAssignments) this.hunterAssignments.set(a,b);
    this.bodies.splice(0, this.bodies.length, ...state.waterBodies.map((b)=>({...b})));
    this.bodyOfTile.clear(); for (const [tile,id] of state.bodyOfTile) this.bodyOfTile.set(tile,id);
    this.bodiesStale = state.bodiesStale; this.version = state.version; this.nextBodyId = state.nextBodyId;
    this.nextFishTick.clear(); for (const [id,tick] of state.nextFishTick) this.nextFishTick.set(id,tick);
    this.spared.clear(); for (const [id, until] of state.spared ?? []) this.spared.set(id, until);
    this.dailyDue = state.dailyDue; (this.rng as RngStream).setState(state.rng);
  }
}
