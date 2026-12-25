/** T-1595: `findItems` with `onePerTile` finds in one pass what `findItem` finds one at a time with the tiles so far refused. */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { ItemFlag } from '@core/components';
import type { ItemFilter, ItemsReader, ItemsSystem, SearchOptions } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';

/** What a dwarf's search for the nearest places of food and drink did before. */
function placeByPlace(reader: ItemsReader, filter: ItemFilter, count: number, from: number, opts: SearchOptions): number[] {
  const found: number[] = [];
  const taken = new Set<number>();
  const allowedTile = (t: number): boolean => !taken.has(t) && (opts.allowedTile === undefined || opts.allowedTile(t));
  while (found.length < count) {
    const id = reader.findItem(filter, from, 'walker', { ...opts, allowedTile });
    if (id === 0) break;
    found.push(id);
    taken.add(reader.tileOf(id));
  }
  return found;
}

describe('T-1595 the nearest places in one pass', () => {
  const w = new TestWorld({ seed: 't1595-places', world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  const reader = w.readers.of<ItemsReader>('13');
  // Several meals and drinks to a tile, at every ring, loose and in barrels, some forbidden; the wagon's through the stock index.
  for (let k = 0; k < 90; k += 1) {
    const at = w.index(6 + ((k * 37) % 84), 6 + ((k * 53) % 84), Z);
    const meal = w.spawnItem('easy_meal', 'dimcap', at);
    w.spawnItem('easy_meal', 'dimcap', at);
    if (k % 5 === 0) w.items.setFlag(meal, ItemFlag.Forbidden, true);
    if (k % 4 !== 0) continue;
    const barrel = w.spawnItem('barrel', 'oak', at);
    for (let n = 0; n < 3; n += 1) expect(w.items.putIn(w.spawnItem('drink', 'ale', at), barrel)).toBe(true);
  }
  w.step(1);
  const starts = [w.index(48, 48, Z), w.index(8, 8, Z), w.index(88, 20, Z)];

  it('gives the same items in the same order', () => {
    const near = (t: number): boolean => w.map.xOf(t) < 40;
    const nowhere = (): boolean => false;
    for (const from of starts) for (const filter of [{ edible: true }, { edible: true, category: 'food/meal' }, { drinkable: true }] as ItemFilter[]) {
      for (const opts of [{}, { allowedTile: near }, { allowedTile: nowhere }, { stockpiledContainerClass: 'barrel', anywhere: true }] as SearchOptions[]) {
        for (const count of [1, 8, 1000]) {
          const reservable = { reservable: true, ...opts };
          const places = placeByPlace(reader, filter, count, from, reservable);
          if (opts.allowedTile === undefined && filter.drinkable === true) expect(places.length).toBeGreaterThanOrEqual(Math.min(count, 8));
          expect(reader.findItems(filter, count, from, 'walker', { ...reservable, onePerTile: true })).toEqual(places);
        }
      }
    }
  });

  it('reads each ring once', () => {
    const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
    const rings = vi.spyOn(core, 'radiusItems');
    reader.findItems({ edible: true }, 8, starts[0] as number, 'walker', { reservable: true, onePerTile: true });
    expect(rings.mock.calls.length).toBeLessThanOrEqual(5);
    rings.mockRestore();
  });
});
