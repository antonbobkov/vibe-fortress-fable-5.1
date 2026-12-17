/**
 * T-957: the graphical interface's painter and theme (24 § Graphical interface › Marks; D-256).
 * Each mark kind is drawn on the raster canvas, which draws in Node as the browser's canvas does
 * for the calls the painter makes; a cell with no mark is its glyph, pixel for pixel as the glyph
 * renderer draws it from the atlas's lettering sheets (T-1280), on stone.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { GlyphAtlas } from '@render/atlas';
import { CellBuffer, GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { Renderer } from '@render/renderer';
import { CanvasSurface } from '@platform/canvas';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { guiThemeOf, guiUnit } from '@ui/graphical/theme';
import { barFillPx, boxArms, thumbPx } from '@ui/graphical/widgets';
import { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { bar, button, list, toggle } from '@ui/widgets';
import { glyphs, press, registry, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const CELL = 16;
const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);
const gui = guiThemeOf(palette);
const unit = guiUnit(CELL);

/** A surface of `cols × rows` cells, black, for widgets to draw into. */
function surface(cols: number, rows: number): Surface {
  const cells = new CellBuffer(cols, rows);
  cells.fill(0, theme.black, theme.black);
  const s = new Surface(cells, glyphs, theme, palette);
  s.mode = 'graphics';
  return s;
}

const atlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });

/** The surface drawn by the graphical painter on a raster canvas. */
function paint(s: Surface, marks: readonly UiMark[] = s.marks): RasterCanvas {
  const canvas = new RasterCanvas(s.cols * CELL, s.rows * CELL, masks);
  new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, marks, atlas);
  return canvas;
}

/** The surface drawn by the glyph renderer on a raster canvas, from the atlas's lettering sheets (the interface's words: T-1280). */
function glyphPaint(s: Surface): RasterCanvas {
  const canvas = new RasterCanvas(s.cols * CELL, s.rows * CELL, masks);
  new Renderer({ surface: new CanvasSurface(canvas), atlas: atlas.lettering(), palette }).draw(s.cells);
  return canvas;
}

describe('T-957 the theme', () => {
  it('is the six gui_ palette rows, kept by the colorblind palette', () => {
    expect(gui.stone).toBe(0x211e25);
    expect(gui.stoneDark).toBe(0x17151a);
    expect(gui.iron).toBe(0x4a505b);
    expect(gui.ironLight).toBe(0x9aa3b1);
    expect(gui.brass).toBe(0xc9963e);
    expect(gui.lantern).toBe(0xffb347);
    const blind = guiThemeOf(new Palette(registry, { colorblind: true }));
    expect([blind.stone, blind.stoneDark, blind.iron, blind.ironLight, blind.brass, blind.lantern]).toEqual([gui.stone, gui.stoneDark, gui.iron, gui.ironLight, gui.brass, gui.lantern]);
    // The state tones follow the colorblind palette as the glyphs do.
    expect(blind.good).not.toBe(gui.good);
  });

  it('scales its unit with the cell', () => {
    expect([guiUnit(8), guiUnit(16), guiUnit(24), guiUnit(32)]).toEqual([1, 1, 2, 2]);
  });
});

describe('T-957 the marks on the raster backend', () => {
  it('a bar is a trough filled in proportion to its value, and stands for its cells', () => {
    for (const [value, max] of [[0, 10], [3, 10], [7, 10], [10, 10]] as const) {
      const s = surface(12, 1);
      bar(s, 1, 0, value, max, 10, theme.good);
      const canvas = paint(s);
      // The trough's row through its middle: the fill is the good colour, from the trough's left.
      const y = Math.floor(CELL / 2);
      const x0 = CELL + 2 * unit;
      const inner = 10 * CELL - 4 * unit;
      let filled = 0;
      for (let x = x0; x < x0 + inner; x += 1) if (canvas.pixel(x, y) === gui.good) filled += 1;
      expect(filled).toBe(barFillPx(value, max, inner));
      if (value < max) expect(canvas.pixel(x0 + inner - 1, y)).toBe(gui.trough);
    }
    expect(barFillPx(3, 10, 156)).toBe(47);
    expect(barFillPx(5, 0, 100)).toBe(0);
    expect(barFillPx(20, 10, 100)).toBe(100);
  });

  it('a disabled button is a grey plate, a normal one a lit iron plate, a hot one brass-rimmed', () => {
    const s = surface(30, 3);
    button(s, 0, 0, 'g', 'Generate', () => {});
    button(s, 0, 1, 'g', 'Generate', () => {}, { focused: true });
    button(s, 0, 2, 'g', 'Generate', () => {}, { enabled: false });
    const canvas = paint(s);
    // A cell of the caption's blank between the key cap and the word: the plate shows.
    const x = 3 * CELL + CELL / 2;
    const plate = (row: number): number => canvas.pixel(x, row * CELL + 3 * unit);
    expect(plate(0)).toBe(gui.plateTop);
    expect(plate(1)).toBe(gui.hotTop);
    expect(plate(2)).toBe(gui.plateOff);
    expect(canvas.pixel(x, CELL + unit)).toBe(gui.brass);
    // Greyed: the disabled plate's channels are close together.
    const r = (gui.plateOff >> 16) & 255;
    const b = gui.plateOff & 255;
    expect(Math.abs(r - b)).toBeLessThan(24);
  });

  it('a selected row is on brass with its words un-inverted; other rows on stone', () => {
    const s = surface(20, 3);
    list(s, { col: 0, row: 0, cols: 20, rows: 3 }, ['Ketil', 'Brynja', 'Orm'], { selected: 1, scroll: 0 });
    const canvas = paint(s);
    const x = 15 * CELL;
    expect(canvas.pixel(x, CELL + CELL / 2)).toBe(gui.brassPlate);
    expect(canvas.pixel(0, CELL + CELL / 2)).toBe(gui.brass);
    expect(canvas.pixel(x, CELL / 2)).not.toBe(gui.brassPlate);
    // The selected words are drawn in the text colour, not inverted black on white.
    let text = 0;
    for (let y = CELL; y < 2 * CELL; y += 1) for (let px = 0; px < 6 * CELL; px += 1) if (canvas.pixel(px, y) === theme.text) text += 1;
    expect(text).toBeGreaterThan(20);
  });

  it('a marked row carries a brass tick', () => {
    const s = surface(20, 2);
    list(s, { col: 0, row: 0, cols: 20, rows: 2 }, ['Ketil', 'Brynja'], { selected: 0, scroll: 0 }, undefined, (i) => i === 1);
    const canvas = paint(s);
    const tickX = 20 * CELL - unit - 1;
    expect(canvas.pixel(tickX, CELL + CELL / 2)).toBe(gui.brass);
    expect(canvas.pixel(tickX, CELL / 2)).toBe(gui.brassPlate);
  });

  it('a toggle is a slide switch two cells wide, green with its knob right when on, dark with its knob left when off, and hides its [■]', () => {
    const s = surface(20, 2);
    toggle(s, 0, 0, true, 'Hints');
    toggle(s, 0, 1, false, 'Music');
    const canvas = paint(s);
    const line = (row: number, from: number, to: number): number[] => Array.from({ length: to - from }, (_, x) => canvas.pixel(from + x, row * CELL + CELL / 2));
    const on = line(0, 0, 2 * CELL);
    const off = line(1, 0, 2 * CELL);
    expect(on).toContain(gui.good);
    expect(on.slice(CELL)).toContain(gui.ironLight);
    expect(off).not.toContain(gui.good);
    expect(off.slice(0, CELL)).toContain(gui.iron);
    // The box's third cell is blank: no switch, no lever (T-1092).
    for (const row of [0, 1]) for (const c of line(row, 2 * CELL, 3 * CELL)) expect([gui.good, gui.iron, gui.ironLight, gui.outline]).not.toContain(c);
    // No glyph of the value colour is drawn in the box.
    for (let y = 0; y < CELL; y += 1) for (let x = 0; x < 3 * CELL; x += 1) expect(canvas.pixel(x, y)).not.toBe(theme.value);
  });

  it('a scrollbar is a groove with its thumb where the list is', () => {
    expect(thumbPx(0, 10, 5, 100, 8)).toEqual({ top: 0, height: 50 });
    expect(thumbPx(5, 10, 5, 100, 8)).toEqual({ top: 50, height: 50 });
    expect(thumbPx(0, 3, 5, 100, 8)).toEqual({ top: 0, height: 100 });
    const rows = Array.from({ length: 12 }, (_, i) => `Row ${i}`);
    const at = (scroll: number): number => {
      const s = surface(10, 4);
      list(s, { col: 0, row: 0, cols: 10, rows: 4 }, rows, { selected: scroll, scroll });
      const canvas = paint(s);
      const x = 9 * CELL + CELL / 2;
      for (let y = unit; y < 4 * CELL; y += 1) if (canvas.pixel(x, y) === gui.ironLight) return y;
      return -1;
    };
    expect(at(0)).toBeLessThan(at(8));
    expect(at(8)).toBeGreaterThan(2 * CELL);
  });

  it('a key cap hides its brackets and draws its key in lantern on a dark cap', () => {
    const s = surface(12, 1);
    button(s, 0, 0, 'Enter', 'Go', () => {});
    const canvas = paint(s);
    const inCell = (col: number, c: number): number => {
      let n = 0;
      for (let y = 0; y < CELL; y += 1) for (let x = col * CELL; x < (col + 1) * CELL; x += 1) if (canvas.pixel(x, y) === c) n += 1;
      return n;
    };
    expect(inCell(0, theme.key)).toBe(0);
    expect(inCell(6, theme.key)).toBe(0);
    expect(inCell(1, gui.lantern)).toBeGreaterThan(0);
    expect(canvas.pixel(CELL + CELL / 2, CELL / 2 + 1) === gui.trough || canvas.pixel(CELL + CELL / 2, CELL / 2 + 1) === gui.lantern).toBe(true);
  });

  it('a panel is a stone slab in an iron frame with rivets and a title plate; a card has its tone', () => {
    const s = surface(16, 6);
    s.text(4, 0, 'Units', theme.text);
    const marks: UiMark[] = [
      { kind: 'panel', rect: { col: 0, row: 0, cols: 16, rows: 4 }, title: 'Units' },
      { kind: 'card', rect: { col: 0, row: 4, cols: 8, rows: 2 }, tone: 'danger' },
      { kind: 'card', rect: { col: 8, row: 4, cols: 8, rows: 2 }, tone: 'trade' },
    ];
    const canvas = paint(s, marks);
    // The frame runs through the middle of the edge cells: its outline, its lit top edge, its iron.
    const top = CELL / 2 - unit;
    expect(canvas.pixel(3 * CELL, top - unit)).toBe(gui.outline);
    expect(canvas.pixel(3 * CELL, top)).toBe(gui.ironLight);
    expect(canvas.pixel(3 * CELL, top + unit)).toBe(gui.iron);
    // A rivet's lit corner at the frame's corner, the title's brass rim.
    expect(canvas.pixel(top - unit, top - unit)).toBe(gui.ironLight);
    expect(canvas.pixel(4 * CELL - CELL / 2, 0)).toBe(gui.brassDark);
    // Inside: stone, not black.
    expect(canvas.pixel(8 * CELL, 2 * CELL)).not.toBe(0);
    expect(canvas.pixel(unit + 1, 5 * CELL)).toBe(gui.danger);
    expect(canvas.pixel(8 * CELL + unit + 1, 5 * CELL)).toBe(gui.brass);
  });

  it('box-drawing rules in the border colour are iron; other box glyphs stay glyphs', () => {
    expect(boxArms('┌')).toEqual({ l: false, r: true, u: false, d: true, double: false });
    expect(boxArms('═')).toEqual({ l: true, r: true, u: false, d: false, double: true });
    expect(boxArms('A')).toBeNull();
    const s = surface(6, 2);
    s.text(0, 0, '──────', theme.border);
    s.text(0, 1, '──────', theme.good);
    const canvas = paint(s);
    // Through the middle of the row: outline, lit edge, iron, outline.
    const y = CELL / 2 - unit;
    expect([y - unit, y, y + unit, y + 2 * unit].map((py) => canvas.pixel(2 * CELL, py))).toEqual([gui.outline, gui.ironLight, gui.iron, gui.outline]);
    for (let x = 0; x < 6 * CELL; x += 1) for (let yy = 0; yy < CELL; yy += 1) expect(canvas.pixel(x, yy)).not.toBe(theme.border);
    let green = 0;
    for (let x = 0; x < 6 * CELL; x += 1) for (let yy = CELL; yy < 2 * CELL; yy += 1) if (canvas.pixel(x, yy) === theme.good) green += 1;
    expect(green).toBeGreaterThan(0);
  });
});

describe('T-957 a cell with no mark', () => {
  it('is drawn as its glyph, pixel for pixel as the glyph renderer draws it (as lettering), on stone', () => {
    const s = surface(8, 2);
    s.text(1, 0, 'Ab%', theme.bad);
    s.text(1, 1, 'x', theme.text, theme.panelBg);
    const graphics = paint(s);
    const glyph = glyphPaint(s);
    let same = 0;
    for (let y = 0; y < 2 * CELL; y += 1) {
      for (let x = 0; x < 8 * CELL; x += 1) {
        const fgGlyph = glyph.pixel(x, y) === theme.bad || glyph.pixel(x, y) === theme.text;
        // Every text pixel of the glyph renderer is a text pixel here, and no other pixel is.
        expect(graphics.pixel(x, y) === theme.bad || graphics.pixel(x, y) === theme.text).toBe(fgGlyph);
        if (fgGlyph) same += 1;
      }
    }
    expect(same).toBeGreaterThan(30);
    // The background is stone: near the theme's stones, never the glyph mode's black.
    expect(graphics.pixel(7 * CELL, 4)).not.toBe(theme.black);
    const near = (c: number, base: number): boolean => Math.abs(((c >> 8) & 255) - ((base >> 8) & 255)) <= 6;
    expect(near(graphics.pixel(7 * CELL + 3, 3), gui.stoneDark)).toBe(true);
    expect(near(graphics.pixel(CELL, CELL), gui.stone)).toBe(true);
  });

  it('a map hole is left alone', () => {
    const s = surface(4, 1);
    s.put(2, 0, GLYPH_MAP_HOLE, theme.black, theme.black);
    const canvas = new RasterCanvas(4 * CELL, CELL, masks);
    canvas.ctx.fillStyle = '#123456';
    canvas.ctx.fillRect(0, 0, 4 * CELL, CELL);
    new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, [], atlas);
    expect(canvas.pixel(2 * CELL + 5, 5)).toBe(0x123456);
    expect(canvas.pixel(5, 5)).not.toBe(0x123456);
  });
});

describe('T-957 the app', () => {
  it('draws every screen with the painter in graphics mode, and with the renderer in glyphs', async () => {
    const canvas = new RasterCanvas(1, 1, masks);
    const g = new Game({ canvas, seed: 't957', registry, createCanvas: factory, devicePixelRatio: 1, width: 640, height: 400 });
    await g.showMainMenu();
    g.render();
    const glyphFrames = g.renderer.frameCount;
    expect(canvas.pixel(2, 2)).toBe(theme.black);
    expect(g.uiSurface?.mode).toBe('glyphs');
    g.handleKey(press('F6'));
    g.render();
    expect(g.display).toBe('graphics');
    expect(g.uiSurface?.mode).toBe('graphics');
    expect(g.renderer.frameCount).toBe(glyphFrames);
    expect(canvas.pixel(2, 2)).not.toBe(theme.black);
    await g.start({ embark: 'default' });
    g.host.step(5);
    g.handleKey(press('u'));
    g.render();
    expect(g.uiSurface?.mode).toBe('graphics');
    expect(g.uiSurface?.marks.some((m) => m.kind === 'row' && m.selected)).toBe(true);
    // The sidebar's selected row is brass.
    const row = g.uiSurface?.marks.find((m) => m.kind === 'row' && m.selected);
    const cell = g.atlas.cellPx;
    if (row === undefined) throw new Error('no selected row');
    expect(canvas.pixel((row.rect.col + row.rect.cols - 1) * cell, row.rect.row * cell + Math.floor(cell / 2))).toBe(gui.brassPlate);
    g.handleKey(press('F6'));
    g.render();
    expect(g.renderer.frameCount).toBeGreaterThan(glyphFrames);
  });
});
