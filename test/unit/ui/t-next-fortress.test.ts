/**
 * 24 § State: another fortress, or an earlier save of this one, on the same screen: what was told, ordered and marked in
 * the game before is not remembered in this one.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { DwarvesReader } from '@systems/dwarves';
import type { PanelContext } from '@ui/panels/context';
import type { RoomSketch } from '@ui/room-plan';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const ev = (e: Record<string, unknown>): GameEvent => e as unknown as GameEvent;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', surfaceWildlife: 'none' });
  const state = { speed: 1 };
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => { w.submit(c); },
    speed: () => state.speed as 1, setSpeed: (s) => { state.speed = s; }, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0, prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  const dwarves = w.readers.of<DwarvesReader>('10').list();
  return { w, screen, state, dwarf: dwarves[0] as EntityId, other: dwarves[1] as EntityId, ctx: { readers: w.readers, registry: w.game.registry, strings } as unknown as PanelContext };
}

describe('the next fortress on the same screen', () => {
  it('flashes and stops the clock for its first starving dwarf, whenever one starved in the game before', () => {
    const { screen, state, dwarf, other } = setup('next-starving');
    screen.settings.autoPauseAlert = true;
    screen.onEvents([ev({ type: 'Starving', id: dwarf, need: 'thirst' })]);
    expect(state.speed).toBe(0);
    state.speed = 1;
    screen.resetSession();
    screen.onEvents([ev({ type: 'Starving', id: other, need: 'thirst' })]);
    expect(screen.log.lines.at(-1)?.severity).toBe('alert');
    expect(state.speed).toBe(0);
  });

  it('tells of what is told once, or once a day, as if nothing had been told', () => {
    const { screen, dwarf } = setup('next-once');
    const told = (): number => {
      screen.onEvents([ev({ type: 'SoldierCalled', id: dwarf, from: 'sleep' }), ev({ type: 'DeepsilverMined', tile: 5, minerId: dwarf })]);
      return screen.log.lines.filter((l) => l.key?.startsWith('announce.soldier_called') === true || l.key === 'announce.deepsilver_mined').length;
    };
    expect(told()).toBe(2);
    expect(told()).toBe(2);
    // As Game.enterFortress does: what a hall was told once is kept with its UI state (`onceTold`), which starts afresh with it.
    screen.resetSession();
    screen.resetHints();
    expect(screen.log.lines.length).toBe(0);
    expect(told()).toBe(2);
  });

  it('lays rooms where the game before had them, and marks nobody', () => {
    const { screen, ctx, dwarf } = setup('next-rooms');
    const tile = 100 as TileIndex;
    const { rooms } = screen.zones;
    rooms.remember(ctx, { tiles: [tile], digs: [], left: [], gaps: [], beds: [], door: null, rect: { x0: 4, x1: 6, y0: 2, y1: 4, z } } as unknown as RoomSketch);
    screen.units.marks.toggle(dwarf);
    expect(rooms.asked(ctx).has(tile)).toBe(true);
    expect(rooms.pattern(ctx)).not.toBeNull();
    screen.resetSession();
    expect(rooms.asked(ctx).size).toBe(0);
    expect(rooms.pattern(ctx)).toBeNull();
    expect(screen.units.marks.size).toBe(0);
  });
});
