/**
 * T-1843: in play-test 61 a standing order for 40 stone crafts of any material turned five dolomite,
 * bought because steel wants flux and the valley has none, into figurines, amulets and rings while
 * steel was being studied. An input that names no material leaves what the site lacks while the rest
 * will do (12 § Scarce materials), and a study under way keeps what the recipes it opens name
 * (12 § Materials kept for orders).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { MATERIAL_KEPT, type RecipeRow, type WorkshopsReader } from '@systems/workshops';
import { workshopBlockText } from '@ui/messages';
import { anyMaterialText, materialOptionText, orderMaterials } from '@ui/order-materials';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const CRAFTS = { recipeId: 'craft_stone', mode: 'maintain', threshold: 40 };

/** A craftsdwarf's with its worker on igneous ground, which has no flux: `dolomite` and `granite` raw stones beside it. */
function hall(seed: string, dolomite: number, granite: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const bench = w.build('craftdwarf', w.index(15, 15, Z));
  w.spawnDwarf({ at: w.index(17, 17, Z), skills: { crafting: 8 } });
  if (dolomite > 0) w.spawnItem('raw_stone', 'dolomite', w.index(18, 15, Z), dolomite);
  if (granite > 0) w.spawnItem('raw_stone', 'granite', w.index(22, 17, Z), granite);
  w.step(1);
  const items = w.readers.of<ItemsReader>('13');
  const raw = (material: string): number => items.countMatching({ type: w.game.registry.table('items').index('raw_stone'), materialId: w.game.registry.table('materials').index(material) });
  const order = (workshopId: EntityId, given: Record<string, unknown>): void => {
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId, order: { priority: 5, ...given } })).toEqual({ ok: true });
  };
  const reader = w.readers.of<WorkshopsReader>('12');
  const env = { registry: w.game.registry, readers: w.readers, strings } as never;
  return { w, bench, raw, order, reader, env };
}

describe('T-1843 the flux is no amulet', () => {
  it('a standing order for crafts of any stone leaves the five dolomite, nearer than the granite', () => {
    const f = hall('t1843-left', 5, 6);
    f.order(f.bench, CRAFTS);
    f.w.until(() => f.raw('granite') <= 1, 12_000);
    expect(f.raw('dolomite')).toBe(5);
  });

  it('an order that names dolomite takes it', () => {
    const f = hall('t1843-named', 5, 6);
    f.order(f.bench, { ...CRAFTS, materialFilter: 'dolomite' });
    f.w.until(() => f.raw('dolomite') <= 3, 12_000);
    expect(f.raw('granite')).toBe(6);
  });

  it('with no other stone to be had the crafts take the dolomite', () => {
    const f = hall('t1843-last', 3, 0);
    f.order(f.bench, CRAFTS);
    f.w.until(() => f.raw('dolomite') <= 1, 12_000);
  });

  it('while steel is studied the dolomite is kept even when it is the last stone, and the order says for what', () => {
    const f = hall('t1843-study', 5, 0);
    f.w.studies();
    for (const known of ['ws_craftdwarf', 'ws_smelter']) f.w.completeStudy(known);
    const smelter = f.w.build('smelter', f.w.index(25, 15, Z));
    f.w.step(1);
    f.order(f.bench, CRAFTS);
    const why = (): string | null => f.reader.isRunnable('craft_stone', f.bench).reason;
    expect(why()).toBeNull();
    f.order(smelter, { studyId: 'smelt_steel' });
    expect(why()).toBe(`${MATERIAL_KEPT} raw_stone dolomite study:smelt_steel`);
    expect(workshopBlockText(f.env, why(), f.reader.recipe('craft_stone') as RecipeRow)).toContain('kept for Steel, which is being studied');
    f.w.step(2_400);
    expect(f.raw('dolomite')).toBe(5);
    expect(f.reader.isRunnable('craft_stone', f.bench, { materialFilter: 'dolomite' } as never).runnable).toBe(true);
  });

  it('an open order for steel keeps the flux of its batches, whichever stone it is', () => {
    const f = hall('t1843-steel', 2, 0);
    const smelter = f.w.build('smelter', f.w.index(25, 15, Z));
    f.w.step(1);
    f.order(smelter, { recipeId: 'alloy_steel', mode: 'once', remaining: 2 });
    expect(f.reader.isRunnable('craft_stone', f.bench).reason).toBe(`${MATERIAL_KEPT} raw_stone dolomite alloy_steel`);
  });

  it('the order says what it leaves, and the material list says why', () => {
    const f = hall('t1843-said', 5, 6);
    const options = orderMaterials(f.env, f.reader.recipe('craft_stone') as RecipeRow);
    expect(anyMaterialText(strings, options)).toBe('any material but dolomite');
    expect(options.filter((o) => (o.have ?? 0) > 0).map((o) => materialOptionText(strings, o))).toEqual(['dolomite (5) · scarce here', 'granite (6)']);
    const last = hall('t1843-said-last', 5, 0);
    expect(anyMaterialText(strings, orderMaterials(last.env, last.reader.recipe('craft_stone') as RecipeRow))).toBe('any material');
  });
});
