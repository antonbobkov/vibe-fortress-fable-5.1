/**
 * The hunt of 2026-12-29 on the embark screen, with the mouse: a name being typed, the question before a preset replaces
 * edits, and the Items tab's find.
 */
import { describe, expect, it } from 'vitest';
import { EmbarkScreen } from '@ui/screens/embark';
import type { Surface } from '@ui/surface';
import { keymap, press, registry, strings, surface } from './ui-fixture';

function screen() {
  const s = new EmbarkScreen(registry, 'panels-embark', { name: 'Greenhollow', peril: 0, tempC: 12 }, { embark: () => {}, back: () => {} }, keymap, strings);
  let last: Surface = surface(120, 50);
  const lines = (): string[] => { last = surface(120, 50); s.draw(last); return last.lines(); };
  const click = (text: string, from = 0): void => {
    const all = lines();
    const row = all.findIndex((l, k) => k >= from && l.includes(text));
    expect(row, text).toBeGreaterThanOrEqual(0);
    s.pointerDown({ col: Array.from((all[row] as string).split(text)[0] as string).length + 1, row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
  };
  const keys = (...all: string[]): void => { for (const k of all) s.key(press(k)); };
  return { s, lines, click, keys };
}

describe('the embark screen with the mouse', () => {
  it('a dwarf\'s name being typed is kept when a click goes elsewhere, and is his; Esc drops it', () => {
    const { s, lines, click, keys } = screen();
    const second = s.session.party[1]?.name as string;
    keys('n', ...Array.from({ length: 40 }, () => 'Backspace'), ...'Dori');
    click(second);
    expect(s.session.party[0]?.name).toBe('Dori');
    expect(s.party.selected).toBe(1);
    expect(lines().join('\n')).toContain('Dori');
    keys('n', ...'xx', 'Esc');
    expect(s.session.party[1]?.name).toBe(second);
  });

  it('while it asks about the edits, a click beside [y] is a No and does nothing beneath; [y] and [n] can be clicked', () => {
    const { s, lines, click, keys } = screen();
    keys('2', '+');
    const edited = s.session.total();
    s.choosePreset('farmstead');
    expect(lines().join('\n')).toContain('Replace your changes with Farmstead?');
    click('[3] Animals');
    expect(s.pendingPreset).toBeNull();
    expect([s.tab, s.session.total()]).toEqual([1, edited]);
    s.choosePreset('farmstead');
    click('[n] No');
    expect([s.pendingPreset, s.session.total()]).toEqual([null, edited]);
    s.choosePreset('farmstead');
    click('[y] Yes');
    expect(s.pendingPreset).toBeNull();
    expect(s.session.preset).toBe('farmstead');
  });

  it('the Items tab: a click on another field drops the find of the one before', () => {
    const { s, lines, click, keys } = screen();
    keys('t', '4', '/', ...'staff', 'Enter');
    expect(s.draft.item).toBe('staff');
    const was = s.draft.material;
    // The arrows of a field not at the cursor go through its own choices, not those the find leaves.
    const all = lines();
    const row = all.findIndex((l) => l.includes('Material'));
    s.pointerDown({ col: Array.from((all[row] as string).split('\u25ba')[0] as string).length, row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    expect(s.draft.material).not.toBe(was);
    const now = s.draft.material;
    click('Material');
    expect(s.filter.value).toBe('');
    keys('\u2192');
    expect(s.draft.material).not.toBe(now);
  });
});
