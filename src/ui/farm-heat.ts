/**
 * The crops a farm plot's heat has stopped (07 § Growth, § Player-facing behavior; 24 § Announcements
 * and the log). A crop grows only while its tile is within `minC ≤ T ≤ maxC`; frost kills a crop, but
 * heat only stalls it, with no event, so a desert summer stops the barley without a word. This reader
 * says so: each game hour, a plot with growing crops over their `maxC` is told once a season, naming
 * the species with most such tiles. Read-only: every reader it calls is a pure query.
 */
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { MaterialsReader } from '@systems/materials';
import type { PlantRow, PlantsReader } from '@systems/plants';

/** A plot whose heat stops some of its growing crops: the species with most such tiles, and the count. */
export interface HeatStall {
  readonly zoneId: EntityId;
  readonly plant: PlantRow;
  readonly n: number;
  readonly m: number;
  readonly tile: number;
}

/** Every farm plot with a growing crop (not ripe) over its species' `maxC` now, ascending zone id. */
export function heatStalls(readers: ReaderSet): HeatStall[] {
  if (!readers.has('07') || !readers.has('05')) return [];
  const plants = readers.of<PlantsReader>('07');
  const materials = readers.of<MaterialsReader>('05');
  const out: HeatStall[] = [];
  const byPlot = new Map<EntityId, Map<string, { plant: PlantRow; n: number; tile: number }>>();
  const sizes = new Map<EntityId, number>();
  for (const crop of plants.crops()) {
    const info = plants.cropInfo(crop);
    if (info === undefined || info.plotZoneId === 0 || plants.cropReady(info.tile)) continue;
    sizes.set(info.plotZoneId, (sizes.get(info.plotZoneId) ?? 0) + 1);
    const plant = plants.def(info.species);
    if (plant === undefined || materials.temperatureAt(info.tile) <= plant.maxC) continue;
    let tally = byPlot.get(info.plotZoneId);
    if (tally === undefined) { tally = new Map(); byPlot.set(info.plotZoneId, tally); }
    const entry = tally.get(plant.id);
    if (entry === undefined) tally.set(plant.id, { plant, n: 1, tile: info.tile });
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

/** Tells each plot's heat stall once a season of a year (not saved: a loaded game may tell it once more). */
export class HeatWatch {
  private readonly said = new Set<string>();

  /** The stalls to tell this hour. */
  check(readers: ReaderSet): HeatStall[] {
    const calendar = readers.calendar;
    const out: HeatStall[] = [];
    for (const stall of heatStalls(readers)) {
      const key = `${stall.zoneId}:${stall.plant.id}:${calendar.year}:${calendar.season}`;
      if (this.said.has(key)) continue;
      this.said.add(key);
      out.push(stall);
    }
    return out;
  }
}
