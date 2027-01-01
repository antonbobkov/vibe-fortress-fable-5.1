/**
 * 14 § Placement 2, *Any material*: what a build that names no material takes. A finished piece (a door, a bed): the common
 * stuff first, the nearest of it, then the dearer, by its worth, metal last; and one that another build waits for by name is
 * left to it. Stone, logs, blocks and bars: the nearest, but metal only when there is nothing else within a reasonable way.
 */

import type { Registry } from '@core/registry';
import type { ItemFilter } from '@systems/items/search';
import type { ItemsReader } from '@systems/items/reader';
import { ANY_COMMON_VALUE, ANY_SPARE_METAL_WAY } from './constants';

/** More than any material's worth: what a metal's rank starts from. */
const METAL_RANK = 1_000_000;

interface Ranks {
  /** By material index. */
  readonly of: readonly number[];
  readonly weapons: ReadonlySet<number>;
  /** The finished pieces: furniture, doors, mechanisms, barrels. */
  readonly pieces: ReadonlySet<number>;
}

const RANKS = new WeakMap<object, Ranks>();

function ranksOf(registry: Registry): Ranks {
  let ranks = RANKS.get(registry);
  if (ranks === undefined) {
    const of = Array.from(registry.table<{ id: string; class?: string; value?: number }>('materials').rows, (row) => {
      const value = row?.value ?? 0;
      return row?.class === 'metal' ? METAL_RANK + value : value <= ANY_COMMON_VALUE ? 0 : value;
    });
    const weapons = new Set<number>();
    const pieces = new Set<number>();
    Array.from(registry.table<{ id: string; category?: string }>('items').rows, (row, index) => {
      if (row?.category?.startsWith('weapon/') === true || row?.category === 'furniture/trap_part') weapons.add(index);
      if (row?.category?.startsWith('furniture/') === true || row?.category?.startsWith('container/') === true) pieces.add(index);
    });
    ranks = { of, weapons, pieces };
    RANKS.set(registry, ranks);
  }
  return ranks;
}

/** How dear a material is to a build of any: 0 for the common stuff, its worth for the rest, and any metal after them all, by its worth. */
export function materialRank(registry: Registry, material: number): number {
  return ranksOf(registry).of[material] ?? 0;
}

/** Whether a build's input takes any material: it names none, nor the very piece, and is not the arms of a trap, whose material is what they are worth, nor a caged creature. */
export function takesAnyMaterial(registry: Registry, filter: ItemFilter): boolean {
  if (filter.types === undefined || filter.materialId !== undefined || filter.itemId !== undefined || filter.occupied === true) return false;
  const { weapons } = ranksOf(registry);
  return !filter.types.some((type) => weapons.has(type));
}

/** Whether an input asks for a finished piece, which somebody made to be built with, and not for stone, wood, metal or cloth, of which there is always more. */
export function asksForPiece(registry: Registry, filter: ItemFilter): boolean {
  const { pieces } = ranksOf(registry);
  return filter.types !== undefined && filter.types.length > 0 && filter.types.every((type) => pieces.has(type));
}

/** One search of a build of any material: its filter, and how far from the site it may find (11's estimated distance); anywhere when absent. */
export interface AnySearch<F extends ItemFilter> {
  readonly filter: F;
  readonly within?: number;
}

/**
 * The searches to make for such an input, one after another until one finds enough. A finished piece: the common stuff alone,
 * then with it the next dearer there is in stock, and so on to the filter itself. Stone, logs, blocks and bars: the nearest
 * that is no metal, within a reasonable way, and then the nearest of all. Just the filter in a hall that has nothing dear.
 */
export function anySearches<F extends ItemFilter>(registry: Registry, items: Pick<ItemsReader, 'availableByMaterial'>, filter: F): AnySearch<F>[] {
  const { of } = ranksOf(registry);
  const without = (rank: number): F => ({ ...filter, excludeMaterialIds: [...(filter.excludeMaterialIds ?? []), ...of.flatMap((r, material) => (r > rank ? [material] : []))] });
  const materials = Array.from(items.availableByMaterial({ types: filter.types ?? [] }).keys())
    .filter((material) => filter.excludeMaterialIds?.includes(material) !== true && filter.materialIds?.includes(material) !== false);
  const sorted = Array.from(new Set(materials.map((material) => of[material] ?? 0))).sort((a, b) => a - b);
  if (!asksForPiece(registry, filter)) {
    const metal = (sorted.at(-1) ?? 0) >= METAL_RANK && (sorted[0] ?? 0) < METAL_RANK;
    return metal ? [{ filter: without(METAL_RANK - 1), within: ANY_SPARE_METAL_WAY }, { filter }] : [{ filter }];
  }
  return sorted.length < 2 ? [{ filter }] : sorted.map((step, k) => ({ filter: k === sorted.length - 1 ? filter : without(step) }));
}
