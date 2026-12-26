/**
 * Halls that send raid after raid, by chance, and are looked at every day (review of the hall's own raids, 27).
 *
 * `RAIDS_SEEDS=1-8 RAIDS_DAYS=300 npx vitest run -c vitest.perf.config.ts test/perf/t_review_raids_probe.test.ts`
 *
 * Each seed draws a hall, orders, answers, cancellings, ransoms and robbers, and half of its fights end as chance has it, so
 * that captives, lost parties and places emptied to the last holder all come up. What must hold is in
 * `test/unit/sorties/raids-fuzz.ts`; `OUT` gets a line of figures for each seed.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playRaids } from '../unit/sorties/raids-fuzz';

const range = (text: string): number[] => {
  const [from, to] = text.split('-').map(Number);
  return Array.from({ length: (to ?? from!) - from! + 1 }, (_, k) => from! + k);
};
const seeds = range(process.env['RAIDS_SEEDS'] ?? '1-1');
const days = Number(process.env['RAIDS_DAYS'] ?? 200);

describe('raids by chance', () => {
  it.each(seeds)('seed %i', (seed) => {
    const run = playRaids({ seed, days });
    mkdirSync('out', { recursive: true });
    appendFileSync('out/raids.jsonl', `${JSON.stringify({ seed, ...run })}\n`);
    console.log(`seed ${seed}: ${JSON.stringify(run.counts)}`);
    for (const fault of run.faults) console.log(`FAULT seed ${seed} ${fault}`);
    expect(run.faults).toEqual([]);
  });
});
