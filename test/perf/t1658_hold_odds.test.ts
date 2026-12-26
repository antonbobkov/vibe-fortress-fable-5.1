/**
 * T-1658: the odds, the losses, the takings and the time of a raid on a goblin hold. A measurement, not a gate: it runs only with
 * `T1658=1`, writes one JSON row a fight to `T1658_OUT` (default `.vite/t1658.jsonl`).
 *
 *   T1658=1 T1658_ARMOUR=steel npx vitest run -c vitest.perf.config.ts test/perf/t1658_hold_odds.test.ts
 *
 * `T1658_N` fights each (12) from `T1658_FROM` (0); lists by commas: `T1658_SIZES` (12), `T1658_SHOTS` of them with crossbows (0), `T1658_SKILLS` (trained),
 * `T1658_ARMOUR` (iron,steel), `T1658_MEANS` (powder_keg,axes,ropes; ropes is a sneak), `T1658_STRENGTHS` (28), `T1658_PERILS` (3), `T1658_WARY` (0), `T1658_HANDS` (medic,miner),
 * `T1658_MULES` (2), and `T1658_TURN`, the order to turn back in thousandths of the party (333; 0 never, 1 at the first).
 *
 * With `T1658_HONEST=1` instead: is the send screen honest about a hold? `T1658_N` fights of four orders on the seeds of real raids, and as many on
 * the seeds of trials, on the ground of one place each; one row an order with the counts of both.
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Pocket } from '@app/pocket';
import { fightSeed, trialEnd, trialSeed } from '@core/reckoning';
import type { PocketMeans, PocketTaking, PocketWork } from '@core/pocket';
import { qualityPermille } from '@systems/items/value';
import { goodWorth } from '@systems/sorties';
import { sortieParty, type SortieArmour } from '../scenarios/sortie-caves';
import { sortieOnHold } from '../scenarios/sortie-holds';

const list = (name: string, all: string): string[] => (process.env[`T1658_${name}`] ?? all).split(',');
const OUT = process.env['T1658_OUT'] ?? '.vite/t1658.jsonl';
const [N, FROM] = [Number(process.env['T1658_N'] ?? 12), Number(process.env['T1658_FROM'] ?? 0)];

describe.runIf(process.env['T1658'] === '1')('T-1658 the odds of a raid on a goblin hold', () => {
  it.runIf(process.env['T1658_HONEST'] !== '1')('measures', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const size of list('SIZES', '12').map(Number)) for (const shots of list('SHOTS', '0').map(Number)) for (const skill of list('SKILLS', 'trained') as ('green' | 'trained' | 'veteran')[]) for (const armour of list('ARMOUR', 'iron,steel') as SortieArmour[]) {
      const sending = sortieParty({ size, shots, skill, armour, hands: list('HANDS', 'medic,miner').filter((h) => h !== '') as PocketWork[], mules: Number(process.env['T1658_MULES'] ?? 2) });
      const { registry } = sending.hall.game;
      const worth = (t: PocketTaking): number => goodWorth(t, registry) * (t.quality === undefined ? 1 : qualityPermille(t.quality, true) / 1000);
      for (const means of list('MEANS', 'powder_keg,axes,ropes') as PocketMeans[]) for (const strength of list('STRENGTHS', '28').map(Number)) for (const peril of list('PERILS', '3').map(Number)) for (const turn of list('TURN', '333').map(Number)) {
        for (let n = FROM; n < FROM + N; n += 1) {
          const went = size + sending.party.hands.length;
          const from = performance.now();
          const pocket = new Pocket(sortieOnHold(sending, { strength, peril, wary: process.env['T1658_WARY'] === '1' }, n, { way: means === 'ropes' ? 'sneak' : 'storm', means, turnBack: turn === 0 ? 0 : Math.max(1, Math.ceil((went * turn) / 1000)) }));
          const r = pocket.seal();
          appendFileSync(OUT, `${JSON.stringify({
            size, shots, skill, armour, means, strength, peril, turn, n, outcome: r.outcome, ticks: r.ticks, ms: Math.round(performance.now() - from), seen: r.seen, dead: r.dead.length, taken: r.taken.length, freed: r.freed?.length ?? 0,
            holders: r.holders.came, killed: r.holders.dead, fled: r.holders.fled, captain: r.slain.some((x) => x.species === 'gloam_captain'), took: r.takings.map((t) => `${t.count} ${t.good}`),
            worth: Math.round(r.takings.reduce((sum, t) => sum + t.count * worth(t), 0)), downs: r.moments.filter((m) => m.kind === 'down').map((m) => m.what ?? '?'), first: r.moments.filter((m) => m.kind === 'down').map((m) => m.at), moments: r.moments.filter((m) => ['keg_up', 'gate', 'over', 'walk', 'pen', 'broke', 'turned', 'held'].includes(m.kind)).map((m) => `${m.kind}@${m.at}`), digest: r.digest,
          })}\n`);
        }
      }
    }
  }, 3 * 3600 * 1000);

  it.runIf(process.env['T1658_HONEST'] === '1')('is honest', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const orders = [
      { size: 12, armour: 'steel', shots: 3, hands: ['medic', 'miner'], means: 'powder_keg', turn: 5 }, { size: 12, armour: 'steel', shots: 3, hands: ['medic', 'miner'], means: 'ropes', turn: 5 },
      { size: 12, armour: 'iron', shots: 3, hands: ['medic', 'miner'], means: 'powder_keg', turn: 7 }, { size: 4, armour: 'leather', shots: 0, hands: [], means: 'ropes', turn: 2 },
    ] as const;
    orders.forEach(({ size, armour, shots, hands, means, turn }, o) => {
      const sending = sortieParty({ size, shots, skill: 'trained', armour, hands: [...hands], mules: 2 });
      const base = sortieOnHold(sending, { strength: 28 }, 1000 + o, { way: means === 'ropes' ? 'sneak' : 'storm', means, turnBack: turn });
      const count = (seedOf: (n: number) => string): object => {
        const ends = Array.from({ length: N }, (_, n) => trialEnd(new Pocket({ ...base, seed: seedOf(n) }).seal()));
        const of = (outcome: string): number => ends.filter((e) => e.outcome === outcome).length;
        return { won: of('won') + of('slipped_out'), back: of('turned_back'), lost: of('lost'), down: ends.reduce((sum, e) => sum + e.down, 0) / N, gone: ends.reduce((sum, e) => sum + e.gone, 0) / N };
      };
      const place = `goblin_hold:${o}`;
      appendFileSync(OUT, `${JSON.stringify({ honest: `${size} ${armour} ${means}`, n: N, real: count((n) => fightSeed(`w${n}`, place, 1)), trial: count((n) => trialSeed(`w${Math.floor(n / 48)}`, place, 1, (n % 48) + 1)) })}\n`);
    });
  }, 3 * 3600 * 1000);
});
