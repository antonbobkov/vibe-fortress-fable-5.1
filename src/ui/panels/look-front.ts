/** 16 § Melee, the front of a tile, in Look: how many of those who stand on a crowded tile can strike from it. */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import { STRIKERS_PER_TILE } from '@systems/combat/constants';

/** The fighters of the largest side among `creatures` who are on their feet (raiders, or soldiers on duty), when they are more than can strike from one tile; else 0. */
export function fightersBeyondFront(readers: ReaderSet, creatures: readonly EntityId[]): number {
  if (creatures.length <= STRIKERS_PER_TILE) return 0;
  const sides = new Map<string, number>();
  for (const id of creatures) {
    const { faction, cagedIn } = readers.entities.get(id, C.Creature) ?? {};
    const fights = faction?.startsWith('hostile') === true || readers.entities.get(id, C.Soldier)?.onDuty === true;
    if (faction === undefined || !fights || (cagedIn ?? 0) !== 0 || readers.entities.get(id, C.Body)?.conscious === false) continue;
    sides.set(faction, (sides.get(faction) ?? 0) + 1);
  }
  const most = Math.max(0, ...sides.values());
  return most > STRIKERS_PER_TILE ? most : 0;
}
