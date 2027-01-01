/**
 * The reckoning of a raid of the hall's own: what the send screen says of a party before it goes
 * (`02-systems/27-sorties.md` § The reckoning).
 *
 * The fight the party will have is fought over and over on other seeds and the ends are counted: the
 * first {@link TRIAL_FIGHTS_ROUGH} give a rough idea in seconds, {@link TRIAL_FIGHTS} the odds, and they go on to {@link TRIAL_FIGHTS_MOST} while the player
 * reads, since twelve cannot tell a safe raid from one that is lost one time in fifteen. These are the shapes a screen draws and the plain arithmetic between them; the fights
 * themselves are run by `src/app/trial-runner.ts`. Nothing of it is state: it is in no save and no command.
 */

import type { PocketInput, PocketOutcome, PocketResult, PocketTaking } from './pocket';

/** After so many trials something can be said, in rough words: half of them agreeing by chance is still likely. */
export const TRIAL_FIGHTS_ROUGH = 6;
/** After so many trials the odds are worth reading. */
export const TRIAL_FIGHTS = 12;
/** So many are run if the screen stays on the order. */
export const TRIAL_FIGHTS_MOST = 48;
/** At a hold no more than so many: such a fight takes many times as long, and the spread hardly moves after them. */
export const TRIAL_FIGHTS_HOLD = 24;
/** The odds are asked once more when this share of the trials, one in so many, was lost. */
export const ODDS_ASKED_ONE_IN = 3;
/** They are asked too when no more than one trial in so many was won, and the next. */
export const HOPELESS_WON_ONE_IN = 10;
/** ... and usually one in so many of the party, or more, did not come home. */
export const HOPELESS_GONE_ONE_IN = 3;

/** What one trial came to: all that leaves the thread that ran it. */
export interface TrialEnd {
  readonly outcome: PocketOutcome;
  readonly ticks: number;
  /** How many of the party were struck down at some time in the fight, those who died among them. */
  readonly down: number;
  /** How many of the party did not come home and are dead: they fell, or beasts have them. */
  readonly gone: number;
  /** How many a people has in its cage. */
  readonly taken: number;
  /** What came home that is new to the hall. */
  readonly takings: readonly PocketTaking[];
  /** What of the hall's own came home, where some lay there. */
  readonly ours?: PocketResult['ours'];
}

/** What one trial brought home: what is new to the hall, and what was the hall's own. */
export type Haul = Pick<TrialEnd, 'takings' | 'ours'>;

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
  /** Trials run so far, and how many there will be ({@link TRIAL_FIGHTS_MOST}). */
  readonly run: number;
  readonly of: number;
  /** Enough have run for the odds to be read. */
  readonly enough: boolean;
  /** Not enough, but some: say what they came to as roughly as so few allow. With neither, say that they are being tried and nothing more. */
  readonly rough: boolean;
  /** How each trial ended, in the order of their seeds; null for one that is not done. A lamp each. */
  readonly ends: readonly (PocketOutcome | null)[];
  /** All that is neither of the next two: the place was taken, or the party slipped out with a load. */
  readonly won: number;
  readonly turnedBack: number;
  readonly lost: number;
  /**
   * What the trials cannot see: if more than one raid in this many were lost, they would have shown more losses than
   * they did 19 times in 20. With none lost in 48 it is 16, in 12 it is 4; 1 until a trial has run. Say it with every
   * clean count, as a limit of the trials and not as the odds: "No try lost them all. A chance under one in 16 may not show."
   */
  readonly mayLoseOneIn: number;
  /** A third of the trials were lost: ask before they go. */
  readonly askOdds: boolean;
  /** Hardly a trial was won, and usually a third of the party or more did not come home: ask before they go. Absent while either is not so, or too few trials have run. */
  readonly hopeless?: { readonly gone: number; readonly party: number };
  /** Absent until a trial has run. */
  readonly down?: Spread;
  readonly gone?: Spread;
  /** Absent too where no trial saw anybody taken. */
  readonly taken?: Spread;
  /** What came home in at least half of the trials run, first taken first, with the usual count where it came home. */
  readonly takings: readonly PocketTaking[];
  /** What of the hall's own came home in at least half of them, with the usual count. */
  readonly ours: NonNullable<PocketResult['ours']>;
  /** What each trial brought home that brought anything. {@link middleHaul} weighs them. */
  readonly hauls: readonly Haul[];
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

export const trialEnd = (result: PocketResult): TrialEnd => ({
  outcome: result.outcome,
  ticks: result.ticks,
  down: result.fates.filter((f) => f.down || f.end === 'dead').length,
  gone: result.fates.filter((f) => f.end === 'dead' || f.end === 'left').length,
  taken: result.taken.length,
  takings: result.takings,
  ...(result.ours === undefined ? {} : { ours: result.ours }),
});

function spread(counts: readonly number[]): Spread {
  const sorted = [...counts].sort((a, b) => a - b);
  return { usual: sorted[Math.floor(sorted.length / 2)] ?? 0, most: sorted[sorted.length - 1] ?? 0 };
}

/** The highest rate at which `lost` or fewer of `run` would still come up one time in twenty (Clopper and Pearson). */
export function lossAtMost(lost: number, run: number): number {
  if (lost >= run) return 1;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 40; step += 1) {
    const p = (low + high) / 2;
    let term = 1;
    for (let k = 0; k < run; k += 1) term *= 1 - p;
    let sum = term;
    for (let k = 1; k <= lost; k += 1) {
      term *= ((run - k + 1) / k) * (p / (1 - p));
      sum += term;
    }
    if (sum > 0.05) low = p;
    else high = p;
  }
  return high;
}

/** `27` § The reckoning, Asked twice: a raid that is not lost, for it always turns back, and yet cannot win and costs a third of those who go. */
function hopeless(done: readonly TrialEnd[], won: number, party: number): Pick<Reckoning, 'hopeless'> {
  const gone = spread(done.map((t) => t.gone + t.taken)).usual;
  return won * HOPELESS_WON_ONE_IN <= done.length && gone > 0 && gone * HOPELESS_GONE_ONE_IN >= party ? { hopeless: { gone, party } } : {};
}

/** Count the trials that are done. */
export function reckon(trials: readonly (TrialEnd | null)[], about: boolean, worst: WorstCase): Reckoning {
  const done = trials.filter((t): t is TrialEnd => t !== null);
  const count = (outcome: PocketOutcome): number => done.filter((t) => t.outcome === outcome).length;
  const turnedBack = count('turned_back');
  const lost = count('lost');
  const counts = new Map<string, { of: PocketTaking; n: number[] }>();
  for (const t of done) {
    // One trial may bring a good in several lots, of other qualities or out of other graves: one count for it.
    const own = new Map<string, { of: PocketTaking; sum: number }>();
    for (const of of t.takings) {
      const key = `${of.what}:${of.good}:${of.material ?? ''}:${of.art?.design.name ?? ''}`;
      const lot = own.get(key);
      if (lot === undefined) own.set(key, { of, sum: of.count });
      else lot.sum += of.count;
    }
    for (const [key, { of, sum }] of own) {
      const at = counts.get(key);
      if (at === undefined) counts.set(key, { of, n: [sum] });
      else at.n.push(sum);
    }
  }
  const back = new Map<string, number[]>();
  for (const { key, count: n } of done.flatMap((t) => t.ours ?? [])) back.set(key, [...(back.get(key) ?? []), n]);
  const enough = done.length >= Math.min(TRIAL_FIGHTS, trials.length);
  const takings = [...counts.values()].filter(({ n }) => n.length * 2 >= done.length).map(({ of, n }) => ({ ...of, count: spread(n).usual }));
  return {
    run: done.length,
    of: trials.length,
    enough,
    rough: !enough && done.length >= TRIAL_FIGHTS_ROUGH,
    ends: trials.map((t) => t?.outcome ?? null),
    won: done.length - turnedBack - lost,
    turnedBack,
    lost,
    mayLoseOneIn: Math.max(1, Math.floor(1 / lossAtMost(lost, done.length))),
    askOdds: done.length > 0 && lost * ODDS_ASKED_ONE_IN >= done.length,
    ...(enough ? hopeless(done, done.length - turnedBack - lost, worst.dwarves) : {}),
    ...(done.length === 0 ? {} : { down: spread(done.map((t) => t.down)), gone: spread(done.map((t) => t.gone)) }),
    ...(done.some((t) => t.taken > 0) ? { taken: spread(done.map((t) => t.taken)) } : {}),
    takings,
    ours: [...back].filter(([, n]) => n.length * 2 >= done.length).map(([key, n]) => ({ key, count: spread(n).usual })),
    hauls: done.filter((t) => t.takings.length + (t.ours?.length ?? 0) > 0).map(({ takings: brought, ours }) => ({ takings: brought, ...(ours === undefined ? {} : { ours }) })),
    about,
    worst,
  };
}

/** The worth of the middle one of the hauls (the higher of two), by a worth the caller gives; 0 where no trial brought anything. */
export const middleHaul = (r: Pick<Reckoning, 'hauls'>, worth: (haul: Haul) => number): number => spread(r.hauls.map(worth)).usual;
