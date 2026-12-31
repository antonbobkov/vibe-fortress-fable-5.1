/**
 * 03's job producer: `02-systems/03-terrain-and-mining.md` § Digging as a job, § Tile transitions,
 * § Discovery; `03-content/jobs.md` § Terrain.
 *
 * Every designation becomes one job (`<jobType>:<tile>`) with the designation's priority; a job
 * whose designation is removed or changed is cancelled (`target_invalid`); a job the player cancels
 * clears its designation, so it is not made again. `onComplete` applies the transition through the
 * terrain API, drops the item, and emits `MineralMined`, `VeinFound`, `DeepsilverMined`,
 * `CavernBreached` and `TreeFelled`. Experience is 10's, on `JobCompleted`.
 */

import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { FLUID_DEEP_LEVEL } from '@core/constants';
import { Designation, FluidType, TileFlag, TileKind, isSolidBottomed } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { JobProducer, ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, Priority, TileIndex } from '@core/types';
import { underWater } from '@core/wading';
import type { ItemArtEffect } from '@systems/items/artifacts';
import { artifactEffects } from '@systems/items/item-effects';
import type { Job, JobSink, JobsReader } from '@systems/jobs';
import type { WorkshopsReader } from '@systems/workshops/reader';
import type { TerrainCore } from './api';
import { noticeOre, stepsTo } from './ore-signs';
import type { DesignationWork } from './reader';
import {
  BLAST_GREAT_KEGS,
  BLAST_GREAT_PACK_TICKS,
  BURST_RUNE_SET_TICKS,
  BLAST_PACK_TICKS,
  CHANNEL_BASE_TICKS,
  CHOP_BASE_TICKS,
  DIG_BASE_TICKS,
  ENGRAVE_BASE_TICKS,
  GATHER_BASE_TICKS,
  ICE_HARVEST_TICKS,
  IGNITE_TICKS,
  MINING_STONE_DROP_PERMILLE,
  SMOOTH_BASE_TICKS,
  SOIL_DROP_PERMILLE,
  STEP_OFF_LOOK,
} from './constants';
import { clearPlantTransition, cutsWardstone, iceDesignationHolds, levelsRamp, precondition, transition, type DropSpec, type TransitionRolls } from './rules/transitions';
import { chooseScene, type Carved, type Scene } from './rules/carving';
import { rollQuality } from './rules/engrave';
import { HARVEST_SEED_BONUS } from '@systems/dwarves/constants';
import { goodSeed } from '@systems/dwarves/good-seed';
import type { Engraving } from './state';
import { GIANT_BONE } from './generate/boneyards';

/** `03` § Digging as a job: the job type of each designation. */
export const JOB_TYPE_OF: Readonly<Partial<Record<Designation, string>>> = Object.freeze({
  [Designation.Dig]: 'dig',
  [Designation.Channel]: 'channel',
  [Designation.StairsUp]: 'carve_stairs',
  [Designation.StairsDown]: 'carve_stairs',
  [Designation.StairsUpDown]: 'carve_stairs',
  [Designation.Ramp]: 'carve_ramp',
  [Designation.Smooth]: 'smooth',
  [Designation.Engrave]: 'engrave',
  [Designation.Remove]: 'remove_construction',
  [Designation.Chop]: 'chop',
  [Designation.Gather]: 'gather',
  [Designation.HarvestIce]: 'harvest_ice',
  [Designation.Ignite]: 'ignite',
  [Designation.Blast]: 'pack_charge',
});

/** `03` § Setting a fire: the item an `ignite` job fetches and spends. */
const FIREBRAND = 'firebrand';
/** `03` § Blasting: the item a `pack_charge` job fetches and packs. */
export const POWDER_KEG = 'powder_keg';

/** `03` § Sealed vaults: the metal of the only pick that cuts wardstone. */
export const WARD_PICK_METAL = 'deepsilver';

/** The job states in which a worker holds the job. */
const ASSIGNED_STATES: ReadonlySet<string> = new Set(['claimed', 'fetching', 'travelling', 'working', 'completing']);

export function jobKey(kind: Designation, tile: TileIndex): string {
  return `${JOB_TYPE_OF[kind] ?? 'none'}:${tile}`;
}

/**
 * Where the worker stands (`jobs.md` workTile; `03` § Digging as a job: "adjacent (8-neighborhood
 * on the same level, or on the tile itself for channel, stairs_down and smoothing)"): `at` for a
 * channel, down stairs, and smoothing or engraving a floor; `adjacent` otherwise.
 */
export function workTileOf(kind: Designation, targetKind: TileKind): 'at' | 'adjacent' {
  if (kind === Designation.Channel || kind === Designation.StairsDown) return 'at';
  if ((kind === Designation.Smooth || kind === Designation.Engrave) && targetKind !== TileKind.Wall) return 'at';
  return 'adjacent';
}

/** The work time in hundredths of a tick (`jobs.md` § Terrain baseTicks column). */
export function workCentiTicksFor(kind: Designation, hardness: number): number {
  switch (kind) {
    case Designation.Dig:
    case Designation.Ramp:
      return DIG_BASE_TICKS * hardness;
    case Designation.Channel:
      return CHANNEL_BASE_TICKS * hardness;
    case Designation.StairsUp:
    case Designation.StairsDown:
    case Designation.StairsUpDown:
      // `DIG_BASE_TICKS × 1.2 × hardness/100`.
      return (DIG_BASE_TICKS * 12 * hardness) / 10;
    case Designation.Smooth:
      return SMOOTH_BASE_TICKS * 100;
    case Designation.Engrave:
      return ENGRAVE_BASE_TICKS * 100;
    case Designation.Remove:
      return (DIG_BASE_TICKS * 100) / 2;
    case Designation.Chop:
      // `CHOP_BASE_TICKS × max(100, hardness)/100` of the tree's wood: ironwood (200) takes twice.
      return CHOP_BASE_TICKS * Math.max(100, hardness);
    case Designation.Gather:
      return GATHER_BASE_TICKS * 100;
    case Designation.HarvestIce:
      return ICE_HARVEST_TICKS * 100;
    case Designation.Ignite:
      return IGNITE_TICKS * 100;
    case Designation.Blast:
      return BLAST_PACK_TICKS * 100;
    case Designation.None:
    case Designation.Harvest:
      return 100;
    default:
      return 100;
  }
}

function designationOfJob(job: Job): Designation {
  const d = job.data['designation'];
  return typeof d === 'number' ? (d as Designation) : Designation.None;
}

export class TerrainProducer implements JobProducer {
  readonly id = 'terrain';
  private seenVersion = -1;

  /** True while the designations have not changed since the last scan (saved by 03, D-082). */
  get current(): boolean {
    return this.seenVersion === this.core.designationsVersion;
  }

  /** On load: the scan state as saved, so a loaded game rescans exactly when the saved one would. */
  set current(value: boolean) {
    this.seenVersion = value ? this.core.designationsVersion : -1;
  }

  constructor(
    private readonly core: TerrainCore,
    private readonly readers: ReaderSetLike,
    private readonly rng: RngStream,
    /**
     * `03` § Tile transitions: the soil drop's own stream, `03.soil_drop`, asked for only when such
     * a tile is dug, so a game that digs none never creates it and draws the same numbers.
     */
    private readonly soilRng: (() => RngStream) | null = null,
    /** An artifact's `dig_bonus_drop`: its own stream, asked for only when such a pick digs stone. */
    private readonly gemRng: (() => RngStream) | null = null,
  ) {}

  private get map(): TerrainCore['host']['map'] {
    return this.core.host.map;
  }

  /** Where the work of a tile's designation stands, from its job's state (23 § Animation). */
  workOf(tile: TileIndex): DesignationWork | null {
    const kind = this.map.designationAt(tile);
    if (kind === Designation.None) return null;
    if (!this.readers.has('11')) return 'queued';
    // `03` § Ice harvesting: a designation on thawed water has no job; it waits for the ice.
    if (this.iceWaiting(tile)) return 'blocked';
    const state = this.readers.of<JobsReader>('11').stateByKey(jobKey(kind, tile));
    if (state === 'blocked') return 'blocked';
    return state !== null && ASSIGNED_STATES.has(state) ? 'assigned' : 'queued';
  }

  /** The progress of the job carrying a tile's designation (for undo and the saved state). */
  progressOf(tile: TileIndex): number {
    if (!this.readers.has('11')) return 0;
    const kind = this.map.designationAt(tile);
    if (kind === Designation.None) return 0;
    return this.readers.of<JobsReader>('11').byKey(jobKey(kind, tile))?.progress ?? 0;
  }

  produce(ctx: TickContext, sinkIn: unknown): void {
    if (this.core.designationsVersion === this.seenVersion) return;
    this.seenVersion = this.core.designationsVersion;
    const sink = sinkIn as JobSink;
    const map = this.map;
    // Jobs whose designation went away or changed are cancelled; priorities follow the grid.
    const jobs = this.readers.of<JobsReader>('11').list().filter((j) => j.producer === this.id);
    for (const job of jobs) {
      const tile = job.target.ref;
      const kind = map.designationAt(tile);
      if (kind === Designation.None || kind !== designationOfJob(job) || this.iceWaiting(tile)) {
        sink.cancel(job.id, 'target_invalid');
        continue;
      }
      const priority = map.designationPriorityAt(tile) as Priority;
      if (priority !== job.priority) sink.setPriority(job.id, priority);
    }
    let dropped = false;
    const items = ctx.registry.table('items');
    const firebrandType = items.has(FIREBRAND) ? items.index(FIREBRAND) : 0;
    const kegType = items.has(POWDER_KEG) ? items.index(POWDER_KEG) : 0;
    const materials = ctx.registry.table('materials');
    const wardPick = materials.has(WARD_PICK_METAL) ? materials.index(WARD_PICK_METAL) : 0;
    for (const tile of this.core.designated.slice()) {
      const kind = map.designationAt(tile);
      const type = JOB_TYPE_OF[kind];
      if (type === undefined) continue;
      const key = jobKey(kind, tile);
      if (sink.exists(key)) continue;
      if (this.iceWaiting(tile)) {
        // Water gone from under a waiting designation (drained, dried) takes the designation with it.
        if (!iceDesignationHolds(map, tile, this.core.host.facts)) {
          this.core.clearDesignation(tile);
          dropped = true;
        }
        continue;
      }
      // `03` § Tile transitions: designated where a built building already blocks the stand.
      if (this.standBlocked(tile)) {
        this.core.clearDesignation(tile);
        dropped = true;
        continue;
      }
      // `03` § Blasting: a `pack_charge` job fetches its charge's kegs (casks, rune) and packs them.
      if (kind === Designation.Blast) {
        const charge = this.core.chargeSpec(tile);
        const itemType = charge.item === POWDER_KEG ? kegType : items.has(charge.item) ? items.index(charge.item) : 0;
        sink.create(key, {
          type,
          priority: map.designationPriorityAt(tile),
          target: { kind: 'tile', ref: tile },
          workTile: workTileOf(kind, map.kindAt(tile)),
          inputs: [{ filter: { type: itemType }, count: charge.count }],
          data: { designation: kind, kegs: charge.strength, ...(charge.rune === undefined ? {} : { rune: charge.rune }), inputUnits: true },
        });
        continue;
      }
      // `03` § Setting a fire: an `ignite` job fetches one firebrand, which it spends.
      const firebrand = kind === Designation.Ignite ? firebrandType : 0;
      // `03` § Sealed vaults: every pick but a deepsilver one rings off wardstone (11's `toolMaterial`).
      const ward = wardPick !== 0 && cutsWardstone(map, tile, kind, this.core.host.facts);
      sink.create(key, {
        type,
        priority: map.designationPriorityAt(tile),
        target: { kind: 'tile', ref: tile },
        workTile: workTileOf(kind, map.kindAt(tile)),
        ...(firebrand === 0 ? {} : { inputs: [{ filter: { type: firebrand }, count: 1 }] }),
        data: firebrand === 0 ? { designation: kind, ...(ward ? { toolMaterial: wardPick } : {}) } : { designation: kind, inputUnits: true },
      });
    }
    // The dropped designations had no job: nothing is left for a rescan to do.
    if (dropped) this.seenVersion = this.core.designationsVersion;
  }

  /** `03` § Ice harvesting: a `harvest_ice` designation whose water is thawed, waiting for the ice. */
  iceWaiting(tile: TileIndex): boolean {
    return this.map.designationAt(tile) === Designation.HarvestIce && !precondition(this.map, tile, Designation.HarvestIce, this.core.host.facts);
  }

  /**
   * A designation worked from its own tile (channel, down stairs, floor smoothing and engraving)
   * that a built building other than a door blocks for walking: nobody can stand there to do it.
   * A locked door blocks only for as long as it is locked.
   */
  standBlocked(tile: TileIndex): boolean {
    const map = this.map;
    const kind = map.designationAt(tile);
    if (JOB_TYPE_OF[kind] === undefined || workTileOf(kind, map.kindAt(tile)) !== 'at' || !this.readers.has('14')) return false;
    const buildings = this.readers.of<{ blocksMovementAt(i: TileIndex, cls: 'walker'): boolean; doorAt(i: TileIndex): boolean }>('14');
    return buildings.blocksMovementAt(tile, 'walker') && !buildings.doorAt(tile);
  }

  onJobEvent(event: GameEvent): void {
    // A job the player cancels takes its designation with it (`11` § Cancellation).
    if (event.type === 'JobCancelled' && event['reason'] === 'player') {
      const tile = event['target'] as TileIndex;
      if (this.map.validIndex(tile)) this.core.clearDesignation(tile);
    }
  }

  /**
   * `03` § Digging as a job: a designation job's priority set in Jobs (`SetJobPriority`) is its
   * tile's designation priority too, as `SetDesignationPriority` would set it, so the next rescan
   * keeps it.
   */
  onPriorityChanged(jobIn: unknown, priority: number): void {
    const job = jobIn as Job;
    const tile = job.target.ref;
    if (!this.map.validIndex(tile)) return;
    const kind = this.map.designationAt(tile);
    if (kind === Designation.None || kind !== designationOfJob(job)) return;
    if (this.map.designationPriorityAt(tile) !== priority) this.core.setDesignation(tile, kind, priority);
  }

  workCentiTicks(jobIn: unknown): number {
    const job = jobIn as Job;
    const tile = job.target.ref;
    // `03` § Blasting: half a day to pack one keg, a day for a great charge (a cask of oil is one),
    // a quarter of a day to set a burst rune, whatever the rock.
    if (designationOfJob(job) === Designation.Blast) {
      if (typeof job.data['rune'] === 'string') return BURST_RUNE_SET_TICKS * 100;
      const kegs = typeof job.data['kegs'] === 'number' ? job.data['kegs'] : 1;
      return (kegs >= BLAST_GREAT_KEGS ? BLAST_GREAT_PACK_TICKS : BLAST_PACK_TICKS) * 100;
    }
    const centi = workCentiTicksFor(designationOfJob(job), this.core.host.facts.hardnessOf(this.map.materialAt(tile)));
    // `03` § Tile transitions: a ramp is levelled in half the time of its wall.
    return designationOfJob(job) === Designation.Dig && levelsRamp(this.map, tile) ? centi / 2 : centi;
  }

  /**
   * Carving stairs in a stairwell: the tile directly above, when it is a down or up/down stair,
   * is also a place to stand for up and up/down stairs (D-058), and the tile directly below, when it
   * is an up or up/down stair, for down and up/down stairs (`03` § Digging as a job).
   */
  extraStandTiles(jobIn: unknown): readonly TileIndex[] {
    const job = jobIn as Job;
    const kind = designationOfJob(job);
    // `03` § Ice harvesting: standing on an ice floor, or from above: the tile directly above the
    // ice and its eight neighbours on that level (the bank a miner reaches down from).
    if (kind === Designation.HarvestIce) {
      const tile = job.target.ref;
      const up = this.map.above(tile);
      const out: TileIndex[] = [];
      if (this.map.kindAt(tile) === TileKind.Floor) out.push(tile);
      if (up >= 0) out.push(up, ...this.map.neighbors8(up));
      return out;
    }
    // `03` § Digging as a job: a ramp is levelled from above too, the miner reaching down from the edge it leads up to.
    if (kind === Designation.Dig && levelsRamp(this.map, job.target.ref) && !underWater(this.map, job.target.ref)) {
      const up = this.map.above(job.target.ref);
      return up >= 0 && this.map.kindAt(up) === TileKind.Open ? this.map.neighbors8(up) : [];
    }
    if (kind !== Designation.StairsUp && kind !== Designation.StairsDown && kind !== Designation.StairsUpDown) return [];
    const tile = job.target.ref;
    const out: TileIndex[] = [];
    const up = this.map.above(tile);
    if (kind !== Designation.StairsDown && up >= 0) {
      const k = this.map.kindAt(up);
      if (k === TileKind.StairsDown || k === TileKind.StairsUpDown) out.push(up);
    }
    // Carving a stairwell from the bottom: a stair that leads down, cut directly over a stair that
    // leads up, is also carved from that stair, its miner reaching up.
    const down = this.map.below(tile);
    if (kind !== Designation.StairsUp && down >= 0) {
      const k = this.map.kindAt(down);
      if (k === TileKind.StairsUp || k === TileKind.StairsUpDown) out.push(down);
    }
    return out;
  }

  /**
   * `03` § Digging as a job, *Away from the water*, and a ramp levelled: of the stand tiles, those above the ramp, which
   * keep the way out; and those farthest from the deep water the tile would let in. Undefined where neither matters.
   */
  finishingStands(jobIn: unknown, stands: readonly TileIndex[]): readonly TileIndex[] | undefined {
    const job = jobIn as Job;
    const kind = designationOfJob(job);
    const tile = job.target.ref;
    if (kind === Designation.Dig && levelsRamp(this.map, tile)) {
      const over = stands.filter((t) => this.map.zOf(t) > this.map.zOf(tile));
      return over.length > 0 ? over : undefined;
    }
    if (kind !== Designation.Dig && kind !== Designation.Ramp && kind !== Designation.StairsUp && kind !== Designation.StairsUpDown) return undefined;
    const water = this.deepWaterBy(tile, false);
    if (water.length === 0) return undefined;
    const best = Math.max(...stands.map((t) => this.clearOf(t, water)));
    return stands.filter((t) => this.clearOf(t, water) === best);
  }

  /** The deep running water the fortress has seen over a tile or at its four sides; for a channel, at those of the tile below too. */
  private deepWaterBy(tile: TileIndex, channel: boolean): TileIndex[] {
    const map = this.map;
    const sides = (dz: number): TileIndex[] => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => map.offset(tile, dx as number, dy as number, dz));
    return [map.above(tile), ...sides(0), ...(channel ? sides(-1) : [])].filter((t) => t >= 0 && map.fluidLevelAt(t) >= FLUID_DEEP_LEVEL &&
      map.fluidTypeAt(t) === FluidType.Water && !map.fluidFrozenAt(t) && map.hasFlag(t, TileFlag.Discovered));
  }

  /** How far a tile is from the nearest of some water, in tiles across; a level above it counts as far as can be. */
  private clearOf(t: TileIndex, water: readonly TileIndex[]): number {
    const p = this.map.unpack(t);
    return Math.min(...water.map((w) => {
      const q = this.map.unpack(w);
      return p.z > q.z ? 99 : Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) * 2 + (p.x !== q.x && p.y !== q.y ? 1 : 0);
    }));
  }

  /** The rolls a transition needs, drawn from 03's stream. Public so the unit tests can sample them. */
  rolls(): TransitionRolls {
    const facts = this.core.host.facts;
    return {
      stoneDrops: () => this.rng.chance(MINING_STONE_DROP_PERMILLE),
      ...(this.soilRng === null ? {} : { soilDrops: () => (this.soilRng as () => RngStream)().chance(SOIL_DROP_PERMILLE) }),
      logs: (species) => {
        const [lo, hi] = facts.logRange(species);
        return this.rng.int(lo, hi);
      },
      gather: (species) => {
        const row = facts.plant(species);
        if (row === undefined || row.yieldItem === undefined || row.yieldMaterial === undefined) return null;
        const [lo, hi] = row.yield ?? [1, 1];
        // 10 § The harvest evening, The seed: the bushes the best came from.
        const count = this.rng.int(lo, hi) + (goodSeed(this.readers, row.yieldMaterial) ? HARVEST_SEED_BONUS : 0);
        // `07` § Shrubs: "and, with `wildSeedPermille`, one seed" of the crop the shrub sows.
        const permille = row.wildSeedPermille ?? 0;
        const sows = row.seedOf;
        const seed = sows !== undefined && permille > 0 && this.rng.chance(permille) ? sows : undefined;
        // `09` § Gathering: a shrub with a second product gives it too, at once (the barrel cactus's fiber).
        const second = row.kind === 'shrub' ? row.secondary : undefined;
        const extra = second === undefined ? undefined : { type: second.item, material: second.material ?? row.yieldMaterial, count: second.count };
        return { type: row.yieldItem, material: row.yieldMaterial, count, ...(seed === undefined ? {} : { seed }), ...(extra === undefined ? {} : { extra }) };
      },
      logMaterial: (species) => facts.logMaterial(species),
    };
  }

  /** `03` § Digging as a job, "On completion". */
  onComplete(jobIn: unknown, ctx: TickContext): void {
    const job = jobIn as Job;
    const core = this.core;
    const map = this.map;
    const facts = core.host.facts;
    const tile = job.target.ref;
    const kind = designationOfJob(job);
    const worker = job.workerId;
    // "When a designation is applied to a tile that no longer matches its precondition …, the
    // designation is cleared silently."
    if (!precondition(map, tile, kind, facts)) {
      // `03` § Ice harvesting: ice that thawed under the pick leaves the designation waiting for it.
      if (kind !== Designation.HarvestIce || !iceDesignationHolds(map, tile, facts)) core.clearDesignation(tile);
      return;
    }
    if (kind === Designation.HarvestIce) {
      this.cutIce(tile, worker, ctx);
      return;
    }
    if (kind === Designation.Ignite) {
      this.lightFire(job, ctx);
      return;
    }
    if (kind === Designation.Blast) {
      this.layCharge(job, ctx);
      return;
    }
    const wasTree = map.kindAt(tile) === TileKind.Tree;
    const material = map.materialAt(tile);
    const materialId = facts.materialId(material);
    const cls = facts.classOf(material);
    // Stairs mine only when carved from rock: cut into a floor or re-carved from stairs, they mine nothing (`03` § Digging as a job).
    const mines =
      (kind === Designation.Dig && map.kindAt(tile) !== TileKind.Ramp) || kind === Designation.Ramp ||
      ((kind === Designation.StairsUp || kind === Designation.StairsUpDown) && map.kindAt(tile) === TileKind.Wall);
    const raw = transition(map, tile, kind, facts, this.rolls(), (m) => facts.isMetal(m), (_, i) => core.floorUnder(i));
    // `remove` returns the item 14 recorded the construction was built from (D-050, T-M2-05).
    const result =
      kind === Designation.Remove
        ? { ...raw, drops: raw.drops.map((d) => ({ ...d, type: core.constructionItemAt(tile, material) })) }
        : raw;

    // 25 § Enchantments in combat: what the pick or the axe does more, read before the tiles change.
    const extra = this.toolGifts(ctx, worker, tile, wasTree, mines ? tile : result.changes.find((c) => kind === Designation.Channel && c.kind === TileKind.Ramp)?.tile ?? -1);

    // A channel removes the floor under the worker: it steps off first (`03` § Digging as a job).
    if (kind === Designation.Channel) this.stepOff(worker, tile, ctx);

    // *A great digging* counts the tile before it changes: the change takes the designation, and would let the tile go.
    if (kind === Designation.Dig) core.dugOut(tile);
    core.writeMany(result.changes);
    // With nowhere to step off to, the worker falls (22 movement helper), and so does every other
    // creature standing on the tile as it opens: nothing is left in the air over the ramp below.
    const movement = ctx.world.services.movement;
    if (movement !== null && map.kindAt(tile) === TileKind.Open) {
      for (const id of core.host.entitiesAt(tile).slice()) {
        if (core.host.entities.kind(id) === 'creature') movement.fall(id, ctx);
      }
    }
    if (kind === Designation.Engrave) {
      const skills = core.host.entities.get(worker, C.Skills);
      const level = skills === undefined ? 0 : ((skills.level[this.skillIndex(ctx, 'engraving')] ?? 0) as number);
      const quality = rollQuality(level, this.rng);
      core.engravings.set(tile, { quality, engraverId: worker, ...this.carve(tile, worker, ctx) });
      // An engraving rolls masterwork as an item does, and is told as one: the tile, no item.
      if (quality === 5) ctx.emit({ type: 'MasterworkCreated', itemId: 0, crafterId: worker, tile });
    }
    core.clearDesignation(tile);

    // Discovery: a breach first (it needs the undiscovered neighbours), then the changed tiles.
    // Smoothing and engraving open nothing: a wall still stands, and what is behind it stays unseen.
    if (kind !== Designation.Smooth && kind !== Designation.Engrave) {
      for (const c of result.changes) core.checkOpened(c.tile);
      for (const c of result.changes) core.checkBreach(c.tile);
      for (const c of result.changes) core.discoverAround(c.tile, worker);
      const wet = mines ? result.changes.find((c) => core.letsDeepWaterIn(c.tile)) : undefined;
      if (wet !== undefined) ctx.emit({ type: 'WaterStruck', dwarfId: worker, tile: wet.tile });
      const under = mines && wet === undefined ? result.changes.find((c) => core.underDeepWater(c.tile)) : undefined;
      if (under !== undefined) ctx.emit({ type: 'WaterOverhead', dwarfId: worker, tile: under.tile });
    }
    extra?.reveal?.();

    // `03` § State `rockDug`: the fortress has dug a tile of rock (the workshops' stone advice reads it).
    if (mines && cls === 'stone') core.rockDug = true;
    // Minerals and deepsilver.
    if (mines && (cls === 'ore' || cls === 'gem')) {
      ctx.emit({ type: 'MineralMined', tile, material: materialId, minerId: worker });
      if (core.findVein(tile)) ctx.emit({ type: 'VeinFound', material: materialId, tile, finderId: worker });
    }
    // § Discovery, ore signs: who cuts rock notices the veins near it. A channel's cut is the rock under its floor.
    const rock = mines ? tile : kind === Designation.Channel ? result.changes.find((c) => c.kind === TileKind.Ramp)?.tile ?? -1 : -1;
    if (rock >= 0 && facts.classOf(map.materialAt(rock)) !== 'soil') {
      let orders: ReadonlySet<number> | undefined;
      const waited = (): ReadonlySet<number> => (orders ??= ctx.readers.has('12') ? ctx.readers.of<WorkshopsReader>('12').waitedMaterials() : new Set<number>());
      const sign = noticeOre(core, rock, core.host.entities.get(worker, C.Skills)?.level[this.skillIndex(ctx, 'mining')] ?? 0, ctx.tick, waited);
      if (sign !== null) {
        const material = map.materialAt(sign.to);
        ctx.emit({ type: 'OreNoticed', dwarfId: worker, material: facts.materialId(material), tile: sign.tile, ...stepsTo(map, sign.tile, sign.to), plain: sign.plain, ...(facts.oreRank(material) > 1 && waited().has(material) ? { waited: true } : {}) });
      }
    }
    // `03` § Digging as a job: a tile of class `bone` "emits `MineralMined` as an ore does, and no
    // `VeinFound`"; the first one dug in a fortress emits `FossilFound` once.
    if (mines && cls === 'bone') {
      ctx.emit({ type: 'MineralMined', tile, material: materialId, minerId: worker });
      if (!core.fossilFound) {
        core.fossilFound = true;
        ctx.emit({ type: 'FossilFound', dwarfId: worker, tile });
      }
    }
    if (mines && facts.isDeepsilver(material)) ctx.emit({ type: 'DeepsilverMined', tile, minerId: worker });
    if (kind === Designation.Chop && wasTree) ctx.emit({ type: 'TreeFelled', tile, species: facts.plant(material)?.id ?? '' });

    // Items land on the tile, or below it when the tile is now open.
    for (const d of extra === undefined ? result.drops : [...result.drops, ...extra.drops]) {
      const at = isSolidBottomed(map.kindAt(d.tile)) ? d.tile : core.landingTile(d.tile);
      const count = d.type === 'log' && kind === Designation.Chop ? d.count + (extra?.logs ?? 0) : d.count;
      core.drop(d.type, d.material, count, at, JOB_TYPE_OF[kind] ?? 'terrain');
    }
    // `03` § Tile transitions: the last wall of a boneyard's skull dug drops the `giant_skull` beside its fossil.
    for (const c of result.changes) {
      if (!core.skullDone(c.tile)) continue;
      const at = isSolidBottomed(map.kindAt(c.tile)) ? c.tile : core.landingTile(c.tile);
      core.drop('giant_skull', GIANT_BONE, 1, at, JOB_TYPE_OF[kind] ?? 'terrain');
    }
  }

  /** `03` § Engravings: what the engraving on `tile` shows, with its carver's name. */
  private carve(tile: TileIndex, worker: EntityId, ctx: TickContext): Pick<Engraving, 'motif' | 'scene' | 'by'> {
    const by = ctx.world.entities.get(worker, C.Creature)?.name ?? '';
    const moments = ctx.readers.has('24') ? ctx.readers.of<{ moments?(): readonly Scene[] }>('24').moments?.() ?? [] : [];
    const carved: Carved[] = [];
    for (const [at, e] of this.core.engravings) if (e.scene !== undefined) carved.push({ tile: at, scene: e.scene, motif: e.motif });
    const { map } = this;
    const apart = (a: TileIndex, b: TileIndex): number => {
      const p = map.unpack(a);
      const q = map.unpack(b);
      return p.z === q.z ? Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) : Infinity;
    };
    return { ...chooseScene(tile, ctx.tick, by, moments, carved, apart), by };
  }

  /**
   * `03` § Digging as a job, an artifact for a tool: `fell_bonus_logs` for a grown tree, `dig_reveal` for a
   * tile of rock it cuts (`cut`, -1 for none), `dig_bonus_drop` for one of stone. Undefined for a plain tool,
   * which draws nothing.
   */
  private toolGifts(ctx: TickContext, worker: EntityId, tile: TileIndex, tree: boolean, cut: TileIndex): { logs: number; reveal?: () => void; drops: DropSpec[] } | undefined {
    if (!tree && cut < 0) return undefined;
    const { entities } = ctx.world;
    const tool = entities.get(worker, C.Worker)?.toolId || (entities.get(worker, C.Equipment)?.weapon ?? 0);
    const effects = artifactEffects(entities, ctx.registry, tool);
    if (effects.length === 0) return undefined;
    const of = (kind: string): ItemArtEffect | undefined => effects.find((e) => e.kind === kind);
    if (tree) return { logs: of('fell_bonus_logs')?.value ?? 0, drops: [] };
    const reveal = of('dig_reveal');
    const luck = of('dig_bonus_drop');
    const drops: DropSpec[] = [];
    if (luck?.item !== undefined && this.gemRng !== null && this.core.host.facts.classOf(this.map.materialAt(cut)) === 'stone') {
      const rng = this.gemRng();
      if (rng.chance(luck.value)) {
        const gems = this.core.host.facts.gemsIn(this.map.materialAt(cut));
        if (gems.length > 0) drops.push({ type: luck.item, material: rng.weighted(gems), count: 1, tile });
      }
    }
    return { logs: 0, drops, ...(reveal === undefined ? {} : { reveal: () => this.core.discoverMinerals(cut, reveal.value, reveal.classes ?? [], worker) }) };
  }

  /**
   * `03` § Ice harvesting: one `stone_block` of `ice` on the worker's tile; the tile stays frozen
   * water as it was, and waits `ICE_RECUT_DAYS` before it can be designated again.
   */
  private cutIce(tile: TileIndex, worker: EntityId, ctx: TickContext): void {
    const core = this.core;
    core.clearDesignation(tile);
    core.iceCut.set(tile, ctx.tick);
    const movement = ctx.world.services.movement;
    const at = movement?.tileOf(worker) ?? -1;
    // With no worker on the map (a test's direct completion), the block lands where the tile above lets it.
    const drop = at >= 0 ? at : core.landingTile(this.map.above(tile) >= 0 ? this.map.above(tile) : tile);
    core.drop('stone_block', this.map.materialAt(tile), 1, drop, 'harvest_ice');
  }

  /**
   * `03` § Setting a fire: the firebrand is spent and `TileIgnited` names the tile and the dwarf;
   * 05 lights it at its next materials tick by its ordinary ignition.
   */
  private lightFire(job: Job, ctx: TickContext): void {
    const tile = job.target.ref;
    this.core.clearDesignation(tile);
    const items = ctx.world.services.items;
    for (const input of job.inputs) {
      for (const id of input.delivered) {
        if (items !== null) items.consume(id, 1);
        else ctx.world.entities.destroy(id);
      }
    }
    ctx.emit({ type: 'TileIgnited', tile, dwarfId: job.workerId });
  }

  /**
   * `03` § Blasting: the kegs are packed. They are spent, the designation goes, and the charge is
   * laid with its fuse zone closed; 03's tick lights the fuse once no dwarf stands in the zone.
   */
  private layCharge(job: Job, ctx: TickContext): void {
    const tile = job.target.ref;
    const core = this.core;
    const spec = core.chargeSpec(tile);
    const kegs = typeof job.data['kegs'] === 'number' ? job.data['kegs'] : spec.strength;
    core.clearDesignation(tile);
    core.blastKegs.delete(tile);
    core.misfires.delete(tile);
    const items = ctx.world.services.items;
    let material = 0;
    for (const input of job.inputs) {
      for (const id of input.delivered) {
        material = ctx.world.entities.get(id, C.Item)?.material ?? material;
        if (items !== null) items.destroy(id, 'packed');
        else ctx.world.entities.destroy(id);
      }
    }
    core.layCharge({
      tile, kegs, byId: job.workerId, material, litAt: -1,
      ...(spec.item === POWDER_KEG ? {} : { item: spec.item, count: spec.count }),
      ...(spec.rune === undefined ? {} : { rune: spec.rune }),
    });
    ctx.emit({ type: 'ChargePacked', tile, dwarfId: job.workerId, kegs });
  }

  /** 14 § Placement step 4 through the terrain API: uproot a sapling or shrub, dropping a ripe shrub's product. */
  clearPlant(tile: TileIndex, ripe: boolean): void {
    const core = this.core;
    const kind = this.map.kindAt(tile);
    if (kind !== TileKind.Sapling && kind !== TileKind.Shrub) return;
    const result = clearPlantTransition(this.map, tile, core.host.facts, this.rolls(), ripe);
    core.writeMany(result.changes);
    core.clearDesignation(tile);
    for (const d of result.drops) core.drop(d.type, d.material, d.count, d.tile, 'clear_plant');
  }

  private skillIndex(ctx: TickContext, id: string): number {
    return ctx.registry.table('skills').index(id);
  }

  /**
   * `03` § Digging as a job, Channeling: the tiles a channel's worker may step off to, in order: the
   * walkable 8-neighbours on its level in tile order, then the tiles 22's walker edges lead to off
   * its level (the floors a ramp leads up to, the stair a down stair leads down to).
   */
  private stepOffTiles(tile: TileIndex): TileIndex[] {
    const pathing = this.readers.pathing;
    const mover = { faction: 'fortress' } as const;
    const out = this.map.neighbors8(tile).filter((n) => pathing.passable(n, 'walker', mover));
    const z = this.map.zOf(tile);
    for (const [m] of pathing.edges(tile, 'walker', mover)) {
      if (this.map.zOf(m) !== z && !out.includes(m)) out.push(m);
    }
    return out;
  }

  /**
   * `03` § Digging as a job, Channeling: a worker on the tile falls more than the one level the
   * channel opens when it has nowhere to step off: the tile below is neither a wall (the ramp the
   * channel leaves) nor solid-bottomed, or holds deep water.
   */
  private deepDrop(tile: TileIndex): boolean {
    const below = this.map.below(tile);
    if (below < 0) return false;
    const kind = this.map.kindAt(below);
    if (kind !== TileKind.Wall && !isSolidBottomed(kind)) return true;
    return this.map.fluidLevelAt(below) >= FLUID_DEEP_LEVEL;
  }

  /** Whether a channel's floor may open under its worker: there is a tile to step off to, or the drop is one level onto rock. */
  private footing(tile: TileIndex): boolean {
    return this.stepOffTiles(tile).length > 0 || !this.deepDrop(tile);
  }

  /**
   * `03` § Digging as a job, Channeling: a channel whose worker stands on its tile with nowhere to
   * step off, over a deep drop, does not open; its job is given back at once, blocked `no_footing`.
   */
  canComplete(jobIn: unknown): boolean {
    const job = jobIn as Job;
    if (designationOfJob(job) !== Designation.Channel) return true;
    const tile = job.target.ref;
    return !this.core.host.entitiesAt(tile).includes(job.workerId) || this.footing(tile);
  }

  completeWait(jobIn: unknown): { readonly ticks: number; readonly reason: string } | undefined {
    return designationOfJob(jobIn as Job) === Designation.Channel ? { ticks: 0, reason: 'no_footing' } : undefined;
  }

  /** A `no_footing` channel opens again once its tile has a way off or the drop below is shallow. */
  blockHolds(jobIn: unknown): boolean {
    return !this.footing((jobIn as Job).target.ref);
  }

  /**
   * Move the worker off a tile that is about to open, to a tile it may step off to
   * (`stepOffTiles`) that stays joined to the rest of the map once it opens (`03` § Digging as a
   * job, T-1096): the one whose walk, not through the tile, counts the most tiles up to
   * `STEP_OFF_LOOK`, the first in order among equals. So the first whose walk reaches the bound is
   * the one, and a nook the channel shuts off is passed over for a tile that leads on.
   */
  private stepOff(worker: EntityId, tile: TileIndex, ctx: TickContext): void {
    const movement = ctx.world.services.movement;
    if (movement === null || movement.tileOf(worker) !== tile) return;
    const pathing = this.readers.pathing;
    const mover = { faction: 'fortress' } as const;
    const walked = new Set<TileIndex>();
    let best: TileIndex = -1;
    let bestCount = 0;
    // Away from the water it lets in first (*Away from the water*); with none, in the order they come.
    const water = this.deepWaterBy(tile, true);
    const ways = this.stepOffTiles(tile);
    if (water.length > 0) ways.sort((a, b) => this.clearOf(b, water) - this.clearOf(a, water));
    for (const n of ways) {
      // A neighbour an earlier neighbour's walk reached shares its count and comes later in tile order.
      if (walked.has(n)) continue;
      const seen = new Set<TileIndex>([n]);
      const todo = [n];
      while (todo.length > 0 && seen.size < STEP_OFF_LOOK) {
        const t = todo.pop() as TileIndex;
        for (const [m] of pathing.edges(t, 'walker', mover)) {
          if (m !== tile && !seen.has(m)) { seen.add(m); todo.push(m); }
        }
      }
      if (seen.size >= STEP_OFF_LOOK) { best = n; break; }
      for (const t of seen) walked.add(t);
      if (seen.size > bestCount) { best = n; bestCount = seen.size; }
    }
    if (best >= 0) movement.teleport(worker, best);
  }
}
