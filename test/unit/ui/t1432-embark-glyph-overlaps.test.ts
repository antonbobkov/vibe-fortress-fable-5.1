/**
 * T-1432: the embark screen in glyph mode at 120 × 67 (`ui-screens/embark.md`). The open presets
 * menu has a line round it, so the dwarf card's text beside it never reads as part of an option;
 * the Items tab's note starts after the filter field's closing bracket; `l` opens the saved
 * loadouts on every tab and with the presets menu open.
 */

import { describe, expect, it } from 'vitest';
import { LoadoutStore } from '@app/loadout-store';
import { EmbarkScreen } from '@ui/screens/embark';
import type { LoadoutLibrary } from '@ui/screens/embark_loadouts';
import { keymap, press, registry, strings, surface } from './ui-fixture';

function library(store = new LoadoutStore(null)): LoadoutLibrary {
  return { list: () => store.list(), put: (l) => void store.put(l), rename: (from, to) => void store.rename(from, to), remove: (name) => void store.remove(name) };
}

function screen(): EmbarkScreen {
  return new EmbarkScreen(registry, 't1432', { name: 'Greenhollow', peril: 0, tempC: 12 },
    { embark: () => undefined, back: () => undefined, loadouts: library() }, keymap, strings);
}

function lines(s: EmbarkScreen): string[] {
  const surf = surface(120, 67);
  s.draw(surf);
  return surf.lines();
}

describe('T-1432 the embark screen in glyph mode', () => {
  it('the open presets menu stands in a frame: each option row starts with the frame\'s edge, and a foot row closes it', () => {
    const s = screen();
    s.key(press('p'));
    expect(s.presets.open).toBe(true);
    const ls = lines(s);
    const first = ls.findIndex((l) => l.includes('Balanced') && l.includes('☼'));
    expect(first).toBeGreaterThan(0);
    const opt = (ls[first] as string).indexOf('► Balanced');
    // The frame's left edge just before each option, on every option row.
    const rows = s.presetOptions().length;
    for (let r = first; r < first + rows; r += 1) expect((ls[r] as string)[opt - 1], `row ${r}`).toBe('│');
    expect((ls[first + rows] as string)[opt - 1]).toBe('└');
    expect((ls[first + rows] as string).slice(opt, opt + 10)).toBe('─'.repeat(10));
    // The testing preset names that it has no budget, and the last option has no cut mark.
    expect(ls.some((l) => l.includes('Testing fortress · no budget'))).toBe(true);
    expect(ls.some((l) => l.includes('Saved loadouts') && !l.includes('Saved loadouts»'))).toBe(true);
  });

  it('the Items tab: the filter field ends with `]` before the note starts', () => {
    const s = screen();
    s.key(press('t'));
    s.key(press('4'));
    expect(s.tab).toBe(3);
    const row = lines(s).find((l) => l.includes('/filter:')) as string;
    expect(row).toContain('[ __________ ] Any item, any material: ←→ change [a] add [x] remove.');
  });

  it('`l` opens the saved loadouts on the Dwarves tab, and with the presets menu open', () => {
    const s = screen();
    expect(s.tab).toBe(0);
    s.key(press('l'));
    expect(s.loadouts?.open).toBe(true);
    s.key(press('Esc'));
    expect(s.loadouts?.open).toBe(false);
    s.key(press('p'));
    expect(s.presets.open).toBe(true);
    expect(s.key(press('l'))).toBe(true);
    expect(s.presets.open).toBe(false);
    expect(s.loadouts?.open).toBe(true);
  });
});
