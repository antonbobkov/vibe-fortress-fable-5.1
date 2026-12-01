/**
 * T-855: a farm plot tile flooded to level 4 or more (where a crop drowns) gets no planting job: on
 * `three-years-p2-3` at shift 0 the job of a flooded tile stood blocked, no dwarf able to stand on it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

describe('T-855 a flooded farm plot tile', () => {
  it('cancels the planting job of a tile flooded to level 4 and makes none for it', () => {
    const w = new TestWorld({ seed: 't855-plot', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const world = w.game.world;
    const tiles: number[] = [];
    for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 5; dx += 1) tiles.push(w.index(20 + dx, 20 + dy, Z));
    const zoneId = w.zone('farm_plot', tiles);
    expect(world.applyCommand({ type: 'SetPlotCrop', zoneId, season: world.calendar.season, speciesId: 'barley' }).ok).toBe(true);
    w.spawnItem('seed', 'barley', w.index(30, 30, Z), 20);
    w.step(TICKS_PER_HOUR + 1);
    const jobs = w.readers.of<JobsReader>('11');
    const deep = w.index(20, 20, Z);
    expect(jobs.byKey(`plant:${deep}`), 'a planting job before the water').toBeDefined();
    // A spring in the plot's corner floods it.
    w.setFluid(deep, 7, 'water', true);
    w.step(2 * TICKS_PER_HOUR);
    const flooded = tiles.filter((t) => w.map.fluidLevelAt(t) >= 4);
    expect(flooded).toContain(deep);
    for (const t of flooded) expect(jobs.byKey(`plant:${t}`), `no planting job under deep water at ${t}`).toBeUndefined();
    const dry = tiles.filter((t) => w.map.fluidLevelAt(t) === 0);
    expect(dry.length).toBeGreaterThan(0);
    for (const t of dry) expect(jobs.byKey(`plant:${t}`) !== undefined || w.plants.cropAtTile.has(t), `dry plot tile ${t} still farmed`).toBe(true);
  });
});
