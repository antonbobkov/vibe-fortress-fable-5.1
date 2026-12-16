/**
 * T-1265: Stocks reopened on the row it was closed on, so a later `f` forbade the seeds instead of
 * the drink (play-test 19, finding 4). The panel opens on its first row, the food, every time
 * (24 § Rot is shown where the food is), and a forbid says in the status bar what it did
 * (`panels.md` § Stocks).
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import type { Speed } from '@ui/status';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

function fortress(): { f: FortressScreen; w: TestWorld; sent: Command[] } {
  const w = new TestWorld({ seed: 't1265-stocks', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.spawnItem('easy_meal', 'granite', w.index(10, 10, Z), 5);
  w.spawnItem('drink', 'ale', w.index(11, 10, Z), 20);
  w.spawnItem('log', 'oak', w.index(12, 10, Z), 3);
  w.step(1);
  let speed: Speed = 0;
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers,
    registry: w.game.registry,
    ui: defaultUiState(Z),
    submit: (cmd) => { sent.push(cmd); w.game.world.applyCommand(cmd); },
    speed: () => speed,
    setSpeed: (v) => { speed = v; },
    pan: () => {},
    changeZ: () => {},
    centerOn: () => {},
    home: () => {},
    zoom: () => {},
    layout: () => computeLayout(120, 67, true),
    precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements,
    now: () => 0,
  };
  return { f: new FortressScreen(host, keymap, strings), w, sent };
}

describe('T-1265 Stocks opens on its first row, the food', () => {
  it('opened, moved down, closed and opened again: the cursor is on the food', () => {
    const { f } = fortress();
    f.key(press('s'));
    expect(f.stocks.selectedName(f.ctx)).toBe('food');
    for (let k = 0; k < 2; k += 1) f.key(press('ArrowDown'));
    expect(f.stocks.tree.selected).toBe(2);
    f.key(press('Esc'));
    expect(f.ui.panel === 'stocks' && f.ui.sidebar).toBe(false);
    f.key(press('s'));
    expect(f.stocks.tree.selected).toBe(0);
    expect(f.stocks.tree.scroll).toBe(0);
    expect(f.stocks.selectedName(f.ctx)).toBe('food');
    // Another panel in between does not keep the row either.
    f.key(press('ArrowDown'));
    f.key(press('u'));
    f.key(press('s'));
    expect(f.stocks.tree.selected).toBe(0);
  });

  it('a forbid of a whole category says what it forbade, and again what it allowed', () => {
    const { f, sent } = fortress();
    const notes: string[] = [];
    vi.spyOn(f, 'notice').mockImplementation((text: string) => { notes.push(text); });
    f.key(press('s'));
    f.key(press('ArrowDown'));
    const name = f.stocks.selectedName(f.ctx);
    f.key(press('f'));
    expect(sent.some((c) => c.type === 'ForbidItem' && c['on'] === true)).toBe(true);
    expect(notes.at(-1)).toMatch(new RegExp(`^${name.charAt(0).toUpperCase()}${name.slice(1)} forbidden: \\d+ units?\\. \\[f\\] again allows them\\.$`));
    f.key(press('f'));
    expect(notes.at(-1)).toMatch(/ allowed again: \d+ units?\.$/);
  });
});
