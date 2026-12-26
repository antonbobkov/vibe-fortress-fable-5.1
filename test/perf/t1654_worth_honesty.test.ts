/**
 * T-1654: does the send screen's line "About 510 ☼" come true? For each of some fifty orders over caves, camps, old halls,
 * mounds and lairs: `T1654_SCREENS` screens of 48 trials as the screen counts them (`reckon`), and `T1654_REAL` fights on the
 * seeds of real raids on the same place, one JSON line an order. Not a gate: it runs with `T1654` set to a shard, `2/4`, and
 * writes to `T1654_OUT`. `node scripts/raid-worth-honesty.mjs <files>` reads the lines.
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it } from 'vitest';
import { Pocket } from '@app/pocket';
import type { PocketInput, PocketTaking, PocketWay } from '@core/pocket';
import { fightSeed, middleHaul, reckon, trialEnd, trialSeed, TRIAL_FIGHTS_MOST } from '@core/reckoning';
import { drawHolds, goodWorth } from '@systems/sorties';
import { sortieOnCamp } from '../scenarios/sortie-camps';
import { sortieOn, sortieParty, type SortieParty, type SortieSending } from '../scenarios/sortie-caves';
import { oldWorld, sortieOnOld } from '../scenarios/sortie-old';

const SHARD = (process.env['T1654'] ?? '').split('/').map(Number);
const OUT = process.env['T1654_OUT'] ?? 'out/t1654-worth.jsonl';
const REAL = Number(process.env['T1654_REAL'] ?? 192);
const SCREENS = Number(process.env['T1654_SCREENS'] ?? 3);

const PARTIES: readonly SortieParty[] = [
  { size: 5, skill: 'green', armour: 'leather', hands: ['medic'], mules: 0 },
  { size: 6, skill: 'green', armour: 'iron', hands: ['medic', 'miner'], mules: 1 },
  { size: 7, skill: 'trained', armour: 'iron', hands: ['medic', 'handler'], mules: 2 },
];
type Order = Partial<Pick<PocketInput, 'way' | 'turnBack'>>;
/** A place, and the party's way there; `k` is the order's number, which draws the place. */
const PLACES: Readonly<Record<string, (s: SortieSending, k: number, order: Order) => PocketInput>> = {
  'first cave': (s, k, order) => sortieOn(s, { beast: 'cave_crawler', strength: 4, goods: caveGoods(s, k, 400) }, k, order),
  cave: (s, k, order) => sortieOn(s, { beast: 'wolf', strength: 6, goods: caveGoods(s, k, 800) }, k, order),
  bandits: (s, k, order) => sortieOnCamp(s, { kind: 'bandit_camp', strength: 8 }, k, order),
  goblins: (s, k, order) => sortieOnCamp(s, { kind: 'goblin_camp', strength: 9 }, k, order),
  stalkers: (s, k, order) => sortieOnOld(s, { kind: 'old_hall', grain: 400 }, k, order),
  'the dead': (s, k, order) => sortieOnOld(s, { kind: 'old_hall', grain: 700 }, k, order),
  mounds: (s, k, order) => sortieOnOld(s, { kind: 'barrow_field', grain: 500 }, k, order),
  drake: (s, k, order) => sortieOnOld(s, { kind: 'beast_lair', grain: 0, beast: 'hoard_drake' }, k, order),
};
function caveGoods(s: SortieSending, k: number, grain: number): PocketInput['goods'] {
  const { registry } = s.hall.game;
  const world = oldWorld(registry);
  const hills = world.regions.filter((r) => r.biome === 'temperate_hills' || r.biome === 'mountain');
  return drawHolds(world, { kind: 'beast_cave', grain, region: (hills[k % hills.length] as { id: number }).id }, registry);
}

const ORDERS = PARTIES.flatMap((party, p) => Object.keys(PLACES).flatMap((place) => (['storm', 'sneak'] as PocketWay[]).map((way) => ({ party: p, place, way, name: `${party.size} ${party.skill}, ${party.armour} / ${place} / ${way}` }))));

describe.runIf(SHARD.length === 2)('T-1654 is the worth honest?', () => {
  it('fights', () => {
    const [at, of] = SHARD as [number, number];
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const halls = new Map<number, SortieSending>();
    ORDERS.forEach((order, o) => {
      if (o % of !== at) return;
      const sending = halls.get(order.party) ?? sortieParty(PARTIES[order.party] as SortieParty);
      halls.set(order.party, sending);
      const { registry } = sending.hall.game;
      const worth = (takings: readonly PocketTaking[]): number => Math.round(takings.reduce((sum, t) => sum + t.count * goodWorth(t, registry), 0));
      const { size } = PARTIES[order.party] as SortieParty;
      const input = (PLACES[order.place] as (typeof PLACES)[string])(sending, o, { way: order.way, turnBack: Math.ceil(size / 3) });
      const end = (seed: string) => trialEnd(new Pocket({ ...input, seed }).seal());
      const place = `${order.place}:${o}`;
      const screens = Array.from({ length: SCREENS }, (_, w) => {
        const r = reckon(Array.from({ length: TRIAL_FIGHTS_MOST }, (__, k) => end(trialSeed(`w${w}`, place, 1, k + 1))), false, { dwarves: 0, beasts: 0, marks: 0, stay: 0 });
        return { won: r.won, turned: r.turnedBack, lost: r.lost, down: r.down, gone: r.gone, taken: r.taken, worth: middleHaul(r, (haul) => worth(haul.takings)), brought: r.hauls.length };
      });
      const real = Array.from({ length: REAL }, (_, n) => {
        const e = end(fightSeed(`w${n}`, place, 1));
        return [e.outcome === 'lost' ? 'l' : e.outcome === 'turned_back' ? 't' : 'w', e.down, e.gone, e.taken, worth(e.takings)];
      });
      appendFileSync(OUT, `${JSON.stringify({ o, name: order.name, lies: worth((input.goods ?? []) as never), screens, real })}\n`);
    });
  }, 3 * 3600 * 1000);
});
