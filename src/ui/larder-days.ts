/**
 * How long the hall's food and drink last, by the counts 24 § Announcements and the log writes: what its
 * dwarves take a day, and what a guest by the hearth takes besides till spring (21 § The traveller snowed in).
 */
import type { ReaderSet } from '@core/readers';
import { guestFare, guestTakes, type GuestFare } from '@systems/immigration/reader';
import { DRINK_DAYS_PER_ITEM, HINT_FOOD_DAYS_PER_ITEM } from './constants';
import type { Strings } from './strings';

/** The edible units `mouths` dwarves and the guest eat in `days` days. */
export function foodFor(readers: ReaderSet, mouths: number, days: number): number {
  return Math.ceil((mouths * days) / HINT_FOOD_DAYS_PER_ITEM + guestTakes(readers, 'meals', days));
}

/** The drinks `mouths` dwarves and the guest drink in `days` days. */
export function drinkFor(readers: ReaderSet, mouths: number, days: number): number {
  return Math.ceil((mouths * days) / DRINK_DAYS_PER_ITEM + guestTakes(readers, 'drinks', days));
}

/** The day `units` are gone when the hall begins on them on day `from`, taking `aDay`, and the guest theirs while they stay. */
function goneBy(units: number, aDay: number, guest: GuestFare, from: number): number {
  const both = aDay + guest.aDay;
  const shared = Math.max(0, guest.days - from) * both;
  return units <= shared ? from + units / both : Math.max(from, guest.days) + (units - shared) / aDay;
}

/** For `mouths` dwarves and the guest: the day some units of food are eaten up, begun on day `from`. */
export function foodGone(readers: ReaderSet, mouths: number): (units: number, from?: number) => number {
  const guest = guestFare(readers, 'meals');
  return (units, from = 0) => goneBy(units, mouths / HINT_FOOD_DAYS_PER_ITEM, guest, from);
}

/** The day `units` of drink are drunk up. */
export function drinkGone(readers: ReaderSet, units: number, mouths: number): number {
  return goneBy(units, mouths / DRINK_DAYS_PER_ITEM, guestFare(readers, 'drinks'), 0);
}

/** " and a guest", for the end of a count of dwarves the stores are reckoned for; empty with none. */
export function andGuest(readers: ReaderSet, strings: Strings): string {
  return guestFare(readers, 'meals').aDay > 0 ? strings.get('ui.and_guest') : '';
}
