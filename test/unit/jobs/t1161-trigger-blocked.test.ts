import { describe, expect, it, vi } from 'vitest';
import { C } from '@core/components';
import type { Job } from '@systems/jobs/state';
import { TestWorld } from '../../scenarios/test-world';

interface Board {
  readonly jobs: Map<number, Job>;
  create(key: string, spec: Record<string, unknown>): number;
  block(job: Job, reason: string): void;
  cancel(id: number, reason: string): void;
  trigger(reason: string): void;
  serialize(): unknown;
  deserialize(state: unknown): void;
}

describe('T-1161 a trigger reads the blocked jobs only', () => {
  it('reopens the jobs blocked for its reason, reads no job that is not blocked, and keeps its set over a cancel and a load', () => {
    const w = new TestWorld({ seed: 't1161-trigger', world: 'flat-test', embark: 'none' });
    const z = 32;
    const dwarf = w.spawnDwarf({ at: w.index(40, 40, z) });
    const labors = w.game.registry.table('labors');
    const enabled = new Uint8Array((labors.size >> 3) + 1);
    for (let k = 1; k <= labors.size; k += 1) enabled[k >> 3] = (enabled[k >> 3] as number) | (1 << (k & 7));
    w.game.world.entities.add(dwarf, C.Labors, { enabled });
    const board = w.game.world.services.jobs as unknown as Board;
    const ids: number[] = [];
    for (let k = 0; k < 40; k += 1) {
      const tile = w.index(20 + k, 30, z);
      ids.push(board.create(`test:${k}`, { type: 'haul_to_stockpile', priority: 5, target: { kind: 'tile', ref: tile }, workTile: tile, inputs: [] }));
    }
    const job = (id: number): Job => board.jobs.get(id) as Job;
    expect(ids.every((id) => job(id).state === 'open')).toBe(true);
    const [a, b, c, d] = ids as [number, number, number, number];
    board.block(job(a), 'missing_input');
    board.block(job(b), 'missing_input');
    board.block(job(c), 'no_tool');
    board.block(job(d), 'missing_input');
    board.cancel(d, 'test');
    for (const id of [a, b, c]) job(id).retryTick = 1_000_000;

    const reads = vi.spyOn(board.jobs, 'get');
    board.trigger('missing_input');
    // Before T-1161 a trigger read every job on the board.
    expect(reads.mock.calls.length).toBeLessThanOrEqual(4);
    reads.mockRestore();
    expect([job(a).retryTick, job(b).retryTick, job(c).retryTick]).toEqual([w.game.world.calendar.tick, w.game.world.calendar.tick, 1_000_000]);

    // A load keeps the blocked jobs the trigger reads.
    job(a).retryTick = 1_000_000;
    board.deserialize(structuredClone(board.serialize()));
    board.trigger('missing_input');
    expect(job(a).retryTick).toBe(w.game.world.calendar.tick);
    board.trigger('no_tool');
    expect(job(c).retryTick).toBe(w.game.world.calendar.tick);
  });
});
