/**
 * The graphical frame budget is judged on the frame normalised to its run (the orchestrator's decision
 * of 2026-12-14; performance-budget.md § Rendering budget): frame ms × 4.0 / the same run's still frame.
 */

import { describe, expect, it } from 'vitest';
import { budgetRows, FRAME_BUDGET_MS, normalisedMs, STILL_REFERENCE_MS } from '../../../perf/graphics-frame';

describe('the normalised frame', () => {
  it('is what the frame would take on a runner whose still frame takes 4.0 ms', () => {
    expect(STILL_REFERENCE_MS).toBe(4);
    expect(FRAME_BUDGET_MS).toBe(8);
    expect(normalisedMs(8, 4)).toBeCloseTo(8, 10);
    // A slow runner: 10.39 ms on a still frame of 5.22 ms is 7.96 ms normalised, within 8.
    expect(normalisedMs(10.39, 5.22)).toBeCloseTo(7.962, 3);
    // A fast runner: 7.71 ms on a still frame of 3.5 ms is 8.81 ms normalised, over.
    expect(normalisedMs(7.71, 3.5)).toBeCloseTo(8.811, 3);
    expect(() => normalisedMs(5, 0)).toThrow();
  });

  it('judges a steady case by its median and a run of frames by every frame', () => {
    const [steady, slow, turn] = budgetRows(
      [
        { name: 'at 4× at zoom 1', median: 10 },
        { name: 'slow', median: 10.2 },
        { name: 'after a turn', frames: [20, 5, 9, 6] },
      ],
      5,
    );
    expect(steady).toMatchObject({ raw: 10, at: 0, within: true });
    expect(steady?.normalised).toBeCloseTo(8, 10);
    expect(slow).toMatchObject({ within: false, over: 1 });
    // The first frame is the spike, 16 ms normalised (2× the budget); the longest after it 7.2.
    expect(turn).toMatchObject({ raw: 20, at: 1, over: 1, of: 4, within: false });
    expect(turn?.normalised).toBeCloseTo(16, 10);
    expect(turn?.restNormalised).toBeCloseTo(7.2, 10);
  });
});
