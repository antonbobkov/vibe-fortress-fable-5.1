/**
 * 07 § Farm plots, 20 § The session: the seeds the farm plots are set to sow, for the trade screen's
 * "a farm sows it" mark and its line when an offer leaves too few for the next sowing, and for Stocks'
 * depot pick, which keeps them. Read-only: every reader it calls is a pure query.
 */
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { PlantRow, PlantsReader } from '@systems/plants';

interface Env {
  readonly readers: ReaderSet;
  readonly registry: Registry;
}

const SEASONS = 4;

/** The next sowing of a species: the first season from the current one in which a plot sows it, its plots and the seeds they take. */
export interface Sowing {
  readonly plant: PlantRow;
  /** The seed's material index (a seed is of its species' material). */
  readonly material: number;
  /** 0 spring … 3 winter. */
  readonly season: number;
  /** One seed for each tile of the plots that sow it then; in the current season, for each tile with no crop yet. */
  readonly need: number;
  /** The plots that sow it then, ascending. */
  readonly plots: readonly EntityId[];
}

/** The `seed` item type's index, or 0. */
function seedType(env: Env): number {
  const items = env.registry.table<{ id: string }>('items');
  return items.has('seed') ? items.index('seed') : 0;
}

/**
 * Each species a farm plot is set to sow in any season, by its seed's material index: its next sowing,
 * counted from the current season. A season whose plots have every tile sown already is passed over.
 */
export function nextSowings(env: Env): Map<number, Sowing> {
  const out = new Map<number, Sowing>();
  if (!env.readers.has('07') || !env.readers.has('14')) return out;
  const plants = env.readers.of<PlantsReader>('07');
  const buildings = env.readers.of<BuildingsReader>('14');
  const materials = env.registry.table<{ id: string }>('materials');
  const now = env.readers.calendar.season;
  const plots = plants.plots();
  const species = new Set<number>();
  for (const zoneId of plots) for (const p of plants.plotSettings(zoneId)) if (p > 0) species.add(p);
  for (const p of [...species].sort((a, b) => a - b)) {
    const plant = plants.def(p);
    if (plant === undefined || !materials.has(plant.id)) continue;
    for (let k = 0; k < SEASONS; k += 1) {
      const season = (now + k) % SEASONS;
      let need = 0;
      const sowing: EntityId[] = [];
      for (const zoneId of plots) {
        if (plants.plotSettings(zoneId)[season] !== p) continue;
        const tiles = buildings.zone(zoneId)?.tiles ?? [];
        const n = k === 0 ? tiles.filter((t) => plants.cropAt(t) === 0).length : tiles.length;
        if (n === 0) continue;
        need += n;
        sowing.push(zoneId);
      }
      if (need === 0) continue;
      out.set(materials.index(plant.id), { plant, material: materials.index(plant.id), season, need, plots: sowing });
      break;
    }
  }
  return out;
}

/**
 * The seeds an item is or holds, by material: a stack of seeds its `count` units (all of it by default),
 * a container (a bag of seeds) whatever seeds lie in it.
 */
export function seedsIn(env: Env, itemId: EntityId, count?: number): Map<number, number> {
  const out = new Map<number, number>();
  const it = env.readers.has('13') ? env.readers.of<ItemsReader>('13') : null;
  const type = seedType(env);
  const rec = it?.get(itemId);
  if (it === null || rec === undefined || type === 0) return out;
  if (rec.type === type) out.set(rec.material, Math.min(rec.count, count ?? rec.count));
  for (const inner of it.inContainer(itemId)) {
    const r = it.get(inner);
    if (r !== undefined && r.type === type) out.set(r.material, (out.get(r.material) ?? 0) + r.count);
  }
  return out;
}

/** The fortress's own seeds of a material, wherever they are (not the merchants'). */
export function seedsHeld(env: Env, material: number): number {
  const it = env.readers.has('13') ? env.readers.of<ItemsReader>('13') : null;
  const type = seedType(env);
  return it === null || type === 0 ? 0 : it.countMatching({ type, materialId: material });
}

/** A seed shortfall the offer would leave: the seeds left of a species, short of its next sowing. */
export interface SeedShortfall {
  readonly sowing: Sowing;
  readonly left: number;
}

/**
 * 20 § The session: the species whose seeds the marked goods would leave short of their next sowing,
 * counting the seeds of ours marked to give (`give`) out and theirs marked to take (`take`) in.
 * Ascending by the seed's material index.
 */
export function seedShortfalls(env: Env, give: ReadonlyMap<EntityId, number>, take: ReadonlyMap<EntityId, number>): SeedShortfall[] {
  const given = new Map<number, number>();
  for (const [id, count] of give) {
    if (count <= 0) continue;
    for (const [material, n] of seedsIn(env, id, count)) given.set(material, (given.get(material) ?? 0) + n);
  }
  if (given.size === 0) return [];
  const taken = new Map<number, number>();
  for (const [id, count] of take) {
    if (count <= 0) continue;
    for (const [material, n] of seedsIn(env, id, count)) taken.set(material, (taken.get(material) ?? 0) + n);
  }
  const sowings = nextSowings(env);
  const out: SeedShortfall[] = [];
  for (const material of [...given.keys()].sort((a, b) => a - b)) {
    const sowing = sowings.get(material);
    if (sowing === undefined) continue;
    const left = Math.max(0, seedsHeld(env, material) - (given.get(material) ?? 0) + (taken.get(material) ?? 0));
    if (left < sowing.need) out.push({ sowing, left });
  }
  return out;
}
