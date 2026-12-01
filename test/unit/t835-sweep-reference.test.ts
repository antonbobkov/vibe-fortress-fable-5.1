/**
 * The owner's decision of 2026-11-29 for T-835: the scripted player grows its army with wealth and the
 * benchmark follows, so the sweep's reference and best figures move to the new script's shifts 0 to 150,
 * `52fc227e` on master `3417fc30` (Measure run 46513048691), as T-580's and the siege breakers' rows
 * moved by decision. The tolerances are T-662's.
 */
import { describe, expect, it } from 'vitest';
import { sweepCheck, SWEEP_MEASURED, SWEEP_REFERENCE, SWEEP_TOLERANCE } from '../perf/three_years_sweep';

describe('the sweep reference moved for the script that arms itself', () => {
  it('is 52fc227e at shifts 0 to 150, with T-662 tolerances', () => {
    expect(SWEEP_REFERENCE).toEqual({ alive: 20, grown: 7, hungry: 0, living: 1014.5, deaths: 201.5, extinct: 1, needDeaths: 1.5 });
    expect(SWEEP_MEASURED).toEqual({ living: 1014.5, deaths: 201.5 });
    expect(SWEEP_TOLERANCE).toEqual({ living: 80, deaths: 30 });
    expect(sweepCheck(SWEEP_REFERENCE).bounds).toEqual({ alive: 18, grown: 6, hungry: 1, living: 934.5, deaths: 231.5 });
    expect(sweepCheck(SWEEP_REFERENCE).exceeded).toEqual([]);
  });

  it('would have held the base it was paired with, master 3417fc30 (run 46422900343)', () => {
    const base = { alive: 20, grown: 7, hungry: 0, living: 1052.75, deaths: 182.75, extinct: 1.25, needDeaths: 0.25 };
    expect(sweepCheck(base).exceeded).toEqual([]);
  });
});
