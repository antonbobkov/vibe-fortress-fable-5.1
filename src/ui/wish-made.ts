/**
 * The piece a `room` wish of the Thane's waits for is made (10 § The Thane's whim; 24 § Announcements and the log):
 * the line that says so and how to place it. A wish of the stock is met by the making itself and needs none.
 */

import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { finePiece, whimWaitsFor } from './messages';
import type { Strings } from './strings';

export interface WishMade { readonly text: string; readonly itemId: EntityId }

/** The lines due after a batch of events: a piece that answers the wish, the first of its kind in stock; none in nearly every batch. */
export function wishMade(events: readonly GameEvent[], readers: ReaderSet, registry: Registry, strings: Strings): WishMade[] {
  if (!events.some((e) => e.type === 'ItemCrafted') || !readers.has('10') || !readers.has('13')) return [];
  const wish = readers.of<DwarvesReader>('10').whim();
  if (wish === null || wish.met) return [];
  const items = readers.of<ItemsReader>('13');
  return whimWaitsFor(registry, wish.id, readers).flatMap(({ item: _item, ...filter }): WishMade[] => {
    const made = events.filter((e) => e.type === 'ItemCrafted').filter((e) => {
      const item = items.get(Number(e['itemId'] ?? 0) as EntityId);
      return item !== undefined && item.type === filter.type && item.quality >= (filter.minQuality ?? 0) && (filter.materialId === undefined || item.material === filter.materialId);
    });
    const first = made[0];
    const item = first === undefined ? undefined : items.get(Number(first['itemId']) as EntityId);
    // One that lay in stock before it was told then, or is offered with the wish's own line.
    if (first === undefined || item === undefined || items.countAvailable(filter) > made.length) return [];
    const dwarf = readers.entities.get(Number(first['crafterId'] ?? 0), C.Creature)?.name ?? strings.get('announce.first_metal.somebody');
    return [{ itemId: Number(first['itemId']) as EntityId, text: strings.get('announce.thane_whim_made', { dwarf, item: finePiece(registry, item, strings) }) }];
  });
}
