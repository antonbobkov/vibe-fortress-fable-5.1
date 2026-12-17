import { describe, expect, it } from 'vitest';
import type { ItemsReader } from '@systems/items';
import { CRAFT_QUALITY_VALUE_PERMILLE, QUALITY_VALUE_PERMILLE } from '@systems/items/constants';
import { isCraftCategory, itemValue } from '@systems/items/value';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1331 a craft-only quality curve', () => {
  it('crafts take the craft column (0.5, 1, 2, 3, 4, 6); the shared column is unchanged', () => {
    expect(CRAFT_QUALITY_VALUE_PERMILLE).toEqual([500, 1000, 2000, 3000, 4000, 6000]);
    expect(QUALITY_VALUE_PERMILLE).toEqual([500, 1000, 1500, 2000, 3000, 5000]);
    expect(isCraftCategory('craft/figurine')).toBe(true);
    expect(isCraftCategory('craft')).toBe(true);
    expect(isCraftCategory('crafted/x')).toBe(false);
    expect(isCraftCategory('furniture/table')).toBe(false);
    // A craft that bears no quality is plain whatever its tier.
    expect(itemValue(2, 6000, 5, false, 1, 0, true)).toBe(12);
  });

  it('a masterwork granite figurine is 72 ☼, a fine one 24; a fine granite table and a fine mug of each column', () => {
    const w = new TestWorld({ seed: 't1331-craft-curve', world: 'flat-test', embark: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const at = w.index(10, 10, 32);
    expect(items.value(w.spawnItem('figurine', 'granite', at, 1, 5))).toBe(72);
    expect(items.value(w.spawnItem('figurine', 'granite', at, 1, 2))).toBe(24);
    // A mug is a craft too (`craft/mug`).
    const mug = items.value(w.spawnItem('mug', 'granite', at, 1, 4));
    const plainMug = items.value(w.spawnItem('mug', 'granite', at, 1, 1));
    expect(mug).toBe(plainMug * 4);
    // Furniture keeps the shared column: fine ×1.5, masterwork ×5.
    const common = items.value(w.spawnItem('table', 'granite', at, 1, 1));
    expect(items.value(w.spawnItem('table', 'granite', at, 1, 2))).toBe(Math.floor(common * 1.5));
    expect(items.value(w.spawnItem('table', 'granite', at, 1, 5))).toBe(common * 5);
  });
});
