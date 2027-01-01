/**
 * T-1902: soldiers scattered over a hall and sent to a cavern's monster, or to a raid in the open, with the gathering before they set out
 * (16 § Squads, Gathering first) and without (`test/scenarios/gather-arena.ts`). A measurement, not a gate: only with `T1902_ARENA=1`;
 * one JSON row a fight to `T1902_OUT`.
 *
 * `T1902_N` fights a row and arm (default 24), from seed `T1902_FROM`; `T1902_KINDS` the rows, `site/squad/squads/foe`; `T1902_ARMS` the arms:
 * `plain` (nobody gathers first), or the longest wait in ticks (`300`), with letters for what is left out of T-1918's rules (`300abc`: `a` all must be there, `b` nobody waits on the way, `c` a hunter goes to eat and to bed as anybody, `d` those there when the time is out do not walk as one); on the `field` the wait is the rule put on raiders too; `T1902_LATE` ticks for which the last `T1902_LATERS` (1) of them eat; `T1902_LOG=1` the positions.
 *
 *   T1902_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t1902_gather_arena.test.ts
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it, vi } from 'vitest';
import type * as Constants from '@systems/combat/constants';
import type * as Gather from '@systems/combat/gather';
import type * as Muster from '@systems/combat/muster';
import { gatherTrial, type GatherSite, type GatherSquad } from '../scenarios/gather-arena';

const arm = vi.hoisted(() => ({ on: true, field: false, wait: 0, all: false, loose: false, eats: false, atOnce: false }));
vi.mock('@systems/combat/muster', async (original) => {
  const real = await original<typeof Muster>();
  return { ...real, gathersFirst: (...a: Parameters<typeof real.gathersFirst>) => arm.on && (arm.field || real.gathersFirst(...a)) };
});
vi.mock('@systems/combat/constants', async (original) => {
  const real = await original<typeof Constants>();
  return Object.defineProperties({ ...real }, {
    GATHER_WAIT_TICKS: { enumerable: true, get: () => (arm.wait > 0 ? arm.wait : real.GATHER_WAIT_TICKS) },
    GATHER_SHARE: { enumerable: true, get: () => (arm.all ? 1 : real.GATHER_SHARE) },
    GATHER_LATE_TOGETHER: { enumerable: true, get: () => !arm.atOnce },
    GATHER_LEAD_STEPS: { enumerable: true, get: () => (arm.loose ? Infinity : real.GATHER_LEAD_STEPS) },
  });
});

vi.mock('@systems/combat/gather', async (original) => {
  const real = await original<typeof Gather>();
  return { ...real, onTheHunt: (...a: Parameters<typeof real.onTheHunt>) => !arm.eats && real.onTheHunt(...a) };
});

const RUN = process.env['T1902_ARENA'] === '1';
const OUT = process.env['T1902_OUT'] ?? 'out/t1902-gather-arena.jsonl';
const ARMS = (process.env['T1902_ARMS'] ?? 'plain,300').split(',');
const N = Number(process.env['T1902_N'] ?? 24);
const LATE = Number(process.env['T1902_LATE'] ?? 0);
const LATERS = Number(process.env['T1902_LATERS'] ?? 1);
const FROM = Number(process.env['T1902_FROM'] ?? 0);
const KINDS = (process.env['T1902_KINDS'] ?? 'cave/spears3/1/cave_crawler:2').split(',');

describe.skipIf(!RUN)('T-1902 gathering before the fight', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const log = process.env['T1902_LOG'] === '1' ? (line: string): void => appendFileSync(`${OUT}.log`, `${line}\n`) : undefined;
    for (const kind of KINDS) {
      const [site, squad, squads, foe] = kind.split('/') as [GatherSite, GatherSquad, string, string];
      for (const name of ARMS) {
        Object.assign(arm, { on: name !== 'plain', field: site === 'field', wait: name === 'plain' ? 0 : parseInt(name, 10), all: name.includes('a') && name !== 'plain', loose: name.includes('b'), eats: name.includes('c'), atOnce: name.includes('d') });
        const rows = Array.from({ length: N }, (_, k) => { log?.(`--- ${kind} ${name} ${FROM + k}`); return gatherTrial(site, squad, Number(squads), foe, FROM + k, log, LATE, LATERS); });
        for (const r of rows) appendFileSync(OUT, `${JSON.stringify({ arm: name, late: `${LATE}x${LATERS}`, ...r })}\n`);
        const mean = (f: (r: (typeof rows)[number]) => number): number => rows.reduce((s, r) => s + f(r), 0) / N;
        const line = `${kind} ${name}: n ${N}, won ${mean((r) => (r.outcome === 'won' ? 1 : 0)).toFixed(2)}, dead ${mean((r) => r.dead).toFixed(2)} of ${rows[0]?.fighters ?? 0}, others dead ${mean((r) => r.others).toFixed(2)}, killed ${mean((r) => r.killed).toFixed(2)}, first struck at ${Math.round(mean((r) => r.struckAt))} with ${mean((r) => r.struckWith).toFixed(2)} there, set out ${Math.round(mean((r) => r.setOut))}, alone ${mean((r) => r.alone).toFixed(1)}, blood ${mean((r) => r.blood).toFixed(1)}, over at ${Math.round(mean((r) => r.ticks))}`;
        appendFileSync(`${OUT}.txt`, `${line}\n`);
        console.log(line);
      }
    }
  }, 18_000_000);
});
