/**
 * T-1460 (play-test 30): with a stockpile's Preset list open, whose help line says "letters jump",
 * `d`, `s` and `f` opened Designate, Stocks and Overlays: D-253 gives a panel only the letters of its
 * own key context, and the list's jump letters are not keymap rows. An open list whose letters jump
 * takes every letter now, `Shift` or not; `Esc` still closes it first, and `Enter` still applies.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string): { f: FortressScreen; sent: Command[]; pile: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const pile = w.zone('stockpile', [w.index(30, 30, z), w.index(31, 30, z)]);
  w.step(1);
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { sent.push(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 67, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  f.openPanel('zones');
  f.zones.selectZone(pile);
  f.key(press('p'));
  expect(f.zones.stockpile.preset.open).toBe(true);
  return { f, sent, pile };
}

/** The highlighted preset's name. */
function highlighted(f: FortressScreen): string | undefined {
  return f.zones.stockpile.presetOptions(f.ctx)[f.zones.stockpile.preset.highlighted]?.label;
}

describe('T-1460 an open Preset list takes every letter', () => {
  it('`d` highlights Drink and the zone stays open; `s` Seeds, then Stone; `f` Furniture, Farm goods, then round to Food', () => {
    const { f, sent } = setup('t1460-letters');
    for (const [key, name] of [['d', 'Drink'], ['s', 'Seeds'], ['s', 'Stone'], ['f', 'Furniture'], ['f', 'Farm goods'], ['f', 'Food'], ['c', 'Cloth and leather'], ['e', 'Everything']] as const) {
      expect(f.key(press(key)), key).toBe(true);
      expect(f.ui.panel, key).toBe('zones');
      expect(f.zones.stockpile.preset.open, key).toBe(true);
      expect(highlighted(f), key).toBe(name);
    }
    expect(sent).toEqual([]);
  });

  it('a letter with Shift jumps too, and `Enter` then applies the highlighted preset to the zone', () => {
    const { f, sent, pile } = setup('t1460-enter');
    f.key(press('D', { shift: true }));
    expect(highlighted(f)).toBe('Drink');
    expect(f.ui.panel).toBe('zones');
    f.key(press('Enter'));
    expect(f.zones.stockpile.preset.open).toBe(false);
    expect(sent).toEqual([{ type: 'SetStockpileFilter', zoneId: pile, filter: 'drink' }]);
  });

  it('`Esc` closes the list first; then a panel letter opens its panel again', () => {
    const { f } = setup('t1460-esc');
    f.key(press('Esc'));
    expect(f.zones.stockpile.preset.open).toBe(false);
    expect(f.ui.panel).toBe('zones');
    f.key(press('s'));
    expect(f.ui.panel).toBe('stocks');
  });
});
