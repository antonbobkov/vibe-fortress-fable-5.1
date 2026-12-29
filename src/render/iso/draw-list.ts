/**
 * What a frame of the graphical map draws, backend-neutral (`01-architecture/graphical-mode.md`
 * § Draw lists and backends; 23 § Graphical mode › Draw order, Performance).
 *
 * `IsoRenderer.build` lists the frame as draw ops in painter's order; `backend-canvas.ts` executes
 * a list on a canvas and `backend-raster.ts` into an RGBA buffer. Every op is placed in **world px**:
 * pixels at zoom 1 of the projection under the frame's turn, with no camera. The backend maps them
 * to the screen (`origin + world px × zoom`), so a static layer's ops stay valid while the view pans
 * or zooms and change only with what they show.
 *
 * Per level, bottom to top: the static layers (one per chunk of the level in view, each with a key
 * and a version), then the moving ops in painter's order, among them standing static pictures drawn again in
 * their own places; after every level, the top ops (the cursor and the marks).
 */

import { ISO_FLASH_GAIN, ISO_TILE_H, ISO_TILE_W } from '../constants';
import type { Rgb } from '../palette';
import type { FrameRef } from '../sprites/atlas';

/** A sprite frame with its anchor (the tile's top centre in the frame) at world px `(x, y)`. */
export interface SpriteOp {
  readonly kind: 'sprite';
  readonly frame: FrameRef;
  readonly x: number;
  readonly y: number;
  /** Each channel times this colour over 255 (a material's colour, folded with the light step), or null for none. */
  readonly tint: Rgb | null;
  /**
   * How the frame's accent and glow layers are drawn over it: with `light` (the light step alone,
   * white dimmed by it, or null for none) the accent is tinted by it and the glow drawn as it is;
   * without it every layer is tinted by `tint`, as one picture (a ghost, a wash in one colour).
   */
  readonly light?: Rgb | null;
  /** A dark creature's rim: the frame's pixels just inside its outline tinted by this colour instead of `tint` (`tint.ts`'s `rimMask`). */
  readonly rim?: Rgb;
  /** 0 … 1. */
  readonly alpha: number;
  /** World px the frame is drawn within (a static picture drawn again over a moving one); everywhere when absent. */
  readonly clip?: Bounds;
}

/**
 * A diamond `w × h` px centred at world px `(x, y)`, filled or outlined one pixel wide. A filled one
 * with a `shade` is shaded: each pixel's opacity is `alpha` times the shade blended across the
 * diamond from its four corners ({@link shadeAlpha}).
 */
export interface DiamondOp {
  readonly kind: 'diamond';
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly color: Rgb;
  readonly alpha: number;
  readonly fill: boolean;
  readonly shade?: Shade;
}

/**
 * A shaded diamond's shares at its top, right, bottom and left corners, 0 … 1, in steps of
 * `1 / SHADE_STEPS`; made by {@link shadeOf}, so equal shades are one object.
 */
export type Shade = readonly [number, number, number, number];

/** The steps a shade's corners are kept in. */
export const SHADE_STEPS = 64;

const shades = new Map<number, Shade>();

/**
 * The shade of four corner shares (top, right, bottom, left; each clamped to 0 … 1 and rounded to
 * `1 / SHADE_STEPS`), one object per shade so ops that draw alike compare alike; null when every
 * corner is 0.
 */
export function shadeOf(top: number, right: number, bottom: number, left: number): Shade | null {
  const q = (v: number): number => Math.max(0, Math.min(SHADE_STEPS, Math.round(v * SHADE_STEPS)));
  const a = q(top);
  const b = q(right);
  const c = q(bottom);
  const d = q(left);
  if (a + b + c + d === 0) return null;
  const key = ((a * 65 + b) * 65 + c) * 65 + d;
  let s = shades.get(key);
  if (s === undefined) {
    s = Object.freeze([a / SHADE_STEPS, b / SHADE_STEPS, c / SHADE_STEPS, d / SHADE_STEPS]) as Shade;
    shades.set(key, s);
  }
  return s;
}

/**
 * A shaded diamond's opacity at the pixel `(px, py)` (its centre `(px + 0.5, py + 0.5)`): `alpha`
 * times the shade at that point, blended bilinearly from the corners along the diamond's two edges
 * (a tile's view axes), in whole 255ths, as both backends draw it.
 */
export function shadeAlpha(px: number, py: number, op: { x: number; y: number; w: number; h: number; alpha: number }, shade: Shade): number {
  const ex = (px + 0.5 - op.x) / (op.w / 2);
  const ey = (py + 0.5 - op.y) / (op.h / 2);
  // 0 at the top corner, 1 at the right (u) and at the left (v).
  const u = Math.max(0, Math.min(1, (ex + ey) / 2 + 0.5));
  const v = Math.max(0, Math.min(1, (ey - ex) / 2 + 0.5));
  const l = shade[0] * (1 - u) * (1 - v) + shade[1] * u * (1 - v) + shade[2] * u * v + shade[3] * (1 - u) * v;
  return Math.round(255 * op.alpha * l) / 255;
}

/** A one-pixel line between world px; `dash` > 0 draws dashes and gaps of that many px. */
export interface LineOp {
  readonly kind: 'line';
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly color: Rgb;
  readonly alpha: number;
  readonly dash: number;
}

/**
 * A creature's silhouette where a picture in front of it hides it (23 § Graphical mode › Draw
 * order): the pixels of its frames at world px `(x, y)` that `mask` (a standing picture drawn again
 * over it, within its clip) covers, in `color`, the outline whole and the inside at
 * `ISO_SILHOUETTE_FILL_ALPHA`, both times `alpha` (`silhouette.ts`).
 */
export interface SilhouetteOp {
  readonly kind: 'silhouette';
  readonly frames: readonly FrameRef[];
  readonly x: number;
  readonly y: number;
  readonly mask: SpriteOp;
  readonly color: Rgb;
  readonly alpha: number;
}

export type DrawOp = SpriteOp | DiamondOp | LineOp | SilhouetteOp;

/** World px bounds, `x1` and `y1` exclusive. */
export interface Bounds {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/**
 * An outdoor tile's pictures on a flash frame (23 § Graphical mode › Fluids, fire and weather): the
 * diamond of its ground, `ISO_TILE_W × ISO_TILE_H` centred at world px `(x, y)`, and the box of the
 * pictures standing on it and moving over it (null: none). A block's (T-1288) is the hexagon of its
 * picture: the diamond swept up `lift` px from its floor's to its top's. A block not under the sky
 * covers (`lit` false): it takes the flash off the pixels it covers of the areas before it.
 */
export interface FlashArea {
  readonly x: number;
  readonly y: number;
  readonly box: Bounds | null;
  /** A block's height, px: its area the diamond swept from `y` up to `y − lift`; absent, 0. */
  readonly lift?: number;
  /** False for a block that covers what lies behind it and is not lit; absent, lit. */
  readonly lit?: boolean;
}

/**
 * The static pictures of one chunk of one level: what the layer cache keeps. Its key names the
 * chunk, the level, the turn, the light step and the view's level (the cut decides what a level
 * shows); its version moves when the chunk is render-dirty. A backend may keep what it drew of a
 * layer until either changes.
 */
export interface DrawLayer {
  readonly key: string;
  readonly version: number;
  readonly ops: readonly DrawOp[];
  readonly bounds: Bounds;
}

/** One level of the cut, drawn in this order. */
export interface DrawLevel {
  readonly z: number;
  readonly layers: readonly DrawLayer[];
  /**
   * Creatures, projectiles, effects, animated fluids and fires, in painter's order, with the solid
   * blocks, buildings, trees and static items in front of each drawn again in their own places.
   */
  readonly moving: readonly DrawOp[];
}

export interface DrawList {
  /** The map rect's size in screen px, and the screen px of world px (0, 0). */
  readonly viewW: number;
  readonly viewH: number;
  readonly originX: number;
  readonly originY: number;
  /** A whole-number scale of every op. */
  readonly zoom: number;
  /** What shows where nothing is drawn. */
  readonly background: Rgb;
  /** Bottom to top. */
  readonly levels: readonly DrawLevel[];
  /** Over everything: the cursor, the hover outline and the marks. */
  readonly top: readonly DrawOp[];
  /**
   * Layers built this frame for a view not drawn yet (a turn or a level change held while its
   * layers are built): a backend that keeps what it draws of layers may draw them into its keeping
   * now, so the frame that shows the view only blits them.
   */
  readonly pending?: readonly DrawLayer[];
  /**
   * The list of the view held back (a turn or a level change), once every layer of it is built: a
   * backend may make ready now what the frame that shows it draws (its layers' canvases, its base, its
   * tinted frames), so that frame is not longer than the others.
   */
  readonly next?: DrawList;
  /**
   * With `next`: whether it is handed the last time, its moving pictures as they are now (the renderer
   * shows the view once the backend has made it ready): a backend draws a frame of it ahead only then,
   * not for the first handing, whose frame would be drawn again.
   */
  readonly nextShows?: boolean;
  /**
   * Ops of the layers a paced frame went on building (not listed yet) whose tinted frames no layer
   * built had asked for: a backend that makes tinted frames as it draws may make them now, so a layer
   * built over several frames does not make them all in the frame it is first drawn.
   */
  readonly warm?: readonly DrawOp[];
  /**
   * Given on a frame whose view is settled (nothing held, built again or made ready): the layers built
   * ahead this frame for the views a level up and down (none, often). A backend that keeps what it
   * draws of layers may draw them into its keeping in such frames, with the time it has to spare, so
   * a level change finds them drawn.
   */
  readonly ahead?: readonly DrawLayer[];
  /**
   * Given on a frame the outdoors flashes (a lightning stroke's): where the outdoor tiles' pictures
   * lie. A backend adds what it drew there over itself at `ISO_FLASH_GAIN` ({@link flashMask},
   * {@link flashed}), the marks included.
   */
  readonly flash?: readonly FlashArea[];
  /** Which light the view is drawn in (`light.ts`'s `SkyLight`): a backend keeps what it draws of a view apart for each light. */
  readonly light?: number;
  /**
   * While the light passes from one to another (dusk, dawn, a change of the weather): the same view in
   * the light it goes to, which a backend lays over this one at `share` (0 … 1), whole and in one go,
   * so every pixel of the frame is as far along.
   */
  readonly over?: { readonly list: DrawList; readonly share: number };
  /**
   * The light the view is about to pass to, while its layers (`pending`) and its frame (`next`) are made
   * ready out of sight: at ease, in the frames' spare time, and kept until the passage begins.
   */
  readonly toward?: number;
  /** With `toward`: the ms of the frame to be spent on it. */
  readonly towardMs?: number;
}

/**
 * Which world px of the rect `w × h` from `(x0, y0)` a flash lights: the areas laid in their order
 * (the painter's), each lit one setting 1 in its diamond (the pixels {@link inDiamond} gives, swept
 * up its `lift`) and box, each covering one 0 in its own; 0 elsewhere, row by row from the top left.
 */
export function flashMask(areas: readonly FlashArea[], x0: number, y0: number, w: number, h: number, out: Uint8Array = new Uint8Array(w * h)): Uint8Array {
  out.fill(0, 0, w * h);
  let value = 1;
  const span = (y: number, a: number, b: number): void => {
    const lo = Math.max(a, x0);
    const hi = Math.min(b, x0 + w);
    if (y < y0 || y >= y0 + h || hi <= lo) return;
    out.fill(value, (y - y0) * w + (lo - x0), (y - y0) * w + (hi - x0));
  };
  const hw = ISO_TILE_W / 2;
  const hh = ISO_TILE_H / 2;
  /** The run of row `y` of the diamond centred at `(cx, cy)`, the pixels inDiamond answers, found from its middle outward; null, none. */
  const run = (y: number, cx: number, cy: number): [number, number] | null => {
    const r = (1 - Math.abs((y + 0.5 - cy) / hh)) * hw;
    if (r < 0) return null;
    let a = Math.floor(cx - r - 0.5) - 1;
    let b = Math.ceil(cx + r - 0.5) + 1;
    while (a <= b && !inDiamond(a, y, cx, cy, ISO_TILE_W, ISO_TILE_H)) a += 1;
    while (b >= a && !inDiamond(b, y, cx, cy, ISO_TILE_W, ISO_TILE_H)) b -= 1;
    return a <= b ? [a, b + 1] : null;
  };
  for (const f of areas) {
    value = f.lit === false ? 0 : 1;
    const lift = f.lift ?? 0;
    const up = f.y - lift;
    for (let y = Math.floor(up - hh); y <= Math.ceil(f.y + hh); y += 1) {
      // The diamond's row, or the swept diamond's: its top's and its floor's runs, the whole width between their middles.
      const low = run(y, f.x, f.y);
      if (lift === 0) {
        if (low !== null) span(y, low[0], low[1]);
        continue;
      }
      const high = run(y, f.x, up);
      if (y + 0.5 > up && y + 0.5 < f.y) {
        const a = run(Math.floor(f.y), f.x, f.y);
        if (a !== null) span(y, a[0], a[1]);
        continue;
      }
      const a = Math.min(low?.[0] ?? Infinity, high?.[0] ?? Infinity);
      const b = Math.max(low?.[1] ?? -Infinity, high?.[1] ?? -Infinity);
      if (a < b) span(y, a, b);
    }
    const box = f.box;
    if (box !== null) for (let y = Math.floor(box.y0); y < Math.ceil(box.y1); y += 1) span(y, Math.floor(box.x0), Math.ceil(box.x1));
  }
  return out;
}

/** A channel of a pixel the flash lights: the picture added over itself at `ISO_FLASH_GAIN`, clamped. */
export function flashed(c: number): number {
  return Math.min(255, Math.round(c * (1 + ISO_FLASH_GAIN)));
}

/** The bounds of what one op covers, in world px. */
export function opBounds(op: DrawOp): Bounds {
  switch (op.kind) {
    case 'sprite': {
      const x0 = op.x - op.frame.anchor.x;
      const y0 = op.y - op.frame.anchor.y;
      return { x0, y0, x1: x0 + op.frame.w, y1: y0 + op.frame.h };
    }
    case 'diamond':
      return { x0: Math.floor(op.x - op.w / 2), y0: Math.floor(op.y - op.h / 2), x1: Math.ceil(op.x + op.w / 2) + 1, y1: Math.ceil(op.y + op.h / 2) + 1 };
    case 'line':
      return { x0: Math.floor(Math.min(op.x0, op.x1)), y0: Math.floor(Math.min(op.y0, op.y1)), x1: Math.floor(Math.max(op.x0, op.x1)) + 1, y1: Math.floor(Math.max(op.y0, op.y1)) + 1 };
    case 'silhouette': {
      // The creature's frames' box within the mask's box and clip.
      const m = opBounds(op.mask);
      const c = op.mask.clip;
      let x0 = c === undefined ? m.x0 : Math.max(m.x0, c.x0);
      let y0 = c === undefined ? m.y0 : Math.max(m.y0, c.y0);
      let x1 = c === undefined ? m.x1 : Math.min(m.x1, c.x1);
      let y1 = c === undefined ? m.y1 : Math.min(m.y1, c.y1);
      let fx0 = Infinity;
      let fy0 = Infinity;
      let fx1 = -Infinity;
      let fy1 = -Infinity;
      for (const f of op.frames) {
        fx0 = Math.min(fx0, op.x - f.anchor.x);
        fy0 = Math.min(fy0, op.y - f.anchor.y);
        fx1 = Math.max(fx1, op.x - f.anchor.x + f.w);
        fy1 = Math.max(fy1, op.y - f.anchor.y + f.h);
      }
      x0 = Math.max(x0, fx0);
      y0 = Math.max(y0, fy0);
      x1 = Math.max(x0, Math.min(x1, fx1));
      y1 = Math.max(y0, Math.min(y1, fy1));
      return { x0, y0, x1, y1 };
    }
  }
}

/** {@link opBounds} written into `out` from `at` (`x0, y0, x1, y1`), with nothing made: for the loops that run every frame. */
export function opBoundsInto(op: DrawOp, out: Float64Array, at: number): void {
  switch (op.kind) {
    case 'sprite': {
      const x0 = op.x - op.frame.anchor.x;
      const y0 = op.y - op.frame.anchor.y;
      out[at] = x0;
      out[at + 1] = y0;
      out[at + 2] = x0 + op.frame.w;
      out[at + 3] = y0 + op.frame.h;
      return;
    }
    case 'diamond':
      out[at] = Math.floor(op.x - op.w / 2);
      out[at + 1] = Math.floor(op.y - op.h / 2);
      out[at + 2] = Math.ceil(op.x + op.w / 2) + 1;
      out[at + 3] = Math.ceil(op.y + op.h / 2) + 1;
      return;
    case 'line':
      out[at] = Math.floor(Math.min(op.x0, op.x1));
      out[at + 1] = Math.floor(Math.min(op.y0, op.y1));
      out[at + 2] = Math.floor(Math.max(op.x0, op.x1)) + 1;
      out[at + 3] = Math.floor(Math.max(op.y0, op.y1)) + 1;
      return;
    case 'silhouette': {
      // The creature's frames' box within the mask's box and clip, as opBounds.
      const m = op.mask;
      const mx0 = m.x - m.frame.anchor.x;
      const my0 = m.y - m.frame.anchor.y;
      const c = m.clip;
      let x0 = c === undefined ? mx0 : Math.max(mx0, c.x0);
      let y0 = c === undefined ? my0 : Math.max(my0, c.y0);
      let x1 = c === undefined ? mx0 + m.frame.w : Math.min(mx0 + m.frame.w, c.x1);
      let y1 = c === undefined ? my0 + m.frame.h : Math.min(my0 + m.frame.h, c.y1);
      let fx0 = Infinity;
      let fy0 = Infinity;
      let fx1 = -Infinity;
      let fy1 = -Infinity;
      for (let n = 0; n < op.frames.length; n += 1) {
        const f = op.frames[n] as FrameRef;
        fx0 = Math.min(fx0, op.x - f.anchor.x);
        fy0 = Math.min(fy0, op.y - f.anchor.y);
        fx1 = Math.max(fx1, op.x - f.anchor.x + f.w);
        fy1 = Math.max(fy1, op.y - f.anchor.y + f.h);
      }
      x0 = Math.max(x0, fx0);
      y0 = Math.max(y0, fy0);
      x1 = Math.max(x0, Math.min(x1, fx1));
      y1 = Math.max(y0, Math.min(y1, fy1));
      out[at] = x0;
      out[at + 1] = y0;
      out[at + 2] = x1;
      out[at + 3] = y1;
      return;
    }
  }
}

/** {@link inkBoundsInto}'s box of a frame's drawn layers, frame px. */
const inkBox = new Float64Array(4);

/** A frame's drawn layers (its packed cut, its accent's and its glow's) widening {@link inkBox}. */
function inkOf(f: FrameRef | undefined): void {
  if (f === undefined || f.cut.w === 0 || f.cut.h === 0) return;
  inkBox[0] = Math.min(inkBox[0] as number, f.cut.x);
  inkBox[1] = Math.min(inkBox[1] as number, f.cut.y);
  inkBox[2] = Math.max(inkBox[2] as number, f.cut.x + f.cut.w);
  inkBox[3] = Math.max(inkBox[3] as number, f.cut.y + f.cut.h);
}

/**
 * The box of the pixels an op can draw, world px, into `out` at `at` (T-1115): a sprite's packed cuts
 * (its frame's, accent's and glow's) within its clip, a silhouette's creature's cuts within its mask's,
 * and {@link opBounds} for the rest. Within {@link opBounds}, often far smaller (a creature's frame
 * leaves room round it for its poses); an op that draws nothing has an empty box at its anchor.
 */
export function inkBoundsInto(op: DrawOp, out: Float64Array, at: number): void {
  if (op.kind === 'sprite') {
    spriteInk(op);
    const c = op.clip;
    let x0 = inkBox[0] as number;
    let y0 = inkBox[1] as number;
    let x1 = inkBox[2] as number;
    let y1 = inkBox[3] as number;
    if (c !== undefined) {
      x0 = Math.max(x0, c.x0);
      y0 = Math.max(y0, c.y0);
      x1 = Math.max(x0, Math.min(x1, c.x1));
      y1 = Math.max(y0, Math.min(y1, c.y1));
    }
    out[at] = x0;
    out[at + 1] = y0;
    out[at + 2] = x1;
    out[at + 3] = y1;
    return;
  }
  if (op.kind !== 'silhouette') {
    opBoundsInto(op, out, at);
    return;
  }
  // The mask's ink within its clip, then the creature's frames' ink within that.
  inkBoundsInto(op.mask, out, at);
  const mx0 = out[at] as number;
  const my0 = out[at + 1] as number;
  const mx1 = out[at + 2] as number;
  const my1 = out[at + 3] as number;
  let fx0 = Infinity;
  let fy0 = Infinity;
  let fx1 = -Infinity;
  let fy1 = -Infinity;
  for (let n = 0; n < op.frames.length; n += 1) {
    const f = op.frames[n] as FrameRef;
    inkBox[0] = Infinity;
    inkBox[1] = Infinity;
    inkBox[2] = -Infinity;
    inkBox[3] = -Infinity;
    inkOf(f);
    inkOf(f.accent);
    inkOf(f.glow);
    if (inkBox[0] === Infinity) continue;
    fx0 = Math.min(fx0, op.x - f.anchor.x + (inkBox[0] as number));
    fy0 = Math.min(fy0, op.y - f.anchor.y + (inkBox[1] as number));
    fx1 = Math.max(fx1, op.x - f.anchor.x + (inkBox[2] as number));
    fy1 = Math.max(fy1, op.y - f.anchor.y + (inkBox[3] as number));
  }
  const x0 = fx0 === Infinity ? mx0 : Math.max(mx0, fx0);
  const y0 = fx0 === Infinity ? my0 : Math.max(my0, fy0);
  out[at] = x0;
  out[at + 1] = y0;
  out[at + 2] = fx0 === Infinity ? x0 : Math.max(x0, Math.min(mx1, fx1));
  out[at + 3] = fx0 === Infinity ? y0 : Math.max(y0, Math.min(my1, fy1));
}

/** A sprite's ink, world px, in {@link inkBox}; an empty box at its anchor when it draws nothing. */
function spriteInk(op: SpriteOp): void {
  const f = op.frame;
  inkBox[0] = Infinity;
  inkBox[1] = Infinity;
  inkBox[2] = -Infinity;
  inkBox[3] = -Infinity;
  inkOf(f);
  inkOf(f.accent);
  inkOf(f.glow);
  if (inkBox[0] === Infinity) {
    inkBox[0] = op.x;
    inkBox[1] = op.y;
    inkBox[2] = op.x;
    inkBox[3] = op.y;
    return;
  }
  const left = op.x - f.anchor.x;
  const top = op.y - f.anchor.y;
  inkBox[0] = left + (inkBox[0] as number);
  inkBox[1] = top + (inkBox[1] as number);
  inkBox[2] = left + (inkBox[2] as number);
  inkBox[3] = top + (inkBox[3] as number);
}

const scratchBox = new Float64Array(4);

/** Whether an op's bounds ({@link opBounds}) overlap a box, with nothing made. */
export function opOverlaps(op: DrawOp, box: Bounds): boolean {
  opBoundsInto(op, scratchBox, 0);
  return (scratchBox[0] as number) < box.x1 && box.x0 < (scratchBox[2] as number) && (scratchBox[1] as number) < box.y1 && box.y0 < (scratchBox[3] as number);
}

/** Whether two ops draw the same: each field alike (a sprite's frame the same frame, its clip the same box). */
export function sameOp(a: DrawOp, b: DrawOp): boolean {
  const p = a as unknown as Record<string, unknown>;
  const q = b as unknown as Record<string, unknown>;
  const keys = Object.keys(p);
  if (keys.length !== Object.keys(q).length) return false;
  for (const k of keys) if (p[k] !== q[k]) return false;
  return true;
}

/** The bounds of a list of ops; an empty list has empty bounds at the origin. */
export function boundsOf(ops: readonly DrawOp[]): Bounds {
  if (ops.length === 0) return { x0: 0, y0: 0, x1: 0, y1: 0 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const op of ops) {
    const b = opBounds(op);
    x0 = Math.min(x0, b.x0);
    y0 = Math.min(y0, b.y0);
    x1 = Math.max(x1, b.x1);
    y1 = Math.max(y1, b.y1);
  }
  return { x0, y0, x1, y1 };
}

/**
 * Whether a pixel centre `(px + 0.5, py + 0.5)` lies inside the diamond `w × h` centred at
 * `(cx, cy)`: the rule both backends fill diamonds by, so adjacent diamonds of one grid share no pixel.
 */
export function inDiamond(px: number, py: number, cx: number, cy: number, w: number, h: number): boolean {
  const dx = Math.abs(px + 0.5 - cx) / (w / 2);
  const dy = (py + 0.5 - cy) / (h / 2);
  // Half-open: the top and left edges belong to the diamond, the bottom and right to the next.
  return dx + Math.abs(dy) < 1 || (dx + Math.abs(dy) === 1 && dy < 0);
}
