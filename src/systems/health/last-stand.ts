/**
 * 17 § Bleeding, pain, consciousness, the last stand: a piece of body armor with `stand_on` keeps its
 * wearer on its feet for a while when wounds would fell it, once a day.
 */

import { dayIndexOf } from '@core/calendar';
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { itemEffect } from '@systems/items/item-effects';
import { addEffect } from '@systems/magic/cast';

/** Whether the worn piece holds it up now: then the `stand` effect lasts its ticks, `ArtifactStood` says so, and 13 writes the day on it. */
export function standsOn(ctx: TickContext, id: EntityId): boolean {
  const { entities } = ctx.world;
  const itemId = entities.get(id, C.Equipment)?.armor.body ?? 0;
  const item = itemId === 0 ? undefined : entities.get(itemId, C.Item);
  if (item?.art === undefined || item.art.stoodDay === dayIndexOf(ctx.tick)) return false;
  const ticks = itemEffect(entities, ctx.registry, itemId, 'stand_on');
  if (ticks <= 0) return false;
  addEffect(entities, id, { kind: 'stand', value: 1, until: ctx.tick + ticks, sourceId: id });
  ctx.emit({ type: 'ArtifactStood', itemId, dwarfId: id, name: item.name ?? '' });
  return true;
}
