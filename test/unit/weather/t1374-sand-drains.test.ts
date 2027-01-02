/**
 * T-1374 (play-test 27): sand drains (`materials.md` § Soil, the `drains` tag). Rain leaves no mud on a
 * sand floor (06 § Effects of each state), only the day's `wet`; grass does not spread onto sand (07
 * § Grass), so a desert stays sand and a beach a beach. The hover names mud as it names grass (24 §
 * Inspection).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import { RngStream } from '@core/rng';
import type { TileIndex } from '@core/types';
import { PlantFacts, type PlantsReader, type WildHost } from '@systems/plants';
import { regrowGrass } from '@systems/plants/wild';
import { WET_DURATION_HOURS } from '@systems/weather/constants';
import { tileSummary } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function world(seed: string): { w: TestWorld; loam: TileIndex; sand: TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 12 * TICKS_PER_HOUR });
  const materials = w.game.registry.table<{ id: string; tags?: readonly string[] }>('materials');
  expect(materials.byId('sand')?.tags).toContain('drains');
  const loam = w.index(20, 20, Z);
  const sand = w.index(22, 20, Z);
  w.game.world.services.terrain.setKind(sand, TileKind.Floor, materials.index('sand'));
  for (const tile of [loam, sand]) {
    w.map.setFlag(tile, TileFlag.Grass, false);
    w.map.setFlag(tile, TileFlag.Discovered, true);
    expect(w.map.hasFlag(tile, TileFlag.Outdoor)).toBe(true);
  }
  w.step(2);
  return { w, loam, sand };
}

describe('T-1374 sand drains', () => {
  it('rain wets a sand floor and leaves it no mud; a loam floor beside it turns to mud', () => {
    const { w, loam, sand } = world('t1374-rain');
    w.forceWeather('storm');
    w.step(4 * TICKS_PER_HOUR);
    expect(w.map.hasFlag(sand, TileFlag.Wet)).toBe(true);
    expect(w.map.hasFlag(sand, TileFlag.Mud), 'sand drains').toBe(false);
    expect(w.map.hasFlag(loam, TileFlag.Mud), 'loam muds').toBe(true);
    w.forceWeather('clear');
    w.step((WET_DURATION_HOURS + 2) * TICKS_PER_HOUR);
    expect(w.map.hasFlag(sand, TileFlag.Wet), 'dry again within the day').toBe(false);
    expect(w.map.hasFlag(sand, TileFlag.Mud)).toBe(false);
  });

  it('grass does not spread onto sand: 07 keeps no sand in bareSoil, and regrowth passes over it', () => {
    const { w, loam, sand } = world('t1374-grass');
    const plants = w.readers.of<PlantsReader>('07');
    // Both bare, each beside grass.
    for (const tile of [w.index(20, 21, Z), w.index(22, 21, Z)]) w.map.setFlag(tile, TileFlag.Grass, true);
    // Grass grazed off both: 03 announces the change (TilesChanged) and 07 hears of it.
    for (const tile of [loam, sand]) {
      w.game.world.services.terrain.setFlag(tile, TileFlag.Grass, true);
      w.game.world.services.terrain.setFlag(tile, TileFlag.Grass, false);
    }
    w.step(TICKS_PER_HOUR + 2);
    expect(plants.bareSoil()).toContain(loam);
    expect(plants.bareSoil()).not.toContain(sand);
    // A save from before, with sand in bareSoil: the daily regrowth drops it and never grows grass on it.
    const materials = w.game.registry.table<{ id: string; class: string; tags?: readonly string[] }>('materials');
    const host: WildHost = {
      map: w.map, facts: new PlantFacts(w.game.registry), rng: RngStream.forStream('t1374', 'grass'),
      terrain: w.game.world.services.terrain, tick: 0, season: 0,
      classOf: (m) => materials.byIndex(m)?.class ?? '',
      drains: (m) => materials.byIndex(m)?.tags?.includes('drains') === true,
      caveLoam: materials.index('cave_loam'), treeDensity: 0, treeWeights: [], fungusWeights: () => [],
      isReserved: () => false, isOccupied: () => false, shutsWay: () => false,
    };
    const bare = [loam, sand];
    for (let d = 0; d < 200; d += 1) regrowGrass(host, bare);
    expect(w.map.hasFlag(loam, TileFlag.Grass), 'loam regrows').toBe(true);
    expect(w.map.hasFlag(sand, TileFlag.Grass), 'sand stays bare').toBe(false);
    expect(bare).toEqual([]);
  });

  it('the hover names mud as it names grass: "Loam floor, mud"', () => {
    const { w, loam, sand } = world('t1374-hover');
    expect(tileSummary(w.readers, strings, sand)).toBe('Sand floor');
    w.game.world.services.terrain.setFlag(loam, TileFlag.Mud, true);
    expect(tileSummary(w.readers, strings, loam)).toBe('Loam floor, mud');
    w.map.setFlag(loam, TileFlag.Grass, true);
    expect(tileSummary(w.readers, strings, loam)).toMatch(/^Loam floor, (grass|flowers), mud$/);
  });
});
