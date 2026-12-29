import type { EntityId } from '@core/types';

export interface ImmigrationReader {
  cap(): number;
  wavesSoFar(): number;
  lastWave(): { tick: number; count: number } | null;
  /**
   * Whether the evaluation to come (a deferred one, or the next season's), or the one of `at` (a season
   * index and a year), can bring a wave, why not, and whether it is one of Year 1's guaranteed waves.
   */
  eligibility(at?: { season: number; year: number }): { eligible: boolean; reasons: string[]; guaranteed: boolean };
  /** The wave that waits on the road: how many, and the kind of party it waits for (`raid`, `siege`, `bandits`, `ambush`), or `hunters` with the kind and how many there are; null for none. */
  waiting(): { count: number; kind: string; species?: number; n?: number } | null;
  nextEvaluation(): string;
  lastSkipReason(): string | null;
  /** The fortress's wealth and what the next evaluation asks of it: `WEALTH_PER_WAVE × wavesSoFar` less what word of its fine rooms takes off, or 0 for one of Year 1's guaranteed waves and in the spring after a great midwinter feast. */
  wealthBar(): WealthBar;
  /** § Evaluation, Word of a fine room: the rooms newcomers have heard of, the finest first, and how much less wealth each makes them ask. */
  heardOf(): HeardRoom[];
  /** Whether the evaluation to come is the spring after a great midwinter feast, which asks no wealth and less spirit. */
  feastWord(): boolean;
  /** The hall spirit that the evaluation to come asks: `IMMIGRATION_SPIRIT_MIN`, less `FEAST_WORD_SPIRIT` in the spring after a great midwinter feast. */
  spiritAsked(): number;
  /** How many the evaluation to come would bring if it brings a wave; null while it cannot, or for one of Year 1's guaranteed waves (whose size nobody knows). */
  waveToCome(): number | null;
  /** The wealth and the bar at the last skip when it was for wealth; null otherwise, and for an older save. */
  lastSkipWealth(): WealthBar | null;
}

export interface HeardRoom {
  readonly zoneId: EntityId;
  readonly type: string;
  /** `grand` or `royal`. */
  readonly tier: string;
  readonly less: number;
}

export interface WealthBar {
  wealth: number;
  need: number;
}
