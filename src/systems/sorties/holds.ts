/** What a place holds: `02-systems/27-sorties.md` § What a place holds; the rows are `places.md`'s. */

import { hash, hash64 } from '@core/noise';
import type { KeptArtifact } from '@core/artifacts';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { RegionRecord, WorldMap } from '@systems/worldgen';
import { foundStrength, placeTier } from './holders';
import { artWorth, captainThing, graveGoods, oldArtifact, ownThings, thingWorth, wornArms } from './old-things';
import { OLD_HALL, ruinOf, settledBy, type Place } from './places';
import { storeGoods } from './steading';
import { placeHolds, placeKind, type HoldRow, type HoldWhat } from './tables';

/** One good of a place. */
export interface HeldGood {
  readonly what: HoldWhat;
  /** The item or creature id; absent for a sort of good a rule makes. */
  readonly good?: string;
  readonly material?: string;
  /** How many; the ☼ of `stolen` goods. */
  readonly count: number;
  /** The spot of the ground it lies on. */
  readonly on: string;
  /** An item's quality. Absent: common. */
  readonly quality?: number;
  /** An `artifact`'s own. */
  readonly art?: KeptArtifact;
  /** The mound of a barrow field that it lies in. */
  readonly grave?: number;
}

/** A good by its sort, wherever it lies: a place's, or one that came home. */
export type SortOfGood = Pick<HeldGood, 'good' | 'material' | 'quality' | 'art'> & { readonly what: string };

interface RockRow {
  readonly id: string;
  readonly hosts?: readonly string[];
  readonly cavernOnly?: boolean;
  /** An ore's: what a smelter gets from it. */
  readonly yields?: readonly { readonly metal: string }[];
}

/** The gems, the flux stones or the ores of a metal that the layers of a geology bear, in the tables' order. */
function ofTheRock(sort: NonNullable<HoldRow['ofTheRock']>, geology: string, registry: Registry): readonly string[] {
  const layers = new Set((registry.table<{ id: string; layers: readonly { material: string }[] }>('geologyTemplates').byId(geology)?.layers ?? []).map((l) => l.material));
  if (sort === 'flux') return registry.derived<readonly string[]>('fluxStones').filter((m) => layers.has(m));
  const table = registry.table<RockRow>(sort === 'gem' ? 'gems' : 'minerals');
  const metals = registry.table('metals');
  return table.ids().filter((id) => {
    const row = table.byId(id);
    return row?.cavernOnly !== true && (row?.hosts ?? []).some((h) => layers.has(h)) && (sort === 'gem' || (row?.yields ?? []).some((y) => metals.has(y.metal)));
  });
}

function lies(row: HoldRow, region: RegionRecord, beast: string | undefined): boolean {
  const { where } = row;
  if (where === undefined) return true;
  if (where.volcano === true && !region.volcano) return false;
  if (where.tier !== undefined && placeTier(region) < where.tier) return false;
  if (where.people !== undefined && where.people !== settledBy(region)) return false;
  if (where.beast !== undefined && where.beast !== beast) return false;
  return where.biome === undefined || where.biome === region.biome;
}

/**
 * The goods of a place as the world has them, before anyone has been there. Every row takes the same
 * draws whether it holds or not, so a row's change moves no other's. `again`: how often the hall has emptied it, for a place whose
 * people come back with other things.
 */
export function drawHolds(world: WorldMap, place: Pick<Place, 'kind' | 'region' | 'grain'> & Partial<Pick<Place, 'name' | 'beast' | 'ended'>>, registry: Registry, again = 0): readonly HeldGood[] {
  const region = world.regions[place.region] as RegionRecord;
  const { strength } = placeKind(registry, place.kind);
  const rng = new RngStream(again === 0 ? hash(hash64(world.seed), 'places.holds', region.id, place.kind) : hash(hash64(world.seed), 'places.holds', region.id, place.kind, again));
  const out: HeldGood[] = [];
  let above = false;
  for (const row of placeHolds(registry)) {
    if (row.kind !== place.kind) continue;
    const chance = rng.int(1, 1000);
    const which = rng.int(0, 9999);
    const [least, most] = row.count;
    const some = rng.int(least, most);
    const materials = row.ofTheRock === undefined ? row.materials : ofTheRock(row.ofTheRock, region.geology, registry);
    above = (row.withAbove !== true || above) && chance <= row.permille && lies(row, region, place.beast) && materials?.length !== 0;
    if (!above) continue;
    const good = row.goods?.[which % row.goods.length];
    const material = materials?.[which % materials.length];
    const found = foundStrength(strength, place.grain);
    // The dead of an old hall brought nothing with them, as a camp's do: more of them only means a larger hall, by half as much.
    const grown = place.kind === OLD_HALL ? (some * (strength.base + found)) / (2 * strength.base) : (some * found) / strength.base;
    const count = least === most ? some : Math.floor(grown);
    // What a rule of its own makes is made here, on a stream of its own; what a beast took from the hall is in the grudge book.
    if (row.what === 'took') continue;
    if (row.what === 'arms' && place.kind === OLD_HALL) out.push(...wornArms(world, place, count, row.on));
    else if (row.what === 'artifact' && place.kind === OLD_HALL) out.push(...oldArtifact(world, place, row.on, registry));
    else if (row.what === 'artifact') out.push(...captainThing(world, place, row.on, registry, placeTier(region), again));
    else if (row.what === 'grave') out.push(...graveGoods(world, place, found, row.on, registry));
    else if (row.what === 'caravan') out.push(...storeGoods(world, place, count, row.on, registry));
    else out.push({ what: row.what, ...(good === undefined ? {} : { good }), ...(material === undefined ? {} : { material }), count, on: row.on });
  }
  const ruin = place.ended === undefined ? undefined : ruinOf(world, place.region);
  if (ruin !== undefined) out.push(...ownThings(ruin, 'vault', registry));
  return out;
}

/** What one of a good is worth, in marks; a sort of good a rule makes has none yet. */
export function goodWorth(good: SortOfGood, registry: Registry): number {
  if (good.good === undefined) return 0;
  if (good.what === 'animal') return registry.table<{ id: string; value: number }>('creatures').byId(good.good)?.value ?? 0;
  if (good.art !== undefined) return artWorth(registry, good.art);
  return thingWorth(registry, good.good, good.material, good.quality ?? 1);
}
