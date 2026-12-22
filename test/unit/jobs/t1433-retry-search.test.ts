/**
 * T-1433: a blocked job's retry (`retryBlocked`, `missing_input`) searched the whole map for its input every time, though
 * the kept counts said no such item could be found (year three of p4-1: cage traps waiting for an empty cage, 5,000
 * searches in 1,000 ticks, none found). Now a retry asks the counts first, and the retries of one pass that want the
 * same input from the same region search once. The jobs decide as before.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { JobBoard } from '@systems/jobs/board';
import { dropStrandedTools } from '@systems/jobs/items-adapter';
import { TestWorld } from '../../scenarios/test-world';

/** Three cage traps, each sprung on a trollkin, and a mechanic: three re-arm jobs blocked for want of an empty cage. */
function sprungTraps(seed: string): { w: TestWorld; board: JobBoard; searches: () => number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const spots = [w.index(40, 40, Z), w.index(48, 40, Z), w.index(56, 40, Z)];
  for (const at of spots) w.build('cage_trap', at, 'iron');
  const trolls = spots.map((at) => w.spawnCreature('trollkin', at - 1, 'hostile:gloam'));
  w.step(1);
  trolls.forEach((troll, k) => w.game.world.services.movement?.teleport(troll, spots[k] as number));
  w.step(2);
  expect(w.events('CreatureCaged')).toHaveLength(3);
  w.spawnItem('easy_meal', 'dimcap', w.index(45, 45, Z), 60);
  w.spawnItem('drink', 'ale', w.index(46, 45, Z), 60);
  w.spawnDwarf({ at: w.index(44, 44, Z), ageYears: 30, skills: { mechanics: 5 } });
  w.step(300);
  const board = w.game.world.services.jobs as unknown as JobBoard;
  let n = 0;
  const items = board.items;
  const findItems = items.findItems.bind(items);
  const findUnits = items.findUnits?.bind(items);
  board.items = {
    ...items,
    findItems: (filter, count, from, allowed) => { if (filter.unoccupied === true) n += 1; return findItems(filter, count, from, allowed); },
    ...(findUnits === undefined ? {} : {
      findUnits: (filter, count, from, split, allowed) => { if (filter.unoccupied === true) n += 1; return findUnits(filter, count, from, split, allowed); },
    }),
  };
  return { w, board, searches: () => n };
}

/** The blocked re-arm jobs, all due now, retried in one pass. */
function retryRearms(board: JobBoard): number[] {
  const rearms = [...board.jobs.values()].filter((j) => j.state === 'blocked' && j.blockedReason === 'missing_input'
    && j.inputs.some((i) => (i.filter as { unoccupied?: boolean }).unoccupied === true));
  for (const job of rearms) job.retryTick = 0;
  board.retryBlocked();
  return rearms.map((j) => j.id);
}

describe('T-1433 a blocked job retries without a search that cannot find its input', () => {
  it('no empty cage anywhere: three re-arm retries search nothing and stay blocked', () => {
    const { board, searches } = sprungTraps('t1433-no-cage');
    const ids = retryRearms(board);
    expect(ids).toHaveLength(3);
    expect(searches()).toBe(0);
    for (const id of ids) expect(board.jobs.get(id)?.blockedReason).toBe('missing_input');
  }, 120_000);

  it('an empty cage no worker reaches: the three retries of one pass search once, and stay blocked', () => {
    const { w, board, searches } = sprungTraps('t1433-sealed-cage');
    // In the rock below the floor: no walker's label.
    const sealed: EntityId = w.spawnItem('cage', 'iron', w.index(20, 20, Z - 3));
    expect(w.game.world.readers.pathing.labelOf(w.index(20, 20, Z - 3), 'walker')).toBe(0);
    expect(sealed).toBeGreaterThan(0);
    const ids = retryRearms(board);
    expect(ids).toHaveLength(3);
    expect(searches()).toBe(1);
    for (const id of ids) expect(board.jobs.get(id)?.blockedReason).toBe('missing_input');
    // The next pass searches again: nothing is kept past it.
    retryRearms(board);
    expect(searches()).toBe(2);
  }, 120_000);

  it('an empty cage within reach: the retry finds it and the job opens', () => {
    const { w, board, searches } = sprungTraps('t1433-spare-cage');
    w.spawnItem('cage', 'iron', w.index(42, 42, Z));
    const ids = retryRearms(board);
    expect(searches()).toBe(1);
    expect(ids.filter((id) => board.jobs.get(id)?.state === 'open')).toHaveLength(3);
  }, 120_000);
});

describe('T-1433 the stranded-tool check reads only the carriers of picks and axes', () => {
  it('no worker carries a pick or axe: no carried items are read; a stray pick is still dropped', () => {
    const w = new TestWorld({ seed: 't1433-stranded', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const dwarves = [0, 1, 2, 3].map((k) => w.spawnDwarf({ at: w.index(10 + k, 10, Z), ageYears: 30 }));
    w.spawnItem('pick', 'iron', w.index(20, 20, Z));
    w.step(1);
    const board = w.game.world.services.jobs as unknown as JobBoard;
    const items = w.readers.of<ItemsReader>('13');
    const events: { type: string }[] = [];
    const readers = { has: (id: string) => w.readers.has(id), of: <T>(id: string): T => (id === '13' ? { ...items, carriedItems: (c: EntityId) => { reads += 1; return items.carriedItems(c); } } : w.readers.of(id)) as T };
    let reads = 0;
    const ctx = { world: w.game.world, readers, registry: w.game.registry, emit: (e: { type: string }) => events.push(e) } as unknown as TickContext;
    dropStrandedTools(board, ctx);
    expect(reads).toBe(0);
    // A pick the worker carries but does not hold as its tool is put down, as before.
    const pick = w.spawnItem('pick', 'iron', w.index(11, 10, Z));
    w.game.world.services.items?.attachToCarrier(pick, dwarves[1] as EntityId);
    dropStrandedTools(board, ctx);
    expect(reads).toBe(1);
    expect(events.filter((e) => e.type === 'ToolDropped')).toHaveLength(1);
    expect(items.get(pick)?.carriedBy).toBe(0);
  });
});
