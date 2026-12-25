/**
 * Stock counts: `02-systems/13-items-and-storage.md` § Stock counts and the stocks panel.
 *
 * ```
 * counts: Map<typeIndex, { total, byMaterialClass, byQuality, available (not forbidden, not reserved, not owned, not carried) }>
 * ```
 *
 * Maintained incrementally: every change to an item subtracts its old contribution and adds its
 * new one, and marks the type dirty for the batched `StocksChanged`. Counts are in units (a stack
 * of 25 bolts counts 25). A recount from the entities must always equal the incremental counts
 * (property `item accounting`).
 */

import { ItemFlag } from '@core/components';
import type { StockCountV1 } from './state';
import { sortedInsert } from './state';

/** What one item adds to the counts. */
export interface Contribution {
  readonly type: number;
  readonly units: number;
  readonly materialClass: string;
  readonly quality: number;
  readonly available: boolean;
}

/** The flags that keep an item from a `{ reservable: true }` search (13 § Searching). */
export const UNRESERVABLE = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Installed;

const UNAVAILABLE = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.Installed | ItemFlag.AtDepot | ItemFlag.Merchant;

/**
 * Whether an item is available (13: "not forbidden, not reserved, not owned"; an installed item is in use, D-074;
 * a cage that holds a creature and a carried item are in use).
 */
export function isAvailable(flags: number, occupantId = 0, carriedBy = 0): boolean {
  return (flags & UNAVAILABLE) === 0 && occupantId === 0 && carriedBy === 0;
}

interface Count {
  total: number;
  available: number;
  byClass: Map<string, number>;
  byQuality: number[];
}

function emptyCount(): Count {
  return { total: 0, available: 0, byClass: new Map(), byQuality: [0, 0, 0, 0, 0, 0] };
}

export class StockCounts {
  private readonly counts = new Map<number, Count>();
  /** Types changed since the last flush, ascending. */
  readonly dirty: number[] = [];

  add(c: Contribution, sign: 1 | -1): void {
    let count = this.counts.get(c.type);
    if (count === undefined) {
      count = emptyCount();
      this.counts.set(c.type, count);
    }
    const n = c.units * sign;
    count.total += n;
    if (c.available) count.available += n;
    const cls = (count.byClass.get(c.materialClass) ?? 0) + n;
    if (cls === 0) count.byClass.delete(c.materialClass);
    else count.byClass.set(c.materialClass, cls);
    const q = Math.max(0, Math.min(5, c.quality));
    count.byQuality[q] = (count.byQuality[q] as number) + n;
    if (count.total === 0) this.counts.delete(c.type);
    sortedInsert(this.dirty, c.type);
  }

  total(type: number): number {
    return this.counts.get(type)?.total ?? 0;
  }

  available(type: number): number {
    return this.counts.get(type)?.available ?? 0;
  }

  byClass(type: number, materialClass: string): number {
    return this.counts.get(type)?.byClass.get(materialClass) ?? 0;
  }

  byQuality(type: number): readonly number[] {
    return (this.counts.get(type)?.byQuality ?? [0, 0, 0, 0, 0, 0]).slice();
  }

  /** The types with a non-zero count, ascending. */
  types(): number[] {
    return Array.from(this.counts.keys()).sort((a, b) => a - b);
  }

  /** Take and clear the dirty list. */
  takeDirty(): number[] {
    const out = this.dirty.slice();
    this.dirty.length = 0;
    return out;
  }

  serialize(): [number, StockCountV1][] {
    return this.types().map((t) => {
      const c = this.counts.get(t) as Count;
      const byClass = Array.from(c.byClass.keys())
        .sort()
        .map((k): [string, number] => [k, c.byClass.get(k) as number]);
      return [t, { total: c.total, available: c.available, byClass, byQuality: c.byQuality.slice() }];
    });
  }

  deserialize(rows: readonly [number, StockCountV1][]): void {
    this.counts.clear();
    for (const [t, c] of rows) {
      this.counts.set(t, {
        total: c.total,
        available: c.available,
        byClass: new Map(c.byClass.map(([k, v]) => [k, v])),
        byQuality: c.byQuality.slice(),
      });
    }
  }

  clear(): void {
    this.counts.clear();
    this.dirty.length = 0;
  }
}

/**
 * T-1433: the available units (the stock counts' `available`: counted, not forbidden, reserved, owned, carried,
 * installed, at the depot, nor an occupied cage) by type and material, and of those the units that are empty containers
 * of their type's own class. `countAvailable` answers a filter of types, materials and an empty container from these
 * without visiting the items: a `maintain` order for barrels asked of 3,000 barrels every tick. Beside them, the units
 * a reservable search may take by their flags, which bound what a search finds (a blocked job's retry asks whether
 * any cage could be found at all before it searches the map for one). Kept by the same
 * accounting as the stock counts (each item's old contribution out, its new one in) and by every write of an item
 * container's contents; derived, never saved, rebuilt after load.
 */
export class AvailableUnits {
  private readonly units = new Map<number, Map<number, number>>();
  private readonly empty = new Map<number, Map<number, number>>();
  /**
   * The units of every item a reservable search may take by its flags and holder (none of `UNRESERVABLE`, not carried;
   * an unrecovered foreign item too), and of those the units holding no creature: what bounds a search's find from
   * above (`reservableUnits`).
   */
  private readonly reservable = new Map<number, Map<number, number>>();
  private readonly reservableUnoccupied = new Map<number, Map<number, number>>();

  /** An available item's units in (`sign` 1) or out (-1); `empty` when it is an empty container of its type's class. */
  add(type: number, material: number, units: number, empty: boolean, sign: 1 | -1): void {
    bump(this.units, type, material, units * sign);
    if (empty) bump(this.empty, type, material, units * sign);
  }

  /** An available container's units into (`sign` 1) or out of (-1) the empty ones, its contents changed. */
  addEmpty(type: number, material: number, units: number, sign: 1 | -1): void {
    bump(this.empty, type, material, units * sign);
  }

  /** An item's units in (`sign` 1) or out (-1) of the reservable ones; `unoccupied` when it holds no creature. */
  addReservable(type: number, material: number, units: number, unoccupied: boolean, sign: 1 | -1): void {
    bump(this.reservable, type, material, units * sign);
    if (unoccupied) bump(this.reservableUnoccupied, type, material, units * sign);
  }

  /**
   * The units of the types whose material passes `material` (of `only` alone, when it is given), or only those that
   * are empty containers.
   */
  sum(types: readonly number[], only: number | undefined, material: (m: number) => boolean, emptyOnly: boolean): number {
    return total(emptyOnly ? this.empty : this.units, types, only, material);
  }

  /** {@link sum}'s units by material, in no order; a material with none is not in it. */
  byMaterial(types: readonly number[], material: (m: number) => boolean, emptyOnly: boolean): Map<number, number> {
    const out = new Map<number, number>();
    for (const type of types) {
      for (const [m, units] of (emptyOnly ? this.empty : this.units).get(type) ?? []) if (material(m)) out.set(m, (out.get(m) ?? 0) + units);
    }
    return out;
  }

  /** The reservable units of the types whose material passes `material` (of `only` alone), or only those that hold no creature. */
  sumReservable(types: readonly number[], only: number | undefined, material: (m: number) => boolean, unoccupiedOnly: boolean): number {
    return total(unoccupiedOnly ? this.reservableUnoccupied : this.reservable, types, only, material);
  }

  /** `[type, material, units, unoccupied units]` rows of the reservable units, ascending, for the recount property. */
  reservableRows(): [number, number, number, number][] {
    return pairRows(this.reservable, this.reservableUnoccupied);
  }

  /** `[type, material, units, empty units]` rows, ascending, for the recount property. */
  rows(): [number, number, number, number][] {
    return pairRows(this.units, this.empty);
  }

  clear(): void {
    this.units.clear();
    this.empty.clear();
    this.reservable.clear();
    this.reservableUnoccupied.clear();
  }
}

function total(of: Map<number, Map<number, number>>, types: readonly number[], only: number | undefined, material: (m: number) => boolean): number {
  if (only !== undefined && !material(only)) return 0;
  let n = 0;
  for (const type of types) {
    const byMaterial = of.get(type);
    if (byMaterial === undefined) continue;
    if (only !== undefined) n += byMaterial.get(only) ?? 0;
    else for (const [m, units] of byMaterial) if (material(m)) n += units;
  }
  return n;
}

function pairRows(all: Map<number, Map<number, number>>, part: Map<number, Map<number, number>>): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const [type, byMaterial] of all) for (const [m, units] of byMaterial) out.push([type, m, units, part.get(type)?.get(m) ?? 0]);
  for (const [type, byMaterial] of part) for (const [m, units] of byMaterial) if (all.get(type)?.get(m) === undefined) out.push([type, m, 0, units]);
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function bump(of: Map<number, Map<number, number>>, type: number, material: number, n: number): void {
  if (n === 0) return;
  let byMaterial = of.get(type);
  if (byMaterial === undefined) {
    byMaterial = new Map();
    of.set(type, byMaterial);
  }
  const next = (byMaterial.get(material) ?? 0) + n;
  if (next === 0) {
    byMaterial.delete(material);
    if (byMaterial.size === 0) of.delete(type);
  } else byMaterial.set(material, next);
}
