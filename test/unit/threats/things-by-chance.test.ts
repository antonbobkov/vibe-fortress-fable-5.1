/** The things' review of 2026-12-26 in small: one hall for a few days (`test/perf/t_review_things_probe.test.ts` plays many for a season). */
import { expect, it } from 'vitest';
import { playThings } from './things-fuzz';

it('artifacts, ideas, beasts, sieges and traders by chance leave nothing lost, stuck or told twice', () => {
  const run = playThings({ seed: 1, days: 6, beside: 3 });
  expect(run.faults).toEqual([]);
  expect(run.counts['days']).toBe(6);
}, 240_000);
