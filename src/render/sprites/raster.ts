/**
 * The sprite raster: a plain RGBA buffer and the drawing primitives the code-drawn art is made of
 * (`01-architecture/graphical-mode.md` § The sprite atlas; 23 § Graphical mode › The sprite atlas).
 *
 * Every pixel of every sprite is set here by code, in Node and in the browser alike, with no canvas:
 * the atlas draws each frame into a `Raster` once at startup and packs it into its pages. The
 * primitives are those of the projection: the axis-aligned box in the steep diagonal basis with its
 * three lit faces, a cut top, a one-pixel dark outline round a sprite, and ordered dithering.
 *
 * View space is the world turned by the camera: `u` runs toward the screen's lower right, `v`
 * toward its lower left and `z` up. A view point projects to `origin + u·a + v·b + z·c`, where the
 * basis `(a, b, c)` gives the screen vector of one unit of each. The viewer looks from +u, +v and
 * +z, so a box shows three faces: its top, its +u face (lower right, in shade) and its +v face
 * (lower left, half lit).
 */

import { ISO_OBJECT_BASIS, ISO_TILE_BASIS, type IsoBasis } from '../iso/projection';
import { blue, green, red, type Rgb } from '../palette';

export type { Rgb } from '../palette';

// ---------- colour ----------

const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** A colour from channels, each rounded and clamped to 0 … 255. */
export function rgbOf(r: number, g: number, b: number): Rgb {
  return (clamp(r) << 16) | (clamp(g) << 8) | clamp(b);
}

/** Every channel times `f` (a light level: above 1 brightens), rounded and clamped. */
export function shade(c: Rgb, f: number): Rgb {
  // At full light each channel is itself: the colour's own 24 bits.
  if (f === 1) return c & 0xffffff;
  return rgbOf(red(c) * f, green(c) * f, blue(c) * f);
}

/** `a` moved `t` of the way toward `b`. */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return rgbOf(red(a) + (red(b) - red(a)) * t, green(a) + (green(b) - green(a)) * t, blue(a) + (blue(b) - blue(a)) * t);
}

/** A grey of level `v` (0 … 255). */
export function grey(v: number): Rgb {
  return rgbOf(v, v, v);
}

/** A deterministic hash of integers to [0, 1): the art's only source of noise. No random stream. */
export function hash01(...ns: readonly number[]): number {
  let h = 0x811c9dc5;
  for (const n of ns) {
    h ^= n | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}

// ---------- ordered dithering ----------

/** The 4 × 4 Bayer matrix. */
const BAYER4: readonly number[] = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** The ordered-dither threshold of a pixel, in (0, 1). */
export function ditherThreshold(x: number, y: number): number {
  return ((BAYER4[(((y % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4)] as number) + 0.5) / 16;
}

/** Ordered dithering between two colours: `b` on a share `t` of the pixels, `a` on the rest, in the Bayer pattern. */
export function dither(a: Rgb, b: Rgb, t: number, x: number, y: number): Rgb {
  return t > ditherThreshold(x, y) ? b : a;
}

// ---------- the basis ----------

/**
 * A projection's screen vectors for one unit of `u` (`ax`, `ay`), of `v` (`bx`, `by`) and of `z`
 * (`cx`, `cy`): the iso projection's basis, so a sprite's draw context and `IsoProjection` share one type.
 */
export type SpriteBasis = IsoBasis;

/** The steep diagonal basis of terrain: the projection's floor diamond and level height (23 § Graphical mode › Projection). */
export const STEEP_TILE_BASIS: SpriteBasis = ISO_TILE_BASIS;

/** The steep diagonal basis of things (furniture, items, plants, creatures): the same diamond, one unit of height a thing's true height. */
export const STEEP_OBJECT_BASIS: SpriteBasis = ISO_OBJECT_BASIS;

/** A screen point. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The screen point of a view point, `origin` being the screen point of (0, 0, 0). */
export function project(origin: Point, b: SpriteBasis, u: number, v: number, z: number): Point {
  return { x: origin.x + u * b.ax + v * b.bx + z * b.cx, y: origin.y + u * b.ay + v * b.by + z * b.cy };
}

/**
 * The screen point of a tile's corner (u = v = z = 0) when its top centre (u = v = 0.5, z = 0) is
 * at `anchor`: the origin a sprite's boxes are drawn from.
 */
export function tileOrigin(anchor: Point, b: SpriteBasis): Point {
  return { x: anchor.x - 0.5 * (b.ax + b.bx), y: anchor.y - 0.5 * (b.ay + b.by) };
}

// ---------- boxes ----------

export type Face = 'top' | 'u' | 'v';

/** The side faces' light: +v (lower left, half lit) and +u (lower right, in shade). */
const LIGHT_V = 0.8;
const LIGHT_U = 0.6;

/** Whether the side lights are swapped: a frame drawn to be shown mirrored (see {@link drawMirrorLit}). */
let sidesSwappedNow = false;
/** How often a side face's light has been read: whether a drawing depends on which side is lit. */
let sideReads = 0;

/**
 * Light on each face: the sun stands high to the viewer's left (top 1, +v 0.8, +u 0.6). While a
 * frame is drawn to be shown mirrored the two sides' lights are swapped, so once flipped the screen's
 * lower left is still the lit side.
 */
export const FACE_LIGHT: Readonly<Record<Face, number>> = Object.freeze({
  top: 1,
  get v(): number {
    sideReads += 1;
    return sidesSwappedNow ? LIGHT_U : LIGHT_V;
  },
  get u(): number {
    sideReads += 1;
    return sidesSwappedNow ? LIGHT_V : LIGHT_U;
  },
});

/**
 * Run a drawing with the side faces' light as drawn (`mirrored` false) or swapped, for a frame that
 * will be flipped left to right (`mirrored` true). Answers whether the drawing read a side's light:
 * one that did not looks the same either way, so its mirror is a plain flip.
 */
export function drawMirrorLit(mirrored: boolean, draw: () => void): boolean {
  const was = sidesSwappedNow;
  const reads = sideReads;
  sidesSwappedNow = mirrored;
  try {
    draw();
  } finally {
    sidesSwappedNow = was;
  }
  return sideReads !== reads;
}

/** A colour as a face shows it. */
export function lit(face: Face, c: Rgb): Rgb {
  return shade(c, FACE_LIGHT[face]);
}

/** Whether the side lights are swapped now: a frame is being drawn to be shown mirrored ({@link drawMirrorLit}). */
export function sidesSwapped(): boolean {
  return sidesSwappedNow;
}

/**
 * A colour as a face shows it in a frame drawn to be shown mirrored, the side lights swapped: what
 * {@link lit} gives inside `drawMirrorLit(true, …)`. It counts as no read of a side's light.
 */
export function litSwapped(face: Face, c: Rgb): Rgb {
  return shade(c, face === 'top' ? 1 : face === 'u' ? LIGHT_V : LIGHT_U);
}

/** An axis-aligned box in view space: its low corner and its extent. */
export interface Box {
  readonly u: number;
  readonly v: number;
  readonly z: number;
  readonly du: number;
  readonly dv: number;
  readonly dz: number;
}

/**
 * A face pixel's colour: `a` and `b` are the pixel's place on the face, each 0 … 1. On the top `a`
 * runs along +u and `b` along +v; on the +u face `a` runs along +v and `b` down from the top edge;
 * on the +v face `a` runs along +u and `b` down. Return -1 for a hole.
 */
export type FaceShader = (face: Face, a: number, b: number, px: number, py: number) => number;

export const ALL_FACES: Readonly<Record<Face, boolean>> = Object.freeze({ top: true, u: true, v: true });

// ---------- the raster ----------

export class Raster {
  readonly data: Uint8ClampedArray;

  constructor(readonly width: number, readonly height: number) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 0 || height < 0) throw new RangeError(`raster: bad size ${width} x ${height}`);
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  /** Write a pixel, blended over what is there at `alpha` (0 … 1). Off the raster it does nothing. */
  set(x: number, y: number, c: Rgb, alpha = 1): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const at = (y * this.width + x) * 4;
    const d = this.data;
    if (alpha >= 1) {
      d[at] = red(c);
      d[at + 1] = green(c);
      d[at + 2] = blue(c);
      d[at + 3] = 255;
      return;
    }
    const a0 = (d[at + 3] as number) / 255;
    const outA = alpha + a0 * (1 - alpha);
    // Each channel: (src · alpha + dst · a0 · (1 − alpha)) / outA.
    d[at] = (red(c) * alpha + (d[at] as number) * a0 * (1 - alpha)) / outA;
    d[at + 1] = (green(c) * alpha + (d[at + 1] as number) * a0 * (1 - alpha)) / outA;
    d[at + 2] = (blue(c) * alpha + (d[at + 2] as number) * a0 * (1 - alpha)) / outA;
    d[at + 3] = outA * 255;
  }

  /** The colour and coverage (0 … 1) of a pixel; off the raster, transparent black. */
  get(x: number, y: number): { c: Rgb; a: number } {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return { c: 0, a: 0 };
    const at = (y * this.width + x) * 4;
    const d = this.data;
    return { c: rgbOf(d[at] as number, d[at + 1] as number, d[at + 2] as number), a: (d[at + 3] as number) / 255 };
  }

  /** The coverage byte of a pixel (0 off the raster). */
  alphaAt(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.data[(y * this.width + x) * 4 + 3] as number;
  }

  rect(x: number, y: number, w: number, h: number, c: Rgb, alpha = 1): void {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.set(x + i, y + j, c, alpha);
  }

  /** A one-pixel line (Bresenham); `dash` > 0 draws dashes of that many pixels. */
  line(x0: number, y0: number, x1: number, y1: number, c: Rgb, alpha = 1, dash = 0): void {
    x0 = Math.floor(x0);
    y0 = Math.floor(y0);
    x1 = Math.floor(x1);
    y1 = Math.floor(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let n = 0;
    for (;;) {
      if (dash === 0 || Math.floor(n / dash) % 2 === 0) this.set(x0, y0, c, alpha);
      n += 1;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** Draw `src` over this raster with its top-left at (x, y), each pixel at its own coverage times `alpha`. */
  draw(src: Raster, x: number, y: number, alpha = 1): void {
    for (let j = 0; j < src.height; j += 1) {
      for (let i = 0; i < src.width; i += 1) {
        const at = (j * src.width + i) * 4;
        const a = (src.data[at + 3] as number) / 255;
        if (a === 0) continue;
        // The bytes are whole channels already: no rounding or clamping to do.
        this.set(x + i, y + j, ((src.data[at] as number) << 16) | ((src.data[at + 1] as number) << 8) | (src.data[at + 2] as number), a * alpha);
      }
    }
  }

  /** Copy a rectangle of `src` into this raster at (x, y), bytes as they are (no blending). */
  blit(src: Raster, sx: number, sy: number, w: number, h: number, x: number, y: number): void {
    for (let j = 0; j < h; j += 1) {
      const from = ((sy + j) * src.width + sx) * 4;
      this.data.set(src.data.subarray(from, from + w * 4), ((y + j) * this.width + x) * 4);
    }
  }

  /** A copy of a rectangle of this raster; what lies off the raster is transparent. */
  crop(x: number, y: number, w: number, h: number): Raster {
    const out = new Raster(w, h);
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const sx = x + i;
        const sy = y + j;
        if (sx < 0 || sy < 0 || sx >= this.width || sy >= this.height) continue;
        const from = (sy * this.width + sx) * 4;
        const to = (j * w + i) * 4;
        for (let k = 0; k < 4; k += 1) out.data[to + k] = this.data[from + k] as number;
      }
    }
    return out;
  }

  /** This raster mirrored left to right. */
  flipped(): Raster {
    const out = new Raster(this.width, this.height);
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const from = (y * this.width + x) * 4;
        const to = (y * this.width + (this.width - 1 - x)) * 4;
        for (let k = 0; k < 4; k += 1) out.data[to + k] = this.data[from + k] as number;
      }
    }
    return out;
  }

  /** Nearest-neighbour scaling by a whole factor: pixel art stays crisp. */
  scaled(f: number): Raster {
    if (!Number.isInteger(f) || f < 1) throw new RangeError(`raster: bad scale ${f}`);
    const out = new Raster(this.width * f, this.height * f);
    for (let y = 0; y < out.height; y += 1) {
      for (let x = 0; x < out.width; x += 1) {
        const from = (Math.floor(y / f) * this.width + Math.floor(x / f)) * 4;
        const to = (y * out.width + x) * 4;
        for (let k = 0; k < 4; k += 1) out.data[to + k] = this.data[from + k] as number;
      }
    }
    return out;
  }

  /** 1 for every drawn pixel (any coverage), 0 for the rest, row by row: what an outline goes round. */
  drawnMask(): Uint8Array {
    const n = this.width * this.height;
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) out[i] = (this.data[i * 4 + 3] as number) > 0 ? 1 : 0;
    return out;
  }

  /** Whether any pixel is drawn. */
  empty(): boolean {
    for (let at = 3; at < this.data.length; at += 4) if ((this.data[at] as number) !== 0) return false;
    return true;
  }
}

// ---------- primitives ----------

/**
 * Draw the visible faces of a box under a basis, each pixel's face found by inverting the face's two
 * edge vectors, so the faces of a box never overlap and its edges fall on whole pixels. `faces`
 * limits which are drawn.
 */
export function drawBox(r: Raster, origin: Point, b: SpriteBasis, box: Box, shader: FaceShader, alpha = 1, faces: Readonly<Record<Face, boolean>> = ALL_FACES): void {
  const { u, v, z, du, dv, dz } = box;
  // The direction toward the viewer: the null vector of the projection, pointing up.
  let cu = b.bx * b.cy - b.cx * b.by;
  let cv = b.cx * b.ay - b.ax * b.cy;
  let cz = b.ax * b.by - b.bx * b.ay;
  if (cz < 0) {
    cu = -cu;
    cv = -cv;
    cz = -cz;
  }
  const eps = 1e-6 * (Math.abs(cu) + Math.abs(cv) + Math.abs(cz));
  type V3 = readonly [number, number, number];
  const lin = (e: V3): [number, number] => [e[0] * b.ax + e[1] * b.bx + e[2] * b.cx, e[0] * b.ay + e[1] * b.by + e[2] * b.cy];
  const list: { face: Face; o: V3; e1: V3; e2: V3 }[] = [];
  if (faces.top && dz >= 0 && cz > eps) list.push({ face: 'top', o: [u, v, z + dz], e1: [du, 0, 0], e2: [0, dv, 0] });
  if (faces.u && dz > 0 && cu > eps) list.push({ face: 'u', o: [u + du, v, z + dz], e1: [0, dv, 0], e2: [0, 0, -dz] });
  if (faces.v && dz > 0 && cv > eps) list.push({ face: 'v', o: [u, v + dv, z + dz], e1: [du, 0, 0], e2: [0, 0, -dz] });
  if (list.length === 0) return;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let k = 0; k < 8; k += 1) {
    const s = project(origin, b, k & 4 ? u + du : u, k & 2 ? v + dv : v, k & 1 ? z + dz : z);
    x0 = Math.min(x0, s.x);
    x1 = Math.max(x1, s.x);
    y0 = Math.min(y0, s.y);
    y1 = Math.max(y1, s.y);
  }
  // Each face's numbers, flat: its screen origin, its two edge vectors and their determinant.
  const faceOf: Face[] = [];
  const nums: number[] = [];
  for (const f of list) {
    const so = project(origin, b, f.o[0], f.o[1], f.o[2]);
    const s1 = lin(f.e1);
    const s2 = lin(f.e2);
    const det = s1[0] * s2[1] - s1[1] * s2[0];
    if (!(Math.abs(det) > 1e-9)) continue;
    faceOf.push(f.face);
    nums.push(so.x, so.y, s1[0], s1[1], s2[0], s2[1], det);
  }
  const n = faceOf.length;
  const xs = Math.floor(x0);
  const xe = Math.ceil(x1);
  // Each face's columns on a row, a pixel wider each way than where it lies: no pixel outside them
  // passes its test, so only they are tested, in the faces' order as before.
  const lo = [xe, xe, xe];
  const hi = [xs - 1, xs - 1, xs - 1];
  const span = [xs, xe - 1];
  for (let py = Math.floor(y0), ye = Math.ceil(y1); py < ye; py += 1) {
    let from = xe;
    let to = xs - 1;
    for (let k = 0; k < n; k += 1) {
      const o = k * 7;
      const qy = py + 0.5 - (nums[o + 1] as number);
      const det = nums[o + 6] as number;
      // a = (qx · s2y − qy · s2x) / det and b = (s1x · qy − s1y · qx) / det, with qx = px + 0.5 − sox.
      span[0] = xs;
      span[1] = xe - 1;
      narrowColumns(span, (nums[o + 5] as number) / det, ((0.5 - (nums[o] as number)) * (nums[o + 5] as number) - qy * (nums[o + 4] as number)) / det);
      narrowColumns(span, -(nums[o + 3] as number) / det, ((nums[o + 2] as number) * qy - (nums[o + 3] as number) * (0.5 - (nums[o] as number))) / det);
      const l = span[0] as number;
      const h = span[1] as number;
      lo[k] = l;
      hi[k] = h;
      if (l <= h) {
        if (l < from) from = l;
        if (h > to) to = h;
      }
    }
    for (let px = from; px <= to; px += 1) {
      for (let k = 0; k < n; k += 1) {
        if (px < (lo[k] as number) || px > (hi[k] as number)) continue;
        const o = k * 7;
        const qx = px + 0.5 - (nums[o] as number);
        const qy = py + 0.5 - (nums[o + 1] as number);
        const det = nums[o + 6] as number;
        const al = (qx * (nums[o + 5] as number) - qy * (nums[o + 4] as number)) / det;
        if (al < 0 || al >= 1) continue;
        const be = ((nums[o + 2] as number) * qy - (nums[o + 3] as number) * qx) / det;
        if (be < 0 || be >= 1) continue;
        const c = shader(faceOf[k] as Face, al, be, px, py);
        if (c >= 0) r.set(px, py, c, alpha);
        break;
      }
    }
  }
}

/** How far outside a face's exact interval a pixel's coordinate can still be found inside it, by rounding. */
const FACE_SPAN_SLACK = 1e-6;

/**
 * Narrow the columns `span` ([lo, hi], within the row's) to where a face's coordinate `k1·px + k0`
 * may lie in [0, 1): a column wider each way than the exact interval, so rounding never leaves a
 * pixel of the face outside it. Empty when lo > hi.
 */
function narrowColumns(span: number[], k1: number, k0: number): void {
  if (Math.abs(k1) < 1e-9) {
    // Level along the row: the whole row or none of it.
    if (k0 < -FACE_SPAN_SLACK || k0 >= 1 + FACE_SPAN_SLACK) span[0] = (span[1] as number) + 1;
    return;
  }
  const t0 = -k0 / k1;
  const t1 = (1 - k0) / k1;
  span[0] = Math.max(span[0] as number, Math.floor(Math.min(t0, t1)) - 1);
  span[1] = Math.min(span[1] as number, Math.ceil(Math.max(t0, t1)) + 1);
}

/** A box in one colour with its three lit faces (top 1, +v 0.8, +u 0.6). */
export function litBox(r: Raster, origin: Point, b: SpriteBasis, box: Box, c: Rgb, alpha = 1): void {
  drawBox(r, origin, b, box, (face) => lit(face, c), alpha);
}

/** The colour a cut top is laid in: one dark plane, faintly tinted by what was cut. */
export const CUT_COLOR: Rgb = 0x2a303c;

/** How far a cut top leans toward the colour of what was cut. */
export const CUT_TINT = 0.18;

/** How far the cut of an ore or gem vein leans toward its material's colour, so a vein reads at a glance. */
export const CUT_TINT_VEIN = 0.6;

/** How far a vein's hatching on the cut is lightened from its material's colour toward white. */
export const CUT_VEIN_LIGHT = 0.35;

/** How dark a cut top's hatching is, as a light level. */
export const CUT_HATCH = 0.72;

/**
 * The cut top of a box: one dark plane, hatched on every fourth diagonal and faintly tinted by the
 * colour of what was cut, so a cut reads as a cut and as a single level.
 */
export function cutTop(r: Raster, origin: Point, b: SpriteBasis, box: Box, c: Rgb, alpha = 1): void {
  const base = mix(CUT_COLOR, c, CUT_TINT);
  const hatch = shade(base, CUT_HATCH);
  drawBox(r, origin, b, { ...box, z: box.z + box.dz, dz: 0 }, (_face, _a, _b, px, py) => ((px + py) % 4 === 0 ? hatch : base), alpha, { top: true, u: false, v: false });
}

/** The outline colour: a near-black that reads on any ground. */
export const OUTLINE_COLOR: Rgb = 0x100c0a;

/**
 * A one-pixel dark outline round everything drawn: every empty pixel beside (four-neighbour) a
 * drawn one is filled with `c`. Drawn last, after the sprite.
 */
export function outline(r: Raster, c: Rgb = OUTLINE_COLOR, alpha = 1): void {
  const w = r.width;
  const h = r.height;
  const solid = r.drawnMask();
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (solid[y * w + x] === 1) continue;
      const near = (x > 0 && solid[y * w + x - 1] === 1) || (x < w - 1 && solid[y * w + x + 1] === 1) || (y > 0 && solid[(y - 1) * w + x] === 1) || (y < h - 1 && solid[(y + 1) * w + x] === 1);
      if (near) r.set(x, y, c, alpha);
    }
  }
}

/** A filled diamond: the top of a flat box spanning [u0, u1] × [v0, v1] at height z. */
export function diamond(r: Raster, origin: Point, b: SpriteBasis, u0: number, v0: number, u1: number, v1: number, z: number, c: Rgb, alpha = 1): void {
  drawBox(r, origin, b, { u: u0, v: v0, z, du: u1 - u0, dv: v1 - v0, dz: 0 }, () => c, alpha, { top: true, u: false, v: false });
}
