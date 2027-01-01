import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, type WorkOrder } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { JobsReader } from '@systems/jobs/reader';
import type { WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';
import { G, hallOverCavern, TOP } from '../threats/hall-over-cavern';

/**
 * T-1934: in play-test 74 eight fine meals at priority 2 waited 13 days in the one kitchen behind the
 * research of leatherworks at priority 5, and the feast had none (12 § Work orders, Turns).
 */
const Z = 32;

function hall(type: string, dwarves = 1, drinks = 200): { w: TestWorld; shop: number } {
  const w = new TestWorld({ seed: 't1934', world: 'flat-test', embark: 'none' });
  const shop = w.build(type, w.index(15, 15, Z));
  for (let k = 0; k < dwarves; k += 1) w.spawnDwarf({ at: w.index(18 + (k % 8), 20 + Math.floor(k / 8), Z), ageYears: 30 });
  w.spawnItem('log', 'oak', w.index(17, 18, Z), 200);
  w.spawnItem('plant_food', 'dimcap', w.index(11, 18, Z), 200);
  w.spawnItem('drink', 'ale', w.index(14, 18, Z), drinks);
  w.step(1);
  return { w, shop };
}

function order(w: TestWorld, workshopId: number, o: Record<string, unknown>): void {
  expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId, order: o })).toEqual({ ok: true });
}
const edit = (w: TestWorld, workshopId: number, index: number, patch: Record<string, unknown>): void => {
  expect(w.game.world.applyCommand({ type: 'EditWorkOrder', workshopId, index, patch })).toEqual({ ok: true });
};
const orders = (w: TestWorld, shop: number): readonly WorkOrder[] => w.game.world.entities.get(shop, C.Workshop)?.orders ?? [];
const atWork = (w: TestWorld, shop: number): unknown => {
  w.step(2);
  return w.readers.of<JobsReader>('11').get(w.game.world.entities.get(shop, C.Workshop)?.currentJobId ?? 0)?.data['recipe'];
};
const made = (w: TestWorld): unknown[] => w.events('ItemCrafted').map((e) => e['recipeId']);
/** The next `n` things made. */
function next(w: TestWorld, n: number): unknown[] {
  const from = made(w).length;
  w.until(() => made(w).length >= from + n, 6 * TICKS_PER_DAY);
  return made(w).slice(from, from + n);
}

describe('T-1934 an order of a sooner priority goes first', () => {
  it('a once order raised above another is the next the workshop starts', () => {
    const { w, shop } = hall('carpenter');
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 20 });
    order(w, shop, { recipeId: 'make_barrel', mode: 'once', remaining: 2 });
    expect(atWork(w, shop)).toBe('make_door_wood');
    edit(w, shop, 1, { priority: 2 });
    expect(next(w, 4)).toEqual(['make_door_wood', 'make_barrel', 'make_barrel', 'make_door_wood']);
  }, 120_000);

  it('fine meals raised above a research go first, and the research goes on after them', () => {
    const { w, shop } = hall('kitchen');
    w.studies();
    const study = w.game.registry.table<{ id: string; at: string; after?: string }>('studies');
    const studyId = study.ids().find((id) => study.byId(id)?.at === 'kitchen' && study.byId(id)?.after === undefined)!;
    order(w, 0, { studyId });
    w.step(1);
    order(w, shop, { recipeId: 'cook_easy_meal', mode: 'once', remaining: 2, priority: 2 });
    expect(orders(w, shop).map((o) => o.recipe < 0)).toEqual([true, false]);
    expect(w.readers.of<WorkshopsReader>('12').waitsBehind(shop, 1)).toBeNull();
    w.until(() => made(w).length === 2, 3 * TICKS_PER_DAY);
    expect(w.events('StudyAdvanced').length).toBeLessThanOrEqual(1);
  }, 120_000);

  it('a global order of a sooner priority goes before the workshop\'s own', () => {
    const { w, shop } = hall('carpenter');
    order(w, shop, { recipeId: 'make_barrel', mode: 'once', remaining: 20 });
    order(w, 0, { recipeId: 'make_door_wood', mode: 'once', remaining: 1, priority: 4 });
    expect(atWork(w, shop)).toBe('make_door_wood');
  });

  it('orders of one priority keep their turns, and nothing is written down for them', () => {
    const { w, shop } = hall('carpenter');
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 999 });
    order(w, shop, { recipeId: 'make_chair_wood', mode: 'maintain', threshold: 999 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 1 });
    expect(next(w, 4)).toEqual(['make_door_wood', 'make_barrel', 'make_barrel', 'make_barrel']);
    expect(orders(w, shop).some((o) => 'hadTurn' in o)).toBe(false);
  }, 120_000);

  it('a standing order of a sooner priority that is never full lets one other order through after each turn', () => {
    const { w, shop } = hall('carpenter');
    order(w, shop, { recipeId: 'make_chair_wood', mode: 'maintain', threshold: 999 });
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 999, priority: 3 });
    expect(next(w, 5)).toEqual(['make_barrel', 'make_chair_wood', 'make_barrel', 'make_chair_wood', 'make_barrel']);
    // The mark is saved: a load plays on as the unbroken game.
    w.until(() => orders(w, shop)[1]?.hadTurn === true, TICKS_PER_DAY);
    const loaded = roundTrip(w.game).game;
    w.step(TICKS_PER_DAY);
    loaded.step(TICKS_PER_DAY);
    expect(loaded.hash()).toBe(w.hash());
    // Alone again, it lets nobody through, and the mark goes with its next start.
    edit(w, shop, 0, { priority: 3 });
    next(w, 2);
    expect(orders(w, shop).some((o) => o.hadTurn === true)).toBe(false);
  }, 120_000);

  it('three standing orders of three priorities all come up, the sooner the more often', () => {
    const { w, shop } = hall('carpenter');
    order(w, shop, { recipeId: 'make_chair_wood', mode: 'maintain', threshold: 999, priority: 6 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'maintain', threshold: 999, priority: 5 });
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 999, priority: 4 });
    const count = next(w, 8).reduce<Record<string, number>>((n, id) => ({ ...n, [String(id)]: (n[String(id)] ?? 0) + 1 }), {});
    expect(count).toEqual({ make_barrel: 4, make_door_wood: 2, make_chair_wood: 2 });
  }, 120_000);

  it('a dry hall makes its barrels, whatever priority the doors have', () => {
    const { w, shop } = hall('carpenter', 7, 6);
    order(w, shop, { recipeId: 'make_barrel', mode: 'maintain', threshold: 999 });
    order(w, shop, { recipeId: 'make_door_wood', mode: 'once', remaining: 20, priority: 1 });
    expect(atWork(w, shop)).toBe('make_barrel');
    // Nor do they come through between two barrels of a sooner priority.
    edit(w, shop, 0, { priority: 4 });
    edit(w, shop, 1, { priority: 5 });
    expect(next(w, 3)).toEqual(['make_barrel', 'make_barrel', 'make_barrel']);
  }, 120_000);

  it('an order whose wood lies in a cavern that is kept out of does not hold up the less urgent ones', () => {
    const { w, beast } = hallOverCavern();
    w.digRoom(20, 4, TOP, 6, 7);
    for (let y = 3; y < 12; y += 1) for (let x = 19; x < 27; x += 1) w.discover(w.index(x, y, TOP));
    const shop = w.build('carpenter', w.index(22, 6, TOP));
    w.spawnDwarf({ at: w.index(8, 12, TOP), ageYears: 30 });
    w.spawnItem('log', 'oak', w.index(40, 12, G), 5);
    w.spawnItem('log', 'pine', w.index(8, 13, TOP), 5);
    w.step(1);
    beast(57, 1, true);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'KeepOutOfCavern', cavern: 1, on: true } as never)).toMatchObject({ ok: true });
    order(w, shop, { recipeId: 'make_chair_wood', remaining: 2, materialFilter: 'pine' });
    order(w, shop, { recipeId: 'make_barrel', remaining: 2, priority: 2, materialFilter: 'oak' });
    w.step(200);
    w.until(() => made(w).length === 2, 3 * TICKS_PER_DAY);
    expect(made(w)).toEqual(['make_chair_wood', 'make_chair_wood']);
    expect(orders(w, shop)).toHaveLength(1);
  }, 120_000);
});
