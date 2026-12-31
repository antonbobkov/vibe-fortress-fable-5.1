/**
 * 12 § Scarce materials, Only by name: what an input that names no material never takes. Deepsilver is won once, at the price of dwarves: its
 * bars and blocks are spent by whoever asks for them, never by "any material". A finished thing of it (a door, a breastplate) is used
 * as any other is, and so is one marked for melting.
 */
import type { Registry } from '@core/registry';
import type { ItemFilter } from './search';
import type { ItemsReader } from './reader';

export const BY_NAME_MATERIALS: readonly string[] = ['deepsilver'];
const BY_NAME_ITEMS: readonly string[] = ['bar', 'stone_block'];

/** The materials in stock that a filter would take and does not name, by the rule above; none in a hall that holds none, whose filters stay as they are. */
export function leftByName(registry: Registry, items: Pick<ItemsReader, 'countAvailable'>, filter: ItemFilter): number[] {
  if (filter.materialId !== undefined || filter.itemId !== undefined || filter.materialIds?.length === 1 || filter.requiredFlags !== undefined) return [];
  const table = registry.table('items');
  const types = filter.type !== undefined ? [filter.type] : filter.types ?? [];
  if (!BY_NAME_ITEMS.some((id) => table.has(id) && types.includes(table.index(id)))) return [];
  const materials = registry.table('materials');
  return BY_NAME_MATERIALS.filter((id) => materials.has(id)).map((id) => materials.index(id)).filter((materialId) =>
    filter.excludeMaterialIds?.includes(materialId) !== true && filter.materialIds?.includes(materialId) !== false && items.countAvailable({ ...filter, materialId }) > 0);
}

/** The filter without them. */
export function leaveByName<F extends ItemFilter>(registry: Registry, items: Pick<ItemsReader, 'countAvailable'>, filter: F): F {
  const left = leftByName(registry, items, filter);
  return left.length === 0 ? filter : { ...filter, excludeMaterialIds: [...filter.excludeMaterialIds ?? [], ...left] };
}
