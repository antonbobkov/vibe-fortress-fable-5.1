/**
 * T-1115 (pass 8): the frame composer keeps its buried pictures (the moving pictures of the levels
 * below the last with a layer in view) with what is under and over them, so a frame whose pictures
 * above move over them copies the cells they reach and does not draw them again; it draws them again
 * where they, its base or its low base changed. Each frame as the backend drawing every layer and op
 * scaled makes it, pixel for pixel, on a software canvas whose blending depends on order.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import type { DrawLayer, DrawLevel, DrawList, DrawOp } from '@render/iso/draw-list';
import { pass8Switch } from '@render/iso/look-switch';
import type { Palette } from '@render/palette';
import type { SpriteAtlas } from '@render/sprites/atlas';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const atlas = {} as SpriteAtlas;

const VIEW_W = 160;
const VIEW_H = 112;

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

/** A layer of diamonds on a grid, its colours by level and version. */
function layer(key: string, version: number, x0: number, y0: number, level: number): DrawLayer {
  const ops: DrawOp[] = [];
  for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) ops.push(diamond(x0 + i * 10, y0 + j * 7 - level * 6, 0x203040 + level * 0x301000 + version * 0x000a0a + (i + j) * 0x010203, (i + j + level) % 3 === 0 ? 0.6 : 1));
  return { key, version, ops, bounds: { x0: x0 - 8, y0: y0 - 6 - level * 6, x1: x0 + 39, y1: y0 + 28 - level * 6 } };
}

/** The buried pictures: on levels 0 and 1, below level 2's layers; `shift` moves them. */
function buried(shift: number): DrawOp[][] {
  return [0, 1].map((n) => Array.from({ length: 3 }, (_, k) => diamond(14 + k * 17 + shift, 16 + k * 6 + n * 4, 0x3060c0 + n * 0x204000, 0.5 + 0.1 * k, 8, 6)));
}

/** Three levels of layers; the buried pictures given, and pictures on level 2 placed by the frame over them. */
function list(frame: number, below: readonly DrawOp[][], versions: readonly number[] = [0, 0, 0]): DrawList {
  const levels: DrawLevel[] = [0, 1, 2].map((n) => ({
    z: n,
    layers: [layer(`a${n}`, versions[n] as number, 4, 8, n), layer(`b${n}`, versions[n] as number, 38, 14, n)],
    moving: n < 2 ? (below[n] as DrawOp[]) : Array.from({ length: 6 }, (_, k) => diamond(12 + ((k * 11 + frame * 3) % 56), 14 + ((k * 5 + frame) % 20), 0xc04020, 0.5 + 0.1 * (k % 4), 8, 6)),
  }));
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: 1, background: 0x101018, levels, top: [] };
}

/** How many pixels of two canvases differ. */
function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

afterEach(() => {
  pass8Switch.buriedOff = false;
});

describe('T-1115 the buried pictures kept with what is under and over them', () => {
  /** Each frame drawn by the composer and by the backend drawing every op; the buried pictures' ops the composer drew, frame by frame. */
  function run(frames: readonly DrawList[]): number[] {
    const composed = new CanvasBackend(atlas, pixelCanvasFactory, palette);
    const reference = new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false });
    const op = vi.spyOn(composed, 'op');
    const drawnBuried: number[] = [];
    for (const l of frames) {
      const below = new Set<DrawOp>([...(l.levels[0] as DrawLevel).moving, ...(l.levels[1] as DrawLevel).moving]);
      const a = new PixelCanvas(VIEW_W, VIEW_H);
      const b = new PixelCanvas(VIEW_W, VIEW_H);
      op.mockClear();
      composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      drawnBuried.push(op.mock.calls.filter((c) => below.has(c[1] as DrawOp)).length);
      reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      expect(differing(a, b)).toBe(0);
    }
    return drawnBuried;
  }

  const still = buried(0);
  const frames = [
    list(0, still),
    // The pictures above move over the buried ones, which stay.
    list(1, still),
    list(2, still),
    list(3, still),
    // A buried picture moves.
    list(4, buried(3)),
    list(5, buried(3)),
    // A layer between them changes.
    list(6, buried(3), [0, 1, 0]),
    list(7, buried(3), [0, 1, 0]),
    // A layer under them changes.
    list(8, buried(3), [1, 1, 0]),
    list(9, buried(3), [1, 1, 0]),
  ];

  it('draws every frame as the backend drawing every layer and op does, and the buried pictures again only where they or the layers changed', () => {
    const drawn = run(frames);
    // Frames whose buried pictures and layers are as before draw none of them again.
    expect(drawn[2]).toBe(0);
    expect(drawn[3]).toBe(0);
    expect(drawn[5]).toBe(0);
    expect(drawn[7]).toBe(0);
    expect(drawn[9]).toBe(0);
    // Where they moved, or a layer changed, they are drawn again.
    expect(drawn[4]).toBeGreaterThan(0);
  });

  it('as before it, draws the buried pictures again in each frame whose pictures above move over them', () => {
    pass8Switch.buriedOff = true;
    const drawn = run(frames);
    expect(drawn[2]).toBeGreaterThan(0);
    expect(drawn[3]).toBeGreaterThan(0);
  });
});
