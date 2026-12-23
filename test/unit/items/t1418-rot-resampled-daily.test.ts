import { describe, expect, it } from 'vitest';
import { buildFlatTestMap } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { ItemsReader } from '@systems/items';
import { ROT_HOT_C } from '@systems/items/constants';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1418 rot speeds are sampled again each day', () => {
  it('a turnip whose tile is heated above ROT_HOT_C mid-season rots at double speed from the next day', () => {
    const registry = new TestWorld({ seed: 't1418-rot-registry', world: 'flat-test', embark: 'none' }).game.registry;
    const w = new TestWorld({ seed: 't1418-rot', registry, map: buildFlatTestMap(registry, 32, 32), embark: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const tile = w.index(13, 13, 32);
    w.forceTemperature(tile, 20);
    const turnip = w.spawnItem('plant_food', 'turnip', tile, 1);
    w.step(10);
    const cool = items.rotOutlook(turnip)?.toRot ?? 0;
    expect(cool).toBeGreaterThan(10 * TICKS_PER_DAY);
    w.forceTemperature(tile, ROT_HOT_C + 5);
    // Before the day turns, the speed sampled at 20 °C holds.
    w.step(5);
    expect(Math.abs((items.rotOutlook(turnip)?.toRot ?? 0) - (cool - 5))).toBeLessThanOrEqual(1);
    w.step(TICKS_PER_DAY);
    const hot = items.rotOutlook(turnip)?.toRot ?? 0;
    // About (cool − the day at most) / 2 left: well under the cool outlook less one day.
    expect(hot).toBeLessThan((cool - 5 - TICKS_PER_DAY) * 0.6);
    expect(hot).toBeGreaterThan((cool - 5 - 2 * TICKS_PER_DAY) * 0.4);
  });
});
