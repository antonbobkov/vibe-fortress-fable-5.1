/**
 * Dug halls at their daily work by chance, looked at every day (review of daily life, 2026-12-26).
 *
 * `DAYS_SEEDS=1-8 DAYS_DAYS=80 npx vitest run -c vitest.perf.config.ts test/perf/t_review_days_probe.test.ts`
 *
 * What must hold is in `test/unit/jobs/days-fuzz.ts`. `out/days.jsonl` gets a line for each seed: the faults with the last deeds
 * before them, what came to pass how often, what waited long and for what (`waits`), and where the state names what is gone
 * (`stale`); those two are to be read, not faults by themselves. `DAYS_QUIET=1`: nobody orders anything.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playDays } from '../unit/jobs/days-fuzz';

const range = (text: string): number[] => {
  const [from, to] = text.split('-').map(Number);
  return Array.from({ length: (to ?? from!) - from! + 1 }, (_, k) => from! + k);
};
const seeds = range(process.env['DAYS_SEEDS'] ?? '1-1');
const days = Number(process.env['DAYS_DAYS'] ?? 80);

describe('daily life by chance', () => {
  it.each(seeds)('seed %i', (seed) => {
    const run = playDays({ seed, days, ...(process.env['DAYS_QUIET'] === '1' ? { quiet: true } : {}) });
    mkdirSync('out', { recursive: true });
    appendFileSync('out/days.jsonl', `${JSON.stringify({ seed, ...run })}\n`);
    console.log(`seed ${seed}: ${JSON.stringify(run.counts)}`);
    for (const fault of run.faults) console.log(`FAULT seed ${seed} ${fault}`);
    expect(run.faults).toEqual([]);
  });
});
