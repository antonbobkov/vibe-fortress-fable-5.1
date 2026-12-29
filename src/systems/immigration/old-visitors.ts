/**
 * `02-systems/21-immigration.md` § State, Saves with a visitor: a save of a build in which somebody came to
 * the door (a traveller snowed in, a maker, kin of the dead, a goblin captain's mother, a Thane and those
 * with them) may hold one on the map. Nothing moves them any more, so they go at the first tick after the
 * load: no body, no word of it, and what they had taken up that was the hall's lies where they stood.
 */
import { C } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { removeLeavingEquipment } from '@systems/items/leaving';

/** `ImmigrationState.visitors`: who is still to go, and the thing of the hall's that one of them bears. */
export interface OldVisitors {
  readonly ids: readonly EntityId[];
  readonly took?: EntityId;
}

const idOf = (value: unknown): EntityId | null => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null);

/** Who an older save has at the door, in the hall or on the way out; null for nobody. `traveller` and `guests` are that save's own fields. */
export function oldVisitors(state: { readonly traveller?: unknown; readonly guests?: unknown; readonly visitors?: OldVisitors }): OldVisitors | null {
  if (state.visitors !== undefined) return state.visitors.ids.length === 0 ? null : { ...state.visitors, ids: [...state.visitors.ids] };
  const ids: EntityId[] = [];
  const traveller = state.traveller as { phase?: unknown; id?: unknown } | undefined;
  // One who stayed is a dwarf of the hall, and `gone` says so: their id is his.
  const snowedIn = traveller !== undefined && traveller !== null && traveller.phase !== 'gone' ? idOf(traveller.id) : null;
  if (snowedIn !== null) ids.push(snowedIn);
  const now = (state.guests as { now?: { ids?: unknown; took?: unknown } } | undefined)?.now;
  if (now !== undefined && now !== null && Array.isArray(now.ids)) for (const id of now.ids) { const who = idOf(id); if (who !== null && !ids.includes(who)) ids.push(who); }
  const took = idOf(now?.took);
  return ids.length === 0 ? null : { ids, ...(took === null ? {} : { took }) };
}

/** They are gone from the map, with what was theirs. */
export function sendOff(ctx: TickContext, visitors: OldVisitors): void {
  const { entities, services } = ctx.world;
  const { took = 0 } = visitors;
  for (const id of visitors.ids) {
    // Only one of another people: an id that a dwarf of the hall has by now is his.
    if (!entities.alive(id) || !/^trader:/.test(entities.get(id, C.Creature)?.faction ?? '')) continue;
    const at = services.movement?.tileOf(id) ?? -1;
    if (took !== 0 && at >= 0 && entities.alive(took) && entities.get(took, C.Item)?.carriedBy === id) services.items?.dropAt(took, at);
    removeLeavingEquipment(ctx.world, id);
    entities.destroy(id);
  }
}
