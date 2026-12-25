/** What a place holds: `02-systems/27-sorties.md` § What a place holds; the rows are `places.md`'s. */

import { hash, hash64 } from '@core/noise';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { RegionRecord, WorldMap } from '@systems/worldgen';
import { foundStrength, placeTier } from './holders';
import type { Place } from './places';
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
}

/** A good by its sort, wherever it lies: a place's, or one that came home. */
export type SortOfGood = Pick<HeldGood, 'good' | 'material'> & { readonly what: string };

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

function lies(row: HoldRow, region: RegionRecord): boolean {
  const { where } = row;
  if (where === undefined) return true;
  if (where.volcano === true && !region.volcano) return false;
  if (where.tier !== undefined && placeTier(region) < where.tier) return false;
  return where.biome === undefined || where.biome === region.biome;
}

/**
 * The goods of a place as the world has them, before anyone has been there. Every row takes the same
 * draws whether it holds or not, so a row's change moves no other's.
 */
export function drawHolds(world: WorldMap, place: Pick<Place, 'kind' | 'region' | 'grain'>, registry: Registry): readonly HeldGood[] {
  const region = world.regions[place.region] as RegionRecord;
  const { strength } = placeKind(registry, place.kind);
  const rng = new RngStream(hash(hash64(world.seed), 'places.holds', region.id, place.kind));
  const out: HeldGood[] = [];
  let above = false;
  for (const row of placeHolds(registry)) {
    if (row.kind !== place.kind) continue;
    const chance = rng.int(1, 1000);
    const which = rng.int(0, 9999);
    const [least, most] = row.count;
    const some = rng.int(least, most);
    const materials = row.ofTheRock === undefined ? row.materials : ofTheRock(row.ofTheRock, region.geology, registry);
    above = (row.withAbove !== true || above) && chance <= row.permille && lies(row, region) && materials?.length !== 0;
    if (!above) continue;
    const good = row.goods?.[which % row.goods.length];
    const material = materials?.[which % materials.length];
    out.push({
      what: row.what,
      ...(good === undefined ? {} : { good }),
      ...(material === undefined ? {} : { material }),
      count: least === most ? some : Math.floor((some * foundStrength(strength, place.grain)) / strength.base),
      on: row.on,
    });
  }
  return out;
}

/** What one of a good is worth, in marks; a sort of good a rule makes has none yet. */
export function goodWorth(good: SortOfGood, registry: Registry): number {
  if (good.good === undefined) return 0;
  if (good.what === 'animal') return registry.table<{ id: string; value: number }>('creatures').byId(good.good)?.value ?? 0;
  const mult = registry.table<{ id: string; mult: number }>('items').byId(good.good)?.mult ?? 0;
  const value = registry.table<{ id: string; value: number }>('materials').byId(good.material ?? '')?.value ?? 1;
  return Math.floor((mult * value) / 1000);
}
