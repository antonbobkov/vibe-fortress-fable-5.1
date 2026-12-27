/**
 * 14 buildings' saved state: `04-implementation/schemas/system-state.md` `BuildingsState`.
 * Private to the system.
 */

import type { RngState } from '@core/rng';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { DeadDwarf } from './burial';
import type { DeathFacts, Remembered } from './remembered';
import type { RoomPlan } from './room-plans';

export interface BuildingsStateV1 {
  stateVersion: 1;
  /** `[tile, zoneId]`, ascending tile. One zone per tile; a meeting area over a hall is kept in its own tiles (D-071). */
  zoneAt: [TileIndex, EntityId][];
  hearthId: EntityId;
  /** 14 § Carry the hearth: the new hearth, from its placing till the embers are laid in it, and when the fire last moved. Absent: none, never. */
  nextHearthId?: EntityId;
  hearthMovedAt?: Tick;
  depots: EntityId[];
  coffins: EntityId[];
  dirtyRooms: EntityId[];
  pendingToggles: { id: EntityId; on: boolean; atTick: Tick }[];
  rng: RngState;
  /** Superset: buildings waiting for their build or deconstruct job (D-073). */
  pendingJobs: EntityId[];
  /** Superset: tiles `MagmaContact` named, for 14's next tick (D-098). */
  magmaTouched?: TileIndex[];
  /** T-M4-13: common furniture targeted by a sulk, removed only during 14's tick. */
  brokenFurniture?: EntityId[];
  /** T-M5-05: lamp coverage and the original crop light under each covered tile. */
  lampLight?: { tile: TileIndex; count: number; baseLit: boolean }[];
  doorBreakProgress?: [EntityId, number][];
  deadDwarves?: DeadDwarf[];
  burialAssignments?: [EntityId, EntityId][];
  /** 14 § Burial, Remains: the items ordered buried, in the order given; omitted when none. */
  remainsOrders?: EntityId[];
  /** 14 § Burial, A name on a slab: the names ordered cut, `[slab item, dead dwarf]`, ascending slab; omitted when none. */
  slabNames?: [EntityId, EntityId][];
  /** 14 § The drying rack: the day's weather so far (not clear at some hour; wet), kept while a rack is built. */
  rackDay?: { notClear: boolean; wet: boolean };
  /** 14 § Doors and hatches: the alert level the doors last heard, while a change of it is still to be told; omitted else. */
  alertHandled?: string;
  /** 14 § Burial, The remembered: the hall's dead whose coffin or slab stands, in the order they were buried. */
  remembered?: Remembered[];
  /** The epitaph facts of the dead who are not remembered (no coffin or slab yet, or none any more), ascending id. */
  deathFacts?: [EntityId, DeathFacts][];
  /** 14 § Zones, A room in one order: the rooms planned and not cut yet, ascending id; omitted when none. */
  roomPlans?: RoomPlan[];
}

/** Binary search: the insertion point of `value` in an ascending array. */
export function lowerBound(list: readonly number[], value: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((list[mid] as number) < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function sortedInsert(list: number[], value: number): boolean {
  const at = lowerBound(list, value);
  if (list[at] === value) return false;
  list.splice(at, 0, value);
  return true;
}

export function sortedRemove(list: number[], value: number): boolean {
  const at = lowerBound(list, value);
  if (list[at] !== value) return false;
  list.splice(at, 1);
  return true;
}
