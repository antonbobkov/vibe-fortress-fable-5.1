/**
 * T-1892, 24 § Hints: while the lesson has steps left the hints are held back, danger and the full stockpile
 * excepted, and after it they come one a day.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

/** A hall whose clock the test turns: its readers, with the calendar at a day of the first year (from 1) and an hour. */
function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < 4; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, FLAT_TEST_SURFACE_Z) });
  w.step(1);
  const r = w.readers;
  const at = (day: number, hour = 0): ReaderSet => ({
    has: r.has.bind(r), of: r.of.bind(r), entities: r.entities, map: r.map, pathing: r.pathing,
    calendar: { tick: (day - 1) * TICKS_PER_DAY + hour * (TICKS_PER_DAY / 24), hour, year: 1, season: Math.floor((day - 1) / DAYS_PER_SEASON), dayOfSeason: ((day - 1) % DAYS_PER_SEASON) + 1 },
  } as unknown as ReaderSet);
  const ui = defaultUiState(FLAT_TEST_SURFACE_Z);
  const log = new AnnouncementLog(strings, registry);
  const engine = new HintEngine(registry, ui, log);
  // What this bare hall always lacks is no matter here.
  for (const id of ['hint_dig', 'hint_still', 'hint_food', 'hint_hunter']) engine.known(id);
  const tips = (): string[] => log.lines.filter((line) => line.text.startsWith('☼')).map((line) => line.text);
  /** The hourly look at each of a day's hours. */
  const day = (n: number, ...events: GameEvent[]): string[] => {
    const before = tips().length;
    for (let hour = 0; hour < 24; hour += 1) engine.onEvents([...(hour === 0 ? events : []), { type: 'HourPassed' } as GameEvent], at(n, hour));
    return tips().slice(before);
  };
  return { ui, log, engine, tips, day, at };
}

const start = (id: string): string => `☼ ${strings.get(`hint.${id}`).split(/[.{]/)[0]!}`;

describe('T-1892 the hints wait for the lesson', () => {
  it('a hall without the lesson has its tips on the days it always had', () => {
    const f = hall('t1892-plain');
    expect(f.day(2)).toEqual([]);
    expect(f.day(3)).toEqual([expect.stringContaining(start('hint_shelter'))]);
    expect(f.ui.hintHold).toBeNull();
    expect(f.day(20)).toEqual(['☼ ' + strings.get('hint.hint_winter', { days: 65 })]);
    expect(f.day(26)).toEqual([expect.stringContaining(start('hint_depot'))]);
    expect('hintHold' in toSaved(f.ui, [])).toBe(false);
  });

  it('holds them while the lesson runs, tells the danger at once, and brings the rest one a day after it', () => {
    const f = hall('t1892-lesson');
    f.engine.lesson = () => true;
    expect(f.day(3)).toEqual([]);
    // An event of its own time is kept with its words; a panel's own letter is told when it next happens.
    expect(f.day(4, { type: 'AnimalBorn', species: 'dog' } as unknown as GameEvent)).toEqual([]);
    expect(f.engine.show('hint_panel_letters', f.at(4).calendar.tick)).toBe(false);
    expect(f.day(5, { type: 'ThreatWarning' } as GameEvent)).toEqual([expect.stringContaining(start('hint_alert'))]);
    expect(f.day(20)).toEqual([]);
    expect(f.tips()).toHaveLength(1);
    // The lesson over: winter first, as its time runs out; then the litter; then what still holds.
    f.engine.lesson = () => false;
    expect(f.day(22)).toEqual(['☼ ' + strings.get('hint.hint_winter', { days: 63 })]);
    expect(f.day(23)).toEqual([expect.stringContaining('dog')]);
    // Nothing is lost by a save: what waits comes after it.
    const ui = defaultUiState(FLAT_TEST_SURFACE_Z);
    fromSaved(ui, toSaved(f.ui, []));
    expect(ui.hintHold).toEqual(f.ui.hintHold);
    expect(f.day(24)).toEqual([expect.stringContaining(start('hint_shelter'))]);
    expect(f.engine.show('hint_panel_letters', f.at(24, 23).calendar.tick)).toBe(false);
    expect(f.day(25)).toEqual([]);
    expect(f.ui.hintHold).toBeNull();
    expect(f.engine.show('hint_panel_letters', f.at(25, 23).calendar.tick)).toBe(true);
  });

  it('a lesson left standing does not hold them past the first spring', () => {
    const f = hall('t1892-standing');
    f.engine.lesson = () => true;
    f.engine.onEvents([{ type: 'AnimalBorn', species: 'dog' } as unknown as GameEvent], f.at(10));
    expect(f.day(DAYS_PER_SEASON)).toEqual([]);
    expect(f.day(DAYS_PER_SEASON + 1)).toEqual([expect.stringContaining(start('hint_depot'))]);
    expect(f.day(DAYS_PER_SEASON + 2)).toEqual([expect.stringContaining('dog')]);
  });
});
