/**
 * T-1160: Chrome blends a picture drawn at less than full opacity, unscaled, from its canvas's
 * top-left pixel on another path than from anywhere else, rounding some pixels the other way (seen
 * on the measure runs: water at 0.9 over a riverbed came out one darker in green wherever one
 * backend's tinted frame lay at its page's top left and the other's did not). So no tinted frame
 * lies at the top left of the canvas it is drawn from: a shared page's top shelf begins one pixel in,
 * and a frame on a canvas of its own lies one pixel in from its left. Two backends whose pages hold a
 * frame at different places then give the same pixels, and those a blend anywhere else gives.
 */

import { describe, expect, it } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { CanvasPages, ORIGIN_SKIP } from '@render/iso/canvas-pages';
import type { DrawList, DrawOp } from '@render/iso/draw-list';
import type { Palette } from '@render/palette';
import type { FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { Raster } from '@render/sprites/raster';
import { TINT_CANVAS_LEFT, TintCache } from '@render/sprites/tint';
import { originPathCanvasFactory, PixelCanvas } from './pixel-canvas';

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;

/** White frames: two 4 × 4, and one as wide as a tint page (512 × 1), which finds no room on the pages and gets a canvas of its own. */
const white = (w: number, h: number): Raster => {
  const r = new Raster(w, h);
  r.data.fill(255);
  return r;
};
const packed = [white(4, 4), white(4, 4), white(512, 1)];
const frames: FrameRef[] = [
  { id: 0, page: 0, x: 4, y: 0, w: 4, h: 4, anchor: { x: 0, y: 4 }, cut: { x: 0, y: 0, w: 4, h: 4 }, flip: false },
  { id: 1, page: 0, x: 8, y: 0, w: 4, h: 4, anchor: { x: 0, y: 4 }, cut: { x: 0, y: 0, w: 4, h: 4 }, flip: false },
  { id: 2, page: 0, x: 0, y: 8, w: 512, h: 1, anchor: { x: 0, y: 1 }, cut: { x: 0, y: 0, w: 512, h: 1 }, flip: false },
];
const page = new PixelCanvas(512, 16, true);
const atlas = {
  canvases: () => [page],
  packedPixels: (f: FrameRef) => packed[f.id] as Raster,
  tintSource: (f: FrameRef) => ({ id: f.id, pixels: () => packed[f.id] as Raster }),
} as unknown as SpriteAtlas;

/** A white frame tinted white (so drawn from the tinted frames), at an opacity, over black. */
const sprite = (f: number, x: number, y: number, alpha: number): DrawOp => ({ kind: 'sprite', frame: frames[f] as FrameRef, x, y, tint: 0xffffff, alpha });

const VIEW = 24;
const list = (moving: readonly DrawOp[]): DrawList => ({ viewW: VIEW, viewH: VIEW, originX: 0, originY: 0, zoom: 1, background: 0x000000, levels: [{ z: 0, layers: [], moving }], top: [] });

function drawn(backend: CanvasBackend, l: DrawList): PixelCanvas {
  const c = new PixelCanvas(VIEW, VIEW, true);
  backend.draw(c.getContext('2d') as unknown as IsoCtx, l, 0, 0);
  return c;
}

const red = (c: PixelCanvas, x: number, y: number): number => c.data[(y * c.width + x) * 4] as number;

/** White at 0.9 over black, blended anywhere but at a canvas's top left: 229.5, rounded. */
const BLENDED = Math.round(255 * 0.9);

describe('T-1160 no tinted frame drawn from its canvas’s top-left pixel', () => {
  it('gives the same pixels from two backends whose pages hold the frame at different places', () => {
    const shown = list([sprite(0, 8, 12, 0.9)]);
    // The composer's first tinted frame goes first on its page; the reference's comes after another.
    const composed = new CanvasBackend(atlas, originPathCanvasFactory, palette);
    const reference = new CanvasBackend(atlas, originPathCanvasFactory, palette, { compose: false });
    drawn(reference, list([sprite(1, 8, 12, 1)]));
    const a = drawn(composed, shown);
    const b = drawn(reference, shown);
    expect(red(a, 9, 10)).toBe(BLENDED);
    expect(red(b, 9, 10)).toBe(BLENDED);
  });

  it('draws a frame on a canvas of its own from one pixel in, as from a page', () => {
    const backend = new CanvasBackend(atlas, originPathCanvasFactory, palette);
    const c = drawn(backend, list([sprite(2, 2, 12, 0.9)]));
    expect(red(c, 5, 11)).toBe(BLENDED);
    // The frame's canvas of its own: one clear column, then the frame.
    const tints = new TintCache(originPathCanvasFactory);
    const own = tints.canvas(atlas.tintSource(frames[2] as FrameRef), 0xffffff) as PixelCanvas;
    expect(own.width).toBe(TINT_CANVAS_LEFT + 512);
    expect(own.data[3]).toBe(0);
    expect(own.data[TINT_CANVAS_LEFT * 4 + 3]).toBe(255);
  });

  it('places nothing at a page’s top left, after the page is emptied too', () => {
    const pages = new CanvasPages(originPathCanvasFactory, 16, 1);
    const first = pages.place(4, 4);
    expect(first).not.toBeNull();
    expect([first?.x, first?.y]).toEqual([ORIGIN_SKIP, 0]);
    expect(pages.place(16 - ORIGIN_SKIP - 4, 8)?.x).toBe(ORIGIN_SKIP + 4);
    // The shelves below begin at the left edge.
    expect(pages.place(16 - ORIGIN_SKIP, 8)?.x).toBe(0);
    // A picture as wide as the page finds no room.
    expect(pages.place(16, 4)).toBeNull();
    // Full: in a later frame the page is emptied and filled again, from one pixel in.
    pages.nextFrame();
    const again = pages.place(4, 8);
    expect([again?.x, again?.y]).toEqual([ORIGIN_SKIP, 0]);
  });
});
