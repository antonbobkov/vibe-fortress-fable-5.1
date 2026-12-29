/**
 * T-1836: a squad against an ambush that comes down the stair, with the end of the stair held (16 § Squads) and without
 * (`test/scenarios/stair-arena.ts`). A measurement, not a gate: only with `T1836_ARENA=1`; one JSON row a fight to `T1836_OUT`.
 *
 * `T1836_N` fights a row and arm (default 24); `T1836_KINDS` the rows, `squad:landing:order:size:peril`; `T1836_LOG=1` the positions;
 * `T1836_ARMS` the arms (`plain`, `held`, and each with `-nocap`: any number strike from one tile).
 *
 *   T1836_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t1836_stair_arena.test.ts
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it, vi } from 'vitest';
import type * as Front from '@systems/combat/front';
import type * as StairEnd from '@systems/combat/stair-end';
import { stairTrial, type Landing, type StairOrder } from '../scenarios/stair-arena';
import type { ArenaSquad } from '../scenarios/wild-squad-arena';

const arm = vi.hoisted(() => ({ on: true, cap: true }));
vi.mock('@systems/combat/stair-end', async (original) => {
  const real = await original<typeof StairEnd>();
  return { ...real, foesOnStairs: (ctx: Parameters<typeof real.foesOnStairs>[0]) => (arm.on ? real.foesOnStairs(ctx) : []) };
});

vi.mock('@systems/combat/front', async (original) => {
  const real = await original<typeof Front>();
  return { ...real, inFront: (...a: Parameters<typeof real.inFront>) => !arm.cap || real.inFront(...a) };
});

const RUN = process.env['T1836_ARENA'] === '1';
const OUT = process.env['T1836_OUT'] ?? 'out/t1836-stair-arena.jsonl';
const ARMS = (process.env['T1836_ARMS'] ?? 'plain,held').split(',');
const N = Number(process.env['T1836_N'] ?? 24);
const KINDS = (process.env['T1836_KINDS'] ??
  'iron5:cross:kill:6:1,iron5:cross:kill:10:1,iron5:cross:post:10:1,steel5:cross:kill:10:3,iron5:passage:kill:6:1,iron5:room:kill:6:1,iron5:room:kill:10:1,steel5:room:kill:10:3,iron5-skilled:cross:kill:10:2,iron5-skilled:room:kill:10:2').split(',');

describe.skipIf(!RUN)('T-1836 the end of a stair', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const log = process.env['T1836_LOG'] === '1' ? (line: string): void => appendFileSync(`${OUT}.log`, `${line}\n`) : undefined;
    for (const kind of KINDS) {
      const [squad, landing, order, size, peril] = kind.split(':') as [ArenaSquad, Landing, StairOrder, string, string];
      for (const name of ARMS) {
        arm.on = name.startsWith('held');
        arm.cap = !name.endsWith('-nocap');
        const rows = Array.from({ length: N }, (_, k) => stairTrial(squad, landing, order, Number(size), Number(peril), k, log));
        for (const r of rows) appendFileSync(OUT, `${JSON.stringify({ arm: name, ...r })}\n`);
        const sum = (f: (r: (typeof rows)[number]) => number): number => rows.reduce((s, r) => s + f(r), 0);
        appendFileSync(`${OUT}.txt`, `[arena] ${kind} ${name}: won ${sum((r) => (r.outcome === 'won' ? 1 : 0))}/${N}, dead ${(sum((r) => r.dead) / N).toFixed(2)} of ${rows[0]?.fighters ?? 0}, killed ${(sum((r) => r.killed) / N).toFixed(2)}, held ${sum((r) => (r.held ? 1 : 0))}, ticks on the stair ${Math.round(sum((r) => r.onStair) / N)}, ${Math.round(sum((r) => r.ticks) / N)} ticks\n`);
      }
    }
  }, 14_400_000);
});
