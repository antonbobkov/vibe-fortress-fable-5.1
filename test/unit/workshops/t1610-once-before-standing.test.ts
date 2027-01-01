import { describe, expect, it, vi } from 'vitest';
import { C, type WorkOrder } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { JobBoard } from '@systems/jobs';
import type { JobsReader } from '@systems/jobs/reader';
import type { WorkshopsReader } from '@systems/workshops';
import { outputFilter } from '@systems/workshops/operate';
import type { PanelContext } from '@ui/panels/context';
import { OrdersPanel } from '@ui/panels/orders';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/**
 * T-1610: in play-test 40 a hall of 60 ordered eight fine meals under "≥30 Easy meal", which its one
 * kitchen never fills, and none was cooked in three seasons (12 § Work orders, Turns).
 */
const Z = 32;

function hall(type: string, dwarves = 1, drinks = 200): { w: TestWorld; shop: number } {
  const w = new TestWorld({ seed: 't1610', world: 'flat-test', embark: 'none' });
  const shop = w.build(type, w.index(15, 15, Z));
  for (let k = 0; k < dwarves; k += 1) w.spawnDwarf({ at: w.index(18 + (k % 8), 20 + Math.floor(k / 8), Z), ageYears: 30 });
  w.spawnItem('log', 'oak', w.index(17, 18, Z), 60);
  w.spawnItem('plant_food', 'barley', w.index(13, 18, Z), 200);
  w.spawnItem('plant_food', 'dimcap', w.index(11, 18, Z), 200);
  w.spawnItem('drink', 'ale', w.index(14, 18, Z), drinks);
  w.step(1);
  return { w, shop };
}

function order(w: TestWorld, workshopId: number, o: Record<string, unknown>): void {
  expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId, order: { priority: 5, ...o } })).toEqual({ ok: true });
}

const orders = (w: TestWorld, shop: number): readonly WorkOrder[] => w.game.world.entities.get(shop, C.Workshop)?.orders ?? [];

/** The recipe the workshop is at work on. */
function atWork(w: TestWorld, shop: number): unknown {
  w.step(2);
  return w.readers.of<JobsReader>('11').get(w.game.world.entities.get(shop, C.Workshop)?.currentJobId ?? 0)?.data['recipe'];
}

describe('T-1610 a once order comes before a standing one', () => {
  it('fine meals ordered once are cooked before easy meals that are never full', () => {
    const { w, shop } = hall('kitchen');
    order(w, shop, { recipeId: 'cook_easy_meal', mode: 'maintain', threshold: 999 });
    order(w, shop, { recipeId: 'cook_fine_meal', mode: 'once', remaining: 2 });
    w.until(() => orders(w, shop).length === 1, 3 * TICKS_PER_DAY);
    expect(w.events('ItemCrafted').filter((e) => e['recipeId'] === 'cook_fine_meal')).toHaveLength(2);
    expect(atWork(w, shop)).toBe('cook_easy_meal');
  }, 120_000);

  it('a more urgent standing order that a dry hall lives by keeps its place, and the once order says since when it waits', () => {
    const { w, shop } = hall('carpenter', 7, 6);
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 999, priority: 4 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 1 });
    expect(atWork(w, shop)).toBe('make_barrel');
    const behind = w.readers.of<WorkshopsReader>('12').waitsBehind(shop, 1);
    expect(behind?.order.mode).toBe('maintain');
    // The panel says so after a day, not at once.
    const panel = new OrdersPanel();
    const ctx = { registry: w.game.registry, readers: w.readers, strings } as unknown as PanelContext;
    const status = (): { short: string; long: string } => panel.status(ctx, { kind: 'live', entry: { workshopId: shop, index: 1, order: orders(w, shop)[1] as WorkOrder } });
    expect(status().short).toBe('queued');
    w.step(TICKS_PER_DAY);
    expect(status().short).toBe('behind Barrel');
    expect(status().long).toBe('Has waited 1 day, behind ≥999 Barrel, which is not full yet. A sooner priority goes first: [p] priority.');
    // With drink in the hall and as urgent, it goes first, and its wait is over once it is at work.
    w.spawnItem('drink', 'ale', w.index(14, 18, Z), 200);
    expect(w.game.world.applyCommand({ type: 'EditWorkOrder', workshopId: shop, index: 1, patch: { priority: 4 } })).toEqual({ ok: true });
    w.until(() => orders(w, shop).length === 1, 2 * TICKS_PER_DAY);
    expect(orders(w, shop)[0]?.waitingSince).toBeUndefined();
  }, 120_000);

  it('a global once order goes before a standing order of the workshop', () => {
    const { w, shop } = hall('carpenter');
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 999 });
    order(w, 0, { recipeId: 'make_door_wood', mode: 'once', remaining: 1 });
    expect(atWork(w, shop)).toBe('make_door_wood');
  });

  it('a hall short of drink brews, and makes the barrels for it, before what it ordered once', () => {
    const { w, shop } = hall('carpenter', 7, 6);
    const still = w.build('still', w.index(30, 15, Z));
    w.spawnItem('barrel', 'oak', w.index(28, 18, Z), 1);
    w.step(1);
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 5 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 20 });
    order(w, still, { recipeId: 'brew', mode: 'maintain', threshold: 80 });
    order(w, still, { recipeId: 'distill', mode: 'once', remaining: 5 });
    expect(atWork(w, shop)).toBe('make_barrel');
    expect(atWork(w, still)).toBe('brew');
  });

  it('with drink for the week the once order goes first', () => {
    const { w, shop } = hall('carpenter', 7);
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 5 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 20 });
    expect(atWork(w, shop)).toBe('make_door_wood');
  });

  it('beds ordered once do not keep the table from a kitchen that waits for it, nor go round it past the chairs', () => {
    const { w, shop } = hall('carpenter', 2);
    order(w, shop, { recipeId: 'make_chair_wood', mode: 'maintain', threshold: 1 });
    order(w, shop, { recipeId: 'make_table_wood', mode: 'maintain', threshold: 2 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 10 });
    // No site waits: what is ordered once goes first.
    expect(atWork(w, shop)).toBe('make_door_wood');
    const site = { type: 'PlaceBuilding', buildingType: 'kitchen', origin: w.index(24, 15, Z), orientation: 0 } as const;
    expect(w.game.world.applyCommand(site)).toEqual({ ok: true });
    const made = (recipe: string): number => w.events('ItemCrafted').filter((e) => e['recipeId'] === recipe).length;
    w.until(() => made('make_table_wood') === 1, 2 * TICKS_PER_DAY);
    expect(made('make_chair_wood')).toBe(1);
    expect(made('make_door_wood')).toBeLessThanOrEqual(1);
    // The kitchen has its table: the doors go on, before the second table.
    w.until(() => made('make_door_wood') >= 3, 2 * TICKS_PER_DAY);
    expect(made('make_table_wood')).toBe(1);
  }, 120_000);

  it('a standing order for crafts, a kind and no item, does not keep its place for a planned workshop', () => {
    const { w, shop } = hall('craftdwarf', 7);
    order(w, shop, { recipeId: 'craft_bone', mode: 'maintain', threshold: 5 });
    order(w, shop, { recipeId: 'craft_shell', mode: 'once', remaining: 2 });
    const site = { type: 'PlaceBuilding', buildingType: 'kitchen', origin: w.index(24, 15, Z), orientation: 0 } as const;
    expect(w.game.world.applyCommand(site)).toEqual({ ok: true });
    w.step(TICKS_PER_DAY / 24);
    expect(orders(w, shop)).toHaveLength(2);
  });

  it('a standing order lower in the list that keeps its place is not passed by way of one above it', () => {
    const { w, shop } = hall('carpenter', 7, 6);
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 5 });
    order(w, shop, { recipeId: 'make_chair_wood', mode: 'maintain', threshold: 1 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 20 });
    expect(atWork(w, shop)).toBe('make_barrel');
    expect(w.game.world.applyCommand({ type: 'ReorderWorkOrder', workshopId: shop, from: 1, to: 0 })).toEqual({ ok: true });
    const recipes = w.game.registry.table('recipes');
    expect(orders(w, shop).map((o) => recipes.byIndex(o.recipe)?.id)).toEqual(['make_chair_wood', 'make_barrel', 'make_door_wood']);
    w.until(() => w.events('ItemCrafted').length >= 3, 3 * TICKS_PER_DAY);
    expect(w.events('ItemCrafted').map((e) => e['recipeId'])).not.toContain('make_door_wood');
  }, 120_000);

  it('a look at the orders asks once what the planned workshops wait for, and the table of materials is read once', () => {
    const { w, shop } = hall('carpenter', 2);
    for (const recipeId of ['make_chair_wood', 'make_barrel', 'make_table_wood']) order(w, shop, { recipeId, mode: 'maintain', threshold: 999 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 10 });
    const site = { type: 'PlaceBuilding', buildingType: 'kitchen', origin: w.index(24, 15, Z), orientation: 0 } as const;
    expect(w.game.world.applyCommand(site)).toEqual({ ok: true });
    const asked = vi.spyOn(w.game.world.services.jobs as JobBoard, 'byKey');
    w.readers.of<WorkshopsReader>('12').waitsBehind(shop, 3);
    expect(asked.mock.calls.filter(([key]) => String(key).startsWith('build:'))).toHaveLength(1);
    const { registry } = w.game;
    const [recipes, materials] = [registry.table<Parameters<typeof outputFilter>[1]>('recipes'), registry.table<{ id: string; meltsAtC?: number }>('materials')];
    const blocks = recipes.ids().map((id) => recipes.byId(id)!).map((recipe) => outputFilter(registry, recipe, { materialFilter: null } as unknown as WorkOrder)).filter((f) => f.excludeMaterialIds !== undefined);
    expect(blocks.length).toBeGreaterThan(1);
    expect(new Set(blocks.map((f) => f.excludeMaterialIds)).size).toBe(1);
    expect(blocks[0]!.excludeMaterialIds).toEqual(materials.ids().filter((id) => (materials.byId(id)!.meltsAtC ?? 1) <= 0).map((id) => materials.index(id)));
  });
});
