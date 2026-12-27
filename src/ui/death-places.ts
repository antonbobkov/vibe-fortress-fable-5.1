/**
 * 11 § Blocking and retry, *Where one of us fell*, as the player reads it: the words of the wait, and what `[x]` and the body's
 * own key say about it. Read-only.
 */
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { DeathView, JobsReader } from '@systems/jobs';
import { DEATH_WAIT_DAYS } from '@systems/jobs/constants';
import { theBeasts } from './keep-out';
import { listText } from './messages';
import type { Strings } from './strings';

type Env = { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings };

/** The places where one of ours fell to a beast that is about there now, in the order of the deaths. */
export function deathPlaces(readers: ReaderSet): readonly DeathView[] {
  return readers.has('11') ? (readers.of<JobsReader>('11').deathPlaces?.() ?? []).filter((p) => p.beast !== 0) : [];
}

/** The place of the body whose view is open, by its item; undefined for any other thing, or with no beast about. */
export function deathPlaceOfBody(readers: ReaderSet, itemId: EntityId): DeathView | undefined {
  const places = deathPlaces(readers);
  if (places.length === 0 || itemId === 0 || !readers.has('14')) return undefined;
  const dead = readers.of<BuildingsReader>('14').deadOf(itemId);
  return places.find((p) => p.id === dead);
}

/** The words a line about a place takes: who, the beast, and how many days are left at most. */
export function deathWaitWords(env: Env, place: DeathView): { readonly name: string; readonly beast: string; readonly n: number } {
  const beast = place.beast === 0 ? '' : theBeasts(env.readers, env.registry, env.strings, [place.beast]);
  return {
    name: place.name,
    beast: beast === '' ? env.strings.get('announce.keep_out.beast') : beast,
    n: Math.max(1, Math.ceil((place.until - env.readers.calendar.tick) / TICKS_PER_DAY)),
  };
}

/** The end of the line of a death: that nobody goes there now, and the key that leaves the body. Empty when nobody is kept away. */
export function leaveOffer(env: Env, dwarfId: EntityId): string {
  const place = deathPlaces(env.readers).find((p) => p.id === dwarfId && p.waits);
  return place === undefined ? '' : env.strings.get('announce.dead_awaited.offer', deathWaitWords(env, place));
}

/**
 * What `[x]` says now: of the body whose view is open, else of the last who fell where a beast is about and whoever fell
 * there with them. They are left for now, or, left already, that is taken back.
 */
export function leaveKey(readers: ReaderSet, itemId: EntityId): readonly Command[] {
  const places = deathPlaces(readers);
  const one = deathPlaceOfBody(readers, itemId) ?? places[places.length - 1];
  if (one === undefined) return [];
  const all = itemId !== 0 && deathPlaceOfBody(readers, itemId) !== undefined ? [one] : places.filter((p) => p.beast === one.beast && (p.how === 'leave') === (one.how === 'leave'));
  return all.map((p) => ({ type: 'FetchDead', dwarfId: p.id, how: one.how === 'leave' ? 'wait' : 'leave' }));
}

/** The words of the line that such orders bring, for the status row while the game is paused and the log hears of them at the next tick only. */
export function fetchSaid(env: Env, orders: readonly Command[]): string {
  const places = deathPlaces(env.readers).filter((p) => orders.some((o) => o['dwarfId'] === p.id));
  const [first] = places;
  if (first === undefined) return '';
  const names = places.map((p) => p.name);
  const how = orders[0]?.['how'] === 'wait' && !first.waits ? 'now' : String(orders[0]?.['how']);
  return env.strings.get(`announce.dead_awaited.${how}`, { who: listText(env.strings, names, 'and'), beast: deathWaitWords(env, first).beast, n: names.length, days: DEATH_WAIT_DAYS });
}

/** What `[b]` in a body's view says: to fetch it whether the beast is about or not, or no longer; null with nothing to say. */
export function fetchKey(readers: ReaderSet, itemId: EntityId): Command | null {
  const place = deathPlaceOfBody(readers, itemId);
  if (place === undefined || (!place.waits && place.how !== 'now')) return null;
  return { type: 'FetchDead', dwarfId: place.id, how: place.how === 'now' ? 'wait' : 'now' };
}
