/**
 * T-921: a plain RGBA pixel buffer for the isometric mock, with the few drawing operations the
 * mock's code-drawn tiles need (pixels, blends, lines, rectangles, nearest-neighbour scaling) and
 * the conversion to the `Picture` that `src/app/screenshot.ts`'s `encodePng` writes. No canvas
 * library: every pixel of every tile is set here by code.
 */

import type { Picture } from '@app/screenshot';

/** A colour as 0xRRGGBB. */
export type Rgb = number;

export const rOf = (c: Rgb): number => (c >> 16) & 0xff;
export const gOf = (c: Rgb): number => (c >> 8) & 0xff;
export const bOf = (c: Rgb): number => c & 0xff;
const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
export const rgb = (r: number, g: number, b: number): Rgb => (clamp(r) << 16) | (clamp(g) << 8) | clamp(b);

/** Every channel times `f` (a light level: above 1 brightens). */
export function shade(c: Rgb, f: number): Rgb {
  return rgb(rOf(c) * f, gOf(c) * f, bOf(c) * f);
}

/** `a` moved `t` of the way toward `b`. */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return rgb(rOf(a) + (rOf(b) - rOf(a)) * t, gOf(a) + (gOf(b) - gOf(a)) * t, bOf(a) + (bOf(b) - bOf(a)) * t);
}

export function parseHex(hex: string): Rgb {
  return parseInt(hex.replace('#', ''), 16) & 0xffffff;
}

/** A deterministic hash of integers to [0, 1): the mock's only source of "noise". */
export function hash01(...ns: number[]): number {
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

export class Raster {
  readonly data: Uint8ClampedArray;
  /**
   * Optional: for each pixel, the view-space point (u, v, z) of the surface drawn there and its face
   * (0 top, 1 the +u face, 2 the +v face); NaN where nothing was drawn. The styles' lighting and line
   * work read it. Sprites drawn with `set` leave the surface under them.
   */
  pos: Float32Array | null = null;
  constructor(readonly width: number, readonly height: number) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  enablePos(): void {
    this.pos = new Float32Array(this.width * this.height * 4).fill(Number.NaN);
  }

  /** Record the surface point drawn at a pixel. */
  mark(x: number, y: number, u: number, v: number, z: number, face: number): void {
    const pos = this.pos;
    if (pos === null || x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const at = (y * this.width + x) * 4;
    pos[at] = u;
    pos[at + 1] = v;
    pos[at + 2] = z;
    pos[at + 3] = face;
  }

  /** Write a pixel, blended over what is there at `alpha` (0 … 1). */
  set(x: number, y: number, c: Rgb, alpha = 1): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0) return;
    const at = (y * this.width + x) * 4;
    const d = this.data;
    if (alpha >= 1 || d[at + 3] === 0) {
      if (alpha >= 1) {
        d[at] = rOf(c);
        d[at + 1] = gOf(c);
        d[at + 2] = bOf(c);
        d[at + 3] = 255;
        return;
      }
    }
    const a0 = (d[at + 3] as number) / 255;
    const outA = alpha + a0 * (1 - alpha);
    const blend = (src: number, dst: number): number => (src * alpha + dst * a0 * (1 - alpha)) / outA;
    d[at] = blend(rOf(c), d[at] as number);
    d[at + 1] = blend(gOf(c), d[at + 1] as number);
    d[at + 2] = blend(bOf(c), d[at + 2] as number);
    d[at + 3] = outA * 255;
  }

  get(x: number, y: number): { c: Rgb; a: number } {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return { c: 0, a: 0 };
    const at = (y * this.width + x) * 4;
    const d = this.data;
    return { c: rgb(d[at] as number, d[at + 1] as number, d[at + 2] as number), a: (d[at + 3] as number) / 255 };
  }

  rect(x: number, y: number, w: number, h: number, c: Rgb, alpha = 1): void {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.set(x + i, y + j, c, alpha);
  }

  /** A one-pixel line (Bresenham). */
  line(x0: number, y0: number, x1: number, y1: number, c: Rgb, alpha = 1, dash = 0): void {
    x0 |= 0;
    y0 |= 0;
    x1 |= 0;
    y1 |= 0;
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

  /** Draw `src` over this raster at (x, y), each of its pixels at its own alpha times `alpha`. */
  draw(src: Raster, x: number, y: number, alpha = 1): void {
    for (let j = 0; j < src.height; j += 1) {
      for (let i = 0; i < src.width; i += 1) {
        const at = (j * src.width + i) * 4;
        const a = (src.data[at + 3] as number) / 255;
        if (a === 0) continue;
        this.set(x + i, y + j, rgb(src.data[at] as number, src.data[at + 1] as number, src.data[at + 2] as number), a * alpha);
      }
    }
  }

  /** The smallest rectangle holding every pixel that is not transparent. */
  bounds(): { x: number; y: number; w: number; h: number } {
    let x0 = this.width, y0 = this.height, x1 = -1, y1 = -1;
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        if ((this.data[(y * this.width + x) * 4 + 3] as number) === 0) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    return x1 < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  /** A copy of a rectangle of this raster, with `pad` transparent pixels round it. */
  crop(x: number, y: number, w: number, h: number, pad = 0): Raster {
    const out = new Raster(w + 2 * pad, h + 2 * pad);
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const sx = x + i, sy = y + j;
        if (sx < 0 || sy < 0 || sx >= this.width || sy >= this.height) continue;
        const from = (sy * this.width + sx) * 4;
        const to = ((j + pad) * out.width + i + pad) * 4;
        for (let k = 0; k < 4; k += 1) out.data[to + k] = this.data[from + k] as number;
      }
    }
    return out;
  }

  /** Nearest-neighbour scaling by a whole factor: pixel art stays crisp. */
  scaled(f: number): Raster {
    const out = new Raster(this.width * f, this.height * f);
    for (let y = 0; y < out.height; y += 1) {
      for (let x = 0; x < out.width; x += 1) {
        const from = (((y / f) | 0) * this.width + ((x / f) | 0)) * 4;
        const to = (y * out.width + x) * 4;
        for (let k = 0; k < 4; k += 1) out.data[to + k] = this.data[from + k] as number;
      }
    }
    return out;
  }

  /** Resized to w x h by averaging the source area under each pixel (for shrinking). */
  resized(w: number, h: number): Raster {
    const out = new Raster(w, h);
    const fx = this.width / w, fy = this.height / h;
    for (let y = 0; y < h; y += 1) {
      const sy0 = Math.floor(y * fy), sy1 = Math.max(sy0 + 1, Math.floor((y + 1) * fy));
      for (let x = 0; x < w; x += 1) {
        const sx0 = Math.floor(x * fx), sx1 = Math.max(sx0 + 1, Math.floor((x + 1) * fx));
        let r = 0, g = 0, b = 0, a = 0, n = 0;
        for (let j = sy0; j < sy1 && j < this.height; j += 1) for (let i = sx0; i < sx1 && i < this.width; i += 1) {
          const at = (j * this.width + i) * 4;
          const al = (this.data[at + 3] as number) / 255;
          r += (this.data[at] as number) * al;
          g += (this.data[at + 1] as number) * al;
          b += (this.data[at + 2] as number) * al;
          a += al;
          n += 1;
        }
        const to = (y * w + x) * 4;
        if (a > 0) {
          out.data[to] = r / a;
          out.data[to + 1] = g / a;
          out.data[to + 2] = b / a;
        }
        out.data[to + 3] = (a / Math.max(1, n)) * 255;
      }
    }
    return out;
  }

  /** The picture `encodePng` takes: this raster over a vertical gradient background. */
  toPicture(top: Rgb, bottom: Rgb = top): Picture {
    const out = new Uint8Array(this.width * this.height * 3);
    for (let y = 0; y < this.height; y += 1) {
      const bg = mix(top, bottom, this.height <= 1 ? 0 : y / (this.height - 1));
      for (let x = 0; x < this.width; x += 1) {
        const at = (y * this.width + x) * 4;
        const a = (this.data[at + 3] as number) / 255;
        const o = (y * this.width + x) * 3;
        out[o] = clamp((this.data[at] as number) * a + rOf(bg) * (1 - a));
        out[o + 1] = clamp((this.data[at + 1] as number) * a + gOf(bg) * (1 - a));
        out[o + 2] = clamp((this.data[at + 2] as number) * a + bOf(bg) * (1 - a));
      }
    }
    return { width: this.width, height: this.height, rgb: out };
  }
}
