/**
 * The wider hall's review, `07-plants-and-farming.md`: what is sown where the seasons are not a plain year's, and a harvest
 * the player takes back.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { Designation } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { JobBoard } from '@systems/jobs/board';
import type { JobsReader } from '@systems/jobs';
import type { WeatherReader } from '@systems/weather';
import { TestWorld } from '../../scenarios/test-world';

const apply = (w: TestWorld, cmd: Record<string, unknown>): boolean => w.game.world.applyCommand(cmd as unknown as Command).ok;
const jobs = (w: TestWorld): JobsReader => w.readers.of<JobsReader>('11');
function farm(seed: string, crop: string, options: Record<string, unknown> = {}): { w: TestWorld; plot: number; tiles: TileIndex[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', ...options });
  const tiles = [0, 1, 2, 3, 4, 5].map((k) => w.index(20 + (k % 3), 20 + Math.floor(k / 3), Z));
  const plot = w.zone('farm_plot', tiles);
  expect(apply(w, { type: 'SetPlotCrop', zoneId: plot, season: w.game.world.calendar.season, speciesId: crop })).toBe(true);
  w.spawnItem('seed', crop, w.index(30, 30, Z), 20);
  return { w, plot, tiles };
}

describe('sowing where the seasons are the region\'s own', () => {
  it('under a frostmarrow nothing is sown in a spring that grows nothing; its seed is kept', () => {
    const plain = farm('wider-spring', 'barley', { spec: { ...FLAT_TEST_SPEC, traits: [] } });
    plain.w.step(TICKS_PER_HOUR + 1);
    expect(jobs(plain.w).byKey(`plant:${plain.tiles[0]}`)).toBeDefined();
    const cold = farm('wider-spring', 'barley', { spec: { ...FLAT_TEST_SPEC, traits: ['frostmarrow'] } });
    const weather = cold.w.readers.of<WeatherReader>('06');
    expect([0, 1, 2, 3].map((s) => weather.seasonGrowth(s))).toEqual([0, 80, 0, 0]);
    cold.w.step(TICKS_PER_HOUR + 1);
    expect(jobs(cold.w).byKey(`plant:${cold.tiles[0]}`)).toBeUndefined();
  });
});

describe('a harvest the player takes back', () => {
  const setup = (seed: string) => {
    const f = farm(seed, 'turnip');
    // Ripe, with nobody to take it up.
    for (const t of f.tiles) { const id = f.w.plantCrop(t, 'turnip', 3); f.w.game.world.entities.add(id, C.Crop, { ...f.w.game.world.entities.get(id, C.Crop)!, growth: 1e9 }); }
    apply(f.w, { type: 'SetStandingOrder', name: 'autoHarvest', on: false });
    expect(apply(f.w, { type: 'DesignateHarvest', tiles: f.tiles })).toBe(true);
    f.w.until(() => jobs(f.w).byKey(`harvest:${f.tiles[0]}`) !== undefined, 200);
    return f;
  };

  it('cancelled in the job list, it does not come back', () => {
    const { w, tiles } = setup('wider-harvest-cancel');
    const board = w.game.world.services.jobs as unknown as JobBoard;
    expect(apply(w, { type: 'CancelJob', jobId: board.byKey(`harvest:${tiles[0]}`)!.id })).toBe(true);
    w.step(3 * TICKS_PER_HOUR);
    expect(jobs(w).byKey(`harvest:${tiles[0]}`)).toBeUndefined();
    expect(w.map.designationAt(tiles[0]!)).toBe(Designation.None);
    expect(jobs(w).byKey(`harvest:${tiles[1]}`)).toBeDefined();
  });

  it('its mark taken off, the job goes too', () => {
    const { w, tiles } = setup('wider-harvest-undo');
    expect(apply(w, { type: 'UndoDesignation', tiles })).toBe(true);
    w.step(2 * TICKS_PER_HOUR);
    for (const t of tiles) expect(jobs(w).byKey(`harvest:${t}`)).toBeUndefined();
  });
});

describe('a building put down on a crop', () => {
  it('one that nobody can step on ends the crop, and its harvest with it; a chair does not', () => {
    const { w, tiles } = farm('wider-built-over', 'turnip');
    const ids = tiles.slice(0, 2).map((t) => { const id = w.plantCrop(t, 'turnip', 3); w.game.world.entities.add(id, C.Crop, { ...w.game.world.entities.get(id, C.Crop)!, growth: 1e9 }); return id; });
    w.until(() => jobs(w).byKey(`harvest:${tiles[0]}`) !== undefined, 200);
    w.build('statue', tiles[0]!, 'granite');
    w.build('chair', tiles[1]!, 'oak');
    w.step(3 * TICKS_PER_HOUR);
    expect(ids.map((id) => w.game.world.entities.alive(id))).toEqual([false, true]);
    expect(jobs(w).byKey(`harvest:${tiles[0]}`)).toBeUndefined();
    expect(jobs(w).byKey(`harvest:${tiles[1]}`)?.blockedReason ?? null).not.toBe('unreachable');
  });
});
