import { describe, expect, it } from 'vitest';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../scenarios/test-world';
import { rect } from '../scenarios/m1-helpers';
import { DRINK_BARRELS, keepDrinkBarrels } from '../scenarios/three_years_economy';
import type { FortressState } from '../scenarios/three_years_fortress';

/**
 * T-917: the drink bought from a caravan lay at the trade depot for weeks, and the parties carried it
 * off. The merchants unload a barrel of ale as a barrel and a stack of ale, so the ale bought is loose,
 * and loose drink keeps on a stockpile only in a barrel there with room for it, or by waiting for a
 * wanted barrel (13 § Stockpiles). The script's drink stockpiles wanted barrels on a third of their
 * tiles, which the stills' full barrels already were: the ale had no home though the stores had free
 * tiles. Once drink lies at the depot with no home, the script has the drink stores want a barrel on
 * every tile, and an empty barrel is brought in for the ale.
 */

const Z = 32;

describe('T-917 the bought drink finds a barrel in the drink store', () => {
  it('drink at the depot with no home: the drink stores want a barrel on every tile, and the ale goes into one', () => {
    const w = new TestWorld({ seed: 't917-drink', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const apply = (cmd: Record<string, unknown>): boolean => w.game.world.applyCommand(cmd as never).ok;
    const depot = w.build('trade_depot', w.index(30, 20, Z), 'granite');
    w.spawnDwarf({ at: w.index(36, 20, Z) });
    // The drink store, as the script made it: the Drink preset, barrels wanted on a third of its tiles,
    // and the stills' full barrels on two of them.
    const tiles = rect(w, 50, 20, Z, 3, 2);
    const store = w.zone('stockpile', tiles);
    expect(apply({ type: 'SetStockpileFilter', zoneId: store, filter: 'drink' })).toBe(true);
    expect(apply({ type: 'SetStockpileContainers', zoneId: store, wants: { barrel: 2 } })).toBe(true);
    for (const t of tiles.slice(0, 2)) {
      const barrel = w.spawnItem('barrel', 'oak', t);
      expect(w.game.world.services.items?.putIn(w.spawnItem('drink', 'dimcap_ale', t, 20), barrel)).toBe(true);
    }
    const spare = w.spawnItem('barrel', 'oak', w.index(40, 26, Z));
    const state = { economy: { phases: new Set<string>() } } as unknown as FortressState;

    w.step(50);
    keepDrinkBarrels(w, state);
    expect(state.economy.phases.has(DRINK_BARRELS), 'nothing changes while no drink waits at the depot').toBe(false);

    // The ale bought, loose on the depot's tile.
    const ale = w.spawnItem('drink', 'ale', w.readers.of<BuildingsReader>('14').get(depot)!.footprint[0]!, 20);
    w.step(50);
    expect(items.freeSlots(store), 'the store has free tiles').toBeGreaterThan(0);
    expect(items.haulState(ale), 'yet the ale has no home: the barrels wanted are there, full').toBe('full');

    keepDrinkBarrels(w, state);
    expect(state.economy.phases.has(DRINK_BARRELS)).toBe(true);
    expect(items.stockpile(store)?.containersWanted.barrel, 'a barrel on every tile').toBe(tiles.length);
    w.until(() => items.containerOf(ale) === spare, 4000);
    expect(items.stockpileAt(items.tileOf(ale)), 'the ale is in the spare barrel, in the store').toBe(store);
  }, 60_000);
});
