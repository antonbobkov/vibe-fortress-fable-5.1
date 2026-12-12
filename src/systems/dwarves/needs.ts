/** `10-dwarves.md` § Needs and `creature-brains.md` § Dwarf brain (hourly). */
import type { Needs } from '@core/components';
import { NEED_MAX } from '@core/constants';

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
/**
 * 10 § Behavior selection steps 2 and 5: an alert's order holds a soldier's want-level hunger, thirst or rest
 * back, and a shelter without a free bed holds a civilian's rest, only to this share of the way from the want
 * threshold to the critical one (hunger and thirst 67.5, rest 75), where 15 counts the need as neglected (T-767's
 * margin). Past it the soldier serves the need and comes back, and the civilian sleeps on the shelter's floor:
 * about as long a hold as the want-to-critical span gave before T-1128 slowed the needs.
 */
export const HOLD_MARK_SHARE = 0.5;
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
