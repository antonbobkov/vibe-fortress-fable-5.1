/**
 * T-1029: an interface icon of a sprite that takes its cell's colour tints only the frame's own
 * layer; its accent and glow layers (cloth, fire, runes) are drawn over it in their own colours, as
 * the map draws them (23 › The sprite atlas; 24 › Marks, Icon).
 */
import { describe, expect, it } from 'vitest';
import { GlyphAtlas, type GlyphMask } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { Palette } from '@render/palette';
import { ART_MODULES } from '@render/iso/painter';
import { SpriteAtlas } from '@render/sprites/atlas';
import { setPaint, SpriteRegistry } from '@render/sprites/registry';
import { tintRaster } from '@render/sprites/tint';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { fitIcon } from '@ui/graphical/widgets';
import { Surface } from '@ui/surface';
import { glyphs, registry, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const CELL = 16;
const masks = fontMasks(registry);
const factory = rasterCanvasFactory(masks);
const palette = new Palette(registry);
const glyphAtlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });
const masksList = (): GlyphMask[] => glyphs.chars.map((ch) => masks.get(ch) ?? new Uint8Array(0)) as GlyphMask[];

const FIRE = 0xffa63a;
const CLOTH = 0x3a5cd8;

/** A grey lamp in a material's colour with a cloth band (accent) and a flame (glow); and a plain grey block. */
function sprites(): SpriteRegistry {
  const reg = new SpriteRegistry();
  reg.define({
    key: 'icon:test/lamp', size: { w: 16, h: 16 }, anchor: { x: 8, y: 8 }, facings: 1, frames: { idle: 1 }, tint: 'material',
    draw: (r, ctx) => {
      r.rect(0, 0, 16, 16, 0xc0c0c0);
      setPaint(ctx, 'accent');
      r.rect(0, 12, 16, 2, CLOTH);
      setPaint(ctx, 'glow');
      r.rect(6, 2, 4, 4, FIRE);
      setPaint(ctx, 'tinted');
    },
  });
  reg.define({
    key: 'icon:test/block', size: { w: 16, h: 16 }, anchor: { x: 8, y: 8 }, facings: 1, frames: { idle: 1 }, tint: 'material',
    draw: (r) => r.rect(0, 0, 16, 16, 0xc0c0c0),
  });
  return reg;
}

function paint(atlas: SpriteAtlas, key: string, fg: number): RasterCanvas {
  const cells = new CellBuffer(3, 1);
  cells.fill(0, theme.black, theme.black);
  const s = new Surface(cells, glyphs, theme, palette);
  s.mode = 'graphics';
  s.put(1, 0, glyphs.index('W'), fg, theme.black);
  s.mark({ kind: 'icon', rect: { col: 1, row: 0, cols: 1, rows: 1 }, sprite: key });
  const canvas = new RasterCanvas(3 * CELL, CELL, masks);
  new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory, () => atlas).draw(s.cells, s.marks, glyphAtlas);
  return canvas;
}

describe('T-1029 interface icons keep their accent and glow colours', () => {
  const atlas = SpriteAtlas.build(registry, palette, factory, { masks: masksList(), sprites: sprites() });

  it('a sprite in a coloured cell: its own layer takes the colour, its cloth and flame keep theirs', () => {
    const fg = theme.good;
    const canvas = paint(atlas, 'icon:test/lamp', fg);
    const ref = atlas.frame(atlas.resolve('icon:test/lamp'), 'idle', 0, 0);
    expect(ref.accent).toBeDefined();
    expect(ref.glow).toBeDefined();
    expect(canvas.pixel(CELL + 8, 3)).toBe(FIRE);
    expect(canvas.pixel(CELL + 1, 12)).toBe(CLOTH);
    const body = tintRaster(atlas.layerPixels(ref), fg).get(1, 8).c;
    expect(canvas.pixel(CELL + 1, 8)).toBe(body);
    expect(body).not.toBe(0xc0c0c0);
  });

  it('a plain material sprite\'s icon is unchanged: the whole picture tinted', () => {
    const fg = theme.good;
    const canvas = paint(atlas, 'icon:test/block', fg);
    const ref = atlas.frame(atlas.resolve('icon:test/block'), 'idle', 0, 0);
    const before = fitIcon(tintRaster(atlas.pixels(ref), fg), CELL, CELL);
    for (const [x, y] of [[0, 0], [8, 8], [15, 15]] as const) {
      const k = (y * CELL + x) * 4;
      const c = ((before.data[k] as number) << 16) | ((before.data[k + 1] as number) << 8) | (before.data[k + 2] as number);
      expect(canvas.pixel(CELL + x, y)).toBe(c);
    }
  });

  it('the hearth\'s icon in a coloured cell keeps its flame\'s colours', () => {
    // The art modules are loaded (the map painter's glob), so the hearth has its picture.
    expect(Object.keys(ART_MODULES).length).toBeGreaterThan(0);
    const game = SpriteAtlas.build(registry, palette, factory, { masks: masksList() });
    const sprite = game.resolve('building:hearth');
    const ref = game.frame(sprite, 'idle', 0, 0);
    expect(ref.glow).toBeDefined();
    const glow = game.layerPixels(ref.glow as NonNullable<typeof ref.glow>);
    const flame = new Set<number>();
    for (let y = 0; y < glow.height; y += 1) for (let x = 0; x < glow.width; x += 1) if (glow.alphaAt(x, y) === 255) flame.add(glow.get(x, y).c);
    expect(flame.size).toBeGreaterThan(0);
    // Drawn in cells of the bad colour (red, a tint far from fire), every opaque flame pixel keeps its colour.
    const cols = Math.ceil(ref.w / CELL);
    const rows = Math.ceil(ref.h / CELL);
    const big = new Surface(new CellBuffer(cols, rows), glyphs, theme, palette);
    big.mode = 'graphics';
    big.cells.fill(0, theme.black, theme.black);
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) big.put(c, r, glyphs.index('W'), theme.bad, theme.black);
    big.mark({ kind: 'icon', rect: { col: 0, row: 0, cols, rows }, sprite: 'building:hearth' });
    const canvas = new RasterCanvas(cols * CELL, rows * CELL, masks);
    new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory, () => game).draw(big.cells, big.marks, glyphAtlas);
    const drawn = new Set<number>();
    for (let y = 0; y < canvas.height; y += 1) for (let x = 0; x < canvas.width; x += 1) drawn.add(canvas.pixel(x, y));
    const kept = [...flame].filter((c) => drawn.has(c));
    expect(kept.length).toBe(flame.size);
  });
});
