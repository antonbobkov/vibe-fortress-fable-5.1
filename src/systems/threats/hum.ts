/**
 * 18 § Stealth, the hum: an artifact with `hidden_alert` tells its bearer that something hides, and
 * nothing of where.
 */

import { dayIndexOf } from '@core/calendar';
import { C, type Hostile } from '@core/components';
import type { TickContext } from '@core/system';
import { liesAsleep } from '@core/movement';
import type { ItemsReader } from '@systems/items';
import { borneArtifacts } from '@systems/items/item-effects';

/**
 * On the hour: `ArtifactHums`, for each borne in hand or worn by a dwarf of the fortress who is awake, once for each
 * foe that hides and at most once a day.
 */
export function humOfTheHidden(ctx: TickContext): void {
  if (!ctx.readers.has('13')) return;
  const { entities, map } = ctx.world;
  const today = dayIndexOf(ctx.tick);
  const quiet = borneArtifacts(entities, ctx.registry, ctx.readers.of<ItemsReader>('13').artifactItems(), 'hidden_alert').filter(({ itemId, bearerId }) =>
    entities.get(itemId, C.Item)?.art?.humDay !== today && entities.has(bearerId, C.Brain) && entities.get(bearerId, C.Creature)?.faction === 'fortress' &&
    entities.get(bearerId, C.Body)?.conscious !== false && !liesAsleep(entities, map, bearerId));
  if (quiet.length === 0) return;
  const hidden = unheard(ctx);
  if (hidden.length === 0) return;
  for (const H of hidden) H.hummed = true;
  for (const { itemId, bearerId } of quiet) ctx.emit({ type: 'ArtifactHums', itemId, dwarfId: bearerId, name: entities.get(itemId, C.Item)?.name ?? '' });
}

/**
 * The foes that are up, hidden and not spotted, and of whom no artifact has hummed. A cavern's monster in its lair is
 * not one: it hides from nobody yet, or it would hum for years. Nor is one that lies senseless or sits in a cage.
 */
function unheard(ctx: TickContext): Hostile[] {
  const entities = ctx.world.entities;
  return entities.with(C.Hostile).flatMap((id) => {
    const H = entities.get(id, C.Hostile);
    return H?.stealthed === true && !H.spotted && H.hummed !== true && entities.alive(id) && entities.get(id, C.Body)?.conscious !== false &&
      (entities.get(id, C.Creature)?.cagedIn ?? 0) === 0 && !(H.role === 'cavern_monster' && AT_HOME.has(H.behaviorState)) ? [H] : [];
  });
}

const AT_HOME: ReadonlySet<string> = new Set(['asleep', 'wander', 'return']);
