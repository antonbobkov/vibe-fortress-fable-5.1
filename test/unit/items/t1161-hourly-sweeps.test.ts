/**
 * T-1161 pass 2: 13's hourly sweeps read their candidates, not every item on every stockpile, and look at the same items
 * in the same order as a walk over the stockpiles' tiles did. The slow sweep (`sweepForeign`) reads the goods without a
 * home; the hospitals' restock (`restockHospitals`) reads the items of the types a hospital may take.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EntityId } from '@core/types';
import type { ItemsSystem } from '@systems/items';
import type { Hauling } from '@systems/items/hauling';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;

interface Inside {
  foreignOn(id: EntityId): EntityId;
  forHospital(id: EntityId): boolean;
  hasJob(id: EntityId): boolean;
}

const inside = (h: Hauling): Inside => h as unknown as Inside;

function sys(w: TestWorld): ItemsSystem {
  return w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
}

function apply(w: TestWorld, cmd: Record<string, unknown>): { ok: boolean } {
  return w.game.world.applyCommand(cmd as never) as { ok: boolean };
}

/** The items a walk over the stockpiles (id order), their tiles (ascending) and each tile's items (ascending) visits. */
function walk(h: Hauling, skip: (sp: EntityId) => boolean, visit: (id: EntityId) => boolean): EntityId[] {
  const store = h.host.store;
  const out: EntityId[] = [];
  for (const sp of store.all()) {
    if (skip(sp)) continue;
    for (const t of store.tilesOf(sp)) for (const id of store.host.itemsOn(t)) if (visit(id)) out.push(id);
  }
  return out;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-1161 the hourly sweeps read their candidates', () => {
  it('the slow sweep looks again at the goods without a home on a stockpile they do not belong on, in the walk order, reading no tile', () => {
    const w = new TestWorld({ seed: 't1161-sweep', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    // Two food stockpiles with stones in their middles, beyond ASIDE_RADIUS of any tile off them, and food stored on
    // one; more stones lie off any stockpile. No stockpile takes stone. The second stockpile's stones are the older.
    const a = w.zone('stockpile', rect(w, 4, 4, Z, 31, 31));
    const b = w.zone('stockpile', rect(w, 44, 4, Z, 31, 31));
    for (const sp of [a, b]) apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'food' });
    const stones: EntityId[] = [];
    for (const x0 of [57, 17]) {
      for (let k = 0; k < 25; k += 1) stones.push(w.spawnItem('raw_stone', 'granite', w.index(x0 + (k % 5), 17 + Math.floor(k / 5), Z)));
    }
    for (let k = 0; k < 10; k += 1) stones.push(w.spawnItem('raw_stone', 'granite', w.index(10 + k, 60, Z)));
    for (let k = 0; k < 20; k += 1) w.spawnItem('easy_meal', 'meal', w.index(5 + k, 5, Z));
    const h = sys(w).hauling;
    w.until(() => stones.every((id) => h.noHome.includes(id)), 400);
    expect(stones.every((id) => h.noHome.includes(id))).toBe(true);

    const expected = walk(h, (sp) => h.host.store.isHospital(sp), (id) => h.noHome.includes(id) && inside(h).foreignOn(id) !== 0);
    expect(expected.length).toBe(50);
    expect(expected.slice(0, 25)).toEqual(stones.slice(25, 50));
    const itemsOn = vi.spyOn(h.host.store.host, 'itemsOn');
    const examined = vi.spyOn(h, 'examine');
    h.sweepForeign();
    expect(examined.mock.calls.map((c) => c[0])).toEqual(expected);
    // The stones on the stockpiles are back in the set; those off them stay without a home.
    expect(h.noHome.filter((id) => expected.includes(id))).toEqual([]);
    expect(expected.every((id) => h.wants.includes(id))).toBe(true);
    expect(stones.slice(50).every((id) => h.noHome.includes(id))).toBe(true);
    // A walk read every tile of the two stockpiles (1,922 of them).
    expect(itemsOn).not.toHaveBeenCalled();
  });

  it('the restock looks at the items a hospital would take, in the walk order, and asks nothing of the other items', () => {
    const w = new TestWorld({ seed: 't1161-restock', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    // Two cloth stockpiles with cloth stored on them, a stone stockpile with stones, and a hospital whose chest is
    // built only once the cloth is stored.
    const cloth = [w.zone('stockpile', rect(w, 4, 4, Z, 4, 4)), w.zone('stockpile', rect(w, 12, 4, Z, 4, 4))];
    for (const sp of cloth) apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'cloth_and_leather' });
    const stone = w.zone('stockpile', rect(w, 20, 4, Z, 8, 8));
    apply(w, { type: 'SetStockpileFilter', zoneId: stone, filter: 'stone' });
    const bedTile = w.index(40, 40, Z);
    const chestTile = w.index(41, 40, Z);
    w.zone('hospital', [bedTile, chestTile]);
    w.build('bed', bedTile, 'oak');
    for (let k = 0; k < 4; k += 1) w.spawnItem('cloth', 'flax_cloth', w.index(12 + k, 5, Z));
    for (let k = 0; k < 4; k += 1) w.spawnItem('cloth', 'flax_cloth', w.index(4 + k, 6, Z));
    const stones: EntityId[] = [];
    for (let k = 0; k < 40; k += 1) stones.push(w.spawnItem('raw_stone', 'granite', w.index(20 + (k % 8), 4 + Math.floor(k / 8), Z)));
    w.step(30);
    const h = sys(w).hauling;
    const store = h.host.store;
    expect(h.wants).toEqual([]);
    w.build('chest', chestTile, 'oak');

    const expected = walk(h, (sp) => store.isHospital(sp) || store.isCompost(sp),
      (id) => !h.wants.includes(id) && !inside(h).hasJob(id) && inside(h).forHospital(id));
    expect(expected.length).toBe(8);
    const asked = vi.spyOn(inside(h), 'forHospital');
    const examined = vi.spyOn(h, 'examine');
    const itemsOn = vi.spyOn(store.host, 'itemsOn');
    h.restockHospitals();
    expect(examined.mock.calls.map((c) => c[0])).toEqual(expected);
    expect(expected.every((id) => h.wants.includes(id))).toBe(true);
    // No stone is asked whether a hospital takes it (a walk asked all 40), and no tile is read.
    expect(asked.mock.calls.map((c) => c[0]).filter((id) => stones.includes(id))).toEqual([]);
    expect(new Set(asked.mock.calls.map((c) => c[0]))).toEqual(new Set(expected));
    const ordinary = new Set([...cloth, stone].flatMap((sp) => store.tilesOf(sp)));
    expect(itemsOn.mock.calls.filter((c) => ordinary.has(c[0]))).toEqual([]);
  });
});
