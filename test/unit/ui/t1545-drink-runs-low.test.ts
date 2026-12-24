/**
 * T-1545 (play-test 35, finding 4): 39 dwarves drank their barrels dry, and the first word was "2 dwarves
 * are dying of thirst". Drink that runs low is told once, with why no more comes; the stock bar colours it;
 * a hall with water in reach is told only when none is left; and the line of the dying is news only as it doubles.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { drinkNews, drinkWords, lowStocks, type DrinkTold } from '@ui/drink-low';
import { stockEntries } from '@ui/stock-bar';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

/** Ten dwarves on the second day, `drink` units of ale and `food` meals beside them. */
function hall(seed: string, drink: number, startTick = 2 * TICKS_PER_DAY) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  const ids = Array.from({ length: 10 }, (_, k) => w.spawnDwarf({ at: w.index(20 + k, 20, Z), name: `D${k} Stone` }));
  const ale = drink === 0 ? 0 : w.spawnItem('drink', 'ale', w.index(25, 24, Z), drink);
  w.spawnItem('easy_meal', 'granite', w.index(26, 24, Z), 100);
  w.step(1);
  const env = { readers: w.readers, registry: w.game.registry, strings };
  const words = (): string | null => { const low = lowStocks(w.readers).drink; return low === null ? null : drinkWords(env, low).text; };
  return { w, ids, ale, env, words };
}

describe('T-1545 drink that runs low is told before it is gone', () => {
  it('is low under five days of drinking, by the drink the hall can get at, and not on the first day', () => {
    // Ten dwarves drink a unit each three days: five days take 17.
    expect(hall('t1545-enough', 17).words()).toBeNull();
    expect(hall('t1545-first-day', 0, 0).words()).toBeNull();
    expect(hall('t1545-low', 16).words()).toBe('Drink is running low: 16 left, about 5 days for 10 dwarves. There is no still to brew more.');
    expect(hall('t1545-last', 1).words()).toBe('Drink is running low: 1 left, not a day for 10 dwarves. There is no still to brew more.');
    // Forbidden drink, and drink behind a wall, is no drink of the hall's.
    const f = hall('t1545-forbidden', 10);
    f.w.game.world.applyCommand({ type: 'ForbidItem', itemId: f.ale, on: true });
    expect(f.words()).toBe('There is no drink left for 10 dwarves, and no water in reach. Another 10 cannot be had: locked away, forbidden or at the depot. There is no still to brew more.');
    const g = hall('t1545-walled', 10);
    g.w.digRoom(40, 40, Z - 2, 2, 1);
    g.w.spawnItem('drink', 'ale', g.w.index(40, 40, Z - 2), 30);
    g.w.step(1);
    expect(g.words()).toContain('10 left, about 3 days for 10 dwarves. Another 30 cannot be had');
  });

  it('says why the still brews no more', () => {
    const { w, words } = hall('t1545-still', 10);
    const still = w.build('still', w.index(30, 30, Z), 'granite');
    w.step(1);
    expect(words()).toContain('No brew is ordered at Still #1: [o] orders one.');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'maintain', threshold: 5 } })).toMatchObject({ ok: true });
    expect(words()).toContain('Still #1 is asked to keep only 5: [o] asks for more.');
    w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'maintain', threshold: 50 } });
    expect(words()).toContain('Still #1 waits for brewable plant: 0 in stock, and a brew takes 4.');
    w.spawnItem('plant_food', 'sweetroot', w.index(31, 33, Z), 8);
    expect(words()).toContain('Still #1 waits for an empty barrel.');
    w.spawnItem('barrel', 'oak', w.index(32, 33, Z));
    expect(words()).toMatch(/(More is ordered|The brew) at Still #1/);
  });

  it('T-1560: where the hall has water to drink it is told once, by a note, when no drink is left', () => {
    const { w, words, ale } = hall('t1545-brook', 10);
    expect(words()).toContain('Drink is running low');
    const pool = w.index(24, 30, Z - 1);
    w.game.world.services.terrain.setKind(pool, TileKind.Floor, w.game.registry.table('materials').index('granite'));
    w.game.world.services.terrain.setKind(w.index(24, 30, Z), TileKind.Open, 0);
    w.map.fluid[pool] = 7;
    w.step(1);
    expect(words()).toBeNull();
    w.game.world.applyCommand({ type: 'ForbidItem', itemId: ale, on: true });
    expect(words()).toMatch(/^The drink is gone\. 10 dwarves drink water at \(\d+,\d+,z\d+\) instead, about \d tiles away, and nobody likes it\. .*There is no still to brew more\.$/);
    const low = lowStocks(w.readers);
    expect(stockEntries(w.readers, w.game.registry, strings, low).filter((e) => e.low !== undefined).map((e) => e.key)).toEqual(['drink']);
    const first = drinkNews(w.readers, low, null);
    expect(first).toMatchObject({ told: { level: 0 }, tell: { left: 0 } });
    expect(drinkNews(w.readers, low, first.told).tell).toBeNull();
    const log = new AnnouncementLog(strings, w.game.registry);
    expect(log.drinkAlert(w.readers, first.tell!, 1).severity).toBe('note');
    // The brook freezes: no water and no drink is news again, and an alert.
    w.map.fluid[pool] = 0;
    w.step(1);
    const dry = drinkNews(w.readers, lowStocks(w.readers), first.told);
    expect(dry).toMatchObject({ told: { level: 2 } });
    expect(log.drinkAlert(w.readers, dry.tell!, 2)).toMatchObject({ severity: 'alert' });
  });

  it('is told once as it runs low and once when none is left, and again after twice the mark or a season', () => {
    const { w } = hall('t1545-news', 0);
    const at = (left: number, tick: number, told: DrinkTold | null) => drinkNews({ ...w.readers, has: w.readers.has.bind(w.readers), of: w.readers.of.bind(w.readers), entities: w.readers.entities, map: w.readers.map, pathing: w.readers.pathing, calendar: { ...w.readers.calendar, tick } } as unknown as typeof w.readers,
      { food: false, drink: { left, away: 0, dwarves: 10 } }, told);
    const first = at(16, 5000, null);
    expect(first.tell).not.toBeNull();
    expect(at(12, 5200, first.told).tell).toBeNull();
    const out = at(0, 9000, first.told);
    expect(out.tell).not.toBeNull();
    expect(at(0, 9100, out.told).tell).toBeNull();
    expect(at(3, 9100, out.told).tell).toBeNull();
    expect(at(3, 9000 + DAYS_PER_SEASON * TICKS_PER_DAY, out.told).tell).not.toBeNull();
    // Over the mark but under twice it the line stays told; at twice it is new again.
    expect(drinkNews(w.readers, { food: false, drink: null }, first.told).told).toEqual(first.told);
    w.spawnItem('drink', 'ale', w.index(25, 25, Z), 34);
    expect(drinkNews(w.readers, { food: false, drink: null }, first.told).told).toBeNull();
    // What was told is saved, and an older save has told nothing.
    const ui = defaultUiState(Z);
    ui.drinkTold = { level: 1, tick: 5000 };
    const saved = toSaved(ui, []);
    const loaded = defaultUiState(Z);
    fromSaved(loaded, saved);
    expect(loaded.drinkTold).toEqual({ level: 1, tick: 5000 });
  });

  it('marks the food and the drink of the stock bar, each by its own mark', () => {
    const { w } = hall('t1545-bar', 10);
    const low = (): string[] => stockEntries(w.readers, w.game.registry, strings, lowStocks(w.readers)).filter((e) => e.low !== undefined).map((e) => e.key);
    expect(low()).toEqual(['drink']);
    expect(stockEntries(w.readers, w.game.registry, strings).some((e) => e.low !== undefined)).toBe(false);
  });

  it('the line of the dying is news as it doubles or half a day on, and names six', () => {
    const { w, ids } = hall('t1545-dying', 0);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const day = 5 * TICKS_PER_DAY;
    const news = ids.map((id: EntityId, k) => log.announce({ type: 'Starving', id, need: 'thirst' } as GameEvent, w.readers, day + k)?.folded !== true);
    expect(news.map((is, k) => (is ? k + 1 : 0)).filter((n) => n > 0)).toEqual([1, 2, 4, 8]);
    expect(log.lines.map((l) => l.text)).toEqual(['10 dwarves are dying of thirst: D0, D1, D2, D3, D4, D5 and 4 more.']);
  });
});
