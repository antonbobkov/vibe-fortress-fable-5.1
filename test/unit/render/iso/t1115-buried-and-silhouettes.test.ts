/**
 * T-1115: the frame at zoom 1 over a big fortress. Many buried moving pictures (those of levels
 * below the last with a layer in view) in a small part of the frame keep every level's layers in the
 * frame composer's base, their cells drawn again from the background up, so a picture moved on the
 * top level draws no layer again; only buried pictures whose cells cover much of the frame stop the
 * base below them. And silhouettes are written side by side on a few shared page canvases, not each
 * on a canvas of its own, each drawn as a canvas of its own draws it, after the pages fill and are
 * written over too.
 */

import { describe, expect, it, vi } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import type { DrawLayer, DrawLevel, DrawList, DrawOp, SilhouetteOp, SpriteOp } from '@render/iso/draw-list';
import { bodySolidBox, SILHOUETTE_ALPHA, silhouetteArea, silhouettePixels } from '@render/iso/silhouette';
import type { Palette } from '@render/palette';
import type { FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const noAtlas = {} as SpriteAtlas;

const VIEW_W = 240;
const VIEW_H = 160;
const ZOOM = 2;

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

/** A layer of diamonds in rows from `(x0, y0)`, raised by its level. */
function layer(key: string, x0: number, y0: number, level: number): DrawLayer {
  const ops: DrawOp[] = [];
  for (let j = 0; j < 5; j += 1) for (let i = 0; i < 9; i += 1) ops.push(diamond(x0 + i * 10, y0 + j * 7 - level * 6, 0x203040 + level * 0x301000 + (i + j) * 0x010203, (i + j + level) % 3 === 0 ? 0.6 : 1));
  return { key, version: 0, ops, bounds: { x0: x0 - 8, y0: y0 - 6 - level * 6, x1: x0 + 8 * 10 + 9, y1: y0 + 4 * 7 + 7 - level * 6 } };
}

/** Three levels of layers over the view; level 0 holds `buried` moving pictures in a corner, level 2 two pictures, the second at `x`. */
function list(buried: number, x: number): DrawList {
  const levels: DrawLevel[] = [0, 1, 2].map((n) => ({
    z: n,
    layers: [layer(`a${n}`, 6, 14, n), layer(`b${n}`, 30, 46, n)],
    moving:
      n === 0
        ? Array.from({ length: buried }, (_, k) => diamond(10 + (k % 7), 14 + (k % 5), 0xc04020 + k, 0.5 + 0.1 * (k % 4), 8, 6))
        : n === 2
          ? [diamond(20, 20, 0x40c020, 0.8, 8, 6), diamond(x, 60, 0x2040c0, 1, 8, 6)]
          : [],
  }));
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: ZOOM, background: 0x101018, levels, top: [] };
}

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

describe('T-1115 many buried pictures in a small part of the frame', () => {
  it('keep every level in the base: a picture moved on the top level draws no layer again, the pixels the backend drawing every layer and op makes', () => {
    const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, palette);
    const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, palette, { compose: false });
    const drawsLayers = composed as unknown as { layer: (...a: unknown[]) => boolean; layerWithin: (...a: unknown[]) => void };
    const layer = vi.spyOn(drawsLayers, 'layer');
    const within = vi.spyOn(drawsLayers, 'layerWithin');
    const drawn: number[] = [];
    for (const x of [90, 92, 94, 94]) {
      const l = list(100, x);
      const a = new PixelCanvas(VIEW_W, VIEW_H);
      const b = new PixelCanvas(VIEW_W, VIEW_H);
      layer.mockClear();
      within.mockClear();
      composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      drawn.push(layer.mock.calls.length + within.mock.calls.length);
      reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      expect(differing(a, b)).toBe(0);
    }
    // After the first frame (the base drawn), the moved picture's cells come from the base: no layer drawn.
    expect(drawn.slice(1)).toEqual([0, 0, 0]);
  });
});

describe('T-1115 silhouettes on shared pages', () => {
  const pixels = new Map<number, Uint8ClampedArray>();
  /** A frame of `w × h` px: a blob, solid in the middle and ragged at its edge. */
  const frame = (id: number, w: number, h: number, ax: number, ay: number): FrameRef => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      const x = i % w;
      const y = Math.floor(i / w);
      const r = (Math.imul((x * 73856093) ^ (y * 19349663) ^ (id * 83492791), 0x9e3779b1) >>> 0) / 2 ** 32;
      const d = Math.hypot((x - w / 2) / w, (y - h / 2) / h);
      data[i * 4 + 3] = d < 0.3 || (d < 0.5 && r < 0.6) ? 200 : 0;
    }
    pixels.set(id, data);
    return { id, w, h, anchor: { x: ax, y: ay } } as unknown as FrameRef;
  };
  const atlas = { pixels: (f: FrameRef) => ({ width: f.w, height: f.h, data: pixels.get(f.id) as Uint8ClampedArray }) } as unknown as SpriteAtlas;
  const creature = [frame(1, 20, 14, 10, 12)];
  const maskFrame = frame(2, 36, 36, 18, 30);

  /** The frame's silhouettes, each of its own shape (the creature a pixel further each time). */
  const ops = (from: number, n: number): SilhouetteOp[] =>
    Array.from({ length: n }, (_, k) => {
      const at = from + k;
      const mask: SpriteOp = { kind: 'sprite', frame: maskFrame, x: 40, y: 50, tint: null, alpha: 1 };
      return { kind: 'silhouette', frames: creature, x: 30 + (at % 23), y: 40 + (Math.floor(at / 23) % 17), mask, color: 0x30c0f0 + at * 0x10101, alpha: k % 3 === 0 ? 0.5 : 1 };
    });
  const listOf = (moving: SilhouetteOp[]): DrawList => ({ viewW: 96, viewH: 96, originX: 0, originY: 0, zoom: 1, background: 0x000000, levels: [{ z: 0, layers: [], moving }], top: [] });

  /** The frame as a canvas of its own for each silhouette draws it. */
  function expected(moving: readonly SilhouetteOp[]): PixelCanvas {
    const out = new PixelCanvas(96, 96);
    const ctx = out.getContext('2d') as unknown as IsoCtx;
    ctx.fillStyle = palette.hex(0);
    ctx.fillRect(0, 0, 96, 96);
    for (const op of moving) {
      const s = silhouettePixels(atlas, op);
      if (s.count === 0) continue;
      const own = new PixelCanvas(s.w, s.h);
      const c = own.getContext('2d') as unknown as CanvasRenderingContext2D;
      const image = c.createImageData(s.w, s.h);
      for (let i = 0; i < s.px.length; i += 1) {
        const k = s.px[i] as number;
        if (k === 0) continue;
        image.data.set([(op.color >> 16) & 255, (op.color >> 8) & 255, op.color & 255, SILHOUETTE_ALPHA[k] as number], i * 4);
      }
      c.putImageData(image, 0, 0);
      ctx.globalAlpha = op.alpha;
      ctx.drawImage(own as unknown as CanvasImageSource, 0, 0, s.w, s.h, s.x0, s.y0, s.w, s.h);
      ctx.globalAlpha = 1;
    }
    return out;
  }

  it('draws a frame\'s new silhouettes on a few canvases, as canvases of their own draw them, over frames that fill the pages', () => {
    let made = 0;
    const counting = (w: number, h: number): PixelCanvas => {
      made += 1;
      return pixelCanvasFactory(w, h) as PixelCanvas;
    };
    const backend = new CanvasBackend(atlas, counting, palette, { compose: false });
    for (let f = 0; f < 4; f += 1) {
      // 150 new silhouettes a frame, some of the frame before again.
      const moving = [...ops(f * 150 - 20, 20), ...ops(f * 150, 150)];
      const a = new PixelCanvas(96, 96);
      backend.draw(a.getContext('2d') as unknown as IsoCtx, listOf(moving), 0, 0);
      expect(differing(a, expected(moving))).toBe(0);
    }
    // Three pages, not one a silhouette.
    expect(made).toBeLessThanOrEqual(3);
  });

  // Pass 4: a creature whose silhouettes' boxes are too small to hide its share is not silhouetted, and their pixels are not worked out.
  it('bounds a silhouette\'s pixels by its creature\'s and its mask\'s solid boxes, tighter than their frames\' boxes', () => {
    let tighter = 0;
    for (const op of ops(0, 400)) {
      const s = silhouettePixels(atlas, op);
      const area = silhouetteArea(atlas, op, bodySolidBox(atlas, op.frames));
      expect(area).toBe(silhouetteArea(atlas, op));
      expect(s.count).toBeLessThanOrEqual(area);
      // The frames' boxes' overlap, the box the pixels are worked out in.
      if (area < s.w * s.h) tighter += 1;
    }
    expect(tighter).toBeGreaterThan(100);
  });
});
