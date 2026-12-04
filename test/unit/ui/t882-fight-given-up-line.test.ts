/**
 * T-882: a civilian that gives up a fight it cannot win (T-871's `FightGivenUp`, 10 § Behavior
 * selection) has a line in the Combat tab that names the dwarf and the foe, so the player sees why it
 * stopped fighting (16 § Combat log). It is a combat note, as a blow is: no alert, no pause, and the
 * All tab and the strip leave it out.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import { lineText } from '@ui/announcements';
import { filterLines } from '@ui/panels/log';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import type { Speed } from '@ui/status';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const LAYOUT = computeLayout(80, 42, true);

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ui = defaultUiState(z);
  let speed: Speed = 1;
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (cmd) => w.submit(cmd),
    speed: () => speed, setSpeed: (s) => { speed = s; }, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000,
  };
  const screen = new FortressScreen(host, keymap, strings);
  return { w, screen, speed: () => speed };
}

describe('T-882 a civilian giving up a hopeless fight has a combat line', () => {
  it('names the dwarf and the foe in the Combat tab, as a note that does not pause', () => {
    const { w, screen, speed } = setup('t882-line');
    const dwarf = w.spawnDwarf({ at: w.index(30, 30, z), name: 'Norna Thunderstair' });
    const crawler = w.spawnCreature('cave_crawler', w.index(31, 30, z), 'hostile:cavern');
    screen.onEvents([{ type: 'FightGivenUp', id: dwarf, hostileId: crawler } as unknown as GameEvent]);
    const lines = screen.log.lines;
    expect(lines.map((l) => lineText(l, strings))).toEqual(['Norna Thunderstair cannot hurt a cave crawler and gives up the fight.']);
    expect(lines[0]?.severity).toBe('note');
    expect(lines[0]?.category).toBe('combat');
    expect(lines[0]?.subject, 'the line goes to the dwarf').toBe(dwarf);
    expect(filterLines(lines, 2)).toHaveLength(1);
    expect(filterLines(lines, 0), 'the All tab leaves a combat note out').toEqual([]);
    expect(screen.pinned).toBeNull();
    expect(speed(), 'the game runs on').toBe(1);
  });

  it('a foe gone by the time the line is drawn is "a creature"', () => {
    const { w, screen } = setup('t882-gone');
    const dwarf = w.spawnDwarf({ at: w.index(30, 30, z), name: 'Asa Forgehall' });
    screen.onEvents([{ type: 'FightGivenUp', id: dwarf, hostileId: 987654 } as unknown as GameEvent]);
    expect(screen.log.lines.map((l) => l.text)).toEqual(['Asa Forgehall cannot hurt a creature and gives up the fight.']);
  });
});
