/**
 * T-1160: a creature's layers drawn as one picture (a run) give the pixels drawing them one by one
 * gives. On a canvas that rounds each pixel to bytes after each draw, a run drawn on a clear canvas
 * and blitted from it rounds otherwise where a layer's pixel that is neither clear nor opaque lies
 * over another such pixel of the run; so the run ends before such a layer, and the composer's frame
 * matches the reference backend's (every op drawn onto the frame) pixel for pixel. Where the layers'
 * part-clear pixels lie over opaque ones or clear ones, the run is still drawn as one.
 */

import { describe, expect, it } from 'vitest';
import { CanvasBackend, type IsoCtx } from '@render/iso/backend-canvas';
import type { DrawList, DrawOp } from '@render/iso/draw-list';
import { RunJoins } from '@render/iso/run-joins';
import type { Palette } from '@render/palette';
import type { FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { Raster } from '@render/sprites/raster';
import { PixelCanvas, pixelCanvasFactory } from './pixel-canvas';

const palette = { hex: (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}` } as unknown as Palette;

/** Frames 4 × 4 px side by side on one page: each pixel's colour and opacity (0 … 255) given by the frame's rule. */
const SIDE = 4;
const rules: readonly ((i: number, j: number) => readonly [number, number, number, number])[] = [
  // 0: a body, its left half part-clear (an edge), its right half opaque.
  (i, j) => (i < 2 ? [200 - 37 * j, 40 + 23 * i, 40 + 11 * j, 60 + 40 * j + 25 * i] : [200, 40, 40, 255]),
  // 1: a layer part-clear all over (its edge over the body's edge on the left, over opaque pixels on the right).
  (i, j) => [40 + 31 * j, 60 + 17 * i, 210 - 29 * i, 70 + 30 * i + 21 * j],
  // 2: a layer part-clear on the right only, over the body's opaque half.
  (i) => (i < 2 ? [0, 0, 0, 0] : [30, 200, 90, 90]),
];

const page = new PixelCanvas(SIDE * rules.length, SIDE);
const packed: Raster[] = rules.map((rule, n) => {
  const r = new Raster(SIDE, SIDE);
  for (let j = 0; j < SIDE; j += 1) {
    for (let i = 0; i < SIDE; i += 1) {
      const px = rule(i, j);
      r.data.set(px, (j * SIDE + i) * 4);
      page.data.set(px, (j * page.width + n * SIDE + i) * 4);
    }
  }
  return r;
});
const frames: FrameRef[] = rules.map((_, n) => ({ id: n, page: 0, x: n * SIDE, y: 0, w: SIDE, h: SIDE, anchor: { x: 2, y: 4 }, cut: { x: 0, y: 0, w: SIDE, h: SIDE }, flip: false }));
const atlas = { canvases: () => [page], packedPixels: (f: FrameRef) => packed[f.id] as Raster } as unknown as SpriteAtlas;

const sprite = (f: number, x: number, y: number): DrawOp => ({ kind: 'sprite', frame: frames[f] as FrameRef, x, y, tint: null, alpha: 1 });

const VIEW = 24;
function list(moving: readonly DrawOp[]): DrawList {
  return { viewW: VIEW, viewH: VIEW, originX: 0, originY: 0, zoom: 1, background: 0x304050, levels: [{ z: 0, layers: [], moving }], top: [] };
}

function differing(a: PixelCanvas, b: PixelCanvas): number {
  let n = 0;
  for (let p = 0; p < a.data.length; p += 4) if (a.data[p] !== b.data[p] || a.data[p + 1] !== b.data[p + 1] || a.data[p + 2] !== b.data[p + 2]) n += 1;
  return n;
}

function drawBoth(l: DrawList): { composed: CanvasBackend; a: PixelCanvas; b: PixelCanvas } {
  const composed = new CanvasBackend(atlas, pixelCanvasFactory, palette);
  const reference = new CanvasBackend(atlas, pixelCanvasFactory, palette, { compose: false });
  const a = new PixelCanvas(VIEW, VIEW);
  const b = new PixelCanvas(VIEW, VIEW);
  composed.draw(a.getContext('2d') as unknown as IsoCtx, l, 0, 0);
  reference.draw(b.getContext('2d') as unknown as IsoCtx, l, 0, 0);
  return { composed, a, b };
}

describe('T-1160 a creature drawn as one picture', () => {
  it('ends a run before a layer whose part-clear pixel lies over another part-clear one, so the frame is the one drawn op by op', () => {
    // Body then the all-over part-clear layer: on the body's left half, part-clear over part-clear.
    const { a, b } = drawBoth(list([sprite(0, 8, 12), sprite(1, 8, 12), sprite(2, 8, 12), sprite(0, 16, 12), sprite(2, 16, 12)]));
    expect(differing(a, b)).toBe(0);
  });

  it('keeps a run whose part-clear pixels lie over opaque or clear ones drawn as one, pixel for pixel', () => {
    const { composed, a, b } = drawBoth(list([sprite(0, 8, 12), sprite(2, 8, 12)]));
    expect(differing(a, b)).toBe(0);
    // Drawn from the runs' pages: one run of two layers.
    expect(composed.stackBytes).toBeGreaterThan(0);
  });

  it('answers by the frames: part-clear over part-clear ends the run, over opaque or clear does not', () => {
    const j = new RunJoins(atlas);
    const [body, wash, side] = frames as [FrameRef, FrameRef, FrameRef];
    expect(j.then(j.first(body), wash).ok).toBe(false);
    expect(j.then(j.first(body), side).ok).toBe(true);
    expect(j.then(j.first(wash), side).ok).toBe(false);
    expect(j.then(j.then(j.first(side), body), wash).ok).toBe(false);
    // Asked again: kept, not worked out again.
    const made = j.made;
    expect(j.then(j.first(body), wash).ok).toBe(false);
    expect(j.made).toBe(made);
  });

  it('answers each sequence the same, whichever was asked before it (worked out from the last one, or anew over a wider box)', () => {
    // Frames of other sizes and places: a wide one past the others' box, and a narrow tall one.
    const odd = (id: number, w: number, h: number, ax: number, ay: number, alpha: (i: number, j: number) => number): FrameRef => {
      const r = new Raster(w, h);
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) r.data.set([90, 90, 90, alpha(i, j)], (j * w + i) * 4);
      extra.set(id, r);
      return { id, page: 0, x: 0, y: 0, w, h, anchor: { x: ax, y: ay }, cut: { x: 0, y: 0, w, h }, flip: false };
    };
    const extra = new Map<number, Raster>();
    const all: FrameRef[] = [...frames, odd(10, 9, 2, 4, 3, (i) => (i % 3 === 0 ? 120 : i % 3 === 1 ? 255 : 0)), odd(11, 2, 7, 1, 5, (_, j) => (j < 3 ? 80 : 255))];
    const both = { canvases: () => [page], packedPixels: (f: FrameRef) => extra.get(f.id) ?? (packed[f.id] as Raster) } as unknown as SpriteAtlas;
    const seqs: FrameRef[][] = [];
    for (const a of all) for (const b of all) for (const c of all) seqs.push([a], [a, b], [a, b, c]);
    const asked = new RunJoins(both);
    const walk = (j: RunJoins, seq: readonly FrameRef[]): boolean => seq.slice(1).reduce((n, f) => j.then(n, f), j.first(seq[0] as FrameRef)).ok;
    // Asked in one order on one tree, against each asked on a tree of its own.
    const inTurn = seqs.map((q) => walk(asked, q));
    // Worked out here pixel by pixel, the plain way: does any pixel end neither over neither?
    const plain = (seq: readonly FrameRef[]): boolean => {
      const at = new Map<string, 'part' | 'opaque' | 'mixed'>();
      for (const f of seq) {
        const r = both.packedPixels(f);
        for (let j = 0; j < f.cut.h; j += 1) {
          for (let i = 0; i < f.cut.w; i += 1) {
            const alpha = r.data[(j * f.cut.w + i) * 4 + 3] as number;
            if (alpha === 0) continue;
            const key = `${f.cut.x - f.anchor.x + i},${f.cut.y - f.anchor.y + j}`;
            const was = at.get(key);
            at.set(key, alpha === 255 ? 'opaque' : was === undefined ? 'part' : was === 'opaque' ? 'opaque' : 'mixed');
          }
        }
      }
      return ![...at.values()].includes('mixed');
    };
    const alone = seqs.map((q) => plain(q));
    expect(seqs.map((q) => walk(new RunJoins(both), q))).toEqual(alone);
    expect(inTurn).toEqual(alone);
    // And backwards on another tree.
    const back = new RunJoins(both);
    expect(seqs.map((q, k) => [k, q] as const).reverse().map(([k, q]) => [k, walk(back, q)] as const).sort((x, y) => x[0] - y[0]).map(([, ok]) => ok)).toEqual(alone);
    expect(alone.some((ok) => ok)).toBe(true);
    expect(alone.some((ok) => !ok)).toBe(true);
  });
});
