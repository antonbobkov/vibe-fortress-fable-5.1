/**
 * T-1649: the hall's raid on a beast cave (`02-systems/27-sorties.md` § The fight): the cave's ground, storm and sneak, the
 * order to turn back, who is carried out, and what is taken.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { Pocket } from '@app/pocket';
import { entityIndex } from '@core/entities';
import { TileKind } from '@core/map3d';
import { PathingCore } from '@core/pathfinding';
import type { PocketInput, PocketResult } from '@core/pocket';
import { serializeJson } from '@core/serialize';
import { weightUnits } from '@systems/items/value';
import { CARRY_DWARF, caveHolders, hourOfFight } from '@systems/sorties/fight';
import { caveGround } from '@systems/sorties/ground-cave';
import { sortieOn, sortieParty } from '../../scenarios/sortie-caves';

const registry = contentRegistry();
const leather4 = sortieParty({ size: 4, skill: 'green', armour: 'leather' });
const iron7 = sortieParty({ size: 7, skill: 'trained', armour: 'iron', hands: ['medic', 'miner'], mules: 1 });
const count = (r: PocketResult, good: string, material?: string): number => r.takings.filter((t) => t.good === good && (material === undefined || t.material === material)).reduce((sum, t) => sum + t.count, 0);
const kinds = (r: PocketResult): string[] => r.moments.map((m) => m.kind);

describe('T-1649 the cave', () => {
  it('is the same ground for the same place, and every spot of it can be walked to', () => {
    for (let n = 0; n < 12; n += 1) {
      const from = { seed: `cave ${n}`, rock: 'limestone', volcano: n % 2 === 0 };
      const ground = caveGround(from, registry);
      const again = caveGround(from, registry);
      expect([...again.map.kind]).toEqual([...ground.map.kind]);
      expect([again.posts, again.spots, again.way]).toEqual([ground.posts, ground.spots, ground.way]);
      const pathing = new PathingCore(ground.map);
      const reached = (t: number): boolean => pathing.graph.passable(t, 'walker') && pathing.connectivity.reachable(ground.edge, t, 'walker');
      for (const t of [ground.camp, ground.goal, ...ground.way, ...ground.posts, ...Object.values(ground.spots).flat()]) expect(reached(t), `cave ${n}, tile ${t}`).toBe(true);
      expect(ground.posts.length).toBeGreaterThanOrEqual(12);
      for (const wall of ground.veins) expect(ground.map.kindAt(wall)).toBe(TileKind.Wall);
    }
  });

  it('has its holders up or asleep by the hour the party goes in', () => {
    const [wolves, crawlers] = [[{ species: 'wolf', n: 2 }], [{ species: 'cave_crawler', n: 2 }]];
    expect(caveHolders(wolves, 'storm', registry).map((h) => h.kind === 'beast' && h.asleep)).toEqual([false, false]);
    expect(caveHolders(crawlers, 'storm', registry).map((h) => h.kind === 'beast' && h.asleep)).toEqual([true, true]);
    expect(caveHolders(wolves, 'sneak', registry).map((h) => h.kind === 'beast' && h.asleep)).toEqual([true, true]);
    expect([hourOfFight(wolves, 'storm', registry), hourOfFight(wolves, 'sneak', registry), hourOfFight(crawlers, 'sneak', registry)]).toEqual([6, 22, 6]);
  });
});

describe('T-1649 storm and sneak', () => {
  const sneaks = Array.from({ length: 10 }, (_, n) => new Pocket(sortieOn(leather4, { beast: 'cave_crawler', strength: 4 }, n, { way: 'sneak', first: ['horn'], turnBack: 2 })).seal());

  it('a sneak nobody hears leaves with a load each, what it was sent for first, and no blow is struck', () => {
    const unheard = sneaks.filter((r) => !r.seen);
    expect(unheard.length).toBeGreaterThan(0);
    for (const r of unheard) {
      expect(r.outcome).toBe('slipped_out');
      expect(r.home).toHaveLength(4);
      expect(r.takings[0]).toEqual({ what: 'item', good: 'horn', material: 'horn', count: 4 });
      expect(kinds(r)).not.toContain('first_blood');
      expect(r.holders.standing).toBe(4);
    }
  });

  it('one that is heard has all of them up at once, and goes on as a fight', () => {
    const heard = sneaks.filter((r) => r.seen);
    expect(heard.length).toBeGreaterThan(0);
    for (const r of heard) {
      const at = r.moments.find((m) => m.kind === 'seen')?.at;
      expect(r.moments.find((m) => m.kind === 'all_up')?.at).toBe(at);
      expect(r.outcome).not.toBe('slipped_out');
    }
  });
});

describe('T-1649 turning back', () => {
  it('saves lives a fight to the end would cost, and leaves nobody without a reason', () => {
    let turned = 0;
    let stayed = 0;
    let carried = 0;
    for (let n = 0; n < 5; n += 1) {
      const input = sortieOn(leather4, { beast: 'cave_crawler', strength: 8 }, n);
      const r = new Pocket({ ...input, turnBack: 1 }).seal();
      expect(r.outcome).toBe('turned_back');
      for (const f of r.fates) expect(f.why !== undefined, `${n}: ${f.id}`).toBe(f.end === 'left');
      turned += r.home.length;
      carried += r.fates.filter((f) => f.carriedBy !== undefined).length;
      stayed += new Pocket({ ...input, turnBack: 0 }).seal().home.length;
    }
    expect(carried).toBeGreaterThan(0);
    expect(turned).toBeGreaterThan(stayed + 4);
  });
});

describe('T-1649 what is taken', () => {
  /** Goods, whoever took them, are what lay there and what the beasts gave: nothing twice, nothing lost. */
  const accounted = (input: PocketInput, r: PocketResult): void => {
    (input.goods ?? []).forEach((g, k) => {
      expect(r.remains[k]?.count).toBeGreaterThanOrEqual(0);
      if (g.good !== undefined && g.on !== 'heap') expect(count(r, g.good, g.material) + (r.remains[k]?.count ?? 0)).toBe(g.count);
    });
    // The hall's own things come home in `back`, and no good does.
    for (const row of r.back) expect(entityIndex(row.id)).toBeLessThan(input.party.firstSlot);
  };

  it('is what the order names first, what fits, and with a miner what the rock still holds', () => {
    const input = sortieOn(iron7, { beast: 'wolf', strength: 3 }, 0, { first: ['raw_stone'] });
    const r = new Pocket(input).seal();
    expect(r.outcome).toBe('won');
    accounted(input, r);
    expect(r.takings[0]?.good).toBe('raw_stone');
    // A third of the flux lies loose: more than that is the miner's.
    expect(count(r, 'raw_stone')).toBeGreaterThan(2);
    const items = registry.table<{ id: string; weight: string }>('items');
    const weight = r.takings.reduce((sum, t) => sum + t.count * weightUnits(items.byId(t.good)?.weight ?? 'light'), 0);
    // Nine dwarves, each with one heavy thing or a load, and a mule's twenty.
    expect(weight).toBeLessThanOrEqual(9 * Math.max(10, CARRY_DWARF) + 20);
    expect(r.slain).toEqual([{ species: 'wolf', n: input.holders.length }]);

    const { works: _works, ...unmanned } = input.party;
    const without = new Pocket({ ...input, party: unmanned }).seal();
    expect(count(without, 'raw_stone')).toBeLessThanOrEqual(2);
  });

  it('brings ember newts home alive, one to a cage', () => {
    const input = sortieOn(iron7, { beast: 'bear', strength: 3, volcano: true, goods: [{ what: 'animal', good: 'ember_newt', count: 3, on: 'pool' }] }, 0, { cages: 2 });
    const r = new Pocket(input).seal();
    expect(r.takings).toEqual([{ what: 'animal', good: 'ember_newt', count: 2 }]);
    expect(r.remains[0]?.count).toBe(1);
    const { cages: _cages, ...bare } = input;
    expect(new Pocket(bare).seal().takings).toEqual([]);
  });

  it('is the same to the last count from the saved record', () => {
    const input = sortieOn(iron7, { beast: 'cave_crawler', strength: 7, spider: true }, 1, { way: 'sneak', turnBack: 3 });
    const again = new Pocket(JSON.parse(serializeJson(input)) as PocketInput);
    while (!again.runTo(again.ticks + 11));
    expect(again.result()).toEqual(new Pocket(input).seal());
  });

  it('is nothing where nobody and nothing is', () => {
    const r = new Pocket({ ...sortieOn(leather4, { beast: 'wolf', strength: 3, goods: [] }, 0), holders: [] }).seal();
    expect([r.outcome, r.home.length, r.takings]).toEqual(['empty', 4, []]);
  });
});
