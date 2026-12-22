import { describe, expect, it } from 'vitest';
import { buildFlatTestMap } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import { spawnSupplies, WAGON_LOGS } from '@systems/embark';
import type { ItemsReader } from '@systems/items';
import { ROT_CONTAINER_PERCENT } from '@systems/items/constants';
import { TestWorld } from '../../scenarios/test-world';

function world(seed: string): TestWorld {
  const registry = new TestWorld({ seed: `${seed}-registry`, world: 'flat-test', embark: 'none' }).game.registry;
  return new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 32, 32), embark: 'none' });
}

/** A wagon at (16, 16) holding the embark's turnips and meals, every tile about it pinned at 20 °C. */
function wagonWithFood(w: TestWorld): { wagon: EntityId; food: EntityId[]; buildings: BuildingsSystem } {
  for (let y = 12; y <= 20; y += 1) for (let x = 12; x <= 20; x += 1) w.forceTemperature(w.index(x, y, 32), 20);
  const buildings = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const centre = w.index(16, 16, 32);
  const pine = w.game.registry.table('materials').index('pine');
  const wagon = buildings.buildings.placeWagon(centre, { type: 'log', material: pine, count: WAGON_LOGS });
  const food = spawnSupplies(w.game.world, [{ entry: 'e_turnips', count: 1 }, { entry: 'e_meals', count: 1 }], wagon, centre);
  return { wagon, food, buildings };
}

describe('T-1389 the wagon keeps the party\'s food', () => {
  it('an embark\'s food left in the wagon 28 days keeps, at ROT_CONTAINER_PERCENT, while the same food on the ground rots', () => {
    const w = world('t1389-wagon');
    const items = w.readers.of<ItemsReader>('13');
    const { food } = wagonWithFood(w);
    const [turnips, meals] = food as [EntityId, EntityId];
    expect(items.def(items.get(turnips)?.type ?? 0)?.id).toBe('plant_food');
    expect(items.def(items.get(meals)?.type ?? 0)?.id).toBe('easy_meal');
    // A turnip rots at 100% of its 20 rot days: in the wagon that is 20 days at ROT_CONTAINER_PERCENT.
    const keeps = Math.round((20 * TICKS_PER_DAY * 100) / ROT_CONTAINER_PERCENT);
    expect(Math.abs((items.rotOutlook(turnips)?.toRot ?? 0) - keeps)).toBeLessThanOrEqual(TICKS_PER_DAY);
    const loose = w.spawnItem('plant_food', 'turnip', w.index(13, 13, 32), 20);
    w.step(28 * TICKS_PER_DAY);
    expect(items.rotStage(loose)).toBeGreaterThanOrEqual(2);
    expect(items.rotStage(turnips)).toBe(0);
    // A meal keeps 14 days loose: 28 days in the wagon is half its keeping there, stale and still food.
    expect(items.rotStage(meals)).toBeLessThanOrEqual(1);
    expect(items.get(turnips)?.count).toBe(20);
  });

  it('taken down, the wagon leaves its food on the ground, where it rots at full speed', () => {
    const w = world('t1389-taken-down');
    const items = w.readers.of<ItemsReader>('13');
    const { wagon, food, buildings } = wagonWithFood(w);
    const turnips = food[0] as EntityId;
    w.step(4 * TICKS_PER_DAY);
    const inWagon = items.rotOutlook(turnips)?.toRot ?? 0;
    buildings.buildings.remove(wagon);
    const onGround = items.rotOutlook(turnips)?.toRot ?? 0;
    expect(Math.abs(onGround * 100 / ROT_CONTAINER_PERCENT - inWagon)).toBeLessThanOrEqual(TICKS_PER_DAY);
    w.step(20 * TICKS_PER_DAY);
    expect(items.rotStage(turnips)).toBeGreaterThanOrEqual(2);
  });
});
