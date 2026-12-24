/**
 * The sweep's accepted row, pinned. T-835 (the owner's decision of 2026-11-29) moved it to the script that arms
 * itself, `52fc227e`: 1014.5 living and 201.5 deaths. T-1503 (decided 2026-12-23) moved it to `5da61c10`, shifts 0 to
 * 150 (Measure run 51459802055), the best figures with it. The tolerances are T-662's.
 */
import { describe, expect, it } from 'vitest';
import { sweepCheck, SWEEP_MEASURED, SWEEP_REFERENCE, SWEEP_TOLERANCE } from '../perf/three_years_sweep';

describe('the sweep reference', () => {
  it('is 5da61c10 at shifts 0 to 150, with T-662 tolerances', () => {
    expect(SWEEP_REFERENCE).toEqual({ alive: 20, grown: 7, hungry: 0, living: 1202.5, deaths: 120.5, extinct: 0.25, needDeaths: 0.5 });
    expect(SWEEP_MEASURED).toEqual({ living: 1202.5, deaths: 120.5 });
    expect(SWEEP_TOLERANCE).toEqual({ living: 80, deaths: 30 });
    expect(sweepCheck(SWEEP_REFERENCE).bounds).toEqual({ alive: 18, grown: 6, hungry: 1, living: 1122.5, deaths: 150.5 });
    expect(sweepCheck(SWEEP_REFERENCE).exceeded).toEqual([]);
  });

  it('would have held the base it was paired with, 67635dca (run 51438702171)', () => {
    const base = { alive: 20, grown: 7, hungry: 0, living: 1260.25, deaths: 88.25, extinct: 0, needDeaths: 0.75 };
    expect(sweepCheck(base).exceeded).toEqual([]);
  });
});
