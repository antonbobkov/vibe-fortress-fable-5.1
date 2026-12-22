/**
 * `10` § Relationships (T-1264): closeness, close friends and acquaintances.
 *
 * A pair's closeness is its talk count (`Relationships.talkCount`). A talk adds one, to at most
 * `TALKS_MAX`; every `TALK_FADE_DAYS` days each closeness falls by one, and one at zero is
 * forgotten. Close friends are mutual and few: a pair whose closeness is `FRIEND_TALKS` or more
 * become friends when each has room among its `FRIENDS_MAX`, or its least close friend is less close
 * than this pair, who is then dropped (on both sides). A friend whose closeness falls under
 * `FRIEND_TALKS` is an acquaintance again. The spouse is a friend outside the limit and never fades.
 */
import { C, type Relationships } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { EntityId } from '@core/types';
import { FRIEND_TALKS, FRIENDS_MAX, TALKS_MAX } from './constants';

/** A dwarf's closeness to another: its talk count, 0 for a stranger. */
export function closeness(rel: Relationships, other: EntityId): number {
  for (const [id, n] of rel.talkCount) if (id === other) return n;
  return 0;
}

/** The friends that count toward `FRIENDS_MAX`: all but the spouse. */
function limited(rel: Relationships): EntityId[] {
  return rel.friends.filter((f) => f !== rel.spouse);
}

/** The least close of a dwarf's limited friends: the lowest closeness, the highest id on a tie; 0 for none. */
function leastClose(rel: Relationships): EntityId {
  let pick = 0;
  let low = Infinity;
  for (const f of limited(rel)) {
    const n = closeness(rel, f);
    if (n < low || (n === low && f > pick)) { pick = f; low = n; }
  }
  return pick;
}

/** Whether a dwarf has room for a friend of closeness `n`: fewer than `FRIENDS_MAX`, or its least close is less close. */
function roomFor(rel: Relationships, n: number): boolean {
  return limited(rel).length < FRIENDS_MAX || closeness(rel, leastClose(rel)) < n;
}

/** Ends the friendship of `a` and `b` on both sides; a spouse is never dropped. */
export function unfriend(entities: EntityStore, a: EntityId, b: EntityId): void {
  for (const [x, y] of [[a, b], [b, a]] as [EntityId, EntityId][]) {
    const rel = entities.get(x, C.Relationships);
    if (rel === undefined || rel.spouse === y || !rel.friends.includes(y)) continue;
    entities.add(x, C.Relationships, { ...rel, friends: rel.friends.filter((f) => f !== y) });
  }
}

/** One talk of `a` and `b`: their closeness rises on both sides, and they may become close friends. */
export function talkedTogether(entities: EntityStore, a: EntityId, b: EntityId): void {
  for (const [x, y] of [[a, b], [b, a]] as [EntityId, EntityId][]) {
    const rel = entities.get(x, C.Relationships);
    if (rel === undefined) continue;
    const counts = new Map(rel.talkCount);
    counts.set(y, Math.min(TALKS_MAX, (counts.get(y) ?? 0) + 1));
    entities.add(x, C.Relationships, { ...rel, talkCount: Array.from(counts).sort((p, q) => p[0] - q[0]) });
  }
  const ra = entities.get(a, C.Relationships);
  const rb = entities.get(b, C.Relationships);
  if (ra === undefined || rb === undefined) return;
  const n = closeness(ra, b);
  const needA = !ra.friends.includes(b);
  const needB = !rb.friends.includes(a);
  if (n < FRIEND_TALKS || (!needA && !needB)) return;
  if ((needA && !roomFor(ra, n)) || (needB && !roomFor(rb, n))) return;
  for (const [x, y, need] of [[a, b, needA], [b, a, needB]] as [EntityId, EntityId, boolean][]) {
    if (!need) continue;
    const rel = entities.get(x, C.Relationships);
    if (rel === undefined) continue;
    if (limited(rel).length >= FRIENDS_MAX) unfriend(entities, x, leastClose(rel));
    const now = entities.get(x, C.Relationships) ?? rel;
    entities.add(x, C.Relationships, { ...now, friends: [...now.friends, y].sort((p, q) => p - q) });
  }
}

/**
 * Every `TALK_FADE_DAYS` days: each closeness of each of `dwarves` falls by one (from at most
 * `TALKS_MAX`, for a save that counted higher), one at zero is forgotten, a friend under
 * `FRIEND_TALKS` becomes an acquaintance, and a dwarf over `FRIENDS_MAX` keeps its closest.
 */
export function fadeTies(entities: EntityStore, dwarves: readonly EntityId[]): void {
  for (const id of dwarves) {
    const rel = entities.get(id, C.Relationships);
    if (rel === undefined || rel.talkCount.length === 0) continue;
    const talkCount = rel.talkCount
      .map(([other, n]) => [other, Math.min(n, TALKS_MAX) - 1] as [EntityId, number])
      .filter(([, n]) => n > 0);
    entities.add(id, C.Relationships, { ...rel, talkCount });
  }
  for (const id of dwarves) {
    let rel = entities.get(id, C.Relationships);
    if (rel === undefined) continue;
    for (const f of limited(rel)) if (closeness(rel, f) < FRIEND_TALKS) unfriend(entities, id, f);
    rel = entities.get(id, C.Relationships);
    while (rel !== undefined && limited(rel).length > FRIENDS_MAX) {
      unfriend(entities, id, leastClose(rel));
      rel = entities.get(id, C.Relationships);
    }
  }
}

/**
 * `10` § Relationships: a grudge fades `GRUDGE_DAYS` after the argument that made it (T-1411).
 * At `DayPassed` every grudge whose `untilTick` has come is dropped.
 */
export function fadeGrudges(entities: EntityStore, dwarves: readonly EntityId[], tick: number): void {
  for (const id of dwarves) {
    const rel = entities.get(id, C.Relationships);
    if (rel === undefined || rel.grudges.length === 0) continue;
    const grudges = rel.grudges.filter((g) => g.untilTick > tick);
    if (grudges.length !== rel.grudges.length) entities.add(id, C.Relationships, { ...rel, grudges });
  }
}
