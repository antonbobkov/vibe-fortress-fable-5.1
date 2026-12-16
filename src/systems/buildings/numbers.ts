/**
 * Names and numbers (`02-systems/14-buildings-and-rooms.md` § Names and numbers): a zone or a
 * building carries its number among the zones or buildings of its type ("Tomb #2", "Kitchen #1"),
 * given when it is made and never changed. Entity slots are reused (`create` takes the last freed
 * slot), so the slot order is not the order things were made in, and a number read off it would move.
 */

import type { EntityId } from '@core/types';

/** The number a new one of a type takes: one more than the highest a living one of that type holds; 1 for the first. */
export function nextNumber(held: Iterable<number | undefined>): number {
  let top = 0;
  for (const n of held) if (n !== undefined && n > top) top = n;
  return top + 1;
}

/**
 * An older save's zones or buildings, saved before they carried a number: each type's unnumbered
 * ones take the numbers after the highest of that type, in slot order, so that a save in which none
 * is numbered shows the numbers it showed before (they were the slot order then). `ids` as
 * `entities.with` lists them, ascending by slot.
 */
export function numberUnnumbered(ids: readonly EntityId[], typeOf: (id: EntityId) => number,
  numberOf: (id: EntityId) => number | undefined, write: (id: EntityId, number: number) => void): void {
  const top = new Map<number, number>();
  const unnumbered: EntityId[] = [];
  for (const id of ids) {
    const n = numberOf(id);
    if (n === undefined) unnumbered.push(id);
    else top.set(typeOf(id), Math.max(top.get(typeOf(id)) ?? 0, n));
  }
  for (const id of unnumbered) {
    const n = (top.get(typeOf(id)) ?? 0) + 1;
    top.set(typeOf(id), n);
    write(id, n);
  }
}
