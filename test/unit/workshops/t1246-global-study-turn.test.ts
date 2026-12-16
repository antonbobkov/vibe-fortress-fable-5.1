/**
 * T-1246 (`12-workshops-and-professions.md` § Studies, Ordering): a global study order goes to the head
 * of a workshop of its kind once one stands, so a busy workshop's own standing orders do not hold it
 * back forever (T-1229's trace: the wood furnace's study at 50 of 60 points for three years behind the
 * carpenter's barrels and beds).
 */
import { describe, expect, it } from 'vitest';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import type { WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function world(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.studies();
  return w;
}

function built(w: TestWorld, type: string, at: number): EntityId {
  const id = w.build(type, at);
  w.step(1);
  return id;
}

/** A dwarf with carpentry and smelting, the barrels' and the wood furnace study's labors. */
function worker(w: TestWorld): EntityId {
  const dwarf = w.spawnDwarf({ at: w.index(14, 14, Z) });
  const skills = w.game.registry.table<{ id: string; labor: string }>('skills');
  for (const skill of ['carpentry', 'smelting']) {
    const labor = skills.byId(skill)?.labor as string;
    expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: dwarf, labor, on: true }).ok).toBe(true);
  }
  return dwarf;
}

const reader = (w: TestWorld): WorkshopsReader => w.readers.of<WorkshopsReader>('12');
const barrels = { recipeId: 'make_barrel', mode: 'maintain', threshold: 999 };

describe('T-1246 a global study order gets its turn', () => {
  it('a study ordered globally before its workshop stands is worked out at a workshop that always has a barrel to make', () => {
    const w = world('t1246-before');
    worker(w);
    for (let x = 15; x < 21; x += 1) w.spawnItem('log', 'oak', w.index(x, 16, Z), 10);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: 0, order: { studyId: 'ws_wood_furnace' } }).ok).toBe(true);
    expect(reader(w).study('ws_wood_furnace')?.orderedAt).toBe(0);
    const carpenter = built(w, 'carpenter', w.index(10, 10, Z));
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: carpenter, order: barrels }).ok).toBe(true);
    // The study went to the carpenter's, at the head of its orders, and no global order is left.
    expect(reader(w).study('ws_wood_furnace')?.orderedAt).toBe(carpenter);
    expect(reader(w).ordersOf(carpenter).map((o) => o.recipe < 0)).toEqual([true, false]);
    expect(reader(w).globalOrders()).toHaveLength(0);
    w.until(() => w.events('StudyCompleted').length > 0, 12_000);
    expect(reader(w).knowsWorkshop('wood_furnace')).toBe(true);
    // Then the carpenter's goes back to its barrels.
    w.until(() => w.events('ItemCrafted').length > 0, 6000);
  });

  it('a study ordered globally while a busy workshop stands goes to its head; the running barrel keeps its order', () => {
    const w = world('t1246-busy');
    worker(w);
    for (let x = 15; x < 21; x += 1) w.spawnItem('log', 'oak', w.index(x, 16, Z), 10);
    const carpenter = built(w, 'carpenter', w.index(10, 10, Z));
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: carpenter, order: barrels }).ok).toBe(true);
    w.step(2);
    const jobs = w.readers.of<JobsReader>('11');
    const barrelJob = jobs.byKey(`craft:${carpenter}:0`);
    expect(barrelJob).toBeDefined();
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: 0, order: { studyId: 'ws_wood_furnace' } }).ok).toBe(true);
    w.step(1);
    expect(reader(w).study('ws_wood_furnace')?.orderedAt).toBe(carpenter);
    expect(reader(w).ordersOf(carpenter).map((o) => o.recipe < 0)).toEqual([true, false]);
    expect(jobs.byKey(`craft:${carpenter}:0`)?.data['orderIndex']).toBe(1);
    // The barrel is made, then the study's trials come first.
    w.until(() => w.events('ItemCrafted').length > 0, 6000);
    w.until(() => w.events('StudyCompleted').length > 0, 12_000);
    expect(reader(w).ordersOf(carpenter)).toHaveLength(1);
  });

  it('stays global while no workshop of its kind stands, or the only one is suspended', () => {
    const w = world('t1246-none');
    const mason = built(w, 'mason', w.index(20, 10, Z));
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: 0, order: { studyId: 'ws_wood_furnace' } }).ok).toBe(true);
    w.step(5);
    expect(reader(w).study('ws_wood_furnace')?.orderedAt).toBe(0);
    expect(reader(w).ordersOf(mason)).toHaveLength(0);
    expect(w.game.world.applyCommand({ type: 'RemoveWorkOrder', workshopId: 0, index: 0 }).ok).toBe(true);
    const carpenter = built(w, 'carpenter', w.index(10, 10, Z));
    expect(w.game.world.applyCommand({ type: 'SuspendWorkshop', workshopId: carpenter, on: true }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: 0, order: { studyId: 'ws_wood_furnace' } }).ok).toBe(true);
    w.step(5);
    expect(reader(w).study('ws_wood_furnace')?.orderedAt).toBe(0);
    expect(w.game.world.applyCommand({ type: 'SuspendWorkshop', workshopId: carpenter, on: false }).ok).toBe(true);
    w.step(1);
    expect(reader(w).study('ws_wood_furnace')?.orderedAt).toBe(carpenter);
  });
});
