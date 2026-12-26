/**
 * T-1659: the odds, the losses and the takings of a raid on a Hillfolk steading and a Wildwood grove, and what the send screen
 * would say of it. A measurement, not a gate: it runs only with `T1659=1` and writes one JSON row a fight to `T1659_OUT`
 * (default `.vite/t1659.jsonl`).
 *
 *   T1659=1 T1659_PARTIES=7:iron,14:iron,7:steel npx vitest run -c vitest.perf.config.ts test/perf/t1659_steading_odds.test.ts
 *
 * `T1659_N` fights each (24); lists by commas: `T1659_PARTIES` (size:armour), `T1659_SKILLS` (trained), `T1659_WAYS` (storm,sneak),
 * `T1659_PEOPLES`, `T1659_GRAINS` (0,300,600,900), `T1659_YEARS` (0), `T1659_HANDS` (handler,medic), `T1659_MULES` (2), `T1659_TURN` (333), and
 * `T1659_SHOWN=1`: each fight's holders are drawn as the send screen draws them for a place it knows and has not scouted.
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Pocket } from '@app/pocket';
import type { PocketWay, PocketWork } from '@core/pocket';
import { RngStream, seedFor } from '@core/rng';
import { goodWorth } from '@systems/sorties';
import { sizeBandOf } from '@systems/threats/reader';
import { sortieParty, type SortieArmour } from '../scenarios/sortie-caves';
import { sortieOnSteading, steadingHeld, type SettledPeople } from '../scenarios/sortie-steading';

const list = (name: string, all: string): string[] => (process.env[`T1659_${name}`] ?? all).split(',').filter((s) => s !== '');
const OUT = process.env['T1659_OUT'] ?? '.vite/t1659.jsonl';
const N = Number(process.env['T1659_N'] ?? 24);
const shown = process.env['T1659_SHOWN'] === '1';

describe.runIf(process.env['T1659'] === '1')('T-1659 the odds of a raid on a settlement', () => {
  it('measures', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const who of list('PARTIES', '7:iron,14:iron,7:steel')) for (const skill of list('SKILLS', 'trained') as ('green' | 'trained')[]) {
      const [size, armour] = [Number(who.split(':')[0]), who.split(':')[1] as SortieArmour];
      const sending = sortieParty({ size, skill, armour, hands: list('HANDS', 'handler,medic') as PocketWork[], mules: Number(process.env['T1659_MULES'] ?? 2) });
      const { registry } = sending.hall.game;
      for (const people of list('PEOPLES', 'hillfolk,wildwood') as SettledPeople[]) for (const year of list('YEARS', '0').map(Number)) for (const grain of list('GRAINS', '0,300,600,900').map(Number)) {
        const count = (g: number): number => steadingHeld(people, g, registry, year).reduce((sum, h) => sum + h.n, 0);
        const like = Array.from({ length: 1000 }, (_, g) => g).filter((g) => sizeBandOf(count(g)) === sizeBandOf(count(grain)));
        for (const way of list('WAYS', 'storm,sneak') as PocketWay[]) for (const turn of list('TURN', '333').map(Number)) for (let n = 0; n < N; n += 1) {
          const rng = new RngStream(seedFor(`t1659|${n}`, 'guess'));
          const input = sortieOnSteading(sending, { people, grain, year, ...(shown ? { held: steadingHeld(people, rng.pick(like), registry, year) } : {}) }, shown ? 1000 + n : n, { way, turnBack: turn === 0 ? 0 : Math.max(1, Math.ceil((size * turn) / 1000)) });
          const r = new Pocket(input).seal();
          const of = (some: readonly { readonly what: string; readonly good?: string; readonly material?: string; readonly count: number }[]): number => Math.round(some.reduce((sum, g) => sum + g.count * goodWorth(g, registry), 0));
          appendFileSync(OUT, `${JSON.stringify({
            who, skill, people, year, grain, way, turn, shown, n, guards: input.holders.length, outcome: r.outcome, ticks: r.ticks, seen: r.seen, dead: r.dead.length, taken: r.taken.length, down: r.fates.filter((f) => f.down).length,
            holders: r.holders, lies: of(input.goods ?? []), worth: of(r.takings), took: r.takings.map((t) => `${t.count} ${t.material ?? ''} ${t.good}`),
            moments: r.moments.filter((m) => ['alarm', 'dozes', 'seen', 'broke', 'held', 'turned', 'died', 'taken'].includes(m.kind)).map((m) => `${m.at} ${m.kind}`), digest: r.digest,
          })}\n`);
        }
      }
    }
  }, 3 * 3600 * 1000);
});
