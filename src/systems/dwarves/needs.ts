/** `10-dwarves.md` § Needs and `creature-brains.md` § Dwarf brain (hourly). */
import type { Needs } from '@core/components';
import { NEED_MAX } from '@core/constants';
import { HOLD_MARK_SHARE } from './constants';

export type NeedName = keyof Needs;
export const NEED_NAMES: readonly NeedName[] = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'];
export const WANT: Readonly<Record<NeedName, number>> = {
  hunger: 50, thirst: 50, rest: 60, social: 50, comfort: 55, purpose: 60, joy: 60,
};
export const CRITICAL: Readonly<Partial<Record<NeedName, number>>> = { hunger: 85, thirst: 85, rest: 90 };
export const HUNGER_PER_HOUR = 0.5;
export const THIRST_PER_HOUR = 0.8;
export const REST_AWAKE_PER_HOUR = 2;
export const REST_ASLEEP_PER_HOUR = -10;
export const SOCIAL_PER_HOUR = 2;
export const COMFORT_PER_HOUR = 1;
export const PURPOSE_IDLE_PER_HOUR = 2;
export const PURPOSE_WORK_PER_HOUR = -10;
export const JOY_PER_HOUR = 0.75;
export const ENDURANCE_BASE = 150;
export const PERCENT = 100;

const clamp = (n: number): number => Math.max(0, Math.min(NEED_MAX, n));

/**
 * `10` § Needs: Endurance slows hunger and awake rest; 06 scales thirst. D-117. On the sleep errand rest
 * falls at `REST_ASLEEP_PER_HOUR × restPercent / 100`, the percent the bed held (or the floor) rests at
 * (10 § Sleeping).
 */
export function advanceNeeds(n: Needs, endurance: number, thirstPercent: number, asleep: boolean, working: boolean, restPercent = PERCENT): Needs {
  const endFactor = (ENDURANCE_BASE - endurance) / PERCENT;
  return {
    hunger: clamp(n.hunger + HUNGER_PER_HOUR * endFactor),
    thirst: clamp(n.thirst + THIRST_PER_HOUR * thirstPercent / PERCENT),
    rest: clamp(n.rest + (asleep ? REST_ASLEEP_PER_HOUR * restPercent / PERCENT : REST_AWAKE_PER_HOUR * endFactor)),
    social: clamp(n.social + SOCIAL_PER_HOUR),
    comfort: clamp(n.comfort + COMFORT_PER_HOUR),
    purpose: clamp(n.purpose + (working ? PURPOSE_WORK_PER_HOUR : PURPOSE_IDLE_PER_HOUR)),
    joy: clamp(n.joy + JOY_PER_HOUR),
  };
}

/** 25 § Enchantments in combat, `need_percent`: the named need's rise of the hour is `percent` more; a fall is as it was. */
export function raiseNeed(before: Needs, after: Needs, need: string, percent: number): Needs {
  const name = NEED_NAMES.find((n) => n === need);
  if (name === undefined || after[name] <= before[name]) return after;
  return { ...after, [name]: clamp(before[name] + ((after[name] - before[name]) * (PERCENT + percent)) / PERCENT) };
}

/** Whether a want-level need is past the mark to which duty or shelter holds it back (`HOLD_MARK_SHARE`). */
export function pastHoldMark(n: Needs, name: NeedName): boolean {
  const critical = CRITICAL[name];
  return critical !== undefined && n[name] >= WANT[name] + (critical - WANT[name]) * HOLD_MARK_SHARE;
}

/** The critical need furthest over its mark (§ Behavior selection's ranking), or null for none. */
export function firstCritical(n: Needs): NeedName | null {
  let best: NeedName | null = null;
  let excess = -1;
  for (const name of NEED_NAMES) {
    const mark = CRITICAL[name];
    if (mark === undefined || n[name] < mark) continue;
    if (n[name] - mark > excess) { best = name; excess = n[name] - mark; }
  }
  return best;
}

export function crossed(before: Needs, after: Needs): { want: NeedName[]; critical: NeedName[] } {
  const want: NeedName[] = [];
  const critical: NeedName[] = [];
  for (const name of NEED_NAMES) {
    if (before[name] < WANT[name] && after[name] >= WANT[name]) want.push(name);
    const threshold = CRITICAL[name];
    if (threshold !== undefined && before[name] < threshold && after[name] >= threshold) critical.push(name);
  }
  return { want, critical };
}
