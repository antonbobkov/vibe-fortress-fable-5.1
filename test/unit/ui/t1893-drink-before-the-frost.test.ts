/**
 * T-1893, 24 § Announcements and the log, Drink runs low: from the middle of autumn water that winter freezes is no
 * drink for the hall, and it is told that its drink runs low while there is time to brew.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { AnnouncementLog } from '@ui/announcements';
import { drinkNews, drinkWords, lowStocks } from '@ui/drink-low';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
const AUTUMN = 56;
const LOW = 'Drink is running low: 10 left, about 3 days for 10 dwarves. The water outside freezes in winter. There is no still to brew more.';

/** Ten dwarves by a pool under the open sky, three days of ale in their stores, on this day of the year (from 0). */
function hall(seed: string, day: number, ale = 10): { w: TestWorld; pool: TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: day * TICKS_PER_DAY });
  for (let k = 0; k < 10; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
  if (ale > 0) w.spawnItem('drink', 'ale', w.index(25, 24, Z), ale);
  w.spawnItem('easy_meal', 'granite', w.index(26, 24, Z), 100);
  const pool = water(w, 24, 30);
  w.step(1);
  return { w, pool };
}

/** Water a level down with the way to it open above. */
function water(w: TestWorld, x: number, y: number): TileIndex {
  const { terrain } = w.game.world.services;
  const at = w.index(x, y, Z - 1);
  terrain.setKind(at, TileKind.Floor, w.game.registry.table('materials').index('granite'));
  terrain.setKind(w.index(x, y, Z), TileKind.Open, 0);
  w.map.fluid[at] = 7;
  return at;
}

const words = (w: TestWorld): string | null => {
  const { drink } = lowStocks(w.readers);
  return drink === null ? null : drinkWords({ readers: w.readers, registry: w.game.registry, strings }, drink).text;
};

describe('T-1893 the drink before the frost', () => {
  it('a hall by a brook is told from Autumn 14 on, by an alert, and not before', () => {
    expect(words(hall('t1893-summer', 40).w)).toBeNull();
    expect(words(hall('t1893-early', AUTUMN + 12).w)).toBeNull();
    const { w, pool } = hall('t1893-brook', AUTUMN + 13);
    expect(w.map.hasFlag(pool, TileFlag.Outdoor)).toBe(true);
    expect(words(w)).toBe(LOW);
    const first = drinkNews(w.readers, lowStocks(w.readers), null);
    expect(first).toMatchObject({ told: { level: 1 }, tell: { left: 10, freezes: true } });
    expect(new AnnouncementLog(strings, w.game.registry).drinkAlert(w.readers, first.tell!, 1).severity).toBe('alert');
    // Said once: not again when the last of it goes, and once more when the frost has come and there is nothing to drink.
    const gone = hall('t1893-gone', AUTUMN + 20, 0).w;
    expect(words(gone)).toMatch(/^The drink is gone\. 10 dwarves drink water at .* The water outside freezes in winter\. /);
    expect(drinkNews(gone.readers, lowStocks(gone.readers), first.told).tell).toBeNull();
    const none = { food: false, drink: { left: 0, away: 0, dwarves: 10 } };
    expect(drinkNews(gone.readers, none, first.told)).toMatchObject({ told: { level: 2 }, tell: { left: 0 } });
  });

  it('a hall that was told in summer that it drinks from the brook is told again before the frost', () => {
    const { w } = hall('t1893-told', AUTUMN + 13, 0);
    expect(drinkNews(w.readers, lowStocks(w.readers), { level: 0, tick: w.tick - 5 * TICKS_PER_DAY })).toMatchObject({ told: { level: 1 }, tell: { freezes: true } });
  });

  it('water that winter leaves still counts: under a roof, and in a place without frost', () => {
    const roofed = hall('t1893-roofed', AUTUMN + 13);
    roofed.w.digRoom(40, 40, Z - 3, 3, 1);
    roofed.w.map.fluid[roofed.w.index(42, 40, Z - 3)] = 7;
    // Covered water never freezes (04), however cold its tile.
    roofed.w.forceTemperature(roofed.w.index(42, 40, Z - 3), -5);
    roofed.w.step(1);
    const dwarves = roofed.w.readers.of<DwarvesReader>('10');
    // From a tile beside it, as nobody has dug a way down: the pool under the sky is no such water, this one is.
    expect(dwarves.drinkingWater(roofed.w.index(40, 40, Z - 3), true)).toBe(roofed.w.index(41, 40, Z - 3));
    expect(dwarves.drinkingWater(roofed.w.index(24, 28, Z))).toBeGreaterThanOrEqual(0);
    expect(dwarves.drinkingWater(roofed.w.index(24, 28, Z), true)).toBe(-1);
    const warm = hall('t1893-warm', AUTUMN + 13);
    warm.w.forceTemperature(warm.pool, 6);
    expect(words(warm.w)).toBeNull();
  });

  it('a hall with a well over water that does not freeze is not told, and one whose well stands over the brook is', () => {
    const { w } = hall('t1893-well', AUTUMN + 13);
    expect(words(w)).toBe(LOW);
    const { terrain } = w.game.world.services;
    const granite = w.game.registry.table('materials').index('granite');
    // A shaft down to a dug cistern, its water beside the shaft's foot and under it, with a roof over all of it but the shaft.
    const shaft = (x: number, y: number, roof: boolean): void => {
      terrain.setKind(w.index(x, y, Z - 2), TileKind.Floor, granite);
      terrain.setKind(w.index(x, y, Z - 1), TileKind.Open, 0);
      terrain.setKind(w.index(x, y, Z), TileKind.Open, 0);
      if (roof) terrain.setKind(w.index(x, y, Z + 1), TileKind.Floor, granite);
      w.map.fluid[w.index(x, y, Z - 2)] = 7;
      w.build('well', w.index(x, y, Z), 'granite');
      w.step(1);
    };
    shaft(30, 30, false);
    expect(words(w)).toBe(LOW);
    shaft(34, 30, true);
    expect(words(w)).toBeNull();
  });
});
