export interface ImmigrationReader {
  cap(): number;
  wavesSoFar(): number;
  lastWave(): { tick: number; count: number } | null;
  /**
   * Whether the evaluation to come (a deferred one, or the next season's), or the one of `at` (a season
   * index and a year), can bring a wave, why not, and whether it is one of Year 1's guaranteed waves.
   */
  eligibility(at?: { season: number; year: number }): { eligible: boolean; reasons: string[]; guaranteed: boolean };
  /** The wave that waits on the road: how many, and the kind of party it waits for (`raid`, `siege`, `bandits`, `ambush`); null for none. */
  waiting(): { count: number; kind: string } | null;
  nextEvaluation(): string;
  lastSkipReason(): string | null;
  /** The fortress's wealth and what the next evaluation asks of it: `WEALTH_PER_WAVE × wavesSoFar`, or 0 for one of Year 1's guaranteed waves and in the spring after a great midwinter feast. */
  wealthBar(): WealthBar;
  /** The wealth and the bar at the last skip when it was for wealth; null otherwise, and for an older save. */
  lastSkipWealth(): WealthBar | null;
}

export interface WealthBar {
  wealth: number;
  need: number;
}
