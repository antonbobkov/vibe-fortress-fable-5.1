/**
 * A creature's silhouette over the things in front of it (23 § Graphical mode › Draw order): which
 * of its pixels a picture drawn again over it covers, its outline and its inside. Both backends draw
 * a {@link SilhouetteOp} from these pixels, so they draw the same; the renderer counts them to tell
 * how much of a creature is hidden.
 *
 * A creature's pixels are those of its frames at least half opaque (its ground shadow is not one of
 * them); its outline is those of them with a four-neighbour that is not. A mask's pixels are its
 * frame's at least half opaque within its clip (a glass pane's faces, seen through, are not).
 */

import { ISO_SILHOUETTE_FILL_ALPHA } from '../constants';
import type { FrameRef, SpriteAtlas } from '../sprites/atlas';
import { Lru } from '../sprites/tint';
import type { Bounds, SilhouetteOp, SpriteOp } from './draw-list';

/** A frame's solid pixels, one byte each over the whole frame (1: at least half opaque). */
const solids = new WeakMap<SpriteAtlas, Map<number, Uint8Array>>();

function solidOf(atlas: SpriteAtlas, f: FrameRef): Uint8Array {
  let byFrame = solids.get(atlas);
  if (byFrame === undefined) {
    byFrame = new Map();
    solids.set(atlas, byFrame);
  }
  let m = byFrame.get(f.id);
  if (m === undefined) {
    const px = atlas.pixels(f);
    m = new Uint8Array(f.w * f.h);
    for (let i = 0; i < m.length; i += 1) m[i] = (px.data[i * 4 + 3] as number) >= 128 ? 1 : 0;
    byFrame.set(f.id, m);
  }
  return m;
}

/** Whether frame `f` drawn with its anchor at world px `(x, y)` is solid at world px `(wx, wy)`. */
function solidAt(m: Uint8Array, f: FrameRef, x: number, y: number, wx: number, wy: number): boolean {
  const i = wx - (x - f.anchor.x);
  const j = wy - (y - f.anchor.y);
  return i >= 0 && j >= 0 && i < f.w && j < f.h && m[j * f.w + i] === 1;
}

/** A silhouette's pixels in its box, world px: 0 none, 1 inside, 2 on the outline; and how many are drawn. */
export interface SilhouettePixels {
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  readonly count: number;
}

/** The same pixels relative to the creature's anchor, as they are kept. */
interface Kept {
  readonly dx: number;
  readonly dy: number;
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  readonly count: number;
}

/** Silhouettes kept by what they are drawn from, the creature's anchor taken out: a creature that stands still draws its own again. */
const kept = new WeakMap<SpriteAtlas, Lru<string, Kept>>();

const SILHOUETTES_KEPT = 512;

/** A key of what a silhouette's pixels depend on: the frames, and the mask's frame and clip relative to the creature's anchor. */
export function silhouetteKey(op: Pick<SilhouetteOp, 'frames' | 'x' | 'y' | 'mask'>): string {
  const m = op.mask;
  const c = m.clip;
  const clip = c === undefined ? '-' : `${c.x0 - op.x},${c.y0 - op.y},${c.x1 - op.x},${c.y1 - op.y}`;
  return `${op.frames.map((f) => f.id).join('.')}|${m.frame.id}|${m.x - op.x},${m.y - op.y}|${clip}`;
}

/** The pixels of a silhouette: where its mask covers the creature, its outline marked. */
export function silhouettePixels(atlas: SpriteAtlas, op: Pick<SilhouetteOp, 'frames' | 'x' | 'y' | 'mask'>): SilhouettePixels {
  let cache = kept.get(atlas);
  if (cache === undefined) {
    cache = new Lru(SILHOUETTES_KEPT);
    kept.set(atlas, cache);
  }
  const key = silhouetteKey(op);
  let k = cache.get(key);
  if (k === undefined) {
    k = made(atlas, op);
    cache.set(key, k);
  }
  return { x0: op.x + k.dx, y0: op.y + k.dy, w: k.w, h: k.h, px: k.px, count: k.count };
}

function made(atlas: SpriteAtlas, op: Pick<SilhouetteOp, 'frames' | 'x' | 'y' | 'mask'>): Kept {
  const box = boxOf(op.frames, op.x, op.y, op.mask);
  const w = Math.max(0, box.x1 - box.x0);
  const h = Math.max(0, box.y1 - box.y0);
  const px = new Uint8Array(w * h);
  const frames = op.frames.map((f) => ({ f, m: solidOf(atlas, f) }));
  const mask = op.mask;
  const maskSolid = solidOf(atlas, mask.frame);
  const body = (wx: number, wy: number): boolean => frames.some(({ f, m }) => solidAt(m, f, op.x, op.y, wx, wy));
  let count = 0;
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const wx = box.x0 + i;
      const wy = box.y0 + j;
      if (!solidAt(maskSolid, mask.frame, mask.x, mask.y, wx, wy) || !body(wx, wy)) continue;
      const edge = !body(wx - 1, wy) || !body(wx + 1, wy) || !body(wx, wy - 1) || !body(wx, wy + 1);
      px[j * w + i] = edge ? 2 : 1;
      count += 1;
    }
  }
  return { dx: box.x0 - op.x, dy: box.y0 - op.y, w, h, px, count };
}

/** The box a silhouette may draw in, whole world px: its frames' within its mask's and the mask's clip. */
function boxOf(frames: readonly FrameRef[], x: number, y: number, mask: SpriteOp): Bounds {
  const f0 = mask.frame;
  let x0 = mask.x - f0.anchor.x;
  let y0 = mask.y - f0.anchor.y;
  let x1 = x0 + f0.w;
  let y1 = y0 + f0.h;
  const c = mask.clip;
  if (c !== undefined) {
    x0 = Math.max(x0, Math.floor(c.x0));
    y0 = Math.max(y0, Math.floor(c.y0));
    x1 = Math.min(x1, Math.ceil(c.x1));
    y1 = Math.min(y1, Math.ceil(c.y1));
  }
  let fx0 = Infinity;
  let fy0 = Infinity;
  let fx1 = -Infinity;
  let fy1 = -Infinity;
  for (const f of frames) {
    fx0 = Math.min(fx0, x - f.anchor.x);
    fy0 = Math.min(fy0, y - f.anchor.y);
    fx1 = Math.max(fx1, x - f.anchor.x + f.w);
    fy1 = Math.max(fy1, y - f.anchor.y + f.h);
  }
  return { x0: Math.max(x0, fx0), y0: Math.max(y0, fy0), x1: Math.min(x1, fx1), y1: Math.min(y1, fy1) };
}

/** The solid pixels of a stack of frames, by their ids. */
const counts = new WeakMap<SpriteAtlas, Lru<string, number>>();

/** How many pixels of a creature's frames are solid: what its hidden share is out of. */
export function solidCount(atlas: SpriteAtlas, frames: readonly FrameRef[]): number {
  let cache = counts.get(atlas);
  if (cache === undefined) {
    cache = new Lru(SILHOUETTES_KEPT);
    counts.set(atlas, cache);
  }
  const key = frames.map((f) => f.id).join('.');
  let n = cache.get(key);
  if (n === undefined) {
    n = countOf(atlas, frames);
    cache.set(key, n);
  }
  return n;
}

function countOf(atlas: SpriteAtlas, frames: readonly FrameRef[]): number {
  const x = 0;
  const y = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const ms = frames.map((f) => ({ f, m: solidOf(atlas, f) }));
  for (const f of frames) {
    x0 = Math.min(x0, x - f.anchor.x);
    y0 = Math.min(y0, y - f.anchor.y);
    x1 = Math.max(x1, x - f.anchor.x + f.w);
    y1 = Math.max(y1, y - f.anchor.y + f.h);
  }
  let n = 0;
  for (let wy = y0; wy < y1; wy += 1) for (let wx = x0; wx < x1; wx += 1) if (ms.some(({ f, m }) => solidAt(m, f, x, y, wx, wy))) n += 1;
  return n;
}

/** The share of a creature's solid pixels that one or more silhouettes over it cover (each pixel once). */
export function hiddenShare(atlas: SpriteAtlas, frames: readonly FrameRef[], parts: readonly SilhouettePixels[]): number {
  const total = solidCount(atlas, frames);
  if (total === 0 || parts.length === 0) return 0;
  if (parts.length === 1) return (parts[0] as SilhouettePixels).count / total;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of parts) {
    x0 = Math.min(x0, p.x0);
    y0 = Math.min(y0, p.y0);
    x1 = Math.max(x1, p.x0 + p.w);
    y1 = Math.max(y1, p.y0 + p.h);
  }
  const w = x1 - x0;
  const seen = new Uint8Array(w * (y1 - y0));
  let n = 0;
  for (const p of parts) {
    for (let j = 0; j < p.h; j += 1) {
      for (let i = 0; i < p.w; i += 1) {
        if (p.px[j * p.w + i] === 0) continue;
        const at = (p.y0 + j - y0) * w + (p.x0 + i - x0);
        if (seen[at] === 1) continue;
        seen[at] = 1;
        n += 1;
      }
    }
  }
  return n / total;
}

/** The opacity a silhouette's pixel is drawn at, out of 255, before the op's: the outline whole, the inside at `ISO_SILHOUETTE_FILL_ALPHA`. */
export const SILHOUETTE_ALPHA: readonly number[] = [0, Math.round(255 * ISO_SILHOUETTE_FILL_ALPHA), 255];
