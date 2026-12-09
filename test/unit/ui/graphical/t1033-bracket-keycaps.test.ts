/**
 * T-1033: the key caps of the bracket keys (24 § Graphical interface › Marks). A label's `[[]` names
 * the key `[` and its `[]]` the key `]`: each is one key cap over its three cells, the outer brackets
 * hidden and the key drawn inside, as `[a]` is. The glyph cells are what they were.
 */

import { describe, expect, it } from 'vitest';
import { GlyphAtlas } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { guiThemeOf } from '@ui/graphical/theme';
import { Keymap } from '@ui/keymap';
import { Surface } from '@ui/surface';
import { keyCells, label } from '@ui/widgets/label';
import { glyphs, keymap, registry, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const CELL = 16;
const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);
const gui = guiThemeOf(palette);
const atlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });

function surface(cols: number): Surface {
  const cells = new CellBuffer(cols, 1);
  cells.fill(0, theme.black, theme.black);
  const s = new Surface(cells, glyphs, theme, palette);
  s.mode = 'graphics';
  return s;
}

/** The pixels of a colour in one cell of the painted surface. */
function inCell(canvas: RasterCanvas, col: number, c: number): number {
  let n = 0;
  for (let y = 0; y < CELL; y += 1) for (let x = col * CELL; x < (col + 1) * CELL; x += 1) if (canvas.pixel(x, y) === c) n += 1;
  return n;
}

function paint(s: Surface): RasterCanvas {
  const canvas = new RasterCanvas(s.cols * CELL, CELL, masks);
  new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, s.marks, atlas);
  return canvas;
}

describe('T-1033 key caps of the [ and ] keys', () => {
  for (const text of ['[[] earlier', '[]] later']) {
    it(`${text}: one key cap over three cells, its key drawn, its outer brackets hidden`, () => {
      const s = surface(14);
      label(s, 1, 0, text);
      const caps = s.marks.filter((m) => m.kind === 'keycap');
      expect(caps.map((m) => m.rect)).toEqual([{ col: 1, row: 0, cols: 3, rows: 1 }]);
      const canvas = paint(s);
      // The outer two cells show no bracket; the middle one is the key, in lantern.
      expect(inCell(canvas, 1, gui.lantern) + inCell(canvas, 1, theme.key)).toBe(0);
      expect(inCell(canvas, 3, gui.lantern) + inCell(canvas, 3, theme.key)).toBe(0);
      expect(inCell(canvas, 2, gui.lantern)).toBeGreaterThan(0);
    });
  }

  it('the glyph cells of the Units panel\'s sleep line: both bracket keys in the key colour', () => {
    const s = surface(28);
    label(s, 0, 0, '[[] earlier  []] later');
    expect(s.lines()[0]).toBe('[[] earlier  []] later      ');
    const fg = (col: number): number => s.cells.fg[col] as number;
    expect([0, 1, 2, 13, 14, 15].map(fg)).toEqual([theme.key, theme.key, theme.key, theme.key, theme.key, theme.key]);
    expect(fg(16)).toBe(theme.text);
    expect(s.marks.filter((m) => m.kind === 'keycap').map((m) => m.rect.col)).toEqual([0, 13]);
  });

  it('a key cap still stops at the first ] and a [ inside is a later key\'s', () => {
    const s = surface(20);
    label(s, 0, 0, '[x [y] [] [a]');
    expect(s.marks.filter((m) => m.kind === 'keycap').map((m) => [m.rect.col, m.rect.cols])).toEqual([[3, 3], [7, 2], [10, 3]]);
  });

  it('the bracket keys are keys of a caption, rebound or not', () => {
    const s = surface(28);
    expect(keyCells(s, '[[] earlier  []] later').map((c) => [c.key, c.from, c.cols])).toEqual([['[', 0, 3], [']', 13, 3]]);
    const keys = new Keymap(keymap.bindings);
    const at = keys.bindings.findIndex((b) => b.context === 'units_panel' && b.spec.key === ']');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(keys.rebind(at, { key: 'F8', ctrl: false, shift: false })).toBeNull();
    expect(keys.relabel('[[] earlier  []] later', ['units_panel'])).toBe('[[] earlier  [F8] later');
  });
});
