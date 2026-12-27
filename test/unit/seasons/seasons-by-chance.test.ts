/** One hall that trades, farms, breeds and appoints by chance, six days of it (the wider hall's review, 2026-12-26); the long ones are test/perf/t_review_world_probe.test.ts. */
import { expect, it } from 'vitest';
import { playSeasons } from './wider-fuzz';

it('six days of a wider hall by chance keep every claim and the save', () => {
  expect(playSeasons({ seed: 2, days: 6, beside: 5 }).faults).toEqual([]);
}, 300_000);
