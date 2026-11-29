/**
 * 14 § Doors and hatches, breaking; 18 § Siege breakers, the ram (T-822): how long a door, a built
 * wall or a fortification holds against a breaker, by its material's class.
 */

import type { Building } from '@core/components';
import type { Registry } from '@core/registry';
import {
  DOOR_BREAK_TICKS,
  DOOR_BREAK_TICKS_METAL,
  DOOR_BREAK_TICKS_STONE,
  WALL_BREAK_TICKS,
  WALL_BREAK_TICKS_METAL,
  WALL_BREAK_TICKS_STONE,
} from './constants';

/** The building types a ram breaks besides doors: the constructions that block a walker. */
export const RAM_BREAKS: ReadonlySet<string> = new Set(['wall', 'fortification']);

/**
 * Ticks of a breaker's work a built building takes to break, or 0 when it cannot be broken: a door
 * by any breaker, a built wall or fortification by a ram only. Wood and bone break soonest, metal
 * last; stone, glass and every other class between.
 */
export function breakTicksOf(b: Pick<Building, 'type' | 'material'>, ram: boolean, registry: Registry): number {
  const typeId = registry.table<{ id: string }>('buildings').byIndex(b.type)?.id ?? '';
  const door = typeId === 'door';
  if (!door && !(ram && RAM_BREAKS.has(typeId))) return 0;
  const cls = registry.table<{ id: string; class?: string }>('materials').byIndex(b.material)?.class ?? '';
  if (cls === 'wood' || cls === 'bone') return door ? DOOR_BREAK_TICKS : WALL_BREAK_TICKS;
  if (cls === 'metal') return door ? DOOR_BREAK_TICKS_METAL : WALL_BREAK_TICKS_METAL;
  return door ? DOOR_BREAK_TICKS_STONE : WALL_BREAK_TICKS_STONE;
}
