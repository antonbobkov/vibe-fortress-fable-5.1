/**
 * T-1280: the graphical interface's text has air between its rows (23 § Atlas, lettering; 24 §
 * Graphical interface). Its letters come from a sibling atlas laid out as lettering: the design's
 * rows 1 and 7 a pixel shorter each and the glyph a pixel lower, so a letter is two pixels shorter
 * than its 16 px cell and one row's descenders stand two pixels clear of the next row's capitals.
 * A key cap sits a pixel inside its row; a panel's title plate reaches a unit above and below its
 * row. Glyph mode's sheets are unchanged, and no cell moves.
 */

import { describe, expect, it } from 'vitest';
import { GlyphAtlas, layoutSheet, letterRows } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { ATLAS_FONT_DESIGN_PX } from '@render/constants';
import { Palette } from '@render/palette';
import { GUI_KEYCAP_INSET_PX } from '@ui/constants';
import { GraphicalUiPainter, type GlyphSheets } from '@ui/graphical/painter';
import { guiThemeOf } from '@ui/graphical/theme';
import { Surface } from '@ui/surface';
import { label } from '@ui/widgets/label';
import { glyphs, registry, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const CELL = 16;
const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);
const gui = guiThemeOf(palette);

/** The rows of a cell a sheet's glyph has pixels on. */
function inkRows(sheet: Uint8ClampedArray, width: number, glyph: number, cell: number): number[] {
  const rows: number[] = [];
  for (let y = 0; y < cell; y += 1) {
    for (let x = glyph * cell; x < (glyph + 1) * cell; x += 1) {
      if ((sheet[(y * width + x) * 4 + 3] as number) !== 0) {
        rows.push(y);
        break;
      }
    }
  }
  return rows;
}

describe('T-1280 lettering: rows of text that do not touch', () => {
  it('at 16 px a design row is 2 px, rows 1 and 7 are 1 px, and the letter spans px 1 to 14', () => {
    const rows = letterRows(CELL, true);
    expect(rows.map((r) => r.height)).toEqual([2, 1, 2, 2, 2, 2, 2, 1]);
    expect(rows[0]?.top).toBe(1);
    const last = rows[ATLAS_FONT_DESIGN_PX - 1] as { top: number; height: number };
    expect(last.top + last.height).toBe(CELL - 1);
    // Plain layout: every row 2 px, from the cell's top to its bottom.
    expect(letterRows(CELL, false).map((r) => [r.top, r.height])).toEqual([0, 2, 4, 6, 8, 10, 12, 14].map((t) => [t, 2]));
  });

  it('at a scale of 1 lettering is the plain layout (no row can lose a pixel)', () => {
    expect(letterRows(8, true)).toEqual(letterRows(8, false));
    expect(letterRows(12, true)).toEqual(letterRows(12, false));
  });

  it('a capital and a descender: a blank px row above and below in lettering, none in plain', () => {
    const chars = [...glyphs.chars];
    const atlas = new GlyphAtlas({ cellPx: CELL, chars, createCanvas: factory });
    const shapes = atlas.glyphMasks();
    const width = chars.length * CELL;
    const plain = layoutSheet(shapes, chars, CELL, 0xffffff);
    const lettering = layoutSheet(shapes, chars, CELL, 0xffffff, true);
    const E = glyphs.index('E');
    const g = glyphs.index('g');
    // Plain: E's top bar on px 0, g's tail on px 15; lettering: px 1 and px 14.
    expect(inkRows(plain, width, E, CELL)[0]).toBe(0);
    expect(inkRows(plain, width, g, CELL).at(-1)).toBe(CELL - 1);
    expect(inkRows(lettering, width, E, CELL)[0]).toBe(1);
    expect(inkRows(lettering, width, g, CELL).at(-1)).toBe(CELL - 2);
    // So g over E on the next row: two blank px between them.
    const gap = (CELL - 1 - (inkRows(lettering, width, g, CELL).at(-1) as number)) + (inkRows(lettering, width, E, CELL)[0] as number);
    expect(gap).toBe(2);
    // The box-drawing lines still cover the whole cell, so frames join.
    const rule = glyphs.index('│');
    expect(inkRows(lettering, width, rule, CELL)).toEqual(inkRows(plain, width, rule, CELL));
    expect(inkRows(lettering, width, rule, CELL)).toHaveLength(CELL);
  });

  it('the atlas keeps one lettering sibling, sharing its shapes; glyph sheets stay plain', () => {
    const atlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });
    const letters = atlas.lettering();
    expect(letters.isLettering).toBe(true);
    expect(atlas.isLettering).toBe(false);
    expect(atlas.lettering()).toBe(letters);
    expect(letters.lettering()).toBe(letters);
    expect(letters.glyphMasks()).toBe(atlas.glyphMasks());
    expect(letters.cellPx).toBe(CELL);
  });

  it('the painter draws its words from the lettering sheets', () => {
    const cells = new CellBuffer(12, 2);
    cells.fill(0, theme.black, theme.black);
    const s = new Surface(cells, glyphs, theme, palette);
    s.mode = 'graphics';
    label(s, 0, 0, 'joy');
    label(s, 0, 1, 'Skills');
    const atlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });
    let plainAsked = 0;
    let letteringAsked = 0;
    const sheets: GlyphSheets = {
      cellPx: CELL,
      sheet: (fg) => { plainAsked += 1; return atlas.sheet(fg); },
      sourceX: (g) => atlas.sourceX(g),
      lettering: () => ({ cellPx: CELL, sheet: (fg) => { letteringAsked += 1; return atlas.lettering().sheet(fg); }, sourceX: (g) => atlas.sourceX(g) }),
    };
    const canvas = new RasterCanvas(12 * CELL, 2 * CELL, masks);
    new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, s.marks, sheets);
    expect(plainAsked).toBe(0);
    expect(letteringAsked).toBeGreaterThan(0);
    // The y of "joy" (row 0) stands two px clear of the S of "Skills" (row 1): px 15 and 16 hold no text.
    const textRow = (y: number): boolean => {
      for (let x = 0; x < 6 * CELL; x += 1) if (canvas.pixel(x, y) === theme.text) return true;
      return false;
    };
    expect(textRow(CELL - 2)).toBe(true);
    expect(textRow(CELL - 1)).toBe(false);
    expect(textRow(CELL)).toBe(false);
    expect(textRow(CELL + 1)).toBe(true);
  });

  it('a key cap stands a pixel inside its row, so two caps one over another do not touch', () => {
    const cells = new CellBuffer(8, 3);
    cells.fill(0, theme.black, theme.black);
    const s = new Surface(cells, glyphs, theme, palette);
    s.mode = 'graphics';
    label(s, 0, 0, '[d] dig');
    label(s, 0, 1, '[b] build');
    expect(s.marks.filter((m) => m.kind === 'keycap')).toHaveLength(2);
    const canvas = new RasterCanvas(8 * CELL, 3 * CELL, masks);
    new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, s.marks, new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory }));
    // The cap's iron rim, down the middle of the key's cell.
    const x = CELL + CELL / 2;
    const iron = (y: number): boolean => canvas.pixel(x, y) === gui.iron;
    for (let k = 0; k < GUI_KEYCAP_INSET_PX; k += 1) {
      expect(iron(k)).toBe(false);
      expect(iron(CELL - 1 - k)).toBe(false);
      expect(iron(CELL + k)).toBe(false);
    }
    expect(iron(GUI_KEYCAP_INSET_PX)).toBe(true);
    expect(iron(CELL + GUI_KEYCAP_INSET_PX)).toBe(true);
  });
});
