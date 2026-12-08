/**
 * Material tinting (23 § Graphical mode › Materials).
 *
 * A sprite whose `tint` is `'material'` or `'species'` is drawn once, in neutral greys; at draw time
 * it is coloured by the material's (or the species') palette colour by multiplying: each channel of
 * a pixel times the colour's channel over 255, so a white pixel takes the colour exactly and a
 * shaded face's grey shades it as it would shade the colour. Coverage is kept.
 *
 * The raster backend tints per pixel ({@link tintPixel}). The canvas backend draws tinted frames
 * from a {@link TintCache}: one canvas per (frame, colour), kept in an LRU of `SPRITE_TINT_CACHE`.
 */

import type { CanvasFactory, CanvasLike } from '@platform/canvas';
import { blue, green, red, type Rgb } from '../palette';
import { SPRITE_TINT_CACHE } from '../constants';
import { Raster } from './raster';

/** One channel of a grey `g` tinted by one channel `c` of the colour. */
export function tintChannel(g: number, c: number): number {
  return Math.round((g * c) / 255);
}

/** A pixel's colour tinted by `color`. */
export function tintPixel(pixel: Rgb, color: Rgb): Rgb {
  return (tintChannel(red(pixel), red(color)) << 16) | (tintChannel(green(pixel), green(color)) << 8) | tintChannel(blue(pixel), blue(color));
}

/** Tint RGBA bytes in place. */
export function tintBytes(data: Uint8ClampedArray, color: Rgb): void {
  const cr = red(color);
  const cg = green(color);
  const cb = blue(color);
  for (let at = 0; at < data.length; at += 4) {
    if ((data[at + 3] as number) === 0) continue;
    data[at] = tintChannel(data[at] as number, cr);
    data[at + 1] = tintChannel(data[at + 1] as number, cg);
    data[at + 2] = tintChannel(data[at + 2] as number, cb);
  }
}

/** A tinted copy of a raster. */
export function tintRaster(src: Raster, color: Rgb): Raster {
  const out = new Raster(src.width, src.height);
  out.data.set(src.data);
  tintBytes(out.data, color);
  return out;
}

/** A small LRU: the least recently used entry goes when it is full. */
export class Lru<K, V> {
  private readonly map = new Map<K, V>();

  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError(`lru: bad capacity ${capacity}`);
  }

  get(key: K): V | undefined {
    const v = this.map.get(key);
    if (v === undefined) return undefined;
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }

  set(key: K, value: V): void {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) {
      const oldest = this.map.keys().next();
      if (oldest.done !== true) this.map.delete(oldest.value);
    }
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  get size(): number {
    return this.map.size;
  }
}

/** What a tinted frame is made from: the frame's id and its pixels, untinted and unflipped. */
export interface TintSource {
  readonly id: number;
  pixels(): Raster;
}

/**
 * Tinted frames by (frame, colour), in an LRU of `SPRITE_TINT_CACHE`: a raster each, and a canvas
 * each when a `CanvasFactory` is given (the canvas backend).
 */
export class TintCache {
  private readonly rasters: Lru<string, Raster>;
  private readonly canvases: Lru<string, CanvasLike>;

  constructor(private readonly factory: CanvasFactory | null = null, capacity = SPRITE_TINT_CACHE) {
    this.rasters = new Lru(capacity);
    this.canvases = new Lru(capacity);
  }

  private static key(id: number, color: Rgb): string {
    return `${id}:${color & 0xffffff}`;
  }

  /** The frame tinted by `color`, made on a miss. */
  raster(src: TintSource, color: Rgb): Raster {
    const key = TintCache.key(src.id, color);
    const hit = this.rasters.get(key);
    if (hit !== undefined) return hit;
    const made = tintRaster(src.pixels(), color);
    this.rasters.set(key, made);
    return made;
  }

  /** The frame tinted by `color` on a canvas of its size, made on a miss; needs a factory. */
  canvas(src: TintSource, color: Rgb): CanvasLike {
    if (this.factory === null) throw new Error('tint: no canvas factory');
    const key = TintCache.key(src.id, color);
    const hit = this.canvases.get(key);
    if (hit !== undefined) return hit;
    const r = tintRaster(src.pixels(), color);
    const canvas = this.factory(r.width, r.height);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('tint: no 2d context');
    const image = ctx.createImageData(r.width, r.height);
    image.data.set(r.data);
    ctx.putImageData(image, 0, 0);
    this.canvases.set(key, canvas);
    return canvas;
  }

  /** Tinted frames held (rasters and canvases). */
  get size(): number {
    return this.rasters.size + this.canvases.size;
  }
}
