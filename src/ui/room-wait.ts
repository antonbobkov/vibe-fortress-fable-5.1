/**
 * Many idle while much waits for room (11 § Player-facing behavior, T-1864): when every stockpile that takes a thing is
 * full there is no haul to give, and the idle have nothing to carry. The Units and Jobs panels say so beside the idle,
 * for as long as it is so, and `hint_no_room` once in a hall. Presentation only.
 */

import type { ReaderSet } from '@core/readers';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { ROOM_WAIT_IDLE, ROOM_WAIT_IDLE_SHARE, ROOM_WAIT_KINDS, ROOM_WAIT_THINGS, ROOM_WAIT_THINGS_EACH } from './constants';
import { idleDwarves } from './panels/units';
import type { Strings } from './strings';

/**
 * With `ROOM_WAIT_IDLE` idle and `ROOM_WAIT_THINGS` things waiting for room, or in a small hall with `ROOM_WAIT_IDLE_SHARE` of
 * its dwarves idle and `ROOM_WAIT_THINGS_EACH` things for each of them, how many of each and what most of the things are; else null.
 */
export function roomWait(readers: ReaderSet): { readonly idle: number; readonly things: number; readonly kinds: readonly string[] } | null {
  if (!readers.has('10') || !readers.has('13')) return null;
  const all = readers.of<DwarvesReader>('10').list();
  const idle = idleDwarves(readers, all);
  if (idle === 0 || idle < Math.min(ROOM_WAIT_IDLE, all.length * ROOM_WAIT_IDLE_SHARE)) return null;
  const { n, kinds } = readers.of<ItemsReader>('13').wantRoom();
  return n < Math.min(ROOM_WAIT_THINGS, all.length * ROOM_WAIT_THINGS_EACH) ? null : { idle, things: n, kinds: kinds.slice(0, ROOM_WAIT_KINDS) };
}

/** The words of {@link roomWait} by a string of the keys `{idle}`, `{things}` and `{kinds}`; '' when there is nothing to say. */
export function roomWaitText(readers: ReaderSet, strings: Strings, key: string): string {
  const wait = roomWait(readers);
  return wait === null ? '' : strings.get(key, { idle: wait.idle, things: wait.things, kinds: wait.kinds.join(', ') });
}
