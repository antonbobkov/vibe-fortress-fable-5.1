/**
 * T-1814: an open job at a bench is kept a while for the best hand who could come, then for the next, and then it is
 * anybody's (`11` § Assignment, *A bench keeps its hand*).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { inTurn } from '@systems/jobs/hands';
import type { JobsReader } from '@systems/jobs/reader';
import { TestWorld } from '../../scenarios/test-world';

/** A mason's shop with stone, and dwarves of these levels in masonry, the best farthest from it. */
function shop(seed: string, levels: readonly number[], order: Record<string, unknown> = { recipeId: 'make_door_stone', mode: 'once', remaining: 6, priority: 5 }, doors = 0) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const bench = w.build('mason', w.index(15, 15, Z), 'granite');
  w.spawnItem('raw_stone', 'granite', w.index(12, 15, Z), 60);
  for (let k = 0; k < doors; k += 1) w.spawnItem('door', 'granite', w.index(20 + k, 20, Z));
  const folk = levels.map((level, k) => w.spawnDwarf({ at: w.index(30 - 3 * k, 15, Z), ageYears: 40, skills: { masonry: level } }));
  w.step(1);
  expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: bench, order })).toEqual({ ok: true });
  return { w, bench, folk, jobs: w.readers.of<JobsReader>('11') };
}
const makers = (w: TestWorld): unknown[] => w.events('ItemCrafted').map((e) => e['crafterId']);
const fresh = (w: TestWorld, ids: readonly EntityId[]): void => { for (const id of ids) for (const need of ['hunger', 'thirst', 'rest', 'comfort', 'social', 'joy'] as const) w.setNeed(id, need, 0); };

describe('T-1814 a bench keeps its hand', () => {
  it('asks in turn: the most experience, then whose best craft it is, then the nearest; whoever never did it is not asked', () => {
    const c = (id: number, xp: number, best = false, distance = 5) => ({ id, xp, best, distance });
    expect(inTurn([c(1, 0), c(2, 100), c(3, 100, true, 9), c(4, 100, true, 7), c(5, 260)]).map((x) => x.id)).toEqual([5, 4, 3, 2]);
  });

  it('the better mason makes every door, though the others stand nearer and idle', () => {
    const { w, folk } = shop('t1814-best', [5, 2, 2, 0]);
    w.until(() => { fresh(w, folk); return makers(w).length === 6; }, 3 * TICKS_PER_DAY);
    expect(new Set(makers(w))).toEqual(new Set([folk[0]]));
  });

  it('work does not stand still while he sleeps: the second hand is asked, and learns', () => {
    const { w, folk } = shop('t1814-asleep', [5, 2, 0, 0]);
    const best = folk[0] as EntityId;
    const rest = folk.slice(1);
    const sleep = (): void => { fresh(w, rest); w.setNeed(best, 'rest', 100); };
    w.until(() => { sleep(); return makers(w).length >= 1; }, TICKS_PER_DAY);
    expect(makers(w)[0]).toBe(folk[1]);
  });

  it('a stock that is half full waits for him through his sleep, an empty one does not', () => {
    /** Who makes the first door for a stock of six, of which there are this many, when the best has just gone to bed. */
    const first = (doors: number): unknown => {
      const { w, folk } = shop(`t1814-stock-${doors}`, [5, 2], { recipeId: 'make_door_stone', mode: 'maintain', threshold: 6, priority: 9 }, doors);
      const best = folk[0] as EntityId;
      for (let t = 0; t < 2 * TICKS_PER_DAY && makers(w).length === 0; t += 1) {
        w.step(1);
        w.setNeed(folk[1] as EntityId, 'rest', 0);
        if (t < 20) w.setNeed(best, 'rest', 100);
        else if (t === 300) w.setNeed(best, 'rest', 0);
      }
      return makers(w)[0] === best ? 'best' : 'second';
    };
    expect(first(0)).toBe('second');
    expect(first(4)).toBe('best');
  });

  it('a player who set the labors by hand is obeyed, and so is a bench given to one dwarf', () => {
    const one = shop('t1814-labor', [5, 2, 0]);
    one.w.game.world.applyCommand({ type: 'SetLabor', dwarfId: one.folk[0] as EntityId, labor: 'masonry', on: false });
    one.w.until(() => { fresh(one.w, one.folk); return makers(one.w).length === 2; }, 2 * TICKS_PER_DAY);
    expect(new Set(makers(one.w))).toEqual(new Set([one.folk[1]]));

    const two = shop('t1814-given', [5, 2, 0]);
    expect(two.w.game.world.applyCommand({ type: 'SetWorkshopWorker', workshopId: two.bench, dwarfId: two.folk[2] as EntityId })).toEqual({ ok: true });
    two.w.until(() => { fresh(two.w, two.folk); return makers(two.w).length === 2; }, 2 * TICKS_PER_DAY);
    expect(new Set(makers(two.w))).toEqual(new Set([two.folk[2]]));
  });

  it('two benches: the second goes to the second hand while the first is at work', () => {
    const { w, folk } = shop('t1814-two', [5, 2, 0]);
    const other = w.build('mason', w.index(15, 22, Z), 'granite');
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: other, order: { recipeId: 'make_door_stone', mode: 'once', remaining: 6, priority: 5 } })).toEqual({ ok: true });
    w.until(() => { fresh(w, folk); return makers(w).length === 12; }, 4 * TICKS_PER_DAY);
    const by = (id: EntityId | undefined): number => makers(w).filter((x) => x === id).length;
    expect(by(folk[0])).toBeGreaterThanOrEqual(6);
    expect(by(folk[1])).toBeGreaterThanOrEqual(4);
    expect(w.game.world.entities.get(folk[0] as EntityId, C.Skills)).toBeDefined();
  });
});
