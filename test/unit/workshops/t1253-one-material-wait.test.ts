/**
 * T-1253: a loom with "≥2 Spin coarse thread" and "≥14 Weave cloth", and one nettle, one wool and one
 * flax thread in stock, made nothing for a season (play-test 16, finding 1): the spin order counted
 * three thread and stood stocked, and the weave order, which takes 2 thread of one material, waited.
 * A keep order at its level now still makes more while another order waits on its output for want of
 * one material, until one material of its stock has as many as that input takes (12 § Work orders).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { WorkshopsSystem } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';

const z = FLAT_TEST_SURFACE_Z;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** The operator's waiting reason for the workshop's order of the recipe. */
function problem(w: TestWorld, workshop: EntityId, recipe: string): string | null {
  const operator = (w.game.world.scheduler.byId('12') as WorkshopsSystem).operator;
  const index = w.game.registry.table('recipes').index(recipe);
  const order = operator.workshop(workshop)?.orders.find((o) => o.recipe === index);
  if (order === undefined) throw new Error(`no ${recipe} order`);
  return operator.problem(order, workshop);
}

function keep(w: TestWorld, workshop: EntityId, recipeId: string, threshold: number): void {
  expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: workshop, order: { recipeId, mode: 'maintain', threshold, priority: 5 } })).toMatchObject({ ok: true });
}

/** A loom keeping 2 thread and 14 cloth, with one nettle, one wool and one flax thread. */
function mixedLoom(seed: string): { w: TestWorld; loom: EntityId } {
  const w = world(seed);
  const loom = w.build('loom', w.index(10, 10, z), 'granite');
  w.step(1);
  keep(w, loom, 'spin_coarse_thread', 2);
  keep(w, loom, 'weave_cloth', 14);
  w.spawnItem('thread', 'nettle_thread', w.index(14, 12, z), 1);
  w.spawnItem('thread', 'wool_thread', w.index(15, 12, z), 1);
  w.spawnItem('thread', 'flax_thread', w.index(16, 12, z), 1);
  return { w, loom };
}

describe('T-1253 a keep order feeds an order waiting for one material', () => {
  it('three thread of three materials: the weave waits, and the spin order is not stocked but spins', () => {
    const { w, loom } = mixedLoom('t1253-mixed');
    expect(problem(w, loom, 'weave_cloth')).toBe('waiting for thread');
    // No fiber yet: past its level, the spin order waits for its own input.
    expect(problem(w, loom, 'spin_coarse_thread')).toBe('waiting for fiber|reed');
    w.spawnItem('fiber', 'nettle_fiber', w.index(17, 12, z), 2);
    expect(problem(w, loom, 'spin_coarse_thread')).toBeNull();
  });

  it('a second thread of one material: the weave can run and the spin order is stocked again', () => {
    const { w, loom } = mixedLoom('t1253-two-nettle');
    w.spawnItem('fiber', 'nettle_fiber', w.index(17, 12, z), 2);
    w.spawnItem('thread', 'nettle_thread', w.index(18, 12, z), 1);
    expect(problem(w, loom, 'weave_cloth')).toBeNull();
    expect(problem(w, loom, 'spin_coarse_thread')).toBe('stocked');
  });

  it('with no order waiting on thread the keep-level counts every material, as before', () => {
    const w = world('t1253-alone');
    const loom = w.build('loom', w.index(10, 10, z), 'granite');
    w.step(1);
  w.step(1);
    keep(w, loom, 'spin_coarse_thread', 2);
    w.spawnItem('thread', 'nettle_thread', w.index(14, 12, z), 1);
    w.spawnItem('thread', 'wool_thread', w.index(15, 12, z), 1);
    w.spawnItem('fiber', 'nettle_fiber', w.index(17, 12, z), 2);
    expect(problem(w, loom, 'spin_coarse_thread')).toBe('stocked');
  });

  it('a keep-level above what the weave takes of one material is a stock for itself: it stops at its level', () => {
    const w = world('t1253-higher');
    const loom = w.build('loom', w.index(10, 10, z), 'granite');
    w.step(1);
    keep(w, loom, 'spin_coarse_thread', 3);
    keep(w, loom, 'weave_cloth', 14);
    w.spawnItem('thread', 'nettle_thread', w.index(14, 12, z), 1);
    w.spawnItem('thread', 'wool_thread', w.index(15, 12, z), 1);
    w.spawnItem('thread', 'flax_thread', w.index(16, 12, z), 1);
    w.spawnItem('fiber', 'nettle_fiber', w.index(17, 12, z), 2);
    expect(problem(w, loom, 'weave_cloth')).toBe('waiting for thread');
    expect(problem(w, loom, 'spin_coarse_thread')).toBe('stocked');
  });

  it('a weave order at a suspended loom waits for nothing: the spin order at another loom is stocked', () => {
    const w = world('t1253-suspended');
    const spinner = w.build('loom', w.index(10, 10, z), 'granite');
    const weaver = w.build('loom', w.index(10, 16, z), 'granite');
    w.step(1);
    keep(w, spinner, 'spin_coarse_thread', 2);
    keep(w, weaver, 'weave_cloth', 14);
    w.spawnItem('thread', 'nettle_thread', w.index(14, 12, z), 1);
    w.spawnItem('thread', 'wool_thread', w.index(15, 12, z), 1);
    w.spawnItem('fiber', 'nettle_fiber', w.index(17, 12, z), 2);
    expect(problem(w, spinner, 'spin_coarse_thread')).toBeNull();
    expect(w.game.world.applyCommand({ type: 'SuspendWorkshop', workshopId: weaver, on: true })).toMatchObject({ ok: true });
    expect(problem(w, spinner, 'spin_coarse_thread')).toBe('stocked');
  });

  it('the loom plays it out: it spins nettle past its level, then weaves nettle cloth', () => {
    const { w, loom } = mixedLoom('t1253-plays');
    w.spawnDwarf({ at: w.index(12, 12, z), skills: { weaving: 5 } });
    w.spawnItem('fiber', 'nettle_fiber', w.index(17, 12, z), 2);
    const items = w.readers.of<ItemsReader>('13');
    const cloth = w.game.registry.table('items').index('cloth');
    const nettleCloth = w.game.registry.table('materials').index('nettle_cloth');
    for (let k = 0; k < 40 && items.countAvailable({ type: cloth }) === 0; k += 1) w.step(500);
    expect(items.countAvailable({ type: cloth, materialId: nettleCloth })).toBe(1);
    // The nettle pair went into the cloth: wool and flax are left, one each, and nothing more to spin.
    expect(problem(w, loom, 'spin_coarse_thread')).toBe('waiting for fiber|reed');
  });
});
