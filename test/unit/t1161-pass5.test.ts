import { describe, expect, it, vi } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { ItemChange } from '@systems/items/api';
import { sortedInsert, sortedMerge } from '@systems/items/state';
import type { Job } from '@systems/jobs/state';
import { RENOWN_PORTABLE_CAP } from '@systems/threats/constants';
import { TestWorld } from '../scenarios/test-world';

interface Board {
  readonly jobs: Map<number, Job>;
  create(key: string, spec: Record<string, unknown>): number;
  block(job: Job, reason: string): void;
  trigger(reason: string): void;
}

interface Core {
  listen(fn: (id: EntityId, change: ItemChange) => void): void;
  create(type: number, material: number, at: number | { containerId: EntityId }, count?: number): EntityId;
}

const Z = 32;

describe('T-1161 pass 5: the new day and the tick after it, deciding as before', () => {
  it('a trigger of a reason a second time in a tick reads no job, unless a job was blocked since', () => {
    const w = new TestWorld({ seed: 't1161-trigger-once', world: 'flat-test', embark: 'none' });
    const dwarf = w.spawnDwarf({ at: w.index(40, 40, Z) });
    const labors = w.game.registry.table('labors');
    const enabled = new Uint8Array((labors.size >> 3) + 1);
    for (let k = 1; k <= labors.size; k += 1) enabled[k >> 3] = (enabled[k >> 3] as number) | (1 << (k & 7));
    w.game.world.entities.add(dwarf, C.Labors, { enabled });
    const board = w.game.world.services.jobs as unknown as Board;
    const make = (k: number): Job => {
      const tile = w.index(20 + k, 30, Z);
      return board.jobs.get(board.create(`test:${k}`, { type: 'haul_to_stockpile', priority: 5, target: { kind: 'tile', ref: tile }, workTile: tile, inputs: [] })) as Job;
    };
    const [a, b] = [make(0), make(1)];
    const now = w.game.world.calendar.tick;
    board.block(a, 'missing_input');
    board.trigger('missing_input');
    expect(a.retryTick).toBe(now);

    // Nothing written since: the same trigger in the same tick reads nothing.
    const reads = vi.spyOn(board.jobs, 'get');
    board.trigger('missing_input');
    expect(reads).not.toHaveBeenCalled();
    reads.mockRestore();

    // A job blocked since (its retry put off) is reopened by the next trigger, as before.
    board.block(b, 'missing_input');
    expect(b.retryTick).toBeGreaterThan(now);
    board.trigger('missing_input');
    expect(b.retryTick).toBe(now);
    // So is a job whose retry was put off again.
    board.block(a, 'missing_input');
    board.trigger('missing_input');
    expect(a.retryTick).toBe(now);
  });

  it('portable wealth reads the same after the items outgrow the kept terms', () => {
    const w = new TestWorld({ seed: 't1161-portable-grow', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const read = (): { goods: number; food: number } => items.portableWealth(RENOWN_PORTABLE_CAP);
    for (let k = 0; k < 20; k += 1) w.spawnItem('mug', 'gold', w.index(4 + k, 12, Z), 2);
    read();
    // Thousands more items: the slots grow, and the kept terms with them.
    for (let k = 0; k < 3000; k += 1) w.spawnItem(k % 2 === 0 ? 'stone_block' : 'easy_meal', k % 2 === 0 ? 'granite' : 'meal', w.index(4 + (k % 60), 14 + Math.floor(k / 60), Z));
    const kept = read();
    // Read afresh: another cap writes every term again, and the cap back again.
    items.portableWealth(RENOWN_PORTABLE_CAP + 1);
    expect(kept).toEqual(read());
  });

  it('an item made in a container is told of once, as created, and its rot and hauling are as before', () => {
    const w = new TestWorld({ seed: 't1161-created-once', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const core = (w.game.world.scheduler.byId('13') as unknown as { core: Core }).core;
    const barrel = w.spawnItem('barrel', 'pine', w.index(10, 10, Z));
    const seen: [EntityId, ItemChange][] = [];
    core.listen((id, change) => seen.push([id, change]));
    const types = w.game.registry.table('items');
    const mats = w.game.registry.table('materials');
    const id = core.create(types.index('easy_meal'), mats.index('meal'), { containerId: barrel }, 5);
    expect(seen.filter(([x]) => x === id).map(([, c]) => c)).toEqual(['created']);
    expect(w.game.world.entities.get(id, C.Item)?.containerId).toBe(barrel);
    // The same rot record as an item put in after it was made.
    const rot = (w.game.world.scheduler.byId('13') as unknown as { rotRef: { records: Map<EntityId, { speed: number; due: number }> } }).rotRef;
    const other = core.create(types.index('easy_meal'), mats.index('meal'), w.index(12, 10, Z), 5);
    w.items.putIn(other, barrel);
    const a = rot.records.get(id);
    const b = rot.records.get(other);
    expect(a).toBeDefined();
    expect([a?.speed, a?.due]).toEqual([b?.speed, b?.due]);
  });

  it('the merge in place is the repeated sorted insert', () => {
    let seed = 7;
    const next = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let k = 0; k < 400; k += 1) {
      const list: number[] = [];
      const extra: number[] = [];
      for (let n = next(40); n > 0; n -= 1) sortedInsert(list, next(100));
      for (let n = next(20); n > 0; n -= 1) sortedInsert(extra, next(100));
      const expected = list.slice();
      for (const v of extra) sortedInsert(expected, v);
      sortedMerge(list, extra);
      expect(list).toEqual(expected);
    }
  });
});
