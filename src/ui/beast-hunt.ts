/**
 * The wild beasts after the fortress (`02-systems/24-ui-and-input.md` § The alert moment, the `End` key;
 * `ui-screens/panels.md` § Animals, the Doing column): a wild creature the map draws, up and out of a
 * cage, that is hunting or attacking a creature of the fortress, a dwarf or a tame animal.
 */

import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { creatureShown } from './panels/look';

/** What a beast is at, and the fortress creature it is after. */
export interface BeastHunt {
  readonly doing: 'attacking' | 'hunting';
  readonly quarry: EntityId;
}

/** What a wild beast does to the fortress now, or null: at nothing, after other game, down, caged or out of sight. */
export function beastHunt(readers: ReaderSet, id: EntityId): BeastHunt | null {
  const state = readers.entities.get(id, C.Wild)?.state;
  if ((state !== 'hunt' && state !== 'attack') || !readers.has('16')) return null;
  const beast = readers.entities.get(id, C.Creature);
  if (beast === undefined || beast.cagedIn !== undefined || readers.entities.get(id, C.Body)?.conscious === false) return null;
  const quarry = readers.of<CombatReader>('16').targetOf(id);
  if (quarry === 0 || readers.entities.get(quarry, C.Creature)?.faction !== 'fortress' || !creatureShown(readers, id)) return null;
  return { doing: state === 'attack' ? 'attacking' : 'hunting', quarry };
}

/** Where the beast after the fortress that is nearest its quarry stands now (the lowest id of two as near), or null. */
export function nearestBeast(readers: ReaderSet): TileIndex | null {
  let best: TileIndex | null = null;
  let least = Infinity;
  for (const id of readers.entities.with(C.Wild, C.Position)) {
    const hunt = beastHunt(readers, id);
    const at = readers.entities.get(id, C.Position);
    const to = hunt === null ? undefined : readers.entities.get(hunt.quarry, C.Position);
    if (at === undefined || to === undefined) continue;
    const far = Math.max(Math.abs(at.x - to.x), Math.abs(at.y - to.y)) + Math.abs(at.z - to.z);
    if (far >= least) continue;
    least = far;
    best = readers.map.index(at.x, at.y, at.z);
  }
  return best;
}
