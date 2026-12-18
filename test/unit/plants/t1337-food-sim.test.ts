/**
 * Play-test 24's food fixes in the simulation:
 * - T-1337: the farmers do not sow a surface crop that cannot ripen before its seasons end (07 § Farm
 *   plots, `ripeningOutlook`); its seed is kept, and the plot is sown in the crop's next season.
 * - T-1338: a harvest gives one seed, and a second with `SEED_EXTRA_PERMILLE` (07 § Seeds); a plot
 *   whose other tiles grow says it lacks seeds once a year, not every season.
 * - T-1340: young take their mother's pasture (08 § Breeding).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C, type Crop, type Item } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import { PlantFacts } from '@systems/plants/facts';
import { stageLength } from '@systems/plants/growth';
import { SEED_EXTRA_PERMILLE } from '@systems/plants/constants';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const items = registry.table<{ id: string }>('items');
const materials = registry.table<{ id: string }>('materials');
const facts = new PlantFacts(registry);
const LABORS = registry.table<{ id: string }>('labors').ids();
const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** Tick of `day` (1-based) of `season` in year 1, at `hour`. */
const at = (season: number, day: number, hour = 6): number => (season * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY + hour * TICKS_PER_HOUR;

function units(w: TestWorld, type: string, material: string): number {
  let n = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item) as Item;
    if (it.type === items.index(type) && it.material === materials.index(material)) n += it.count;
  }
  return n;
}

const plantJobs = (w: TestWorld): number => w.readers.of<{ list(): { key: string }[] }>('11').list().filter((j) => j.key.startsWith('plant:')).length;

/** A 5 × 2 plot with flax for spring and summer and 10 flax seeds beside it. */
function flaxPlot(startTick: number): { w: TestWorld; plot: EntityId } {
  const w = new TestWorld({ seed: 't1337-late', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  const tiles: TileIndex[] = [];
  for (let dy = 0; dy < 2; dy += 1) for (let dx = 0; dx < 5; dx += 1) tiles.push(w.index(30 + dx, 30 + dy, Z));
  const plot = w.zone('farm_plot', tiles);
  for (const season of [0, 1]) expect(w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId: plot, season, speciesId: 'flax' }).ok).toBe(true);
  w.spawnItem('seed', 'flax', w.index(28, 30, Z), 10);
  return { w, plot };
}

describe('T-1337 the farmers do not sow a crop that cannot ripen before frost', () => {
  it('summer day 24: flax (24 days) is not sown; the 10 seeds stay in stock and no seed note comes', () => {
    const { w } = flaxPlot(at(1, 24));
    w.step(3 * TICKS_PER_HOUR);
    expect(plantJobs(w)).toBe(0);
    expect(units(w, 'seed', 'flax')).toBe(10);
    expect(w.events('PlotNeedsSeeds')).toHaveLength(0);
  });

  it('summer day 2: it ripens in time, so it is sown', () => {
    const { w } = flaxPlot(at(1, 2));
    w.step(3 * TICKS_PER_HOUR);
    expect(plantJobs(w)).toBe(10);
  });

  it('the kept seeds are sown on Spring 1', () => {
    const { w } = flaxPlot(at(3, DAYS_PER_SEASON, 22));
    w.step(2 * TICKS_PER_HOUR);
    expect(plantJobs(w)).toBe(0);
    w.until(() => w.readers.calendar.season === 0, TICKS_PER_DAY);
    w.step(2 * TICKS_PER_HOUR);
    expect(plantJobs(w)).toBe(10);
  });
});

/** A worker with only farming on and no needs pressing. */
function farmer(w: TestWorld, tile: TileIndex): EntityId {
  const id = w.spawnDwarf({ at: tile, skills: { farming: 2 } });
  for (const l of LABORS) w.setLabor(id, l, l === 'farming');
  for (const need of NEEDS) w.setNeed(id, need, 0);
  return id;
}

describe('T-1338 seeds grow with the harvests', () => {
  it('twenty barley harvests give about three seeds for every two', () => {
    expect(SEED_EXTRA_PERMILLE).toBe(500);
    const w = new TestWorld({ seed: 't1338-seeds', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const tiles: TileIndex[] = [];
    for (let dx = 0; dx < 20; dx += 1) tiles.push(w.index(20 + dx, 30, Z));
    w.zone('farm_plot', tiles);
    const length = stageLength(facts.row(facts.indexOf('barley'))!);
    for (const tile of tiles) {
      const id = w.plantCrop(tile, 'barley', 3);
      w.game.world.entities.add(id, C.Crop, { ...(w.game.world.entities.get(id, C.Crop) as Crop), growth: length });
    }
    expect(w.game.world.applyCommand({ type: 'DesignateHarvest', tiles }).ok).toBe(true);
    farmer(w, w.index(20, 32, Z));
    w.until(() => w.events('CropHarvested').length >= 20, 5 * TICKS_PER_DAY);
    const seeds = units(w, 'seed', 'barley');
    // One a harvest before; now 20 plus a second on about half of them.
    expect(seeds).toBeGreaterThan(24);
    expect(seeds).toBeLessThan(36);
  });

  it('a plot with tiles growing and others short of seed says so once a year, not each season', () => {
    const w = new TestWorld({ seed: 't1338-note', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: at(0, 2) });
    const tiles: TileIndex[] = [];
    for (let dx = 0; dx < 6; dx += 1) tiles.push(w.index(30 + dx, 30, Z));
    const plot = w.zone('farm_plot', tiles);
    for (const season of [0, 1, 2]) expect(w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId: plot, season, speciesId: 'turnip' }).ok).toBe(true);
    // Two tiles grow turnip; the other four have no seed.
    w.plantCrop(tiles[0]!, 'turnip', 1);
    w.plantCrop(tiles[1]!, 'turnip', 1);
    w.step(3 * TICKS_PER_HOUR);
    expect(w.events('PlotNeedsSeeds')).toHaveLength(1);
    w.until(() => w.readers.calendar.season === 1, DAYS_PER_SEASON * TICKS_PER_DAY);
    w.step(3 * TICKS_PER_HOUR);
    expect(w.events('PlotNeedsSeeds')).toHaveLength(1);
  });
});

describe('T-1340 young take their mother’s pasture', () => {
  it('a lamb born to a ewe on Pasture #2 is on Pasture #2', () => {
    const w = new TestWorld({ seed: 't1340-young', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const tilesOf = (x: number): TileIndex[] => Array.from({ length: 16 }, (_, k) => w.index(x + (k % 4), 20 + Math.floor(k / 4), Z));
    w.zone('pasture', tilesOf(10));
    const second = w.zone('pasture', tilesOf(20));
    const ewe = w.spawnTame('sheep', w.index(21, 21, Z), { sex: 0 });
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: ewe, zoneId: second }).ok).toBe(true);
    const t = w.game.world.entities.get(ewe, C.Tame)!;
    w.game.world.entities.add(ewe, C.Tame, { ...t, pregnantUntil: w.readers.calendar.tick + 5 });
    w.until(() => w.events('AnimalBorn').length > 0, TICKS_PER_DAY * 2);
    const young = w.events('AnimalBorn').map((e) => e['id'] as EntityId);
    expect(young.length).toBeGreaterThan(0);
    for (const id of young) expect(w.game.world.entities.get(id, C.Tame)?.pastureId).toBe(second);
  });
});
