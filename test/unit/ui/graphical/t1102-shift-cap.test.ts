/**
 * T-1102: a Shift key's cap in graphics mode (24 § Graphical interface › Marks, Key cap). The font
 * has no Shift arrow, so a cap whose key reads `S-s` draws the Shift sign (`icon:key/shift`, a
 * hollow up-arrow) over its `S-` cells and its letter as a capital, `⇧S`; its `-` is not drawn. A
 * key that spells `Shift+` or `Ctrl+` keeps its words. Glyph mode's cells are what they were, and
 * since no cap reads `S-` any more, graphics mode drops the "S- is Shift" notes (the game menu's,
 * the panels', Help's Keys tab's); glyph mode keeps them.
 */

import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { GlyphAtlas, type GlyphMask, letterRows } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { SHIFT_SIGN_ROWS } from '@render/sprites/art/ui-icons';
import { SpriteAtlas } from '@render/sprites/atlas';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { guiThemeOf } from '@ui/graphical/theme';
import { HelpPanel } from '@ui/panels/help';
import { GameMenuScreen, type GameMenuHost } from '@ui/screens/game_menu';
import { Surface } from '@ui/surface';
import { label } from '@ui/widgets/label';
import { glyphs, keymap, registry, strings, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);
const gui = guiThemeOf(palette);
const masksList = (): GlyphMask[] => glyphs.chars.map((ch) => masks.get(ch) ?? new Uint8Array(0)) as GlyphMask[];
const sprites = SpriteAtlas.build(registry, palette, factory, { masks: masksList() });

function line(text: string, mode: 'glyphs' | 'graphics' = 'graphics', cols = 16): Surface {
  const cells = new CellBuffer(cols, 1);
  cells.fill(0, theme.black, theme.black);
  const s = new Surface(cells, glyphs, theme, palette);
  s.mode = mode;
  label(s, 1, 0, text);
  return s;
}

function paint(s: Surface, cell: number, withSprites = true): RasterCanvas {
  const canvas = new RasterCanvas(s.cols * cell, cell, masks);
  const atlas = new GlyphAtlas({ cellPx: cell, chars: glyphs.chars, createCanvas: factory });
  new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory, withSprites ? () => sprites : null).draw(s.cells, s.marks, atlas);
  return canvas;
}

/** The pixels of a colour in a px column range of the painted line. */
function count(canvas: RasterCanvas, x0: number, x1: number, c: number): number {
  let n = 0;
  for (let y = 0; y < canvas.height; y += 1) for (let x = x0; x < x1; x += 1) if (canvas.pixel(x, y) === c) n += 1;
  return n;
}

/** The lit pixels of a glyph drawn at a cell size, as the font's mask scaled into the interface's lettering rows (T-1280). */
function glyphPixels(ch: string, cell: number): number {
  const mask = masks.get(ch) as GlyphMask;
  const rows = letterRows(cell, true);
  let n = 0;
  for (let k = 0; k < mask.length; k += 1) if ((mask[k] as number) > 0) n += (cell / 8) * (rows[Math.floor(k / 8)]?.height ?? 0);
  return n;
}

describe('T-1102 a Shift key cap draws the Shift sign', () => {
  for (const cell of [16, 24]) {
    it(`[S-s] at ${cell} px cells: the sign over its S- cells, a capital S, and no dash`, () => {
      const s = line('[S-s] save');
      expect(s.marks.filter((m) => m.kind === 'keycap').map((m) => m.rect)).toEqual([{ col: 1, row: 0, cols: 5, rows: 1 }]);
      const canvas = paint(s, cell);
      // The whole cap's lantern: the sign's pixels and a capital S's, nothing of an `s` or a `-`.
      const sign = SHIFT_SIGN_ROWS.join('').split('').filter((ch) => ch === '#').length * (2 * (cell / 16)) ** 2;
      const lantern = count(canvas, cell, 6 * cell, gui.lantern);
      expect(lantern).toBe(sign + glyphPixels('S', cell));
      // The sign stands over the S- cells (cols 2 and 3), the letter after it.
      const signAt = count(canvas, 2 * cell, 3 * cell + cell / 2, gui.lantern);
      expect(signAt).toBe(sign);
      // Without the sprite atlas the cap reads as written: `S`, `-`, `s`.
      const plain = paint(s, cell, false);
      expect(count(plain, cell, 6 * cell, gui.lantern)).toBe(glyphPixels('S', cell) + glyphPixels('-', cell) + glyphPixels('s', cell));
    });
  }

  it('a dim cap\'s sign is dim, as its letter', () => {
    const cells = new CellBuffer(12, 1);
    cells.fill(0, theme.black, theme.black);
    const s = new Surface(cells, glyphs, theme, palette);
    s.mode = 'graphics';
    s.text(1, 0, '[S-a] x', theme.dim, theme.black);
    s.mark({ kind: 'keycap', rect: { col: 1, row: 0, cols: 5, rows: 1 } });
    const canvas = paint(s, 16);
    expect(count(canvas, 16, 96, gui.lantern)).toBe(0);
    const sign = SHIFT_SIGN_ROWS.join('').split('').filter((ch) => ch === '#').length * 4;
    expect(count(canvas, 16, 96, theme.dim)).toBe(sign + glyphPixels('A', 16));
  });

  it('a key spelled Shift+ or Ctrl+ keeps its words; a plain key is as it was', () => {
    for (const [text, chars] of [['[Shift+F1]', 'Shift+F1'], ['[Ctrl+Z]', 'Ctrl+Z'], ['[s]', 's']] as const) {
      const canvas = paint(line(text, 'graphics', 14), 16);
      const want = Array.from(chars).reduce((n, ch) => n + glyphPixels(ch, 16), 0);
      expect(count(canvas, 0, 14 * 16, gui.lantern)).toBe(want);
    }
  });

  it('glyph mode\'s cells are the text as written', () => {
    const s = line('[S-s] save', 'glyphs');
    expect(s.lines()[0]).toBe(' [S-s] save     ');
    expect(s.cells.fg[2]).toBe(theme.key);
  });
});

describe('T-1102 graphics mode says nothing of S-', () => {
  const host: GameMenuHost = {
    fortressName: () => 'Silverstair', resume: () => {}, save: () => {}, load: () => {}, settings: () => {},
    rename: () => {}, retire: () => {}, abandon: () => {}, canAbandon: () => true, mainMenu: () => {}, viewOnly: () => false,
  };
  const note = strings.get('ui.panel.shift_note');

  function screen(mode: 'glyphs' | 'graphics'): Surface {
    const cells = new CellBuffer(80, 30);
    cells.fill(0, theme.black, theme.black);
    const s = new Surface(cells, glyphs, theme, palette);
    s.mode = mode;
    return s;
  }

  it('the game menu has no Shift note in either mode', () => {
    for (const mode of ['glyphs', 'graphics'] as const) {
      const s = screen(mode);
      new GameMenuScreen(host, strings).draw(s);
      expect(s.lines().some((l) => l.includes(note))).toBe(false);
    }
  });

  it('Help\'s Keys tab has the note over the keys in glyph mode only', () => {
    const help = new HelpPanel(registry, keymap, strings);
    const char = (g: number): string => glyphs.char(g);
    expect(help.rows(char, false).find((row) => row.category !== 'mouse')?.text).toBe(note);
    expect(help.rows(char, true).some((row) => row.text === note)).toBe(false);
  });
});
