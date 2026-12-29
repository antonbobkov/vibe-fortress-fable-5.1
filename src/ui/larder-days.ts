/**
 * How long the hall's food and drink last, by the counts 24 § Announcements and the log writes: what its
 * dwarves take a day.
 */
import { DRINK_DAYS_PER_ITEM, HINT_FOOD_DAYS_PER_ITEM } from './constants';

/** The edible units `mouths` dwarves eat in `days` days. */
export function foodFor(mouths: number, days: number): number {
  return Math.ceil((mouths * days) / HINT_FOOD_DAYS_PER_ITEM);
}

/** The drinks `mouths` dwarves drink in `days` days. */
export function drinkFor(mouths: number, days: number): number {
  return Math.ceil((mouths * days) / DRINK_DAYS_PER_ITEM);
}

/** For `mouths` dwarves: the day some units of food are eaten up, begun on day `from`. */
export function foodGone(mouths: number): (units: number, from?: number) => number {
  return (units, from = 0) => from + units / (mouths / HINT_FOOD_DAYS_PER_ITEM);
}

/** The day `units` of drink are drunk up. */
export function drinkGone(units: number, mouths: number): number {
  return units / (mouths / DRINK_DAYS_PER_ITEM);
}
