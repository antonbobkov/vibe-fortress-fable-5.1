/**
 * The goods without a home (13 § The "wants hauling" set, `noHome`) by their kind as a stockpile's filter sees it, for
 * the turns at a stockpile's slots (13 § Stockpiles): a stockpile whose filter's answer follows from a good's kind looks
 * only at the goods of the kinds it takes. Kept as `noHome` changes and as its goods change, instead of being read again
 * from every good at each items tick with turns. Derived, never saved: a load builds it again from `noHome`.
 */

import type { EntityId } from '@core/types';
import { lowerBound } from './state';

/** The kind of a good in no list: a forbidden one, which no filter takes, or one that is gone. */
export const NO_KIND = -2;

/**
 * So many joined, and twice as many as there are goods, are read in unasked: the same goods leave `noHome` and join it again at each
 * re-examination, and a hall whose stockpiles take no turns asks for no list all year.
 */
const ADDED_LIMIT = 1024;

interface KindList {
  /** Ascending; may hold goods that have left the list since (`stale` of them at most). */
  ids: EntityId[];
  /** Goods that joined since it was last read, in the order they joined. */
  added: EntityId[];
  stale: number;
}

export class WaitingIndex {
  /** Each good of the index and its kind. */
  private readonly kindOf = new Map<EntityId, number>();
  private readonly lists = new Map<number, KindList>();
  private built = true;
  /** While frozen, the goods whose place is to be read again from `noHome` and from the good when it thaws. */
  private frozen = false;
  private readonly deferred: EntityId[] = [];

  constructor(
    /** A good's kind now (`NO_KIND` for one in no list). */
    private readonly kindNow: (id: EntityId) => number,
    /** Whether a good is in `noHome`. */
    private readonly member: (id: EntityId) => boolean,
  ) {}

  /** The goods in the index. */
  get size(): number {
    return this.kindOf.size;
  }

  /** The entries the lists hold, with those that stand in them more than once or have left. */
  get entries(): number {
    return Array.from(this.lists.values()).reduce((n, list) => n + list.ids.length + list.added.length, 0);
  }

  /** Forget everything (a load): until it is built again (`sync`), nothing is kept. */
  reset(): void {
    this.kindOf.clear();
    this.lists.clear();
    this.built = false;
    this.frozen = false;
    this.deferred.length = 0;
  }

  /** Built and in step with `noHome` (ascending), or built again from it. */
  sync(noHome: readonly EntityId[]): void {
    if (this.built && !this.frozen && this.kindOf.size === noHome.length) return;
    this.reset();
    this.built = true;
    // `noHome` is ascending: each list is made in order.
    for (const id of noHome) {
      const kind = this.kindNow(id);
      this.kindOf.set(id, kind);
      if (kind === NO_KIND) continue;
      const list = this.lists.get(kind);
      if (list === undefined) this.lists.set(kind, { ids: [id], added: [], stale: 0 });
      else list.ids.push(id);
    }
  }

  /** A good joined `noHome`. */
  add(id: EntityId): void {
    if (!this.built) return;
    if (this.frozen) this.deferred.push(id);
    else this.put(id, this.kindNow(id));
  }

  /** A good left `noHome`. */
  remove(id: EntityId): void {
    if (!this.built) return;
    if (this.frozen) this.deferred.push(id);
    else this.drop(id);
  }

  /** A good left `noHome` by a turn's own haul: it leaves the index at once, frozen or not. */
  removeNow(id: EntityId): void {
    if (this.built) this.drop(id);
  }

  /** A good may have changed its kind. */
  touch(id: EntityId): void {
    if (!this.built) return;
    if (this.frozen) {
      this.deferred.push(id);
      return;
    }
    if (!this.kindOf.has(id)) return;
    this.put(id, this.kindNow(id));
  }

  /** From now until `thaw`, the index stands as it is but for `removeNow`. */
  freeze(): void {
    this.frozen = true;
  }

  /** The changes held back while frozen are read. */
  thaw(): void {
    this.frozen = false;
    const ids = this.deferred.splice(0);
    for (const id of ids) {
      if (this.member(id)) this.put(id, this.kindNow(id));
      else this.drop(id);
    }
  }

  /** The goods whose place is held back while frozen (they may have joined, left or changed kind). */
  heldBack(): readonly EntityId[] {
    return this.deferred;
  }

  /** The kinds that have goods (some lists may have lost theirs since they were last read). */
  kinds(): number[] {
    return Array.from(this.lists.keys());
  }

  /** The first good of a kind that passes `test`, in no set order, read without putting the list in order. */
  find(kind: number, test: (id: EntityId) => boolean): EntityId | undefined {
    const list = this.lists.get(kind);
    if (list === undefined) return undefined;
    for (const part of [list.ids, list.added]) {
      for (const id of part) if (this.kindOf.get(id) === kind && test(id)) return id;
    }
    return undefined;
  }

  /** Whether a good is in the index with this kind. */
  holds(id: EntityId, kind: number): boolean {
    return this.kindOf.get(id) === kind;
  }

  /**
   * The goods of a kind, ascending, with perhaps some that have left it since (`holds` tells them). The array is not
   * changed afterwards: a later change makes a new one.
   */
  ids(kind: number): readonly EntityId[] {
    const list = this.lists.get(kind);
    if (list === undefined) return [];
    if (list.added.length === 0 && list.stale * 2 <= list.ids.length) return list.ids;
    const kept = list.stale > 0 ? list.ids.filter((id) => this.kindOf.get(id) === kind) : list.ids;
    const added = list.added.filter((id) => this.kindOf.get(id) === kind).sort((a, b) => a - b);
    let ids = kept;
    if (added.length > 0) {
      ids = [];
      let a = 0;
      let b = 0;
      while (a < kept.length || b < added.length) {
        const x = a < kept.length ? (kept[a] as EntityId) : Number.POSITIVE_INFINITY;
        const y = b < added.length ? (added[b] as EntityId) : Number.POSITIVE_INFINITY;
        const next = x <= y ? x : y;
        if (x <= y) a += 1;
        if (y <= x) b += 1;
        if (ids[ids.length - 1] !== next) ids.push(next);
      }
    }
    if (ids.length === 0) {
      this.lists.delete(kind);
      return ids;
    }
    this.lists.set(kind, { ids, added: [], stale: 0 });
    return ids;
  }

  private put(id: EntityId, kind: number): void {
    const was = this.kindOf.get(id);
    if (was === kind) return;
    if (was !== undefined) this.drop(id);
    this.kindOf.set(id, kind);
    if (kind === NO_KIND) return;
    let list = this.lists.get(kind);
    if (list !== undefined && list.added.length >= ADDED_LIMIT && list.added.length >= 2 * this.kindOf.size) {
      this.ids(kind);
      list = this.lists.get(kind);
    }
    if (list === undefined) this.lists.set(kind, { ids: [], added: [id], stale: 0 });
    else list.added.push(id);
  }

  private drop(id: EntityId): void {
    const kind = this.kindOf.get(id);
    if (kind === undefined) return;
    this.kindOf.delete(id);
    const list = kind === NO_KIND ? undefined : this.lists.get(kind);
    if (list !== undefined) list.stale += 1;
  }
}

/**
 * Ascending lists of goods walked as one, in turn after a good: the ids above it in ascending order, then round again
 * from the lowest up to it, but those `keep` refuses (of a list, by its place in `lists`). Each list is read, never changed.
 */
export class TurnOrder {
  private readonly lists: readonly (readonly EntityId[])[];
  private readonly keep: ((id: EntityId, list: number) => boolean) | undefined;
  private readonly from: number[];
  private readonly at: number[];
  private wrapped = false;

  constructor(lists: readonly (readonly EntityId[])[], after: EntityId, keep?: (id: EntityId, list: number) => boolean) {
    this.lists = lists;
    this.keep = keep;
    this.from = lists.map((l) => lowerBound(l, after + 1));
    this.at = this.from.slice();
  }

  /** The next good in turn, or 0 when every one has been given. */
  next(): EntityId {
    for (;;) {
      let best = -1;
      let bestId = Number.POSITIVE_INFINITY;
      for (let k = 0; k < this.lists.length; k += 1) {
        const list = this.lists[k] as readonly EntityId[];
        const at = this.at[k] as number;
        const end = this.wrapped ? (this.from[k] as number) : list.length;
        if (at < end && (list[at] as EntityId) < bestId) {
          bestId = list[at] as EntityId;
          best = k;
        }
      }
      if (best >= 0) {
        this.at[best] = (this.at[best] as number) + 1;
        if (this.keep !== undefined && !this.keep(bestId, best)) continue;
        return bestId;
      }
      if (this.wrapped) return 0;
      this.wrapped = true;
      for (let k = 0; k < this.at.length; k += 1) this.at[k] = 0;
    }
  }
}
