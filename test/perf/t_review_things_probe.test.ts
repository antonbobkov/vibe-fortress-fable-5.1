/**
 * Halls with artifacts, inspired masters, great beasts, sieges, thieves and traders by chance, looked at every day (review of 2026-12-26).
 *
 * `THINGS_SEEDS=1-8 THINGS_DAYS=80 npx vitest run -c vitest.perf.config.ts test/perf/t_review_things_probe.test.ts`
 *
 * What must hold is in `test/unit/threats/things-fuzz.ts`. `out/things.jsonl` gets a line for each seed: the faults with the last
 * deeds before them, what came to pass how often, and where the state names what is gone (`stale`, to be read, not a fault by itself).
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playThings } from '../unit/threats/things-fuzz';

const range = (text: string): number[] => {
  const [from, to] = text.split('-').map(Number);
  return Array.from({ length: (to ?? from!) - from! + 1 }, (_, k) => from! + k);
};
const seeds = range(process.env['THINGS_SEEDS'] ?? '1-1');
const days = Number(process.env['THINGS_DAYS'] ?? 80);

describe('things and monsters by chance', () => {
  it.each(seeds)('seed %i', (seed) => {
    const run = playThings({ seed, days });
    mkdirSync('out', { recursive: true });
    appendFileSync('out/things.jsonl', `${JSON.stringify({ seed, ...run })}\n`);
    console.log(`seed ${seed}: ${JSON.stringify(run.counts)}`);
    for (const fault of run.faults) console.log(`FAULT seed ${seed} ${fault}`);
    expect(run.faults).toEqual([]);
  });
});
