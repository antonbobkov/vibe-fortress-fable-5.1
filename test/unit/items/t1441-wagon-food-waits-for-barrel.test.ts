import { describe, expect, it } from 'vitest';
import { buildFlatTestMap } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import { spawnSupplies, WAGON_LOGS } from '@systems/embark';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';

function world(seed: string): TestWorld {
  const registry = new TestWorld({ seed: `${seed}-registry`, world: 'flat-test', embark: 'none' }).game.registry;
  return new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 32, 32), embark: 'none' });
}

/** A wagon at (16, 16) holding an embark's turnips, meals and ale, a hauler beside it, every tile about it pinned at 20 °C. */
function wagonWithFood(w: TestWorld): { wagon: EntityId; food: EntityId[] } {
  for (let y = 8; y <= 24; y += 1) for (let x = 8; x <= 24; x += 1) w.forceTemperature(w.index(x, y, 32), 20);
  const buildings = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const centre = w.index(16, 16, 32);
  const pine = w.game.registry.table('materials').index('pine');
  const wagon = buildings.buildings.placeWagon(centre, { type: 'log', material: pine, count: WAGON_LOGS });
  const food = spawnSupplies(w.game.world, [{ entry: 'e_turnips', count: 2 }, { entry: 'e_meals', count: 1 }, { entry: 'e_ale', count: 3 }], wagon, centre);
  w.spawnDwarf({ at: w.index(14, 16, 32) });
  return { wagon, food: food.filter((id) => (w.readers.of<ItemsReader>('13').categoryOf(w.readers.of<ItemsReader>('13').get(id)?.type ?? 0)).startsWith('food/')) };
}

/** A 4 × 3 Food stockpile at (10, 20). */
function foodStockpile(w: TestWorld): EntityId {
  const tiles: number[] = [];
  for (let y = 20; y < 23; y += 1) for (let x = 10; x < 14; x += 1) tiles.push(w.index(x, y, 32));
  const sp = w.zone('stockpile', tiles);
  w.submit({ type: 'SetStockpileFilter', zoneId: sp, filter: 'food' });
  return sp;
}

/** The embark food's units that have rotted (or rotted away), and those left in the wagon. */
function rotted(w: TestWorld, food: readonly EntityId[], wagon: EntityId): { rotten: number; inWagon: number } {
  const items = w.readers.of<ItemsReader>('13');
  let rotten = 0;
  let inWagon = 0;
  for (const id of food) {
    const it = items.get(id);
    if (it === undefined) continue;
    if (it.rotStage >= 2) rotten += it.count;
    if (it.containerId === wagon) inWagon += it.count;
  }
  return { rotten, inWagon };
}

describe('T-1441 the wagon\'s food waits for a barrel', () => {
  it('a Food stockpile drawn on day 2 in a fortress with no barrel leaves the food in the wagon: after 28 days it has rotted no faster than with none drawn', () => {
    const runs = [false, true].map((drawn) => {
      const w = world('t1441-larder');
      const { wagon, food } = wagonWithFood(w);
      w.step(2 * TICKS_PER_DAY);
      if (drawn) foodStockpile(w);
      w.step(5 * TICKS_PER_DAY);
      const early = rotted(w, food, wagon);
      w.step(21 * TICKS_PER_DAY);
      return { early, late: rotted(w, food, wagon) };
    });
    const [none, drawn] = runs as [typeof runs[number], typeof runs[number]];
    // The food never left the wagon for the stockpile's bare tiles.
    expect(drawn.early.inWagon).toBe(none.early.inWagon);
    expect(drawn.early.inWagon).toBeGreaterThan(0);
    // Turnips keep 20 days loose: on the stockpile's tiles they would be rotten by day 28; in the wagon they keep.
    expect(drawn.late.rotten).toBeLessThanOrEqual(none.late.rotten);
    expect(drawn.late.rotten).toBe(0);
  }, 60_000);

  it('any stockpile that takes food, an Everything one with no barrels wanted too, leaves the wagon\'s food in the wagon', () => {
    const w = world('t1441-everything');
    const { wagon, food } = wagonWithFood(w);
    const tiles: number[] = [];
    for (let y = 20; y < 23; y += 1) for (let x = 10; x < 16; x += 1) tiles.push(w.index(x, y, 32));
    const sp = w.zone('stockpile', tiles);
    w.submit({ type: 'SetStockpileFilter', zoneId: sp, filter: 'everything' });
    const before = rotted(w, food, wagon).inWagon;
    w.step(3 * TICKS_PER_DAY);
    const items = w.readers.of<ItemsReader>('13');
    const store = (w.game.world.scheduler.byId('13') as unknown as ItemsSystem).stockpiles;
    // Eaten, maybe; never laid on the stockpile's tiles.
    expect(food.some((id) => items.get(id) !== undefined && store.stockpileAt(items.tileOf(id)) === sp)).toBe(false);
    expect(rotted(w, food, wagon).inWagon).toBeGreaterThan(before / 2);
  }, 60_000);

  it('a barrel on the Food stockpile takes the wagon\'s food, where it keeps as well', () => {
    const w = world('t1441-barrel');
    const items = w.readers.of<ItemsReader>('13');
    const { wagon, food } = wagonWithFood(w);
    const sp = foodStockpile(w);
    w.step(TICKS_PER_DAY);
    expect(rotted(w, food, wagon).inWagon).toBeGreaterThan(0);
    // The wagon's panel reads the waiting food as waiting for a barrel.
    const turnips = food[0] as EntityId;
    expect(items.haulState(turnips)).toBe('container');
    const barrel = w.spawnItem('barrel', 'oak', w.index(10, 20, 32), 1);
    const store = (w.game.world.scheduler.byId('13') as unknown as ItemsSystem).stockpiles;
    expect(store.stockpileAt(items.tileOf(barrel))).toBe(sp);
    w.until(() => (items.get(barrel) !== undefined && items.inContainer(barrel).length > 0), 2 * TICKS_PER_DAY);
    const inBarrel = items.inContainer(barrel).filter((id) => food.includes(id) || items.categoryOf(items.get(id)?.type ?? 0).startsWith('food/'));
    expect(inBarrel.length).toBeGreaterThan(0);
  }, 60_000);

  it('taken down, the wagon leaves its food on the ground, and a Food stockpile with no barrel takes it loose', () => {
    const w = world('t1441-taken-down');
    const items = w.readers.of<ItemsReader>('13');
    const { wagon, food } = wagonWithFood(w);
    const sp = foodStockpile(w);
    w.step(TICKS_PER_DAY);
    (w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.remove(wagon);
    const store = (w.game.world.scheduler.byId('13') as unknown as ItemsSystem).stockpiles;
    w.until(() => food.some((id) => items.get(id) !== undefined && store.stockpileAt(items.tileOf(id)) === sp), 2 * TICKS_PER_DAY);
    expect(food.some((id) => items.get(id) !== undefined && store.stockpileAt(items.tileOf(id)) === sp)).toBe(true);
  }, 60_000);
});
