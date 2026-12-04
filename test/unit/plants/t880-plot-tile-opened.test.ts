/**
 * T-880: a farm plot tile whose floor is gone (a blast, a channel, a construction taken down) is not
 * plantable. On `three-years-p4-4` at shift 100 the plants producer made a `plant` job on such a tile,
 * open over the rock below once the wooden wall built there to close a sapper's tunnel burned away. Nobody
 * could stand on it: the job waited `unreachable` for ever beside the plot's reachable floors (T-176
 * `job.unreachable-anchor-beside`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { JobsReader } from '@systems/jobs';
import { checkInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

describe('T-880 a farm plot tile that lost its floor', () => {
  it('cancels the planting job of the opened tile, makes none for it, and leaves no job blocked beside the plot', () => {
    const w = new TestWorld({ seed: 't880-plot', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const world = w.game.world;
    const tiles: number[] = [];
    for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 5; dx += 1) tiles.push(w.index(20 + dx, 20 + dy, Z));
    const zoneId = w.zone('farm_plot', tiles);
    expect(world.applyCommand({ type: 'SetPlotCrop', zoneId, season: world.calendar.season, speciesId: 'barley' }).ok).toBe(true);
    w.spawnItem('seed', 'barley', w.index(30, 30, Z), 20);
    // One tile loses its floor before the plot's scan: on p4-4 a wooden wall built on the plot burned away and left it open.
    const early = w.index(21, 20, Z);
    world.services.terrain.setKind(early, TileKind.Open, 0);
    w.step(TICKS_PER_HOUR + 1);
    const jobs = w.readers.of<JobsReader>('11');
    expect(jobs.byKey(`plant:${early}`), 'a plant job on a tile opened before the scan').toBeUndefined();
    // Another loses it once its planting job is made, as a blast or a channel takes it.
    const opened = w.index(22, 21, Z);
    expect(jobs.byKey(`plant:${opened}`), 'the tile not yet opened has its job').toBeDefined();
    world.services.terrain.setKind(opened, TileKind.Open, 0);
    w.step(2 * TICKS_PER_HOUR);
    expect(jobs.byKey(`plant:${opened}`), 'the planting job of the opened tile').toBeUndefined();
    for (const t of tiles) {
      if (t === opened || t === early) continue;
      expect(jobs.byKey(`plant:${t}`) !== undefined || w.plants.cropAtTile.has(t), `plot tile ${t} still farmed`).toBe(true);
    }
    // A farmer beside the plot, and a day for T-176's check: no planting job waits on a tile nobody can stand on.
    w.spawnDwarf({ at: w.index(20, 24, Z), skills: { farming: 5 } });
    w.step(200);
    expect(checkInvariants(w.game).map((f) => f.inv)).not.toContain('job.unreachable-anchor-beside');
    w.step(TICKS_PER_DAY + 200);
    for (const t of [early, opened]) expect(jobs.byKey(`plant:${t}`), `a plant job on opened tile ${t}`).toBeUndefined();
    expect(checkInvariants(w.game).map((f) => f.inv)).not.toContain('job.unreachable-anchor-beside');
  });
});
