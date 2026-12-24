/**
 * 17 § Wound creation, a blade that bites: an artifact with `first_touch_wound` cuts each fortress
 * dwarf that takes it up, once.
 */

import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { BodySlot, EntityId } from '@core/types';
import { BODY_SLOTS } from '@core/types';
import { itemEffect } from '@systems/items/item-effects';
import type { ItemsReader } from '@systems/items/reader';
import { applyDamage } from './tick';

const HANDS: readonly BodySlot[] = ['right_arm', 'left_arm'];

/** On the hour: each such artifact in the hands of a fortress dwarf it has not cut yet. Nothing is looked up in a fortress with no artifact. */
export function biteNewBearers(ctx: TickContext, wounded: Set<EntityId>, lastAttacker: Map<EntityId, EntityId>): void {
  if (!ctx.readers.has('13')) return;
  const entities = ctx.world.entities;
  for (const { itemId, name } of ctx.readers.of<ItemsReader>('13').artifacts()) {
    if (itemId === 0 || itemEffect(entities, ctx.registry, itemId, 'first_touch_wound') <= 0) continue;
    const item = entities.get(itemId, C.Item);
    const dwarf = item?.carriedBy ?? 0;
    if (dwarf === 0 || item?.art?.bitten?.includes(dwarf) === true) continue;
    if (!entities.has(dwarf, C.Brain) || entities.get(dwarf, C.Creature)?.faction !== 'fortress') continue;
    if (entities.get(dwarf, C.Equipment)?.weapon !== itemId && entities.get(dwarf, C.Worker)?.toolId !== itemId) continue;
    const body = entities.get(dwarf, C.Body);
    // Never a hand it could take.
    const hand = HANDS.find((slot) => { const part = body?.parts[BODY_SLOTS.indexOf(slot)]; return part !== undefined && !part.destroyed && part.hp > 1; });
    if (hand === undefined) continue;
    applyDamage(ctx, dwarf, hand, 'edge', 1, 0, wounded, lastAttacker, 'killed', undefined, false, true);
    ctx.emit({ type: 'ArtifactBit', itemId, dwarfId: dwarf, name });
  }
}
