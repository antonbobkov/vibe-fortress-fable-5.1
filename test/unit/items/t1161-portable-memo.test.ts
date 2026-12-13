import { describe, expect, it, vi } from 'vitest';
import { C, ItemFlag } from '@core/components';
import type { ItemsReader } from '@systems/items';
import { portableValue, weightUnits } from '@systems/items/value';
import { RENOWN_PORTABLE_CAP } from '@systems/threats/constants';
import { TestWorld } from '../../scenarios/test-world';

interface Core {
  readonly host: { readonly facts: { row(type: number): { weight: string; category: string } } };
  value(id: number): number;
}

/** 13 § Portable value read afresh, item by item in entity order, as the scan did before its terms were memoised. */
function fresh(w: TestWorld, core: Core): { goods: number; food: number } {
  let goods = 0;
  let food = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item);
    if (it === undefined || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed)) !== 0) continue;
    const row = core.host.facts.row(it.type);
    const value = portableValue(core.value(id), weightUnits(row.weight) * it.count, RENOWN_PORTABLE_CAP);
    if (row.category.startsWith('food') || row.category.startsWith('drink')) food += value;
    else goods += value;
  }
  return { goods, food };
}

describe('T-1161 portable wealth memoised by item record', () => {
  it('reads the same sums as a fresh scan after every kind of change, and reads no row of an unchanged item again', () => {
    const w = new TestWorld({ seed: 't1161-portable', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const core = (w.game.world.scheduler.byId('13') as unknown as { core: Core }).core;
    const at = (x: number): number => w.index(x, 12, 32);
    const mugs = w.spawnItem('mug', 'gold', at(4), 3);
    const blocks = w.spawnItem('stone_block', 'granite', at(6), 4);
    const meal = w.spawnItem('easy_meal', 'meal', at(8), 5);
    w.spawnItem('log', 'pine', at(10));
    const read = (): { goods: number; food: number } => items.portableWealth(RENOWN_PORTABLE_CAP);
    expect(read()).toEqual(fresh(w, core));

    // A second read of the same records reads no item row.
    const rows = vi.spyOn(core.host.facts, 'row');
    expect(read()).toEqual(fresh(w, core));
    const freshRows = rows.mock.calls.length;
    rows.mockClear();
    read();
    expect(rows).not.toHaveBeenCalled();
    expect(freshRows).toBeGreaterThan(0);
    rows.mockRestore();

    // Each change writes a new record, which is read afresh.
    w.items.split(mugs, 1);
    expect(read()).toEqual(fresh(w, core));
    w.items.consume(meal, 2);
    expect(read()).toEqual(fresh(w, core));
    w.items.setFlag(blocks, ItemFlag.Installed, true);
    expect(read()).toEqual(fresh(w, core));
    w.items.setFlag(blocks, ItemFlag.Installed, false);
    w.items.setFlag(mugs, ItemFlag.Merchant, true);
    expect(read()).toEqual(fresh(w, core));
    w.items.destroy(meal, 'test');
    expect(read()).toEqual(fresh(w, core));
  });
});
