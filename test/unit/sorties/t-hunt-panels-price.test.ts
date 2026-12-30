/** The hunt of 2026-12-29: `[o]` under a price asked for one of the held orders what makes that good, of that material (`ui-screens/panels.md` § Our raids, *Held*). */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { resolveOutputMaterial, type RecipeRow } from '@systems/workshops';
import { RANSOM_GOODS } from '@systems/sorties/constants';
import { orderMaterials } from '@ui/order-materials';
import { priceOf } from '@ui/sorties/price';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

it('the order for each good asked makes that good of that material, and one that nothing makes has no order', () => {
  const w = new TestWorld({ seed: 'panels-price', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.step(1);
  const { registry } = w.game;
  const ctx = { readers: w.readers, registry, strings };
  const priced = (good: string, material: string) => priceOf(ctx, { id: 1, ransom: { good, material, count: 60, asked: 0 } } as unknown as Parameters<typeof priceOf>[1]);
  const none: string[] = [];
  for (const [good, material] of RANSOM_GOODS) {
    const order = priced(good, material)?.order;
    if (order === undefined) { none.push(good); continue; }
    const recipe = registry.table<RecipeRow>('recipes').byId(order.recipeId) as RecipeRow;
    // The material is one the list offers for the recipe, and what comes of it is what was asked for.
    expect(orderMaterials(ctx, recipe).map((o) => o.id), `${good} of ${material}`).toContain(order.material);
    const out = recipe.outputs.find((o) => o.item === good) as RecipeRow['outputs'][number];
    const of = registry.table('materials').index(order.material === '' ? material : order.material);
    expect(registry.table<{ id: string }>('materials').byIndex(resolveOutputMaterial(registry, out, [of]))?.id, order.recipeId).toBe(material);
    expect(order.quantity).toBe(Math.ceil(60 / out.count));
  }
  // A cheese made here is of milk: none that a workshop makes is what they ask for.
  expect(none).toEqual(['cheese']);
  // Of the ores that give iron, the one in the store.
  const smelts = registry.table<RecipeRow>('recipes').rows.filter((r) => r !== undefined && r.outputs.some((o) => 'fixed' in o.material && o.material.fixed === 'iron' && o.item === 'bar'));
  const last = smelts.at(-1) as RecipeRow;
  expect(smelts.length).toBeGreaterThan(1);
  expect(priced('bar', 'iron')?.order?.recipeId).not.toBe(last.id);
  w.spawnItem('ore', last.inputs[0]?.material as string, w.index(20, 20, Z), 5, 1);
  w.step(1);
  expect(priced('bar', 'iron')?.order?.recipeId).toBe(last.id);
});
