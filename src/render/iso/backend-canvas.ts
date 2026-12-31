/**
 * The canvas backend: a draw list onto a Canvas 2D context in the browser
 * (`01-architecture/graphical-mode.md` § Draw lists and backends; 23 § Graphical mode ›
 * Performance).
 *
 * Each static layer is drawn once at zoom 1 into an offscreen canvas and kept until its version
 * moves; a frame blits the kept canvases, scaled by the list's whole-number zoom with no
 * smoothing, then draws the moving ops (the standing static pictures drawn again among them) and
 * the top ops straight onto the context. At every zoom the frame is drawn so at zoom 1 into a
 * canvas of the view and blitted once, its static base kept from frame to frame
 * ({@link FrameComposer}); a backend with no composer (`compose: false`, the reference) draws every
 * op onto the context. With the composer, a run of a creature's layers is drawn from a canvas of
 * them together (T-1115).
 * A layer whose version moved is drawn into its canvas in the frame it is listed (the renderer
 * bounds how many change in one frame); a held view's layers, listed as `pending`, are drawn into
 * canvases over the frames the view is held, `ISO_LAYER_DRAW_OPS_PER_FRAME` ops a frame (with the
 * game's clock, as many as the frames before drew in `ISO_HELD_DRAW_MS`, and in `ISO_HELD_BUILD_MS`
 * more once the view's layers are built), and the renderer holds
 * the view until they are all drawn ({@link CanvasBackend.behind}). A settled frame's layers built
 * ahead (`ahead`: the views a level up and down) are drawn into canvases in settled frames with
 * nothing else of layers to draw, as many ops as the frames before drew in `ISO_AHEAD_DRAW_MS`,
 * while they fit within `ISO_AHEAD_CANVAS_SHARE` of the kept bytes; when the view they are for is
 * handed over (`next`), those not drawn yet are drawn first, as a held view's are. The kept canvases
 * hold at most `ISO_LAYER_CANVAS_BYTES`, the least recently used let go first.
 *
 * Sprites come from the atlas's page canvases; a tinted or mirrored frame from a {@link TintCache}.
 * While the light passes from one to another (`DrawList.over`), the view is drawn in both, each by a
 * composer of its own, and the second frame laid over the first at the passage's share.
 * A frame's accent and glow layers are drawn over it as the op says (`SpriteOp.light`).
 * Diamonds and lines are filled as runs of whole pixels, as the raster backend draws them; a shaded
 * diamond (a lit floor's light) is blitted from a kept canvas of its pixels.
 */

import type { CanvasFactory, CanvasLike, Ctx2D } from '@platform/canvas';
import { ISO_AHEAD_CANVAS_SHARE, ISO_AHEAD_DRAW_MS, ISO_FLASH_GAIN, ISO_HELD_BUILD_MS, ISO_HELD_DRAW_MS, ISO_LAYER_CANVAS_BYTES, ISO_LAYER_DRAW_OPS_MIN, ISO_LAYER_DRAW_OPS_PER_FRAME, ISO_PASSING_CANVAS_SHARE, ISO_READY_DRAW_MS, ISO_READY_STEPS_MAX, ISO_READY_STEPS_MIN, ISO_READY_STEPS_PER_FRAME, ISO_READY_TINTS_PER_FRAME, ISO_TINT_MADE_OPS } from '../constants';
import type { Palette, Rgb } from '../palette';
import type { FrameRef, SpriteAtlas } from '../sprites/atlas';
import { TINT_CANVAS_LEFT, TintCache } from '../sprites/tint';
import { FrameComposer } from './backend-composite';
import { diamondInterior, linePixels } from './backend-raster';
import { flashMask } from './draw-list';
import { boundsOf, type Bounds, type DiamondOp, type DrawLayer, type DrawList, type DrawOp, inDiamond, opBounds, sameOp, type Shade, shadeAlpha, type SilhouetteOp } from './draw-list';
import { SILHOUETTE_ALPHA, silhouetteKey, silhouettePixels } from './silhouette';
import { CanvasPages, ORIGIN_SKIP, type PageSpot } from './canvas-pages';
import { SilhouetteSheet } from './silhouette-sheet';
import { TintSheet } from './tint-sheet';
import { pixelSwitch } from './look-switch';
import { RunJoins, type RunNode } from './run-joins';

/** Where a silhouette's pixels lie: its canvas and its top left there. */
interface SheetSpot {
  readonly canvas: CanvasLike;
  readonly x: number;
  readonly y: number;
}

/** The shaded diamonds' canvases kept at most (made when the tint sheet has no room); past it they are all let go and made again as drawn. */
const SHADE_CANVASES = 2048;
/** The shaded diamonds' ids on the tint sheet kept at most; past it they are all let go, and a diamond asked again is written under a new one. */
const SHADE_IDS = 8192;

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

/** A held view's layer being drawn into its canvas over frames: the ops drawn so far. */
interface Drawing {
  readonly layer: DrawLayer;
  canvas: CanvasLike | null;
  next: number;
}

/** A held-back view's list being made ready ({@link CanvasBackend.readyNext}), and the same view in the light being passed to, made ready after it. */
interface Readying {
  readonly list: DrawList;
  readonly ops: readonly DrawOp[];
  at: number;
  readonly frame: boolean;
  level: number;
  op: number;
  readonly then: Readying | null;
}

/** A canvas's bytes. */
const bytesOf = (c: CanvasLike): number => c.width * c.height * 4;

/** The step the scratch canvas's size is rounded up to, px. */
const SCRATCH_STEP = 8;
/** The side of a page the runs are drawn on, px, and the pages kept. */
const STACK_PAGE_PX = 512;
const STACK_PAGES = 3;
/** The layers built ahead kept waiting to be drawn, at most: the first handed let go first. */
const AHEAD_KEPT = 1024;

/**
 * A creature's layered picture drawn as one (T-1115): the pictures kept side by side on a few shared
 * pages (`canvas-pages.ts`; the least recently drawn let go past `STACKS_KEPT`, and all of a page's
 * when it is filled again), and the most made in one frame (the rest drawn as one on a scratch
 * canvas, kept by none), so a view that shows many new ones at once spreads them over its frames.
 */
const STACKS_KEPT = 1024;
const STACKS_MADE_PER_FRAME = 24;

/** A run of a creature's layers drawn as one: its canvas, its place there (null: the scratch canvas), its top left there, and where that lies from the run's anchor, world px. */
interface Stack {
  readonly canvas: CanvasLike;
  readonly spot: PageSpot | null;
  readonly sx: number;
  readonly sy: number;
  readonly dx: number;
  readonly dy: number;
  readonly w: number;
  readonly h: number;
}

/** Whether `b` is drawn with `a` as one picture: both whole sprites at full opacity with their anchor at the same place. */
const stacks = (a: DrawOp, b: DrawOp): boolean => a.kind === 'sprite' && b.kind === 'sprite' && a.alpha === 1 && b.alpha === 1 && a.clip === undefined && b.clip === undefined && a.x === b.x && a.y === b.y;

export class CanvasBackend {
  private readonly tints: TintCache;
  private readonly kept = new Map<string, KeptLayer>();
  /** A held view's layers handed over as pending and not yet drawn into their canvases, the first handed first. */
  private readonly drawing = new Map<string, Drawing>();
  /** The layers built ahead not yet drawn into their canvases, the first handed first: drawn in settled frames. */
  private readonly aheadDrawing = new Map<string, Drawing>();
  /**
   * The held-back view's list (`DrawList.next`), made ready over the frames after its layers are drawn:
   * its pictures' tinted frames (`at`); handed the last time (`frame`), its runs' pictures (from
   * `level`'s op `op`); then its base, and with `frame` a frame of it ahead.
   */
  private readying: Readying | null = null;
  /** The ms of the frame for what is made ready when it is only the light the view is about to pass to (`DrawList.toward`); null, a held view's. */
  private easeMs: number | null = null;
  /** What a step of making a held-back view ready has taken on the clock, ms, over the frames before (null before the first). */
  private readyMsPerStep: number | null = null;
  /** The bytes of the kept layers' canvases, and the most they may come to. */
  private keptBytes = 0;
  private readonly cap: number;
  /** The cap now: ISO_PASSING_CANVAS_SHARE times it while a view is drawn in two lights, so neither's layers push out the other's. */
  private keptCap: number;
  private readonly hex = new Map<Rgb, string>();
  /**
   * Silhouettes' pixels on shared page canvases, by what they are drawn from and their colour (a
   * creature moving at 4× makes a few dozen a frame, and a canvas made for each costs more than all
   * their pixels put at once).
   */
  private readonly sheet: SilhouetteSheet;
  /** The tinted frames, on shared pages; the tint cache's canvases hold only those with no room there. */
  private readonly tintSheet: TintSheet;
  /** Each silhouette op's pixels and key, worked out once: a creature standing still lists the same op frame after frame. */
  private readonly silhouetteOps = new WeakMap<SilhouetteOp, { readonly s: ReturnType<typeof silhouettePixels>; readonly key: string }>();
  /** The frame at zoom 1; null draws every op scaled onto the context and every kept layer whole (the reference of the composer and the patches). */
  private composer: FrameComposer | null;
  /** The light the composer's frames are drawn in, and while the light passes, the composer of the same view in the light passed to, which becomes the first once it is there. */
  private composerLight: number | undefined;
  private overComposer: { readonly composer: FrameComposer; readonly light: number | undefined } | null = null;
  /** The runs of each moving list (how many ops from each are drawn as one; 0 within a run), and the runs' canvases, the least recently drawn first. */
  private readonly runs = new WeakMap<readonly DrawOp[], Uint16Array>();
  private readonly stacks = new Map<string, Stack>();
  /** Which frames of a run may be drawn as one: those whose pixels come out as drawn one by one. */
  private readonly joins: RunJoins;
  /** Each moving list's runs' keys, by the run's first op. */
  private readonly runKeys = new WeakMap<readonly DrawOp[], string[]>();
  private readonly stackPages: CanvasPages;
  private stacksMade = 0;
  /** The canvas a run past the frame's share is drawn on as one and blitted from, kept by none (grown to the largest run asked). */
  private scratchStack: { readonly canvas: CanvasLike; readonly ctx: Ctx2D } | null = null;
  /** The shaded diamonds' canvases, by what they draw, made only when the tint sheet has no room ({@link CanvasBackend.shaded}). */
  private readonly shades = new Map<string, CanvasLike>();
  /** The ids of the shaded diamonds on the tint sheet, by what they draw: below zero, each new one the next lower, none used twice. */
  private readonly shadeIds = new Map<string, number>();
  private lastShadeId = 0;
  /** The canvas the reference path draws a view in the light passed to on, to lay it over the other whole. */
  private overCanvas: CanvasLike | null = null;
  /** The canvas the reference path cuts a flash frame's outdoor pictures into (`flashDrawn`). */
  private flashCut: CanvasLike | null = null;
  /** The pixel {@link finish} draws a canvas into. */
  private finishCanvas: CanvasLike | null = null;
  /** The game's clock, ms; null counts the held view's ops alone (the tests). */
  private readonly clock: (() => number) | null;
  /** What drawing an op of a held view's layers has taken on the clock, ms, over the frames before (null before the first). */
  private msPerOp: number | null = null;

  constructor(
    private readonly atlas: SpriteAtlas,
    private readonly factory: CanvasFactory,
    private readonly palette: Palette,
    options: { readonly compose?: boolean; readonly keptBytes?: number; readonly clock?: () => number } = {},
  ) {
    this.tints = new TintCache(factory);
    this.sheet = new SilhouetteSheet(factory);
    this.tintSheet = new TintSheet(factory);
    this.stackPages = new CanvasPages(factory, STACK_PAGE_PX, STACK_PAGES);
    this.joins = new RunJoins(atlas);
    this.clock = options.clock ?? null;
    this.cap = options.keptBytes ?? ISO_LAYER_CANVAS_BYTES;
    this.keptCap = this.cap;
    this.composer = options.compose === false ? null : this.newComposer();
  }

  private newComposer(): FrameComposer {
    return new FrameComposer(this.factory, {
      layer: (ctx, layer, at) => this.layer(ctx, layer, at),
      layerWithin: (ctx, layer, at, box) => this.layerWithin(ctx, layer, at, box),
      patched: (layer) => this.patched(layer),
      op: (ctx, op, at) => this.op(ctx, op, at),
      run: (ops, k) => this.runAt(ops, k),
      stack: (ctx, ops, k, n, at) => this.stack(ctx, ops, k, n, at),
      fill: (c) => this.color(c),
      finish: (canvas) => this.finish(canvas),
    });
  }

  /** The composer of the light passed to (a new one when the light is another). */
  private overOf(light: number | undefined): FrameComposer {
    if (this.overComposer === null || this.overComposer.light !== light) this.overComposer = { composer: this.newComposer(), light };
    return this.overComposer.composer;
  }

  /** The composer of a list drawn alone or under another: the one kept for its light when that light has been passed to, its frame drawn already. */
  private mainOf(composer: FrameComposer, list: DrawList): FrameComposer {
    let main = composer;
    if (this.overComposer !== null && list.light !== this.composerLight && list.light === this.overComposer.light) {
      main = this.overComposer.composer;
      this.composer = main;
      this.overComposer = null;
    }
    this.composerLight = list.light;
    // Its canvases let go once no light is passed to.
    if (list.over === undefined && list.toward === undefined && list.next === undefined && this.readying === null) this.overComposer = null;
    return main;
  }

  /**
   * The drawing recorded on a canvas carried out now, in the frame that budgeted it (Chromium carries
   * out a canvas's recorded drawing when it is first drawn from): the canvas drawn from into a pixel
   * of a canvas of its own. A read of a pixel did it before, but on a GPU's canvas a read waits for
   * the GPU's whole queue, hundreds of ms a frame, and the held view's drawing, paced by the clock,
   * then drew its least a frame: seconds to a level change.
   */
  private finish(canvas: CanvasLike): void {
    let scratch = this.finishCanvas;
    if (scratch === null) {
      scratch = this.factory(1, 1);
      this.finishCanvas = scratch;
    }
    const c = scratch.getContext('2d') as IsoCtx | null;
    if (c === null) throw new Error('iso canvas: no 2d context');
    c.globalAlpha = 1;
    c.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1);
  }

  /**
   * Whether layers handed over as pending are not all drawn into their canvases yet: the renderer
   * holds the view they are for until they are (`IsoFrame.behind`).
   */
  get behind(): boolean {
    return this.drawing.size > 0 || this.readying !== null;
  }

  /** Draw a list into the rect of `ctx` whose top left is `(x, y)`, device px. */
  draw(ctx: IsoCtx, list: DrawList, x: number, y: number): void {
    this.stacksMade = 0;
    // The silhouettes the frame lists, those not kept written to their pages and put on them at once; and the runs not kept, the
    // frame's share, drawn on theirs: a page drawn from between draws on it waits for them each time.
    this.sheet.nextFrame();
    this.tintSheet.nextFrame();
    this.stackPages.nextFrame();
    // The tinted frames of the moving pictures and the marks not held, written to their pages and put on them at once, before anything draws from them.
    this.warmMoving(list);
    if (list.over !== undefined) this.warmMoving(list.over.list);
    this.tintSheet.flush();
    this.warmRuns(list);
    if (list.over !== undefined) this.warmRuns(list.over.list);
    this.sheet.flush();
    // The tinted frames of the layers being built, made in the frames they are built over.
    this.easeMs = list.toward === undefined ? null : (list.towardMs ?? ISO_AHEAD_DRAW_MS);
    const cap = list.over === undefined && list.toward === undefined ? this.cap : this.cap * ISO_PASSING_CANVAS_SHARE;
    if (cap !== this.keptCap) {
      this.keptCap = cap;
      this.trim(null);
    }
    const warm = list.warm;
    if (warm !== undefined) for (let n = 0; n < warm.length; n += 1) this.warm(warm[n] as DrawOp);
    this.tintSheet.flush();
    // A held view's layers, drawn into canvases over the frames it is held, ISO_LAYER_DRAW_OPS_PER_FRAME ops a frame: the frame that shows the view blits them.
    for (const layer of list.pending ?? []) {
      if (layer.ops.length === 0) continue;
      this.drawing.delete(layer.key);
      this.aheadDrawing.delete(layer.key);
      this.drawing.set(layer.key, { layer, canvas: null, next: 0 });
    }
    const ahead = list.ahead;
    if (ahead !== undefined) {
      for (let n = 0; n < ahead.length; n += 1) {
        const layer = ahead[n] as DrawLayer;
        if (layer.ops.length === 0 || this.drawing.has(layer.key) || this.kept.get(layer.key)?.version === layer.version) continue;
        this.aheadDrawing.delete(layer.key);
        this.aheadDrawing.set(layer.key, { layer, canvas: null, next: 0 });
      }
      // The oldest let go past AHEAD_KEPT (left for want of room, for views the camera has moved away from).
      for (const key of this.aheadDrawing.keys()) {
        if (this.aheadDrawing.size <= AHEAD_KEPT) break;
        this.aheadDrawing.delete(key);
      }
    }
    // The frame that hands over the held-back view's list (its moving pass made it) draws none of the held work.
    // A list handed again for the base made ready makes the few tinted frames it lacks ahead too, and its frame is drawn ahead.
    if (list.next !== undefined) {
      const making = (l: DrawList, then: Readying | null): Readying => ({ list: l, ops: [...l.levels.flatMap((v) => v.moving), ...l.top], at: 0, frame: list.nextShows === true, level: 0, op: 0, then });
      const over = list.next.over?.list;
      this.readying = making(list.next, over === undefined ? null : making(over, null));
      // Its layers built ahead and not drawn yet are drawn first, over the frames after, as a held view's.
      if (this.aheadDrawing.size > 0) {
        for (const level of over === undefined ? list.next.levels : [...list.next.levels, ...over.levels]) {
          for (const layer of level.layers) {
            const d = this.aheadDrawing.get(layer.key);
            if (d === undefined) continue;
            this.aheadDrawing.delete(layer.key);
            if (d.layer.version === layer.version && !this.drawing.has(layer.key)) this.drawing.set(layer.key, d);
          }
        }
      }
    }
    else if (this.drawing.size > 0) this.drawHeld(list.pending !== undefined);
    else if (this.readying !== null) this.readyNext();
    else if (ahead !== undefined && this.aheadDrawing.size > 0) this.drawAhead();
    const over = list.over;
    if (this.composer !== null) {
      const main = this.mainOf(this.composer, list);
      main.draw(ctx, list, x, y, over === undefined ? null : { composer: this.overOf(over.list.light), list: over.list, share: over.share });
      return;
    }
    this.reference(ctx, list, x, y);
    if (over !== undefined) {
      // The same view in the light being passed to, drawn whole on a canvas of its own and laid over the rect.
      let canvas = this.overCanvas;
      if (canvas === null || canvas.width !== list.viewW || canvas.height !== list.viewH) {
        canvas = this.factory(list.viewW, list.viewH);
        this.overCanvas = canvas;
      }
      const c = canvas.getContext('2d') as IsoCtx | null;
      if (c === null) throw new Error('iso canvas: no 2d context');
      this.reference(c, over.list, 0, 0);
      ctx.globalAlpha = over.share;
      ctx.drawImage(canvas, 0, 0, list.viewW, list.viewH, x, y, list.viewW, list.viewH);
      ctx.globalAlpha = 1;
    }
    if (list.flash !== undefined && list.flash.length > 0) this.flashDrawn(ctx, list, x, y);
  }

  /** The tinted frames a list's moving pictures and marks draw, written to their pages if they are not held. */
  private warmMoving(list: DrawList): void {
    for (const level of list.levels) {
      const moving = level.moving;
      for (let n = 0; n < moving.length; n += 1) this.warmTints(moving[n] as DrawOp);
    }
    for (let n = 0; n < list.top.length; n += 1) this.warmTints(list.top[n] as DrawOp);
  }

  /** A list's silhouettes, and its runs' pictures as many as the frame makes, put on their pages. */
  private warmRuns(list: DrawList): void {
    for (const level of list.levels) {
      const moving = level.moving;
      for (let n = 0; n < moving.length; ) {
        const op = moving[n] as DrawOp;
        if (op.kind === 'silhouette') this.silhouetteCanvas(op);
        const run = this.composer === null ? 1 : this.runAt(moving, n);
        if (run > 1) this.keptStack(moving, n, run);
        n += run;
      }
    }
  }

  /** A list drawn op by op onto the context, scaled: the composer's reference. */
  private reference(ctx: IsoCtx, list: DrawList, x: number, y: number): void {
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

  /**
   * A flash frame drawn op by op (the composer's reference): the pixels drawn in the view's rect read
   * back, those outside the flash's outdoor pictures made clear, and the rest added over the frame at
   * `ISO_FLASH_GAIN` (`lighter`), as the composer adds its cut frame, so the two blend alike.
   */
  private flashDrawn(ctx: IsoCtx, list: DrawList, x: number, y: number): void {
    const z = list.zoom;
    const wx0 = Math.floor(-list.originX / z);
    const wy0 = Math.floor(-list.originY / z);
    const ww = Math.ceil((list.viewW - list.originX) / z) - wx0 + 1;
    const wh = Math.ceil((list.viewH - list.originY) / z) - wy0 + 1;
    const mask = flashMask(list.flash ?? [], wx0, wy0, ww, wh);
    const image = ctx.getImageData(x, y, list.viewW, list.viewH);
    const d = image.data;
    for (let py = 0; py < list.viewH; py += 1) {
      const my = (Math.floor((py - list.originY) / z) - wy0) * ww;
      for (let px = 0; px < list.viewW; px += 1) d[(py * list.viewW + px) * 4 + 3] = mask[my + Math.floor((px - list.originX) / z) - wx0] === 1 ? 255 : 0;
    }
    let cut = this.flashCut;
    if (cut === null || cut.width !== list.viewW || cut.height !== list.viewH) {
      cut = this.factory(list.viewW, list.viewH);
      this.flashCut = cut;
    }
    const c = cut.getContext('2d') as IsoCtx | null;
    if (c === null) throw new Error('iso canvas: no 2d context');
    c.putImageData(image, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ISO_FLASH_GAIN;
    ctx.drawImage(cut, 0, 0, list.viewW, list.viewH, x, y, list.viewW, list.viewH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /**
   * A static layer: its kept canvas, drawn again when its version moved (the renderer bounds how
   * many layers change in a frame; drawing the others op by op would cost as much, every frame
   * until they were drawn). Always true: it draws the kept canvas.
   */
  private layer(ctx: IsoCtx, layer: DrawLayer, at: Placement): boolean {
    const kept = this.keptOf(layer);
    const w = kept.canvas.width;
    const h = kept.canvas.height;
    ctx.drawImage(kept.canvas, 0, 0, w, h, at.ox + kept.x0 * at.zoom, at.oy + kept.y0 * at.zoom, w * at.zoom, h * at.zoom);
    return true;
  }

  /** The part of a static layer's kept canvas within a box (world px, whole), brought up to its version first. */
  private layerWithin(ctx: IsoCtx, layer: DrawLayer, at: Placement, box: Bounds): void {
    const kept = this.keptOf(layer);
    const x0 = Math.max(box.x0, kept.x0);
    const y0 = Math.max(box.y0, kept.y0);
    const x1 = Math.min(box.x1, kept.x0 + kept.canvas.width);
    const y1 = Math.min(box.y1, kept.y0 + kept.canvas.height);
    if (x1 <= x0 || y1 <= y0) return;
    const z = at.zoom;
    ctx.drawImage(kept.canvas, x0 - kept.x0, y0 - kept.y0, x1 - x0, y1 - y0, at.ox + x0 * z, at.oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z);
  }

  /** A layer's kept canvas at its version: patched or drawn again when it moved; kept as the most recently used. */
  private keptOf(layer: DrawLayer): KeptLayer {
    let kept = this.kept.get(layer.key);
    if (kept === undefined || kept.version !== layer.version) {
      kept = this.redrawn(kept, layer);
      if (this.drawing.get(layer.key)?.layer.version === layer.version) this.drawing.delete(layer.key);
      if (this.aheadDrawing.get(layer.key)?.layer.version === layer.version) this.aheadDrawing.delete(layer.key);
    }
    this.store(layer.key, kept);
    return kept;
  }

  /** A layer's canvas brought up to its version: patched when it keeps its bounds, else drawn again. */
  private redrawn(kept: KeptLayer | undefined, layer: DrawLayer): KeptLayer {
    return kept !== undefined && this.composer !== null && sameBounds(kept.bounds, layer.bounds) ? this.patch(kept, layer).kept : this.render(layer);
  }

  /**
   * A kept layer brought up to its new version by a patch, now: the box (world px) its pixels
   * changed within, empty when none did; null when it was not patched (no canvas kept for it, other
   * bounds, or already at the version).
   */
  private patched(layer: DrawLayer): Bounds | null {
    const kept = this.kept.get(layer.key);
    if (kept === undefined || kept.version === layer.version || !sameBounds(kept.bounds, layer.bounds)) return null;
    const { kept: next, box } = this.patch(kept, layer);
    this.store(layer.key, next);
    return box;
  }

  /** The bytes of the layer canvases kept. */
  get keptLayerBytes(): number {
    return this.keptBytes;
  }

  /**
   * Keep a layer's canvas, the least recently used ones out while the kept canvases' bytes pass
   * the cap (`ISO_LAYER_CANVAS_BYTES`; never the one just kept). A layer let go is drawn again when it is next
   * in view.
   */
  private store(key: string, kept: KeptLayer): void {
    const was = this.kept.get(key);
    if (was !== undefined) {
      this.kept.delete(key);
      this.keptBytes -= bytesOf(was.canvas);
    }
    this.kept.set(key, kept);
    this.keptBytes += bytesOf(kept.canvas);
    this.trim(key);
  }

  /** The least recently used layers let go until the kept ones are within the cap, but for `keep`. */
  private trim(keep: string | null): void {
    // Most calls keep a layer already kept: within the cap, nothing to let go (and no iterator made).
    if (this.keptBytes <= this.keptCap) return;
    for (const [k, old] of this.kept) {
      if (this.keptBytes <= this.keptCap || k === keep) break;
      this.kept.delete(k);
      this.keptBytes -= bytesOf(old.canvas);
    }
  }

  /**
   * A queue's layers drawn into their canvases, a held view's or those built ahead, the first handed over first, until the frame's
   * ops are drawn (ISO_LAYER_DRAW_OPS_PER_FRAME, or with a clock as many as the frames before drew in
   * `ms`: ISO_HELD_DRAW_MS, or ISO_AHEAD_DRAW_MS for the light a view is about to pass to); each canvas drawn into is finished there (drawn from into a
   * pixel, `finish`): a canvas records what is drawn on it and draws it when first used, which would put the work
   * of every layer of a held view into the frame that shows it. A layer drawn whole is kept.
   */
  private drawQueued(queue: Map<string, Drawing>, ms: number, ahead: boolean): void {
    // Each tinted frame made counts as ISO_TINT_MADE_OPS ops more. With a clock, as many as the frames before drew in `ms`.
    const clock = this.clock;
    const rate = this.msPerOp;
    const budget = clock === null || rate === null || rate <= 0 ? ISO_LAYER_DRAW_OPS_PER_FRAME : Math.max(ISO_LAYER_DRAW_OPS_MIN, Math.min(ISO_LAYER_DRAW_OPS_PER_FRAME, Math.floor(ms / rate)));
    const t0 = clock === null ? 0 : clock();
    const left = this.drawHeldOps(budget, queue, ahead);
    if (clock === null || budget - left <= 0) return;
    const now = (clock() - t0) / (budget - left);
    this.msPerOp = rate === null ? now : (rate + now) / 2;
  }

  /**
   * The layers handed over as pending: a held view's within ISO_HELD_DRAW_MS, and within ISO_HELD_BUILD_MS more in a frame that
   * built none (its picture is drawn as it was, so the time is there); those of the light a view is about to pass to at ease.
   */
  private drawHeld(building = false): void {
    this.drawQueued(this.drawing, this.easeMs ?? (building ? ISO_HELD_DRAW_MS : ISO_HELD_DRAW_MS + ISO_HELD_BUILD_MS), false);
  }

  /**
   * The layers built ahead drawn into their canvases as a held view's are, within ISO_AHEAD_DRAW_MS
   * of ops: a layer whose canvas would take the kept canvases past ISO_AHEAD_CANVAS_SHARE of their
   * cap is left (drawn when its view is handed over, or when it is first drawn).
   */
  private drawAhead(): void {
    this.drawQueued(this.aheadDrawing, ISO_AHEAD_DRAW_MS, true);
  }

  /** {@link drawQueued}'s drawing, `budget` ops at most: what is left of them. */
  private drawHeldOps(budget: number, queue: Map<string, Drawing>, ahead: boolean): number {
    let left = budget;
    for (const [key, d] of queue) {
      if (left <= 0) break;
      const layer = d.layer;
      const was = this.kept.get(key);
      if (was !== undefined && was.version === layer.version) {
        queue.delete(key);
        continue;
      }
      if (d.canvas === null && was !== undefined && this.composer !== null && sameBounds(was.bounds, layer.bounds)) {
        // An older version of the same bounds: patched within the box of its changed ops.
        this.store(key, this.patch(was, layer).kept);
        queue.delete(key);
        left -= 1;
        continue;
      }
      const b = layer.bounds;
      const w = Math.max(1, b.x1 - b.x0);
      const h = Math.max(1, b.y1 - b.y0);
      // Left in the queue for want of room: drawn first when its view is handed over.
      if (ahead && d.canvas === null && this.keptBytes + w * h * 4 > this.keptCap * ISO_AHEAD_CANVAS_SHARE) continue;
      d.canvas ??= this.factory(w, h);
      const c = d.canvas.getContext('2d') as IsoCtx | null;
      if (c === null) throw new Error('iso canvas: no 2d context');
      c.imageSmoothingEnabled = false;
      const at: Placement = { ox: -b.x0, oy: -b.y0, zoom: 1 };
      // The ops this frame draws, each tinted frame made counted as ISO_TINT_MADE_OPS more: their tinted frames made first, put on their pages at once.
      let end = d.next;
      for (; end < layer.ops.length && left > 0; end += 1) left -= 1 + ISO_TINT_MADE_OPS * this.warm(layer.ops[end] as DrawOp);
      this.tintSheet.flush();
      for (let n = d.next; n < end; n += 1) this.op(c, layer.ops[n] as DrawOp, at);
      c.globalAlpha = 1;
      d.next = end;
      this.finish(d.canvas);
      if (end < layer.ops.length) break;
      queue.delete(key);
      this.store(key, { version: layer.version, canvas: d.canvas, x0: b.x0, y0: b.y0, ops: layer.ops, bounds: b });
    }
    return left;
  }

  /**
   * The held-back view made ready, once its layers are drawn: the tinted frames its moving pictures
   * and marks draw, ISO_READY_TINTS_PER_FRAME made a frame; for the list handed the last time, its
   * runs' pictures on their pages, as many a frame as any frame makes; then its base, and for that list
   * a frame of it ahead, ISO_READY_STEPS_PER_FRAME steps a frame (with a clock, once a frame has been
   * timed, as many as the frames before took in ISO_READY_DRAW_MS, ISO_READY_STEPS_MIN to
   * ISO_READY_STEPS_MAX), each part from the next frame on
   * when this one made any of the part before. Then the backend is no longer behind, and the frame that
   * shows the view finds them made.
   */
  private readyNext(): void {
    const r = this.readying;
    if (r === null) return;
    let made = 0;
    while (r.at < r.ops.length && made < ISO_READY_TINTS_PER_FRAME) {
      made += this.warm(r.ops[r.at] as DrawOp);
      r.at += 1;
    }
    this.tintSheet.flush();
    if (r.at < r.ops.length || made > 0) return;
    if (this.composer === null) {
      this.readying = r.then;
      return;
    }
    const composer = this.readyIsOver(r.list) ? this.overOf(r.list.light) : this.composer;
    if (r.frame && !this.readyRuns(r)) return;
    const clock = this.clock;
    const rate = this.readyMsPerStep;
    const steps = clock === null || rate === null || rate <= 0 ? ISO_READY_STEPS_PER_FRAME : Math.max(ISO_READY_STEPS_MIN, Math.min(ISO_READY_STEPS_MAX, Math.floor((this.easeMs ?? ISO_READY_DRAW_MS) / rate)));
    const t0 = clock === null ? 0 : clock();
    const done = composer.prepare(r.list, steps, r.frame);
    const used = composer.readySteps;
    if (clock !== null && used > 0) {
      const now = (clock() - t0) / used;
      this.readyMsPerStep = rate === null ? now : (rate + now) / 2;
    }
    if (done) this.readying = r.then;
  }

  /** Whether a held-back list is the view in the light being passed to: another than the frame's. */
  private readyIsOver(list: DrawList): boolean {
    return list.light !== this.composerLight;
  }

  /**
   * The runs of the held-back view's moving pictures (a creature's layers drawn as one) put on the
   * runs' pages, the frame's share (STACKS_MADE_PER_FRAME) a frame: whether they all are and none was
   * made this frame. The frame drawn ahead then draws each from its page; one made in its midst, on a
   * page it has drawn from, would wait for those draws each time.
   */
  private readyRuns(r: Readying): boolean {
    const levels = r.list.levels;
    const made = this.stacksMade;
    for (; r.level < levels.length; r.level += 1, r.op = 0) {
      const moving = (levels[r.level] as DrawList['levels'][number]).moving;
      while (r.op < moving.length) {
        const n = this.runAt(moving, r.op);
        if (n > 1) {
          if (this.stacksMade >= STACKS_MADE_PER_FRAME) return false;
          this.keptStack(moving, r.op, n);
        }
        r.op += n;
      }
    }
    return this.stacksMade === made;
  }

  /** The tinted frames (and a silhouette's canvas) an op draws, made now: how many were made. */
  private warm(op: DrawOp): number {
    if (op.kind === 'silhouette') return this.silhouetteCanvas(op).made ? 1 : 0;
    return this.warmTints(op);
  }

  /** The tinted frames a sprite op draws (a shaded diamond's pixels), written to their pages if they are not held (put at the next flush): how many were made. */
  private warmTints(op: DrawOp): number {
    if (op.kind === 'diamond') return op.fill && op.shade !== undefined ? this.warmShade(op, op.shade) : 0;
    if (op.kind !== 'sprite') return 0;
    const f = op.frame;
    let made = this.warmLayer(f, op.tint, op.rim ?? null);
    if (f.accent !== undefined) made += this.warmLayer(f.accent, op.light === undefined ? op.tint : op.light, null);
    if (f.glow !== undefined) made += this.warmLayer(f.glow, op.light === undefined ? op.tint : null, null);
    return made;
  }

  /** One layer of a sprite as {@link spriteLayer} draws it: its tinted (or mirrored) frame made if it is not held. */
  private warmLayer(f: FrameRef, tint: Rgb | null, rim: Rgb | null): number {
    if (f.cut.w === 0 || f.cut.h === 0 || (tint === null && rim === null && !f.flip)) return 0;
    const color = tint ?? 0xffffff;
    if (this.tintSheet.get(f.id, color, rim) !== null || this.tints.hasCanvas(f.id, color, rim)) return 0;
    if (this.tintSheet.put(this.atlas.tintSource(f), color, rim) === null) this.tints.canvas(this.atlas.tintSource(f), color, rim);
    return 1;
  }

  /** A layer's ops drawn at zoom 1 into a canvas of its bounds. */
  private render(layer: DrawLayer): KeptLayer {
    const b = layer.bounds;
    const canvas = this.factory(Math.max(1, b.x1 - b.x0), Math.max(1, b.y1 - b.y0));
    const ctx = canvas.getContext('2d') as IsoCtx | null;
    if (ctx === null) throw new Error('iso canvas: no 2d context');
    ctx.imageSmoothingEnabled = false;
    const at: Placement = { ox: -b.x0, oy: -b.y0, zoom: 1 };
    for (const op of layer.ops) this.warmTints(op);
    this.tintSheet.flush();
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
    const over = b.filter((op) => {
      const o = opBounds(op);
      return o.x0 < box.x1 && box.x0 < o.x1 && o.y0 < box.y1 && box.y0 < o.y1;
    });
    for (const op of over) this.warmTints(op);
    this.tintSheet.flush();
    for (const op of over) this.op(ctx, op, at);
    ctx.restore?.();
    return { kept: next, box };
  }

  /** A shaded diamond's box in world px (its top left, and its size) and what it draws, as a key. */
  private shadeOf(op: DiamondOp, shade: Shade): { readonly x0: number; readonly y0: number; readonly w: number; readonly h: number; readonly key: string } {
    const x0 = Math.floor(op.x - op.w / 2);
    const y0 = Math.floor(op.y - op.h / 2);
    return { x0, y0, w: op.w + 1, h: op.h + 1, key: `${op.w},${op.h},${op.x - x0},${op.y - y0},${op.color},${op.alpha},${shade.join(',')}` };
  }

  /** A shaded diamond's id on the tint sheet. */
  private shadeId(key: string): number {
    let id = this.shadeIds.get(key);
    if (id === undefined) {
      // Forgotten past the sheet's reach: a diamond asked again after its key was let go is written again under a new id.
      if (this.shadeIds.size >= SHADE_IDS) this.shadeIds.clear();
      this.lastShadeId -= 1;
      id = this.lastShadeId;
      this.shadeIds.set(key, id);
    }
    return id;
  }

  /** A shaded diamond's pixels, each at its own opacity ({@link shadeAlpha}), RGBA over its box. */
  private shadePixels(op: DiamondOp, shade: Shade, x0: number, y0: number, w: number, h: number): Uint8ClampedArray {
    const data = new Uint8ClampedArray(w * h * 4);
    const r = (op.color >> 16) & 255;
    const g = (op.color >> 8) & 255;
    const b = op.color & 255;
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        if (!inDiamond(x0 + i, y0 + j, op.x, op.y, op.w, op.h)) continue;
        const a = Math.round(255 * shadeAlpha(x0 + i, y0 + j, op, shade));
        if (a === 0) continue;
        const at = (j * w + i) * 4;
        data[at] = r;
        data[at + 1] = g;
        data[at + 2] = b;
        data[at + 3] = a;
      }
    }
    return data;
  }

  /** A shaded diamond's pixels written to the tint sheet if they are not held (put at the next flush): how many were made. */
  private warmShade(op: DiamondOp, shade: Shade): number {
    const s = this.shadeOf(op, shade);
    const id = this.shadeId(s.key);
    if (this.tintSheet.get(id, 0, null) !== null || this.shades.has(s.key)) return 0;
    this.tintSheet.putPixels(id, s.w, s.h, this.shadePixels(op, shade, s.x0, s.y0, s.w, s.h));
    return 1;
  }

  /**
   * A shaded diamond (a lit floor's light): its pixels, each at its own opacity ({@link shadeAlpha}),
   * made once by size, place in the pixel, colour, opacity and shade and drawn with one blit: from the
   * tint sheet's pages, where they lie beside the tinted frames, or, with no room there this frame, from
   * a canvas of their own, kept (at most `SHADE_CANVASES`). A grass fire lights hundreds of floors, each
   * at its own corners, and a canvas made for each was most of a layer's build while it spread (T-1319).
   */
  private shaded(ctx: IsoCtx, op: DiamondOp, shade: Shade, at: Placement): void {
    const { x0, y0, w, h, key } = this.shadeOf(op, shade);
    // Its pixels carry the op's opacity.
    ctx.globalAlpha = 1;
    const z = at.zoom;
    let canvas = this.shades.get(key);
    if (canvas === undefined) {
      const id = this.shadeId(key);
      // On its page, written there now (and put at once) if it was not before the drawing.
      let spot = this.tintSheet.get(id, 0, null);
      if (spot === null) {
        spot = this.tintSheet.putPixels(id, w, h, this.shadePixels(op, shade, x0, y0, w, h));
        if (spot !== null) this.tintSheet.flush();
      }
      if (spot !== null) {
        ctx.drawImage(spot.page.canvas, spot.x, spot.y, w, h, at.ox + x0 * z, at.oy + y0 * z, w * z, h * z);
        return;
      }
      if (this.shades.size >= SHADE_CANVASES) this.shades.clear();
      canvas = this.factory(w, h);
      const c = canvas.getContext('2d');
      if (c !== null) {
        const image = c.createImageData(w, h);
        image.data.set(this.shadePixels(op, shade, x0, y0, w, h));
        c.putImageData(image, 0, 0);
      }
      this.shades.set(key, canvas);
    }
    ctx.drawImage(canvas, 0, 0, w, h, at.ox + x0 * z, at.oy + y0 * z, w * z, h * z);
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
      const color = tint ?? 0xffffff;
      // On its page, made there now (and put at once) if it was not made before the drawing; else on a canvas of its own.
      const spot = this.tintSheet.get(f.id, color, rim) ?? this.tintNow(f, color, rim);
      if (spot !== null) {
        ctx.drawImage(spot.page.canvas, spot.x + i0, spot.y + j0, i1 - i0, j1 - j0, dx, dy, (i1 - i0) * z, (j1 - j0) * z);
        return;
      }
      // Asked by the frame's id first: the source, a closure, is made only to tint it.
      const tinted = this.tints.heldCanvas(f.id, color, rim) ?? this.tints.canvas(this.atlas.tintSource(f), color, rim);
      ctx.drawImage(tinted, TINT_CANVAS_LEFT + i0, j0, i1 - i0, j1 - j0, dx, dy, (i1 - i0) * z, (j1 - j0) * z);
    }
  }

  /** A tinted frame not made before the drawing that asks for it: written to a page and put now, or null when there is no room (or one on a canvas of its own already). */
  private tintNow(f: FrameRef, color: Rgb, rim: Rgb | null): PageSpot | null {
    if (this.tints.hasCanvas(f.id, color, rim)) return null;
    const spot = this.tintSheet.put(this.atlas.tintSource(f), color, rim);
    if (spot !== null) this.tintSheet.flush();
    return spot;
  }

  /** One op, at whole pixels. */
  op(ctx: IsoCtx, op: DrawOp, at: Placement): void {
    const z = at.zoom;
    // The opacity is 1 between ops: set (and set back) only for an op drawn at another.
    const alpha = op.alpha !== 1;
    if (alpha) ctx.globalAlpha = op.alpha;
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
        if (op.fill && op.shade !== undefined) {
          this.shaded(ctx, op, op.shade, at);
          break;
        }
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
      case 'silhouette':
        this.silhouette(ctx, op, at);
        break;
    }
    if (alpha) ctx.globalAlpha = 1;
  }

  /** How many ops of a moving list from `k` are drawn as one: a run of a creature's layers (at least two), else 1. */
  private runAt(ops: readonly DrawOp[], k: number): number {
    let r = this.runs.get(ops);
    if (r === undefined) {
      r = new Uint16Array(ops.length);
      for (let a = 0; a < ops.length; ) {
        const first = ops[a] as DrawOp;
        let b = a + 1;
        // A run ends before the layer whose pixel, neither clear nor opaque, would lie over another such of the run (run-joins.ts).
        let node: RunNode | null = null;
        while (b < ops.length && b - a < 0xffff && stacks(first, ops[b] as DrawOp)) {
          if (!pixelSwitch.off) {
            const next: RunNode = this.joins.then(node ?? this.joins.first((first as DrawOp & { kind: 'sprite' }).frame), (ops[b] as DrawOp & { kind: 'sprite' }).frame);
            if (!next.ok) break;
            node = next;
          }
          b += 1;
        }
        r[a] = b - a;
        a = b;
      }
      this.runs.set(ops, r);
    }
    return Math.max(1, r[k] as number);
  }

  /**
   * Ops `k` to `k + n` of a moving list, a run of a creature's layers, drawn as one: from the canvas
   * they were drawn on together, kept while the same run is drawn again; when it is not kept and the
   * frame has made its share, drawn together on a scratch canvas and blitted from it. A run is drawn
   * so every frame: drawn layer by layer, a layer's pixel neither clear nor opaque over another's
   * would round otherwise, and a frame's picture would hang on how many runs the frames before made
   * (a fresh painter's first frames against a painter that has drawn the view a while).
   */
  private stack(ctx: IsoCtx, ops: readonly DrawOp[], k: number, n: number, at: Placement): void {
    const first = ops[k] as DrawOp & { kind: 'sprite' };
    const s = this.keptStack(ops, k, n) ?? this.stackOn(ops, k, n, (w, h) => this.scratchFor(w, h));
    const z = at.zoom;
    ctx.globalAlpha = 1;
    if (s.w > 0 && s.h > 0) ctx.drawImage(s.canvas, s.sx, s.sy, s.w, s.h, at.ox + (first.x + s.dx) * z, at.oy + (first.y + s.dy) * z, s.w * z, s.h * z);
  }

  /** A run kept on the runs' pages (now the last drawn), else drawn on them when the frame has made fewer than its share; undefined otherwise. */
  private keptStack(ops: readonly DrawOp[], k: number, n: number): Stack | undefined {
    // Its key made once a list (the frame's drawing asks again for the runs it made ready).
    let keys = this.runKeys.get(ops);
    if (keys === undefined) {
      keys = [];
      this.runKeys.set(ops, keys);
    }
    let key = keys[k];
    if (key === undefined) {
      key = '';
      for (let j = k; j < k + n; j += 1) {
        const o = ops[j] as DrawOp & { kind: 'sprite' };
        key += `${o.frame.id},${o.tint},${o.light},${o.rim};`;
      }
      keys[k] = key;
    }
    let s = this.stacks.get(key);
    if (s !== undefined) {
      this.stacks.delete(key);
      if (s.spot !== null && !this.stackPages.holds(s.spot)) s = undefined;
    }
    if (s === undefined && this.stacksMade < STACKS_MADE_PER_FRAME) {
      s = this.stackCanvas(ops, k, n);
      if (s !== undefined) this.stacksMade += 1;
    }
    if (s === undefined) return undefined;
    this.stacks.set(key, s);
    if (this.stacks.size > STACKS_KEPT) this.stacks.delete(this.stacks.keys().next().value as string);
    return s;
  }

  /** A run's layers drawn on a place of their packed cuts' box on the runs' pages; undefined when there is none this frame. */
  private stackCanvas(ops: readonly DrawOp[], k: number, n: number): Stack | undefined {
    let none = false;
    const s = this.stackOn(ops, k, n, (w, h) => {
      const spot = this.stackPages.place(w, h);
      if (spot === null) {
        none = true;
        return null;
      }
      return { canvas: spot.page.canvas, ctx: spot.page.ctx, spot };
    });
    return none ? undefined : s;
  }

  /** The scratch canvas, made larger when a run's box is. */
  private scratchFor(w: number, h: number): { readonly canvas: CanvasLike; readonly ctx: Ctx2D; readonly spot: null } {
    const was = this.scratchStack;
    if (was === null || was.canvas.width < w || was.canvas.height < h) {
      const step = (v: number): number => Math.max(SCRATCH_STEP, Math.ceil(v / SCRATCH_STEP) * SCRATCH_STEP);
      const canvas = this.factory(Math.max(step(w), was?.canvas.width ?? 0), Math.max(step(h), was?.canvas.height ?? 0));
      const c = canvas.getContext('2d');
      if (c === null) throw new Error('iso canvas: no 2d context');
      this.scratchStack = { canvas, ctx: c };
    }
    const s = this.scratchStack as { readonly canvas: CanvasLike; readonly ctx: Ctx2D };
    return { canvas: s.canvas, ctx: s.ctx, spot: null };
  }

  /**
   * A run's layers drawn, at their anchor's offset in the box of their packed cuts, at the place
   * `placeFor` gives for the box (its top left on its canvas), within it alone; null from `placeFor`
   * draws nothing.
   */
  private stackOn(
    ops: readonly DrawOp[],
    k: number,
    n: number,
    placeFor: (w: number, h: number) => { readonly canvas: CanvasLike; readonly ctx: Ctx2D; readonly spot: PageSpot | null } | null,
  ): Stack {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const reach = (f: FrameRef | undefined): void => {
      if (f === undefined || f.cut.w === 0 || f.cut.h === 0) return;
      x0 = Math.min(x0, f.cut.x - f.anchor.x);
      y0 = Math.min(y0, f.cut.y - f.anchor.y);
      x1 = Math.max(x1, f.cut.x - f.anchor.x + f.cut.w);
      y1 = Math.max(y1, f.cut.y - f.anchor.y + f.cut.h);
    };
    for (let j = k; j < k + n; j += 1) {
      const f = (ops[j] as DrawOp & { kind: 'sprite' }).frame;
      reach(f);
      reach(f.accent);
      reach(f.glow);
    }
    const w = x1 > x0 ? x1 - x0 : 0;
    const h = y1 > y0 ? y1 - y0 : 0;
    const place = placeFor(Math.max(1, w), Math.max(1, h));
    if (place === null) return { canvas: (this.scratchStack ?? this.scratchFor(1, 1)).canvas, spot: null, sx: 0, sy: 0, dx: 0, dy: 0, w: 0, h: 0 };
    const { canvas, spot } = place;
    const sx = spot?.x ?? 0;
    const sy = spot?.y ?? 0;
    const sc = place.ctx as unknown as IsoCtx;
    sc.imageSmoothingEnabled = false;
    sc.globalAlpha = 1;
    sc.save?.();
    sc.beginPath?.();
    sc.rect?.(sx, sy, Math.max(1, w), Math.max(1, h));
    sc.clip?.();
    sc.clearRect(sx, sy, Math.max(1, w), Math.max(1, h));
    const first = ops[k] as DrawOp & { kind: 'sprite' };
    const at: Placement = { ox: sx - (first.x + x0), oy: sy - (first.y + y0), zoom: 1 };
    for (let j = k; j < k + n; j += 1) this.op(sc, ops[j] as DrawOp, at);
    sc.restore?.();
    return { canvas, spot, sx, sy, dx: x0, dy: y0, w, h };
  }

  /** The bytes of the runs' canvases kept. */
  get stackBytes(): number {
    return this.stackPages.bytes + this.sheet.bytes;
  }

  /** A silhouette: its pixels from their page (put there first, when written since), blitted at the op's opacity. */
  private silhouette(ctx: IsoCtx, op: SilhouetteOp, at: Placement): void {
    const { spot, s } = this.silhouetteCanvas(op);
    if (spot === null) return;
    this.sheet.flush();
    const z = at.zoom;
    ctx.drawImage(spot.canvas, spot.x, spot.y, s.w, s.h, at.ox + s.x0 * z, at.oy + s.y0 * z, s.w * z, s.h * z);
  }

  /**
   * Where a silhouette's pixels lie (null when it has none), kept by what it is drawn from and its
   * colour; whether they were written now. One that finds no room on the pages this frame is put on
   * a canvas of its own, kept by none.
   */
  private silhouetteCanvas(op: SilhouetteOp): { readonly spot: SheetSpot | null; readonly s: ReturnType<typeof silhouettePixels>; readonly made: boolean } {
    let known = this.silhouetteOps.get(op);
    if (known === undefined) {
      const pixels = silhouettePixels(this.atlas, op);
      known = { s: pixels, key: pixels.count === 0 ? '' : `${silhouetteKey(op)}|${op.color}` };
      this.silhouetteOps.set(op, known);
    }
    const { s, key } = known;
    if (s.count === 0) return { spot: null, s, made: false };
    const kept = this.sheet.get(key);
    if (kept !== null) return { spot: { canvas: kept.page.canvas, x: kept.x, y: kept.y }, s, made: false };
    const put = this.sheet.put(key, s, op.color);
    return { spot: put === null ? this.loneSilhouette(op, s) : { canvas: put.page.canvas, x: put.x, y: put.y }, s, made: true };
  }

  /** A silhouette's pixels on a canvas of their own, {@link ORIGIN_SKIP} px in from its left (they are drawn at less than full opacity). */
  private loneSilhouette(op: SilhouetteOp, s: ReturnType<typeof silhouettePixels>): SheetSpot {
    const canvas = this.factory(ORIGIN_SKIP + s.w, s.h);
    const c = canvas.getContext('2d');
    if (c === null) throw new Error('iso canvas: no 2d context');
    const image = c.createImageData(s.w, s.h);
    const r = (op.color >> 16) & 255;
    const g = (op.color >> 8) & 255;
    const b = op.color & 255;
    for (let i = 0; i < s.px.length; i += 1) {
      const k = s.px[i] as number;
      if (k === 0) continue;
      image.data[i * 4] = r;
      image.data[i * 4 + 1] = g;
      image.data[i * 4 + 2] = b;
      image.data[i * 4 + 3] = SILHOUETTE_ALPHA[k] as number;
    }
    c.putImageData(image, ORIGIN_SKIP, 0);
    return { canvas, x: ORIGIN_SKIP, y: 0 };
  }
}
