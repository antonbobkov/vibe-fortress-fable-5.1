/**
 * 16 § Ranged resolution, A missile gone astray: what one of the hall shot one of its own with (T-1626). The log tells
 * such a hit and such a death as a mistake, and 15 gives the shooter its thought.
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { weaponOf } from './melee';

/** What a creature shoots, by the item it holds now: `arrow`, `bolt`, `spell` for a channel, or `shot` when it has put its launcher away. */
export function missileOf(entities: Pick<EntityStore, 'get' | 'alive'>, registry: Registry, id: EntityId): string {
  const launcher = weaponOf(entities, registry, id)?.weaponDef.launcher;
  return launcher === undefined ? 'shot' : launcher.ammo ?? 'spell';
}

/**
 * What a dwarf of the hall killed one of the hall with, or undefined when it is no such death. Nobody of the hall
 * strikes at its own, so whom a dwarf of it kills there it shot by mistake.
 */
export function killedByMistake(entities: Pick<EntityStore, 'get' | 'has' | 'alive'>, registry: Registry, killerId: EntityId, victimId: EntityId): string | undefined {
  if (killerId === 0 || killerId === victimId || !entities.has(killerId, C.Brain)) return undefined;
  const ours = (id: EntityId): boolean => entities.get(id, C.Creature)?.faction === 'fortress';
  return ours(killerId) && ours(victimId) ? missileOf(entities, registry, killerId) : undefined;
}
