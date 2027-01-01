/**
 * The piece a `room` wish of the Thane's waits for is made (10 § The Thane's whim; 24 § Announcements and the log):
 * the line that says so and how to place it. A wish of the stock is met by the making itself and needs none.
 */

import { C, ItemFlag, type Item } from '@core/components';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { finePiece, whimWaitsFor } from './messages';
import type { Strings } from './strings';

export interface WishMade { readonly text: string; readonly itemId: EntityId }

/** Never to be had for it, now or when it is set down: another's, the merchants', forbidden, or built in. */
const NOT_OURS = ItemFlag.Forbidden | ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed;

const answers = (item: Item | undefined, filter: { readonly type: number; readonly minQuality?: number; readonly materialId?: number }): boolean =>
  item !== undefined && (item.flags & NOT_OURS) === 0 && item.type === filter.type && item.quality >= (filter.minQuality ?? 0) && (filter.materialId === undefined || item.material === filter.materialId);

/** The lines due after a batch of events: a piece that answers the wish, the first of its kind in stock; none in nearly every batch. */
export function wishMade(events: readonly GameEvent[], readers: ReaderSet, registry: Registry, strings: Strings): WishMade[] {
  if (!events.some((e) => e.type === 'ItemCrafted') || !readers.has('10') || !readers.has('13')) return [];
  const wish = readers.of<DwarvesReader>('10').whim();
  if (wish === null || wish.met) return [];
  const items = readers.of<ItemsReader>('13');
  return whimWaitsFor(registry, wish.id, readers).flatMap(({ item: _item, ...filter }): WishMade[] => {
    const made = events.filter((e) => e.type === 'ItemCrafted').filter((e) => answers(items.get(Number(e['itemId'] ?? 0) as EntityId), filter));
    const first = made[0];
    const item = first === undefined ? undefined : items.get(Number(first['itemId']) as EntityId);
    // One that lay in stock before it was told then, or is offered with the wish's own line; also while somebody carries it to a stockpile.
    if (first === undefined || item === undefined || items.ofTypes([filter.type]).filter((id) => answers(items.get(id), filter)).length > made.length) return [];
    const dwarf = readers.entities.get(Number(first['crafterId'] ?? 0), C.Creature)?.name ?? strings.get('announce.first_metal.somebody');
    return [{ itemId: Number(first['itemId']) as EntityId, text: strings.get('announce.thane_whim_made', { dwarf, item: finePiece(registry, item, strings) }) }];
  });
}
