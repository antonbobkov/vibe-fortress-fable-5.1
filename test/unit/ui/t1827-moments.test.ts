/**
 * T-1827, items 2, 3, 4 and 11 (play-test 60): moments that went by in a grey line stop the game once and have a key to go
 * there; dying of thirst behind a wall stops the clock; the count at the harvest fire is of who sits there; and fine stone
 * bought says which order would take it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { Speed } from '@ui/status';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const state = { speed: 4 as Speed, speeds: [] as Speed[], centred: [] as number[] };
  const layout = computeLayout(80, 42, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c),
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; state.speeds.push(s); },
    pan: () => {}, changeZ: () => {}, centerOn: (x, y, z) => { state.centred.push(w.index(x, y, z)); }, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  const reader = <T extends object>(id: string, over: Partial<T>): void => { Object.assign(w.readers.of<T>(id), over); };
  return { w, state, screen, reader, last: () => screen.log.lines.at(-1)! };
}
const ev = (e: Record<string, unknown>): GameEvent => e as unknown as GameEvent;

describe('item 2: the chance to look', () => {
  it('the embers lifted stop the game once, and [v] goes to who carries them', () => {
    const f = setup('t1827-embers');
    const [from, on] = [f.w.index(10, 10, Z), f.w.index(18, 10, Z)];
    const id = f.w.spawnDwarf({ at: on, name: 'Orm Grimwall' });
    f.w.step(1);
    expect(f.screen.key(press('v'))).toBe(false);
    f.reader('10', { embers: () => ({ carrierId: id, walkers: [] }) });
    f.screen.onEvents([ev({ type: 'EmbersLifted', dwarfId: id, tile: from, came: 0, walk: 'alone' })]);
    expect(f.state.speeds).toEqual([1, 0]);
    expect(f.screen.pinned).toBe(f.last());
    expect(f.last().text).toContain('[v] watches. [Space] goes on.');
    expect(f.state.centred).toEqual([from]);
    f.screen.key(press('v'));
    expect(f.state.centred.length).toBe(2);
    expect(f.screen.pinned).toBeNull();
  });

  it('with no auto-pause nothing stops, and the line still names the key; a guest who waits stops it again', () => {
    const f = setup('t1827-harvest');
    const fire = f.w.index(20, 20, Z);
    f.screen.settings.autoPauseDanger = false;
    f.screen.onEvents([ev({ type: 'HarvestCalled', hall: 3, where: 'fire', tile: fire })]);
    expect([f.state.speeds, f.state.centred, f.screen.pinned]).toEqual([[], [fire], null]);
    expect(f.last().text).toBe('The harvest fire is lit, and the hall is called out to it. [v] watches.');
    f.screen.settings.autoPauseDanger = true;
    const runa = f.w.spawnDwarf({ at: f.w.index(5, 5, Z), name: 'Runa Brightfell' });
    f.screen.onEvents([ev({ type: 'GuestLine', id: runa, line: 'waits', name: 'Runa Brightfell', hours: 6 })]);
    expect(f.state.speed).toBe(0);
    expect(f.screen.pinned?.text).toContain('Runa Brightfell is still at the door');
  });
});

it('item 3: dying of thirst, shut in, stops the clock for the first of a day, and not again the day after', () => {
  const f = setup('t1827-thirst');
  const deep = Z - 2;
  f.w.digRoom(30, 12, deep, 3, 1);
  const shut = [30, 32].map((x, k) => f.w.spawnDwarf({ at: f.w.index(x, 12, deep), name: ['Arne Elkcrown', 'Alva Hawkroot'][k]! }));
  f.w.spawnItem('drink', 'ale', f.w.index(13, 10, Z), 10);
  f.w.step(1);
  const thirst = (id: EntityId): void => f.screen.onEvents([ev({ type: 'Starving', id, need: 'thirst' })]);
  const at = (day: number, more = 0): void => f.w.game.world.calendar.setTick(day * TICKS_PER_DAY + more);
  at(10);
  thirst(shut[0]!);
  expect([f.last().severity, f.state.speed, f.screen.pinned]).toEqual(['danger', 0, f.last()]);
  f.state.speed = 4;
  at(10, 60);
  thirst(shut[1]!);
  expect([f.last().severity, f.state.speed]).toEqual(['alert', 4]);
  at(11);
  thirst(shut[0]!);
  expect(f.state.speed).toBe(4);
  expect(f.screen.log.lines.filter((l) => l.key === 'announce.thirsting_shut_in').map((l) => l.days ?? 1).sort()).toEqual([1, 2]);
  // With the pause off it is told in red, and nothing stops.
  f.screen.settings.autoPauseDanger = false;
  at(20);
  thirst(shut[0]!);
  expect([f.last().severity, f.state.speed]).toEqual(['danger', 4]);
});

it('item 4: the count of the harvest evening goes on with those who come later', () => {
  const f = setup('t1827-count');
  const guests: EntityId[] = [1, 2, 3, 4];
  f.reader('10', { feasting: () => ({ until: 1e9, guests }) });
  const tile: TileIndex = f.w.index(20, 20, Z);
  f.screen.onEvents([ev({ type: 'HarvestEvening', grade: 'bare', indoors: '', came: 4, hall: 11, kinds: [], extras: [], ale: 0, best: 0, tile })]);
  const line = f.last();
  expect(line.text).toContain('4 of 11 came.');
  guests.push(5, 6, 7, 8);
  f.screen.onEvents([ev({ type: 'HourPassed', hour: 23 })]);
  expect(line.text).toContain('8 of 11 came.');
  f.reader('10', { feasting: () => null });
  guests.push(9);
  f.screen.onEvents([ev({ type: 'HourPassed', hour: 24 })]);
  expect(line.text).toContain('8 of 11 came.');
});

it('item 11: fine stone bought names the order that would take it, once a season, and is quiet about one that names its stone', () => {
  const f = setup('t1827-marble');
  const depot = f.w.build('trade_depot', f.w.index(20, 20, Z), 'granite');
  const mason = f.w.build('mason', f.w.index(30, 20, Z), 'granite');
  const at = f.w.game.world.entities.get(depot, C.Building)!.footprint[0]!;
  f.reader('20', { activeCaravan: () => ({ civ: 'dwarves', state: 'atDepot', daysRemaining: 3, depotId: depot }) });
  const traded = ev({ type: 'TradeCompleted', civ: 'dwarves', givenValue: 1, receivedValue: 1 });
  const told = (): string[] => f.screen.log.lines.filter((l) => l.key === 'announce.fine_stone').map((l) => l.text);
  f.w.spawnItem('raw_stone', 'marble', at, 6);
  const order = (materialFilter: string | null): void => { const shop = f.w.game.world.entities.get(mason, C.Workshop)!; const recipe = f.w.game.registry.table('recipes').index('make_chair_stone');
    f.w.game.world.entities.add(mason, C.Workshop, { ...shop, orders: [{ recipe, remaining: 2, mode: 'once', threshold: 0, priority: 5, materialFilter }] }); };
  f.screen.onEvents([traded]);
  order('granite');
  f.screen.onEvents([traded]);
  expect(told()).toEqual([]);
  order(null);
  f.screen.onEvents([traded]);
  expect(told()).toEqual(['Marble (6 pieces) has come in, and the order "Chair" takes any stone there is. [o], then [f] on the order, names its stone.']);
  f.w.step(1);
  f.screen.onEvents([traded]);
  expect(told()).toHaveLength(1);
});
