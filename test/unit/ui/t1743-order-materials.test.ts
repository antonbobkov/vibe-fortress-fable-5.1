/** T-1743: the material of a new order goes once round every material the recipe can take, those in the store first. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { RecipeRow } from '@systems/workshops';
import { orderMaterials } from '@ui/order-materials';
import { OrdersPanel } from '@ui/panels/orders';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const shop = w.build('carpenter', w.index(15, 15, z));
  w.spawnItem('log', 'lanternwood', w.index(12, 12, z), 3);
  w.step(1);
  const orders = new OrdersPanel();
  const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, notice: () => {} } as unknown as PanelContext;
  const recipe = (id: string): RecipeRow => w.game.registry.table<RecipeRow & { id: string }>('recipes').byId(id) as RecipeRow;
  return { w, shop, orders, ctx, recipe };
}

describe('T-1743 the material of a new order', () => {
  it('the right arrow meets every material of a chair once, and lanternwood, which is in the store, first', () => {
    const { orders, ctx, shop } = setup('t1743-round');
    orders.openPicker(ctx, { workshopId: shop, recipeId: 'make_chair_wood' });
    const options = orders.materialOptions(ctx, orders.pickerRecipe(ctx)).map((o) => o.id);
    const met = [orders.picker.material];
    for (;;) {
      orders.pickerAdjust(ctx, 'material', 1);
      if (orders.picker.material === '' || met.length > options.length) break;
      met.push(orders.picker.material);
    }
    expect(met).toEqual(options);
    expect(met[1]).toBe('lanternwood');
    orders.pickerAdjust(ctx, 'material', 1);
    expect(orders.pickerMaterialText(ctx, orders.pickerRecipe(ctx))).toBe('lanternwood (3)');
  });

  it('offers each material once, and only what the recipe can take', () => {
    const { w, ctx, recipe } = setup('t1743-only');
    for (const row of w.game.registry.table<RecipeRow & { id: string }>('recipes').rows) {
      if (row === undefined) continue;
      const ids = orderMaterials(ctx, row).map((o) => o.id);
      expect(new Set(ids).size, row.id).toBe(ids.length);
      expect(ids, row.id).not.toContain('hound_pelt');
    }
    const ids = (id: string): string[] => orderMaterials(ctx, recipe(id)).map((o) => o.id);
    expect(ids('forge_door')).toContain('steel');
    for (const no of ['lanternwood', 'granite', 'charcoal', 'bone']) expect(ids('forge_door')).not.toContain(no);
    expect(ids('make_chair_stone')).toContain('granite');
    expect(ids('make_chair_stone')).not.toContain('brick');
    expect(ids('make_chair_bone')).toEqual(['', 'giant_bone']);
    expect(ids('weave_cloth')).toContain('wool_thread');
    expect(ids('make_cloak')).toEqual(['']);
    expect(w.readers.entities.with(C.Workshop).length).toBe(1);
  });
});
