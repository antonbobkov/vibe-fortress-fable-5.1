/**
 * The canvas backend finishes the drawing of a held view's layers, and of the base and frame it makes
 * ready ahead, in the frame that budgets it, with no read of a pixel: a read waits for a GPU's whole
 * queue (hundreds of ms a frame in Chromium with a GPU, and seconds to a level change, the held
 * drawing paced by the clock then drawing its least a frame). Each canvas is drawn from into a pixel
 * of the backend's own instead, which carries out its recorded drawing with no wait.
 */

import { describe, expect, it, vi } from 'vitest';
import type { CanvasLike } from '@platform/canvas';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import type { DrawLayer, DrawLevel, DrawList, DrawOp } from '@render/iso/draw-list';
import type { Palette } from '@render/palette';
import type { SpriteAtlas } from '@render/sprites/atlas';
import { PixelCanvas, PixelCtx, pixelCanvasFactory } from './pixel-canvas';

const fakePalette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const noAtlas = {} as SpriteAtlas;
const VIEW_W = 160;
const VIEW_H = 112;

const diamond = (x: number, y: number, color: number, alpha: number): DrawOp => ({ kind: 'diamond', x, y, w: 16, h: 12, color, alpha, fill: true });

function layer(key: string, version: number, x0: number, y0: number, n: number): DrawLayer {
  const ops: DrawOp[] = [];
  for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) ops.push(diamond(x0 + i * 10, y0 + j * 7 - n * 6, 0x203040 + n * 0x301000 + version * 0x0a0a + (i + j) * 0x010203, (i + j + n) % 3 === 0 ? 0.6 : 1));
  return { key, version, ops, bounds: { x0: x0 - 8, y0: y0 - 6 - n * 6, x1: x0 + 39, y1: y0 + 28 - n * 6 } };
}

function list(version: number, extra?: Partial<DrawList>, at = ''): DrawList {
  const levels: DrawLevel[] = [0, 1, 2].map((n) => ({ z: n, layers: [layer(`${at}a${n}`, version, 4, 8, n), layer(`${at}b${n}`, version, 58, 20, n)], moving: n === 2 ? [diamond(20, 20, 0xc04020, 0.5)] : [] }));
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: 2, background: 0x101018, levels, top: [], ...extra };
}

describe('the canvas backend finishes a held view with no read of a pixel', () => {
  it('draws each canvas it finishes into a pixel of its own, and reads none, through a held view and its view made ready', () => {
    const made: PixelCanvas[] = [];
    const factory = (w: number, h: number): CanvasLike => {
      const c = pixelCanvasFactory(w, h) as unknown as PixelCanvas;
      made.push(c);
      return c as unknown as CanvasLike;
    };
    const read = vi.spyOn(PixelCtx.prototype, 'getImageData');
    const blit = vi.spyOn(PixelCtx.prototype, 'drawImage');
    const backend = new CanvasBackend(noAtlas, factory, fakePalette);
    const screen = new PixelCanvas(VIEW_W, VIEW_H);
    const ctx = screen.getContext('2d') as unknown as IsoCtx;
    backend.draw(ctx, list(0), 0, 0);
    // The next view's layers handed over as pending, drawn over the frames it is held; then its list as next, made ready, and again.
    // Another level's layers: no layer kept of their places.
    const next = list(1, {}, 'up ');
    const pending = next.levels.flatMap((l) => l.layers);
    backend.draw(ctx, list(0, { pending }), 0, 0);
    for (let k = 0; k < 20 && backend.behind; k += 1) backend.draw(ctx, list(0), 0, 0);
    backend.draw(ctx, list(0, { next }), 0, 0);
    for (let k = 0; k < 20 && backend.behind; k += 1) backend.draw(ctx, list(0), 0, 0);
    backend.draw(ctx, list(0, { next, nextShows: true }), 0, 0);
    for (let k = 0; k < 20 && backend.behind; k += 1) backend.draw(ctx, list(0), 0, 0);
    backend.draw(ctx, next, 0, 0);
    expect(backend.behind).toBe(false);
    expect(read).not.toHaveBeenCalled();
    const pixel = made.find((c) => c.width === 1 && c.height === 1);
    expect(pixel).toBeDefined();
    const finished = blit.mock.contexts.filter((c) => (c as PixelCtx).canvas === pixel).length;
    // Every pending layer's canvas at least once.
    expect(finished).toBeGreaterThanOrEqual(pending.length);
    read.mockRestore();
    blit.mockRestore();
  });
});
