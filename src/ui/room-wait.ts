/**
 * Many idle while much waits for room (11 § Player-facing behavior, T-1864): when every stockpile that takes a thing is
 * full there is no haul to give, and the idle have nothing to carry. The Units and Jobs panels say so beside the idle,
 * for as long as it is so, and `hint_no_room` once in a hall. Presentation only.
 */

import type { ReaderSet } from '@core/readers';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { ROOM_WAIT_BIN_PERCENT, ROOM_WAIT_IDLE, ROOM_WAIT_IDLE_SHARE, ROOM_WAIT_KINDS, ROOM_WAIT_THINGS, ROOM_WAIT_THINGS_EACH } from './constants';
import { idleDwarves } from './panels/units';
import type { Strings } from './strings';

/**
 * With `ROOM_WAIT_IDLE` idle and `ROOM_WAIT_THINGS` things waiting for room, or in a small hall with `ROOM_WAIT_IDLE_SHARE` of
 * its dwarves idle and `ROOM_WAIT_THINGS_EACH` things for each of them, how many of each, what most of the
 * things are, and whether bins would help (`ROOM_WAIT_BIN_PERCENT` of them go into bins, and no stockpile that takes those has any);
 * else null.
 */
export function roomWait(readers: ReaderSet): { readonly idle: number; readonly things: number; readonly kinds: readonly string[]; readonly bins: boolean } | null {
  if (!readers.has('10') || !readers.has('13')) return null;
  const all = readers.of<DwarvesReader>('10').list();
  const idle = idleDwarves(readers, all);
  if (idle === 0 || idle < Math.min(ROOM_WAIT_IDLE, all.length * ROOM_WAIT_IDLE_SHARE)) return null;
  const { n, kinds, binless } = readers.of<ItemsReader>('13').wantRoom();
  return n < Math.min(ROOM_WAIT_THINGS, all.length * ROOM_WAIT_THINGS_EACH) ? null : { idle, things: n, kinds: kinds.slice(0, ROOM_WAIT_KINDS), bins: binless * 100 >= n * ROOM_WAIT_BIN_PERCENT };
}

/** The words of {@link roomWait} by a string of the keys `{idle}`, `{things}` and `{kinds}`; '' when there is nothing to say. With `bins`, the string that names them too where that would help. */
export function roomWaitText(readers: ReaderSet, strings: Strings, key: string, bins = key): string {
  const wait = roomWait(readers);
  return wait === null ? '' : strings.get(wait.bins ? bins : key, { idle: wait.idle, things: wait.things, kinds: wait.kinds.join(', ') });
}
