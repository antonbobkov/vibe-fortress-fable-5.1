import { describe, expect, it } from 'vitest';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { TileKind } from '@core/map3d';
import { keepSeedBelow, keepWorkBelow } from '../scenarios/three_years_economy';
import { edgeFortressGate, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

/**
 * T-916: every routine of the three-year script that changes what the surface stockpile by the gate
 * keeps (`keepWorkBelow`, `keepHallStore`, `keepFuelStore`) found it by one tile, `(cx − 1, cy + 6)`.
 * On `three-years-p2-2` (and five more seeds where ambushes come) setup made the stockpile without that
 * tile, so its filter never changed and the seed, food and drink stayed by the gate after the fortress
 * ate below. The script now keeps the stockpile's zone id from setup.
 */
describe('T-916 the three-year script finds its surface stockpile by its id', () => {
  it('three-years-p2-2: the surface stockpile, made without (cx − 1, cy + 6), gives up its food, drink and seed', () => {
    const w = threeYearsWorld('three-years-p2-2', 2);
    const state = setupThreeYearsFortress(w, edgeFortressGate(w)); // T-1203: laid out by the edge, as pinned
    const buildings = w.readers.of<BuildingsReader>('14');
    const items = w.readers.of<ItemsReader>('13');
    // The general stockpile is the first stockpile setup made: on this seed it does not cover the tile the routines looked at.
    const surface = Math.min(...buildings.zonesOfType('stockpile'));
    expect(state.surfaceStockpileId).toBe(surface);
    const old = w.index(state.cx - 1, state.cy + 6, state.z);
    expect(buildings.zone(surface)!.tiles.includes(old), 'this seed is one where the stockpile misses (cx − 1, cy + 6)').toBe(false);
    const at = buildings.zone(surface)!.tiles[0]!;
    const seed = w.spawnItem('seed', 'turnip', at, 10);
    const meal = w.spawnItem('easy_meal', 'dimcap', at, 1);
    const log = w.spawnItem('log', 'oak', at, 1);
    expect(items.stockpileAccepts(surface, seed)).toBe(true);
    expect(items.stockpileAccepts(surface, meal)).toBe(true);

    // Ambushes come at peril 2: the fortress eats and drinks below (`keepWorkBelow`'s `fed below`), its work hall planned.
    state.economy.workHall = { stair: 0, tiles: [], slots: [] };
    keepWorkBelow(w, state, 10_000);
    expect(state.economy.phases.has('fed below')).toBe(true);
    expect(items.stockpileAccepts(surface, meal), 'the surface stockpile takes no food once the fortress eats below').toBe(false);
    expect(items.stockpileAccepts(surface, seed), 'it keeps the seed until the seed store stands').toBe(true);
    if (state.surfaceDrinkStockpileId !== 0) expect(buildings.zone(state.surfaceDrinkStockpileId), 'the drink stockpile by the still is taken up').toBeUndefined();

    // The seed store below: dug, it becomes a stockpile of seed, and the surface stockpile takes no more seed.
    const south = Math.min(w.map.h - 3, state.cy + 45);
    w.digRoom(state.cx + 6, Math.max(1, state.cy - 15), state.hallZ, 1, south - Math.max(1, state.cy - 15) + 1);
    w.digRoom(Math.max(1, state.cx - 13), state.cy + 6, state.hallZ, state.cx + 6 - Math.max(1, state.cx - 13), 1);
    w.step(1);
    keepSeedBelow(w, state);
    const store = state.economy.seedStore;
    expect(store, 'a seed store is planned').toBeDefined();
    for (const t of store!.tiles) w.map.setKind(t, TileKind.Floor, w.map.materialAt(t));
    w.step(1);
    keepSeedBelow(w, state);
    expect(store!.zoneId).toBeGreaterThan(0);
    expect(items.stockpileAccepts(surface, seed), 'the surface stockpile takes no seed once the store stands').toBe(false);
    expect(items.stockpileAccepts(surface, log), 'the rest of the surface goods stay').toBe(true);
  }, 120_000);
});
