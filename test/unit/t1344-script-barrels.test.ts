/**
 * T-1344: the three-year script's carpenter keeps the barrels wanted in all. A keep order counts only
 * empty barrels (12 § Work orders), so the script asks for the barrels it wants less those that hold
 * something, and at least one.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { emptyBarrelsWanted } from '../scenarios/three_years_economy';
import { TestWorld } from '../scenarios/test-world';

describe('T-1344 the script keeps the barrels wanted in all', () => {
  it('asks for the barrels wanted less the full ones, at least one', () => {
    const w = new TestWorld({ seed: 't1344-barrels', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const at = (x: number): number => w.index(x, 10, FLAT_TEST_SURFACE_Z);
    // Five barrels: three of them hold a plant each, two are empty.
    for (let k = 0; k < 5; k += 1) {
      const barrel = w.spawnItem('barrel', 'oak', at(10 + k));
      if (k < 3) w.spawnItem('plant_food', 'turnip', { containerId: barrel });
    }
    expect(emptyBarrelsWanted(w, 20)).toBe(17);
    expect(emptyBarrelsWanted(w, 4)).toBe(1);
  });
});
