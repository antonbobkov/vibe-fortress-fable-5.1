/**
 * The crops a farm plot's heat has stopped (07 § Growth, § Player-facing behavior; 24 § Announcements
 * and the log). A crop grows only while its tile is within `minC ≤ T ≤ maxC`; frost kills a crop, but
 * heat only stalls it, with no event, so a desert summer stops the barley without a word. This reader
 * says so: each game hour it reads the temperature of every growing crop, and at the turn of a day a
 * plot whose crops' mean over that whole day was over their `maxC` is told once a season, naming the
 * species with most such crops. A noon peak over `maxC` alone (a temperate summer's turnip) holds the
 * crop back an hour or two and is not told. Read-only: every reader it calls is a pure query.
 */
import { HOURS_PER_DAY } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { MaterialsReader } from '@systems/materials';
import type { PlantRow, PlantsReader } from '@systems/plants';

/** A plot whose heat stopped some of its growing crops over a day: the species with most such tiles, and the count. */
export interface HeatStall {
  readonly zoneId: EntityId;
  readonly plant: PlantRow;
  readonly n: number;
  readonly m: number;
  readonly tile: number;
}

/** One growing crop's readings over the day so far. */
interface CropDay {
  readonly zoneId: EntityId;
  readonly plant: PlantRow;
  sum: number;
  hours: number;
}

/**
 * The plots whose growing crops (not ripe) were, over a whole day, on average over their species'
 * `maxC`, ascending zone id; `m` counts the plot's crops read all that day.
 */
export function heatStalls(days: ReadonlyMap<TileIndex, CropDay>): HeatStall[] {
  const out: HeatStall[] = [];
  const byPlot = new Map<EntityId, Map<string, { plant: PlantRow; n: number; tile: number }>>();
  const sizes = new Map<EntityId, number>();
  for (const [tile, day] of [...days].sort((a, b) => a[0] - b[0])) {
    if (day.hours < HOURS_PER_DAY) continue;
    sizes.set(day.zoneId, (sizes.get(day.zoneId) ?? 0) + 1);
    if (day.sum <= day.plant.maxC * day.hours) continue;
    let tally = byPlot.get(day.zoneId);
    if (tally === undefined) { tally = new Map(); byPlot.set(day.zoneId, tally); }
    const entry = tally.get(day.plant.id);
    if (entry === undefined) tally.set(day.plant.id, { plant: day.plant, n: 1, tile });
    else entry.n += 1;
  }
  for (const zoneId of [...byPlot.keys()].sort((a, b) => a - b)) {
    let worst: { plant: PlantRow; n: number; tile: number } | undefined;
    for (const entry of (byPlot.get(zoneId) as Map<string, { plant: PlantRow; n: number; tile: number }>).values()) {
      if (worst === undefined || entry.n > worst.n) worst = entry;
    }
    if (worst !== undefined) out.push({ zoneId, plant: worst.plant, n: worst.n, m: sizes.get(zoneId) ?? worst.n, tile: worst.tile });
  }
  return out;
}

/** Tells each plot's heat stall once a season of a year (not saved: a loaded game reads a fresh day and may tell it once more). */
export class HeatWatch {
  private readonly said = new Set<string>();
  /** Each growing crop's readings this day, by tile. */
  private days = new Map<TileIndex, CropDay>();
  /** The day the readings are of (`calendar.dayOfYear` and year), or null before the first. */
  private day: string | null = null;

  /** Reads this hour; at the turn of a day, the stalls of the day before to tell. */
  check(readers: ReaderSet): HeatStall[] {
    const calendar = readers.calendar;
    const day = `${calendar.year}:${calendar.dayOfYear}`;
    const out: HeatStall[] = [];
    if (this.day !== null && this.day !== day) {
      for (const stall of heatStalls(this.days)) {
        const key = `${stall.zoneId}:${stall.plant.id}:${calendar.year}:${calendar.season}`;
        if (this.said.has(key)) continue;
        this.said.add(key);
        out.push(stall);
      }
      this.days = new Map();
    }
    this.day = day;
    this.read(readers);
    return out;
  }

  /** Adds this hour's temperature of every growing crop (not ripe) on a farm plot. */
  private read(readers: ReaderSet): void {
    if (!readers.has('07') || !readers.has('05')) return;
    const plants = readers.of<PlantsReader>('07');
    const materials = readers.of<MaterialsReader>('05');
    const next = new Map<TileIndex, CropDay>();
    for (const crop of plants.crops()) {
      const info = plants.cropInfo(crop);
      if (info === undefined || info.plotZoneId === 0 || plants.cropReady(info.tile)) continue;
      const plant = plants.def(info.species);
      if (plant === undefined) continue;
      const before = this.days.get(info.tile);
      // A crop sown, or a plot redrawn, since the last hour starts its day again.
      const day = before !== undefined && before.zoneId === info.plotZoneId && before.plant.id === plant.id
        ? before : { zoneId: info.plotZoneId, plant, sum: 0, hours: 0 };
      day.sum += materials.temperatureAt(info.tile);
      day.hours += 1;
      next.set(info.tile, day);
    }
    this.days = next;
  }
}
