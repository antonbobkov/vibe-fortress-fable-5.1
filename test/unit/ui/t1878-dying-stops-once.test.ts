/**
 * T-1878, 24 § Announcements and the log, Starving: the first time in a dry or a hungry spell that several are dying of it
 * the game stops, once, and the line says what can be done.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { NEED_MAX, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { DIRE_LEAST, DIRE_MOST, DIRE_SPELL_DAYS } from '@ui/constants';
import { severalOf } from '@ui/dire-need';
import type { Speed } from '@ui/status';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

function setup(seed: string, dwarves: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const state = { speed: 4 as Speed, stops: 0 };
  const layout = computeLayout(80, 42, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c),
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; if (s === 0) state.stops += 1; },
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  const ids: EntityId[] = [];
  for (let n = 0; n < dwarves; n += 1) ids.push(w.spawnDwarf({ at: w.index(10 + n, 10, Z), name: `D${n} Stone` }));
  w.step(1);
  screen.settings.autoPauseAlert = false;
  /** `n` of them come to the end of the need, one after another, on a day at an hour. */
  const dying = (need: 'thirst' | 'hunger', n: number, day: number, hour = 1): void => {
    w.game.world.calendar.setTick(day * TICKS_PER_DAY + hour * 50);
    for (const id of ids.slice(0, n)) {
      w.setNeed(id, need, NEED_MAX);
      screen.onEvents([{ type: 'Starving', id, need } as unknown as GameEvent]);
    }
    if (state.speed === 0) state.speed = 4;
  };
  const line = (): (typeof screen.log.lines)[number] => screen.log.lines.filter((l) => l.key?.startsWith('announce.thirsting') === true || l.key?.startsWith('announce.starving') === true).at(-1)!;
  return { w, state, screen, host, ids, dying, line };
}

describe('T-1878 several dying at once', () => {
  it('several goes by the size of the hall', () => {
    expect([1, 2, 7, 15, 25, 40, 50, 200].map(severalOf)).toEqual([1, 2, DIRE_LEAST, 3, 5, 8, DIRE_MOST, DIRE_MOST]);
  });

  it('stops the game once in a dry spell, in red, with what to do', () => {
    const f = setup('t1878-thirst', 8);
    f.dying('thirst', 2, 10);
    expect(f.state.stops).toBe(0);
    expect([f.line().severity, f.line().text]).toEqual(['alert', '2 dwarves are dying of thirst: D0, D1.']);
    f.dying('thirst', 3, 10, 3);
    expect(f.state.stops).toBe(1);
    expect(f.line().severity).toBe('danger');
    expect(f.line().text).toBe('3 dwarves are dying of thirst: D0, D1, D2. There is no still to brew more. Water does as well: a well, or a way to a brook or a pool.');
    // More of them the same day grow the line, and it keeps what to do; the days after it are news as ever.
    f.dying('thirst', 8, 10, 9);
    expect(f.line().text).toMatch(/^8 dwarves are dying of thirst: .*There is no still/);
    for (const day of [11, 12, 13, 16]) f.dying('thirst', 8, day);
    expect(f.state.stops).toBe(1);
    expect(f.line().severity).toBe('alert');
    // When nobody has been dying for some days the spell is over, and the next one stops it again.
    f.dying('thirst', 8, 16 + DIRE_SPELL_DAYS + 1);
    expect(f.state.stops).toBe(2);
  });

  it('counts those who are dying now, not those the day has named and who have drunk since', () => {
    const f = setup('t1878-drank', 8);
    f.dying('thirst', 2, 10);
    for (const id of f.ids) f.w.setNeed(id, 'thirst', 0);
    f.w.setNeed(f.ids[2]!, 'thirst', NEED_MAX);
    f.screen.onEvents([{ type: 'Starving', id: f.ids[2], need: 'thirst' } as unknown as GameEvent]);
    expect(f.line().text).toContain('3 dwarves are dying of thirst');
    expect(f.state.stops).toBe(0);
  });

  it('hunger is a spell of its own, and says the food at hand', () => {
    const f = setup('t1878-hunger', 8);
    f.dying('thirst', 3, 10);
    f.dying('hunger', 3, 10, 5);
    expect(f.state.stops).toBe(2);
    expect(f.line().text).toContain('Nothing to eat is at hand: dig down to a cavern, or trade with the next caravan.');
  });

  it('with drink in the hall it says how much, and where to look', () => {
    const f = setup('t1878-drink', 8);
    f.w.spawnItem('drink', 'ale', f.w.index(13, 14, Z), 7);
    f.w.step(1);
    f.dying('thirst', 3, 10);
    expect(f.line().text).toContain('There are 7 drinks in the hall: [u] says what each of them is at instead.');
  });

  it('follows the settings: with no auto-pause it is told in red and nothing stops', () => {
    const f = setup('t1878-settings', 8);
    f.screen.settings.autoPauseDanger = false;
    f.dying('thirst', 3, 10);
    expect([f.state.stops, f.line().severity]).toEqual([0, 'danger']);
    const g = setup('t1878-alerts', 8);
    Object.assign(g.screen.settings, { autoPauseDanger: false, autoPauseAlert: true });
    g.dying('thirst', 2, 10);
    const before = g.state.stops;
    g.w.setNeed(g.ids[2]!, 'thirst', NEED_MAX);
    g.screen.onEvents([{ type: 'Starving', id: g.ids[2], need: 'thirst' } as unknown as GameEvent]);
    expect([g.line().severity, g.state.stops]).toEqual(['danger', before + 1]);
  });

  it('a save keeps the spell, and one with none keeps nothing of it', () => {
    const f = setup('t1878-save', 8);
    expect(toSaved(f.host.ui, [])).not.toHaveProperty('dire');
    f.dying('thirst', 3, 10);
    const again = defaultUiState(Z);
    fromSaved(again, JSON.parse(JSON.stringify(toSaved(f.host.ui, []))));
    expect(again.dire).toEqual(f.host.ui.dire);
    expect(again.dire.thirst?.told).toBe(true);
  });
});
