/**
 * T-1433: system 11 ran 2.3-3.6x its allocation on every grown fortress. A `maintain` order for barrels counts only the
 * empty ones (T-1323, 12 § Work orders), and that filter walked every barrel of the fortress each time the workshop
 * producer asked `problem()`, every tick (3,168 barrels on the reference fortress). 13 now keeps the available units by
 * type and material, and the empty containers among them, as it keeps the stock counts: the order's stock, and a
 * filter of types and materials, are read without visiting an item, and give what the walk gave.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import type { EntityId } from '@core/types';
import { ItemsSystem, type ItemsReader } from '@systems/items';
import type { WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1433 a keep order reads its stock without walking the items', () => {
  it('a carpenter keeping barrels counts the empty ones of 40 without visiting one', () => {
    const w = new TestWorld({ seed: 't1433-barrels', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(10, 10, Z), skills: { carpentry: 5 } });
    const shop = w.build('carpenter', w.index(30, 30, Z), 'granite');
    const barrels: EntityId[] = [];
    for (let k = 0; k < 40; k += 1) barrels.push(w.spawnItem('barrel', k % 2 === 0 ? 'oak' : 'pine', w.index(20 + (k % 10), 20 + Math.floor(k / 10), Z)));
    w.spawnItem('log', 'oak', w.index(31, 33, Z), 3);
    w.step(1);
    const api = w.game.world.services.items;
    if (api === null) throw new Error('no item API');
    // Five hold a drink, three are forbidden, two are carried: thirty empty and available.
    for (const id of barrels.slice(0, 5)) w.spawnItem('drink', 'ale', { containerId: id } as never, 5);
    for (const id of barrels.slice(5, 8)) api.setFlag(id, ItemFlag.Forbidden, true);
    const carrier = w.game.world.entities.create('creature');
    for (const id of barrels.slice(8, 10)) api.attachToCarrier(id, carrier);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: shop,
      order: { recipeId: 'make_barrel', mode: 'maintain', threshold: 31 } })).toMatchObject({ ok: true });
    const reader = w.readers.of<WorkshopsReader>('12');
    const items = w.readers.of<ItemsReader>('13');
    const order = reader.ordersOf(shop)[0];
    if (order === undefined) throw new Error('no order');

    const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
    let visits = 0;
    const walk = core.forEachOfTypes.bind(core);
    core.forEachOfTypes = (types, visit) => walk(types, (id) => { visits += 1; visit(id); });
    expect(reader.orderStock(order)).toBe(30);
    expect(reader.isRunnable('make_barrel', shop, { ...order, mode: 'maintain' }).reason).toBeNull();
    expect(items.countAvailable({ emptyContainer: 'barrel' })).toBe(30);
    expect(items.countAvailable({ type: w.game.registry.table('items').index('barrel'), materialId: w.game.registry.table('materials').index('oak') })).toBe(18);
    expect(visits).toBe(0);
    // The walk, which a filter naming an item still takes, gives the same.
    expect(items.countAvailable({ emptyContainer: 'barrel', excludeIds: [0 as EntityId] })).toBe(30);
    expect(visits).toBeGreaterThanOrEqual(40);

    // One more emptied, one filled: the counts follow the contents.
    visits = 0;
    const inner = w.game.world.entities.get(barrels[0] as EntityId, C.Container)?.contents ?? [];
    for (const id of inner) api.takeOut(id);
    api.putIn(w.spawnItem('drink', 'ale', w.index(40, 40, Z), 5), barrels[20] as EntityId);
    expect(reader.orderStock(order)).toBe(30);
    api.setFlag(barrels[5] as EntityId, ItemFlag.Forbidden, false);
    expect(reader.orderStock(order)).toBe(31);
    expect(visits).toBe(0);
  });
});
