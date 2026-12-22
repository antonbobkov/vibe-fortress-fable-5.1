/**
 * T-1440: a system's allocation is judged on its figure normalised to the runner (`test/perf/system-budget.ts`), so
 * the same code gets the same verdict on a fast runner and a slow one.
 */
import { describe, expect, it } from 'vitest';
import { allocationRows, allocationTable, normalisedMs, SIM_PROBE_REFERENCE_MS } from '../perf/system-budget';

const ALLOCATIONS = { '10': 0.5, '18': 0.2, core: 0.3 };

describe('T-1440 allocations on the normalised figure', () => {
  it('scales a figure by the reference probe over the run\'s probe', () => {
    expect(normalisedMs(0.5, SIM_PROBE_REFERENCE_MS)).toBeCloseTo(0.5, 12);
    expect(normalisedMs(0.7, SIM_PROBE_REFERENCE_MS * 1.4)).toBeCloseTo(0.5, 12);
  });

  it('the same code on two runners, one 1.4x the other, gets one verdict; raw, it would get two', () => {
    // A system 10 a tenth over its allocation, an 18 within it, measured on a fast runner and a slow one.
    const fast = { probe: SIM_PROBE_REFERENCE_MS * 0.8, figures: { '10': 0.55 * 0.8, '18': 0.18 * 0.8, core: 0.25 * 0.8 } };
    const slow = { probe: SIM_PROBE_REFERENCE_MS * 1.12, figures: { '10': 0.55 * 1.12, '18': 0.18 * 1.12, core: 0.25 * 1.12 } };
    const verdict = (run: typeof fast): Record<string, boolean> =>
      Object.fromEntries(allocationRows(run.figures, ALLOCATIONS, run.probe).map((r) => [r.id, r.within]));
    expect(verdict(fast)).toEqual({ '10': false, '18': true, core: true });
    expect(verdict(slow)).toEqual(verdict(fast));
    // Raw, the fast runner's 10 (0.44 ms) passes and the slow one's (0.62 ms) fails.
    expect(fast.figures['10']).toBeLessThan(ALLOCATIONS['10']);
    expect(slow.figures['10']).toBeGreaterThan(ALLOCATIONS['10']);
  });

  it('a tolerance widens the bound, and the table shows each share', () => {
    const rows = allocationRows({ '10': 0.55, '18': 0.18 }, ALLOCATIONS, SIM_PROBE_REFERENCE_MS, 1.25);
    expect(rows.map((r) => [r.id, r.within, Math.round(r.share * 100)])).toEqual([['10', true, 110], ['18', true, 90]]);
    expect(allocationTable('t', SIM_PROBE_REFERENCE_MS, rows, 1.25)).toContain('| 10 | 0.550 | 0.550 | 0.500 | 110 % |  |');
  });
});
