/**
 * T-1637 (play-test 42): the first sight of a cavern and the midwinter feast passed in a grey line.
 * A cavern's first sight is an alert with a line of wonder that is true of the cave; it pauses, holds
 * its line and takes the view there. At the feast the game slows to normal speed and the view goes to
 * the hall; the dead have a line of their own. The view is never taken from a player in the middle of
 * something.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import type { Speed } from '@ui/status';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

/** A level of cavern one's band (03 § Caverns). */
const CAVE_Z = 20;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const state = { speed: 4 as Speed, speeds: [] as Speed[], centred: [] as number[] };
  const ui = defaultUiState(Z);
  const layout = computeLayout(80, 42, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (c) => w.submit(c),
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; state.speeds.push(s); },
    pan: () => {}, changeZ: () => {}, centerOn: (x, y, z) => { state.centred.push(w.index(x, y, z)); }, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  const tile = w.index(20, 20, CAVE_Z);
  const seen = (cavern: number, open = false): GameEvent => ({ type: 'CavernBreached', cavern, tile, open } as unknown as GameEvent);
  /** Cave floor in sight, `trees` of it under giant mushrooms. */
  const cave = (trees: number): void => {
    for (let k = 0; k < 8; k += 1) {
      const i = w.index(20 + k, 21, CAVE_Z);
      w.carve(i, k < trees ? TileKind.Tree : TileKind.Floor);
      w.discover(i);
    }
  };
  const feast = (names: readonly string[] = []): GameEvent => ({ type: 'MidwinterFeast', grade: 'great', again: false, came: 3, ale: 15, meals: 3, short: '', names } as unknown as GameEvent);
  const called = { type: 'MidwinterCalled', hall: 3 } as unknown as GameEvent;
  return { w, ui, state, screen, tile, seen, cave, feast, called };
}

describe('T-1637 the first sight of a cavern', () => {
  it('is an alert with a line of wonder: it pauses, holds its line and takes the view there', () => {
    const f = setup('t1637-first');
    f.cave(6);
    f.screen.onEvents([f.seen(1)]);
    const line = f.screen.log.lines.at(-1)!;
    expect(line.severity).toBe('alert');
    expect(line.text).toBe(`The pick strikes hollow. Here is a cave with mushrooms as tall as trees. Cavern 1 lies beside the dig at (20,20,z${CAVE_Z}): dig into it to enter.`);
    expect([f.state.speed, f.state.centred, f.screen.pinned]).toEqual([0, [f.tile], line]);
    // A cavern that opens later has the plain line, and leaves the game and the view alone.
    f.state.speed = 4;
    f.screen.onEvents([{ type: 'CavernOpened', cavern: 1, tile: f.tile } as unknown as GameEvent]);
    expect(f.screen.log.lines.at(-1)!.text).toBe(`Cavern 1 is open at (20,20,z${CAVE_Z}). What lives there can walk in.`);
    expect([f.state.speed, f.state.centred.length]).toEqual([4, 1]);
  });

  it('tells of what is there', () => {
    const f = setup('t1637-sight');
    f.cave(2);
    f.screen.onEvents([f.seen(1, true)]);
    expect(f.screen.log.lines.at(-1)!.text).toBe(`The pick breaks through. Here is a cave so wide that a shout takes its time coming back. Cavern 1 is open at (20,20,z${CAVE_Z}): what lives there can walk in.`);
  });

  it('pauses under neither auto-pause setting, and takes the view from nobody who is busy', () => {
    const f = setup('t1637-busy');
    f.screen.settings.autoPauseDanger = false;
    f.screen.openPanel('stocks');
    f.screen.onEvents([f.seen(1)]);
    expect([f.state.speed, f.state.centred, f.screen.pinned]).toEqual([4, [], null]);
    // Its tile is marked, for when the panel is closed.
    expect(f.ui.mark).toEqual({ x: 20, y: 20, z: CAVE_Z });
    f.ui.panel = null;
    f.screen.selection = { a: { x: 1, y: 1, z: Z }, b: { x: 3, y: 3, z: Z } };
    f.screen.onEvents([f.seen(2)]);
    expect(f.state.centred).toEqual([]);
    f.screen.selection = null;
    f.screen.onEvents([f.seen(3)]);
    expect(f.state.centred).toEqual([f.tile]);
  });
});

describe('T-1637 the midwinter feast', () => {
  it('stops the game at its call, takes the view to the hall, and names the dead in a line of their own', () => {
    const f = setup('t1637-feast');
    const seats = [[10, 10], [12, 10], [14, 10]].map(([x, y]) => f.w.index(x as number, y as number, Z));
    for (const [k, seat] of seats.entries()) {
      const id = f.w.spawnDwarf({ at: f.w.index(30 + k, 30, Z) });
      f.w.game.world.entities.add(id, C.Brain, { ...f.w.game.world.entities.get(id, C.Brain)!, activity: 'feast', targetTile: seat });
    }
    f.screen.onEvents([f.called]);
    // T-1827: it stops once, and goes on at normal speed.
    expect([f.state.speeds, f.state.centred]).toEqual([[1, 0], [seats[1]]]);
    expect([f.screen.log.lines.at(-1)!.severity, f.screen.log.lines.at(-1)!.text]).toEqual(['alert', 'The hall is called to the feast. [v] watches. [Space] goes on.']);
    // How it went is told hours later, and leaves the game as the player has it by then.
    f.state.speed = 4;
    f.screen.onEvents([f.feast(['Ketil Ironvein', 'Vera Runeshield'])]);
    expect([f.state.speed, f.state.centred.length]).toEqual([4, 1]);
    expect(f.screen.log.lines.slice(-2).map((l) => [l.severity, l.text])).toEqual([
      ['alert', 'The midwinter feast: 15 drinks, 3 good meals, and a seat for everyone. They will talk of it till spring.'],
      ['note', 'They drank first to Vera Runeshield and Ketil Ironvein.'],
    ]);
  });

  it('keeps a slower speed, and with no guest on its way goes to the hearth', () => {
    const f = setup('t1637-hearth');
    const hearth = f.w.build('hearth', f.w.index(20, 20, Z), 'granite');
    f.state.speed = 0;
    f.screen.onEvents([f.called]);
    expect(f.state.speed).toBe(0);
    expect(f.state.centred.length).toBe(1);
    expect(f.w.map.unpack(f.state.centred[0]!)).toMatchObject({ x: 20, y: 20 });
    expect(hearth).toBeGreaterThan(0);
  });
});
