/**
 * T-1256: in a big fortress "Stockpile #3 (Drink) is full." came almost every day, as dwarves took a
 * drink and the brewers filled the pile again; "is full" was 96 of the log's 376 lines (play-test 16,
 * finding 4). A full stockpile is now told once a season: a line of the same pile already in the log
 * from this season takes the repeat silently (24 § Announcements and the log, `LOG_SEASON_NOTES`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { AnnouncementLog, type LogLine } from '@ui/announcements';
import { defaultUiState, fromSaved, toSaved, type SavedUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const at = (day: number, hour = 2): number => day * TICKS_PER_DAY + hour * 50;
const full = (id: EntityId): GameEvent => ({ type: 'StockpileFull', id }) as unknown as GameEvent;

function setup(seed: string): { w: TestWorld; log: AnnouncementLog; food: EntityId; wood: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const food = w.zone('stockpile', [w.index(30, 30, z), w.index(31, 30, z)]);
  const wood = w.zone('stockpile', [w.index(30, 34, z), w.index(31, 34, z)]);
  // Something lies on every tile: a pile whose tiles are only promised to haulers is not told full (T-1641).
  for (const y of [30, 34]) for (const x of [30, 31]) w.spawnItem('raw_stone', 'granite', w.index(x, y, z), 1);
  w.step(1);
  expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: food, filter: 'food' })).toMatchObject({ ok: true });
  expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: wood, filter: 'wood' })).toMatchObject({ ok: true });
  // And something of each kind lies outside for want of room (T-1793).
  w.spawnItem('raw_meat', 'boar_meat', w.index(50, 30, z), 1);
  w.spawnItem('log', 'pine', w.index(50, 34, z), 1);
  w.step(20);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return { w, log, food, wood };
}

const fullLines = (log: AnnouncementLog): string[] => log.lines.filter((l) => l.key === 'announce.stockpile_full').map((l) => l.text);

describe('T-1256 a full stockpile is told once a season', () => {
  it('a pile full on five days running, twice a day, is one line', () => {
    const { w, log, food } = setup('t1256-five-days');
    const first = log.announce(full(food), w.readers, at(2));
    expect(first?.line.text).toBe('Stockpile #1 (Food) is full.');
    for (let day = 2; day < 7; day += 1) {
      log.append('note', `Note of day ${day}.`, at(day, 1));
      if (day > 2) expect(log.announce(full(food), w.readers, at(day))).toBeNull();
      expect(log.announce(full(food), w.readers, at(day, 10))).toBeNull();
    }
    expect(fullLines(log)).toEqual(['Stockpile #1 (Food) is full.']);
    expect(log.lines.find((l) => l.key === 'announce.stockpile_full')?.count).toBe(1);
  });

  it('another pile is told for itself, and the next season tells each again', () => {
    const { w, log, food, wood } = setup('t1256-piles');
    log.announce(full(food), w.readers, at(3));
    expect(log.announce(full(wood), w.readers, at(4))?.line.text).toBe('Stockpile #2 (Wood) is full.');
    expect(log.announce(full(food), w.readers, at(DAYS_PER_SEASON - 1))).toBeNull();
    expect(log.announce(full(food), w.readers, at(DAYS_PER_SEASON))?.line.text).toBe('Stockpile #1 (Food) is full.');
    expect(fullLines(log)).toEqual(['Stockpile #1 (Food) is full.', 'Stockpile #2 (Wood) is full.', 'Stockpile #1 (Food) is full.']);
  });

  it('a loaded log keeps the season\'s line, and a repeat after the load adds none', () => {
    const { w, log, food } = setup('t1256-load');
    log.announce(full(food), w.readers, at(5));
    const saved = JSON.parse(JSON.stringify(toSaved(defaultUiState(z), log.lines))) as SavedUiState;
    const loaded = new AnnouncementLog(strings, w.game.registry);
    loaded.register(w.game.world.registrations.announcements);
    loaded.lines.push(...(fromSaved(defaultUiState(z), saved) as LogLine[]));
    expect(loaded.announce(full(food), w.readers, at(9))).toBeNull();
    expect(fullLines(loaded)).toEqual(['Stockpile #1 (Food) is full.']);
  });
});
