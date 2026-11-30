/**
 * 14 § Doors and hatches, breaking; 18 § Siege breakers, the ram (T-822): how long a door, a built
 * wall or a fortification holds against a breaker, by its material's class; and the picklock
 * (T-823): how long a lock holds against picking.
 */

import type { Building } from '@core/components';
import type { Registry } from '@core/registry';
import {
  DOOR_BREAK_TICKS,
  DOOR_BREAK_TICKS_METAL,
  DOOR_BREAK_TICKS_STONE,
  LOCK_PICK_TICKS,
  LOCK_PICK_TICKS_STONE,
  WALL_BREAK_TICKS,
  WALL_BREAK_TICKS_METAL,
  WALL_BREAK_TICKS_STONE,
} from './constants';

/** The building types a ram breaks besides doors: the constructions that block a walker. */
export const RAM_BREAKS: ReadonlySet<string> = new Set(['wall', 'fortification']);

/**
 * Ticks of a ram's work a built building takes to break, or 0 when it cannot be broken: a door by
 * any breaker, a built wall or fortification by a ram only. Wood and bone break soonest, metal
 * last; stone, glass and every other class between. A breaker without a ram takes `RAM_STRIKES`
 * times as long at a door (T-841; 14 keeps the work).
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

/**
 * 18 § Siege breakers, the picklock (T-823): ticks of picking the lock of a built door or hatch
 * takes, or 0 when it cannot be picked: a metal one is barred, and nothing else has a lock. Wood
 * and bone half a day, stone, glass and every other class a day.
 */
export function pickTicksOf(b: Pick<Building, 'type' | 'material'>, registry: Registry): number {
  const typeId = registry.table<{ id: string }>('buildings').byIndex(b.type)?.id ?? '';
  if (typeId !== 'door' && typeId !== 'hatch') return 0;
  const cls = registry.table<{ id: string; class?: string }>('materials').byIndex(b.material)?.class ?? '';
  if (cls === 'metal') return 0;
  return cls === 'wood' || cls === 'bone' ? LOCK_PICK_TICKS : LOCK_PICK_TICKS_STONE;
}
