/**
 * The canvas backend's frame at zoom 1 (23 § Graphical mode › Performance;
 * `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * Every op of a draw list lies at whole world px and the list's zoom is a whole number, so a frame
 * drawn at zoom 1 into a canvas of the view and blitted once, scaled with no smoothing, puts every
 * device pixel where drawing each op scaled put it, from the same source pixel blended in the same
 * order: the same picture for a ninth of the pixels at zoom 3. The frame is drawn in two parts:
 *
 * - **The base**: the background and the static layers, drawn into a canvas a margin larger than
 *   the view and kept frame to frame with the key and version of each layer in it. When they change
 *   (a chunk built again, a layer that enters or leaves the view) only the boxes of the layers that
 *   changed are filled with the background and drawn again from every layer over them, in order; a
 *   view that leaves the canvas keeps the pixels its new place shares, moved on the canvas, and
 *   draws only the strips that came into it so; many changes at once draw it again whole; a layer patched to
 *   a new version (its kept canvas drawn again within a box of its changed ops) is drawn again
 *   within that box alone. A layer a backend draws op by op (its `layer` false) counts as changed at
 *   the next frame, so the base comes to hold every layer's kept canvas, as the frames drawn without
 *   it do. The base is opaque, so copying it into the frame copies its pixels as they are.
 * - **The rest**, drawn each frame onto the copy. The moving pictures of the last level with a
 *   layer in view, and of the levels above it, lie over every layer: they are drawn as they are,
 *   then the top ops. A moving picture of a level below it is **buried**: a layer above may cover
 *   it. When there are few buried pictures, the base holds every level's layers and the boxes of
 *   the buried pictures are drawn again in the frame, each from the background up (every layer and
 *   buried picture over it, in order, within the box): outside them nothing differs from the base.
 *   When there are many, the base holds only the layers up to and with the first level that has
 *   moving pictures, and that level's moving pictures, then every level above (its layers' kept
 *   canvases and its moving pictures) are drawn onto the copy.
 * - **Again over the last frame**: a frame at the same place as the last, drawn the same way, draws
 *   again only the `CELL` px cells the changed pictures' boxes reach (the box of the pixels a picture
 *   can draw, `inkBoundsInto`, not its frame's: T-1115; and the base's and the layers' over it that
 *   changed), each picture that reaches them once under one clip of them all, the base
 *   and the layers box by box: pictures moving all over the view draw again only round themselves.
 */

import type { CanvasFactory, CanvasLike } from '@platform/canvas';
import type { IsoCtx } from './backend-canvas';
import type { FrameRef } from '../sprites/atlas';
import { ISO_FLASH_GAIN } from '../constants';
import { type Bounds, type DrawLayer, type DrawList, type DrawOp, flashMask, inkBoundsInto, opBounds, opBoundsInto } from './draw-list';
import { inkSwitch, pass8Switch } from './look-switch';

/** Where the ops of one call land: world px `(x, y)` at `(ox + x × zoom, oy + y × zoom)`. */
export interface Placement {
  readonly ox: number;
  readonly oy: number;
  readonly zoom: number;
}

/** What the composer draws with: the backend's own drawing of a layer and of an op. */
export interface ComposerDraw {
  /** Whether it drew the layer's kept canvas (false: its ops one by one). */
  layer(ctx: IsoCtx, layer: DrawLayer, at: Placement): boolean;
  /** The part of the layer's kept canvas within a box (world px). */
  layerWithin(ctx: IsoCtx, layer: DrawLayer, at: Placement, box: Bounds): void;
  /**
   * A layer whose kept canvas holds an older version of it with the same bounds, brought up to this
   * one now: the box (world px) its pixels changed within; null when it was not (drawn again whole later).
   */
  patched(layer: DrawLayer): Bounds | null;
  op(ctx: IsoCtx, op: DrawOp, at: Placement): void;
  /** How many ops from `k` of a moving list the backend draws as one (a creature's layered picture), 1 for none. */
  run(ops: readonly DrawOp[], k: number): number;
  /** Ops `k` to `k + n` of a moving list, a run, drawn as one. */
  stack(ctx: IsoCtx, ops: readonly DrawOp[], k: number, n: number, at: Placement): void;
  /** A colour as a canvas fill style. */
  fill(color: number): string;
  /**
   * The drawing recorded on a canvas carried out now, in the frame that budgeted it, and not when the
   * canvas is first drawn from: with no wait for the pixels (a read of a pixel waits for a GPU's whole
   * queue, a long frame of its own).
   */
  finish(canvas: CanvasLike): void;
}

/** World px the base reaches past the view on each side, so a small pan keeps it. */
const MARGIN_PX = 64;

/**
 * More changed layers than this in one frame, or their boxes on the canvas over more than
 * `MOST_CHANGED_AREA` of it, draw the base again whole (a pan brings a row of chunks' layers into view
 * and takes one out at once: drawn box by box, as they are cheaper whole only when they cover most of it).
 */
const MOST_CHANGES = 48;
const MOST_CHANGED_AREA = 1 / 2;

/** Buried moving pictures whose boxes reach cells over more than a quarter of a frame draw the levels above the first with moving pictures onto the frame. */
const MOST_BURIED_AREA = 1 / 4;

/** Where a list's frame lies and what its base holds ({@link FrameComposer.geometry}). */
interface Geometry {
  readonly fx0: number;
  readonly fy0: number;
  readonly fw: number;
  readonly fh: number;
  readonly inView: (l: DrawLayer) => boolean;
  readonly last: number;
  readonly boxes: Bounds[] | null;
  readonly split: number;
  readonly baseLayers: readonly DrawLayer[];
}

/** A canvas and its context. */
interface Surface {
  readonly canvas: CanvasLike;
  readonly ctx: IsoCtx;
}

/** A frame at zoom 1 and where it lies, world px. */
interface Composed {
  readonly frame: Surface;
  readonly fx0: number;
  readonly fy0: number;
  readonly fw: number;
  readonly fh: number;
}

/** One layer as drawn into the base: its id (its key and version), and whether from its kept canvas. */
interface Drawn {
  readonly id: string;
  readonly key: string;
  readonly version: number;
  readonly kept: boolean;
  readonly bounds: Bounds;
}

interface Base extends Surface {
  /** Counts the times its pixels were drawn: a frame drawn from it is drawn again when it moves. */
  stamp: number;
  /** The world px of the canvas's top left. */
  x0: number;
  y0: number;
  background: number;
  drawn: readonly Drawn[];
  /** Where its last drawing changed its pixels (world px) and its stamp before it; null when it was drawn whole. */
  changes: { readonly from: number; readonly boxes: readonly Bounds[] } | null;
}

/**
 * T-1115: the frame's buried pictures with what is under and over them, kept: the low base, then from
 * the lowest level with buried pictures up to the last with a layer in view, each level's layers and
 * the buried pictures (those of the levels below that last), in order; what a cell a buried picture
 * reaches is drawn again over, but the pictures of the levels from that last up. Drawn cell by cell as
 * the frames need them (`have`), and kept while its base, its low base and its buried pictures are the
 * same, a cell drawn again where they changed.
 */
interface Under extends Base {
  fw: number;
  fh: number;
  lowest: number;
  last: number;
  levels: number;
  baseStamp: number;
  lowStamp: number;
  /** The buried pictures it holds. */
  ops: DrawnOps;
  /** Each cell of the frame's grid: 1 when it holds the cell as it is now. */
  have: Uint8Array;
}

const idOf = (l: DrawLayer): string => `${l.key}@${l.version}`;

/** A layer drawn over the base's copy each frame (above the base's levels): its key, its version and its bounds. */
interface Above {
  readonly key: string;
  readonly version: number;
  readonly bounds: Bounds;
  readonly layer: DrawLayer;
}

/**
 * A frame canvas's content: its place, the base's stamp it was drawn from, the level its base stops
 * at (the levels' count when it holds every level's layers) and its last level with a layer in view,
 * the layers drawn over the base's copy and the pictures drawn over it.
 */
interface Shown {
  readonly fx0: number;
  readonly fy0: number;
  readonly fw: number;
  readonly fh: number;
  readonly stamp: number;
  readonly split: number;
  readonly last: number;
  readonly above: readonly Above[];
  readonly drawn: DrawnOps;
}

/** More changed moving pictures than this, or cells of their boxes (with the base's changed boxes) over more than half the frame, draw the frame again whole. */
const MOST_REDRAWN = 4096;
const MOST_REDRAWN_AREA = 1 / 2;

const NONE = -0x5bd1e995;

/** One value mixed into a hash. */
function mixed(h: number, v: number | null | undefined): number {
  return (Math.imul(h, 0x01000193) ^ (v === null || v === undefined ? NONE : Math.round(v * 64))) | 0;
}

/** A hash of what an op draws, at its level (equal ops hash alike). */
function hashOf(op: DrawOp, level: number): number {
  let h = level * 31 + (op.kind === 'sprite' ? 1 : op.kind === 'diamond' ? 2 : op.kind === 'line' ? 3 : 4);
  h = mixed(h, op.alpha);
  switch (op.kind) {
    case 'sprite':
      h = mixed(h, op.frame.id);
      h = mixed(h, op.frame.page);
      h = mixed(h, op.x);
      h = mixed(h, op.y);
      h = mixed(h, op.tint);
      h = mixed(h, op.light);
      h = mixed(h, op.rim);
      if (op.clip !== undefined) {
        h = mixed(h, op.clip.x0);
        h = mixed(h, op.clip.y0);
        h = mixed(h, op.clip.x1);
        h = mixed(h, op.clip.y1);
      }
      break;
    case 'diamond':
      h = mixed(h, op.x);
      h = mixed(h, op.y);
      h = mixed(h, op.w);
      h = mixed(h, op.h);
      h = mixed(h, op.color);
      h = mixed(h, op.fill ? 1 : 0);
      if (op.shade !== undefined) for (let n = 0; n < 4; n += 1) h = mixed(h, op.shade[n]);
      break;
    case 'line':
      h = mixed(h, op.x0);
      h = mixed(h, op.y0);
      h = mixed(h, op.x1);
      h = mixed(h, op.y1);
      h = mixed(h, op.color);
      h = mixed(h, op.dash);
      break;
    case 'silhouette':
      for (let n = 0; n < op.frames.length; n += 1) h = mixed(h, (op.frames[n] as FrameRef).id);
      h = mixed(h, op.x);
      h = mixed(h, op.y);
      h = mixed(h, op.color);
      h = (Math.imul(h, 0x01000193) ^ hashOf(op.mask, level)) | 0;
      break;
  }
  return h;
}

const sameBox = (a: Bounds | undefined, b: Bounds | undefined): boolean => a === b || (a !== undefined && b !== undefined && a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1);

/** Whether two ops draw the same pixels: every field alike, a sprite's frame the same and its clip the same box. */
function sameDraw(a: DrawOp, b: DrawOp): boolean {
  if (a.kind !== b.kind || a.alpha !== b.alpha) return false;
  switch (a.kind) {
    case 'sprite': {
      const o = b as typeof a;
      return a.frame === o.frame && a.x === o.x && a.y === o.y && a.tint === o.tint && a.light === o.light && a.rim === o.rim && sameBox(a.clip, o.clip);
    }
    case 'diamond': {
      const o = b as typeof a;
      return a.x === o.x && a.y === o.y && a.w === o.w && a.h === o.h && a.color === o.color && a.fill === o.fill && a.shade === o.shade;
    }
    case 'line': {
      const o = b as typeof a;
      return a.x0 === o.x0 && a.y0 === o.y0 && a.x1 === o.x1 && a.y1 === o.y1 && a.color === o.color && a.dash === o.dash;
    }
    case 'silhouette': {
      const o = b as typeof a;
      if (a.x !== o.x || a.y !== o.y || a.color !== o.color || a.frames.length !== o.frames.length) return false;
      for (let n = 0; n < a.frames.length; n += 1) if (a.frames[n] !== o.frames[n]) return false;
      return sameDraw(a.mask, o.mask);
    }
  }
}

/** Boxes (world px), four numbers each, in a buffer kept from frame to frame. */
class Boxes {
  xs = new Float64Array(256);
  n = 0;

  clear(): void {
    this.n = 0;
  }

  push(x0: number, y0: number, x1: number, y1: number): void {
    if ((this.n + 1) * 4 > this.xs.length) {
      const more = new Float64Array(this.xs.length * 2);
      more.set(this.xs);
      this.xs = more;
    }
    const k = this.n * 4;
    this.xs[k] = x0;
    this.xs[k + 1] = y0;
    this.xs[k + 2] = x1;
    this.xs[k + 3] = y1;
    this.n += 1;
  }

  pushBounds(b: Bounds): void {
    this.push(b.x0, b.y0, b.x1, b.y1);
  }
}

/**
 * A list's moving pictures and top ops as a frame draws them, in order: each op, the level it is drawn
 * at (-1: the top ops), a hash of what it draws and its box (world px, of the pixels it can draw, as
 * `inkBoundsInto` gives it). Kept
 * with the frame canvas, to tell the next frame what changed, and filled again two frames on.
 */
class DrawnOps {
  readonly ops: DrawOp[] = [];
  level = new Int32Array(64);
  hash = new Int32Array(64);
  box = new Float64Array(256);
  /** Where each level's moving pictures start among them, and (at the levels' count) the top ops. */
  starts = new Int32Array(8);
  n = 0;

  /** Filled from a list. */
  fill(list: DrawList): this {
    return this.fillUpTo(list, list.levels.length, true);
  }

  /** T-1115: filled with the moving pictures of a list's levels below `upTo` alone (the buried pictures a base holds), no top ops. */
  fillBelow(list: DrawList, upTo: number): this {
    return this.fillUpTo(list, upTo, false);
  }

  private fillUpTo(list: DrawList, upTo: number, top: boolean): this {
    const levels = list.levels;
    let count = top ? list.top.length : 0;
    for (let n = 0; n < upTo; n += 1) count += (levels[n] as DrawList['levels'][number]).moving.length;
    if (count > this.level.length) {
      const cap = Math.max(count, this.level.length * 2);
      this.level = new Int32Array(cap);
      this.hash = new Int32Array(cap);
      this.box = new Float64Array(cap * 4);
    }
    if (levels.length + 1 > this.starts.length) this.starts = new Int32Array(levels.length + 1);
    this.ops.length = count;
    let k = 0;
    for (let n = 0; n < levels.length; n += 1) {
      this.starts[n] = k;
      if (n >= upTo) continue;
      const moving = (levels[n] as DrawList['levels'][number]).moving;
      for (let j = 0; j < moving.length; j += 1) k = this.put(k, moving[j] as DrawOp, n);
    }
    this.starts[levels.length] = k;
    if (top) for (let j = 0; j < list.top.length; j += 1) k = this.put(k, list.top[j] as DrawOp, -1);
    this.n = k;
    return this;
  }

  private put(k: number, op: DrawOp, level: number): number {
    this.ops[k] = op;
    this.level[k] = level;
    this.hash[k] = hashOf(op, level);
    // T-1115: the box of the pixels it can draw, not its frame's (a creature's frame has room round it for its poses).
    if (inkSwitch.off) opBoundsInto(op, this.box, k * 4);
    else inkBoundsInto(op, this.box, k * 4);
    return k + 1;
  }

  /** Op `k`'s box in whole world px, pushed onto `out`. */
  pushWhole(k: number, out: Boxes): void {
    const b = this.box;
    out.push(Math.floor(b[k * 4] as number), Math.floor(b[k * 4 + 1] as number), Math.ceil(b[k * 4 + 2] as number), Math.ceil(b[k * 4 + 3] as number));
  }
}

/** {@link changedBoxes}' table of hashes (open addressing: each slot the index + 1 of the first op of its hash) and its chains. */
let hashTable = new Int32Array(1024);
/** T-1115: each slot's first index + 1 not yet matched (0: none left): the chain is walked from it, not past the matched ones. */
let hashHead = new Int32Array(1024);
let hashNext = new Int32Array(256);
let hashUsed = new Uint8Array(256);

/**
 * The boxes (whole world px, onto `out`) where a frame's moving pictures differ from those the frame
 * canvas holds: the boxes of the pictures drawn in only one of the two, and of a picture drawn in both
 * whose place in the order moved against those before it (each pixel outside the boxes is then drawn
 * by the same pictures in the same order); false (draw it whole) when there are more than `MOST_REDRAWN`.
 */
function changedBoxes(was: DrawnOps, now: DrawnOps, out: Boxes): boolean {
  let size = 1024;
  while (size < was.n * 2) size *= 2;
  if (hashTable.length < size) {
    hashTable = new Int32Array(size);
    hashHead = new Int32Array(size);
  }
  if (hashNext.length < was.n) {
    hashNext = new Int32Array(was.n * 2);
    hashUsed = new Uint8Array(was.n * 2);
  }
  const table = hashTable;
  const head = hashHead;
  const heads = !pass8Switch.composerOff;
  const next = hashNext;
  const used = hashUsed;
  const mask = size - 1;
  table.fill(0, 0, size);
  used.fill(0, 0, was.n);
  // Each hash's indices in `was`, in order: the first, and each one's next of its hash.
  for (let n = was.n - 1; n >= 0; n -= 1) {
    const h = was.hash[n] as number;
    let s = (Math.imul(h, 0x9e3779b1) >>> 0) & mask;
    while (table[s] !== 0 && was.hash[(table[s] as number) - 1] !== h) s = (s + 1) & mask;
    next[n] = (table[s] as number) - 1;
    table[s] = n + 1;
  }
  if (heads) head.set(table.subarray(0, size));
  const start = out.n;
  let last = -1;
  for (let d = 0; d < now.n; d += 1) {
    const h = now.hash[d] as number;
    const level = now.level[d] as number;
    const op = now.ops[d] as DrawOp;
    let s = (Math.imul(h, 0x9e3779b1) >>> 0) & mask;
    while (table[s] !== 0 && was.hash[(table[s] as number) - 1] !== h) s = (s + 1) & mask;
    // The earliest unused picture of `was` that draws the same at the same level.
    let match = -1;
    const first = (heads ? (head[s] as number) : (table[s] as number)) - 1;
    for (let n = first; n >= 0; n = next[n] as number) {
      if (used[n] === 1) continue;
      if (was.level[n] === level && sameDraw(was.ops[n] as DrawOp, op)) {
        match = n;
        break;
      }
    }
    if (match >= 0) {
      used[match] = 1;
      // The chain's first unmatched moves past it, and past any matched after it.
      if (heads && match === first) {
        let h = next[match] as number;
        while (h >= 0 && used[h] === 1) h = next[h] as number;
        head[s] = h + 1;
      }
    }
    // New, or drawn before a picture it was drawn after: its box is drawn again, in the new order (its old place drew the same pixels).
    if (match < 0 || match < last) {
      now.pushWhole(d, out);
      if (out.n - start > MOST_REDRAWN) return false;
      continue;
    }
    last = match;
  }
  for (let n = 0; n < was.n; n += 1) {
    if (used[n] === 1) continue;
    was.pushWhole(n, out);
    if (out.n - start > MOST_REDRAWN) return false;
  }
  return true;
}

/** The side of a cell of {@link Cells}, world px. */
const CELL = 8;
/**
 * Boxes under one clip past which a canvas (the base, a layer) is drawn whole under the clip and not
 * box by box: in Chromium a part drawn costs about 3 µs and a whole canvas under a clip of cells about 35.
 */
const WHOLE_UNDER_CLIP = 12;

/**
 * The cells of a frame, `CELL` px square from its top left, that boxes drawn again reach: 0 none, 1
 * a box reaches it, 2 a box and a buried picture's box reach it. The boxes are kept as cells, not
 * joined into the boxes round them, so pictures scattered over the frame draw again only round
 * themselves.
 */
interface Cells {
  readonly fx0: number;
  readonly fy0: number;
  readonly fw: number;
  readonly fh: number;
  readonly gw: number;
  readonly gh: number;
  readonly mark: Uint8Array;
  /** Whether a row has a marked cell (a row with none is passed over whole). */
  readonly rows: Uint8Array;
  /** T-1115: a marked row's first and last marked columns (a row's cells outside them are passed over). */
  readonly lo: Int32Array;
  readonly hi: Int32Array;
}

/** A row's marked columns widened to `cx0 … cx1`: set when the row was not marked yet. */
function markRow(c: Cells, cy: number, cx0: number, cx1: number): void {
  if (c.rows[cy] === 0) {
    c.rows[cy] = 1;
    c.lo[cy] = cx0;
    c.hi[cy] = cx1;
    return;
  }
  if (cx0 < (c.lo[cy] as number)) c.lo[cy] = cx0;
  if (cx1 > (c.hi[cy] as number)) c.hi[cy] = cx1;
}

/** The cells {@link cellRange} found: `cx0, cy0, cx1, cy1`, inclusive. */
const range = new Int32Array(4);

/** Whether a box (world px) reaches any cell: the cells it reaches put in {@link range}. */
function cellRange(c: Cells, bx0: number, by0: number, bx1: number, by1: number): boolean {
  const x0 = Math.max(c.fx0, bx0);
  const y0 = Math.max(c.fy0, by0);
  const x1 = Math.min(c.fx0 + c.fw, bx1);
  const y1 = Math.min(c.fy0 + c.fh, by1);
  if (x1 <= x0 || y1 <= y0) return false;
  range[0] = Math.floor((x0 - c.fx0) / CELL);
  range[1] = Math.floor((y0 - c.fy0) / CELL);
  range[2] = Math.ceil((x1 - c.fx0) / CELL) - 1;
  range[3] = Math.ceil((y1 - c.fy0) / CELL) - 1;
  return true;
}

/** The cells of a frame `fw × fh` from `(fx0, fy0)` that boxes reach, marked in `mark` (cleared first); null when they cover more than `MOST_REDRAWN_AREA` of it. */
function dirtyCells(boxes: Boxes, fx0: number, fy0: number, fw: number, fh: number, mark: Uint8Array, rows: Uint8Array, lo: Int32Array, hi: Int32Array): Cells | null {
  const gw = Math.ceil(fw / CELL);
  const gh = Math.ceil(fh / CELL);
  mark.fill(0, 0, gw * gh);
  rows.fill(0, 0, gh);
  const c: Cells = { fx0, fy0, fw, fh, gw, gh, mark, rows, lo, hi };
  let covered = 0;
  const xs = boxes.xs;
  for (let b = 0; b < boxes.n; b += 1) {
    if (!cellRange(c, xs[b * 4] as number, xs[b * 4 + 1] as number, xs[b * 4 + 2] as number, xs[b * 4 + 3] as number)) continue;
    const cx0 = range[0] as number;
    const cx1 = range[2] as number;
    const cy1 = range[3] as number;
    for (let cy = range[1] as number; cy <= cy1; cy += 1) {
      markRow(c, cy, cx0, cx1);
      for (let cx = cx0; cx <= cx1; cx += 1) {
        const k = cy * gw + cx;
        if (mark[k] !== 0) continue;
        mark[k] = 1;
        covered += Math.min(CELL, fw - cx * CELL) * Math.min(CELL, fh - cy * CELL);
      }
    }
  }
  return covered > fw * fh * MOST_REDRAWN_AREA ? null : c;
}

/** The marked cells that a box reaches marked `to` (a buried picture's box: 2). */
function markWithin(c: Cells, b: Bounds, to: number): void {
  if (!cellRange(c, b.x0, b.y0, b.x1, b.y1)) return;
  const cx0 = range[0] as number;
  const cx1 = range[2] as number;
  const cy1 = range[3] as number;
  for (let cy = range[1] as number; cy <= cy1; cy += 1) for (let cx = cx0; cx <= cx1; cx += 1) if (c.mark[cy * c.gw + cx] !== 0) c.mark[cy * c.gw + cx] = to;
}

/** Whether a box (world px) reaches a cell marked `kind`. */
function reaches(c: Cells, bx0: number, by0: number, bx1: number, by1: number, kind: number): boolean {
  if (!cellRange(c, bx0, by0, bx1, by1)) return false;
  const cx0 = range[0] as number;
  const cx1 = range[2] as number;
  const cy1 = range[3] as number;
  for (let cy = range[1] as number; cy <= cy1; cy += 1) for (let cx = cx0; cx <= cx1; cx += 1) if (c.mark[cy * c.gw + cx] === kind) return true;
  return false;
}

/** {@link cellBoxes}' runs still open, three numbers each (first and last column, first row), in column order; and the next row's. */
let openRuns = new Int32Array(3 * 64);
let nextRuns = new Int32Array(3 * 64);

/**
 * The cells marked `kind` as boxes (world px, within the frame), onto `out`: each row's runs, a run
 * joined to the one below it when they span the same columns.
 */
function cellBoxes(c: Cells, kind: number, out: Boxes): void {
  if (openRuns.length < 3 * c.gw) {
    openRuns = new Int32Array(3 * c.gw);
    nextRuns = new Int32Array(3 * c.gw);
  }
  let open = openRuns;
  let next = nextRuns;
  let openN = 0;
  const close = (k: number, cy1: number): void => {
    out.push(c.fx0 + (open[k * 3] as number) * CELL, c.fy0 + (open[k * 3 + 2] as number) * CELL, c.fx0 + Math.min(c.fw, ((open[k * 3 + 1] as number) + 1) * CELL), c.fy0 + Math.min(c.fh, cy1 * CELL));
  };
  for (let cy = 0; cy <= c.gh; cy += 1) {
    if (cy < c.gh && c.rows[cy] === 0) {
      // A row with no cell marked: the runs still open end above it.
      for (let p = 0; p < openN; p += 1) close(p, cy);
      openN = 0;
      continue;
    }
    let nextN = 0;
    let p = 0;
    // T-1115: only the row's marked columns.
    const end = cy < c.gh && !pass8Switch.composerOff ? (c.hi[cy] as number) + 1 : c.gw;
    for (let cx = cy < c.gh && !pass8Switch.composerOff ? (c.lo[cy] as number) : 0; cy < c.gh && cx < end; cx += 1) {
      if (c.mark[cy * c.gw + cx] !== kind) continue;
      const x0 = cx;
      while (cx + 1 < end && c.mark[cy * c.gw + cx + 1] === kind) cx += 1;
      // The open runs that began left of this one end above it.
      while (p < openN && (open[p * 3] as number) < x0) close(p++, cy);
      if (p < openN && open[p * 3] === x0 && open[p * 3 + 1] === cx) {
        next[nextN * 3] = x0;
        next[nextN * 3 + 1] = cx;
        next[nextN * 3 + 2] = open[p * 3 + 2] as number;
        p += 1;
      } else {
        if (p < openN && open[p * 3] === x0) close(p++, cy);
        next[nextN * 3] = x0;
        next[nextN * 3 + 1] = cx;
        next[nextN * 3 + 2] = cy;
      }
      nextN += 1;
    }
    while (p < openN) close(p++, cy);
    const t = open;
    open = next;
    next = t;
    openN = nextN;
  }
}

/** The side of a block of a layer's {@link Occupancy}, world px. */
const OCC = 8;

/**
 * The `OCC` px blocks of a layer's bounds that its ops' boxes reach, from its top left: a part of
 * its canvas over none of them is clear, and drawing it changes no pixel.
 */
interface Occupancy {
  readonly x0: number;
  readonly y0: number;
  readonly gw: number;
  readonly gh: number;
  readonly bits: Uint8Array;
}

/** Each layer's occupancy, by its ops (a layer built again has new ones; layers that share their ops share it). */
const occupancies = new WeakMap<readonly DrawOp[], Occupancy>();
const occBox = new Float64Array(4);

function occupancyOf(l: DrawLayer): Occupancy {
  let o = occupancies.get(l.ops);
  if (o !== undefined) return o;
  const x0 = Math.floor(l.bounds.x0);
  const y0 = Math.floor(l.bounds.y0);
  const gw = Math.max(1, Math.ceil((l.bounds.x1 - x0) / OCC));
  const gh = Math.max(1, Math.ceil((l.bounds.y1 - y0) / OCC));
  const bits = new Uint8Array(gw * gh);
  const ops = l.ops;
  for (let n = 0; n < ops.length; n += 1) {
    opBoundsInto(ops[n] as DrawOp, occBox, 0);
    const cx0 = Math.max(0, Math.floor(((occBox[0] as number) - x0) / OCC));
    const cy0 = Math.max(0, Math.floor(((occBox[1] as number) - y0) / OCC));
    const cx1 = Math.min(gw - 1, Math.ceil(((occBox[2] as number) - x0) / OCC) - 1);
    const cy1 = Math.min(gh - 1, Math.ceil(((occBox[3] as number) - y0) / OCC) - 1);
    for (let cy = cy0; cy <= cy1; cy += 1) bits.fill(1, cy * gw + cx0, cy * gw + cx1 + 1);
  }
  o = { x0, y0, gw, gh, bits };
  occupancies.set(ops, o);
  return o;
}

/** Whether a box (world px) reaches a block of a layer that its ops reach. */
function occupied(o: Occupancy, bx0: number, by0: number, bx1: number, by1: number): boolean {
  const cx0 = Math.max(0, Math.floor((bx0 - o.x0) / OCC));
  const cy0 = Math.max(0, Math.floor((by0 - o.y0) / OCC));
  const cx1 = Math.min(o.gw - 1, Math.ceil((bx1 - o.x0) / OCC) - 1);
  const cy1 = Math.min(o.gh - 1, Math.ceil((by1 - o.y0) / OCC) - 1);
  for (let cy = cy0; cy <= cy1; cy += 1) for (let cx = cx0; cx <= cx1; cx += 1) if (o.bits[cy * o.gw + cx] === 1) return true;
  return false;
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/** A frame drawn ahead from a base over frames (T-1051): its canvas, the list's geometry, and how far it is drawn (the base's copy and the buried boxes; the level and op of the moving pictures; the marks). */
interface FrameAhead {
  readonly surface: Surface;
  readonly g: Geometry;
  begun: boolean;
  level: number;
  op: number;
  top: number;
}

/** A base drawn ahead for a list, a few layers a frame, from the background up. */
interface Ready {
  /** The list it is drawn for: a list handed again for the same base (the same layers at the same place) takes its place. */
  list: DrawList;
  readonly base: Base;
  readonly layers: readonly DrawLayer[];
  readonly loose: Set<DrawLayer>;
  at: number;
  /** The frame drawn whole from it, once it is drawn (from the frame after its last layers, over as many frames as its steps take), and what it drew; null while it is not. */
  frame: { readonly surface: Surface; readonly shown: Shown } | null;
  /** The frame being drawn ahead, while it is not whole. */
  drawing: FrameAhead | null;
  /** Whether nothing is left to draw ahead (a list whose base stops below a level, as with many buried pictures, has no frame drawn ahead). */
  done: boolean;
}

export class FrameComposer {
  private base: Base | null = null;
  /**
   * The background and the layers of the levels up to the lowest with buried pictures, with them: what
   * the cells a buried picture reaches are drawn again over, kept as the base is (null until a frame has
   * buried pictures).
   */
  private low: Base | null = null;
  /** The buried pictures kept with what is under and over them (null until a frame draws a cell they reach); its pictures' next list, and the boxes where it changed. */
  private under: Under | null = null;
  private spareUnderOps: DrawnOps | null = null;
  private readonly underChanged = new Boxes();
  /** The base of a view not drawn yet (`DrawList.next`), drawn ahead; taken as the base by the first frame that draws most of its layers. */
  private ready: Ready | null = null;
  /** The steps {@link prepare} took in its last call. */
  readySteps = 0;
  private frame: Surface | null = null;
  /** The frame with the same view in the light being passed to laid over it, while the light passes. */
  private mixed: Surface | null = null;
  /** The canvases a base and a frame drawn ahead gave way to (or one drawn ahead and not taken), drawn over again for the next view drawn ahead. */
  private spareBase: Surface | null = null;
  private spareFrame: Surface | null = null;
  /** A flash frame's canvases: the frame's outdoor pictures, and the mask they are cut out by (`DrawList.flash`). */
  private flashFrame: Surface | null = null;
  private flashCut: Surface | null = null;
  /** What the frame canvas holds, when it was drawn whole from the base with every layer in it: to draw again only where its moving pictures changed. */
  private shown: Shown | null = null;
  /** Kept from frame to frame, not to make them anew each frame: the pictures of the frame before the last, filled again; the boxes changed; the cells' marks; the cells' boxes; a box. */
  private spareDrawn: DrawnOps | null = null;
  private readonly changed = new Boxes();
  private marks = new Uint8Array(0);
  private markedRows = new Uint8Array(0);
  private markedLo = new Int32Array(0);
  private markedHi = new Int32Array(0);
  private readonly rects = new Boxes();
  private readonly box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  /** {@link buriedBoxes}' cells' marks, their boxes, and an op's box. */
  private buriedMarks = new Uint8Array(0);
  private buriedRows = new Uint8Array(0);
  private buriedLo = new Int32Array(0);
  private buriedHi = new Int32Array(0);
  private readonly buriedRects = new Boxes();
  private readonly opBox = new Float64Array(4);

  constructor(
    private readonly factory: CanvasFactory,
    private readonly draws: ComposerDraw,
  ) {}

  private surface(w: number, h: number, old: Surface | null): Surface {
    if (old !== null && old.canvas.width === w && old.canvas.height === h) return old;
    const canvas = this.factory(w, h);
    const ctx = canvas.getContext('2d') as IsoCtx | null;
    if (ctx === null) throw new Error('iso canvas: no 2d context');
    ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
  }

  /**
   * Where a list's frame lies (world px), which of its layers are in view, its last level with a
   * layer in view (the moving pictures below it are buried), the boxes of its buried pictures (null:
   * too many) and the layers of its base: every level's when the buried pictures are drawn again in
   * boxes, else every level's up to and with the first that has moving pictures (`split`).
   */
  private geometry(list: DrawList): Geometry {
    const z = list.zoom;
    const view: Bounds = { x0: -list.originX / z, y0: -list.originY / z, x1: (list.viewW - list.originX) / z, y1: (list.viewH - list.originY) / z };
    const inView = (l: DrawLayer): boolean => {
      const b = l.bounds;
      return !(b.x1 <= view.x0 || b.x0 >= view.x1 || b.y1 <= view.y0 || b.y0 >= view.y1 || l.ops.length === 0);
    };
    const fx0 = Math.floor(view.x0);
    const fy0 = Math.floor(view.y0);
    const fw = Math.ceil(view.x1) - fx0;
    const fh = Math.ceil(view.y1) - fy0;
    const levels = list.levels;
    let last = -1;
    for (let n = 0; n < levels.length; n += 1) if ((levels[n] as DrawList['levels'][number]).layers.some(inView)) last = n;
    const boxes = this.buriedBoxes(levels, last, fx0, fy0, fw, fh);
    let split = levels.length;
    const baseLayers: DrawLayer[] = [];
    for (let n = 0; n < levels.length; n += 1) {
      const level = levels[n] as DrawList['levels'][number];
      for (const l of level.layers) if (inView(l)) baseLayers.push(l);
      if (boxes === null && level.moving.length > 0) {
        split = n;
        break;
      }
    }
    return { fx0, fy0, fw, fh, inView, last, boxes, split, baseLayers };
  }

  /**
   * Draw a list into the rect of `ctx` whose top left is `(x, y)`, device px. With `over`, the same view
   * in the light being passed to (`DrawList.over`), drawn by a composer of its own, is laid over this
   * one's frame at its share: past zoom 1 on a canvas of the frame's size, whose blend is blitted (a
   * quarter of the pixels at zoom 2), at zoom 1 (with no flash, which is cut from the blend) on the view itself.
   */
  draw(ctx: IsoCtx, list: DrawList, x: number, y: number, over: { readonly composer: FrameComposer; readonly list: DrawList; readonly share: number } | null = null): void {
    const g = this.compose(list);
    if (over === null) {
      this.mixed = null;
      this.show(ctx, list, g, x, y);
      return;
    }
    const o = over.composer.compose(over.list);
    if (list.zoom === 1 && list.flash === undefined) {
      this.mixed = null;
      this.show(ctx, list, g, x, y, { frame: o.frame, share: over.share });
      return;
    }
    const mixed = this.surface(g.fw, g.fh, this.mixed);
    this.mixed = mixed;
    const m = mixed.ctx;
    m.globalAlpha = 1;
    m.drawImage(g.frame.canvas, 0, 0, g.fw, g.fh, 0, 0, g.fw, g.fh);
    m.globalAlpha = over.share;
    m.drawImage(o.frame.canvas, 0, 0, g.fw, g.fh, 0, 0, g.fw, g.fh);
    m.globalAlpha = 1;
    this.show(ctx, list, { ...g, frame: mixed }, x, y);
  }

  /** The list's frame at zoom 1, on the frame canvas: drawn again only where it changed, where the last frame allows it. */
  private compose(list: DrawList): Composed {
    const { fx0, fy0, fw, fh, inView, last, boxes, split, baseLayers } = this.geometry(list);
    const levels = list.levels;
    const base = this.baseFor(fx0, fy0, fw, fh, list.background, baseLayers);
    // With buried pictures, the low base kept up to date from the frame that first has them, so a frame that draws their cells again finds it drawn.
    let lowest = -1;
    if (boxes !== null && boxes.length > 0) for (let n = 0; n < last && lowest < 0; n += 1) if ((levels[n] as DrawList['levels'][number]).moving.length > 0) lowest = n;
    let low: Base | null = null;
    if (lowest >= 0) {
      const lowLayers: DrawLayer[] = [];
      for (let n = 0; n <= lowest; n += 1) for (const l of (levels[n] as DrawList['levels'][number]).layers) if (inView(l)) lowLayers.push(l);
      low = this.lowFor(fx0, fy0, fw, fh, list.background, lowLayers);
    }

    const frame = this.surface(fw, fh, this.frame);
    const fresh = frame !== this.frame;
    this.frame = frame;
    const f = frame.ctx;
    f.globalAlpha = 1;
    const at: Placement = { ox: -fx0, oy: -fy0, zoom: 1 };
    const drawn = (this.spareDrawn ?? new DrawnOps()).fill(list);
    this.spareDrawn = null;
    const above: Above[] = [];
    for (let n = split + 1; n < levels.length; n += 1) for (const l of (levels[n] as DrawList['levels'][number]).layers) if (inView(l)) above.push({ key: l.key, version: l.version, bounds: l.bounds, layer: l });
    // The frame canvas as the last frame left it, when that frame was drawn at this place, from this base or from the base before its
    // last change, the same way: only the cells where the moving pictures, the base or a layer over it changed are drawn again.
    const was = this.shown;
    const baseBoxes = was === null ? null : was.stamp === base.stamp ? [] : base.changes !== null && base.changes.from === was.stamp ? base.changes.boxes : null;
    let cells: Cells | null = null;
    if (!fresh && was !== null && baseBoxes !== null && was.fx0 === fx0 && was.fy0 === fy0 && was.fw === fw && was.fh === fh && was.split === split && was.last === last) {
      const changed = this.changed;
      changed.clear();
      const layers = changedBoxes(was.drawn, drawn, changed) ? this.aboveChanged(was.above, above) : null;
      if (layers !== null) {
        for (const b of baseBoxes) changed.pushBounds(b);
        for (const b of layers) changed.pushBounds(b);
        const gw = Math.ceil(fw / CELL);
        const gh = Math.ceil(fh / CELL);
        if (this.marks.length < gw * gh) this.marks = new Uint8Array(gw * gh);
        if (this.markedRows.length < gh) {
          this.markedRows = new Uint8Array(gh);
          this.markedLo = new Int32Array(gh);
          this.markedHi = new Int32Array(gh);
        }
        cells = dirtyCells(changed, fx0, fy0, fw, fh, this.marks, this.markedRows, this.markedLo, this.markedHi);
      }
    }
    if (cells !== null) {
      if (boxes !== null) {
        // A cell a buried picture reaches is drawn from the background up; the others are copied from the base and the pictures over every layer drawn over them.
        for (const b of boxes) markWithin(cells, b, 2);
        this.cellsAgain(f, cells, 1, base, list, levels.length, Math.max(0, last), inView, at, drawn);
        // The cells a buried picture reaches: from the low base, then the levels from the lowest with buried pictures up.
        if (low === null) this.cellsAgain(f, cells, 2, null, list, 0, 0, inView, at, drawn);
        else if (pass8Switch.buriedOff) this.cellsAgain(f, cells, 2, low, list, lowest + 1, lowest, inView, at, drawn);
        else {
          // T-1115: copied from the buried pictures kept with what is under and over them, then the pictures from the last level up, as the other cells.
          const under = this.underFor(list, cells, base, low, lowest, Math.max(0, last), inView, at, drawn);
          this.cellsAgain(f, cells, 2, under, list, levels.length, Math.max(0, last), inView, at, drawn);
        }
      } else this.cellsAgain(f, cells, 1, base, list, split + 1, split, inView, at, drawn);
    } else if (boxes !== null) this.wholeFrame(f, base, list, fx0, fy0, fw, fh, boxes, last, inView);
    else {
      f.drawImage(base.canvas, fx0 - base.x0, fy0 - base.y0, fw, fh, 0, 0, fw, fh);
      for (let n = split; n < levels.length; n += 1) {
        const level = levels[n] as DrawList['levels'][number];
        if (n > split) for (const l of level.layers) if (inView(l)) this.draws.layer(f, l, at);
        this.drawOps(f, level.moving, at);
      }
      for (const op of list.top) this.draws.op(f, op, at);
    }
    this.shown = { fx0, fy0, fw, fh, stamp: base.stamp, split, last, above, drawn };
    // The last frame's pictures, compared now, filled again for the next frame.
    if (was !== null && was.drawn !== drawn) this.spareDrawn = was.drawn;
    return { frame, fx0, fy0, fw, fh };
  }

  /** A frame at zoom 1 blitted into the view's rect, with its flash. */
  private show(ctx: IsoCtx, list: DrawList, { frame, fx0, fy0, fw, fh }: Composed, x: number, y: number, over: { readonly frame: Surface; readonly share: number } | null = null): void {
    const z = list.zoom;
    const ox = x + list.originX;
    const oy = y + list.originY;
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(x, y, list.viewW, list.viewH);
    ctx.clip?.();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    // The rect filled first, as the backend drawing op by op does, unless the frame's blit covers it
    // (the frame is opaque: its every pixel comes from the base, filled with the background first).
    if (!(ox + fx0 * z <= x && oy + fy0 * z <= y && ox + (fx0 + fw) * z >= x + list.viewW && oy + (fy0 + fh) * z >= y + list.viewH)) {
      ctx.fillStyle = this.draws.fill(list.background);
      ctx.fillRect(x, y, list.viewW, list.viewH);
    }
    this.blit(ctx, frame, fw, fh, ox + fx0 * z, oy + fy0 * z, z);
    if (over !== null) {
      ctx.globalAlpha = over.share;
      this.blit(ctx, over.frame, fw, fh, ox + fx0 * z, oy + fy0 * z, z);
      ctx.globalAlpha = 1;
    }
    if (list.flash !== undefined && list.flash.length > 0) this.flash(ctx, list.flash, frame, fx0, fy0, fw, fh, ox, oy, z);
    ctx.restore?.();
  }

  /** The frame canvas blitted to the view (its own method, so the measurement's probe times it apart). */
  private blit(ctx: IsoCtx, frame: Surface, fw: number, fh: number, dx: number, dy: number, z: number): void {
    ctx.drawImage(frame.canvas, 0, 0, fw, fh, dx, dy, fw * z, fh * z);
  }

  /**
   * A flash frame (`DrawList.flash`): the frame's outdoor pictures, cut out of a copy of it by the
   * flash's mask, added over its blit at `ISO_FLASH_GAIN`. The frame canvas is left as it is, so the
   * next frame is drawn over it as over any.
   */
  private flash(ctx: IsoCtx, areas: NonNullable<DrawList['flash']>, frame: Surface, fx0: number, fy0: number, fw: number, fh: number, ox: number, oy: number, z: number): void {
    const cut = this.surface(fw, fh, this.flashCut);
    this.flashCut = cut;
    const mask = flashMask(areas, fx0, fy0, fw, fh);
    const image = cut.ctx.createImageData(fw, fh);
    const px = image.data;
    for (let k = 0; k < mask.length; k += 1) if (mask[k] === 1) px[k * 4 + 3] = 255;
    cut.ctx.putImageData(image, 0, 0);
    const lit = this.surface(fw, fh, this.flashFrame);
    this.flashFrame = lit;
    const l = lit.ctx;
    l.globalAlpha = 1;
    l.globalCompositeOperation = 'copy';
    l.drawImage(frame.canvas, 0, 0, fw, fh, 0, 0, fw, fh);
    l.globalCompositeOperation = 'destination-in';
    l.drawImage(cut.canvas, 0, 0, fw, fh, 0, 0, fw, fh);
    l.globalCompositeOperation = 'source-over';
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ISO_FLASH_GAIN;
    ctx.drawImage(lit.canvas, 0, 0, fw, fh, ox + fx0 * z, oy + fy0 * z, fw * z, fh * z);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** A frame drawn whole over a copy of a base that holds every level's layers: the buried pictures' boxes from the background up, then the pictures over every layer and the top ops. */
  private wholeFrame(f: IsoCtx, base: Base, list: DrawList, fx0: number, fy0: number, fw: number, fh: number, boxes: readonly Bounds[], last: number, inView: (l: DrawLayer) => boolean): void {
    const levels = list.levels;
    const at: Placement = { ox: -fx0, oy: -fy0, zoom: 1 };
    f.globalAlpha = 1;
    f.drawImage(base.canvas, fx0 - base.x0, fy0 - base.y0, fw, fh, 0, 0, fw, fh);
    for (const box of boxes) this.boxed(f, box, levels, last, null, list.background, inView, at);
    for (let n = Math.max(0, last); n < levels.length; n += 1) this.drawOps(f, (levels[n] as DrawList['levels'][number]).moving, at);
    for (const op of list.top) this.draws.op(f, op, at);
  }

  /**
   * The boxes (whole world px) of the cells of the frame `fw × fh` from `(fx0, fy0)` that the moving
   * pictures of the levels below `last` reach (by their ink, `inkBoundsInto`), as {@link cellBoxes} joins them (none apart); none when
   * there are none; null when the cells cover more than `MOST_BURIED_AREA` of the frame. Marked on a
   * grid, so however many there are, each picture costs its cells.
   */
  private buriedBoxes(levels: DrawList['levels'], last: number, fx0: number, fy0: number, fw: number, fh: number): Bounds[] | null {
    let count = 0;
    for (let n = 0; n < last; n += 1) count += (levels[n] as DrawList['levels'][number]).moving.length;
    if (count === 0) return [];
    const gw = Math.ceil(fw / CELL);
    const gh = Math.ceil(fh / CELL);
    if (this.buriedMarks.length < gw * gh) this.buriedMarks = new Uint8Array(gw * gh);
    if (this.buriedRows.length < gh) this.buriedRows = new Uint8Array(gh);
    if (this.buriedLo.length < gh) {
      this.buriedLo = new Int32Array(gh);
      this.buriedHi = new Int32Array(gh);
    }
    const mark = this.buriedMarks;
    const rows = this.buriedRows;
    mark.fill(0, 0, gw * gh);
    rows.fill(0, 0, gh);
    const c: Cells = { fx0, fy0, fw, fh, gw, gh, mark, rows, lo: this.buriedLo, hi: this.buriedHi };
    const b = this.opBox;
    let covered = 0;
    for (let n = 0; n < last; n += 1) {
      const moving = (levels[n] as DrawList['levels'][number]).moving;
      for (let k = 0; k < moving.length; k += 1) {
        if (inkSwitch.off) opBoundsInto(moving[k] as DrawOp, b, 0);
        else inkBoundsInto(moving[k] as DrawOp, b, 0);
        if (!cellRange(c, Math.floor(b[0] as number), Math.floor(b[1] as number), Math.ceil(b[2] as number), Math.ceil(b[3] as number))) continue;
        const cx0 = range[0] as number;
        const cx1 = range[2] as number;
        const cy1 = range[3] as number;
        for (let cy = range[1] as number; cy <= cy1; cy += 1) {
          markRow(c, cy, cx0, cx1);
          for (let cx = cx0; cx <= cx1; cx += 1) {
            const at = cy * gw + cx;
            if (mark[at] !== 0) continue;
            mark[at] = 1;
            covered += Math.min(CELL, fw - cx * CELL) * Math.min(CELL, fh - cy * CELL);
          }
        }
      }
    }
    if (covered > fw * fh * MOST_BURIED_AREA) return null;
    const out = this.buriedRects;
    out.clear();
    cellBoxes(c, 1, out);
    const boxes: Bounds[] = [];
    const r = out.xs;
    for (let k = 0; k < out.n * 4; k += 4) boxes.push({ x0: r[k] as number, y0: r[k + 1] as number, x1: r[k + 2] as number, y1: r[k + 3] as number });
    return boxes;
  }

  /**
   * A box drawn again in the frame from the background up, within it: every layer over it, and the
   * moving pictures over it of the levels below `upTo` (every level's: `levels.length`), in order,
   * then the top ops over it when given.
   */
  private boxed(f: IsoCtx, box: Bounds, levels: DrawList['levels'], upTo: number, top: readonly DrawOp[] | null, background: number, inView: (l: DrawLayer) => boolean, at: Placement, bounds?: readonly (readonly Bounds[])[]): void {
    f.save?.();
    f.beginPath?.();
    f.rect?.(box.x0 + at.ox, box.y0 + at.oy, box.x1 - box.x0, box.y1 - box.y0);
    f.clip?.();
    f.globalAlpha = 1;
    f.fillStyle = this.draws.fill(background);
    f.fillRect(box.x0 + at.ox, box.y0 + at.oy, box.x1 - box.x0, box.y1 - box.y0);
    for (let n = 0; n < levels.length; n += 1) {
      const level = levels[n] as DrawList['levels'][number];
      for (const l of level.layers) if (inView(l) && overlaps(l.bounds, box)) this.draws.layer(f, l, at);
      if (n < upTo) this.over(f, box, level.moving, bounds?.[n], at);
    }
    if (top !== null) for (const op of top) if (overlaps(opBounds(op), box)) this.draws.op(f, op, at);
    f.restore?.();
  }

  /**
   * The frame's cells marked `kind` drawn again, within them, under one clip of them all (a picture
   * over several is drawn once): the base's pixels copied (`from`), or the background filled (null);
   * then, level by level, the layers in view of the levels from `layersFrom` and the moving pictures
   * of the levels from `movingFrom` that reach those cells, in order; then the top ops that do.
   */
  private cellsAgain(f: IsoCtx, cells: Cells, kind: number, from: Base | null, list: DrawList, layersFrom: number, movingFrom: number, inView: (l: DrawLayer) => boolean, at: Placement, drawn: DrawnOps, movingTo = list.levels.length, top = true): void {
    const rects = this.rects;
    rects.clear();
    cellBoxes(cells, kind, rects);
    if (rects.n === 0) return;
    const r = rects.xs;
    f.save?.();
    f.beginPath?.();
    for (let k = 0; k < rects.n * 4; k += 4) f.rect?.((r[k] as number) + at.ox, (r[k + 1] as number) + at.oy, (r[k + 2] as number) - (r[k] as number), (r[k + 3] as number) - (r[k + 1] as number));
    f.clip?.();
    f.globalAlpha = 1;
    // The base and the layers drawn box by box, each the part of its canvas within the box, when the boxes are few;
    // else the part of its canvas within the boxes' bounds, once under the clip (about as costly as `WHOLE_UNDER_CLIP` boxes drawn).
    const all = this.box;
    all.x0 = Infinity;
    all.y0 = Infinity;
    all.x1 = -Infinity;
    all.y1 = -Infinity;
    for (let k = 0; k < rects.n * 4; k += 4) {
      all.x0 = Math.min(all.x0, r[k] as number);
      all.y0 = Math.min(all.y0, r[k + 1] as number);
      all.x1 = Math.max(all.x1, r[k + 2] as number);
      all.y1 = Math.max(all.y1, r[k + 3] as number);
    }
    const ax0 = all.x0;
    const ay0 = all.y0;
    const ax1 = all.x1;
    const ay1 = all.y1;
    if (from !== null && rects.n > WHOLE_UNDER_CLIP) {
      const x0 = Math.max(ax0, from.x0);
      const y0 = Math.max(ay0, from.y0);
      const x1 = Math.min(ax1, from.x0 + from.canvas.width);
      const y1 = Math.min(ay1, from.y0 + from.canvas.height);
      if (x1 > x0 && y1 > y0) f.drawImage(from.canvas, x0 - from.x0, y0 - from.y0, x1 - x0, y1 - y0, x0 + at.ox, y0 + at.oy, x1 - x0, y1 - y0);
    } else if (from !== null) {
      for (let k = 0; k < rects.n * 4; k += 4) {
        const x0 = r[k] as number;
        const y0 = r[k + 1] as number;
        const w = (r[k + 2] as number) - x0;
        const h = (r[k + 3] as number) - y0;
        f.drawImage(from.canvas, x0 - from.x0, y0 - from.y0, w, h, x0 + at.ox, y0 + at.oy, w, h);
      }
    } else {
      f.fillStyle = this.draws.fill(list.background);
      for (let k = 0; k < rects.n * 4; k += 4) f.fillRect((r[k] as number) + at.ox, (r[k + 1] as number) + at.oy, (r[k + 2] as number) - (r[k] as number), (r[k + 3] as number) - (r[k + 1] as number));
    }
    const levels = list.levels;
    const box = drawn.box;
    const part = this.box;
    for (let n = Math.min(layersFrom, movingFrom); n < levels.length; n += 1) {
      const level = levels[n] as DrawList['levels'][number];
      if (n >= layersFrom) {
        for (const l of level.layers) {
          const lb = l.bounds;
          if (!inView(l) || !reaches(cells, lb.x0, lb.y0, lb.x1, lb.y1, kind)) continue;
          // Only the boxes the layer's ops reach: elsewhere its canvas is clear.
          const occ = occupancyOf(l);
          const hit = (k: number): boolean => (r[k] as number) < lb.x1 && lb.x0 < (r[k + 2] as number) && (r[k + 1] as number) < lb.y1 && lb.y0 < (r[k + 3] as number) && occupied(occ, r[k] as number, r[k + 1] as number, r[k + 2] as number, r[k + 3] as number);
          let within = 0;
          for (let k = 0; k < rects.n * 4; k += 4) if (hit(k)) within += 1;
          if (within === 0) continue;
          if (within > WHOLE_UNDER_CLIP) {
            part.x0 = ax0;
            part.y0 = ay0;
            part.x1 = ax1;
            part.y1 = ay1;
            this.draws.layerWithin(f, l, at, part);
            continue;
          }
          for (let k = 0; k < rects.n * 4; k += 4) {
            if (!hit(k)) continue;
            part.x0 = r[k] as number;
            part.y0 = r[k + 1] as number;
            part.x1 = r[k + 2] as number;
            part.y1 = r[k + 3] as number;
            this.draws.layerWithin(f, l, at, part);
          }
        }
      }
      if (n < movingFrom || n >= movingTo) continue;
      const first = drawn.starts[n] as number;
      this.drawOps(f, level.moving, at, (k) => {
        const b = (first + k) * 4;
        return reaches(cells, box[b] as number, box[b + 1] as number, box[b + 2] as number, box[b + 3] as number, kind);
      });
    }
    const tops = drawn.starts[levels.length] as number;
    for (let k = 0; top && k < list.top.length; k += 1) {
      const b = (tops + k) * 4;
      if (reaches(cells, box[b] as number, box[b + 1] as number, box[b + 2] as number, box[b + 3] as number, kind)) this.draws.op(f, list.top[k] as DrawOp, at);
    }
    f.restore?.();
  }

  /**
   * The kept buried pictures ({@link Under}) brought up to this frame where its cells marked 2 need
   * them: a cell is drawn again (from the low base) when its base, its low base or its buried pictures
   * changed there since it was drawn, and all of them when the frame's place or levels moved.
   */
  private underFor(list: DrawList, cells: Cells, base: Base, low: Base, lowest: number, last: number, inView: (l: DrawLayer) => boolean, at: Placement, drawn: DrawnOps): Base {
    const { fx0, fy0, fw, fh, gw, gh } = cells;
    const ops = (this.spareUnderOps ?? new DrawnOps()).fillBelow(list, last);
    this.spareUnderOps = null;
    let u = this.under;
    let whole = u === null || u.x0 !== fx0 || u.y0 !== fy0 || u.fw !== fw || u.fh !== fh || u.lowest !== lowest || u.last !== last || u.levels !== list.levels.length;
    const changed = this.underChanged;
    changed.clear();
    if (u !== null && !whole) {
      if (u.baseStamp !== base.stamp) {
        if (base.changes !== null && base.changes.from === u.baseStamp) for (const b of base.changes.boxes) changed.pushBounds(b);
        else whole = true;
      }
      if (u.lowStamp !== low.stamp) {
        if (low.changes !== null && low.changes.from === u.lowStamp) for (const b of low.changes.boxes) changed.pushBounds(b);
        else whole = true;
      }
      if (!whole && !changedBoxes(u.ops, ops, changed)) whole = true;
    }
    if (u === null || u.canvas.width !== fw || u.canvas.height !== fh || u.have.length < gw * gh) {
      const sf = this.surface(fw, fh, u);
      u = { ...sf, stamp: 0, x0: fx0, y0: fy0, background: list.background, drawn: [], changes: null, fw, fh, lowest, last, levels: list.levels.length, baseStamp: base.stamp, lowStamp: low.stamp, ops, have: new Uint8Array(gw * gh) };
      this.under = u;
      whole = true;
    } else {
      this.spareUnderOps = u.ops;
      u.x0 = fx0;
      u.y0 = fy0;
      u.fw = fw;
      u.fh = fh;
      u.lowest = lowest;
      u.last = last;
      u.levels = list.levels.length;
      u.baseStamp = base.stamp;
      u.lowStamp = low.stamp;
      u.ops = ops;
    }
    const have = u.have;
    if (whole) have.fill(0);
    else {
      const r = changed.xs;
      for (let k = 0; k < changed.n * 4; k += 4) {
        if (!cellRange(cells, r[k] as number, r[k + 1] as number, r[k + 2] as number, r[k + 3] as number)) continue;
        const cx0 = range[0] as number;
        const cx1 = range[2] as number;
        const cy1 = range[3] as number;
        for (let cy = range[1] as number; cy <= cy1; cy += 1) have.fill(0, cy * gw + cx0, cy * gw + cx1 + 1);
      }
    }
    // The cells this frame needs that it does not hold, marked 3 and drawn.
    const mark = cells.mark;
    let any = false;
    for (let cy = 0; cy < gh; cy += 1) {
      if (cells.rows[cy] === 0) continue;
      const end = cy * gw + (cells.hi[cy] as number);
      for (let k = cy * gw + (cells.lo[cy] as number); k <= end; k += 1) {
        if (mark[k] !== 2 || have[k] === 1) continue;
        mark[k] = 3;
        have[k] = 1;
        any = true;
      }
    }
    if (any) {
      this.cellsAgain(u.ctx, cells, 3, low, list, lowest + 1, lowest, inView, at, drawn, last, false);
      for (let cy = 0; cy < gh; cy += 1) {
        if (cells.rows[cy] === 0) continue;
        const end = cy * gw + (cells.hi[cy] as number);
        for (let k = cy * gw + (cells.lo[cy] as number); k <= end; k += 1) if (mark[k] === 3) mark[k] = 2;
      }
    }
    return u;
  }

  /**
   * The boxes where the layers drawn over the base's copy changed since the frame canvas was drawn:
   * a layer at a new version, within the box its kept canvas was patched in, or its old and new bounds;
   * null (draw it whole) when other layers are drawn, or in another order.
   */
  private aboveChanged(was: readonly Above[], now: readonly Above[]): Bounds[] | null {
    if (was.length !== now.length) return null;
    const out: Bounds[] = [];
    for (let k = 0; k < now.length; k += 1) {
      const a = was[k] as Above;
      const b = now[k] as Above;
      if (a.key !== b.key) return null;
      if (a.version === b.version) continue;
      const box = this.draws.patched(b.layer);
      if (box === null) out.push(a.bounds, b.bounds);
      else if (box.x1 > box.x0 && box.y1 > box.y0) out.push(box);
    }
    return out;
  }

  /** The ops over a box, in order (their bounds given or measured). */
  private over(f: IsoCtx, box: Bounds, ops: readonly DrawOp[], bounds: readonly Bounds[] | undefined, at: Placement): void {
    this.drawOps(f, ops, at, (k) => overlaps(bounds?.[k] ?? opBounds(ops[k] as DrawOp), box));
  }

  /**
   * A moving list's ops drawn in order, each run the backend draws as one (a creature's layered
   * picture) drawn so; with `hit`, only the ops it wants, a run when it wants any of it (under a clip
   * of the cells or the box asked, its other ops draw nothing more).
   */
  private drawOps(f: IsoCtx, ops: readonly DrawOp[], at: Placement, hit?: (k: number) => boolean): void {
    for (let k = 0; k < ops.length; ) {
      const n = this.draws.run(ops, k);
      let want = hit === undefined;
      for (let j = k; !want && j < k + n; j += 1) want = (hit as (k: number) => boolean)(j);
      if (want) {
        if (n === 1) this.draws.op(f, ops[k] as DrawOp, at);
        else this.draws.stack(f, ops, k, n, at);
      }
      k += n;
    }
  }

  /**
   * Draw ahead the base of a list not drawn yet (a held-back view's), then, with `frame`, a frame of
   * it (`frame` false: the base alone, for a list that will be handed again), at most `steps` steps
   * this frame: a layer of the base, or a picture (a run drawn as one), a mark, the base's copy or a
   * buried box of the frame. Each frame's drawing is finished there (drawn from into a pixel, `finish`: a canvas draws
   * what it records when first used), and the frame is begun in a frame after the base's last layers.
   * Whether it is all drawn, and the steps taken (in {@link readySteps}). The first frame that draws
   * most of its layers takes it as its base.
   */
  prepare(list: DrawList, steps: number, frame = true): boolean {
    this.readySteps = 0;
    let r = this.ready;
    if (r !== null && r.list !== list && r.at === r.layers.length && this.sameBase(r, list)) {
      // The same base for a list handed again: only its frame is drawn again (on the same canvas).
      r.list = list;
      if (r.frame !== null) this.spareFrame = r.frame.surface;
      if (r.drawing !== null) this.spareFrame = r.drawing.surface;
      r.frame = null;
      r.drawing = null;
      r.done = false;
    }
    if (r === null || r.list !== list) {
      if (r !== null) this.spare(r);
      const g = this.geometry(list);
      const s = this.surface(g.fw + 2 * MARGIN_PX, g.fh + 2 * MARGIN_PX, this.spareBase);
      this.spareBase = null;
      const base: Base = { ...s, stamp: 0, x0: g.fx0 - MARGIN_PX, y0: g.fy0 - MARGIN_PX, background: list.background, drawn: [], changes: null };
      s.ctx.globalAlpha = 1;
      s.ctx.fillStyle = this.draws.fill(list.background);
      s.ctx.fillRect(0, 0, s.canvas.width, s.canvas.height);
      r = { list, base, layers: g.baseLayers, loose: new Set(), at: 0, frame: null, drawing: null, done: false };
      this.ready = r;
    }
    if (r.done) return true;
    if (r.at < r.layers.length) {
      const c = r.base.ctx;
      const at: Placement = { ox: -r.base.x0, oy: -r.base.y0, zoom: 1 };
      const end = Math.min(r.layers.length, r.at + Math.max(1, steps));
      this.readySteps = end - r.at;
      for (; r.at < end; r.at += 1) {
        const l = r.layers[r.at] as DrawLayer;
        if (!this.draws.layer(c, l, at)) r.loose.add(l);
      }
      c.globalAlpha = 1;
      this.draws.finish(r.base.canvas);
      if (r.at < r.layers.length) return false;
      r.base.drawn = this.drawnOf(r.layers, r.loose);
      if (!frame) r.done = true;
      // The frame from it in frames of its own.
      return r.done;
    }
    if (!frame) {
      r.done = true;
      return true;
    }
    this.readySteps = this.frameAhead(r, list, Math.max(1, steps));
    return r.done;
  }

  /**
   * The frame of a base drawn ahead, `steps` steps of it this frame, going on where the frame before
   * stopped: the base's copy and the buried pictures' boxes from the background up (a step each), then
   * the pictures over every layer (a step a picture, or a run drawn as one), then the marks, in the
   * order {@link wholeFrame} draws them, so the frame comes out as one drawn whole. The steps taken.
   */
  private frameAhead(r: Ready, list: DrawList, steps: number): number {
    let p = r.drawing;
    if (p === null) {
      const g = this.geometry(list);
      if (g.boxes === null) {
        r.done = true;
        return 0;
      }
      const surface = this.surface(g.fw, g.fh, this.spareFrame);
      if (surface === this.spareFrame) this.spareFrame = null;
      p = { surface, g, begun: false, level: Math.max(0, g.last), op: 0, top: 0 };
      r.drawing = p;
    }
    const g = p.g;
    const f = p.surface.ctx;
    const levels = list.levels;
    const at: Placement = { ox: -g.fx0, oy: -g.fy0, zoom: 1 };
    f.globalAlpha = 1;
    let used = 0;
    if (!p.begun) {
      f.drawImage(r.base.canvas, g.fx0 - r.base.x0, g.fy0 - r.base.y0, g.fw, g.fh, 0, 0, g.fw, g.fh);
      for (const box of g.boxes as readonly Bounds[]) this.boxed(f, box, levels, g.last, null, list.background, g.inView, at);
      p.begun = true;
      used += 1 + (g.boxes as readonly Bounds[]).length;
    }
    while (used < steps && p.level < levels.length) {
      const moving = (levels[p.level] as DrawList['levels'][number]).moving;
      if (p.op >= moving.length) {
        p.level += 1;
        p.op = 0;
        continue;
      }
      const n = this.draws.run(moving, p.op);
      if (n === 1) this.draws.op(f, moving[p.op] as DrawOp, at);
      else this.draws.stack(f, moving, p.op, n, at);
      p.op += n;
      used += 1;
    }
    if (p.level >= levels.length) {
      for (; used < steps && p.top < list.top.length; p.top += 1, used += 1) this.draws.op(f, list.top[p.top] as DrawOp, at);
    }
    f.globalAlpha = 1;
    this.draws.finish(p.surface.canvas);
    if (p.level < levels.length || p.top < list.top.length) return used;
    r.frame = { surface: p.surface, shown: { fx0: g.fx0, fy0: g.fy0, fw: g.fw, fh: g.fh, stamp: r.base.stamp, split: g.split, last: g.last, above: [], drawn: new DrawnOps().fill(list) } };
    r.drawing = null;
    r.done = true;
    return used;
  }

  /** A view drawn ahead and not taken: its canvases kept for the next. */
  private spare(r: Ready): void {
    this.spareBase = { canvas: r.base.canvas, ctx: r.base.ctx };
    if (r.frame !== null) this.spareFrame = r.frame.surface;
    else if (r.drawing !== null) this.spareFrame = r.drawing.surface;
  }

  /** Whether a list's base is the one drawn ahead: the same layers at the same place. */
  private sameBase(r: Ready, list: DrawList): boolean {
    const g = this.geometry(list);
    if (list.background !== r.base.background || g.fx0 - MARGIN_PX !== r.base.x0 || g.fy0 - MARGIN_PX !== r.base.y0 || g.baseLayers.length !== r.layers.length) return false;
    return g.baseLayers.every((l, n) => idOf(l) === idOf(r.layers[n] as DrawLayer));
  }

  /** The base for a frame whose view is `fw × fh` world px from `(fx0, fy0)`: kept, brought up to its layers, drawn ahead, or drawn again. */
  private baseFor(fx0: number, fy0: number, fw: number, fh: number, background: number, layers: readonly DrawLayer[]): Base {
    const r = this.ready;
    if (r !== null && r.done && r.base.background === background && fx0 >= r.base.x0 && fy0 >= r.base.y0 && fx0 + fw <= r.base.x0 + r.base.canvas.width && fy0 + fh <= r.base.y0 + r.base.canvas.height) {
      // The base drawn ahead, when it holds most of this frame's layers: the rest are brought up to date as a kept base's are.
      const ids = new Set(r.base.drawn.map((d) => d.id));
      let shared = 0;
      for (const l of layers) if (ids.has(idOf(l))) shared += 1;
      if (2 * shared > layers.length) {
        this.ready = null;
        r.base.stamp = (this.base?.stamp ?? 0) + 1;
        if (this.base !== null) this.spareBase = { canvas: this.base.canvas, ctx: this.base.ctx };
        this.base = r.base;
        // With the frame drawn from it: the first frame draws again only where its pictures and its base changed since.
        if (r.frame !== null) {
          if (this.frame !== null) this.spareFrame = this.frame;
          this.frame = r.frame.surface;
          this.shown = { ...r.frame.shown, stamp: r.base.stamp };
        }
        this.update(r.base, layers);
        return r.base;
      }
    }
    let base = this.base;
    const fits = base !== null && base.background === background && fx0 >= base.x0 && fy0 >= base.y0 && fx0 + fw <= base.x0 + base.canvas.width && fy0 + fh <= base.y0 + base.canvas.height;
    if (base !== null && !fits && this.scroll(base, fx0, fy0, fw, fh, background, layers)) return base;
    if (base === null || !fits) {
      const s = this.surface(fw + 2 * MARGIN_PX, fh + 2 * MARGIN_PX, base);
      base = { ...s, stamp: (base?.stamp ?? 0) + 1, x0: fx0 - MARGIN_PX, y0: fy0 - MARGIN_PX, background, drawn: [], changes: null };
      this.base = base;
      this.whole(base, layers);
      return base;
    }
    this.update(base, layers);
    return base;
  }

  /** The low base for a frame's place, brought up to date as the base is (after it, so a layer patched is patched once). */
  private lowFor(fx0: number, fy0: number, fw: number, fh: number, background: number, layers: readonly DrawLayer[]): Base {
    let low = this.low;
    const fits = low !== null && low.background === background && fx0 >= low.x0 && fy0 >= low.y0 && fx0 + fw <= low.x0 + low.canvas.width && fy0 + fh <= low.y0 + low.canvas.height;
    if (low !== null && !fits && this.scroll(low, fx0, fy0, fw, fh, background, layers)) return low;
    if (low === null || !fits) {
      const s = this.surface(fw + 2 * MARGIN_PX, fh + 2 * MARGIN_PX, low);
      low = { ...s, stamp: 0, x0: fx0 - MARGIN_PX, y0: fy0 - MARGIN_PX, background, drawn: [], changes: null };
      this.low = low;
      this.whole(low, layers);
      return low;
    }
    this.update(low, layers);
    return low;
  }

  /**
   * A pan out of the base's canvas: when the canvas keeps its size and the new place keeps most of
   * it, the base is brought up to date where it lies, its pixels the new place shares moved on its
   * own canvas, and only the strips that came into it drawn, each from the background and every
   * layer over it, as a changed box is. False when it does not (drawn again whole).
   */
  private scroll(base: Base, fx0: number, fy0: number, fw: number, fh: number, background: number, layers: readonly DrawLayer[]): boolean {
    const w = base.canvas.width;
    const h = base.canvas.height;
    if (base.background !== background || w !== fw + 2 * MARGIN_PX || h !== fh + 2 * MARGIN_PX) return false;
    const nx0 = fx0 - MARGIN_PX;
    const ny0 = fy0 - MARGIN_PX;
    const ox0 = Math.max(base.x0, nx0);
    const oy0 = Math.max(base.y0, ny0);
    const ox1 = Math.min(base.x0 + w, nx0 + w);
    const oy1 = Math.min(base.y0 + h, ny0 + h);
    if (ox1 <= ox0 || oy1 <= oy0 || 2 * (ox1 - ox0) * (oy1 - oy0) < w * h) return false;
    this.update(base, layers);
    const c = base.ctx;
    c.globalAlpha = 1;
    // The base is opaque: its pixels drawn over themselves are moved as they are (a canvas drawn onto itself is drawn from a copy of itself).
    c.drawImage(base.canvas, ox0 - base.x0, oy0 - base.y0, ox1 - ox0, oy1 - oy0, ox0 - nx0, oy0 - ny0, ox1 - ox0, oy1 - oy0);
    base.x0 = nx0;
    base.y0 = ny0;
    const loose = new Set<DrawLayer>();
    const drawnLoose = new Set(base.drawn.filter((d) => !d.kept).map((d) => d.id));
    for (const l of layers) if (drawnLoose.has(`${idOf(l)} by its ops`)) loose.add(l);
    // The rows above or below what is kept, across the canvas, then the columns left or right of it, between those rows.
    const strips: Bounds[] = [];
    if (oy0 > ny0) strips.push({ x0: nx0, y0: ny0, x1: nx0 + w, y1: oy0 });
    if (oy1 < ny0 + h) strips.push({ x0: nx0, y0: oy1, x1: nx0 + w, y1: ny0 + h });
    if (ox0 > nx0) strips.push({ x0: nx0, y0: oy0, x1: ox0, y1: oy1 });
    if (ox1 < nx0 + w) strips.push({ x0: ox1, y0: oy0, x1: nx0 + w, y1: oy1 });
    for (const box of strips) for (const l of this.repaint(base, box, layers, true)) loose.add(l);
    base.drawn = this.drawnOf(layers, loose);
    base.changes = null;
    base.stamp += 1;
    return true;
  }

  private whole(base: Base, layers: readonly DrawLayer[]): void {
    const loose = this.repaint(base, { x0: base.x0, y0: base.y0, x1: base.x0 + base.canvas.width, y1: base.y0 + base.canvas.height }, layers, false);
    base.drawn = this.drawnOf(layers, loose);
    base.changes = null;
    base.stamp += 1;
  }

  /** The layers as drawn, those drawn op by op marked to be drawn again. */
  private drawnOf(layers: readonly DrawLayer[], loose: ReadonlySet<DrawLayer>): Drawn[] {
    return layers.map((l) => ({ id: loose.has(l) ? `${idOf(l)} by its ops` : idOf(l), key: l.key, version: l.version, kept: !loose.has(l), bounds: l.bounds }));
  }

  /**
   * The layers that changed since the base was drawn, drawn again in their boxes: those gone and
   * those new, when the layers both lists hold keep their order; else the base whole.
   */
  private update(base: Base, layers: readonly DrawLayer[]): void {
    // The same layers in the same order, each from its kept canvas at the version drawn: nothing to do (most frames), with nothing made.
    const drawn = base.drawn;
    if (drawn.length === layers.length) {
      let same = true;
      for (let n = 0; n < layers.length && same; n += 1) {
        const d = drawn[n] as Drawn;
        const l = layers[n] as DrawLayer;
        same = d.kept && d.key === l.key && d.version === l.version;
      }
      if (same) return;
    }
    const now = new Set(layers.map(idOf));
    const before = new Set(base.drawn.map((d) => d.id));
    const kept = base.drawn.filter((d) => now.has(d.id)).map((d) => d.id);
    if (kept.length === base.drawn.length && kept.length === layers.length) return;
    const keptNow = layers.filter((l) => before.has(idOf(l))).map(idOf);
    const changed: Bounds[] = [];
    // A layer drawn from its kept canvas whose new version keeps its bounds is patched: only the box its pixels changed within is drawn again.
    const byKey = new Map(base.drawn.map((d) => [d.key, d]));
    const patched = new Set<string>();
    for (const l of layers) {
      if (before.has(idOf(l))) continue;
      const was = byKey.get(l.key);
      const box = was !== undefined && was.kept && !now.has(was.id) ? this.draws.patched(l) : null;
      if (box === null) {
        changed.push(l.bounds);
        continue;
      }
      patched.add((was as Drawn).id);
      if (box.x1 > box.x0 && box.y1 > box.y0) changed.push(box);
    }
    for (const d of base.drawn) if (!now.has(d.id) && !patched.has(d.id)) changed.push(d.bounds);
    // Only the boxes on the canvas count: a layer coming into view past its edge changes none of its pixels.
    const onCanvas = changed.filter((b) => b.x1 > base.x0 && b.x0 < base.x0 + base.canvas.width && b.y1 > base.y0 && b.y0 < base.y0 + base.canvas.height);
    let area = 0;
    for (const b of onCanvas) area += (Math.min(b.x1, base.x0 + base.canvas.width) - Math.max(b.x0, base.x0)) * (Math.min(b.y1, base.y0 + base.canvas.height) - Math.max(b.y0, base.y0));
    if (onCanvas.length > MOST_CHANGES || area > MOST_CHANGED_AREA * base.canvas.width * base.canvas.height || kept.some((k, i) => keptNow[i] !== k)) {
      this.whole(base, layers);
      return;
    }
    const loose = new Set<DrawLayer>();
    const boxes: Bounds[] = [];
    for (const b of onCanvas) {
      // The box in whole world px, within the canvas.
      const box: Bounds = {
        x0: Math.max(base.x0, Math.floor(b.x0)),
        y0: Math.max(base.y0, Math.floor(b.y0)),
        x1: Math.min(base.x0 + base.canvas.width, Math.ceil(b.x1)),
        y1: Math.min(base.y0 + base.canvas.height, Math.ceil(b.y1)),
      };
      if (box.x1 <= box.x0 || box.y1 <= box.y0) continue;
      boxes.push(box);
      for (const l of this.repaint(base, box, layers, true)) loose.add(l);
    }
    base.drawn = this.drawnOf(layers, loose);
    base.changes = { from: base.stamp, boxes };
    base.stamp += 1;
  }

  /** The background and every layer over `box` (world px), within it; the layers it drew op by op. */
  private repaint(base: Base, box: Bounds, layers: readonly DrawLayer[], clip: boolean): Set<DrawLayer> {
    const c = base.ctx;
    const x = box.x0 - base.x0;
    const y = box.y0 - base.y0;
    const w = box.x1 - box.x0;
    const h = box.y1 - box.y0;
    c.save?.();
    if (clip) {
      c.beginPath?.();
      c.rect?.(x, y, w, h);
      c.clip?.();
    }
    c.globalAlpha = 1;
    c.fillStyle = this.draws.fill(base.background);
    c.fillRect(x, y, w, h);
    const at: Placement = { ox: -base.x0, oy: -base.y0, zoom: 1 };
    const loose = new Set<DrawLayer>();
    for (const layer of layers) if (overlaps(layer.bounds, box) && !this.draws.layer(c, layer, at)) loose.add(layer);
    c.restore?.();
    return loose;
  }
}
