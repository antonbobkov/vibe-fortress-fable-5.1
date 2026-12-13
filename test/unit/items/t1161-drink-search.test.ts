/**
 * T-1161 pass 2: a search for an item in a stockpiled container (a dwarf's drink from a barrel) ranks the candidates by
 * ring, distance and id first and asks each whether it may be taken in that order, so it stops at the first it may
 * take. It finds what the search found before (the oracle of T-M8-01), and asks far fewer candidates.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { ItemsSystem } from '@systems/items';
import { ItemSearch, type ItemFilter, type SearchHost, type SearchOptions } from '@systems/items/search';
import { ItemSearch as LegacySearch } from './legacy-search';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-1161 a drink search asks the nearest barrels first', () => {
  it('finds the drink the oracle finds from every place, and asks few of the barrels', () => {
    const w = new TestWorld({ seed: 't1161-drink', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const system = w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
    const core = system.core;
    // Two drink stockpiles far apart, sixty barrels of drink on them and twenty off any stockpile, some reserved or forbidden.
    w.zone('stockpile', rect(w, 10, 10, Z, 6, 5));
    w.zone('stockpile', rect(w, 70, 60, Z, 6, 5));
    const drinks: EntityId[] = [];
    const barrelAt = (x: number, y: number, material: string): void => {
      const barrel = w.spawnItem('barrel', 'oak', w.index(x, y, Z));
      drinks.push(w.spawnItem('drink', material, { containerId: barrel }, 5));
    };
    for (let k = 0; k < 30; k += 1) barrelAt(10 + (k % 6), 10 + Math.floor(k / 6), k % 3 === 0 ? 'ale' : 'dimcap_ale');
    for (let k = 0; k < 30; k += 1) barrelAt(70 + (k % 6), 60 + Math.floor(k / 6), 'ale');
    for (let k = 0; k < 20; k += 1) barrelAt(40 + k, 40, 'ale');
    for (let k = 0; k < 30; k += 4) core.reserve(drinks[k] as EntityId, 99);
    core.setFlag(drinks[1] as EntityId, 1, true);
    w.step(2);
    const host: SearchHost = { core, entities: w.readers.entities, spatial: () => w.readers.spatial,
      pathing: () => w.readers.pathing, stockpileAt: (t) => system.stockpiles.stockpileAt(t) };
    const search = new ItemSearch(host);
    const legacy = new LegacySearch(host);
    const asked = vi.spyOn(search as unknown as { acceptable(...args: unknown[]): number }, 'acceptable');
    const filters: ItemFilter[] = [{ drinkable: true }, { drinkable: true, materialIds: [w.game.registry.table('materials').index('ale')] }];
    const opts: SearchOptions = { reservable: true, stockpiledContainerClass: 'barrel' };
    let searches = 0;
    const found = new Set<EntityId>();
    for (const [x, y] of [[12, 12], [9, 15], [20, 20], [45, 41], [72, 62], [60, 20], [5, 70], [73, 50]] as const) {
      for (const filter of filters) {
        const from = w.index(x, y, Z);
        const id = search.findItem(filter, from, 'walker', opts);
        expect([x, y, id]).toEqual([x, y, legacy.findItem(filter, from, 'walker', opts)]);
        found.add(id);
        searches += 1;
      }
    }
    expect(found.size).toBeGreaterThanOrEqual(4);
    expect(found.has(0)).toBe(false);
    // Asking every barrel in reach was 60 a search.
    expect(asked.mock.calls.length).toBeLessThan(searches * 10);
  });

  it('reads the list of the drinks in barrels once while no container and no item type changes', () => {
    const w = new TestWorld({ seed: 't1161-drink-list', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const core = (w.game.world.scheduler.byId('13') as unknown as ItemsSystem).core;
    const drinkTypes = [w.game.registry.table('items').index('drink')];
    const barrel = w.spawnItem('barrel', 'oak', w.index(10, 10, Z));
    const first = w.spawnItem('drink', 'ale', { containerId: barrel }, 5);
    w.spawnItem('drink', 'ale', w.index(12, 10, Z), 5);
    const list = core.containedItems('barrel', drinkTypes);
    expect(list).toEqual([first]);
    // A reservation or a flag changes no list: the same one is read.
    core.reserve(first, 7);
    expect(core.containedItems('barrel', drinkTypes)).toBe(list);
    // A drink put in a barrel, one taken out, a barrel destroyed: read afresh each time.
    const second = w.spawnItem('drink', 'ale', { containerId: barrel }, 5);
    expect(core.containedItems('barrel', drinkTypes)).toEqual([first, second]);
    core.takeOut(first);
    expect(core.containedItems('barrel', drinkTypes)).toEqual([second]);
    core.destroy(barrel, 'test');
    expect(core.containedItems('barrel', drinkTypes)).toEqual(w.game.world.entities.get(second, C.Item)?.containerId === 0 ? [] : [second]);
  });
});
