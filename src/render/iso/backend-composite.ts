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
 *   view that leaves the canvas, or many changes at once, draws it again whole; a layer patched to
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
 *   again only the `CELL` px cells the changed pictures' boxes reach (and the base's and the layers'
 *   over it that changed), each picture that reaches them once under one clip of them all, the base
 *   and the layers box by box: pictures moving all over the view draw again only round themselves.
 */

import type { CanvasFactory, CanvasLike } from '@platform/canvas';
import type { IsoCtx } from './backend-canvas';
import { type Bounds, type DrawLayer, type DrawList, type DrawOp, opBounds } from './draw-list';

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
  /** A colour as a canvas fill style. */
  fill(color: number): string;
}

/** World px the base reaches past the view on each side, so a small pan keeps it. */
const MARGIN_PX = 64;

/** More changed layers than this in one frame draw the base again whole. */
const MOST_CHANGES = 12;

/** More buried moving pictures than this in a frame, or boxes of them over more than a quarter of it, draw the levels above the first with moving pictures onto the frame. */
const MOST_BURIED = 64;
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

/** One layer as drawn into the base: its id (its key and version), and whether from its kept canvas. */
interface Drawn {
  readonly id: string;
  readonly key: string;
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

const idOf = (l: DrawLayer): string => `${l.key}@${l.version}`;

/** A moving picture (or a top op) as a frame drew it: the level it was drawn at (-1: the top ops) and a hash of what it draws. */
interface Drawn1 {
  readonly op: DrawOp;
  readonly level: number;
  readonly hash: number;
}

/** A layer drawn over the base's copy each frame (above the base's levels): its key, its id and its bounds. */
interface Above {
  readonly key: string;
  readonly id: string;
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
  readonly drawn: readonly Drawn1[];
}

/** More changed moving pictures than this, or cells of their boxes (with the base's changed boxes) over more than half the frame, draw the frame again whole. */
const MOST_REDRAWN = 4096;
const MOST_REDRAWN_AREA = 1 / 2;

const NONE = -0x5bd1e995;

/** A hash of what an op draws, at its level (equal ops hash alike). */
function hashOf(op: DrawOp, level: number): number {
  let h = level * 31 + (op.kind === 'sprite' ? 1 : op.kind === 'diamond' ? 2 : op.kind === 'line' ? 3 : 4);
  const mix = (v: number | null | undefined): void => {
    h = (Math.imul(h, 0x01000193) ^ (v === null || v === undefined ? NONE : Math.round(v * 64))) | 0;
  };
  mix(op.alpha);
  switch (op.kind) {
    case 'sprite':
      mix(op.frame.id);
      mix(op.frame.page);
      mix(op.x);
      mix(op.y);
      mix(op.tint);
      mix(op.light);
      mix(op.rim);
      if (op.clip !== undefined) {
        mix(op.clip.x0);
        mix(op.clip.y0);
        mix(op.clip.x1);
        mix(op.clip.y1);
      }
      break;
    case 'diamond':
      mix(op.x);
      mix(op.y);
      mix(op.w);
      mix(op.h);
      mix(op.color);
      mix(op.fill ? 1 : 0);
      break;
    case 'line':
      mix(op.x0);
      mix(op.y0);
      mix(op.x1);
      mix(op.y1);
      mix(op.color);
      mix(op.dash);
      break;
    case 'silhouette':
      for (const f of op.frames) mix(f.id);
      mix(op.x);
      mix(op.y);
      mix(op.color);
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
      return a.x === o.x && a.y === o.y && a.w === o.w && a.h === o.h && a.color === o.color && a.fill === o.fill;
    }
    case 'line': {
      const o = b as typeof a;
      return a.x0 === o.x0 && a.y0 === o.y0 && a.x1 === o.x1 && a.y1 === o.y1 && a.color === o.color && a.dash === o.dash;
    }
    case 'silhouette': {
      const o = b as typeof a;
      return a.x === o.x && a.y === o.y && a.color === o.color && a.frames.length === o.frames.length && a.frames.every((f, i) => f === o.frames[i]) && sameDraw(a.mask, o.mask);
    }
  }
}

/** An op's box in whole world px. */
function wholeBox(op: DrawOp): Bounds {
  const b = opBounds(op);
  return { x0: Math.floor(b.x0), y0: Math.floor(b.y0), x1: Math.ceil(b.x1), y1: Math.ceil(b.y1) };
}

/**
 * The boxes where a frame's moving pictures differ from those the frame canvas holds: the boxes of
 * the pictures drawn in only one of the two, and of a picture drawn in both whose place in the order
 * moved against those before it (each pixel outside the boxes is then drawn by the same pictures in
 * the same order); null (draw it whole) when there are more than `MOST_REDRAWN`.
 */
function changedBoxes(was: readonly Drawn1[], now: readonly Drawn1[]): Bounds[] | null {
  // Each hash's indices in `was`, in order: the first, and each one's next of its hash.
  const head = new Map<number, number>();
  const next = new Int32Array(was.length);
  for (let n = was.length - 1; n >= 0; n -= 1) {
    const h = (was[n] as Drawn1).hash;
    next[n] = head.get(h) ?? -1;
    head.set(h, n);
  }
  const used = new Uint8Array(was.length);
  const boxes: Bounds[] = [];
  let last = -1;
  for (const d of now) {
    // The earliest unused picture of `was` that draws the same at the same level.
    let match = -1;
    for (let n = head.get(d.hash) ?? -1; n >= 0; n = next[n] as number) {
      if (used[n] === 1) continue;
      const w = was[n] as Drawn1;
      if (w.level === d.level && sameDraw(w.op, d.op)) {
        match = n;
        break;
      }
    }
    if (match >= 0) used[match] = 1;
    // New, or drawn before a picture it was drawn after: its box is drawn again, in the new order (its old place drew the same pixels).
    if (match < 0 || match < last) {
      boxes.push(wholeBox(d.op));
      if (boxes.length > MOST_REDRAWN) return null;
      continue;
    }
    last = match;
  }
  for (let n = 0; n < was.length; n += 1) {
    if (used[n] === 1) continue;
    boxes.push(wholeBox((was[n] as Drawn1).op));
    if (boxes.length > MOST_REDRAWN) return null;
  }
  return boxes;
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
}

/** The cells a box (world px) reaches, as `[cx0, cy0, cx1, cy1]` inclusive; null when it reaches none. */
function cellRange(c: Cells, b: Bounds): readonly [number, number, number, number] | null {
  const x0 = Math.max(c.fx0, b.x0);
  const y0 = Math.max(c.fy0, b.y0);
  const x1 = Math.min(c.fx0 + c.fw, b.x1);
  const y1 = Math.min(c.fy0 + c.fh, b.y1);
  if (x1 <= x0 || y1 <= y0) return null;
  return [Math.floor((x0 - c.fx0) / CELL), Math.floor((y0 - c.fy0) / CELL), Math.ceil((x1 - c.fx0) / CELL) - 1, Math.ceil((y1 - c.fy0) / CELL) - 1];
}

/** The cells of a frame `fw × fh` from `(fx0, fy0)` that boxes reach; null when they cover more than `MOST_REDRAWN_AREA` of it. */
function dirtyCells(boxes: readonly Bounds[], fx0: number, fy0: number, fw: number, fh: number): Cells | null {
  const gw = Math.ceil(fw / CELL);
  const gh = Math.ceil(fh / CELL);
  const c: Cells = { fx0, fy0, fw, fh, gw, gh, mark: new Uint8Array(gw * gh) };
  let covered = 0;
  for (const b of boxes) {
    const r = cellRange(c, b);
    if (r === null) continue;
    for (let cy = r[1]; cy <= r[3]; cy += 1) {
      for (let cx = r[0]; cx <= r[2]; cx += 1) {
        const k = cy * gw + cx;
        if (c.mark[k] !== 0) continue;
        c.mark[k] = 1;
        covered += Math.min(CELL, fw - cx * CELL) * Math.min(CELL, fh - cy * CELL);
      }
    }
  }
  return covered > fw * fh * MOST_REDRAWN_AREA ? null : c;
}

/** The marked cells that a box reaches marked `to` (a buried picture's box: 2). */
function markWithin(c: Cells, b: Bounds, to: number): void {
  const r = cellRange(c, b);
  if (r === null) return;
  for (let cy = r[1]; cy <= r[3]; cy += 1) for (let cx = r[0]; cx <= r[2]; cx += 1) if (c.mark[cy * c.gw + cx] !== 0) c.mark[cy * c.gw + cx] = to;
}

/** Whether a box (world px) reaches a cell marked `kind`. */
function reaches(c: Cells, b: Bounds, kind: number): boolean {
  const r = cellRange(c, b);
  if (r === null) return false;
  for (let cy = r[1]; cy <= r[3]; cy += 1) for (let cx = r[0]; cx <= r[2]; cx += 1) if (c.mark[cy * c.gw + cx] === kind) return true;
  return false;
}

/** The cells marked `kind` as boxes (world px, within the frame): each row's runs, a run joined to the one below it when they span the same columns. */
function cellBoxes(c: Cells, kind: number): Bounds[] {
  const out: Bounds[] = [];
  // The boxes still open, by their run's first and last column.
  let open = new Map<number, { x0: number; x1: number; cy0: number }>();
  const close = (o: { x0: number; x1: number; cy0: number }, cy1: number): void => {
    out.push({ x0: c.fx0 + o.x0 * CELL, y0: c.fy0 + o.cy0 * CELL, x1: c.fx0 + Math.min(c.fw, (o.x1 + 1) * CELL), y1: c.fy0 + Math.min(c.fh, cy1 * CELL) });
  };
  for (let cy = 0; cy <= c.gh; cy += 1) {
    const next = new Map<number, { x0: number; x1: number; cy0: number }>();
    for (let cx = 0; cy < c.gh && cx < c.gw; cx += 1) {
      if (c.mark[cy * c.gw + cx] !== kind) continue;
      const x0 = cx;
      while (cx + 1 < c.gw && c.mark[cy * c.gw + cx + 1] === kind) cx += 1;
      const key = x0 * 65536 + cx;
      const was = open.get(key);
      if (was !== undefined) open.delete(key);
      next.set(key, was ?? { x0, x1: cx, cy0: cy });
    }
    for (const o of open.values()) close(o, cy);
    open = next;
  }
  return out;
}

/** A list's moving pictures and top ops as a frame draws them, with their levels and hashes. */
function drawnOf1(list: DrawList): Drawn1[] {
  const drawn: Drawn1[] = [];
  for (let n = 0; n < list.levels.length; n += 1) for (const op of (list.levels[n] as DrawList['levels'][number]).moving) drawn.push({ op, level: n, hash: hashOf(op, n) });
  for (const op of list.top) drawn.push({ op, level: -1, hash: hashOf(op, -1) });
  return drawn;
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/** A base drawn ahead for a list, a few layers a frame, from the background up. */
interface Ready {
  /** The list it is drawn for: a list handed again for the same base (the same layers at the same place) takes its place. */
  list: DrawList;
  readonly base: Base;
  readonly layers: readonly DrawLayer[];
  readonly loose: Set<DrawLayer>;
  at: number;
  /** The frame drawn whole from it, once it is drawn (in the frame after its last layers), and what it drew; null while it is not. */
  frame: { readonly surface: Surface; readonly shown: Shown } | null;
  /** Whether nothing is left to draw ahead (a list whose base stops below a level, as with many buried pictures, has no frame drawn ahead). */
  done: boolean;
}

export class FrameComposer {
  private base: Base | null = null;
  /** The base of a view not drawn yet (`DrawList.next`), drawn ahead; taken as the base by the first frame that draws most of its layers. */
  private ready: Ready | null = null;
  private frame: Surface | null = null;
  /** The canvases a base and a frame drawn ahead gave way to (or one drawn ahead and not taken), drawn over again for the next view drawn ahead. */
  private spareBase: Surface | null = null;
  private spareFrame: Surface | null = null;
  /** What the frame canvas holds, when it was drawn whole from the base with every layer in it: to draw again only where its moving pictures changed. */
  private shown: Shown | null = null;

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
    const boxes = this.buriedBoxes(levels, last, fw * fh);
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

  /** Draw a list into the rect of `ctx` whose top left is `(x, y)`, device px. */
  draw(ctx: IsoCtx, list: DrawList, x: number, y: number): void {
    const z = list.zoom;
    const ox = x + list.originX;
    const oy = y + list.originY;
    const { fx0, fy0, fw, fh, inView, last, boxes, split, baseLayers } = this.geometry(list);
    const levels = list.levels;
    const base = this.baseFor(fx0, fy0, fw, fh, list.background, baseLayers);

    const frame = this.surface(fw, fh, this.frame);
    const fresh = frame !== this.frame;
    this.frame = frame;
    const f = frame.ctx;
    f.globalAlpha = 1;
    const at: Placement = { ox: -fx0, oy: -fy0, zoom: 1 };
    const drawn = drawnOf1(list);
    const above: Above[] = [];
    for (let n = split + 1; n < levels.length; n += 1) for (const l of (levels[n] as DrawList['levels'][number]).layers) if (inView(l)) above.push({ key: l.key, id: idOf(l), bounds: l.bounds, layer: l });
    // The frame canvas as the last frame left it, when that frame was drawn at this place, from this base or from the base before its
    // last change, the same way: only the cells where the moving pictures, the base or a layer over it changed are drawn again.
    const was = this.shown;
    const baseBoxes = was === null ? null : was.stamp === base.stamp ? [] : base.changes !== null && base.changes.from === was.stamp ? base.changes.boxes : null;
    let cells: Cells | null = null;
    if (!fresh && was !== null && baseBoxes !== null && was.fx0 === fx0 && was.fy0 === fy0 && was.fw === fw && was.fh === fh && was.split === split && was.last === last) {
      const moved = changedBoxes(was.drawn, drawn);
      const layers = moved === null ? null : this.aboveChanged(was.above, above);
      if (moved !== null && layers !== null) cells = dirtyCells([...moved, ...baseBoxes, ...layers], fx0, fy0, fw, fh);
    }
    if (cells !== null) {
      const bounds = levels.map((v) => v.moving.map(opBounds));
      if (boxes !== null) {
        // A cell a buried picture reaches is drawn from the background up; the others are copied from the base and the pictures over every layer drawn over them.
        for (const b of boxes) markWithin(cells, b, 2);
        this.cellsAgain(f, cells, 1, base, list, levels.length, Math.max(0, last), inView, at, bounds);
        this.cellsAgain(f, cells, 2, null, list, 0, 0, inView, at, bounds);
      } else this.cellsAgain(f, cells, 1, base, list, split + 1, split, inView, at, bounds);
    } else if (boxes !== null) this.wholeFrame(f, base, list, fx0, fy0, fw, fh, boxes, last, inView);
    else {
      f.drawImage(base.canvas, fx0 - base.x0, fy0 - base.y0, fw, fh, 0, 0, fw, fh);
      for (let n = split; n < levels.length; n += 1) {
        const level = levels[n] as DrawList['levels'][number];
        if (n > split) for (const l of level.layers) if (inView(l)) this.draws.layer(f, l, at);
        for (const op of level.moving) this.draws.op(f, op, at);
      }
      for (const op of list.top) this.draws.op(f, op, at);
    }
    this.shown = { fx0, fy0, fw, fh, stamp: base.stamp, split, last, above, drawn };

    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(x, y, list.viewW, list.viewH);
    ctx.clip?.();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    // The rect filled first, as the backend drawing op by op does: the map's own pixels before any other, whatever the blit covers.
    ctx.fillStyle = this.draws.fill(list.background);
    ctx.fillRect(x, y, list.viewW, list.viewH);
    ctx.drawImage(frame.canvas, 0, 0, fw, fh, ox + fx0 * z, oy + fy0 * z, fw * z, fh * z);
    ctx.restore?.();
  }

  /** A frame drawn whole over a copy of a base that holds every level's layers: the buried pictures' boxes from the background up, then the pictures over every layer and the top ops. */
  private wholeFrame(f: IsoCtx, base: Base, list: DrawList, fx0: number, fy0: number, fw: number, fh: number, boxes: readonly Bounds[], last: number, inView: (l: DrawLayer) => boolean): void {
    const levels = list.levels;
    const at: Placement = { ox: -fx0, oy: -fy0, zoom: 1 };
    f.globalAlpha = 1;
    f.drawImage(base.canvas, fx0 - base.x0, fy0 - base.y0, fw, fh, 0, 0, fw, fh);
    for (const box of boxes) this.boxed(f, box, levels, last, null, list.background, inView, at);
    for (let n = Math.max(0, last); n < levels.length; n += 1) for (const op of (levels[n] as DrawList['levels'][number]).moving) this.draws.op(f, op, at);
    for (const op of list.top) this.draws.op(f, op, at);
  }

  /**
   * The boxes (whole world px) of the moving pictures of the levels below `last`, overlapping ones
   * joined; none when there are none; null when there are more than `MOST_BURIED` or their boxes
   * cover more than `MOST_BURIED_AREA` of a frame of `area` px.
   */
  private buriedBoxes(levels: DrawList['levels'], last: number, area: number): Bounds[] | null {
    let count = 0;
    for (let n = 0; n < last; n += 1) count += (levels[n] as DrawList['levels'][number]).moving.length;
    if (count > MOST_BURIED) return null;
    let boxes: Bounds[] = [];
    for (let n = 0; n < last; n += 1) {
      for (const op of (levels[n] as DrawList['levels'][number]).moving) {
        const b = opBounds(op);
        boxes.push({ x0: Math.floor(b.x0), y0: Math.floor(b.y0), x1: Math.ceil(b.x1), y1: Math.ceil(b.y1) });
      }
    }
    // Joined until no two overlap.
    for (let joined = true; joined; ) {
      joined = false;
      const out: Bounds[] = [];
      for (const b of boxes) {
        const k = out.findIndex((o) => overlaps(o, b));
        if (k < 0) {
          out.push(b);
          continue;
        }
        const o = out[k] as Bounds;
        out[k] = { x0: Math.min(o.x0, b.x0), y0: Math.min(o.y0, b.y0), x1: Math.max(o.x1, b.x1), y1: Math.max(o.y1, b.y1) };
        joined = true;
      }
      boxes = out;
    }
    let covered = 0;
    for (const b of boxes) covered += (b.x1 - b.x0) * (b.y1 - b.y0);
    return covered > area * MOST_BURIED_AREA ? null : boxes;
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
    if (top !== null) this.over(f, box, top, undefined, at);
    f.restore?.();
  }

  /**
   * The frame's cells marked `kind` drawn again, within them, under one clip of them all (a picture
   * over several is drawn once): the base's pixels copied (`from`), or the background filled (null);
   * then, level by level, the layers in view of the levels from `layersFrom` and the moving pictures
   * of the levels from `movingFrom` that reach those cells, in order; then the top ops that do.
   */
  private cellsAgain(f: IsoCtx, cells: Cells, kind: number, from: Base | null, list: DrawList, layersFrom: number, movingFrom: number, inView: (l: DrawLayer) => boolean, at: Placement, bounds: readonly (readonly Bounds[])[]): void {
    const rects = cellBoxes(cells, kind);
    if (rects.length === 0) return;
    f.save?.();
    f.beginPath?.();
    for (const r of rects) f.rect?.(r.x0 + at.ox, r.y0 + at.oy, r.x1 - r.x0, r.y1 - r.y0);
    f.clip?.();
    f.globalAlpha = 1;
    // The base and the layers drawn box by box, each the part of its canvas within the box, when the boxes are few;
    // a canvas drawn whole under the clip costs about as much as `WHOLE_UNDER_CLIP` boxes drawn.
    if (from !== null && rects.length > WHOLE_UNDER_CLIP) f.drawImage(from.canvas, 0, 0, from.canvas.width, from.canvas.height, from.x0 + at.ox, from.y0 + at.oy, from.canvas.width, from.canvas.height);
    else if (from !== null) for (const r of rects) f.drawImage(from.canvas, r.x0 - from.x0, r.y0 - from.y0, r.x1 - r.x0, r.y1 - r.y0, r.x0 + at.ox, r.y0 + at.oy, r.x1 - r.x0, r.y1 - r.y0);
    else {
      f.fillStyle = this.draws.fill(list.background);
      for (const r of rects) f.fillRect(r.x0 + at.ox, r.y0 + at.oy, r.x1 - r.x0, r.y1 - r.y0);
    }
    const levels = list.levels;
    for (let n = Math.min(layersFrom, movingFrom); n < levels.length; n += 1) {
      const level = levels[n] as DrawList['levels'][number];
      if (n >= layersFrom) {
        for (const l of level.layers) {
          if (!inView(l) || !reaches(cells, l.bounds, kind)) continue;
          const within = rects.filter((r) => overlaps(r, l.bounds));
          if (within.length > WHOLE_UNDER_CLIP) this.draws.layer(f, l, at);
          else for (const r of within) this.draws.layerWithin(f, l, at, r);
        }
      }
      if (n < movingFrom) continue;
      const b = bounds[n] as readonly Bounds[];
      for (let k = 0; k < level.moving.length; k += 1) if (reaches(cells, b[k] as Bounds, kind)) this.draws.op(f, level.moving[k] as DrawOp, at);
    }
    for (const op of list.top) if (reaches(cells, opBounds(op), kind)) this.draws.op(f, op, at);
    f.restore?.();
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
      if (a.id === b.id) continue;
      const box = this.draws.patched(b.layer);
      if (box === null) out.push(a.bounds, b.bounds);
      else if (box.x1 > box.x0 && box.y1 > box.y0) out.push(box);
    }
    return out;
  }

  /** The ops over a box, in order (their bounds given or measured). */
  private over(f: IsoCtx, box: Bounds, ops: readonly DrawOp[], bounds: readonly Bounds[] | undefined, at: Placement): void {
    for (let k = 0; k < ops.length; k += 1) {
      const op = ops[k] as DrawOp;
      if (overlaps(bounds?.[k] ?? opBounds(op), box)) this.draws.op(f, op, at);
    }
  }

  /**
   * Draw ahead, `layers` of them a frame, the base of a list not drawn yet (a held-back view's), each
   * frame's drawing finished there (a one-pixel read: a canvas draws what it records when first used):
   * whether it is drawn whole. The first frame that draws most of its layers takes it as its base.
   */
  prepare(list: DrawList, layers: number): boolean {
    let r = this.ready;
    if (r !== null && r.list !== list && r.at === r.layers.length && this.sameBase(r, list)) {
      // The same base for a list handed again: only its frame is drawn again (on the same canvas).
      r.list = list;
      if (r.frame !== null) this.spareFrame = r.frame.surface;
      r.frame = null;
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
      r = { list, base, layers: g.baseLayers, loose: new Set(), at: 0, frame: null, done: false };
      this.ready = r;
    }
    if (r.done) return true;
    if (r.at < r.layers.length) {
      const c = r.base.ctx;
      const at: Placement = { ox: -r.base.x0, oy: -r.base.y0, zoom: 1 };
      const end = Math.min(r.layers.length, r.at + layers);
      for (; r.at < end; r.at += 1) {
        const l = r.layers[r.at] as DrawLayer;
        if (!this.draws.layer(c, l, at)) r.loose.add(l);
      }
      c.globalAlpha = 1;
      if (typeof c.getImageData === 'function') c.getImageData(0, 0, 1, 1);
      if (r.at < r.layers.length) return false;
      r.base.drawn = this.drawnOf(r.layers, r.loose);
      // The frame from it in a frame of its own.
      return false;
    }
    const g = this.geometry(list);
    if (g.boxes !== null) {
      const s = this.surface(g.fw, g.fh, r.frame?.surface ?? this.spareFrame);
      if (s === this.spareFrame) this.spareFrame = null;
      this.wholeFrame(s.ctx, r.base, list, g.fx0, g.fy0, g.fw, g.fh, g.boxes, g.last, g.inView);
      if (typeof s.ctx.getImageData === 'function') s.ctx.getImageData(0, 0, 1, 1);
      r.frame = { surface: s, shown: { fx0: g.fx0, fy0: g.fy0, fw: g.fw, fh: g.fh, stamp: r.base.stamp, split: g.split, last: g.last, above: [], drawn: drawnOf1(list) } };
    }
    r.done = true;
    return true;
  }

  /** A view drawn ahead and not taken: its canvases kept for the next. */
  private spare(r: Ready): void {
    this.spareBase = { canvas: r.base.canvas, ctx: r.base.ctx };
    if (r.frame !== null) this.spareFrame = r.frame.surface;
  }

  /** Whether a base drawn ahead whole is a list's. */
  readyFor(list: DrawList): boolean {
    const r = this.ready;
    return r !== null && r.at === r.layers.length && this.sameBase(r, list);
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

  private whole(base: Base, layers: readonly DrawLayer[]): void {
    const loose = this.repaint(base, { x0: base.x0, y0: base.y0, x1: base.x0 + base.canvas.width, y1: base.y0 + base.canvas.height }, layers, false);
    base.drawn = this.drawnOf(layers, loose);
    base.changes = null;
    base.stamp += 1;
  }

  /** The layers as drawn, those drawn op by op marked to be drawn again. */
  private drawnOf(layers: readonly DrawLayer[], loose: ReadonlySet<DrawLayer>): Drawn[] {
    return layers.map((l) => ({ id: loose.has(l) ? `${idOf(l)} by its ops` : idOf(l), key: l.key, kept: !loose.has(l), bounds: l.bounds }));
  }

  /**
   * The layers that changed since the base was drawn, drawn again in their boxes: those gone and
   * those new, when the layers both lists hold keep their order; else the base whole.
   */
  private update(base: Base, layers: readonly DrawLayer[]): void {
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
    if (changed.length > MOST_CHANGES || kept.some((k, i) => keptNow[i] !== k)) {
      this.whole(base, layers);
      return;
    }
    const loose = new Set<DrawLayer>();
    const boxes: Bounds[] = [];
    for (const b of changed) {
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
