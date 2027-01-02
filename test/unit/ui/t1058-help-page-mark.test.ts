/**
 * T-1058: Help's "page n/m" mark has the panel's last row to itself (`ui-screens/panels.md` § Help;
 * 24 § Input model: a help line is never cut). When a tab's lines do not fit, the panel draws one line
 * fewer, so the mark never covers the end of the last line drawn; `PageDown` keeps its step of a page
 * less one line, and a tab that fits shows no mark and uses every row.
 */

import { describe, expect, it } from 'vitest';
import { drawHelpPanel, HelpPanel, helpLines, type HelpTab } from '@ui/panels/help';
import { glyphs, keymap, registry, strings, surface } from './ui-fixture';

const charOf = (glyph: number): string => glyphs.char(glyph);
/** A line's text as the cells show it: a character the glyph set lacks drawn as its stand-in. */
const drawn = (text: string): string => Array.from(text.trim()).map((c) => glyphs.char(glyphs.index(c))).join('');

describe('T-1058 Help\'s page mark keeps the last row to itself', () => {
  for (const mode of ['glyphs', 'graphics'] as const) {
    for (const size of [{ cols: 36, rows: 20 }, { cols: 40, rows: 24 }]) {
      it(`${mode}, ${size.cols} × ${size.rows}: on every page of each tab the last line drawn and the mark do not share a row`, () => {
        const rect = { col: 0, row: 0, ...size };
        for (const tab of [0, 1, 2, 3] as HelpTab[]) {
          const panel = new HelpPanel(registry, keymap, strings);
          panel.setTab(tab);
          const lines = helpLines(panel.rows(charOf, mode === 'graphics'), rect.cols - 2, strings);
          const last = rect.rows - 1;
          let pages = 0;
          for (;;) {
            const s = surface(rect.cols, rect.rows);
            s.mode = mode;
            drawHelpPanel(s, rect, panel);
            const text = s.lines();
            const mark = /◄ page (\d+)\/(\d+) ►\s*$/.exec(text[last] ?? '');
            if (lines.length <= rect.rows - 2) {
              // Every line fits: no mark, every row holds a line.
              expect(mark, `tab ${tab}`).toBeNull();
              expect(panel.visible).toBe(rect.rows - 2);
              break;
            }
            expect(mark, `tab ${tab} scroll ${panel.scroll}`).not.toBeNull();
            // Nothing but the mark on the last row.
            expect((text[last] ?? '').slice(0, mark?.index ?? 0).trim(), `tab ${tab} scroll ${panel.scroll}`).toBe('');
            expect(panel.visible).toBe(rect.rows - 3);
            // The line drawn last is the one before the mark's row, whole.
            const lastLine = lines[panel.scroll + panel.visible - 1];
            if (lastLine !== undefined && lastLine.text.trim() !== '') expect(text[last - 1]).toContain(drawn(lastLine.text));
            pages += 1;
            if (mark?.[1] === mark?.[2]) break;
            const before = panel.scroll;
            panel.page(1);
            expect(panel.scroll - before).toBe(panel.visible - 1);
            expect(pages).toBeLessThan(200);
          }
        }
      });
    }
  }

  it('the last page shows the last line, above the mark', () => {
    const rect = { col: 0, row: 0, cols: 40, rows: 24 };
    const panel = new HelpPanel(registry, keymap, strings);
    panel.setTab(1);
    panel.move(100_000);
    const s = surface(rect.cols, rect.rows);
    drawHelpPanel(s, rect, panel);
    const lines = helpLines(panel.rows(charOf), rect.cols - 2, strings);
    expect(panel.scroll).toBe(lines.length - (rect.rows - 3));
    expect(s.lines()[rect.rows - 2]).toContain(drawn(lines[lines.length - 1]?.text ?? ''));
  });
});
