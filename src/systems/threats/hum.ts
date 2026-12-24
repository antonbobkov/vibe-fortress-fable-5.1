/**
 * 18 § Stealth, the hum: an artifact with `hidden_alert` tells its bearer that something hides, and
 * nothing of where.
 */

import { dayIndexOf } from '@core/calendar';
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import { liesAsleep } from '@core/movement';
import type { ItemsReader } from '@systems/items';
import { borneArtifacts } from '@systems/items/item-effects';

/** On the hour: `ArtifactHums`, once a day for each in the hands or on the head of a dwarf of the fortress who is awake. */
export function humOfTheHidden(ctx: TickContext): void {
  if (!ctx.readers.has('13')) return;
  const { entities, map } = ctx.world;
  const today = dayIndexOf(ctx.tick);
  const quiet = borneArtifacts(entities, ctx.registry, ctx.readers.of<ItemsReader>('13').artifactItems(), 'hidden_alert').filter(({ itemId, bearerId }) =>
    entities.get(itemId, C.Item)?.art?.humDay !== today && entities.has(bearerId, C.Brain) && entities.get(bearerId, C.Creature)?.faction === 'fortress' &&
    entities.get(bearerId, C.Body)?.conscious !== false && !liesAsleep(entities, map, bearerId));
  if (quiet.length === 0 || !somethingHides(ctx)) return;
  for (const { itemId, bearerId } of quiet) ctx.emit({ type: 'ArtifactHums', itemId, dwarfId: bearerId, name: entities.get(itemId, C.Item)?.name ?? '' });
}

/** A foe that is up, hidden and not spotted. A cavern's monster in its lair is not one: it hides from nobody yet, or it would hum for years. */
function somethingHides(ctx: TickContext): boolean {
  return ctx.world.entities.with(C.Hostile).some((id) => {
    const H = ctx.world.entities.get(id, C.Hostile);
    return H?.stealthed === true && !H.spotted && ctx.world.entities.alive(id) && !(H.role === 'cavern_monster' && AT_HOME.has(H.behaviorState));
  });
}

const AT_HOME: ReadonlySet<string> = new Set(['asleep', 'wander', 'return']);
