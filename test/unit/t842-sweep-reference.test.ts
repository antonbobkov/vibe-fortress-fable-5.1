/**
 * The owner's decision of 2026-11-29: the siege breakers add danger by design, so the sweep's reference
 * and best figures move to master `58dee237`'s shifts 0 to 150 (Measure run 46286219414), as T-580's
 * row moved by decision. The tolerances are T-662's.
 */
import { describe, expect, it } from 'vitest';
import { sweepCheck, SWEEP_MEASURED, SWEEP_REFERENCE, SWEEP_TOLERANCE } from '../perf/three_years_sweep';

describe('the sweep reference moved for the siege breakers', () => {
  it('is master 58dee237 at shifts 0 to 150, with T-662 tolerances', () => {
    expect(SWEEP_REFERENCE).toEqual({ alive: 20, grown: 7, hungry: 0, living: 1099.5, deaths: 140.5, extinct: 0.5, needDeaths: 1.25 });
    expect(SWEEP_MEASURED).toEqual({ living: 1099.5, deaths: 140.5 });
    expect(SWEEP_TOLERANCE).toEqual({ living: 80, deaths: 30 });
    expect(sweepCheck(SWEEP_REFERENCE).bounds).toEqual({ alive: 18, grown: 6, hungry: 1, living: 1019.5, deaths: 170.5 });
    expect(sweepCheck(SWEEP_REFERENCE).exceeded).toEqual([]);
  });
});
