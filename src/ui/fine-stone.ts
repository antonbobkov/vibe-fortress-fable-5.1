/**
 * 24 § Announcements and the log, Fine stone (T-1827): stone worth more than the hall's own came in by trade, and an order
 * that takes any stone stands. It would be made into rings with nobody asked: the log says which order, and how it names
 * its stone. Presentation only: it reads, and nothing is kept.
 */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { ItemFlag } from '@core/components';
import type { ItemsReader } from '@systems/items';
import type { BuildingsReader } from '@systems/buildings';
import type { TradeReader } from '@systems/trade';
import type { RecipeRow, WorkshopsReader } from '@systems/workshops';
import { FINE_STONE_VALUE } from './constants';
import type { Strings } from './strings';

const RAW_STONE = 'raw_stone';

/** The fine stone of ours that lies at the depot now, by material: what a trade has just brought. */
function fineAtDepot(readers: ReaderSet, registry: Registry): { readonly name: string; readonly n: number } | null {
  if (!readers.has('20') || !readers.has('14')) return null;
  const depotId = readers.of<TradeReader>('20').activeCaravan()?.depotId ?? 0;
  const tiles = new Set(readers.of<BuildingsReader>('14').get(depotId)?.footprint ?? []);
  const materials = registry.table<{ id: string; name: string; class: string; value?: number }>('materials');
  const raw = registry.table('items').index(RAW_STONE);
  const by = new Map<number, number>();
  for (const id of readers.entities.with(C.Item)) {
    const item = readers.entities.get(id, C.Item);
    if (item === undefined || item.type !== raw || (item.flags & (ItemFlag.Merchant | ItemFlag.Forbidden)) !== 0) continue;
    const row = materials.byIndex(item.material);
    if (row?.class !== 'stone' || (row.value ?? 0) < FINE_STONE_VALUE) continue;
    const at = readers.entities.get(item.containerId === 0 ? id : item.containerId, C.Position);
    if (at !== undefined && tiles.has(readers.map.index(at.x, at.y, at.z))) by.set(item.material, (by.get(item.material) ?? 0) + item.count);
  }
  const most = [...by].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (most === undefined) return null;
  // Where there is as much of it at home, it is the hall's own stone, and nothing to save.
  if (readers.of<ItemsReader>('13').countAvailable({ type: raw, materialId: most[0] }) > 2 * most[1]) return null;
  return { name: (materials.byIndex(most[0])?.name ?? '').toLowerCase(), n: most[1] };
}

/** The standing orders that take any raw stone there is: the workshop (0 for the hall's own list) and the recipe's name. */
export function anyStoneOrders(readers: ReaderSet, registry: Registry): { readonly workshopId: EntityId; readonly name: string }[] {
  if (!readers.has('12')) return [];
  const recipes = registry.table<RecipeRow & { id: string; name: string }>('recipes');
  const shops = readers.of<WorkshopsReader>('12');
  return shops.allOrders().flatMap(({ workshopId, order }) => {
    if (order.materialFilter !== null || order.recipe < 0) return [];
    if (workshopId !== 0 && readers.entities.get(workshopId, C.Workshop)?.suspended === true) return [];
    const recipe = recipes.byIndex(order.recipe);
    const any = recipe?.inputs.some((input) => input.match.split('|').includes(RAW_STONE) && (input.material === undefined || input.material === 'any')) === true;
    return any ? [{ workshopId, name: recipe?.name ?? '' }] : [];
  });
}

export function fineStoneNews(readers: ReaderSet, registry: Registry, strings: Strings): { readonly text: string; readonly workshopId: EntityId } | null {
  const fine = fineAtDepot(readers, registry);
  if (fine === null) return null;
  const orders = anyStoneOrders(readers, registry);
  const first = orders[0];
  if (first === undefined) return null;
  const more = orders.length > 1 ? strings.get('announce.fine_stone.more', { n: orders.length - 1 }) : '';
  return { text: strings.get('announce.fine_stone', { stone: fine.name, n: fine.n, order: first.name, more }), workshopId: first.workshopId };
}
