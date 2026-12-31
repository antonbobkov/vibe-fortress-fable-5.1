/**
 * T-1903: what the crossbow in the right hands, and a blade in the others', is worth (`test/scenarios/who-shoots-arena.ts`). A measurement, not a
 * gate: only with `T1903_ARENA=1`; one JSON row a fight to `T1903_OUT`. `T1903_N` fights a foe (default 24); `T1903_FOES` the foes.
 *
 *   T1903_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t1903_who_shoots_arena.test.ts
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it } from 'vitest';
import { whoShootsTrial } from '../scenarios/who-shoots-arena';

const RUN = process.env['T1903_ARENA'] === '1';
const OUT = process.env['T1903_OUT'] ?? 'out/t1903-who-shoots-arena.jsonl';
const N = Number(process.env['T1903_N'] ?? 24);
const FOES = (process.env['T1903_FOES'] ?? 'ambush:3:1,cave_crawler:1').split(',');

describe.skipIf(!RUN)('T-1903 who shoots', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const foe of FOES) {
      const rows = Array.from({ length: N }, (_, k) => whoShootsTrial(foe, k));
      for (const r of rows) appendFileSync(OUT, `${JSON.stringify(r)}\n`);
      const mean = (f: (r: (typeof rows)[number]) => number): number => rows.reduce((s, r) => s + f(r), 0) / N;
      const line = `${foe}: n ${N}, won ${mean((r) => (r.outcome === 'won' ? 1 : 0)).toFixed(2)}, dead ${mean((r) => r.dead).toFixed(2)} of 3, killed ${mean((r) => r.killed).toFixed(2)}, crossbow with the marksman ${mean((r) => (r.marksman ? 1 : 0)).toFixed(2)}, armed ${mean((r) => r.armed).toFixed(2)}, ticks ${Math.round(mean((r) => r.ticks))}`;
      appendFileSync(`${OUT}.txt`, `${line}\n`);
      console.log(line);
    }
  }, 18_000_000);
});
