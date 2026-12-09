/**
 * The canvas backend: a draw list onto a Canvas 2D context in the browser
 * (`01-architecture/graphical-mode.md` § Draw lists and backends; 23 § Graphical mode ›
 * Performance).
 *
 * Each static layer is drawn once at zoom 1 into an offscreen canvas and kept until its version
 * moves; a frame blits the kept canvases, scaled by the list's whole-number zoom with no
 * smoothing, then draws the moving ops (the standing static pictures drawn again among them) and
 * the top ops straight onto the context. At a zoom above 1 the frame is drawn so at zoom 1 into a
 * canvas of the view and blitted once, its static base kept from frame to frame
 * ({@link FrameComposer}).
 * After a turn or a lighting step every layer is new: at most `ISO_LAYER_REDRAWS_PER_FRAME` are
 * drawn into canvases in one frame, and the rest are drawn straight onto the context that frame,
 * so the picture is whole every frame and the cache fills over the next few.
 *
 * Sprites come from the atlas's page canvases; a tinted or mirrored frame from a {@link TintCache}.
 * A frame's accent and glow layers are drawn over it as the op says (`SpriteOp.light`).
 * Diamonds and lines are filled as runs of whole pixels, as the raster backend draws them.
 */

import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import { ISO_LAYER_REDRAWS_PER_FRAME } from '../constants';
import type { Palette, Rgb } from '../palette';
import type { FrameRef, SpriteAtlas } from '../sprites/atlas';
import { TintCache } from '../sprites/tint';
import { FrameComposer } from './backend-composite';
import { diamondInterior, linePixels } from './backend-raster';
import { boundsOf, type Bounds, type DrawLayer, type DrawList, type DrawOp, inDiamond, opBounds, sameOp } from './draw-list';

const sameBounds = (a: Bounds, b: Bounds): boolean => a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;

/**
 * The parts of `CanvasRenderingContext2D` the backend uses beyond the platform's {@link Ctx2D}:
 * the opacity and the clip to the map rect. A context without them (a test's mock) draws unclipped
 * and opaque.
 */
export interface IsoCtx extends Ctx2D {
  globalAlpha?: number;
  save?(): void;
  restore?(): void;
  beginPath?(): void;
  rect?(x: number, y: number, w: number, h: number): void;
  clip?(): void;
}

/** Where the ops of one call land: world px `(x, y)` at `(ox + x × zoom, oy + y × zoom)`. */
interface Placement {
  readonly ox: number;
  readonly oy: number;
  readonly zoom: number;
}

/** A layer drawn into a canvas, at the version it was drawn at, with the ops it was drawn from. */
interface KeptLayer {
  readonly version: number;
  readonly canvas: CanvasLike;
  readonly x0: number;
  readonly y0: number;
  readonly ops: readonly DrawOp[];
  readonly bounds: Bounds;
}

/** Layer canvases kept, least recently used first out. */
const CANVASES_KEPT = 512;

export class CanvasBackend {
  private readonly tints: TintCache;
  private readonly kept = new Map<string, KeptLayer>();
  /** Layers drawn into canvases this frame. */
  private redraws = 0;
  private readonly hex = new Map<Rgb, string>();
  /** The frame at zoom 1; null draws every op scaled onto the context and every kept layer whole (the reference of the composer and the patches). */
  private readonly composer: FrameComposer | null;

  constructor(private readonly atlas: SpriteAtlas, private readonly factory: CanvasFactory, private readonly palette: Palette, options: { readonly compose?: boolean } = {}) {
    this.tints = new TintCache(factory);
    this.composer =
      options.compose === false
        ? null
        : new FrameComposer(factory, {
            layer: (ctx, layer, at) => this.layer(ctx, layer, at),
            patched: (layer) => this.patched(layer),
            op: (ctx, op, at) => this.op(ctx, op, at),
            fill: (c) => this.color(c),
          });
  }

  /** Draw a list into the rect of `ctx` whose top left is `(x, y)`, device px. */
  draw(ctx: IsoCtx, list: DrawList, x: number, y: number): void {
    this.redraws = 0;
    // A held view's layers built this frame, drawn into canvases now: the frame that shows the view blits them.
    for (const layer of list.pending ?? []) this.keep(layer);
    if (this.composer !== null && list.zoom > 1) {
      this.composer.draw(ctx, list, x, y);
      return;
    }
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(x, y, list.viewW, list.viewH);
    ctx.clip?.();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = this.color(list.background);
    ctx.fillRect(x, y, list.viewW, list.viewH);
    const at: Placement = { ox: x + list.originX, oy: y + list.originY, zoom: list.zoom };
    const view = { x0: (x - at.ox) / at.zoom, y0: (y - at.oy) / at.zoom, x1: (x + list.viewW - at.ox) / at.zoom, y1: (y + list.viewH - at.oy) / at.zoom };
    for (const level of list.levels) {
      for (const layer of level.layers) {
        const b = layer.bounds;
        if (b.x1 <= view.x0 || b.x0 >= view.x1 || b.y1 <= view.y0 || b.y0 >= view.y1 || layer.ops.length === 0) continue;
        this.layer(ctx, layer, at);
      }
      for (const op of level.moving) this.op(ctx, op, at);
    }
    for (const op of list.top) this.op(ctx, op, at);
    ctx.restore?.();
  }

  /** A static layer: its kept canvas, drawn again when its version moved and the frame's redraws allow; false when drawn op by op. */
  private layer(ctx: IsoCtx, layer: DrawLayer, at: Placement): boolean {
    let kept = this.kept.get(layer.key);
    if (kept === undefined || kept.version !== layer.version) {
      if (this.redraws >= ISO_LAYER_REDRAWS_PER_FRAME) {
        for (const op of layer.ops) this.op(ctx, op, at);
        return false;
      }
      this.redraws += 1;
      kept = this.redrawn(kept, layer);
    }
    this.store(layer.key, kept);
    const w = kept.canvas.width;
    const h = kept.canvas.height;
    ctx.drawImage(kept.canvas, 0, 0, w, h, at.ox + kept.x0 * at.zoom, at.oy + kept.y0 * at.zoom, w * at.zoom, h * at.zoom);
    return true;
  }

  /** A layer's canvas brought up to its version: patched when it keeps its bounds, else drawn again. */
  private redrawn(kept: KeptLayer | undefined, layer: DrawLayer): KeptLayer {
    return kept !== undefined && this.composer !== null && sameBounds(kept.bounds, layer.bounds) ? this.patch(kept, layer).kept : this.render(layer);
  }

  /**
   * A kept layer brought up to its new version by a patch, now, while the frame's redraws allow:
   * the box (world px) its pixels changed within, empty when none did; null when it was not patched
   * (no canvas kept for it, other bounds, already at the version, or the redraws spent).
   */
  private patched(layer: DrawLayer): Bounds | null {
    const kept = this.kept.get(layer.key);
    if (kept === undefined || kept.version === layer.version || !sameBounds(kept.bounds, layer.bounds) || this.redraws >= ISO_LAYER_REDRAWS_PER_FRAME) return null;
    this.redraws += 1;
    const { kept: next, box } = this.patch(kept, layer);
    this.store(layer.key, next);
    return box;
  }

  /** Keep a layer's canvas, least recently used first out. */
  private store(key: string, kept: KeptLayer): void {
    this.kept.delete(key);
    this.kept.set(key, kept);
    if (this.kept.size > CANVASES_KEPT) {
      const oldest = this.kept.keys().next();
      if (oldest.done !== true) this.kept.delete(oldest.value);
    }
  }

  /**
   * A layer drawn into its kept canvas, not onto the frame, and its drawing finished there (a one-pixel
   * read): a canvas records what is drawn on it and draws it when first used, which would put the
   * work of every layer of a held view into the frame that shows it.
   */
  private keep(layer: DrawLayer): void {
    if (layer.ops.length === 0) return;
    const kept = this.kept.get(layer.key);
    if (kept !== undefined && kept.version === layer.version) return;
    const next = this.redrawn(kept, layer);
    this.store(layer.key, next);
    const c = next.canvas.getContext('2d');
    if (typeof c?.getImageData === 'function') c.getImageData(0, 0, 1, 1);
  }

  /** A layer's ops drawn at zoom 1 into a canvas of its bounds. */
  private render(layer: DrawLayer): KeptLayer {
    const b = layer.bounds;
    const canvas = this.factory(Math.max(1, b.x1 - b.x0), Math.max(1, b.y1 - b.y0));
    const ctx = canvas.getContext('2d') as IsoCtx | null;
    if (ctx === null) throw new Error('iso canvas: no 2d context');
    ctx.imageSmoothingEnabled = false;
    const at: Placement = { ox: -b.x0, oy: -b.y0, zoom: 1 };
    for (const op of layer.ops) this.op(ctx, op, at);
    ctx.globalAlpha = 1;
    return { version: layer.version, canvas, x0: b.x0, y0: b.y0, ops: layer.ops, bounds: b };
  }

  /**
   * A kept layer brought up to a new version of it with the same bounds: past the ops both start
   * and end with, the box the others cover is cleared and every op over it drawn again, within it,
   * in order: the pixels a whole drawing gives (an item moved draws a few tiles again, not its chunk).
   */
  private patch(kept: KeptLayer, layer: DrawLayer): { readonly kept: KeptLayer; readonly box: Bounds } {
    const a = kept.ops;
    const b = layer.ops;
    let p = 0;
    while (p < a.length && p < b.length && sameOp(a[p] as DrawOp, b[p] as DrawOp)) p += 1;
    let q = 0;
    while (q < a.length - p && q < b.length - p && sameOp(a[a.length - 1 - q] as DrawOp, b[b.length - 1 - q] as DrawOp)) q += 1;
    const next: KeptLayer = { ...kept, version: layer.version, ops: b };
    if (p === a.length && p === b.length) return { kept: next, box: { x0: 0, y0: 0, x1: 0, y1: 0 } };
    const changed = [...a.slice(p, a.length - q), ...b.slice(p, b.length - q)];
    const c = boundsOf(changed);
    const box = { x0: Math.floor(c.x0), y0: Math.floor(c.y0), x1: Math.ceil(c.x1), y1: Math.ceil(c.y1) };
    const ctx = kept.canvas.getContext('2d') as IsoCtx | null;
    if (ctx === null) throw new Error('iso canvas: no 2d context');
    const at: Placement = { ox: -kept.x0, oy: -kept.y0, zoom: 1 };
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(box.x0 - kept.x0, box.y0 - kept.y0, box.x1 - box.x0, box.y1 - box.y0);
    ctx.clip?.();
    ctx.globalAlpha = 1;
    ctx.clearRect(box.x0 - kept.x0, box.y0 - kept.y0, box.x1 - box.x0, box.y1 - box.y0);
    for (const op of b) {
      const o = opBounds(op);
      if (o.x0 < box.x1 && box.x0 < o.x1 && o.y0 < box.y1 && box.y0 < o.y1) this.op(ctx, op, at);
    }
    ctx.restore?.();
    return { kept: next, box };
  }

  private color(c: Rgb): string {
    let s = this.hex.get(c);
    if (s === undefined) {
      s = this.palette.hex(c);
      this.hex.set(c, s);
    }
    return s;
  }

  /** One layer of a sprite at world px `(x, y)`: its packed cut at its place in the frame, from its page, or tinted (or mirrored) from the tint cache. */
  private spriteLayer(ctx: IsoCtx, f: FrameRef, x: number, y: number, tint: Rgb | null, at: Placement, rim: Rgb | null = null, clip?: Bounds): void {
    const { w, h } = f.cut;
    if (w === 0 || h === 0) return;
    const z = at.zoom;
    const left = x - f.anchor.x + f.cut.x;
    const top = y - f.anchor.y + f.cut.y;
    // The cut's part within the clip (a static picture drawn again over a moving one), in cut px.
    const i0 = clip === undefined ? 0 : Math.max(0, clip.x0 - left);
    const i1 = clip === undefined ? w : Math.min(w, clip.x1 - left);
    const j0 = clip === undefined ? 0 : Math.max(0, clip.y0 - top);
    const j1 = clip === undefined ? h : Math.min(h, clip.y1 - top);
    if (i1 <= i0 || j1 <= j0) return;
    const dx = at.ox + (left + i0) * z;
    const dy = at.oy + (top + j0) * z;
    if (tint === null && rim === null && !f.flip) {
      const page = this.atlas.canvases()[f.page];
      ctx.drawImage(page, f.x + i0, f.y + j0, i1 - i0, j1 - j0, dx, dy, (i1 - i0) * z, (j1 - j0) * z);
    } else {
      const tinted = this.tints.canvas(this.atlas.tintSource(f), tint ?? 0xffffff, rim);
      ctx.drawImage(tinted, i0, j0, i1 - i0, j1 - j0, dx, dy, (i1 - i0) * z, (j1 - j0) * z);
    }
  }

  /** One op, at whole pixels. */
  op(ctx: IsoCtx, op: DrawOp, at: Placement): void {
    const z = at.zoom;
    ctx.globalAlpha = op.alpha;
    switch (op.kind) {
      case 'sprite': {
        // The frame tinted; with the light step, its accent lit only by it and its glow as it is, else both tinted too.
        const f = op.frame;
        this.spriteLayer(ctx, f, op.x, op.y, op.tint, at, op.rim ?? null, op.clip);
        if (f.accent !== undefined) this.spriteLayer(ctx, f.accent, op.x, op.y, op.light === undefined ? op.tint : op.light, at, null, op.clip);
        if (f.glow !== undefined) this.spriteLayer(ctx, f.glow, op.x, op.y, op.light === undefined ? op.tint : null, at, null, op.clip);
        break;
      }
      case 'diamond': {
        ctx.fillStyle = this.color(op.color);
        const x0 = Math.floor(op.x - op.w / 2);
        const y0 = Math.floor(op.y - op.h / 2);
        for (let wy = y0; wy <= y0 + op.h; wy += 1) {
          // The row's run inside the diamond, or its two outline pixels (world px may be negative, so no sentinel number).
          let run: number | null = null;
          for (let wx = x0; wx <= x0 + op.w + 1; wx += 1) {
            const inside = wx <= x0 + op.w && inDiamond(wx, wy, op.x, op.y, op.w, op.h) && (op.fill || !diamondInterior(wx, wy, op));
            if (inside && run === null) run = wx;
            if (!inside && run !== null) {
              ctx.fillRect(at.ox + run * z, at.oy + wy * z, (wx - run) * z, z);
              run = null;
            }
          }
        }
        break;
      }
      case 'line':
        ctx.fillStyle = this.color(op.color);
        linePixels(op.x0, op.y0, op.x1, op.y1, op.dash, (wx, wy) => ctx.fillRect(at.ox + wx * z, at.oy + wy * z, z, z));
        break;
    }
    ctx.globalAlpha = 1;
  }
}
