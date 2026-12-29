/**
 * Fights of the hall's own raids by chance, each to its true end (hunt for faults of 2026-12-29, 27).
 *
 * `FIGHTS_SEEDS=1-6 FIGHTS_EACH=20 npx vitest run -c vitest.perf.config.ts test/perf/t_hunt_fights_probe.test.ts`
 *
 * What must hold is in `test/unit/sorties/fights-fuzz.ts`; `out/fights.jsonl` gets a line of figures for each seed.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playFights } from '../unit/sorties/fights-fuzz';

const [from, to] = (process.env['FIGHTS_SEEDS'] ?? '1-1').split('-').map(Number);
const seeds = Array.from({ length: (to ?? from!) - from! + 1 }, (_, k) => from! + k);
const fights = Number(process.env['FIGHTS_EACH'] ?? 12);

describe('fights by chance', () => {
  it.each(seeds)('seed %i', (seed) => {
    const run = playFights({ seed, fights });
    mkdirSync('out', { recursive: true });
    appendFileSync('out/fights.jsonl', `${JSON.stringify({ seed, ...run })}\n`);
    console.log(`seed ${seed}: ${JSON.stringify(run.counts)}`);
    for (const fault of run.faults) console.log(`FAULT ${fault}`);
    expect(run.faults).toEqual([]);
  });
});
