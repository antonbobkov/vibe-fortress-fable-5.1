/**
 * 21 § Player-facing behavior: the hall's wealth fallen below the mark that spring's newcomers ask, told in late
 * winter while something can still be made or bought. The mark it stood at is presentation state, saved in the UI section.
 */

import { dayOfSeasonOf, seasonOf } from '@core/calendar';
import { DAYS_PER_SEASON } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { ImmigrationReader, WealthBar } from '@systems/immigration/reader';
import { NEWCOMERS_FOOD_DAYS, NEWCOMERS_FOOD_LEAD_DAYS, WEALTH_FELL_DAYS } from './constants';
import { andGuest, foodGone } from './larder-days';
import { foodInStock, type MessageEnv } from './messages';

const WINTER = 3;

/** Asked once a day: the wealth and the mark when the hall is to be told that it fell below it, else null. Keeps `ui.wealthStood`, the waves so far when the hall last stood at their mark. */
export function wealthFell(readers: ReaderSet, tick: number, ui: { wealthStood: number }): WealthBar | null {
  if (!readers.has('21') || !readers.has('13')) return null;
  const late = seasonOf(tick) === WINTER && dayOfSeasonOf(tick) > DAYS_PER_SEASON - WEALTH_FELL_DAYS;
  const immigration = readers.of<ImmigrationReader>('21');
  if (!late && ui.wealthStood === immigration.wavesSoFar()) return null;
  const bar = immigration.wealthBar();
  if (!late) {
    if (bar.need > 0 && bar.wealth >= bar.need) ui.wealthStood = immigration.wavesSoFar();
    return null;
  }
  // A hall at its cap asks for nobody, and is told nothing.
  if (ui.wealthStood !== immigration.wavesSoFar() || !immigration.eligibility().reasons.includes('wealth')) return null;
  ui.wealthStood = 0;
  return bar;
}

/** 21 § Player-facing behavior: the wave the evaluation to come would bring, and how long the food lasts with it in the hall; null when none can come, or its size is not known. */
export function newcomers(env: MessageEnv): { readonly n: number; readonly mouths: number; readonly food: number; readonly days: number; readonly guest: string } | null {
  if (!env.readers.has('21') || !env.readers.has('10') || !env.readers.has('13')) return null;
  const n = env.readers.of<ImmigrationReader>('21').waveToCome();
  if (n === null || n <= 0) return null;
  const mouths = env.readers.of<{ population(): number }>('10').population() + n;
  const food = foodInStock(env);
  return { n, mouths, food, days: Math.floor(foodGone(env.readers, mouths)(food)), guest: andGuest(env.readers, env.strings) };
}

/** Asked once a day: the wave to come when the hall is to be told that it is short of food for it, on one day of the season, else null. */
export function newcomersHungry(env: MessageEnv, tick: number): ReturnType<typeof newcomers> {
  if (dayOfSeasonOf(tick) !== DAYS_PER_SEASON - NEWCOMERS_FOOD_LEAD_DAYS + 1) return null;
  const wave = newcomers(env);
  return wave === null || wave.days >= NEWCOMERS_FOOD_DAYS ? null : wave;
}
