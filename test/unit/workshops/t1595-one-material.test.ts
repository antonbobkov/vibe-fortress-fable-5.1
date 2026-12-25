/**
 * T-1595: an input of one material (2 thread of a kind) asked the stock once for every material of the game, up to four
 * times a tick, while a hall held thread of several kinds and two of none: 311 materials, and more with every new animal.
 * 13 now gives the units by material in one look (`availableByMaterial`), and 12 takes the same material from it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { ItemFlag } from '@core/components';
import type { ItemsReader } from '@systems/items';
import type { WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1595 an input of one material', () => {
  it('waits on mixed thread with a few looks at the stock, and takes the first material that has enough', () => {
    const w = new TestWorld({ seed: 't1595-thread', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(10, 10, Z) });
    const loom = w.build('loom', w.index(30, 30, Z), 'granite');
    const kinds = ['nettle_thread', 'flax_thread', 'wool_thread'].filter((m) => w.game.registry.table('materials').has(m));
    expect(kinds.length).toBeGreaterThanOrEqual(2);
    for (const [k, m] of kinds.entries()) w.spawnItem('thread', m, w.index(20 + k, 20, Z));
    w.step(1);
    const recipe = Array.from(w.game.registry.table<{ id: string; workshop: string; inputs: { match: string; count: number; sameMaterial?: boolean }[] }>('recipes').rows)
      .find((r) => r?.workshop === 'loom' && r.inputs.some((i) => i.match === 'thread' && i.sameMaterial === true));
    if (recipe === undefined) throw new Error('no weave');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: loom, order: { recipeId: recipe.id, mode: 'once', remaining: 1 } })).toMatchObject({ ok: true });
    const shops = w.readers.of<WorkshopsReader>('12');
    const items = w.readers.of<ItemsReader>('13');
    const order = shops.ordersOf(loom)[0];
    if (order === undefined) throw new Error('no order');
    let looks = 0;
    const count = items.countAvailable;
    items.countAvailable = (filter) => { looks += 1; return count(filter); };
    expect(shops.isRunnable(recipe.id, loom, order).reason).toBe('waiting for thread');
    expect(looks).toBeGreaterThan(0);
    expect(looks).toBeLessThan(20);

    // A second of the kind the table names last, then of the first: the first in the table is taken.
    const materials = w.game.registry.table('materials');
    const inOrder = kinds.map((m) => materials.index(m)).sort((a, b) => a - b);
    const last = materials.idOf(inOrder[inOrder.length - 1] as number);
    w.spawnItem('thread', last, w.index(25, 25, Z));
    expect(shops.isRunnable(recipe.id, loom, order).reason).toBeNull();
    w.spawnItem('thread', materials.idOf(inOrder[0] as number), w.index(26, 25, Z));
    const filter = { type: w.game.registry.table('items').index('thread') };
    expect(new Map(items.availableByMaterial(filter)).get(inOrder[0] as number)).toBe(2);
    // One forbidden is not there.
    const api = w.game.world.services.items;
    for (const id of items.ofTypes([filter.type])) if (items.get(id)?.material === inOrder[0]) { api?.setFlag(id, ItemFlag.Forbidden, true); break; }
    expect(items.availableByMaterial(filter).get(inOrder[0] as number)).toBe(1);
  });
});
