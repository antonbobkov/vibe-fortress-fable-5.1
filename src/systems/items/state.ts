/**
 * 13 items' saved state: `04-implementation/schemas/system-state.md` `ItemsState` and
 * `StockCount`. Private to the system.
 */

import type { RngState } from '@core/rng';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { ArtifactRecord } from './artifact-list';

export interface StockCountV1 {
  total: number;
  available: number;
  /** `[materialClass, units]`, sorted by class. */
  byClass: [string, number][];
  /** Units per quality tier 0 … 5. */
  byQuality: number[];
}

export interface ItemsStateV1 {
  stateVersion: 1;
  wantsHauling: EntityId[];
  noHome: EntityId[];
  /** `[slotKey, jobId]`, sorted by key. */
  slotReservations: [string, number][];
  rotQueue: { bucketTick: Tick; items: EntityId[] }[];
  /** Decay accumulated under the last sampled location and temperature. */
  rotRecords: { id: EntityId; type: number; progress: number; sampledTick: Tick; speed: number; due: Tick }[];
  miasmaTiles: [TileIndex, Tick][];
  pendingDeaths: { id: EntityId; species: number; tile: TileIndex; name: string | null; wornItems: EntityId[]; foreign?: boolean }[];
  /** `[typeIndex, StockCount]`, ascending type. */
  counts: [number, StockCountV1][];
  wealthCached: number;
  wealthLastEmitted: number;
  stockpileTiles: [TileIndex, EntityId][];
  rng: RngState;
  /** Superset (D-068): the types whose counts changed since the last `StocksChanged`. */
  dirtyTypes: number[];
  /** Superset: announced `StockpileFull` once per stockpile until it has space (T-M2-03). */
  fullStockpiles: EntityId[];
  /** Superset: the building part of the wealth (14 § Value, summed from `BuildingCompleted`/`Removed`). */
  buildingWealth: number;
  /** Superset: stockpiles whose haul priority the player set (D-071). */
  explicitPriority: EntityId[];
  /** Superset: empty containers on their way to a stockpile that wants them, `[containerId, stockpileId]`. */
  incomingContainers: [EntityId, EntityId][];
  /** § Artifacts, The list; omitted when empty. */
  artifacts?: ArtifactRecord[];
  /** Superset: the goods without a home still to go back to the set since the last notice (`Hauling.review`); omitted when none. */
  noHomeReview?: { at: EntityId; lapStart: EntityId; wrapped: boolean };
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

/** Insert into an ascending array; false when already present. */
export function sortedInsert(list: number[], value: number): boolean {
  const at = lowerBound(list, value);
  if (list[at] === value) return false;
  list.splice(at, 0, value);
  return true;
}

/**
 * Fill a list that is ascending, each value once, from a save. A save of before T-NEW may hold it out of order, with goods
 * in it thousands of times (`returnSome`): it is put right as it is read. No spread: a hall's list can be longer than a call takes.
 */
export function refillSorted(list: number[], saved: readonly number[]): void {
  list.length = 0;
  let good = true;
  for (let k = 0; k < saved.length; k += 1) {
    const v = saved[k] as number;
    if (k > 0 && v <= (saved[k - 1] as number)) good = false;
    list.push(v);
  }
  if (good) return;
  list.sort((a, b) => a - b);
  let kept = 0;
  for (const v of list) if (kept === 0 || v !== list[kept - 1]) list[kept++] = v;
  list.length = kept;
}

/** Insert every value of an ascending array into an ascending array in one pass (the result of repeated `sortedInsert`). */
export function sortedMerge(list: number[], extra: readonly number[]): void {
  if (extra.length === 0) return;
  if (list.length === 0 || (list[list.length - 1] as number) < (extra[0] as number)) {
    for (const v of extra) list.push(v);
    return;
  }
  // In place, from the back: the values both hold are counted first, so the merged length is known (no second array of
  // the whole list, which is tens of thousands of goods without a home).
  const start = lowerBound(list, extra[0] as number);
  let shared = 0;
  for (let i = start, j = 0; i < list.length && j < extra.length;) {
    const a = list[i] as number;
    const b = extra[j] as number;
    if (a < b) i += 1;
    else if (b < a) j += 1;
    else { shared += 1; i += 1; j += 1; }
  }
  let i = list.length - 1;
  let j = extra.length - 1;
  let w = list.length + extra.length - shared - 1;
  list.length = w + 1;
  while (j >= 0) {
    const a = i >= start ? (list[i] as number) : Number.NEGATIVE_INFINITY;
    const b = extra[j] as number;
    if (a > b) {
      list[w] = a;
      i -= 1;
    } else if (b > a) {
      list[w] = b;
      j -= 1;
    } else {
      list[w] = a;
      i -= 1;
      j -= 1;
    }
    w -= 1;
  }
}

/** Remove from an ascending array; false when absent. */
export function sortedRemove(list: number[], value: number): boolean {
  const at = lowerBound(list, value);
  if (list[at] !== value) return false;
  list.splice(at, 1);
  return true;
}

export function sortedHas(list: readonly number[], value: number): boolean {
  return list[lowerBound(list, value)] === value;
}
