/**
 * 16 § Squads, up for a raid: whether raiders who have shown themselves are on the map, since when they are fought and
 * when they were last. 10 keeps the soldiers of an active squad from their beds and their ale by it.
 */
import { C, type Hostile, type Party } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { EntityId, Tick } from '@core/types';
import { RAID_QUIET_TICKS, RAID_UP_TICKS } from './constants';
import type { TargetManager } from './targets';

/** Saved while a raid is on the map. `since`: the alarm, when a party showed itself or a fight began again after a quiet time; `last`: the last blow or shot. */
export interface RaidWatch { readonly since: Tick; readonly last: Tick; readonly parties: readonly EntityId[] }

/** `none`: no raider in view on the map; `up`: they came or were fought of late; `turns`: nobody has been fought for a while, or it has gone on too long. */
export type RaidCall = 'none' | 'up' | 'turns';

const RAIDERS: ReadonlySet<Party['purpose']> = new Set(['raid', 'siege', 'bandits', 'ambush', 'restless']);

/** A raider in view: up, not hidden, in no cage, of a party that came in arms; or a great beast that the hall fights. A thief is none. */
function raider(entities: EntityStore, id: EntityId, h: Hostile): boolean {
  if (h.partyId === 0 || h.stealthed || h.quiet === true || !entities.alive(id) || !entities.has(id, C.Position)) return false;
  const party = entities.get(h.partyId, C.Party);
  if (party === undefined || !(RAIDERS.has(party.purpose) || party.beast?.engaged !== undefined)) return false;
  return entities.get(id, C.Body)?.conscious !== false && (entities.get(id, C.Creature)?.cagedIn ?? 0) === 0;
}

/** One tick of the watch, after the tick's blows. Null with no raider in view. */
export function stepRaidWatch(ctx: TickContext, was: RaidWatch | null, targets: TargetManager): RaidWatch | null {
  const entities = ctx.world.entities as EntityStore;
  const raiders = new Set<EntityId>();
  const parties = new Set<EntityId>();
  for (const id of entities.with(C.Hostile)) {
    const h = entities.get(id, C.Hostile);
    if (h === undefined || !raider(entities, id, h)) continue;
    raiders.add(id);
    parties.add(h.partyId);
  }
  if (raiders.size === 0) return null;
  const now = ctx.tick;
  const seen = [...new Set([...(was?.parties ?? []).filter((p) => entities.alive(p)), ...parties])].sort((a, b) => a - b);
  if (was === null || [...parties].some((p) => !was.parties.includes(p))) return { since: now, last: now, parties: seen };
  const ours = (id: EntityId): boolean => entities.get(id, C.Creature)?.faction === 'fortress';
  const fought = targets.allWithTarget().some((id) => targets.engagements.get(id) === now &&
    (raiders.has(id) ? ours(targets.targetOf(id)) : ours(id) && raiders.has(targets.targetOf(id))));
  if (!fought) return seen.length === was.parties.length ? was : { ...was, parties: seen };
  return { since: now - was.last >= RAID_QUIET_TICKS ? now : was.since, last: now, parties: seen };
}

export function raidCall(watch: RaidWatch | null, now: Tick): RaidCall {
  if (watch === null) return 'none';
  return now - watch.last < RAID_QUIET_TICKS && now - watch.since < RAID_UP_TICKS ? 'up' : 'turns';
}
