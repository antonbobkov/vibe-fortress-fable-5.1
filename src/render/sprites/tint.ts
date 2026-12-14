/**
 * Material tinting (23 § Graphical mode › Materials).
 *
 * A sprite whose `tint` is `'material'` or `'species'` is drawn once, in neutral greys; at draw time
 * it is coloured by the material's (or the species') palette colour by multiplying: each channel of
 * a pixel times the colour's channel over 255, so a white pixel takes the colour exactly and a
 * shaded face's grey shades it as it would shade the colour. Coverage is kept.
 *
 * A frame's accent and glow layers (`SpritePaint`) are frames of their own, drawn over it: the
 * accent tinted by the light step alone, the glow as it is.
 *
 * A creature of a dark species is drawn with a **rim**: the pixels just inside its outline are
 * tinted by its colour lifted toward `text` ({@link rimColor}) instead of by its colour, so it reads
 * against dark ground and at night (23 § Graphical mode › Creatures).
 *
 * The raster backend tints per pixel ({@link tintPixel}). The canvas backend draws tinted frames
 * from shared pages (`render/iso/tint-sheet.ts`), and from a {@link TintCache} those with no room
 * there: one canvas per (frame, colour, rim), kept in an LRU of `SPRITE_TINT_CACHE`.
 */

import type { CanvasFactory, CanvasLike } from '@platform/canvas';
import { blue, green, red, type Rgb } from '../palette';
import { CREATURE_RIM_LIFT, CREATURE_RIM_LUMINANCE, SPRITE_TINT_CACHE } from '../constants';
import { Raster } from './raster';

/** One channel of a grey `g` tinted by one channel `c` of the colour. */
export function tintChannel(g: number, c: number): number {
  return Math.round((g * c) / 255);
}

/** A pixel's colour tinted by `color`. */
export function tintPixel(pixel: Rgb, color: Rgb): Rgb {
  return (tintChannel(red(pixel), red(color)) << 16) | (tintChannel(green(pixel), green(color)) << 8) | tintChannel(blue(pixel), blue(color));
}

/** Tint RGBA bytes in place; the pixels `rim` marks (one byte a pixel) by `rimColor` instead. */
export function tintBytes(data: Uint8ClampedArray, color: Rgb, rim: Uint8Array | null = null, rimColor: Rgb = color): void {
  for (let at = 0; at < data.length; at += 4) {
    if ((data[at + 3] as number) === 0) continue;
    const c = rim !== null && rim[at >> 2] === 1 ? rimColor : color;
    data[at] = tintChannel(data[at] as number, red(c));
    data[at + 1] = tintChannel(data[at + 1] as number, green(c));
    data[at + 2] = tintChannel(data[at + 2] as number, blue(c));
  }
}

/** A tinted copy of a raster; with `rim`, its rim ({@link rimMask}) tinted by that colour. */
export function tintRaster(src: Raster, color: Rgb, rim: Rgb | null = null): Raster {
  const out = new Raster(src.width, src.height);
  out.data.set(src.data);
  tintBytes(out.data, color, rim === null ? null : rimMask(src), rim ?? color);
  return out;
}

/** The relative luminance of a colour, 0 … 1 (sRGB channels made linear, weighted 0.2126, 0.7152, 0.0722). */
export function luminance(c: Rgb): number {
  const lin = (v: number): number => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(red(c)) + 0.7152 * lin(green(c)) + 0.0722 * lin(blue(c));
}

/**
 * The rim a creature of colour `color` is drawn with, or null when it needs none: under
 * `CREATURE_RIM_LUMINANCE`, its colour moved `CREATURE_RIM_LIFT` of the way toward `text`.
 */
export function rimColor(color: Rgb, text: Rgb): Rgb | null {
  if (luminance(color) >= CREATURE_RIM_LUMINANCE) return null;
  const mixC = (a: number, b: number): number => Math.round(a + (b - a) * CREATURE_RIM_LIFT);
  return (mixC(red(color), red(text)) << 16) | (mixC(green(color), green(text)) << 8) | mixC(blue(color), blue(text));
}

/**
 * A frame's rim, one byte a pixel (1 on it): its opaque pixels just inside its outline. The outline
 * is the ring of opaque pixels with a four-neighbour that is not opaque (or the frame's edge); the
 * rim is every other opaque pixel with a four-neighbour on the outline.
 */
export function rimMask(src: Raster): Uint8Array {
  const w = src.width;
  const h = src.height;
  const d = src.data;
  const opaque = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && (d[(y * w + x) * 4 + 3] as number) === 255;
  const edge = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (opaque(x, y) && !(opaque(x - 1, y) && opaque(x + 1, y) && opaque(x, y - 1) && opaque(x, y + 1))) edge[y * w + x] = 1;
    }
  }
  const onEdge = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && edge[y * w + x] === 1;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!opaque(x, y) || edge[y * w + x] === 1) continue;
      if (onEdge(x - 1, y) || onEdge(x + 1, y) || onEdge(x, y - 1) || onEdge(x, y + 1)) out[y * w + x] = 1;
    }
  }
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
 * The clear columns at the left of a tinted frame's canvas of its own: the frame never lies at its
 * canvas's top-left pixel, which a browser blends from on another path when it is drawn at less than
 * full opacity (`render/iso/canvas-pages.ts` ORIGIN_SKIP, T-1160).
 */
export const TINT_CANVAS_LEFT = 1;

/**
 * Tinted frames by (frame, colour), in an LRU of `SPRITE_TINT_CACHE`: a raster each, and a canvas
 * each when a `CanvasFactory` is given (the canvas backend).
 */
export class TintCache {
  private readonly rasters: Lru<string, Raster>;
  private readonly canvases: Lru<string, CanvasLike>;
  /** How many tinted canvases it has made. */
  canvasesMade = 0;

  constructor(private readonly factory: CanvasFactory | null = null, capacity = SPRITE_TINT_CACHE) {
    this.rasters = new Lru(capacity);
    this.canvases = new Lru(capacity);
  }

  private static key(id: number, color: Rgb, rim: Rgb | null): string {
    return rim === null ? `${id}:${color & 0xffffff}` : `${id}:${color & 0xffffff}:${rim & 0xffffff}`;
  }

  /**
   * The keys made, by frame and colour (with no rim), so asking again makes no string: a frame is
   * asked for every time it is drawn. Forgotten once there are four times the LRU's capacity.
   */
  private readonly keys = new Map<number, Map<number, string>>();
  private keysMade = 0;

  private keyOf(id: number, color: Rgb, rim: Rgb | null): string {
    if (rim !== null) return TintCache.key(id, color, rim);
    let byColor = this.keys.get(id);
    if (byColor === undefined) {
      byColor = new Map();
      this.keys.set(id, byColor);
    }
    const c = color & 0xffffff;
    let key = byColor.get(c);
    if (key === undefined) {
      if (this.keysMade >= 4 * this.canvases.capacity) {
        this.keys.clear();
        this.keysMade = 0;
        this.keys.set(id, byColor);
      }
      key = TintCache.key(id, color, null);
      byColor.set(c, key);
      this.keysMade += 1;
    }
    return key;
  }

  /** The frame tinted by `color` (its rim by `rim`), made on a miss. */
  raster(src: TintSource, color: Rgb, rim: Rgb | null = null): Raster {
    const key = this.keyOf(src.id, color, rim);
    const hit = this.rasters.get(key);
    if (hit !== undefined) return hit;
    const made = tintRaster(src.pixels(), color, rim);
    this.rasters.set(key, made);
    return made;
  }

  /** The frame tinted by `color` (its rim by `rim`) on a canvas of its own, made on a miss; needs a factory. The frame lies {@link TINT_CANVAS_LEFT} px in from its left. */
  canvas(src: TintSource, color: Rgb, rim: Rgb | null = null): CanvasLike {
    if (this.factory === null) throw new Error('tint: no canvas factory');
    const key = this.keyOf(src.id, color, rim);
    const hit = this.canvases.get(key);
    if (hit !== undefined) return hit;
    const r = tintRaster(src.pixels(), color, rim);
    this.canvasesMade += 1;
    const canvas = this.factory(TINT_CANVAS_LEFT + r.width, r.height);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('tint: no 2d context');
    const image = ctx.createImageData(r.width, r.height);
    image.data.set(r.data);
    ctx.putImageData(image, TINT_CANVAS_LEFT, 0);
    this.canvases.set(key, canvas);
    return canvas;
  }

  /** Whether the frame tinted by `color` (its rim by `rim`) is held on a canvas, without touching its place in the LRU. */
  hasCanvas(id: number, color: Rgb, rim: Rgb | null = null): boolean {
    return this.canvases.has(this.keyOf(id, color, rim));
  }

  /** The frame `id` tinted by `color` (its rim by `rim`) when it is held on a canvas (kept as the most recently used), else undefined: {@link canvas} with no source to make. */
  heldCanvas(id: number, color: Rgb, rim: Rgb | null = null): CanvasLike | undefined {
    return this.canvases.get(this.keyOf(id, color, rim));
  }

  /** Tinted frames held (rasters and canvases). */
  get size(): number {
    return this.rasters.size + this.canvases.size;
  }
}
