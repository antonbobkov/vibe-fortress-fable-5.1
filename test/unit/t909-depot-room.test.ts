import { describe, expect, it } from 'vitest';
import type { ItemsReader } from '@systems/items';
import type { BuildingsSystem } from '@systems/buildings';
import { TileKind } from '@core/map3d';
import { HAUL_PRIORITY_FOOD } from '@systems/jobs/constants';
import { BAR_STORE_H, BAR_STORE_W, SEED_STORE_CALM_DAY, ambushFromDay, keepBarsBelow, keepSeedBelow } from '../scenarios/three_years_economy';
import { setupThreeYearsFortress, threeYearsWorld, type FortressState } from '../scenarios/three_years_fortress';
import type { TestWorld } from '../scenarios/test-world';

/**
 * T-909: the goods bought from the caravans lay at the trade depot for weeks with no stockpile with room:
 * the fuel store took every bar and filled with logs and charcoal, and the stores' empty tiles were held
 * by haul jobs at the general priority that nobody took for months (13 § Stockpiles: a haul holds its
 * slot from its creation). The three-year script keeps the metal bars in a store of their own below, its
 * stores of what the caravans sell haul at the larder's priority, and a calm fortress (peril 0) digs its
 * seed store too.
 */

/** The halls' corridors, dug, so a block of rock beside one is in reach of the halls (as in T-889's and T-901's tests). */
function digCorridors(w: TestWorld, state: FortressState): void {
  const south = Math.min(w.map.h - 3, state.cy + 45);
  w.digRoom(state.cx + 6, Math.max(1, state.cy - 15), state.hallZ, 1, south - Math.max(1, state.cy - 15) + 1);
  w.digRoom(Math.max(1, state.cx - 13), state.cy + 6, state.hallZ, state.cx + 6 - Math.max(1, state.cx - 13), 1);
  w.step(1);
}

describe('T-909 the three-year script gives the bought goods room', () => {
  it('three-years-p4-4: once fed below, a bar store is dug on the hall level; the fuel store and the surface stockpile keep only the fuel bars', () => {
    const w = threeYearsWorld('three-years-p4-4', 4);
    const state = setupThreeYearsFortress(w);
    const items = w.readers.of<ItemsReader>('13');
    digCorridors(w, state);
    keepBarsBelow(w, state);
    expect(state.economy.barStore, 'nothing is planned before the fortress eats below').toBeUndefined();
    state.economy.phases.add('fed below');
    // The fuel store, as `keepFuelStore` makes it: wood and every bar.
    const fuelTiles: number[] = [];
    for (let x = state.cx + 7; x < state.cx + 10; x += 1) fuelTiles.push(w.index(x, state.cy + 6, state.hallZ));
    w.digRoom(state.cx + 7, state.cy + 6, state.hallZ, 3, 1);
    const fuel = w.zone('stockpile', fuelTiles);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: fuel, filter: { categories: ['wood', 'bar'] } }).ok).toBe(true);
    state.economy.fuelStore = fuel;
    state.economy.phases.add('fuel store');
    const at = w.index(state.cx - 1, state.cy + 6, state.z);
    const surface = items.stockpileAt(at);
    expect(surface).not.toBe(0);
    const steel = w.spawnItem('bar', 'steel', at, 2);
    const charcoal = w.spawnItem('charcoal_bar', 'charcoal', at, 2);
    const log = w.spawnItem('log', 'oak', at, 1);
    expect(items.stockpileAccepts(fuel, steel), 'the fuel store takes the metal bars until the bar store stands').toBe(true);

    keepBarsBelow(w, state);
    const store = state.economy.barStore;
    expect(store, 'a bar store is planned').toBeDefined();
    expect(store!.tiles.length).toBe(BAR_STORE_W * BAR_STORE_H);
    for (const t of store!.tiles) {
      expect(w.map.zOf(t)).toBe(state.hallZ);
      expect(w.map.designationAt(t), 'its rock is designated for digging').not.toBe(0);
      expect(state.economy.workings.has(t), 'its tiles are the fortress\'s workings').toBe(true);
    }

    // Dug: the store becomes a stockpile of the metal bars at the larder's priority.
    for (const t of store!.tiles) w.map.setKind(t, TileKind.Floor, w.map.materialAt(t));
    w.step(1);
    keepBarsBelow(w, state);
    expect(store!.zoneId).toBeGreaterThan(0);
    expect(items.stockpile(store!.zoneId)?.priority, 'its hauls go at the larder priority').toBe(HAUL_PRIORITY_FOOD);
    expect(items.stockpileAccepts(store!.zoneId, steel)).toBe(true);
    expect(items.stockpileAccepts(store!.zoneId, charcoal), 'the fuel stays with the furnaces').toBe(false);
    expect(items.stockpileAccepts(fuel, steel), 'the fuel store takes no metal bar once the bar store stands').toBe(false);
    expect(items.stockpileAccepts(fuel, charcoal)).toBe(true);
    expect(items.stockpileAccepts(fuel, log)).toBe(true);
    expect(items.stockpileAccepts(surface, steel), 'nor the surface stockpile').toBe(false);
  }, 120_000);

  it('three-years-p0-5: a calm fortress digs its seed store from the first day of summer, and its surface stockpile keeps its food and drink', () => {
    const w = threeYearsWorld('three-years-p0-5', 0);
    const state = setupThreeYearsFortress(w);
    const items = w.readers.of<ItemsReader>('13');
    expect(ambushFromDay(w), 'no ambush comes at peril 0').toBeNull();
    digCorridors(w, state);
    keepSeedBelow(w, state, SEED_STORE_CALM_DAY - 1);
    expect(state.economy.seedStore, 'nothing is planned before summer').toBeUndefined();
    keepSeedBelow(w, state, SEED_STORE_CALM_DAY);
    const store = state.economy.seedStore;
    expect(store, 'the seed store is planned without the fortress eating below').toBeDefined();
    const at = w.index(state.cx - 1, state.cy + 6, state.z);
    const surface = items.stockpileAt(at);
    expect(surface).not.toBe(0);
    const seed = w.spawnItem('seed', 'turnip', at, 10);
    const meal = w.spawnItem('easy_meal', 'dimcap', at, 1);
    const ore = w.spawnItem('ore', 'hematite', at, 1);
    for (const t of store!.tiles) w.map.setKind(t, TileKind.Floor, w.map.materialAt(t));
    w.step(1);
    keepSeedBelow(w, state, SEED_STORE_CALM_DAY + 1);
    expect(store!.zoneId).toBeGreaterThan(0);
    expect((w.game.world.scheduler.byId('14') as BuildingsSystem).lastCreatedZone).toBe(store!.zoneId);
    expect(items.stockpile(store!.zoneId)?.priority, 'its hauls go at the larder priority').toBe(HAUL_PRIORITY_FOOD);
    expect(items.stockpileAccepts(store!.zoneId, seed)).toBe(true);
    expect(items.stockpileAccepts(surface, seed), 'the surface stockpile takes no seed once the store stands').toBe(false);
    expect(items.stockpileAccepts(surface, meal), 'a calm fortress still keeps its food on the surface').toBe(true);
    expect(items.stockpileAccepts(surface, ore)).toBe(true);
  }, 120_000);
});
