/**
 * T-1252: the hourly plot scan counts a seed reserved for a `plant` job once (07 § Farm plots).
 * `items.countAvailable` leaves out reserved seeds, so only the `plant` jobs whose seed is not reserved yet
 * (no farmer has claimed them) take a seed off the count. Before, a claimed job's seed was taken off twice:
 * a plot of 21 tiles with 15 jobs claimed and 10 new seeds counted 10 − 15 < 0 and made no job for its
 * other 6 tiles while the 10 seeds lay in the stockpile.
 *
 * A `plant` job reserves the whole stack it fetches and sows one seed of it (the rest lies on its tile for the
 * next): the scan counts the rest of a held stack back.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { Job, JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

/** A plot of 7 × 3 = 21 surface tiles sown with flax this season; the seeds are placed by the caller, far to the west. */
function plot(): TestWorld {
  const w = new TestWorld({ seed: 't1252-seeds', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const tiles: number[] = [];
  for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 7; dx += 1) tiles.push(w.index(40 + dx, 30 + dy, z));
  const zoneId = w.zone('farm_plot', tiles);
  expect(w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId, season: w.readers.calendar.season, speciesId: 'flax' }).ok).toBe(true);
  return w;
}

function plantJobs(w: TestWorld): Readonly<Job>[] {
  return w.readers.of<JobsReader>('11').list().filter((j) => j.key.startsWith('plant:'));
}

const claimed = (j: Readonly<Job>): boolean => (j.inputs[0]?.reserved.length ?? 0) > 0;

/** Fifteen farmers by the seeds. */
function farmers(w: TestWorld): void {
  for (let i = 0; i < 15; i += 1) w.spawnDwarf({ at: w.index(4 + (i % 3), 26 + Math.floor(i / 3), z), skills: { farming: 5 } });
}

function seedUnits(w: TestWorld): { units: number; reserved: number; stacks: number } {
  const seed = w.game.registry.table('items').index('seed');
  let units = 0;
  let reserved = 0;
  let stacks = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item);
    if (it === undefined || it.type !== seed) continue;
    units += it.count;
    stacks += 1;
    if (it.reservedBy !== 0) reserved += it.count;
  }
  return { units, reserved, stacks };
}

describe('T-1252 the plot scan counts a reserved seed once', () => {
  it('15 jobs claimed, then 10 more seeds: the next scan plants the 6 tiles left', () => {
    const w = plot();
    // Fifteen single seeds, one to a tile, so that this case does not lean on the stack's split.
    for (let i = 0; i < 15; i += 1) w.spawnItem('seed', 'flax', w.index(2 + (i % 5) * 2, 32 + Math.floor(i / 5) * 2, z), 1);
    w.step(TICKS_PER_HOUR + 1);
    expect(plantJobs(w)).toHaveLength(15);
    expect(w.events('PlotNeedsSeeds')[0]).toMatchObject({ planting: 15, waiting: 6 });
    farmers(w);
    w.until((t) => plantJobs(t).filter(claimed).length === 15, 2 * TICKS_PER_HOUR);
    // Ten more seeds come in, by the plot; the next hourly scan makes the jobs for the 6 tiles.
    w.spawnItem('seed', 'flax', w.index(40, 34, z), 10);
    w.until((t) => plantJobs(t).length + t.plants.cropAtTile.size > 15, TICKS_PER_HOUR + 1);
    expect(w.plants.cropAtTile.size, 'none of the fifteen planted yet').toBe(0);
    expect(plantJobs(w).filter(claimed), 'the first fifteen are on their way').toHaveLength(15);
    expect(plantJobs(w)).toHaveLength(21);
  });

  it('a stack of 15 seeds held by one job: the rest of the stack is counted, and 10 more seeds plant the 6 tiles left', () => {
    const w = plot();
    w.spawnItem('seed', 'flax', w.index(5, 30, z), 15);
    w.step(TICKS_PER_HOUR + 1);
    expect(plantJobs(w)).toHaveLength(15);
    // One farmer claims a job: it reserves the whole stack, carries it to its tile and sows one seed of it.
    w.spawnDwarf({ at: w.index(4, 30, z), skills: { farming: 5 } });
    w.until((t) => plantJobs(t).some(claimed), 2 * TICKS_PER_HOUR);
    expect(seedUnits(w)).toEqual({ units: 15, reserved: 15, stacks: 1 });
    // A scan with the stack held makes no job beyond the 15 seeds.
    const scans = w.tick;
    w.step(TICKS_PER_HOUR);
    expect(w.plants.cropAtTile.size, 'none planted yet').toBe(0);
    expect(w.tick - scans).toBe(TICKS_PER_HOUR);
    expect(plantJobs(w)).toHaveLength(15);
    // Ten more seeds come in, by the plot; the next scan makes the jobs for the 6 tiles.
    w.spawnItem('seed', 'flax', w.index(40, 34, z), 10);
    w.until((t) => plantJobs(t).length + t.plants.cropAtTile.size > 15, TICKS_PER_HOUR + 1);
    expect(w.plants.cropAtTile.size, 'still none planted').toBe(0);
    expect(plantJobs(w)).toHaveLength(21);
  });

  it('no farmer: a job not yet claimed still promises its seed, and the plot gets no more jobs than seeds', () => {
    const w = plot();
    w.spawnItem('seed', 'flax', w.index(5, 30, z), 15);
    w.step(4 * TICKS_PER_HOUR);
    expect(plantJobs(w)).toHaveLength(15);
    expect(plantJobs(w).filter(claimed)).toHaveLength(0);
  });
});
