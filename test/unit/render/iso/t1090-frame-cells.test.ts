/**
 * T-1090: the frame composer (`backend-composite.ts`) draws a frame over the last one only in the
 * cells its changed pictures reach, under one clip of them all, whether its base holds every level's
 * layers (few buried pictures) or stops below the first level with moving pictures (many), as the
 * game at 4× has; a layer drawn over the base's copy that changes draws its box again. Each frame is
 * the backend drawing every layer and op scaled, pixel for pixel. And a silhouette's pixels, now made
 * from the creature's kept body, are those of the rule as it reads; its canvas, drawn on again once
 * another silhouette's is let go, draws what a canvas made for it draws. The renderer leaves out the
 * moving pictures wholly outside the view, and lists the rest as it did.
 */

import { describe, expect, it, vi } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import { IsoCamera } from '@render/iso/camera';
import { type DrawLayer, type DrawLevel, type DrawList, type DrawOp, opBounds, type SilhouetteOp, type SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette as RealPalette } from '@render/palette';
import { silhouettePixels } from '@render/iso/silhouette';
import type { Palette } from '@render/palette';
import type { FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { isoAtlas, isoFixture, isoRegistry } from '../../../golden/iso/iso-harness';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

void ART_MODULES;

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;
const noAtlas = {} as SpriteAtlas;

const VIEW_W = 240;
const VIEW_H = 160;
const ZOOM = 2;

const diamond = (x: number, y: number, color: number, alpha: number, w = 16, h = 12): DrawOp => ({ kind: 'diamond', x, y, w, h, color, alpha, fill: true });

function layer(key: string, version: number, x0: number, y0: number, level: number, cols = 5, rows = 4): DrawLayer {
  const ops: DrawOp[] = [];
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) ops.push(diamond(x0 + i * 10, y0 + j * 7 - level * 6, 0x203040 + level * 0x301000 + version * 0x000a0a + (i + j) * 0x010203, (i + j + level) % 3 === 0 ? 0.6 : 1));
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

/** Three levels of layers over the view; `movers[n]` moving pictures on level n, spread over it. */
function list(movers: readonly number[], versions: readonly number[] = [0, 0, 0]): DrawList {
  const levels: DrawLevel[] = [0, 1, 2].map((n) => ({
    z: n,
    layers: [layer(`a${n}`, versions[n] as number, 4, 10, n), layer(`b${n}`, versions[n] as number, 60, 20, n), layer(`c${n}`, versions[n] as number, 20, 50, n)],
    moving: Array.from({ length: movers[n] as number }, (_, k) => diamond(6 + ((k * 23 + n * 7) % 100), 8 + ((k * 11 + n * 5) % 66), 0xc04020 + n * 0x002040 + k, 0.5 + 0.1 * (k % 4), 8, 6)),
  }));
  return { viewW: VIEW_W, viewH: VIEW_H, originX: 0, originY: 0, zoom: ZOOM, background: 0x101018, levels, top: [diamond(30, 30, 0xffffff, 0.3, 10, 8)] };
}

/** The list with level `n`'s moving pictures changed by `f`. */
const withMoving = (l: DrawList, n: number, f: (ops: DrawOp[]) => DrawOp[]): DrawList => ({ ...l, levels: l.levels.map((v, k) => (k === n ? { ...v, moving: f([...v.moving]) } : v)) });
const shift = (op: DrawOp, dx: number): DrawOp => (op.kind === 'diamond' ? { ...op, x: op.x + dx } : op);

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2] || a.data[p + 3] !== b.data[p + 3]) n += 1;
  return n;
}

/** Each list drawn by a composing backend and by one that draws every layer and op scaled: the ops the composer drew for each, the pixels the same. */
function drawAll(lists: readonly DrawList[]): number[] {
  const composed = new CanvasBackend(noAtlas, pixelCanvasFactory, palette);
  const reference = new CanvasBackend(noAtlas, pixelCanvasFactory, palette, { compose: false });
  const op = vi.spyOn(composed, 'op');
  const calls: number[] = [];
  for (const l of lists) {
    const a = new PixelCanvas(VIEW_W, VIEW_H);
    const b = new PixelCanvas(VIEW_W, VIEW_H);
    op.mockClear();
    composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
    calls.push(op.mock.calls.length);
    reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
    expect(differing(a, b)).toBe(0);
  }
  return calls;
}

const moving = (l: DrawList): number => l.levels.reduce((n, v) => n + v.moving.length, 0) + l.top.length;

describe('T-1090 the frame composer draws again only the cells changed pictures reach', () => {
  it('with many buried pictures: two pictures far apart moved draw a few ops, not the frame', () => {
    // 70 buried pictures (levels 0 and 1 below level 2's layers): the base stops below level 0's moving pictures.
    const first = list([35, 35, 20]);
    const far = withMoving(first, 2, (ops) => [shift(ops[0] as DrawOp, 2), ...ops.slice(1, 19), shift(ops[19] as DrawOp, -2)]);
    const buried = withMoving(far, 0, (ops) => [shift(ops[3] as DrawOp, 1), ...ops.slice(0, 3), ...ops.slice(4)]);
    const calls = drawAll([first, list([35, 35, 20]), far, buried, first]);
    // The same pictures again: nothing drawn.
    expect(calls[1]).toBe(0);
    // Two pictures at the frame's two sides: their cells alone, not the box round both.
    expect(calls[2]).toBeGreaterThan(0);
    expect(calls[2]).toBeLessThan(moving(first) / 3);
    // A buried picture moved, and drawn in another place in its level's order.
    expect(calls[3]).toBeGreaterThan(0);
    expect(calls[3]).toBeLessThan(moving(first));
  });

  it('with many buried pictures: a layer drawn over the base at a new version draws its box again', () => {
    const first = list([35, 35, 20]);
    const next = list([35, 35, 20], [0, 1, 1]);
    const calls = drawAll([first, first, next, next]);
    expect(calls[1]).toBe(0);
    expect(calls[3]).toBe(0);
  });

  it('with few buried pictures: scattered pictures moved draw their cells, those a buried one reaches from the background up', () => {
    const first = list([2, 3, 60]);
    const far = withMoving(first, 2, (ops) => ops.map((op, k) => (k % 15 === 0 ? shift(op, 1) : op)));
    const buried = withMoving(far, 1, (ops) => ops.map((op) => shift(op, -1)));
    const calls = drawAll([first, far, buried, far]);
    expect(calls[1]).toBeGreaterThan(0);
    expect(calls[1]).toBeLessThan(moving(first) / 2);
    expect(calls[2]).toBeLessThan(moving(first));
  });

  it('pictures moved all over the frame: the base and a layer reached by many boxes drawn whole under the clip, the pixels the same', () => {
    // Few buried pictures (the base holds every layer), scattered pictures moved.
    const few = list([2, 3, 60]);
    const fewMoved = withMoving(few, 2, (ops) => ops.map((op, k) => (k % 4 === 0 ? shift(op, 1) : op)));
    drawAll([few, fewMoved, few]);
    // Many buried pictures, and a layer over the base's copy as wide as the frame, small pictures spread over it moved.
    const grid = (dx: number): DrawList => {
      const l = list([35, 35, 0]);
      const top = l.levels[2] as DrawLevel;
      const small: DrawOp[] = [];
      for (let j = 0; j < 4; j += 1) for (let i = 0; i < 6; i += 1) small.push(diamond(8 + i * 20 + dx, 8 + j * 20, 0xf0e020 + i * 16 + j, 1, 4, 3));
      return { ...l, levels: [...l.levels.slice(0, 2), { ...top, layers: [...top.layers, layer('wide', 0, 2, 6, 2, 12, 11)], moving: small }] };
    };
    drawAll([grid(0), grid(1), grid(0)]);
  });
});

describe('T-1090 a silhouette made from its creature\'s kept body', () => {
  /** A frame of `w × h` px whose pixels are opaque by a hash of their place, an anchor inside it. */
  const frames: FrameRef[] = [];
  const pixels = new Map<number, Uint8ClampedArray>();
  const frame = (id: number, w: number, h: number, ax: number, ay: number, density: number): FrameRef => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      const x = i % w;
      const y = Math.floor(i / w);
      const r = (Math.imul(x * 73856093 ^ y * 19349663 ^ id * 83492791, 0x9e3779b1) >>> 0) / 2 ** 32;
      // A blob, solid in the middle and ragged at its edge.
      const d = Math.hypot((x - w / 2) / w, (y - h / 2) / h);
      data[i * 4 + 3] = d < density * 0.3 || (d < density * 0.5 && r < 0.6) ? 200 : r < 0.2 ? 90 : 0;
    }
    pixels.set(id, data);
    const f = { id, w, h, anchor: { x: ax, y: ay } } as unknown as FrameRef;
    frames.push(f);
    return f;
  };
  const atlas = { pixels: (f: FrameRef) => ({ width: f.w, height: f.h, data: pixels.get(f.id) as Uint8ClampedArray }) } as unknown as SpriteAtlas;

  /** The rule as written: a pixel of the box is drawn where the mask and a creature frame are solid, on the outline when a four-neighbour is not. */
  function rule(op: SilhouetteOp): { x0: number; y0: number; w: number; h: number; px: Uint8Array; count: number } {
    const solidAt = (f: FrameRef, x: number, y: number, wx: number, wy: number): boolean => {
      const i = wx - (x - f.anchor.x);
      const j = wy - (y - f.anchor.y);
      return i >= 0 && j >= 0 && i < f.w && j < f.h && ((pixels.get(f.id) as Uint8ClampedArray)[(j * f.w + i) * 4 + 3] as number) >= 128;
    };
    const m = op.mask;
    let x0 = m.x - m.frame.anchor.x;
    let y0 = m.y - m.frame.anchor.y;
    let x1 = x0 + m.frame.w;
    let y1 = y0 + m.frame.h;
    if (m.clip !== undefined) {
      x0 = Math.max(x0, m.clip.x0);
      y0 = Math.max(y0, m.clip.y0);
      x1 = Math.min(x1, m.clip.x1);
      y1 = Math.min(y1, m.clip.y1);
    }
    // Within the box of the creature's frames together.
    x0 = Math.max(x0, Math.min(...op.frames.map((f) => op.x - f.anchor.x)));
    y0 = Math.max(y0, Math.min(...op.frames.map((f) => op.y - f.anchor.y)));
    x1 = Math.min(x1, Math.max(...op.frames.map((f) => op.x - f.anchor.x + f.w)));
    y1 = Math.min(y1, Math.max(...op.frames.map((f) => op.y - f.anchor.y + f.h)));
    const w = Math.max(0, x1 - x0);
    const h = Math.max(0, y1 - y0);
    const px = new Uint8Array(w * h);
    const body = (wx: number, wy: number): boolean => op.frames.some((f) => solidAt(f, op.x, op.y, wx, wy));
    let count = 0;
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const wx = x0 + i;
        const wy = y0 + j;
        if (!solidAt(m.frame, m.x, m.y, wx, wy) || !body(wx, wy)) continue;
        px[j * w + i] = !body(wx - 1, wy) || !body(wx + 1, wy) || !body(wx, wy - 1) || !body(wx, wy + 1) ? 2 : 1;
        count += 1;
      }
    }
    return { x0, y0, w, h, px, count };
  }

  it('draws the pixels the rule gives, for a creature of several frames moving past a clipped mask', () => {
    const creature = [frame(1, 14, 20, 7, 18, 1), frame(2, 10, 8, 5, 20, 0.9), frame(3, 18, 6, 9, 4, 1)];
    const masks = [frame(10, 32, 40, 16, 30, 1.2), frame(11, 24, 18, 12, 9, 1)];
    let drawn = 0;
    for (const maskFrame of masks) {
      for (let dx = -20; dx <= 20; dx += 3) {
        for (let dy = -16; dy <= 16; dy += 4) {
          for (const clipped of [false, true]) {
            const mask: SpriteOp = { kind: 'sprite', frame: maskFrame, x: 50, y: 60, tint: null, alpha: 1, ...(clipped ? { clip: { x0: 40 + dx, y0: 45 + dy, x1: 62 + dx, y1: 70 + dy } } : {}) };
            const op: SilhouetteOp = { kind: 'silhouette', frames: creature, x: 50 + dx, y: 60 + dy, mask, color: 0xff0000, alpha: 1 };
            const got = silhouettePixels(atlas, op);
            const want = rule(op);
            expect({ x0: got.x0, y0: got.y0, w: got.w, h: got.h, count: got.count }).toEqual({ x0: want.x0, y0: want.y0, w: want.w, h: want.h, count: want.count });
            expect([...got.px]).toEqual([...want.px]);
            drawn += got.count;
          }
        }
      }
    }
    expect(drawn).toBeGreaterThan(0);
  });

  it('a silhouette drawn on a canvas let go by another draws what one on a canvas of its own does', () => {
    const creature = [frame(20, 14, 20, 7, 18, 1)];
    const maskFrame = frame(21, 32, 40, 16, 30, 1.2);
    let made = 0;
    const counting = (w: number, h: number): PixelCanvas => {
      made += 1;
      return pixelCanvasFactory(w, h) as PixelCanvas;
    };
    const ops: SilhouetteOp[] = [];
    // More silhouettes than the backend keeps, each of its own shape (the creature a pixel further each time).
    for (let k = 0; k < 400; k += 1) {
      const mask: SpriteOp = { kind: 'sprite', frame: maskFrame, x: 40, y: 50, tint: null, alpha: 1 };
      ops.push({ kind: 'silhouette', frames: creature, x: 30 + (k % 20), y: 40 + Math.floor(k / 20), mask, color: 0x30c0f0 + k, alpha: k % 2 === 0 ? 1 : 0.5 });
    }
    const pooled = new CanvasBackend(atlas, counting, palette, { compose: false });
    const list1 = (op: SilhouetteOp): DrawList => ({ viewW: 96, viewH: 96, originX: 0, originY: 0, zoom: 1, background: 0x000000, levels: [{ z: 0, layers: [], moving: [op] }], top: [] });
    let compared = 0;
    for (const op of [...ops, ...ops.slice(0, 60)]) {
      const a = new PixelCanvas(96, 96);
      pooled.draw(a.getContext('2d') as unknown as IsoCtx, list1(op), 0, 0);
      const b = new PixelCanvas(96, 96);
      new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false }).draw(b.getContext('2d') as unknown as IsoCtx, list1(op), 0, 0);
      expect(differing(a, b)).toBe(0);
      compared += 1;
    }
    expect(compared).toBe(460);
    // Canvases were drawn on again: fewer made than silhouettes drawn.
    expect(made).toBeLessThan(400);
  });
});

describe('T-1090 the moving pictures outside the view', () => {
  it('are left out of the list; those in it are listed as before', async () => {
    const game = await isoFixture({ fixture: 'reference-fortress.deepholm', ticks: 0 });
    const registry = isoRegistry();
    const deps = { registry, palette: new RealPalette(registry), atlas: isoAtlas() };
    const r = new IsoRenderer(deps);
    const wide = new IsoRenderer(deps);
    const camera = new IsoCamera(game.world.readers.map);
    camera.resize(1920, 1080);
    camera.zoom = 3;
    camera.centreOn(48, 77, 27);
    const big = new IsoCamera(game.world.readers.map);
    big.resize(1920 * 8, 1080 * 8);
    big.zoom = 3;
    big.centreOn(48, 77, 27);
    const frame = { readers: game.world.readers, view: { reducedMotion: true }, marks: [], animMs: 0 };
    const list = r.build({ ...frame, camera });
    const all = wide.build({ ...frame, camera: big });
    const o = camera.origin();
    // The view and a pixel round it.
    const view = { x0: -o.x / 3 - 1, y0: -o.y / 3 - 1, x1: (1920 - o.x) / 3 + 1, y1: (1080 - o.y) / 3 + 1 };
    const inView = (op: DrawOp): boolean => {
      const b = opBounds(op);
      return b.x0 < view.x1 && view.x0 < b.x1 && b.y0 < view.y1 && view.y0 < b.y1;
    };
    const ops = list.levels.flatMap((l) => l.moving);
    expect(ops.length).toBeGreaterThan(0);
    expect(ops.every(inView)).toBe(true);
    // The wide view's pictures within this view are this view's, in its order.
    const kept = new Set(ops.map((op) => JSON.stringify(op)));
    const shown = all.levels.filter((l) => list.levels.some((m) => m.z === l.z)).flatMap((l) => l.moving).filter(inView);
    expect(shown.filter((op) => kept.has(JSON.stringify(op))).length).toBe(ops.length);
    expect(all.levels.flatMap((l) => l.moving).length).toBeGreaterThan(ops.length);
  }, 120_000);
});
