/**
 * Squads, raids and the beasts of two caverns by chance in a hall over them (review of 2026-12-29): `test/unit/combat/home-fights-fuzz.ts`
 * has what must hold.
 *
 * `HOME_SEEDS=1-8 HOME_DAYS=40 npx vitest run -c vitest.perf.config.ts test/perf/t_hunt_home_fights_probe.test.ts`
 *
 * `HOME_CLOSE=6`: a save and its game that part on that day are played tick by tick, so that the fault says where.
 *
 * `out/home-fights.jsonl` gets a line for each seed: the faults with the last deeds before them, what came to pass how often, and
 * where the state names what is gone (`stale`, to be read, not a fault by itself).
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playHomeFights } from '../unit/combat/home-fights-fuzz';

const [from, to] = (process.env['HOME_SEEDS'] ?? '1-1').split('-').map(Number) as [number, number | undefined];
const seeds = Array.from({ length: (to ?? from) - from + 1 }, (_, k) => from + k);
const days = Number(process.env['HOME_DAYS'] ?? 40);

describe('fights at home by chance', () => {
  it.each(seeds)('seed %i', (seed) => {
    const run = playHomeFights({ seed, days, ...(process.env['HOME_CLOSE'] === undefined ? {} : { close: Number(process.env['HOME_CLOSE']) }) });
    mkdirSync('out', { recursive: true });
    appendFileSync('out/home-fights.jsonl', `${JSON.stringify({ seed, ...run })}\n`);
    console.log(`seed ${seed}: ${JSON.stringify(run.counts)} STALE ${JSON.stringify(run.stale)}`);
    for (const fault of run.faults) console.log(`FAULT seed ${seed} ${fault}`);
    expect(run.faults).toEqual([]);
  });
});
