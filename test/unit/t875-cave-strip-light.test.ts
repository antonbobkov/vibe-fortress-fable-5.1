import { describe, expect, it } from 'vitest';
import { TileFlag, TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings/reader';
import { caveStripTiles, checkCaveStrips } from '../scenarios/three_years_economy';
import { setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

/**
 * T-875: on `three-years-p4-5` at shift 150 the script's cave strip was refused whole
 * (`bad_zone_tiles`, tick 392,400): its tiles each qualified for a farm plot, but some were lit and
 * some dark, and 14 refuses a farm plot of both (14 § Zones, 07 § Farm plots). The script now
 * zones only the strip's dark tiles, as a player leaves the lit ones out.
 */
describe('T-875 the three-year script zones only the dark tiles of a cave strip', () => {
  it('a dug strip with some lit tiles becomes a cave plot of its dark tiles', () => {
    const w = threeYearsWorld('three-years-p4-5', 0);
    const state = setupThreeYearsFortress(w);
    const map = w.map;
    const terrain = w.game.world.services.terrain;
    const buildings = w.readers.of<BuildingsReader>('14');
    const strip = caveStripTiles(w, state, 0);
    // The strip is dug out at once.
    for (const t of strip) terrain.setKind(t, TileKind.Floor, map.materialAt(t));
    w.step(1);
    const farmable = strip.filter((t) => map.kindAt(t) === TileKind.Floor && buildings.zoneTileQualifies('farm_plot', t));
    expect(farmable.length, 'strip tiles that qualify for a farm plot').toBeGreaterThanOrEqual(8);
    // Daylight reaches the first few tiles.
    const lit = farmable.slice(0, 4);
    for (const t of lit) map.setFlag(t, TileFlag.Lit, true);
    const plan = { tiles: strip, zoneId: -1 };
    state.economy.cavePlans.push(plan);
    checkCaveStrips(w, state);
    expect(plan.zoneId, 'the strip is zoned').toBeGreaterThan(0);
    const zoned = buildings.zone(plan.zoneId)!.tiles;
    expect(zoned.filter((t) => map.hasFlag(t, TileFlag.Lit)), 'lit tiles in the cave plot').toEqual([]);
    expect([...zoned].sort((a, b) => a - b)).toEqual(farmable.filter((t) => !lit.includes(t)).sort((a, b) => a - b));
  }, 120_000);
});
