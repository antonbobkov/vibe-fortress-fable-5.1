/**
 * T-1904: whether a post beside the line of the door is better than one straight behind it (`test/scenarios/door-post-arena.ts`).
 * A measurement, not a gate: only with `T1904_ARENA=1`; one JSON row a fight to `T1904_OUT`. `T1904_N` fights a row (default 24);
 * `T1904_KINDS` the rows, `start/squad/foe`; `T1904_POSTS` the posts.
 *
 *   T1904_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t1904_door_post_arena.test.ts
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it } from 'vitest';
import { doorPostTrial } from '../scenarios/door-post-arena';
import type { GatherSquad } from '../scenarios/gather-arena';

const RUN = process.env['T1904_ARENA'] === '1';
const OUT = process.env['T1904_OUT'] ?? 'out/t1904-door-post-arena.jsonl';
const N = Number(process.env['T1904_N'] ?? 24);
const POSTS = (process.env['T1904_POSTS'] ?? 'line:1,line:2,line:3,side:2,side:3,side:4').split(',');
const KINDS = (process.env['T1904_KINDS'] ?? 'called/iron5/ambush:5:3').split(',');

describe.skipIf(!RUN)('T-1904 a post beside the door', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const kind of KINDS) for (const post of POSTS) {
      const [start, squad, foe] = kind.split('/') as [string, GatherSquad, string];
      const rows = Array.from({ length: N }, (_, k) => doorPostTrial(post, start, squad, foe, k));
      for (const r of rows) appendFileSync(OUT, `${JSON.stringify(r)}\n`);
      const mean = (f: (r: (typeof rows)[number]) => number): number => rows.reduce((s, r) => s + f(r), 0) / N;
      const line = `${kind} ${post}: n ${N}, won ${mean((r) => (r.outcome === 'won' ? 1 : 0)).toFixed(2)}, lost ${mean((r) => (r.outcome === 'lost' ? 1 : 0)).toFixed(2)}, dead ${mean((r) => r.dead).toFixed(2)} of ${rows[0]?.fighters ?? 0}, killed ${mean((r) => r.killed).toFixed(2)}, shot ${mean((r) => r.shot).toFixed(1)}, struck ${mean((r) => r.struck).toFixed(1)}, ticks ${Math.round(mean((r) => r.ticks))}`;
      appendFileSync(`${OUT}.txt`, `${line}\n`);
      console.log(line);
    }
  }, 18_000_000);
});
