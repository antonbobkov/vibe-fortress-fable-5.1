/**
 * T-1101: the last key text that was not a cap (24 § Graphical interface). In graphics mode a hint's
 * menu path `[b > Workshops]` is drawn `[b] > Workshops`, its key a cap and its entries words, cell
 * for cell as long; glyph mode draws it as written, with no cap. The game menu's words start in one
 * column whatever its keys' widths, and its blank row under the entries is blank (T-1102: the caps
 * draw the Shift sign, so nothing says what `S-` is); glyph mode's menu is as it was.
 */

import { describe, expect, it } from 'vitest';
import { GameMenuScreen, type GameMenuHost } from '@ui/screens/game_menu';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { label, markKeyCaps } from '@ui/widgets';
import { strings, surface } from '../ui-fixture';

type Of<K extends UiMark['kind']> = Extract<UiMark, { kind: K }>;
const capsOf = (s: Surface): Of<'keycap'>[] => s.marks.filter((m): m is Of<'keycap'> => m.kind === 'keycap');

function inMode(mode: 'glyphs' | 'graphics', cols = 80, rows = 30): Surface {
  const s = surface(cols, rows);
  s.mode = mode;
  return s;
}

const HINT = 'Build a still [b > Workshops] to brew; [p] pauses.';
const DEEP = 'A statue [b > Furniture > Statue] cheers a hall.';

describe('T-1101 menu paths and Shift keys read as caps', () => {
  it('a hint\'s menu path is a cap over its key and words after it in graphics mode, raw text in glyph mode', () => {
    for (const write of [
      (s: Surface, text: string) => label(s, 2, 1, text, { keys: false, caps: true }),
      (s: Surface, text: string) => { label(s, 2, 1, text, { keys: false }); markKeyCaps(s, 2, 1, text); },
      (s: Surface, text: string) => label(s, 2, 1, text),
    ]) {
      const g = inMode('graphics');
      write(g, HINT);
      const line = g.lines()[1] as string;
      expect(line.slice(2, 2 + HINT.length)).toBe('Build a still [b] > Workshops to brew; [p] pauses.');
      const at = HINT.indexOf('[b');
      expect(capsOf(g).map((m) => m.rect)).toEqual([
        { col: 2 + at, row: 1, cols: 3, rows: 1 },
        { col: 2 + HINT.indexOf('[p]'), row: 1, cols: 3, rows: 1 },
      ]);
      const deep = inMode('graphics');
      write(deep, DEEP);
      expect((deep.lines()[1] as string).slice(2, 2 + DEEP.length)).toBe('A statue [b] > Furniture > Statue cheers a hall.');
      expect(capsOf(deep).map((m) => m.rect.cols)).toEqual([3]);
      // Glyph mode: the text as written, and no cap over the path (a keys label records `[p]`'s, which glyph mode does not draw).
      const a = inMode('glyphs');
      write(a, HINT);
      expect((a.lines()[1] as string).slice(2, 2 + HINT.length)).toBe(HINT);
      expect(capsOf(a).some((m) => m.rect.col === 2 + at)).toBe(false);
    }
  });

  it('the game menu\'s words start in one column in graphics mode, its row under the entries blank; glyph mode unchanged', () => {
    const host: GameMenuHost = {
      fortressName: () => 'Silverstair', resume: () => {}, save: () => {}, load: () => {}, settings: () => {},
      rename: () => {}, retire: () => {}, abandon: () => {}, canAbandon: () => true, mainMenu: () => {}, viewOnly: () => false,
    };
    const menu = new GameMenuScreen(host, strings);
    const words = ['Resume', 'Save', 'Load', 'Settings', 'Retire fortress', 'Main menu'];
    const starts = (s: Surface): number[] => words.map((w) => {
      const row = s.lines().find((l) => new RegExp(`\\] +${w}`).test(l)) as string;
      return row.indexOf(w);
    });
    const g = inMode('graphics');
    menu.draw(g);
    expect(new Set(starts(g)).size).toBe(1);
    expect(g.lines().some((l) => l.includes(strings.get('ui.panel.shift_note')))).toBe(false);
    // The row under the last entry stands inside the panel, blank.
    const panel = g.marks.find((m) => m.kind === 'panel') as Of<'panel'>;
    const under = g.lines().findIndex((l) => l.includes('Main menu')) + 1;
    expect(under).toBeLessThan(panel.rect.row + panel.rect.rows - 1);
    expect((g.lines()[under] as string).slice(panel.rect.col + 1, panel.rect.col + panel.rect.cols - 1).trim()).toBe('');
    // Glyph mode: the menu as it was, its words after each key, no note.
    const a = inMode('glyphs');
    menu.draw(a);
    expect(new Set(starts(a)).size).toBe(2);
    expect(a.lines().some((l) => l.includes(strings.get('ui.panel.shift_note')))).toBe(false);
    expect(a.lines().find((l) => l.includes('Resume'))?.trim().slice(1)).toBe(' [r] Resume');
  });
});
