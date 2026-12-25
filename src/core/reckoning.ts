/**
 * The reckoning of a raid of the hall's own: what the send screen says of a party before it goes
 * (`02-systems/27-sorties.md` § The reckoning).
 *
 * The fight the party will have is fought {@link TRIAL_FIGHTS} times over on other seeds and the ends are
 * counted. These are the shapes a screen draws and the plain arithmetic between them; the fights
 * themselves are run by `src/app/trial-runner.ts`. Nothing of it is state: it is in no save and no command.
 */

import type { PocketInput, PocketOutcome, PocketResult } from './pocket';

/** How many trial fights an order gets. */
export const TRIAL_FIGHTS = 12;

/** What one trial came to: all that leaves the thread that ran it. */
export interface TrialEnd {
  readonly outcome: PocketOutcome;
  readonly ticks: number;
  /** How many of the party were struck down at some time in the fight, those who died among them. */
  readonly down: number;
  /** How many of the party did not come home: dead, or left there. */
  readonly gone: number;
  /** What came home that is new to the hall: counts by the key of the good. */
  readonly goods: Readonly<Record<string, number>>;
}

/** A count over the trials: the middle one (the higher of two), and the highest there was. */
export interface Spread {
  readonly usual: number;
  readonly most: number;
}

/** If nobody comes home, whatever the trials say. */
export interface WorstCase {
  readonly dwarves: number;
  readonly beasts: number;
  /** What the party wears and carries, in marks. */
  readonly marks: number;
  /** Grown dwarves the hall would go on with. */
  readonly stay: number;
}

/** What the screen draws. It is a new object whenever something in it has changed. */
export interface Reckoning {
  /** Trials run so far, and how many there will be. */
  readonly run: number;
  readonly of: number;
  /** How each trial ended, in the order of their seeds; null for one that is not done. A lamp each. */
  readonly ends: readonly (PocketOutcome | null)[];
  /** All that is neither of the next two: the place was taken, or the party slipped out with a load. */
  readonly won: number;
  readonly turnedBack: number;
  readonly lost: number;
  /** Absent until a trial has run. */
  readonly down?: Spread;
  readonly gone?: Spread;
  /** What came home in at least half of the trials run, the usual count of each. */
  readonly goods: readonly { readonly key: string; readonly count: number }[];
  /** The hall does not know the place well, and each trial guessed at who holds it: say "about". */
  readonly about: boolean;
  readonly worst: WorstCase;
}

/**
 * What the app hands the send screen. `look` may be called at every draw: it gives what is known of this
 * order now and sees to it that its trials run. Another order drops the trials under way and starts its
 * own after a short pause; one looked at before is as it was left.
 */
export interface Reckoner<Order> {
  look(order: Order): Reckoning;
  /** Called when a trial has ended and `look` has something new to say. */
  onChange(listener: () => void): () => void;
  /** The screen is closed: everything is dropped and forgotten. */
  close(): void;
}

/** The seed of the real fight of the hall's `visit`-th raid on a place. */
export const fightSeed = (worldSeed: string, place: string, visit: number): string => `${worldSeed}|sortie.fight|${place}|${visit}`;

/** The seed of trial `k`, from 1. No trial has a real fight's seed, its own raid's or any other's. */
export const trialSeed = (worldSeed: string, place: string, visit: number, k: number): string => `${worldSeed}|sortie.trial|${place}|${visit}|${k}`;

/** What of a trial's record is its own: the seed, and the holders where the hall only guesses at them. */
export type TrialPatch = Pick<PocketInput, 'seed'> & Partial<Pick<PocketInput, 'holders'>>;

export function trialEnd(result: PocketResult, goods: Readonly<Record<string, number>> = {}): TrialEnd {
  const down = new Set<number>();
  for (const m of result.moments) if (m.kind === 'down' && m.who !== undefined) down.add(m.who);
  for (const d of result.dead) down.add(d.id);
  return { outcome: result.outcome, ticks: result.ticks, down: down.size, gone: result.dead.length + result.left.length, goods };
}

function spread(counts: readonly number[]): Spread {
  const sorted = [...counts].sort((a, b) => a - b);
  return { usual: sorted[Math.floor(sorted.length / 2)] ?? 0, most: sorted[sorted.length - 1] ?? 0 };
}

/** Count the trials that are done. */
export function reckon(trials: readonly (TrialEnd | null)[], about: boolean, worst: WorstCase): Reckoning {
  const done = trials.filter((t): t is TrialEnd => t !== null);
  const count = (outcome: PocketOutcome): number => done.filter((t) => t.outcome === outcome).length;
  const turnedBack = count('turned_back');
  const lost = count('lost');
  const keys = [...new Set(done.flatMap((t) => Object.keys(t.goods)))].sort();
  const goods = keys.map((key) => ({ key, counts: done.map((t) => t.goods[key] ?? 0) }))
    .filter(({ counts }) => counts.filter((n) => n > 0).length * 2 >= done.length)
    .map(({ key, counts }) => ({ key, count: spread(counts.filter((n) => n > 0)).usual }));
  return {
    run: done.length,
    of: trials.length,
    ends: trials.map((t) => t?.outcome ?? null),
    won: done.length - turnedBack - lost,
    turnedBack,
    lost,
    ...(done.length === 0 ? {} : { down: spread(done.map((t) => t.down)), gone: spread(done.map((t) => t.gone)) }),
    goods,
    about,
    worst,
  };
}
