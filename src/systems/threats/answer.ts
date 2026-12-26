/**
 * What the goblins do about a raid of the hall's on a camp of theirs: `18-threats-monsters-and-raids.md` § The answer.
 * 27 tells of the raid (`PlaceSacked`) and has no more to do with it: what comes is a raid of 18's like any other.
 */

import { seasonOf } from '@core/calendar';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import type { Tick } from '@core/types';
import {
  LULL_DAYS, REPRISAL_BASE, REPRISAL_DELAY_MAX, REPRISAL_DELAY_MIN, REPRISAL_LOOT_DIVISOR, REPRISAL_SPRING_DAYS, REPRISAL_WARNING_DAYS,
} from './constants';
import type { OwedRaid } from './state';

/** The passes are closed to a goblin raid that would arrive at `tick` (§ Schedule). */
export const winterShuts = (peril: number, tick: Tick): boolean => peril <= 2 && seasonOf(tick) === 3;

/** What a sacking comes to: a raid owed for a camp struck and left standing, quiet for one taken, or nothing. */
export function answerTo(event: GameEvent, tick: Tick, hall: { readonly peril: number; readonly most: number }, rng: RngStream): { readonly owed: OwedRaid } | { readonly until: Tick } | null {
  const place = String(event['place']);
  const standing = Number(event['standing']);
  const loot = Number(event['loot']);
  if (standing === 0) return { until: tick + LULL_DAYS * TICKS_PER_DAY };
  const slain = (event['slain'] as readonly { readonly n: number }[]).reduce((sum, s) => sum + s.n, 0);
  if (event['seen'] !== true || event['outcome'] === 'lost' || (loot === 0 && slain === 0)) return null;
  const size = Math.min(hall.most, Math.max(standing, REPRISAL_BASE + Math.floor(loot / REPRISAL_LOOT_DIVISOR)));
  let day = Math.floor(tick / TICKS_PER_DAY) + rng.int(REPRISAL_DELAY_MIN, REPRISAL_DELAY_MAX);
  if (winterShuts(hall.peril, (day + REPRISAL_WARNING_DAYS) * TICKS_PER_DAY)) day = (Math.floor(day / DAYS_PER_YEAR) + 1) * DAYS_PER_YEAR + rng.int(0, REPRISAL_SPRING_DAYS);
  return { owed: { place, size, notBefore: day * TICKS_PER_DAY } };
}
