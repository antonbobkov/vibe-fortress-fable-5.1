/**
 * T-1115: the canvas backend's frame at zoom 1. The frame composer (`backend-composite.ts`) draws it
 * as at every other zoom, over the last frame where its pictures changed, not every layer and op
 * again; and a run of a creature's layers (whole sprites at full opacity anchored at one place) is
 * drawn from a canvas of them together, kept while the same run is drawn again, the frame's share of
 * new ones made and the rest drawn together on a scratch canvas. Each frame is the reference
 * backend's, drawing every layer and op one by one, pixel for pixel, where no layer's half-clear
 * pixel lies over another's; where one does, a run is drawn the same in every frame, kept or not.
 */

import { describe, expect, it, vi } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import type { DrawLayer, DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import type { Palette } from '@render/palette';
import type { FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { Raster } from '@render/sprites/raster';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;

const VIEW_W = 200;
const VIEW_H = 120;

/** A creature's three layers, each a 14 × 20 frame anchored at (7, 18) and packed to its cut: a body with a half-clear shadow under it, clothes and hair over it. */
const FRAME_W = 14;
const FRAME_H = 20;
const ANCHOR = { x: 7, y: 18 };

interface Fake {
  readonly atlas: SpriteAtlas;
  readonly layers: readonly FrameRef[];
}

/** With `glaze`, a fourth layer, a half-clear cloak's hem, lies over the body's half-clear shadow. */
function fakeAtlas(glaze = false): Fake {
  const page = new Raster(64, 32);
  const rasters = new Map<number, Raster>();
  const refs: FrameRef[] = [];
  const cut = (id: number, px: number, cx: number, cy: number, w: number, h: number, alphaAt: (x: number, y: number) => number): void => {
    const r = new Raster(w, h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const a = alphaAt(x + cx, y + cy);
        if (a === 0) continue;
        const k = (y * w + x) * 4;
        // Neutral greys, tinted at draw time.
        const g = 120 + ((x * 37 + y * 11 + id * 5) % 120);
        r.data[k] = g;
        r.data[k + 1] = g;
        r.data[k + 2] = g;
        r.data[k + 3] = a;
        const p = (y * page.width + x + px) * 4;
        page.data[p] = g;
        page.data[p + 1] = g;
        page.data[p + 2] = g;
        page.data[p + 3] = a;
      }
    }
    rasters.set(id, r);
    refs.push({ id, page: 0, x: px, y: 0, w: FRAME_W, h: FRAME_H, anchor: ANCHOR, cut: { x: cx, y: cy, w, h }, flip: false } as FrameRef);
  };
  // The body: solid within an ellipse, its shadow (the bottom two rows) half clear.
  cut(1, 0, 0, 0, FRAME_W, FRAME_H, (x, y) => (y >= 18 ? (x > 2 && x < 12 ? 100 : 0) : ((x - 7) / 6) ** 2 + ((y - 9) / 9) ** 2 <= 1 ? 255 : 0));
  cut(2, 16, 2, 8, 10, 8, (x, y) => ((x + y) % 5 === 0 ? 0 : 255));
  cut(3, 28, 3, 0, 8, 6, (x, y) => (y < 3 || x % 2 === 0 ? 255 : 0));
  if (glaze) cut(4, 44, 0, 14, FRAME_W, 6, (x) => (x > 1 && x < 13 ? 140 : 0));
  const canvas = new PixelCanvas(page.width, page.height);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(page.width, page.height);
  image.data.set(page.data);
  ctx.putImageData(image, 0, 0);
  const atlas = {
    canvases: () => [canvas],
    tintSource: (f: FrameRef) => ({ id: f.id, pixels: () => rasters.get(f.id) as Raster }),
    packedPixels: (f: FrameRef) => rasters.get(f.id) as Raster,
  } as unknown as SpriteAtlas;
  return { atlas, layers: refs };
}

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

/** A layer of a few diamonds over the view. */
function ground(key: string, x0: number, y0: number): DrawLayer {
  const ops: DrawOp[] = [];
  for (let j = 0; j < 5; j += 1) for (let i = 0; i < 8; i += 1) ops.push(diamond(x0 + i * 12, y0 + j * 9, 0x305020 + (i + j) * 0x040302, (i + j) % 4 === 0 ? 0.7 : 1));
  return { key, version: 0, ops, bounds: { x0: x0 - 9, y0: y0 - 7, x1: x0 + 8 * 12 + 9, y1: y0 + 5 * 9 + 7 } };
}

/** `n` creatures of three layers each (tinted, the hair its sprite's own), the `k`th at a place moved by `dx`, and a diamond among them. */
function list(fake: Fake, n: number, dx: number, zoom: number): DrawList {
  const moving: DrawOp[] = [];
  for (let k = 0; k < n; k += 1) {
    const x = 12 + ((k * 29) % 170) + (k % 2 === 0 ? dx : 0);
    const y = 26 + ((k * 17) % 80);
    const tints = [0xd0a080 + k, 0x4060c0 + ((k * 3) % 16), null];
    fake.layers.forEach((frame, j) => moving.push({ kind: 'sprite', frame, x, y, tint: tints[j] ?? null, alpha: 1 } satisfies SpriteOp));
    if (k % 5 === 0) moving.push(diamond(x + 4, y + 2, 0xe0e040, 0.5, 6, 4));
  }
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom, background: 0x101018, levels: [{ z: 0, layers: [ground('g', 10, 12), ground('h', 100, 60)], moving }], top: [diamond(40, 40, 0xffffff, 0.3, 10, 8)] };
}

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

/** Each list drawn by a composing backend and by the reference: the ops and runs the composer drew for each, the pixels the same. */
function drawAll(atlas: SpriteAtlas, lists: readonly DrawList[]): { ops: number[]; runs: number[]; made: number[] } {
  const composed = new CanvasBackend(atlas, pixelCanvasFactory, palette);
  const reference = new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false });
  const op = vi.spyOn(composed, 'op');
  const run = vi.spyOn(composed as unknown as { stack: (...a: unknown[]) => void }, 'stack');
  const make = vi.spyOn(composed as unknown as { stackCanvas: (...a: unknown[]) => unknown }, 'stackCanvas');
  const ops: number[] = [];
  const runs: number[] = [];
  const made: number[] = [];
  for (const l of lists) {
    const w = VIEW_W * l.zoom;
    const h = VIEW_H * l.zoom;
    const a = new PixelCanvas(w, h);
    const b = new PixelCanvas(w, h);
    op.mockClear();
    run.mockClear();
    make.mockClear();
    composed.draw(a.getContext('2d') as unknown as IsoCtx, { ...l, viewW: w, viewH: h }, 0, 0);
    ops.push(op.mock.calls.length);
    runs.push(run.mock.calls.length);
    made.push(make.mock.calls.length);
    reference.draw(b.getContext('2d') as unknown as IsoCtx, { ...l, viewW: w, viewH: h }, 0, 0);
    expect(differing(a, b)).toBe(0);
  }
  return { ops, runs, made };
}

describe('T-1115 the frame at zoom 1', () => {
  it('is composed: the same pictures again draw nothing, a few moved draw round themselves', () => {
    const fake = fakeAtlas();
    const first = list(fake, 6, 0, 1);
    const moved = list(fake, 6, 1, 1);
    const { ops, runs } = drawAll(fake.atlas, [first, list(fake, 6, 0, 1), moved]);
    // The same pictures: nothing drawn again.
    expect(ops[1]).toBe(0);
    expect(runs[1]).toBe(0);
    // Three creatures moved: their runs drawn again, not every op of the frame.
    expect(runs[2]).toBeGreaterThan(0);
    expect(runs[2]).toBeLessThan(6);
  });

  it('draws a run of a creature\'s layers as one, at zoom 1 and above', () => {
    for (const zoom of [1, 2]) {
      const fake = fakeAtlas();
      const n = 8;
      const { ops, runs } = drawAll(fake.atlas, [list(fake, n, 0, zoom), list(fake, n, 2, zoom), list(fake, n, 0, zoom)]);
      // The first frame makes each run's canvas (its layers drawn on it), one run drawn each.
      expect(runs[0]).toBe(n);
      // Moved back and forth: the runs kept are drawn from their canvases, no layer drawn alone.
      const layered = n * fake.layers.length;
      expect(ops[1]).toBeLessThan(layered / 2);
      expect(runs[1]).toBeGreaterThan(0);
      expect(ops[2]).toBeLessThan(layered / 2);
    }
  });

  it('makes at most its share of new runs a frame, drawing the rest together unkept, the pixels the same', () => {
    const fake = fakeAtlas();
    // Forty creatures of their own tints: more new runs than a frame makes.
    const { ops, runs, made } = drawAll(fake.atlas, [list(fake, 40, 0, 1), list(fake, 40, 0, 1), list(fake, 40, 1, 1), list(fake, 40, 1, 1), list(fake, 40, 0, 1)]);
    expect(runs[0]).toBe(40);
    // A frame's share made, the rest drawn on the scratch canvas; the next frame makes them, though it draws none of them.
    expect(made[0]).toBe(24);
    expect(runs[1]).toBe(0);
    expect(ops[1]).toBe(16 * 3);
    expect(made[1]).toBe(16);
    // Moved: drawn from the runs kept, none made.
    expect(runs[2]).toBeGreaterThan(0);
    expect((made[2] as number) + (made[3] as number) + (made[4] as number)).toBe(0);
    expect(Math.max(...made)).toBeLessThanOrEqual(24);
  });

  it('draws a run past the frame\'s share as it draws a kept one, where half-clear layers overlap (a fresh painter as one that drew the view before)', () => {
    const fake = fakeAtlas(true);
    const view = (): DrawList => list(fake, 40, 0, 1);
    const frame = (backend: CanvasBackend, l = view()): PixelCanvas => {
      const c = new PixelCanvas(VIEW_W, VIEW_H);
      backend.draw(c.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      return c;
    };
    // A backend that has drawn the creatures over frames enough to keep every run (the view emptied
    // between, so the composer draws them again each time and not its last frame's pixels).
    const before = new CanvasBackend(fake.atlas, pixelCanvasFactory, palette);
    for (let n = 0; n < 2; n += 1) {
      frame(before);
      frame(before, list(fake, 0, 0, 1));
    }
    const kept = frame(before);
    // A new backend's first frame: its share of runs made and kept, the rest not.
    const fresh = new CanvasBackend(fake.atlas, pixelCanvasFactory, palette);
    const make = vi.spyOn(fresh as unknown as { stackCanvas: (...a: unknown[]) => unknown }, 'stackCanvas');
    const first = frame(fresh);
    expect(make.mock.calls.length).toBe(24);
    expect(differing(first, kept)).toBe(0);
  });
});
