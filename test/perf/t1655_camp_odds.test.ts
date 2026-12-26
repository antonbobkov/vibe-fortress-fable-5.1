/**
 * T-1655: the odds and the losses of a raid on a camp. A measurement, not a gate: it runs only with `T1655=1`, writes
 * one JSON row a fight to `T1655_OUT` (default `.vite/t1655.jsonl`).
 *
 *   T1655=1 T1655_SIZES=7 T1655_ARMOUR=iron npx vitest run -c vitest.perf.config.ts test/perf/t1655_camp_odds.test.ts
 *
 * `T1655_N` fights each (12); lists by commas: `T1655_SIZES` (4,7,12), `T1655_SKILLS`, `T1655_ARMOUR`, `T1655_WAYS`, `T1655_KINDS`,
 * `T1655_STRENGTHS`, `T1655_PERILS` (2), `T1655_WARY` (0), `T1655_YEAR` (3), `T1655_MORALE` (0: the kind's own), `T1655_HANDS` (none; medic,miner,handler), `T1655_MULES` (0), and `T1655_TURN`, the order to turn back in thousandths of the party (333; 0 never, 1 at the first). `FRONT_RULE` (`front-rule.ts`): the rules of the front of a tile off.
 */
import { describe, it, vi } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Pocket } from '@app/pocket';
import type { PocketTaking, PocketWay, PocketWork } from '@core/pocket';
import { qualityPermille } from '@systems/items/value';
import { goodWorth } from '@systems/sorties';
import { sortieOnCamp, type SortieCamp } from '../scenarios/sortie-camps';
import { sortieParty, type SortieArmour } from '../scenarios/sortie-caves';

vi.mock('@systems/combat/front', async (original) => (await import('./front-rule')).front(original as never));
vi.mock('@systems/combat/go-round', async (original) => (await import('./front-rule')).goRound(original as never));

const list = (name: string, all: string): string[] => (process.env[`T1655_${name}`] ?? all).split(',');
const OUT = process.env['T1655_OUT'] ?? '.vite/t1655.jsonl';
const N = Number(process.env['T1655_N'] ?? 12);
const YEAR = Number(process.env['T1655_YEAR'] ?? 3);

describe.runIf(process.env['T1655'] === '1')('T-1655 the odds of a raid on a camp', () => {
  it('measures', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const size of list('SIZES', '4,7,12').map(Number)) for (const skill of list('SKILLS', 'green,trained') as ('green' | 'trained' | 'veteran')[]) for (const armour of list('ARMOUR', 'leather,iron,steel') as SortieArmour[]) {
      const sending = sortieParty({ size, skill, armour, hands: list('HANDS', '').filter((h) => h !== '') as PocketWork[], mules: Number(process.env['T1655_MULES'] ?? 0) });
      const { registry } = sending.hall.game;
      const worth = (t: PocketTaking): number => goodWorth(t, registry) * (t.quality === undefined ? 1 : qualityPermille(t.quality, true) / 1000);
      for (const way of list('WAYS', 'storm,sneak') as PocketWay[]) for (const kind of list('KINDS', 'bandit_camp,goblin_camp') as SortieCamp['kind'][]) for (const strength of list('STRENGTHS', '4,6,8,10,13,16').map(Number)) for (const peril of list('PERILS', '2').map(Number)) for (const morale of list('MORALE', '0').map(Number)) for (const turn of list('TURN', '333').map(Number)) {
        // No bandits are more than twelve, and no goblins fewer than six.
        if (kind === 'bandit_camp' ? strength > 12 : strength < 6) continue;
        for (let n = 0; n < N; n += 1) {
          const pocket = new Pocket(sortieOnCamp(sending, { kind, strength, peril, year: YEAR, wary: process.env['T1655_WARY'] === '1', ...(morale === 0 ? {} : { morale }) }, n, { way, turnBack: turn === 0 ? 0 : Math.max(1, Math.ceil((size * turn) / 1000)) }));
          const r = pocket.seal();
          appendFileSync(OUT, `${JSON.stringify({
            size, skill, armour, way, beast: kind, strength, peril, morale, turn, n, outcome: r.outcome, ticks: r.ticks, seen: r.seen, dead: r.dead.length, left: r.taken.length, down: r.fates.filter((f) => f.down).length,
            carried: r.fates.filter((f) => f.carriedBy !== undefined).length, causes: r.dead.map((d) => d.cause), broke: r.moments.some((m) => m.kind === 'broke'), fled: r.holders.fled, took: r.takings.map((t) => `${t.count} ${t.good}`), why: r.fates.flatMap((f) => (f.why === undefined ? [] : [f.why])), holders: r.holders.came, killed: r.holders.dead, captain: r.slain.some((x) => x.species === 'gloam_captain'),
            worth: Math.round(r.takings.reduce((sum, t) => sum + t.count * worth(t), 0)), turned: r.moments.find((m) => m.kind === 'turned')?.at ?? -1, digest: r.digest,
          })}\n`);
        }
      }
    }
  }, 3 * 3600 * 1000);
});
