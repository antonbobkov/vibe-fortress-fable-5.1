/**
 * T-1369: an item that a system destroys while it handles an event (13 melts an item on `ItemMelted`,
 * destroys escaped loot on `ThiefEscaped`) emitted its `ItemDestroyed` in the dispatch, so 11 heard of it
 * a tick later, and for that tick every job that listed the item held a dead id. 11 lets the item go in
 * the call that destroys it (`jobs.itemDestroyed`, 11 § Job steps): no job lists a dead item at the end
 * of any tick.
 */
import { describe, expect, it } from 'vitest';
import type { ItemsReader } from '@systems/items';
import type { JobsSystem } from '@systems/jobs';
import { checkInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

/** A craftdwarf's open job with its stone delivered and kept, its worker gone from it. */
function setup() {
  const w = new TestWorld({ seed: 't1369-melted-craft-input', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const shop = w.build('craftdwarf', w.index(12, 12, 32));
  const dwarf = w.spawnDwarf({ at: w.index(16, 16, 32) });
  const stone = w.spawnItem('raw_stone', 'granite', w.index(18, 16, 32));
  w.step(1);
  expect(world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'craft_stone', remaining: 1, mode: 'once' } })).toEqual({ ok: true });
  const board = (world.scheduler.byId('11') as JobsSystem).board;
  const jobAt = () => [...board.jobs.values()].find((job) => job.target.ref === shop);
  w.until(() => jobAt()?.inputs[0]?.delivered.includes(stone) === true, 3000);
  const job = jobAt()!;
  board.interrupt(dwarf, true);
  w.setLabor(dwarf, 'crafts', false);
  const items = w.readers.of<ItemsReader>('13');
  expect(items.get(stone)?.reservedBy, 'a delivered workshop input stays the job\'s').toBe(job.id);
  return { w, board, job, jobAt, items, dwarf, stone };
}

const jobFindings = (w: TestWorld) => checkInvariants(w.game).filter((f) => f.inv.startsWith('job.'));

describe('T-1369 a job lets go of an item destroyed in the dispatch in the same tick', () => {
  it('an open craft job\'s delivered input melted in a dispatch leaves no job.* finding on that tick', () => {
    const { w, job, stone } = setup();
    expect(jobFindings(w)).toEqual([]);
    // 05's `ItemMelted` is dispatched in this step; 13 destroys the stone while it handles it.
    w.game.world.emit({ type: 'ItemMelted', id: stone, tile: w.index(12, 12, 32) });
    w.step(1);
    expect(w.game.world.entities.alive(stone)).toBe(false);
    expect(w.events('ItemDestroyed').filter((e) => e['id'] === stone), 'queued for the next dispatch').toHaveLength(0);
    expect(job.inputs[0]!.delivered, 'no longer delivered').toEqual([]);
    expect(job.inputs[0]!.reserved, 'nor reserved').toEqual([]);
    expect(jobFindings(w), 'the tick the stone ends').toEqual([]);
    // The next tick's dispatch brings `ItemDestroyed`, which finds nothing left to let go.
    w.step(1);
    expect(w.events('ItemDestroyed').filter((e) => e['id'] === stone)).toHaveLength(1);
    expect(jobFindings(w)).toEqual([]);
  });

  it('the crafter back at work fetches another stone and makes the craft with it', () => {
    const { w, jobAt, dwarf, stone } = setup();
    w.game.world.emit({ type: 'ItemMelted', id: stone, tile: w.index(12, 12, 32) });
    w.step(1);
    const other = w.spawnItem('raw_stone', 'granite', w.index(20, 16, 32));
    w.setLabor(dwarf, 'crafts', true);
    w.until(() => jobAt() === undefined, 3000);
    expect(w.game.world.entities.alive(other), 'the job used the other stone').toBe(false);
  });
});
