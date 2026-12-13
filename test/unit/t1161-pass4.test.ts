/**
 * T-1161 pass 4: what the reference fortress's slow ticks keep instead of reading again (16's kit pool by item type,
 * 14's tags and linked furniture, the barrelled drinks a dwarf's area reaches, a container's contents kept ascending,
 * portable wealth's terms): each gives what the full read gave.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { withOne } from '@systems/items/api';
import { ItemSearch, type SearchHost, type SearchOptions } from '@systems/items/search';
import { ItemSearch as LegacySearch } from './items/legacy-search';
import { TestWorld } from '../scenarios/test-world';
import { rect } from '../scenarios/m1-helpers';

const Z = 32;
/** A level in the rock (`rooms.test.ts`'s). */
const DEEP = 25;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('13: the items of some types, kept by type', () => {
  it('are the items a scan of every item finds of those types, in entity order, through makes, splits and destroys', () => {
    const w = new TestWorld({ seed: 't1161-of-types', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const core = (w.game.world.scheduler.byId('13') as unknown as ItemsSystem).core;
    const table = w.game.registry.table('items');
    const types = ['axe', 'helm', 'arrow'].filter((t) => table.has(t)).map((t) => table.index(t));
    const scan = (): EntityId[] => w.game.world.entities.with(C.Item).filter((id) => types.includes(w.game.world.entities.get(id, C.Item)?.type ?? -1));
    const made: EntityId[] = [];
    for (let k = 0; k < 30; k += 1) {
      const type = ['axe', 'helm', 'arrow', 'cheese', 'bar'][k % 5] as string;
      made.push(w.spawnItem(type, type === 'cheese' ? 'dimcap' : type === 'arrow' ? 'oak' : 'iron', w.index(10 + k, 10, Z), type === 'arrow' ? 20 : 1));
    }
    expect(items.ofTypes(types)).toEqual(scan());
    core.destroy(made[0] as EntityId, 'test');
    core.split(made[2] as EntityId, 5);
    core.destroy(made[6] as EntityId, 'test');
    w.spawnItem('helm', 'iron', w.index(10, 12, Z));
    expect(items.ofTypes(types)).toEqual(scan());
    w.step(3);
    expect(items.ofTypes(types)).toEqual(scan());
  });
});

describe("13: one more item in a container's contents", () => {
  it('leaves them as a push and a sort would', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 500 }), { maxLength: 40 }), fc.integer({ min: 1, max: 500 }), fc.boolean(), (raw, id, sorted) => {
      const contents = sorted ? raw.slice().sort((a, b) => a - b) : raw.slice();
      const expected = [...contents, id].sort((a, b) => a - b);
      withOne(contents, id);
      expect(contents).toEqual(expected);
    }));
  });
});

describe('14: the buildings of a tag and the tile of linked furniture, kept while no building changes', () => {
  it('answer as a read of every building, at once after a building is placed or removed', () => {
    const w = new TestWorld({ seed: 't1161-tags', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const b = w.readers.of<BuildingsReader>('14');
    const store = (w.game.world.scheduler.byId('14') as unknown as BuildingsSystem).buildings;
    const scan = (tag: string): EntityId[] => store.all().filter((id) => store.row(store.get(id)?.type ?? 0).tags.includes(tag));
    const before = b.byTag('sleep');
    expect(before).toEqual(scan('sleep'));
    const bed = w.build('bed', w.index(20, 20, Z), 'oak');
    expect(b.byTag('sleep')).toEqual(scan('sleep'));
    expect(b.byTag('sleep')).toContain(bed);
    // A fresh array each time: a caller's change does not reach the next.
    b.byTag('sleep').length = 0;
    expect(b.byTag('sleep')).toContain(bed);
    expect(before).not.toContain(bed);
  });
});

describe('13: the barrelled drinks a dwarf reaches, kept by its area', () => {
  it('finds what the search found before as the walls, the barrels and the reservations change, and asks nothing again of drinks out of reach', () => {
    const w = new TestWorld({ seed: 't1161-reach', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const system = w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
    const core = system.core;
    // Underground, in the rock: a store room at (10..15, 10..14) and a pocket at (40..42, 40..42), apart.
    w.digRoom(10, 10, DEEP, 6, 5);
    w.digRoom(40, 40, DEEP, 3, 3);
    for (let y = 9; y <= 43; y += 1) for (let x = 9; x <= 43; x += 1) w.discover(w.index(x, y, DEEP));
    w.zone('stockpile', rect(w, 10, 10, DEEP, 6, 5));
    const barrels: EntityId[] = [];
    const drinks: EntityId[] = [];
    for (let k = 0; k < 12; k += 1) {
      const barrel = w.spawnItem('barrel', 'oak', w.index(10 + (k % 6), 10 + Math.floor(k / 6), DEEP));
      barrels.push(barrel);
      drinks.push(w.spawnItem('drink', 'ale', { containerId: barrel }, 5));
    }
    w.step(2);
    const host: SearchHost = { core, entities: w.readers.entities, spatial: () => w.readers.spatial,
      pathing: () => w.readers.pathing, stockpileAt: (t) => system.stockpiles.stockpileAt(t) };
    const search = new ItemSearch(host);
    const legacy = new LegacySearch(host);
    const opts: SearchOptions = { reservable: true, stockpiledContainerClass: 'barrel' };
    // (`anywhere`: the barrel may stand off a stockpile; the oracle has no such option.)
    const anywhere: SearchOptions = { ...opts, anywhere: true };
    const inside = w.index(41, 41, DEEP);
    const outside = w.index(12, 13, DEEP);
    const same = (): void => {
      for (const from of [inside, outside]) expect(search.findItem({ drinkable: true }, from, 'walker', opts)).toBe(legacy.findItem({ drinkable: true }, from, 'walker', opts));
    };
    same();
    expect(search.findItem({ drinkable: true }, inside, 'walker', opts)).toBe(0);
    // Out of reach: the second search from the pocket asks no drink whether it may be taken.
    const asked = vi.spyOn(search as unknown as { acceptable(...args: unknown[]): number }, 'acceptable');
    search.findItem({ drinkable: true }, inside, 'walker', opts);
    expect(asked.mock.calls.length).toBe(0);
    asked.mockRestore();
    // Reservations, a barrel moved into the pocket's reach and back, a corridor dug: each searched as before.
    for (let k = 0; k < 6; k += 1) core.reserve(drinks[k] as EntityId, 99);
    same();
    core.dropAt(barrels[11] as EntityId, w.index(40, 40, DEEP));
    same();
    expect(search.findItem({ drinkable: true }, inside, 'walker', anywhere)).toBe(drinks[11]);
    core.dropAt(barrels[11] as EntityId, w.index(15, 11, DEEP));
    expect(search.findItem({ drinkable: true }, inside, 'walker', anywhere)).toBe(0);
    // A corridor from the pocket to the store room.
    const granite = w.game.registry.table('materials').index('granite');
    for (let x = 16; x <= 39; x += 1) w.game.world.services.terrain.setKind(w.index(x, 12, DEEP), TileKind.Floor, granite);
    for (let y = 12; y <= 40; y += 1) w.game.world.services.terrain.setKind(w.index(40, y, DEEP), TileKind.Floor, granite);
    w.step(2);
    same();
    expect(search.findItem({ drinkable: true }, inside, 'walker', opts)).not.toBe(0);
  });
});
