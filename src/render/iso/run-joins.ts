/**
 * Which layers of a creature the canvas backend may draw as one picture (23 § Graphical mode ›
 * Performance; `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * A run of whole sprites at full opacity anchored at one place (a dwarf's body, clothes, gear and
 * hair) is drawn on a clear canvas together and blitted from it as one. Blending rounds each pixel to
 * bytes after each draw, so the run's pixel is the one drawing the layers one by one onto the frame
 * gives wherever, going up the layers, each pixel that is neither clear nor opaque lies over a clear
 * pixel or an opaque one of the run (onto an opaque pixel both ways blend the same two colours, and a
 * lone pixel is copied as it is), or an opaque pixel covers it later. Where such a pixel lies over one
 * that is neither (the edges of two layers, with no opaque pixel under them), the two ways round
 * differently, by one. So a run ends before the layer that would make such a pixel: from there the
 * next run begins. Answered from the frames' coverage alone (a tint, a light and a rim keep it), once
 * for each sequence of frames, kept in a tree by frame.
 */

import type { FrameRef, SpriteAtlas } from '../sprites/atlas';

/** A sequence of frames drawn as one, and whether it may be: its last frame's joins by the frame that follows it. */
export interface RunNode {
  /** Whether the frames of the sequence drawn together give the pixels drawing them one by one does. */
  readonly ok: boolean;
  readonly frames: readonly FrameRef[];
  readonly next: Map<FrameRef, RunNode>;
}

/** The frames before a run's first. */
const NO_FRAMES: readonly FrameRef[] = [];

/** The sequences kept, at most: past it the tree is let go and worked out again as asked. */
const NODES_KEPT = 16384;

/** A pixel of the run so far: clear, opaque, neither (one layer's own), or neither over neither (the run rounds otherwise there). */
const CLEAR = 0;
const OPAQUE = 1;
const PART = 2;
const MIXED = 3;

export class RunJoins {
  private root = new Map<FrameRef, RunNode>();
  private nodes = 0;
  /** How many sequences it has worked out (the tests). */
  made = 0;
  /** Each layer's pixels as clear, opaque or neither, by its packed cut: read once. */
  private readonly classes = new WeakMap<FrameRef, Uint8Array>();
  /** The run's pixels as they are worked out, kept for the next. */
  private state = new Uint8Array(0);

  constructor(private readonly atlas: SpriteAtlas) {}

  /** The sequence of one frame. */
  first(f: FrameRef): RunNode {
    return this.child(this.root, NO_FRAMES, f);
  }

  /** The sequence `n` followed by frame `f`. */
  then(n: RunNode, f: FrameRef): RunNode {
    return this.child(n.next, n.frames, f);
  }

  private child(at: Map<FrameRef, RunNode>, frames: readonly FrameRef[], f: FrameRef): RunNode {
    const hit = at.get(f);
    if (hit !== undefined) return hit;
    if (this.nodes >= NODES_KEPT) {
      this.root = new Map();
      this.nodes = 0;
    }
    const all = [...frames, f];
    const node: RunNode = { ok: this.together(all), frames: all, next: new Map() };
    this.made += 1;
    this.nodes += 1;
    at.set(f, node);
    return node;
  }

  /** A layer's pixels as clear, opaque or neither (part-clear), by its packed cut. */
  private classOf(l: FrameRef): Uint8Array {
    let cls = this.classes.get(l);
    if (cls === undefined) {
      const px = this.atlas.packedPixels(l).data;
      cls = new Uint8Array(l.cut.w * l.cut.h);
      for (let k = 0; k < cls.length; k += 1) {
        const a = px[k * 4 + 3] as number;
        cls[k] = a === 0 ? CLEAR : a === 255 ? OPAQUE : PART;
      }
      this.classes.set(l, cls);
    }
    return cls;
  }

  /** Whether frames anchored at one place, each with its accent and glow over it, give the same pixels drawn together as one by one. */
  private together(frames: readonly FrameRef[]): boolean {
    const layers: FrameRef[] = [];
    for (const f of frames) {
      for (const l of [f, f.accent, f.glow]) if (l !== undefined && l.cut.w > 0 && l.cut.h > 0) layers.push(l);
    }
    if (layers.length < 2) return true;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const l of layers) {
      x0 = Math.min(x0, l.cut.x - l.anchor.x);
      y0 = Math.min(y0, l.cut.y - l.anchor.y);
      x1 = Math.max(x1, l.cut.x - l.anchor.x + l.cut.w);
      y1 = Math.max(y1, l.cut.y - l.anchor.y + l.cut.h);
    }
    const w = x1 - x0;
    const n = w * (y1 - y0);
    if (this.state.length < n) this.state = new Uint8Array(n);
    const state = this.state;
    state.fill(CLEAR, 0, n);
    for (const l of layers) {
      const cls = this.classOf(l);
      const left = l.cut.x - l.anchor.x - x0;
      const top = l.cut.y - l.anchor.y - y0;
      for (let j = 0; j < l.cut.h; j += 1) {
        for (let i = 0; i < l.cut.w; i += 1) {
          const c = cls[j * l.cut.w + i] as number;
          if (c === CLEAR) continue;
          const k = (top + j) * w + left + i;
          const s = state[k] as number;
          state[k] = c === OPAQUE ? OPAQUE : s === CLEAR ? PART : s === OPAQUE ? OPAQUE : MIXED;
        }
      }
    }
    for (let k = 0; k < n; k += 1) if (state[k] === MIXED) return false;
    return true;
  }
}
