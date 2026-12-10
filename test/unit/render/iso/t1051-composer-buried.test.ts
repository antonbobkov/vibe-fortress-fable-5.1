/**
 * T-1051: the canvas backend's frame composer (`backend-composite.ts`) draws every frame as the
 * backend drawing each layer and op scaled onto the context does, pixel for pixel, on a software
 * canvas whose blending depends on order: with few buried moving pictures (below a level with a
 * layer) the base holds every level's layers and their boxes are drawn again; with many, the base
 * holds the levels up to the first with moving pictures; and as a list goes from one to the other.
 * A frame whose moving pictures are those of the last, in the same order, draws again only the
 * boxes of those that changed, and nothing when none did.
 */

import { describe, expect, it, vi } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import type { DrawLayer, DrawLevel, DrawList, DrawOp } from '@render/iso/draw-list';
import type { Palette } from '@render/palette';
import type { SpriteAtlas } from '@render/sprites/atlas';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const atlas = {} as SpriteAtlas;

const VIEW_W = 160;
const VIEW_H = 112;
const ZOOM = 2;

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

/** A layer of diamonds on a grid, its colours by level and version. */
function layer(key: string, version: number, x0: number, y0: number, level: number): DrawLayer {
  const ops: DrawOp[] = [];
  for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) ops.push(diamond(x0 + i * 10, y0 + j * 7 - level * 6, 0x203040 + level * 0x301000 + version * 0x000a0a + (i + j) * 0x010203, (i + j + level) % 3 === 0 ? 0.6 : 1));
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  for (const op of ops) {
    if (op.kind !== 'diamond') continue;
    bx0 = Math.min(bx0, Math.floor(op.x - op.w / 2));
    by0 = Math.min(by0, Math.floor(op.y - op.h / 2));
    bx1 = Math.max(bx1, Math.ceil(op.x + op.w / 2) + 1);
    by1 = Math.max(by1, Math.ceil(op.y + op.h / 2) + 1);
  }
  return { key, version, ops, bounds: { x0: bx0, y0: by0, x1: bx1, y1: by1 } };
}

/** Three levels of layers; `movers[n]` moving pictures on level n, placed by the frame. */
function list(frame: number, movers: readonly number[], versions: readonly number[] = [0, 0, 0]): DrawList {
  const levels: DrawLevel[] = [0, 1, 2].map((n) => ({
    z: n,
    layers: [layer(`a${n}`, versions[n] as number, 4, 8, n), layer(`b${n}`, versions[n] as number, 38, 14, n)],
    moving: Array.from({ length: movers[n] as number }, (_, k) => diamond(8 + ((k * 13 + frame * 3 + n * 7) % 60), 12 + ((k * 5 + frame + n * 3) % 30), 0xc04020 + n * 0x002040, 0.5 + 0.1 * (k % 4), 8, 6)),
  }));
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: ZOOM, background: 0x101018, levels, top: [diamond(30, 30, 0xffffff, 0.3, 10, 8)] };
}

/** How many device pixels of two canvases differ. */
function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

describe('T-1051 the frame composer, with buried moving pictures', () => {
  it('draws each frame as the backend drawing every layer and op scaled does, whichever way it composes', () => {
    const composed = new CanvasBackend(atlas, pixelCanvasFactory, palette);
    const reference = new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false });
    const frames: DrawList[] = [];
    // Few buried (levels 0 and 1 below the top layer's level 2), then many, then few again, a layer's version moving between.
    for (let f = 0; f < 5; f += 1) frames.push(list(f, [2, 3, 12]));
    for (let f = 5; f < 8; f += 1) frames.push(list(f, [40, 40, 12]));
    for (let f = 8; f < 12; f += 1) frames.push(list(f, [1, 0, 12], f >= 10 ? [0, 1, 0] : [0, 0, 0]));
    frames.push(list(12, [0, 0, 0]));
    for (const l of frames) {
      const a = new PixelCanvas(VIEW_W, VIEW_H);
      const b = new PixelCanvas(VIEW_W, VIEW_H);
      composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      expect(differing(a, b)).toBe(0);
    }
  });

  it('the order matters on this canvas: buried pictures drawn over the levels above them differ', () => {
    const l = list(0, [3, 0, 0]);
    // The buried pictures moved up to the top level: drawn over the layers that covered them.
    const lifted: DrawList = { ...l, levels: l.levels.map((v, n) => ({ ...v, moving: n === 2 ? (l.levels[0] as DrawLevel).moving : [] })) };
    const a = new PixelCanvas(VIEW_W, VIEW_H);
    const b = new PixelCanvas(VIEW_W, VIEW_H);
    new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false }).draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
    new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false }).draw(b.getContext('2d') as unknown as IsoCtx, lifted, 0, 0);
    expect(differing(a, b)).toBeGreaterThan(0);
  });

  it('a frame like the last draws nothing again, and one with a few pictures changed draws only their boxes, as a whole drawing makes it', () => {
    const composed = new CanvasBackend(atlas, pixelCanvasFactory, palette);
    const reference = new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false });
    const base = list(0, [2, 1, 30]);
    const top = base.levels[2] as DrawLevel;
    const moved = (f: (ops: DrawOp[]) => DrawOp[]): DrawList => ({ ...base, levels: base.levels.map((v, n) => (n === 2 ? { ...top, moving: f([...top.moving]) } : v)) });
    const shift = (op: DrawOp, dx: number): DrawOp => (op.kind === 'diamond' ? { ...op, x: op.x + dx } : op);
    const frames: { readonly list: DrawList; readonly ops: 'none' | 'some' | 'any' }[] = [
      { list: base, ops: 'any' },
      // The same pictures, as new objects: nothing is drawn again.
      { list: list(0, [2, 1, 30]), ops: 'none' },
      // One picture moved, one gone, one new.
      { list: moved((ops) => [shift(ops[0] as DrawOp, 3), ...ops.slice(1, 20), ...ops.slice(21), diamond(70, 40, 0x00ff00, 0.5)]), ops: 'some' },
      // Two overlapping pictures drawn in the other order: drawn again whole.
      { list: moved((ops) => [ops[1] as DrawOp, ops[0] as DrawOp, ...ops.slice(2)]), ops: 'any' },
      { list: base, ops: 'any' },
      // A buried picture moved.
      { list: { ...base, levels: base.levels.map((v, n) => (n === 0 ? { ...v, moving: v.moving.map((op) => shift(op, 2)) } : v)) }, ops: 'some' },
    ];
    const op = vi.spyOn(composed, 'op');
    const total = frames[0]?.list.levels.reduce((n, v) => n + v.moving.length, 0) ?? 0;
    for (const { list: l, ops } of frames) {
      const a = new PixelCanvas(VIEW_W, VIEW_H);
      const b = new PixelCanvas(VIEW_W, VIEW_H);
      op.mockClear();
      composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      const calls = op.mock.calls.length;
      reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
      expect(differing(a, b)).toBe(0);
      if (ops === 'none') expect(calls).toBe(0);
      if (ops === 'some') expect(calls).toBeGreaterThan(0);
      if (ops === 'some') expect(calls).toBeLessThan(total);
    }
  });
});
