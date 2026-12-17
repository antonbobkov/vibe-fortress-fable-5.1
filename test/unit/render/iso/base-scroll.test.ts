/**
 * A pan out of the composer's base: the base keeps the pixels the new place shares, moved on its own
 * canvas, and draws only the strips that came into it (the base drawn again whole cost a held arrow
 * its long frames at zoom 1). Every frame comes out as a whole drawing makes it, the base's layers
 * changing on the way too.
 */

import { describe, expect, it, vi } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { FrameComposer } from '@render/iso/backend-composite';
import type { DrawLayer, DrawLevel, DrawList, DrawOp } from '@render/iso/draw-list';
import type { Palette } from '@render/palette';
import type { SpriteAtlas } from '@render/sprites/atlas';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

const fakePalette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const noAtlas = {} as SpriteAtlas;
const VIEW_W = 480;
const VIEW_H = 336;

const diamond = (x: number, y: number, color: number, alpha: number): DrawOp => ({ kind: 'diamond', x, y, w: 16, h: 12, color, alpha, fill: true });

/** A layer of 4 × 4 diamonds at a place of a grid of places 48 world px apart. */
function layer(gx: number, gy: number, n: number, version: number): DrawLayer {
  const x0 = gx * 48;
  const y0 = gy * 40;
  const ops: DrawOp[] = [];
  for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) ops.push(diamond(x0 + i * 10, y0 + j * 7 - n * 6, 0x203040 + n * 0x301000 + version * 0x0a0a + ((gx + gy + i + j) % 7) * 0x0f0d0b, (i + j + n) % 3 === 0 ? 0.6 : 1));
  return { key: `${gx},${gy},${n}`, version, ops, bounds: { x0: x0 - 8, y0: y0 - 6 - n * 6, x1: x0 + 39, y1: y0 + 28 - n * 6 } };
}

/** The view with its top left at world px (wx, wy), at zoom 2: two levels of layers over a grid round it, a picture moving over them. */
function list(wx: number, wy: number, frame: number): DrawList {
  const zoom = 2;
  const levels: DrawLevel[] = [0, 1].map((n) => {
    const layers: DrawLayer[] = [];
    for (let gy = Math.floor(wy / 40) - 1; gy <= Math.floor((wy + VIEW_H / zoom) / 40) + 1; gy += 1) {
      for (let gx = Math.floor(wx / 48) - 1; gx <= Math.floor((wx + VIEW_W / zoom) / 48) + 1; gx += 1) {
        const b = layer(gx, gy, n, 0).bounds;
        if (b.x1 <= wx || b.x0 >= wx + VIEW_W / zoom || b.y1 <= wy || b.y0 >= wy + VIEW_H / zoom) continue;
        // One layer changes its version on frame 5 (a chunk built again while the map moves).
        layers.push(layer(gx, gy, n, frame >= 5 && gx === 2 && gy === 1 && n === 1 ? 1 : 0));
      }
    }
    return { z: n, layers, moving: n === 1 ? [diamond(wx + 30 + frame, wy + 20, 0xc04020, 0.5)] : [] };
  });
  return { viewW: VIEW_W, viewH: VIEW_H, originX: -wx * zoom, originY: -wy * zoom, zoom, background: 0x101018, levels, top: [] };
}

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

describe('a pan out of the base draws only the strips that came into it', () => {
  it('each frame of a pan each way, past the base\'s margin, comes out as a whole drawing makes it, the base drawn whole only at the first', () => {
    const whole = vi.spyOn(FrameComposer.prototype as unknown as { whole(): void }, 'whole');
    const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette);
    const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, fakePalette, { compose: false });
    const path: [number, number][] = [];
    // Right, down, left and up, 12 world px a frame, far past the 64 px margin each way.
    let [x, y] = [100, 100];
    for (const [dx, dy] of [[12, 0], [0, 12], [-12, 0], [0, -12], [12, 12]] as const) for (let k = 0; k < 10; k += 1) path.push([(x += dx), (y += dy)]);
    let frame = 0;
    for (const [wx, wy] of path) {
      const l = list(wx, wy, frame);
      const a = new PixelCanvas(VIEW_W, VIEW_H);
      const b = new PixelCanvas(VIEW_W, VIEW_H);
      composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      expect(differing(a, b), `frame ${frame} at ${wx},${wy}`).toBe(0);
      frame += 1;
    }
    expect(whole).toHaveBeenCalledTimes(1);
    whole.mockRestore();
  });
});
