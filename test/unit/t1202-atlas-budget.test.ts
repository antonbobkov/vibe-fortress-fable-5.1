import { describe, expect, it } from 'vitest';
import { ATLAS_BUILD_BUDGET_MS, ATLAS_PROBE_REFERENCE_MS, atlasBuildBudget } from '../perf/atlas-build';
import { probeMs, probeWork } from '../perf/runner-probe';

describe('T-1202 the Node atlas build budget scaled by the runner probe', () => {
  it('is the plain budget on the reference runner and on a faster one, and grows with a slower runner', () => {
    expect(atlasBuildBudget(ATLAS_PROBE_REFERENCE_MS)).toBe(ATLAS_BUILD_BUDGET_MS);
    expect(atlasBuildBudget(ATLAS_PROBE_REFERENCE_MS / 2)).toBe(ATLAS_BUILD_BUDGET_MS);
    expect(atlasBuildBudget(ATLAS_PROBE_REFERENCE_MS * 1.2)).toBeCloseTo(ATLAS_BUILD_BUDGET_MS * 1.2, 6);
  });

  it('passes the slow runners that failed on master and fails a build twice as slow on every runner measured', () => {
    // GitHub runs (probe ms, warm build ms) of master's art, one of each kind of runner and the build's least and most
    // probes: the slow ones read over 1,500 ms, which failed the plain budget.
    const runs: readonly (readonly [number, number])[] = [[114.8, 1542.6], [113.3, 1579.2], [96.4, 1190.0], [81.8, 1207.9], [60.8, 915.0], [60.0, 844.3]];
    for (const [probe, warm] of runs) {
      expect(warm).toBeLessThanOrEqual(atlasBuildBudget(probe));
      expect(2 * warm).toBeGreaterThan(atlasBuildBudget(probe));
    }
  });

  it('the probe is the same work each time', () => {
    expect(probeWork()).toBe(probeWork());
    expect(probeMs(() => 0, 1)).toBe(0);
  });
});
