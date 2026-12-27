/**
 * Halls that trade, farm, breed, feast, appoint and befriend by chance, through the seasons (the wider hall's review, 2026-12-26).
 *
 * `WIDER_SEEDS=1-8 WIDER_DAYS=120 npx vitest run -c vitest.perf.config.ts test/perf/t_review_world_probe.test.ts`
 *
 * What must hold is in `test/unit/seasons/wider-fuzz.ts`. `out/wider.jsonl` gets a line for each seed: the faults with the last deeds
 * before them, how often each event, thought and line came (what none of many halls has never happens), and what lasted long
 * (`waits`), to be read. `WIDER_QUIET=1`: nobody orders anything.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playSeasons } from '../unit/seasons/wider-fuzz';

const range = (text: string): number[] => {
  const [from, to] = text.split('-').map(Number);
  return Array.from({ length: (to ?? from!) - from! + 1 }, (_, k) => from! + k);
};
const seeds = range(process.env['WIDER_SEEDS'] ?? '1-1');
const days = Number(process.env['WIDER_DAYS'] ?? 120);

describe('a wider hall by chance', () => {
  it.each(seeds)('seed %i', (seed) => {
    const run = playSeasons({ seed, days, ...(process.env['WIDER_QUIET'] === '1' ? { quiet: true } : {}) });
    mkdirSync('out', { recursive: true });
    appendFileSync('out/wider.jsonl', `${JSON.stringify({ seed, ...run })}\n`);
    console.log(`seed ${seed}: ${JSON.stringify(run.counts)}`);
    for (const fault of run.faults) console.log(`FAULT seed ${seed} ${fault}`);
    expect(run.faults).toEqual([]);
  });
});
