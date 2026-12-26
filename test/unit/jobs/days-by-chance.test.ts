/** One dug hall at its daily work by chance, a week of it (review of daily life, 2026-12-26); the long halls are test/perf/t_review_days_probe.test.ts. */
import { expect, it } from 'vitest';
import { playDays } from './days-fuzz';

it('a week of a hall by chance keeps every claim and the save', () => {
  expect(playDays({ seed: 2, days: 6, beside: 5 }).faults).toEqual([]);
}, 300_000);
