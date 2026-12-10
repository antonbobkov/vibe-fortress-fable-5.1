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
  /** The world px of the canvas's top left. */
  x0: number;
  y0: number;
  background: number;
  drawn: readonly Drawn[];
}

const idOf = (l: DrawLayer): string => `${l.key}@${l.version}`;

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

export class FrameComposer {
  private base: Base | null = null;
  private frame: Surface | null = null;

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

  /** Draw a list into the rect of `ctx` whose top left is `(x, y)`, device px. */
  draw(ctx: IsoCtx, list: DrawList, x: number, y: number): void {
    const z = list.zoom;
    const ox = x + list.originX;
    const oy = y + list.originY;
    const view: Bounds = { x0: (x - ox) / z, y0: (y - oy) / z, x1: (x + list.viewW - ox) / z, y1: (y + list.viewH - oy) / z };
    const inView = (l: DrawLayer): boolean => {
      const b = l.bounds;
      return !(b.x1 <= view.x0 || b.x0 >= view.x1 || b.y1 <= view.y0 || b.y0 >= view.y1 || l.ops.length === 0);
    };
    const fx0 = Math.floor(view.x0);
    const fy0 = Math.floor(view.y0);
    const fw = Math.ceil(view.x1) - fx0;
    const fh = Math.ceil(view.y1) - fy0;
    const levels = list.levels;
    // The last level with a layer in view: the moving pictures below it are buried.
    let last = -1;
    for (let n = 0; n < levels.length; n += 1) if ((levels[n] as DrawList['levels'][number]).layers.some(inView)) last = n;
    const boxes = this.buriedBoxes(levels, last, fw * fh);

    // The base's layers: every level's when the buried pictures are drawn again in boxes, else every level's up to and with the first that has moving pictures.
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
    const base = this.baseFor(fx0, fy0, fw, fh, list.background, baseLayers);

    const frame = this.surface(fw, fh, this.frame);
    this.frame = frame;
    const f = frame.ctx;
    f.globalAlpha = 1;
    f.drawImage(base.canvas, fx0 - base.x0, fy0 - base.y0, fw, fh, 0, 0, fw, fh);
    const at: Placement = { ox: -fx0, oy: -fy0, zoom: 1 };
    if (boxes !== null) {
      for (const box of boxes) this.buried(f, box, levels, last, list.background, inView, at);
      for (let n = Math.max(0, last); n < levels.length; n += 1) for (const op of (levels[n] as DrawList['levels'][number]).moving) this.draws.op(f, op, at);
    } else {
      for (let n = split; n < levels.length; n += 1) {
        const level = levels[n] as DrawList['levels'][number];
        if (n > split) for (const l of level.layers) if (inView(l)) this.draws.layer(f, l, at);
        for (const op of level.moving) this.draws.op(f, op, at);
      }
    }
    for (const op of list.top) this.draws.op(f, op, at);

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

  /** A box of buried moving pictures drawn again in the frame from the background up: every layer and buried picture over it, in order, within it. */
  private buried(f: IsoCtx, box: Bounds, levels: DrawList['levels'], last: number, background: number, inView: (l: DrawLayer) => boolean, at: Placement): void {
    f.save?.();
    f.beginPath?.();
    f.rect?.(box.x0 + at.ox, box.y0 + at.oy, box.x1 - box.x0, box.y1 - box.y0);
    f.clip?.();
    f.globalAlpha = 1;
    f.fillStyle = this.draws.fill(background);
    f.fillRect(box.x0 + at.ox, box.y0 + at.oy, box.x1 - box.x0, box.y1 - box.y0);
    for (let n = 0; n <= last; n += 1) {
      const level = levels[n] as DrawList['levels'][number];
      for (const l of level.layers) if (inView(l) && overlaps(l.bounds, box)) this.draws.layer(f, l, at);
      if (n < last) for (const op of level.moving) if (overlaps(opBounds(op), box)) this.draws.op(f, op, at);
    }
    f.restore?.();
  }

  /** The base for a frame whose view is `fw × fh` world px from `(fx0, fy0)`: kept, brought up to its layers, or drawn again. */
  private baseFor(fx0: number, fy0: number, fw: number, fh: number, background: number, layers: readonly DrawLayer[]): Base {
    let base = this.base;
    const fits = base !== null && base.background === background && fx0 >= base.x0 && fy0 >= base.y0 && fx0 + fw <= base.x0 + base.canvas.width && fy0 + fh <= base.y0 + base.canvas.height;
    if (base === null || !fits) {
      const s = this.surface(fw + 2 * MARGIN_PX, fh + 2 * MARGIN_PX, base);
      base = { ...s, x0: fx0 - MARGIN_PX, y0: fy0 - MARGIN_PX, background, drawn: [] };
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
    for (const b of changed) {
      // The box in whole world px, within the canvas.
      const box: Bounds = {
        x0: Math.max(base.x0, Math.floor(b.x0)),
        y0: Math.max(base.y0, Math.floor(b.y0)),
        x1: Math.min(base.x0 + base.canvas.width, Math.ceil(b.x1)),
        y1: Math.min(base.y0 + base.canvas.height, Math.ceil(b.y1)),
      };
      if (box.x1 > box.x0 && box.y1 > box.y0) for (const l of this.repaint(base, box, layers, true)) loose.add(l);
    }
    base.drawn = this.drawnOf(layers, loose);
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
