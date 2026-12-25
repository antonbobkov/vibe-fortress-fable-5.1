/**
 * T-1652: is the send screen honest? For each of some fifty orders, `T1652_REAL` fights on the seeds of real raids and
 * `T1652_TRIAL` on the seeds of trials, one JSON line an order with every fight's end. Not a gate: it runs with `T1652` set
 * to a shard, `2/16`, and writes to `T1652_OUT`. `node scripts/raid-trials-honesty.mjs <files>` reads the lines.
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it } from 'vitest';
import { Pocket } from '@app/pocket';
import type { PocketHolder } from '@core/pocket';
import { fightSeed, trialEnd, trialSeed } from '@core/reckoning';
import { FIGHTS, hallWith, inputFor, type Sending } from '../scenarios/pocket-fights';
import type { ArenaSquad } from '../scenarios/wild-squad-arena';

const SHARD = (process.env['T1652'] ?? '').split('/').map(Number);
const OUT = process.env['T1652_OUT'] ?? 'out/t1652-honesty.jsonl';
const REAL = Number(process.env['T1652_REAL'] ?? 1000);
const TRIAL = Number(process.env['T1652_TRIAL'] ?? 480);

const PARTIES: readonly ArenaSquad[] = ['iron3', 'iron3-full', 'iron5', 'copper', 'iron5-skilled', 'steel5'];
/** The caves drawn most on four standard worlds, in their third year. */
const CAVES: readonly (readonly (readonly [string, number])[])[] = [
  [['cave_crawler', 3]], [['cave_crawler', 6], ['giant_cave_spider', 1]], [['wolf', 4]], [['wolf', 6]], [['bear', 1]], [['bear', 2]], [['snow_leopard', 6]], [['wolverine', 6]],
];
/** How many down turn them, of `n`: the four choices of the screen. */
const TURNS: readonly ((n: number) => number)[] = [(n) => Math.ceil(n / 3), () => 1, (n) => Math.ceil(n / 2), () => 0];

interface Order { readonly name: string; readonly squads: readonly ArenaSquad[]; readonly holders: readonly PocketHolder[]; readonly ground: 'cave' | 'stockade'; readonly turn: number }

const ORDERS: readonly Order[] = [
  ...PARTIES.flatMap((party, p) => CAVES.map((cave, c): Order => ({
    name: `${party} / ${cave.map(([s, n]) => `${n} ${s}`).join(', ')}`, squads: [party], ground: 'cave', turn: (p + c) % 4,
    holders: cave.flatMap(([species, n]) => Array.from({ length: n }, (): PocketHolder => ({ kind: 'beast', species, asleep: true }))),
  }))),
  ...([['iron5-skilled', 8], ['iron5-skilled', 13], ['steel', 13], ['steel', 20]] as const).map(([party, n]): Order =>
    ({ name: `${party} / ${n} goblins`, squads: [party], ground: 'stockade', turn: 0, holders: FIGHTS.hold.holders.slice(0, n) })),
];

describe.runIf(SHARD.length === 2)('T-1652 is the reckoning honest?', () => {
  it('fights', () => {
    const [at, of] = SHARD as [number, number];
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const halls = new Map<string, Sending>();
    ORDERS.forEach((order, o) => {
      if (o % of !== at) return;
      const key = order.squads.join();
      const sending = halls.get(key) ?? hallWith(order.squads);
      halls.set(key, sending);
      const base = inputFor(sending, 'cave', 0);
      const people = base.party.squads.reduce((sum, s) => sum + s.members.length, 0);
      const turnBack = (TURNS[order.turn] as (n: number) => number)(people);
      const input = { ...base, holders: order.holders, turnBack, ground: { ...base.ground, kind: order.ground, seed: `t1652|${o}` } };
      // [outcome's letter, down, gone, ticks] a fight; `real` on the seeds of a thousand worlds' first raid on the place.
      const fight = (seed: string): readonly [string, number, number, number] => {
        const end = trialEnd(new Pocket({ ...input, seed }).seal());
        return [end.outcome === 'lost' ? 'l' : end.outcome === 'turned_back' ? 't' : 'w', end.down, end.gone, end.ticks];
      };
      const start = process.cpuUsage();
      const real = Array.from({ length: REAL }, (_, n) => fight(fightSeed(`w${n}`, `beast_cave:${o}`, 1)));
      const trial = Array.from({ length: TRIAL }, (_, n) => fight(trialSeed(`w${Math.floor(n / 48)}`, `beast_cave:${o}`, 1, (n % 48) + 1)));
      const used = process.cpuUsage(start);
      appendFileSync(OUT, `${JSON.stringify({ o, name: order.name, turn: order.turn, people, cpu: Math.round((used.user + used.system) / 1000 / (REAL + TRIAL)), real, trial })}\n`);
    });
  });
});
