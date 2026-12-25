/**
 * 21 § Player-facing behavior: the hall's wealth fallen below the mark that spring's newcomers ask, told in late
 * winter while something can still be made or bought. The mark it stood at is presentation state, saved in the UI section.
 */

import { dayOfSeasonOf, seasonOf } from '@core/calendar';
import { DAYS_PER_SEASON } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { ImmigrationReader, WealthBar } from '@systems/immigration/reader';
import { WEALTH_FELL_DAYS } from './constants';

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
