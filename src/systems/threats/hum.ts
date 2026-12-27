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
import { HUM_REST_DAYS } from './constants';

/**
 * On the hour: one `ArtifactHums`, from the first borne in hand or worn by a dwarf of the fortress who is awake, once
 * for each foe or party that hides. A thief, and a party on its way home, is told of only when nothing has hummed for
 * `HUM_REST_DAYS`; until then it stays untold, and may be news later.
 */
export function humOfTheHidden(ctx: TickContext): void {
  if (!ctx.readers.has('13')) return;
  const { entities, map } = ctx.world;
  const singing = borneArtifacts(entities, ctx.registry, ctx.readers.of<ItemsReader>('13').artifactItems(), 'hidden_alert');
  const teller = singing.find(({ bearerId }) => entities.has(bearerId, C.Brain) && entities.get(bearerId, C.Creature)?.faction === 'fortress' &&
    entities.get(bearerId, C.Body)?.conscious !== false && !liesAsleep(entities, map, bearerId));
  if (teller === undefined) return;
  const today = dayIndexOf(ctx.tick);
  const rested = singing.every(({ itemId }) => today - (entities.get(itemId, C.Item)?.art?.humDay ?? -Infinity) >= HUM_REST_DAYS);
  const told = unheard(ctx).filter((H) => rested || strikes(ctx, H));
  if (told.length === 0) return;
  for (const H of told) H.hummed = true;
  ctx.emit({ type: 'ArtifactHums', itemId: teller.itemId, dwarfId: teller.bearerId, name: entities.get(teller.itemId, C.Item)?.name ?? '' });
}

/** Whether it has come for blood: all but a thief, and a party that goes home. */
function strikes(ctx: TickContext, H: Hostile): boolean {
  if (H.role === 'thief' || H.behaviorState === 'flee') return false;
  const state = ctx.world.entities.get(H.partyId, C.Party)?.state;
  return state !== 'retreat' && state !== 'gone';
}

/**
 * The foes that are up, hidden and not spotted, and of whom no artifact has hummed: not of them, nor of one they came
 * with, who may still be coming onto the map. A cavern's monster in its lair is not one: it hides from nobody yet, or
 * it would hum for years. Nor is one that lies senseless or sits in a cage.
 */
function unheard(ctx: TickContext): Hostile[] {
  const entities = ctx.world.entities;
  const toldOf = (partyId: number): boolean => partyId !== 0 && (entities.get(partyId, C.Party)?.members.some((m) => entities.get(m, C.Hostile)?.hummed === true) ?? false);
  return entities.with(C.Hostile).flatMap((id) => {
    const H = entities.get(id, C.Hostile);
    return H?.stealthed === true && !H.spotted && H.hummed !== true && entities.alive(id) && entities.get(id, C.Body)?.conscious !== false &&
      (entities.get(id, C.Creature)?.cagedIn ?? 0) === 0 && !(H.role === 'cavern_monster' && AT_HOME.has(H.behaviorState)) && !toldOf(H.partyId) ? [H] : [];
  });
}

const AT_HOME: ReadonlySet<string> = new Set(['asleep', 'wander', 'return']);
