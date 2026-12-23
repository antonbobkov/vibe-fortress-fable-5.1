/**
 * T-1467: under the `hearth` alert, the civilians sheltering in one hearth hall share the list of jobs
 * their urgent check reads (11 `hasUrgent`): a job whose anchor lies far from the hall is not read at all,
 * and a job made, or an anchor moved, after the list was kept is read.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { PRIORITY_MAX } from '@core/constants';
import type { TileIndex } from '@core/types';
import type { JobBoard, JobsReader } from '@systems/jobs';
import type { Job } from '@systems/jobs/state';
import { TestWorld } from '../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 7;

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.digRoom(14, 14, Z, 34, 14);
  for (let y = 14; y < 28; y += 1) for (let x = 14; x < 48; x += 1) w.discover(w.index(x, y, Z));
  w.build('hearth', w.index(20, 20, Z), 'granite');
  const tiles: TileIndex[] = [];
  for (let y = 17; y < 24; y += 1) for (let x = 17; x < 24; x += 1) tiles.push(w.index(x, y, Z));
  w.zone('hearth_hall', tiles);
  const a = w.spawnDwarf({ at: w.index(19, 19, Z) });
  const b = w.spawnDwarf({ at: w.index(21, 21, Z) });
  for (const d of [a, b]) w.setLabor(d, 'mining', true);
  w.spawnItem('pick', 'iron', w.index(19, 19, Z), 1, 1);
  expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
  w.step(20);
  // Digs at the chamber's far end, well outside the hall.
  w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority: 4, tiles: [w.index(48, 20, Z), w.index(48, 22, Z), w.index(48, 24, Z)] });
  w.step(2);
  const board = w.game.world.services.jobs as JobBoard;
  const far = board.ids.filter((id) => board.jobs.get(id)?.state === 'open' && board.jobs.get(id)?.type === board.registry.table('jobTypes').index('dig'));
  expect(far.length).toBe(3);
  return { w, a, b, board, far };
}

type Spied = { mayBeWorkedInside(job: Job, inside: unknown): boolean };

describe('T-1467 the sheltering civilians of one hall share the jobs their urgent check reads', () => {
  it('reads no job far from the hall for the second civilian, and finds none urgent', () => {
    const { w, a, b, board, far } = hall('t1467-far');
    const jobs = w.readers.of<JobsReader>('11');
    expect(jobs.hasUrgent(a, PRIORITY_MAX)).toBe(false);
    const read = vi.spyOn(board as unknown as Spied, 'mayBeWorkedInside');
    expect(jobs.hasUrgent(b, PRIORITY_MAX)).toBe(false);
    expect(read.mock.calls.filter(([job]) => far.includes(job.id))).toEqual([]);
    read.mockRestore();
  });

  it('reads a job whose anchor moved into the hall after the list was kept', () => {
    const { w, a, b, board, far } = hall('t1467-moved');
    const jobs = w.readers.of<JobsReader>('11');
    expect(jobs.hasUrgent(a, PRIORITY_MAX)).toBe(false);
    board.moveAnchor(board.jobs.get(far[0]!)!, w.index(20, 21, Z));
    const read = vi.spyOn(board as unknown as Spied, 'mayBeWorkedInside');
    jobs.hasUrgent(b, PRIORITY_MAX);
    expect(read.mock.calls.map(([job]) => job.id)).toContain(far[0]);
    read.mockRestore();
  });

  it('finds a job made inside the hall after the list was kept', () => {
    const { w, a, b } = hall('t1467-made');
    const jobs = w.readers.of<JobsReader>('11');
    expect(jobs.hasUrgent(a, PRIORITY_MAX)).toBe(false);
    // A wall placed inside the hall with its block beside it: a construction done wholly inside the shelter.
    w.spawnItem('stone_block', 'granite', w.index(18, 21, Z));
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: w.index(18, 19, Z), orientation: 0, materialChoice: 0, priority: 4 }).ok).toBe(true);
    // Its job is made at 14's next tick.
    w.step(1);
    expect(jobs.hasUrgent(b, PRIORITY_MAX)).toBe(true);
  });
});
