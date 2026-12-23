/**
 * T-1409: 13 § Rot: raw plants and flour in a bag are dry goods and do not rot (seeds never rot at
 * all); any other good in a container on a stockpile rots at `ROT_CONTAINER_PERCENT`.
 */
import { describe, expect, it } from 'vitest';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { ROT_CONTAINER_PERCENT } from '@systems/items/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

describe('T-1409 rot speed in a bag on a stockpile', () => {
  it('a raw plant and flour do not rot, a seed has no rot at all, a meal rots at ROT_CONTAINER_PERCENT', () => {
    const w = new TestWorld({ seed: 't1409-bag', world: 'flat-test', embark: 'none' });
    const tiles = [w.index(20, 20, Z), w.index(21, 20, Z)];
    for (const t of [...tiles, w.index(22, 20, Z)]) w.forceTemperature(t, 15);
    w.zone('stockpile', tiles);
    const reader = w.readers.of<ItemsReader>('13');
    const inBag = (type: string, material: string): EntityId => {
      const bag = w.spawnItem('bag', 'flax_cloth', tiles[0]!);
      const it = w.spawnItem(type, material, tiles[0]!);
      expect(w.items.putIn(it, bag)).toBe(true);
      return it;
    };
    const plant = inBag('plant_food', 'barley');
    const flour = inBag('flour', 'barley');
    const seed = inBag('seed', 'barley');
    const meal = inBag('easy_meal', 'barley');
    const looseMeal = w.spawnItem('easy_meal', 'barley', w.index(22, 20, Z));
    w.step(1);
    expect(reader.rotOutlook(plant)?.toGone).toBeNull();
    expect(reader.rotOutlook(flour)?.toGone).toBeNull();
    expect(reader.rotOutlook(seed)).toBeNull();
    const bagged = reader.rotOutlook(meal)?.toGone ?? 0;
    const loose = reader.rotOutlook(looseMeal)?.toGone ?? 0;
    expect(loose).toBeGreaterThan(0);
    expect(bagged / loose).toBeCloseTo(100 / ROT_CONTAINER_PERCENT, 1);
  });
});
