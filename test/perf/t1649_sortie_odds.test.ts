/**
 * T-1649: the odds and the losses of a raid on a beast cave. A measurement, not a gate: it runs only with `T1649=1`, writes
 * one JSON row a fight to `T1649_OUT` (default `.vite/t1649.jsonl`) and prints a line for each party and cave.
 *
 *   T1649=1 T1649_SIZES=7 T1649_ARMOUR=iron npx vitest run -c vitest.perf.config.ts test/perf/t1649_sortie_odds.test.ts
 *
 * `T1649_N` fights each (12); lists by commas: `T1649_SIZES` (4,7,12), `T1649_SKILLS`, `T1649_ARMOUR`, `T1649_WAYS`, `T1649_BEASTS`,
 * `T1649_STRENGTHS`, `T1649_HANDS` (none; medic,miner,handler), `T1649_MULES` (0), and `T1649_TURN`, the order to turn back in thousandths of the party (333; 0 never, 1 at the first). `FRONT_RULE` (`front-rule.ts`): the rules of the front of a tile off.
 */
import { describe, it, vi } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Pocket } from '@app/pocket';
import type { PocketWay, PocketWork } from '@core/pocket';
import { tunePerils } from './ground-perils';
import { sortieOn, sortieParty, type SortieArmour } from '../scenarios/sortie-caves';

vi.mock('@systems/combat/front', async (original) => (await import('./front-rule')).front(original as never));
vi.mock('@systems/combat/go-round', async (original) => (await import('./front-rule')).goRound(original as never));

const list = (name: string, all: string): string[] => (process.env[`T1649_${name}`] ?? all).split(',');
const OUT = process.env['T1649_OUT'] ?? '.vite/t1649.jsonl';
const N = Number(process.env['T1649_N'] ?? 12);

describe.runIf(process.env['T1649'] === '1')('T-1649 the odds of a raid on a cave', () => {
  it('measures', () => {
    tunePerils();
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const size of list('SIZES', '4,7,12').map(Number)) for (const skill of list('SKILLS', 'green,trained') as ('green' | 'trained')[]) for (const armour of list('ARMOUR', 'leather,iron,steel') as SortieArmour[]) {
      const sending = sortieParty({ size, skill, armour, hands: list('HANDS', '').filter((h) => h !== '') as PocketWork[], mules: Number(process.env['T1649_MULES'] ?? 0) });
      const { registry } = sending.hall.game;
      const worth = (good: string, material = ''): number => ((registry.table<{ id: string; mult: number }>('items').byId(good)?.mult ?? 0) * (registry.table<{ id: string; value: number }>('materials').byId(material)?.value ?? 1)) / 1000;
      for (const way of list('WAYS', 'storm,sneak') as PocketWay[]) for (const beast of list('BEASTS', 'wolf,cave_crawler,bear')) for (const strength of list('STRENGTHS', '1,3,5,7,9').map(Number)) for (const turn of list('TURN', '333').map(Number)) {
        for (let n = 0; n < N; n += 1) {
          const pocket = new Pocket(sortieOn(sending, { beast, strength, spider: beast === 'cave_crawler' && n % 3 === 0 }, n, { way, turnBack: turn === 0 ? 0 : Math.max(1, Math.ceil((size * turn) / 1000)) }));
          const r = pocket.seal();
          appendFileSync(OUT, `${JSON.stringify({
            size, skill, armour, way, beast, strength, turn, n, outcome: r.outcome, ticks: r.ticks, seen: r.seen, dead: r.dead.length, left: r.left.length, down: r.fates.filter((f) => f.down).length,
            carried: r.fates.filter((f) => f.carriedBy !== undefined).length, causes: r.dead.map((d) => d.cause), took: r.takings.map((t) => `${t.count} ${t.good}`), why: r.fates.flatMap((f) => (f.why === undefined ? [] : [f.why])), holders: r.holders.came, killed: r.holders.dead,
            worth: Math.round(r.takings.reduce((sum, t) => sum + t.count * worth(t.good, t.material), 0)), turned: r.moments.find((m) => m.kind === 'turned')?.at ?? -1, digest: r.digest,
          })}\n`);
        }
      }
    }
  }, 3 * 3600 * 1000);
});
