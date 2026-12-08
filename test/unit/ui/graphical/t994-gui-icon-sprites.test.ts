/**
 * T-994 and T-991: the graphical painter draws an `icon` mark's sprite from the sprite atlas (24 §
 * Graphical interface › Marks: "Icon: a sprite of the atlas"), fitted to its cells and hiding their
 * glyph; a key with no art keeps the plinth and the glyph.
 */
import { describe, expect, it } from 'vitest';
import { GlyphAtlas, type GlyphMask } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster } from '@render/sprites/raster';
import { SpriteRegistry } from '@render/sprites/registry';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { guiThemeOf } from '@ui/graphical/theme';
import { fitIcon } from '@ui/graphical/widgets';
import { Surface } from '@ui/surface';
import { glyphs, registry, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const CELL = 16;
const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);
const gui = guiThemeOf(palette);
const glyphAtlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });

const RED = 0xd83a2a;

/** Two test sprites: one in its own colour, one in greys that takes its cell's colour. */
function sprites(): SpriteRegistry {
  const reg = new SpriteRegistry();
  reg.define({
    key: 'icon:test/red', size: { w: 16, h: 16 }, anchor: { x: 8, y: 8 }, facings: 1, frames: { idle: 1 }, tint: 'none',
    draw: (r) => r.rect(2, 2, 12, 12, RED),
  });
  reg.define({
    key: 'icon:test/grey', size: { w: 8, h: 8 }, anchor: { x: 4, y: 4 }, facings: 1, frames: { idle: 1 }, tint: 'material',
    draw: (r) => r.rect(0, 0, 8, 8, 0xffffff),
  });
  return reg;
}

const masksList = (): GlyphMask[] => glyphs.chars.map((ch) => masks.get(ch) ?? new Uint8Array(0)) as GlyphMask[];
const spriteAtlas = SpriteAtlas.build(registry, palette, factory, { masks: masksList(), sprites: sprites() });

/** One cell with a glyph in a colour and an icon mark over it, drawn by the graphical painter. */
function paintIcon(key: string, fg: number, withAtlas = true): { canvas: RasterCanvas; painter: GraphicalUiPainter } {
  const cells = new CellBuffer(3, 1);
  cells.fill(0, theme.black, theme.black);
  const s = new Surface(cells, glyphs, theme, palette);
  s.mode = 'graphics';
  s.put(1, 0, glyphs.index('W'), fg, theme.black);
  s.mark({ kind: 'icon', rect: { col: 1, row: 0, cols: 1, rows: 1 }, sprite: key });
  const canvas = new RasterCanvas(3 * CELL, CELL, masks);
  const painter = new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory, withAtlas ? () => spriteAtlas : null);
  painter.draw(s.cells, s.marks, glyphAtlas);
  return { canvas, painter };
}

/** The colours drawn in the icon's cell. */
function cellColours(canvas: RasterCanvas): Set<number> {
  const out = new Set<number>();
  for (let y = 0; y < CELL; y += 1) for (let x = CELL; x < 2 * CELL; x += 1) out.add(canvas.pixel(x, y));
  return out;
}

describe('T-994 icon marks drawn from the sprite atlas', () => {
  it('an icon whose key has art draws its sprite in its cell and not the glyph', () => {
    const fg = theme.good;
    const { canvas, painter } = paintIcon('icon:test/red', fg);
    expect(painter.hasArt('icon:test/red')).toBe(true);
    // The sprite's 12 × 12 square, fitted 1:1 and centred in the 16 px cell.
    expect(canvas.pixel(CELL + 8, 8)).toBe(RED);
    expect(canvas.pixel(CELL + 2, 2)).toBe(RED);
    // No glyph pixel and no plinth.
    const colours = cellColours(canvas);
    expect(colours.has(fg)).toBe(false);
    expect(colours.has(gui.iron)).toBe(false);
  });

  it('a sprite in greys takes its cell\'s colour', () => {
    const fg = theme.good;
    const { canvas } = paintIcon('icon:test/grey', fg);
    // 8 × 8 grows by 2 to fill the cell.
    expect(canvas.pixel(CELL, 0)).toBe(fg);
    expect(canvas.pixel(2 * CELL - 1, CELL - 1)).toBe(fg);
  });

  it('a sprite in greys keeps its greys in a cell of the value colour, which names no material', () => {
    const { canvas } = paintIcon('icon:test/grey', gui.value);
    expect(canvas.pixel(CELL, 0)).toBe(0xffffff);
  });

  it('a key with no art keeps the plinth and the glyph', () => {
    const fg = theme.good;
    const { canvas, painter } = paintIcon('icon:test/missing', fg);
    expect(painter.hasArt('icon:test/missing')).toBe(false);
    expect(cellColours(canvas).has(gui.iron)).toBe(true);
    expect(cellColours(canvas).has(fg)).toBe(true);
  });

  it('with no atlas every icon is its glyph on a plinth', () => {
    const fg = theme.good;
    const { canvas } = paintIcon('icon:test/red', fg, false);
    expect(cellColours(canvas).has(gui.iron)).toBe(true);
    expect(cellColours(canvas).has(RED)).toBe(false);
    expect(cellColours(canvas).has(fg)).toBe(true);
  });
});

describe('T-994 fitting a sprite to its cells', () => {
  const square = (w: number, h: number, ox = 0, oy = 0): Raster => {
    const r = new Raster(w + ox * 2, h + oy * 2);
    r.rect(ox, oy, w, h, RED);
    return r;
  };
  const covered = (r: Raster): number => {
    let n = 0;
    for (let at = 3; at < r.data.length; at += 4) if ((r.data[at] as number) > 0) n += 1;
    return n;
  };

  it('grows a small picture by a whole factor, centred, its empty margin trimmed', () => {
    const fitted = fitIcon(square(6, 6, 5, 5), 16, 16);
    expect(covered(fitted)).toBe(12 * 12);
    expect(fitted.alphaAt(2, 2)).toBe(255);
    expect(fitted.alphaAt(1, 1)).toBe(0);
  });

  it('shrinks a large picture to fit, keeping its shape', () => {
    const fitted = fitIcon(square(32, 16), 16, 16);
    expect(covered(fitted)).toBe(16 * 8);
    expect(fitted.alphaAt(0, 4)).toBe(255);
    expect(fitted.alphaAt(0, 3)).toBe(0);
  });

  it('does not count a soft shadow as part of the picture', () => {
    const r = square(4, 4, 4, 4);
    r.rect(0, 11, 12, 1, 0x000000, 0.3);
    const fitted = fitIcon(r, 16, 16);
    expect(covered(fitted)).toBeGreaterThanOrEqual(16 * 16 - 16);
  });
});
