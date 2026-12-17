import { describe, expect, it } from 'vitest';
import { ATLAS_BUILD_BUDGET_MS, ATLAS_PAGE_PROBE_REFERENCE_MS, atlasPageBudget } from '../perf/atlas-build';

/**
 * T-1330: the browser's cold atlas build kept only a tenth of its 1,500 ms on GitHub's Intel Xeon Platinum 8370C runners,
 * and its check was not scaled by the runner's speed as the Node build's is (T-1202). It is now held to the budget scaled
 * by the runner probe timed in a page of the same Chromium, against that probe's own reference.
 */
describe('T-1330 the browser atlas build budget scaled by the probe timed in the page', () => {
  it('is the plain budget on the reference runner and on a faster one, and grows with a slower runner', () => {
    expect(atlasPageBudget(ATLAS_PAGE_PROBE_REFERENCE_MS)).toBe(ATLAS_BUILD_BUDGET_MS);
    expect(atlasPageBudget(ATLAS_PAGE_PROBE_REFERENCE_MS / 2)).toBe(ATLAS_BUILD_BUDGET_MS);
    expect(atlasPageBudget(ATLAS_PAGE_PROBE_REFERENCE_MS * 1.2)).toBeCloseTo(ATLAS_BUILD_BUDGET_MS * 1.2, 6);
  });

  it('passes the AMD EPYC runs measured and fails a cold build twice as slow there', () => {
    // A Measure run on an AMD EPYC 7763 (T-1330): the page's probe and the middle cold build of three fresh pages.
    const [probe, cold] = [53.9, 1181.6];
    expect(cold).toBeLessThanOrEqual(atlasPageBudget(probe));
    expect(2 * cold).toBeGreaterThan(atlasPageBudget(probe));
  });
});
