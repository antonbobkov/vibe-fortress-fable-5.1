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
    // GitHub runs (probe ms, warm build ms) of master's art: the slowest bands that read over 1,500 ms, and the fastest.
    const runs: readonly (readonly [number, number])[] = [[98.3, 1593.4], [89.7, 1569.6], [93.5, 1515.8], [88.1, 1502.5], [58.5, 885.0], [69.8, 796.8]];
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
