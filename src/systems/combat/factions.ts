/**
 * Combat factions and hostility rules: `02-systems/16-combat.md` § Concepts.
 */

import { isBodiless } from '@core/species-flags';
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { GameEvent } from '@core/events';
import { isQuiet } from '@core/keeper';
import type { EntityId } from '@core/types';

/** § Threat detection: whether a creature lies senseless: it frightens nobody until it wakes (T-1859). */
export function isSenseless(entities: Pick<EntityStore, 'get'>, id: EntityId): boolean {
  return entities.get(id, C.Body)?.conscious === false;
}

/**
 * Checks whether two faction strings are inherently hostile to each other.
 *
 * Rules from 16 § Concepts:
 * - `fortress` vs `hostile:*` and `deep` always
 * - `trader:*` vs `hostile:*` and `deep` always
 * - `deep` vs everyone always
 */
export function isFactionHostile(factionA: string, factionB: string): boolean {
  if (factionA === '' || factionB === '') return false;
  if (factionA === factionB) return false;
  if (factionA === 'deep' || factionB === 'deep') return true;

  if (factionA === 'fortress') {
    return factionB.startsWith('hostile') || factionB === 'deep';
  }
  if (factionB === 'fortress') {
    return factionA.startsWith('hostile') || factionA === 'deep';
  }

  if (factionA.startsWith('trader')) {
    return factionB.startsWith('hostile') || factionB === 'deep';
  }
  if (factionB.startsWith('trader')) {
    return factionA.startsWith('hostile') || factionA === 'deep';
  }

  return false;
}

/** One of the hall or of a caravan at its depot: no foe of either. */
function friendly(entities: Pick<EntityStore, 'get'>, id: EntityId): boolean {
  const faction = entities.get(id, C.Creature)?.faction;
  return faction === 'fortress' || isGuest(entities, id);
}

/** One of a caravan (20), its guards and beasts too. */
export function isGuest(entities: Pick<EntityStore, 'get'>, id: EntityId): boolean {
  return entities.get(id, C.Creature)?.faction.startsWith('trader') === true;
}

/**
 * 16 § Ranged resolution, A missile gone astray: an `AttackResolved` that struck one it was not meant for
 * (`aimedAt`), between two of the hall or its guests. It is a mishap and no attack: nobody strikes back.
 */
export function wentAstray(entities: Pick<EntityStore, 'get'>, event: GameEvent): boolean {
  return event['aimedAt'] !== undefined && friendly(entities, event['attackerId'] as EntityId) && friendly(entities, event['defenderId'] as EntityId);
}

/**
 * Checks whether creature `a` is hostile to creature `b`.
 * Considers factions, explicit targets, and animal attack states.
 */
export function isCreatureHostile(
  entities: EntityStore,
  a: EntityId,
  b: EntityId,
  targetOfFn?: (id: EntityId) => EntityId,
): boolean {
  if (a === b || a === 0 || b === 0) return false;
  if (!entities.alive(a) || !entities.alive(b)) return false;
  // Nothing is an enemy of what has no body, nor it of anything.
  if (isBodiless(entities, a) || isBodiless(entities, b)) return false;

  // Explicit target check
  if (targetOfFn) {
    if (targetOfFn(a) === b || targetOfFn(b) === a) return true;
  }

  const creatureA = entities.get(a, C.Creature);
  const creatureB = entities.get(b, C.Creature);
  if (!creatureA || !creatureB) return false;

  const fA = creatureA.faction;
  const fB = creatureB.faction;

  // Wild animals are hostile only while in 'attack' state (08)
  if (fA === 'wild') {
    const wild = entities.get(a, C.Wild);
    if (wild?.state === 'attack') return true;
    return false;
  }
  if (fB === 'wild') {
    const wild = entities.get(b, C.Wild);
    if (wild?.state === 'attack') return true;
    return false;
  }

  if (!isFactionHostile(fA, fB)) return false;
  // 18 § Cavern monsters, § Great beasts: nobody goes unasked for the keeper of a quiet barrow or a beast let be, nor it for them.
  return !isQuiet(entities.get(a, C.Hostile)) && !isQuiet(entities.get(b, C.Hostile));
}
