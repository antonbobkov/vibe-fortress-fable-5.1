/**
 * T-1830: the owner, "For stockpiles: don't put too many empty barrels. Just one extra empty barrel at a time. I.e. if
 * stockpile has enough stuff to fill out 5 barrels, have 6 barrels total: only one extra empty one" (13 § Stockpiles,
 * One empty container).
 */

import { describe, expect, it } from 'vitest';
import { loadGame, saveGame } from '@app/game-save';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;

const items = (w: TestWorld): ItemsReader => w.readers.of<ItemsReader>('13');
const store = (w: TestWorld) => (w.game.world.scheduler.byId('13') as unknown as ItemsSystem).stockpiles;
const apply = (w: TestWorld, cmd: Record<string, unknown>): unknown => w.game.world.applyCommand(cmd as never);

function hall(seed: string, wild = false): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', ...(wild ? {} : { surfaceWildlife: 'none' as const }) });
  for (let k = 0; k < 3; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
  w.step(1);
  return w;
}

function pile(w: TestWorld, x: number, y: number, cols: number, rows: number, filter: unknown): number {
  const sp = w.zone('stockpile', rect(w, x, y, Z, cols, rows));
  expect(apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter })).toEqual({ ok: true });
  return sp;
}

/** Barrels at the carpenter's, off any stockpile. */
function barrels(w: TestWorld, n: number, type = 'barrel', y = 30): number[] {
  return Array.from({ length: n }, (_, k) => w.spawnItem(type, type === 'pot' ? 'earthenware' : 'oak', w.index(15 + k, y, Z)));
}

const count = (w: TestWorld, sp: number, cls = 'barrel'): { all: number; empty: number } => ({
  all: store(w).containersIn(sp, cls).length, empty: store(w).emptiesIn(sp, cls).length,
});
/** Every haul of a container done so far. */
const containerHauls = (w: TestWorld, ids: readonly number[]): number =>
  w.events('JobCompleted').filter((e) => e['jobType'] === 'haul_to_stockpile' && ids.includes(Number(e['target']))).length;

describe('T-1830 a stockpile keeps one empty barrel', () => {
  it('with nothing to store it fetches one barrel, of twelve free ones and twelve tiles', () => {
    const w = hall('t1830-none');
    barrels(w, 12);
    const sp = pile(w, 10, 10, 4, 3, 'food');
    expect(items(w).stockpile(sp)?.containersWanted.barrel).toBe(12);
    w.step(1500);
    expect(count(w, sp)).toEqual({ all: 1, empty: 1 });
  });

  it("five barrels' worth makes six barrels", () => {
    const w = hall('t1830-five');
    barrels(w, 12);
    const sp = pile(w, 10, 10, 4, 3, 'food');
    w.step(600);
    const goods = Array.from({ length: 20 }, (_, k) => w.spawnItem('plant_food', 'turnip', w.index(24 + (k % 5), 24 + Math.floor(k / 5), Z), 5));
    w.step(4000);
    expect(count(w, sp)).toEqual({ all: 6, empty: 1 });
    // None of it lies loose for want of a barrel.
    expect(goods.filter((g) => items(w).get(g) !== undefined && items(w).get(g)?.containerId === 0)).toEqual([]);
  });

  it('three goods too large to share get a barrel each, and one is left empty', () => {
    const w = hall('t1830-three');
    barrels(w, 12);
    const sp = pile(w, 10, 10, 4, 3, 'food');
    for (const [k, m] of ['turnip', 'dimcap', 'sweetroot'].entries()) w.spawnItem('plant_food', m, w.index(24 + k, 24, Z), 15);
    w.step(2500);
    expect(count(w, sp)).toEqual({ all: 4, empty: 1 });
  });

  it('the number set is the most it may have, empty or full', () => {
    const w = hall('t1830-most');
    barrels(w, 12);
    const sp = pile(w, 10, 10, 4, 3, 'food');
    apply(w, { type: 'SetStockpileContainers', zoneId: sp, wants: { barrel: 2 } });
    for (let k = 0; k < 4; k += 1) w.spawnItem('plant_food', 'turnip', w.index(24 + k, 24, Z), 20);
    w.step(4000);
    expect(count(w, sp)).toEqual({ all: 2, empty: 0 });
  });

  it('a pot is a barrel: one is brought for what it can hold, and a barrel for what it cannot', () => {
    const w = hall('t1830-pots');
    barrels(w, 3, 'pot', 28);
    const [barrel] = barrels(w, 1, 'barrel', 34);
    const sp = pile(w, 10, 10, 4, 3, 'food');
    const big = w.spawnItem('plant_food', 'turnip', w.index(24, 24, Z), 15);
    const small = w.spawnItem('plant_food', 'dimcap', w.index(25, 24, Z), 8);
    w.step(3000);
    expect(items(w).get(big)?.containerId).toBe(barrel);
    expect(items(w).get(small)?.containerId).not.toBe(0);
    expect(count(w, sp)).toEqual({ all: 3, empty: 1 });
  });

  it('bags keep the same rule', () => {
    const w = hall('t1830-bags');
    for (let k = 0; k < 6; k += 1) w.spawnItem('bag', 'flax_cloth', w.index(15 + k, 30, Z));
    const sp = pile(w, 10, 10, 4, 3, 'seeds');
    apply(w, { type: 'SetStockpileContainers', zoneId: sp, wants: { bag: 6 } });
    w.step(600);
    expect(count(w, sp, 'bag')).toEqual({ all: 1, empty: 1 });
    for (let k = 0; k < 2; k += 1) w.spawnItem('seed', 'turnip', w.index(24 + k, 24, Z), 20);
    w.step(2000);
    expect(count(w, sp, 'bag')).toEqual({ all: 3, empty: 1 });
  });
});

describe('T-1830 the empty barrels a stockpile has to spare', () => {
  /** A stockpile as an older save left it: a barrel on every tile, all empty. */
  function old(w: TestWorld, x: number, y: number, cols: number, filter: unknown): { sp: number; ids: number[] } {
    const sp = pile(w, x, y, cols, 1, filter);
    return { sp, ids: rect(w, x, y, Z, cols, 1).map((t) => w.spawnItem('barrel', 'oak', t)) };
  }

  it('another stockpile takes them, down to the one it keeps, and nothing goes back and forth', () => {
    const w = hall('t1830-two');
    const a = old(w, 10, 10, 3, 'food');
    const b = pile(w, 30, 10, 3, 1, 'drink');
    const c = pile(w, 30, 14, 3, 1, 'food');
    const d = pile(w, 30, 18, 3, 1, 'food');
    w.step(5 * TICKS_PER_DAY);
    expect([a.sp, b, c, d].map((sp) => count(w, sp).empty).sort()).toEqual([0, 1, 1, 1]);
    expect(count(w, a.sp).empty).toBe(1);
    const hauls = containerHauls(w, a.ids);
    expect(hauls).toBe(2);
    w.step(5 * TICKS_PER_DAY);
    expect(containerHauls(w, a.ids)).toBe(hauls);
  });

  it('they go to a stockpile that takes barrels as goods, once, and stay where there is none', () => {
    const w = hall('t1830-goods');
    const a = old(w, 10, 10, 5, 'food');
    w.step(2 * TICKS_PER_DAY);
    // Nowhere to go: not on the floor.
    expect(count(w, a.sp)).toEqual({ all: 5, empty: 5 });
    const shed = pile(w, 30, 10, 4, 2, { categories: ['container'] });
    w.step(3 * TICKS_PER_DAY);
    expect(count(w, a.sp)).toEqual({ all: 1, empty: 1 });
    expect(count(w, shed).all).toBe(4);
    const hauls = containerHauls(w, a.ids);
    expect(hauls).toBe(4);
    w.step(5 * TICKS_PER_DAY);
    expect(containerHauls(w, a.ids)).toBe(hauls);
    // And they come from there again when goods want them.
    for (let k = 0; k < 2; k += 1) w.spawnItem('plant_food', 'turnip', w.index(24 + k, 24, Z), 20);
    w.step(TICKS_PER_DAY);
    expect(count(w, a.sp)).toEqual({ all: 3, empty: 1 });
  });

  it('a barrel emptied where one stands empty brings no other, and serves the next goods', () => {
    const w = hall('t1830-drained');
    const ids = barrels(w, 6);
    const sp = pile(w, 10, 10, 4, 3, 'food');
    const food = w.spawnItem('plant_food', 'turnip', w.index(24, 24, Z), 18);
    w.step(2000);
    expect(count(w, sp)).toEqual({ all: 2, empty: 1 });
    const hauls = containerHauls(w, ids);
    w.items.destroy(food, 'test');
    w.step(2 * TICKS_PER_DAY);
    expect(count(w, sp)).toEqual({ all: 2, empty: 2 });
    w.spawnItem('plant_food', 'dimcap', w.index(24, 24, Z), 18);
    w.step(TICKS_PER_DAY);
    expect(count(w, sp)).toEqual({ all: 2, empty: 1 });
    expect(containerHauls(w, ids)).toBe(hauls);
  });

  it('a game saved while goods wait for barrels goes on as it would have', async () => {
    // (With the surface's animals: a load does not keep a test world's setting that there are none.)
    const w = hall('t1830-save', true);
    barrels(w, 8);
    pile(w, 10, 10, 4, 3, 'food');
    old(w, 34, 10, 4, 'food');
    pile(w, 34, 30, 2, 2, { categories: ['container'] });
    for (let k = 0; k < 12; k += 1) w.spawnItem('plant_food', 'turnip', w.index(24 + (k % 4), 24 + Math.floor(k / 4), Z), 7 + k);
    for (const more of [4, 50, 300]) {
      w.step(more);
      const { game } = await loadGame(await saveGame(w.game, { kind: 'manual' }), { now: () => 0 });
      expect(game.hash()).toBe(w.hash());
      game.step(400);
      w.step(400);
      expect(game.hash()).toBe(w.hash());
    }
  });
});

describe('a stockpile and its barrel behind a wall', () => {
  it('get no haul while nobody can walk to them', () => {
    const w = hall('t1830-shut-in');
    for (let k = 0; k < 8; k += 1) for (const [x, y] of [[8 + k, 8], [8 + k, 15], [8, 8 + k], [15, 8 + k]] as const) w.carve(w.index(x, y, Z), TileKind.Wall);
    const barrel = w.spawnItem('barrel', 'oak', w.index(13, 13, Z));
    w.step(5);
    const sp = pile(w, 10, 10, 2, 2, 'food');
    w.step(TICKS_PER_DAY);
    const made = (): number => w.events('JobCreated').filter((e) => e['jobType'] === 'haul_to_stockpile' && e['target'] === barrel).length;
    expect(made()).toBe(0);
    w.carve(w.index(8, 10, Z), TileKind.Floor);
    w.until(() => count(w, sp).all === 1, TICKS_PER_DAY);
    expect(made()).toBe(1);
  });
});
