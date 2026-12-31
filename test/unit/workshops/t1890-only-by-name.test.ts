/**
 * T-1890: "any material" leaves the deepsilver (12 § Scarce materials, Only by name): the forge, a build and the panels' words. An order
 * that names it takes it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { type ItemsReader, leaveByName } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { KEPT_FOR_NAME, MATERIAL_KEPT, type RecipeRow, type WorkshopsReader } from '@systems/workshops';
import { inputUnits, jobBlockText, workshopBlockText } from '@ui/messages';
import { anyMaterialText, materialOptionText, orderMaterials } from '@ui/order-materials';
import { OrdersPanel } from '@ui/panels/orders';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** A forge with its smith, fuel, and `deepsilver` and `iron` bars, the deepsilver nearer. */
function forge(seed: string, deepsilver: number, iron: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const bench = w.build('forge', w.index(15, 15, Z));
  w.spawnDwarf({ at: w.index(17, 18, Z), skills: { armorsmithing: 8 } });
  if (deepsilver > 0) w.spawnItem('bar', 'deepsilver', w.index(19, 15, Z), deepsilver);
  if (iron > 0) w.spawnItem('bar', 'iron', w.index(26, 17, Z), iron);
  w.spawnItem('charcoal_bar', 'charcoal', w.index(19, 18, Z), 10);
  w.step(1);
  const items = w.readers.of<ItemsReader>('13');
  const materials = w.game.registry.table('materials');
  const bars = (material: string): number => items.countMatching({ type: w.game.registry.table('items').index('bar'), materialId: materials.index(material) });
  const reader = w.readers.of<WorkshopsReader>('12');
  const env = { registry: w.game.registry, readers: w.readers, strings } as never;
  const order = (given: Record<string, unknown>): void => {
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: bench, order: { recipeId: 'forge_breastplate', mode: 'once', remaining: 1, threshold: 0, priority: 5, ...given } })).toEqual({ ok: true });
  };
  return { w, bench, items, bars, reader, env, order };
}

describe('T-1890 the deepsilver is spent by name', () => {
  it('a breastplate of any material is made of the iron farther off, and one that names deepsilver of that', () => {
    const f = forge('t1890-any', 6, 6);
    f.order({});
    f.w.until(() => f.bars('iron') < 6, 12_000);
    expect(f.bars('deepsilver')).toBe(6);
    const g = forge('t1890-named', 6, 6);
    g.order({ materialFilter: 'deepsilver' });
    g.w.until(() => g.bars('deepsilver') < 6, 12_000);
    expect(g.bars('iron')).toBe(6);
  });

  it('with nothing else the order waits, and says what would take it', () => {
    const f = forge('t1890-only', 6, 0);
    f.order({});
    const why = f.reader.isRunnable('forge_breastplate', f.bench).reason;
    expect(why).toBe(`${MATERIAL_KEPT} bar deepsilver ${KEPT_FOR_NAME}`);
    expect(workshopBlockText(f.env, why, f.reader.recipe('forge_breastplate') as RecipeRow)).toBe("Waiting: the deepsilver bar is taken only by an order that names it. Set this order's material to deepsilver to use it.");
    // A study's trial names no material, so there is nothing to set.
    expect(workshopBlockText(f.env, why, { ...f.reader.recipe('forge_breastplate') as RecipeRow, id: 'study:plate' })).toBe('Waiting: a trial never takes the deepsilver bar, and too little of anything else is in stock.');
    f.w.step(1_200);
    expect(f.bars('deepsilver')).toBe(6);
    expect(f.reader.isRunnable('forge_breastplate', f.bench, { materialFilter: 'deepsilver' } as never).runnable).toBe(true);
  });

  it('with too little of it to do with it alone, naming it would not help: the order waits for bars', () => {
    const f = forge('t1890-few', 3, 1);
    f.order({});
    const recipe = f.reader.recipe('forge_breastplate') as RecipeRow;
    const why = f.reader.isRunnable('forge_breastplate', f.bench).reason;
    expect(recipe.inputs[0]?.count).toBe(4);
    expect(why).toBe('waiting for bar');
    expect(workshopBlockText(f.env, why, recipe)).toContain('1');
    expect(workshopBlockText(f.env, why, recipe)).not.toContain('deepsilver');
  });

  it('the order says so while the hall holds some, and the list marks it', () => {
    const f = forge('t1890-words', 6, 6);
    const options = orderMaterials(f.env, f.reader.recipe('forge_breastplate') as RecipeRow);
    expect(anyMaterialText(strings, options)).toBe('any material but deepsilver');
    expect(options.filter((o) => o.id === 'deepsilver').map((o) => materialOptionText(strings, o))).toEqual(['deepsilver (6) · only by name']);
    // Add order reads as the order will.
    expect(new OrdersPanel().pickerMaterialText(f.env, f.reader.recipe('forge_breastplate') as RecipeRow)).toBe('any material but deepsilver');
    const g = forge('t1890-none', 0, 6);
    expect(anyMaterialText(strings, orderMaterials(g.env, g.reader.recipe('forge_breastplate') as RecipeRow))).toBe('any material');
  });

  it('only bars and blocks are kept so, and only where nothing is named: a hall with none keeps its filters', () => {
    const f = forge('t1890-filter', 6, 6);
    const [items, materials] = [f.w.game.registry.table('items'), f.w.game.registry.table('materials')];
    const deepsilver = materials.index('deepsilver');
    const left = (filter: Record<string, unknown>) => leaveByName(f.w.game.registry, f.items, filter) as { excludeMaterialIds?: number[] };
    const bar = { type: items.index('bar') };
    expect(left(bar).excludeMaterialIds).toEqual([deepsilver]);
    expect(left({ ...bar, materialIds: [deepsilver, materials.index('iron')] }).excludeMaterialIds).toEqual([deepsilver]);
    const named = { ...bar, materialId: deepsilver };
    expect(left(named)).toBe(named);
    f.w.spawnItem('door', 'deepsilver', f.w.index(30, 30, Z));
    const door = { type: items.index('door') };
    expect(left(door)).toBe(door);
    const g = forge('t1890-plain', 0, 6);
    expect(leaveByName(g.w.game.registry, g.items, bar)).toBe(bar);
  });

  it('a wall of any material ordered before the deepsilver came leaves it, once it is there', () => {
    const w = new TestWorld({ seed: 't1890-wall', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: w.index(20, 20, Z), orientation: 0, materialChoice: 0, priority: 5 } as never)).toMatchObject({ ok: true });
    w.step(2);
    w.spawnItem('stone_block', 'deepsilver', w.index(22, 20, Z), 4);
    w.step(60);
    w.spawnDwarf({ at: w.index(24, 20, Z), skills: { building: 8 } });
    const blocks = (material: string): number => w.readers.of<ItemsReader>('13').countMatching({ type: w.game.registry.table('items').index('stone_block'), materialId: w.game.registry.table('materials').index(material) });
    w.step(1_200);
    expect(blocks('deepsilver')).toBe(4);
    w.spawnItem('stone_block', 'granite', w.index(30, 20, Z), 1);
    const wall = (): string | undefined => (w.game.world.entities.with(C.Building) as readonly EntityId[]).map((id) => w.game.world.entities.get(id, C.Building)?.state).find((s) => s !== undefined);
    w.until(() => wall() === 'complete' || wall() === 'built' || blocks('granite') === 0, 6_000);
    expect(blocks('deepsilver')).toBe(4);
    expect(blocks('granite')).toBe(0);
  });

  it.each([3, 27, 49])('a wall that waits when the first deepsilver comes, %i ticks after the hour, leaves it and says so', (after) => {
    const w = new TestWorld({ seed: 't1890-first', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: w.index(20, 20, Z), orientation: 0, materialChoice: 0, priority: 5 } as never)).toMatchObject({ ok: true });
    w.spawnDwarf({ at: w.index(24, 20, Z), skills: { building: 8 } });
    const build = () => w.readers.of<JobsReader>('11').list().find((j) => j.key.startsWith('build:'));
    const env = { registry: w.game.registry, readers: w.readers, strings } as never;
    w.step(100 + after);
    const words = (): string => jobBlockText(env, build() as never).long;
    expect(words()).not.toContain('deepsilver');
    w.spawnItem('bar', 'deepsilver', w.index(22, 20, Z), 4);
    w.step(300);
    expect(w.readers.of<ItemsReader>('13').countMatching({ type: w.game.registry.table('items').index('bar') })).toBe(4);
    expect(build()?.blockedReason).toBe('missing_input');
    expect(words()).toMatch(/\. The deepsilver in stock is used only where you choose it by name\.$/);
  });

  it('what a workshop still wants does not count it', () => {
    const f = forge('t1890-cost', 6, 0);
    f.w.spawnItem('stone_block', 'deepsilver', f.w.index(20, 20, Z), 3);
    f.w.step(1);
    expect(inputUnits(f.w.readers, f.w.game.registry, 'stone_block')).toBe(0);
    f.w.spawnItem('stone_block', 'granite', f.w.index(21, 20, Z), 2);
    f.w.step(1);
    expect(inputUnits(f.w.readers, f.w.game.registry, 'stone_block')).toBe(2);
  });
});
