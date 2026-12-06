import { describe, expect, it } from 'vitest';
import type { ItemsReader } from '@systems/items';
import { TileKind } from '@core/map3d';
import { HAUL_PRIORITY_FOOD } from '@systems/jobs/constants';
import { DRESSINGS_STORE_H, DRESSINGS_STORE_W, keepDressingsBelow, keepSeedBelow } from '../scenarios/three_years_economy';
import { setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';

/**
 * T-901: the three-year script kept its food, drink and seed below where ambushes come, but its
 * bandages and the cloth beyond the hospital's ten lay on the surface stockpile by the gate, where
 * the ambushes and raids that reached it carried them off and where under an alert the locked gate
 * kept them from the medics. Once the fortress eats below, a dressings store is dug off a corridor of
 * the hall level for the medical goods and the cloth, and the surface stockpile takes neither.
 */
describe('T-901 the three-year script keeps its dressings below', () => {
  it('three-years-p4-4: once fed below, a dressings store is dug on the hall level and the surface stockpile gives up its bandages and cloth', () => {
    const w = threeYearsWorld('three-years-p4-4', 4);
    const state = setupThreeYearsFortress(w);
    const items = w.readers.of<ItemsReader>('13');
    // The halls' corridors, dug, so a block of rock beside one is in reach of the halls (as in T-889's test).
    const south = Math.min(w.map.h - 3, state.cy + 45);
    w.digRoom(state.cx + 6, Math.max(1, state.cy - 15), state.hallZ, 1, south - Math.max(1, state.cy - 15) + 1);
    w.digRoom(Math.max(1, state.cx - 13), state.cy + 6, state.hallZ, state.cx + 6 - Math.max(1, state.cx - 13), 1);
    w.step(1);
    keepDressingsBelow(w, state);
    expect(state.economy.dressingsStore, 'nothing is planned before the fortress eats below').toBeUndefined();
    state.economy.phases.add('fed below');
    const at = w.index(state.cx - 1, state.cy + 6, state.z);
    const surface = items.stockpileAt(at);
    expect(surface).not.toBe(0);
    const bandage = w.spawnItem('bandage', 'flax_cloth', at, 5);
    const cloth = w.spawnItem('cloth', 'flax_cloth', at, 3);
    const thread = w.spawnItem('thread', 'flax_cloth', at, 2);
    const seed = w.spawnItem('seed', 'turnip', at, 10);
    expect(items.stockpileAccepts(surface, bandage), 'the surface stockpile keeps the bandages until the store stands').toBe(true);
    expect(items.stockpileAccepts(surface, cloth)).toBe(true);

    keepSeedBelow(w, state);
    keepDressingsBelow(w, state);
    const seeds = state.economy.seedStore!;
    const store = state.economy.dressingsStore;
    expect(store, 'a dressings store is planned').toBeDefined();
    expect(store!.tiles.length).toBe(DRESSINGS_STORE_W * DRESSINGS_STORE_H);
    for (const t of store!.tiles) {
      expect(w.map.zOf(t)).toBe(state.hallZ);
      expect(w.map.designationAt(t), 'its rock is designated for digging').not.toBe(0);
      expect(seeds.tiles, 'apart from the seed store').not.toContain(t);
      expect(state.economy.workings.has(t), 'its tiles are the fortress\'s workings').toBe(true);
    }

    // Dug: the store becomes a stockpile of the dressings, and the surface stockpile takes them no more.
    for (const t of [...seeds.tiles, ...store!.tiles]) w.map.setKind(t, TileKind.Floor, w.map.materialAt(t));
    w.step(1);
    keepSeedBelow(w, state);
    keepDressingsBelow(w, state);
    expect(store!.zoneId).toBeGreaterThan(0);
    expect(items.stockpile(store!.zoneId)?.priority, 'its hauls go at the larder priority').toBe(HAUL_PRIORITY_FOOD);
    expect(items.stockpileAccepts(store!.zoneId, bandage)).toBe(true);
    expect(items.stockpileAccepts(store!.zoneId, cloth)).toBe(true);
    expect(items.stockpileAccepts(store!.zoneId, seed), 'the seed has its own store').toBe(false);
    expect(items.stockpileAccepts(store!.zoneId, thread)).toBe(false);
    expect(items.stockpileAccepts(surface, bandage), 'the surface stockpile takes no bandage once the store stands').toBe(false);
    expect(items.stockpileAccepts(surface, cloth), 'nor cloth').toBe(false);
    expect(items.stockpileAccepts(surface, seed)).toBe(false);
    // The rest of the surface goods, the other textiles among them, stay where they were.
    expect(items.stockpileAccepts(surface, thread)).toBe(true);
    const log = w.spawnItem('log', 'oak', at, 1);
    expect(items.stockpileAccepts(surface, log)).toBe(true);
  }, 120_000);
});
