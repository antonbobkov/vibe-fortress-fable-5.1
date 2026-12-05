import { describe, expect, it } from 'vitest';
import type { ItemsReader } from '@systems/items';
import { TileKind } from '@core/map3d';
import { keepSeedBelow, SEED_STORE_H, SEED_STORE_W } from '../scenarios/three_years_economy';
import { setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

/**
 * T-889: the three-year script kept its seed in the surface stockpile by the gate, where raids and
 * thieves carried bags of it off. A harvest gives back only the seed it was sown from, so the surface
 * strips lay fallow, and `three-years-p4-4` at peril 4 fed some seventy dwarves from its eighty cave
 * tiles alone and starved in Year 6. Once the fortress eats below, the seed goes below too: a seed
 * store is dug off a corridor of the hall level, and the surface stockpile takes no more seed.
 */
describe('T-889 the three-year script keeps its seed below', () => {
  it('three-years-p4-4: once fed below, a seed store is dug on the hall level and the surface stockpile gives up its seed', () => {
    const w = threeYearsWorld('three-years-p4-4', 4);
    const state = setupThreeYearsFortress(w);
    const items = w.readers.of<ItemsReader>('13');
    // The halls' corridors, dug (`three_years_fortress.ts`, the hall level's plan), so a block of rock beside one is in reach of the halls.
    const south = Math.min(w.map.h - 3, state.cy + 45);
    w.digRoom(state.cx + 6, Math.max(1, state.cy - 15), state.hallZ, 1, south - Math.max(1, state.cy - 15) + 1);
    w.digRoom(Math.max(1, state.cx - 13), state.cy + 6, state.hallZ, state.cx + 6 - Math.max(1, state.cx - 13), 1);
    w.step(1);
    // Ambushes come at peril 4: the fortress eats and drinks below (`keepWorkBelow`).
    state.economy.phases.add('fed below');
    const surface = items.stockpileAt(w.index(state.cx - 1, state.cy + 6, state.z));
    expect(surface).not.toBe(0);
    const seed = w.spawnItem('seed', 'turnip', w.index(state.cx - 1, state.cy + 6, state.z), 10);
    expect(items.stockpileAccepts(surface, seed), 'the surface stockpile keeps seed until the store stands').toBe(true);

    keepSeedBelow(w, state);
    const store = state.economy.seedStore;
    expect(store, 'a seed store is planned').toBeDefined();
    expect(store!.tiles.length).toBe(SEED_STORE_W * SEED_STORE_H);
    for (const t of store!.tiles) {
      expect(w.map.zOf(t)).toBe(state.hallZ);
      expect(w.map.designationAt(t), 'its rock is designated for digging').not.toBe(0);
    }
    // Dug: the store becomes a stockpile of seed, and the surface stockpile takes no more.
    for (const t of store!.tiles) w.map.setKind(t, TileKind.Floor, w.map.materialAt(t));
    w.step(1);
    keepSeedBelow(w, state);
    expect(store!.zoneId).toBeGreaterThan(0);
    expect(items.stockpileAccepts(store!.zoneId, seed)).toBe(true);
    expect(items.stockpileAccepts(surface, seed), 'the surface stockpile takes no seed once the store stands').toBe(false);
    // The rest of the surface goods stay where they were.
    const log = w.spawnItem('log', 'oak', w.index(state.cx - 1, state.cy + 6, state.z), 1);
    expect(items.stockpileAccepts(surface, log)).toBe(true);
  }, 120_000);
});
