/**
 * 07's job producer: `02-systems/07-plants-and-farming.md` § Farm plots (`plant` and `harvest`),
 * `04-implementation/algorithms/environment.md` § Plant growth (the `plots (hourly)` and
 * `harvest jobs` blocks), and `03-content/jobs.md` § Plants.
 *
 * ```
 * plots (hourly): for each plot, species = settings.cropBySeason[season]
 *   for each tile with no crop and no job: a seed in stock → plant job, else PlotNeedsSeeds once
 *   (with the plot's tiles being planted and those still waiting for a seed)
 * harvest: crops at stage 3 with `autoHarvest` (11) or a `harvest` designation
 *   a plot with `fertilize` on: one item tagged `fertilizer` as a second input while one is to be had
 * plant  onComplete: consume the delivered seed (and fertilizer), create the Crop at stage 0, CropPlanted
 * harvest onComplete: yieldCount of yieldItem (rolled, +1 per 5 farming levels, capped at max + 2;
 *                     FERTILIZER_YIELD_BONUS more for a fertilized crop),
 *                     SEEDS_PER_HARVEST seeds (one more with SEED_EXTRA_PERMILLE), the secondary yield, destroy the crop, CropHarvested
 * ```
 *
 * The producer is polled by 11 every tick; 07 raises {@link PlantsProducer.due} once per game hour
 * so that the plot scan keeps the cadence `tick-order.md` gives it.
 */

import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { Designation, TileFlag, type Map3D } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { JobProducer, ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemFilter, Job, JobSink, JobsReader } from '@systems/jobs';
import type { ItemsReader } from '@systems/items';
import type { BuildingsReader } from '@systems/buildings';
import { rollQuality } from '@systems/terrain/rules/engrave';
import { CROP_DROWN_LEVEL, FERTILIZER_YIELD_BONUS, HARVEST_TICKS, PLANT_TICKS, SEED_EXTRA_PERMILLE, SEEDS_PER_HARVEST } from './constants';
import type { PlantFacts } from './facts';
import { harvestCount, isMature, ripensInTime, seasonGrowthOf, stageLength } from './growth';
import { HARVEST_SEED_PERMILLE } from '@systems/dwarves/constants';
import { goodSeed } from '@systems/dwarves/good-seed';
import { FARM_PLOT, cropsOf, fertilizeOf, isAshTile } from './plots';

/** `11` § Standing orders: "`autoHarvest` (07)". */
export const AUTO_HARVEST = 'autoHarvest';

export function plantKey(tile: TileIndex): string {
  return `plant:${tile}`;
}

export function harvestKey(tile: TileIndex): string {
  return `harvest:${tile}`;
}

/** `07` § Fertilizer: the second input of a `plant` job on a plot with `fertilize` on. */
export const FERTILIZER_FILTER: ItemFilter = Object.freeze({ tag: 'fertilizer' });

/** `07` § Fertilizer: the item tag of a fertilizer that counts twice (`items.md`: nitre). */
export const STRONG_FERTILIZER_TAG = 'strong_fertilizer';

/** Whether a `plant` job takes fertilizer: its second input. */
function takesFertilizer(job: Job): boolean {
  return job.inputs.length > 1 && job.inputs[1]?.filter.tag === FERTILIZER_FILTER.tag;
}

/** What the producer needs from the system that owns the crops. */
export interface PlantsProducerHost {
  readonly facts: PlantFacts;
  readonly map: Map3D;
  readonly readers: ReaderSetLike;
  readonly rng: RngStream;
  /** Tile → crop entity. */
  readonly cropAtTile: Map<TileIndex, EntityId>;
  /** Farm plot zone ids, ascending. */
  plots(): readonly EntityId[];
  /** Create the crop entity at stage 0 and emit `CropPlanted`. */
  plantCrop(ctx: TickContext, tile: TileIndex, plant: number, zoneId: EntityId, fertilized?: boolean, strong?: boolean): EntityId;
  /** Remove a crop entity (no event). */
  removeCrop(id: EntityId): void;
  /**
   * `PlotNeedsSeeds` once per plot per season, or once a year while `growing` of its tiles hold a crop or a `plant`
   * job: `planting` of the plot's tiles have a `plant` job (a seed found for each), `waiting` found none.
   */
  announceNeedsSeeds(ctx: TickContext, zoneId: EntityId, plant: number, planting: number, waiting: number, growing: number): void;
  /** `07` § Ash: a wyrmtongue harvest renews its tile's ash. */
  renewAsh(tile: TileIndex, tick: number): void;
}

/** Why a farm plot tile is not plantable (`07` § Farm plots). */
export type UnplantableReason = 'water' | 'built' | 'soil';

export class PlantsProducer implements JobProducer {
  readonly id = 'plants';
  /** Raised by 07's hourly tick; the scan runs on 11's next poll. */
  due = true;
  /** The crops whose harvest the player has cancelled since the last poll. */
  private readonly dropped = new Set<EntityId>();

  constructor(private readonly host: PlantsProducerHost) {}

  private get facts(): PlantFacts {
    return this.host.facts;
  }

  private items(): ItemsReader | null {
    return this.host.readers.has('13') ? this.host.readers.of<ItemsReader>('13') : null;
  }

  private buildings(): BuildingsReader | null {
    return this.host.readers.has('14') ? this.host.readers.of<BuildingsReader>('14') : null;
  }

  /** `07` § Seeds: the `seed` item type with the species as material. */
  seedFilter(plant: number): ItemFilter {
    return { type: this.facts.seedItem, materialId: this.facts.materialOf(plant) };
  }

  produce(ctx: TickContext, sinkIn: unknown): void {
    if (!this.due) return;
    this.due = false;
    const sink = sinkIn as JobSink;
    this.fertilizerLeft.clear();
    // A harvest the player cancels takes its mark with it, as 03's designations do.
    for (const [tile, id] of this.host.cropAtTile) {
      if (this.dropped.has(id) && this.host.map.designationAt(tile) === Designation.Harvest) ctx.terrain.setDesignation(tile, Designation.None, 0);
    }
    this.dropped.clear();
    this.cancelStale(sink);
    this.plantJobs(ctx, sink);
    this.harvestJobs(ctx, sink);
  }

  /** The fertilizer this scan may still give to new `plant` jobs, by the walkers' area it is asked from, counted when a tile there first asks. */
  private readonly fertilizerLeft = new Map<number, number>();

  /** The walkers' area of a plot tile (22's label); 0 for all with no labels to ask. */
  private areaOf(tile: TileIndex): number {
    return this.host.readers.has('pathing') ? this.host.readers.pathing.labelOf(tile, 'walker') : 0;
  }

  /**
   * `07` § Fertilizer: the units tagged `fertilizer` to be had by whoever plants the tile (not forbidden, reserved, owned
   * or carried, and with a way to them: T-1790), less those this scan has given out ({@link cancelStale}, {@link plantJobs}).
   */
  private fertilizer(tile: TileIndex): number {
    const area = this.areaOf(tile);
    const kept = this.fertilizerLeft.get(area);
    if (kept !== undefined) return kept;
    const items = this.items();
    const left = items === null || items.countAvailable(FERTILIZER_FILTER) === 0 ? 0 : items.countReachable(FERTILIZER_FILTER, tile);
    this.fertilizerLeft.set(area, left);
    return left;
  }

  /** Jobs whose tile grew a crop, left its plot, or grows another crop now, or whose crop is gone. */
  private cancelStale(sink: JobSink): void {
    if (!this.host.readers.has('11')) return;
    const jobs = this.host.readers.of<JobsReader>('11').list().filter((j) => j.producer === this.id);
    for (const job of jobs) {
      if (job.key.startsWith('plant:')) {
        const tile = job.target.ref;
        const zone = typeof job.data['zone'] === 'number' ? (job.data['zone'] as EntityId) : 0;
        const stillInPlot = this.buildings()?.zoneAt(tile) === zone;
        if (this.host.cropAtTile.has(tile) || !stillInPlot || this.unplantable(tile)) sink.cancel(job.id, 'target_invalid');
        // `07` § Farm plots: the season has turned, or the player has chosen another crop: the job is made again for that.
        else if (job.workerId === 0 && job.data['species'] !== this.cropNow(zone)) sink.cancel(job.id, 'crop_changed');
        // `07` § Fertilizer: what there is goes to the jobs in their order. One that is left without does not wait for
        // fertilizer: it is made again without it.
        else if (takesFertilizer(job) && (job.inputs[1]?.reserved.length ?? 0) + (job.inputs[1]?.delivered.length ?? 0) === 0) {
          const left = this.fertilizer(tile);
          if (left > 0) this.fertilizerLeft.set(this.areaOf(tile), left - 1);
          else if (job.workerId === 0 && job.blockedReason === 'missing_input') sink.cancel(job.id, 'no_fertilizer');
        }
      } else if (job.key.startsWith('harvest:')) {
        const tile = typeof job.data['tile'] === 'number' ? (job.data['tile'] as TileIndex) : -1;
        // Neither the standing order nor a mark asks for it any more: the mark was taken off, or the order.
        const asked = this.autoHarvest() || this.host.map.designationAt(tile) === Designation.Harvest;
        if (this.host.cropAtTile.get(tile) !== job.target.ref || (!asked && job.workerId === 0)) sink.cancel(job.id, 'target_invalid');
      }
    }
  }

  /** The crop a plot grows this season; 0: none. */
  private cropNow(zoneId: EntityId): number {
    const zone = this.buildings()?.zone(zoneId);
    return zone === undefined ? 0 : cropsOf(zone.settings)[this.host.readers.calendar.season] ?? 0;
  }

  /**
   * `07` § Farm plots: a plot tile that a built building covers, that has stopped qualifying (its floor
   * gone to a blast, a channel or a construction taken down: nobody can stand on it to plant), or that is
   * flooded, is not plantable. The same question 07 asks before it kills a crop on the tile.
   */
  private unplantable(tile: TileIndex): boolean {
    return this.unplantableReason(tile) !== null;
  }

  /**
   * Why a plot tile is not plantable, or null when it is (`07` § Farm plots): flooded to the depth
   * that drowns a crop, covered by a built building, or no longer a tile a plot may hold.
   */
  unplantableReason(tile: TileIndex): UnplantableReason | null {
    if (this.flooded(tile)) return 'water';
    if (this.underBuilding(tile)) return 'built';
    const buildings = this.buildings();
    if (buildings !== null && !buildings.zoneTileQualifies(FARM_PLOT, tile)) return 'soil';
    return null;
  }

  /** `07` § Farm plots: a plot tile that a built building covers is not plantable. */
  private underBuilding(tile: TileIndex): boolean {
    const buildings = this.buildings();
    const id = buildings === null ? 0 : buildings.at(tile);
    return id !== 0 && buildings?.get(id)?.state === 'built';
  }

  /** `07` § Farm plots: nor is one under water as deep as drowns a crop, which no dwarf can stand in to plant. */
  private flooded(tile: TileIndex): boolean {
    return this.host.map.fluidLevelAt(tile) >= CROP_DROWN_LEVEL;
  }

  /** The units in the items a job holds (a reserved stack counts all its units). */
  private units(ids: readonly EntityId[]): number {
    const items = this.items();
    let n = 0;
    for (const id of ids) n += items?.get(id)?.count ?? 0;
    return n;
  }

  private plantJobs(ctx: TickContext, sink: JobSink): void {
    const season = ctx.readers.calendar.season;
    const buildings = this.buildings();
    const items = this.items();
    if (buildings === null) return;
    for (const zoneId of this.host.plots()) {
      const zone = buildings.zone(zoneId);
      if (zone === undefined) continue;
      const plant = cropsOf(zone.settings)[season] ?? 0;
      if (plant === 0) continue;
      const filter = this.seedFilter(plant);
      let available = items === null ? 0 : items.countAvailable(filter);
      // `07` § Farm plots: the plot's tiles with a `plant` job, and those left without a seed.
      let planting = 0;
      let waiting = 0;
      const ashOnly = this.facts.ashOnly(plant);
      const fertilize = fertilizeOf(zone.settings);
      // `07` § Farm plots: a surface crop that cannot ripen before its seasons end, sown today, is not sown (its seed is kept).
      const row = this.facts.row(plant);
      const late = row?.kind === 'crop' && !ripensInTime(row, season, ctx.readers.calendar.dayOfSeason, seasonGrowthOf(ctx.readers));
      for (const tile of zone.tiles) {
        if (this.host.cropAtTile.has(tile) || this.unplantable(tile)) continue;
        if (late && !this.host.map.hasFlag(tile, TileFlag.Skylit)) continue;
        // `07` § Ash: wyrmtongue is sown only on an ash tile; every other crop never on one with `ash`.
        if (ashOnly ? !isAshTile(this.host.map, tile, this.facts.ashSoil) : this.host.map.hasFlag(tile, TileFlag.Ash)) continue;
        const key = plantKey(tile);
        const job = sink.byKey(key);
        if (job !== undefined) {
          // T-1252: `countAvailable` already leaves out the seeds a farmer has reserved for a job, so only a job that
          // has not reserved its seed yet takes one off the count. One that has holds the whole stack it fetched and
          // sows one seed of it: the rest of that stack is counted back for the plot's other tiles.
          const held = job.inputs[0]?.reserved ?? [];
          available += held.length === 0 ? -1 : this.units(held) - 1;
          planting += 1;
          continue;
        }
        if (available <= 0) {
          waiting += 1;
          continue;
        }
        available -= 1;
        // `07` § Fertilizer: a second input while fertilizer is to be had; without it otherwise.
        const fertilized = fertilize && this.fertilizer(tile) > 0;
        if (fertilized) this.fertilizerLeft.set(this.areaOf(tile), this.fertilizer(tile) - 1);
        planting += 1;
        sink.create(key, {
          type: 'plant',
          target: { kind: 'tile', ref: tile },
          workTile: 'at',
          inputs: fertilized ? [{ filter, count: 1 }, { filter: { ...FERTILIZER_FILTER }, count: 1 }] : [{ filter, count: 1 }],
          data: { species: plant, zone: zoneId, deliveryTile: tile },
        });
      }
      if (waiting > 0) {
        let growing = planting;
        for (const tile of zone.tiles) if (this.host.cropAtTile.has(tile)) growing += 1;
        this.host.announceNeedsSeeds(ctx, zoneId, plant, planting, waiting, growing);
      }
    }
  }

  private autoHarvest(): boolean {
    return this.host.readers.has('11') && this.host.readers.of<JobsReader>('11').standingOrder(AUTO_HARVEST);
  }

  private harvestJobs(ctx: TickContext, sink: JobSink): void {
    const auto = this.autoHarvest();
    const entities = ctx.world.entities;
    for (const tile of Array.from(this.host.cropAtTile.keys()).sort((a, b) => a - b)) {
      const id = this.host.cropAtTile.get(tile) as EntityId;
      const crop = entities.get(id, C.Crop);
      if (crop === undefined) continue;
      const row = this.facts.row(crop.plant);
      if (row === undefined || !isMature({ stage: crop.stage, growth: crop.growth }, stageLength(row))) continue;
      const designated = this.host.map.designationAt(tile) === Designation.Harvest;
      if (!auto && !designated) continue;
      const key = harvestKey(tile);
      if (sink.exists(key)) continue;
      sink.create(key, {
        type: 'harvest',
        target: { kind: 'entity', ref: id },
        workTile: 'at',
        data: { tile, anchorTile: tile, crop: id },
      });
    }
  }

  /** `jobs.md`: `plant` takes `PLANT_TICKS`, `harvest` takes `HARVEST_TICKS` (skill-scaled by 11). */
  workCentiTicks(jobIn: unknown): number {
    const job = jobIn as Job;
    return (job.key.startsWith('plant:') ? PLANT_TICKS : HARVEST_TICKS) * 100;
  }

  onComplete(jobIn: unknown, ctx: TickContext): void {
    const job = jobIn as Job;
    if (job.key.startsWith('plant:')) this.completePlant(job, ctx);
    else if (job.key.startsWith('harvest:')) this.completeHarvest(job, ctx);
  }

  /** "fetch the seed, walk to the tile, work `PLANT_TICKS`, consume the seed, create the `Crop`". */
  private completePlant(job: Job, ctx: TickContext): void {
    const tile = job.target.ref;
    const plant = job.data['species'];
    const zone = job.data['zone'];
    if (typeof plant !== 'number' || typeof zone !== 'number') return;
    if (this.host.cropAtTile.has(tile)) return;
    const api = ctx.world.services.items;
    // `07` § Fertilizer: a fertilizer tagged `strong_fertilizer` (nitre) counts twice; read before it is used up.
    const types = ctx.registry.table<{ id: string; tags?: readonly string[] }>('items');
    const strong = takesFertilizer(job) && (job.inputs[1]?.delivered ?? []).some((it) => {
      const item = ctx.world.entities.get(it, C.Item);
      return item !== undefined && types.byIndex(item.type)?.tags?.includes(STRONG_FERTILIZER_TAG) === true;
    });
    for (const input of job.inputs) {
      for (const it of input.delivered) {
        if (ctx.world.entities.alive(it)) api?.consume(it, 1);
      }
    }
    // `07` § Fertilizer: the crop records that it was planted with fertilizer.
    const fertilized = takesFertilizer(job) && (job.inputs[1]?.delivered.length ?? 0) > 0;
    this.host.plantCrop(ctx, tile, plant, zone, fertilized, strong);
  }

  /**
   * "spawn `yieldCount` of `yieldItem` (rolled, +1 per 5 farming skill levels, capped at
   * `yieldMax + 2`) and `SEEDS_PER_HARVEST` seeds (one more with `SEED_EXTRA_PERMILLE`), plus the secondary yield if any;
   * destroy the crop."
   */
  private completeHarvest(job: Job, ctx: TickContext): void {
    const tile = typeof job.data['tile'] === 'number' ? (job.data['tile'] as TileIndex) : -1;
    const id = this.host.cropAtTile.get(tile);
    if (id === undefined) return;
    const crop = ctx.world.entities.get(id, C.Crop);
    if (crop === undefined) return;
    const facts = this.facts;
    const row = facts.row(crop.plant);
    if (row === undefined) return;
    const skill = ctx.registry.table('skills').has('farming')
      ? ((ctx.world.entities.get(job.workerId, C.Skills)?.level[ctx.registry.table('skills').index('farming')] ?? 0) as number)
      : 0;
    const [lo, hi] = row.yield ?? [1, 1];
    // `07` § Fertilizer: a fertilized crop yields `FERTILIZER_YIELD_BONUS` more, beyond the skill cap too.
    const bonus = crop.fertilized !== true ? 0 : crop.fertilizedTwice === true ? FERTILIZER_YIELD_BONUS * 2 : FERTILIZER_YIELD_BONUS;
    // 10 § The harvest evening, The seed: the best was put by, and one plant in two gives one more.
    const better = goodSeed(ctx.readers, row.yieldMaterial ?? row.id) && this.host.rng.chance(HARVEST_SEED_PERMILLE) ? 1 : 0;
    const count = harvestCount(row, this.host.rng.int(lo, hi), skill) + bonus + better;
    const quality = rollQuality(skill, this.host.rng);
    const yieldItem = facts.yieldItemOf(crop.plant);
    if (yieldItem !== 0 && count > 0) ctx.spawn.item(yieldItem, facts.yieldMaterialOf(crop.plant), tile, count, quality);
    // `07` § Seeds: one seed, and a second with `SEED_EXTRA_PERMILLE`.
    const seeds = SEEDS_PER_HARVEST + (this.host.rng.chance(SEED_EXTRA_PERMILLE) ? 1 : 0);
    if (facts.seedItem !== 0) ctx.spawn.item(facts.seedItem, facts.materialOf(crop.plant), tile, seeds, 1);
    // `07` § Farm plots: a crop row's `straw` drops that many straw of its own material, beside the seed.
    const straw = row.straw ?? 0;
    if (straw > 0 && facts.strawItem !== 0) ctx.spawn.item(facts.strawItem, facts.materialOf(crop.plant), tile, straw, 1);
    if (facts.ashOnly(crop.plant)) this.host.renewAsh(tile, ctx.tick);
    const secondary = facts.secondaryOf(crop.plant);
    if (secondary !== null) ctx.spawn.item(secondary.item, secondary.material, tile, secondary.count, quality);
    this.host.removeCrop(id);
    if (this.host.map.designationAt(tile) === Designation.Harvest) ctx.terrain.setDesignation(tile, Designation.None, 0);
    ctx.emit({ type: 'CropHarvested', tile, species: row.id, count, farmerId: job.workerId });
  }

  onJobEvent(event: GameEvent): void {
    if (event.type !== 'JobCancelled' || event['reason'] !== 'player') return;
    this.due = true;
    if (event['jobType'] === 'harvest') this.dropped.add(event['target'] as EntityId);
  }
}
