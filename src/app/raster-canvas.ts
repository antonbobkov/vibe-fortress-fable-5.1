/**
 * A 2D canvas that draws into an RGBA buffer, so a whole game in graphics mode can be drawn in Node
 * (`tooling.md` § Screenshots; `01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * It does what the painters and the glyph atlas ask of a canvas: opaque `#rrggbb` rectangles, image
 * data in and out, `drawImage` from another raster canvas at whole scales, the opacity
 * (`globalAlpha`) and a clip of rectangles: a path of several `rect`s clips to all of them together,
 * as a canvas does (the map painter's canvas backend clips to the map rect, and its frame composer
 * to the cells it draws again). Its `fillText` stamps the bundled font's design bitmaps, so the glyph atlas reads back the
 * real glyphs and a picture's words are the game's.
 */

import type { CanvasFactory, CanvasLike, Ctx2D, ImageDataLike } from '@platform/canvas';
import { glyphChars, type GlyphMask } from '@render/atlas';
import type { Registry } from '@core/registry';
import { ATLAS_FONT_DESIGN_PX } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import type { Picture } from './screenshot';

/** The bundled font's design bitmaps by character, from the font's bytes. */
export function fontMasksByChar(font: Uint8Array, registry: Registry): Map<string, GlyphMask> {
  const chars = glyphChars(registry);
  const masks = fontGlyphMasks(font, chars);
  const out = new Map<string, GlyphMask>();
  chars.forEach((ch, k) => {
    if (!out.has(ch)) out.set(ch, masks[k] as GlyphMask);
  });
  return out;
}

interface Clip {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export class RasterCtx implements Ctx2D {
  fillStyle: string | CanvasGradient | CanvasPattern = '#000000';
  globalCompositeOperation = 'source-over';
  globalAlpha = 1;
  font = '';
  textAlign = 'start';
  textBaseline = 'alphabetic';
  imageSmoothingEnabled = false;
  /** The clip: the rectangles whose union may be drawn in (null: the whole canvas), and their bounds. */
  private clipRects: readonly Clip[] | null = null;
  private clipBound: Clip | null = null;
  /** The rectangles of the path begun (null: none begun). */
  private path: Clip[] | null = null;
  private readonly saved: { alpha: number; clip: readonly Clip[] | null; bound: Clip | null; fill: string | CanvasGradient | CanvasPattern }[] = [];

  constructor(private readonly canvas: RasterCanvas, private readonly masks: ReadonlyMap<string, GlyphMask> | null) {}

  save(): void {
    this.saved.push({ alpha: this.globalAlpha, clip: this.clipRects, bound: this.clipBound, fill: this.fillStyle });
  }

  restore(): void {
    const s = this.saved.pop();
    if (s === undefined) return;
    this.globalAlpha = s.alpha;
    this.clipRects = s.clip;
    this.clipBound = s.bound;
    this.fillStyle = s.fill;
  }

  beginPath(): void {
    this.path = [];
  }

  /** A rectangle added to the path (a path begun by none is begun). */
  rect(x: number, y: number, w: number, h: number): void {
    (this.path ??= []).push({ x0: Math.round(x), y0: Math.round(y), x1: Math.round(x + w), y1: Math.round(y + h) });
  }

  /** The clip narrowed to the path's rectangles: what lies in both the clip and any of them. */
  clip(): void {
    const p = this.path;
    if (p === null) return;
    const c = this.clipRects;
    const out: Clip[] = [];
    for (const a of p) {
      if (c === null) {
        if (a.x1 > a.x0 && a.y1 > a.y0) out.push(a);
        continue;
      }
      for (const b of c) {
        const r = { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) };
        if (r.x1 > r.x0 && r.y1 > r.y0) out.push(r);
      }
    }
    this.clipRects = out;
    this.clipBound =
      out.length === 0
        ? { x0: 0, y0: 0, x1: 0, y1: 0 }
        : out.reduce((m, r) => ({ x0: Math.min(m.x0, r.x0), y0: Math.min(m.y0, r.y0), x1: Math.max(m.x1, r.x1), y1: Math.max(m.y1, r.y1) }));
  }

  private rgb(): [number, number, number] {
    const m = /^#([0-9a-f]{6})$/i.exec(String(this.fillStyle));
    if (m === null) throw new Error(`raster canvas: fillStyle ${String(this.fillStyle)} is not #rrggbb`);
    const v = parseInt(m[1] as string, 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  /** The pixels a rectangle covers, inside the canvas and the clip's bounds. */
  private span(x: number, y: number, w: number, h: number): [number, number, number, number] | null {
    const c = this.canvas;
    const k = this.clipBound;
    const x0 = Math.max(0, Math.round(x), k?.x0 ?? 0);
    const y0 = Math.max(0, Math.round(y), k?.y0 ?? 0);
    const x1 = Math.min(c.width, Math.round(x + w), k?.x1 ?? c.width);
    const y1 = Math.min(c.height, Math.round(y + h), k?.y1 ?? c.height);
    return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
  }

  /** Whether the clip is one rectangle or none: every pixel within its bounds may be drawn. */
  private simpleClip(): boolean {
    return this.clipRects === null || this.clipRects.length <= 1;
  }

  private inClip(px: number, py: number): boolean {
    const rects = this.clipRects;
    if (rects === null) return true;
    for (const k of rects) if (px >= k.x0 && px < k.x1 && py >= k.y0 && py < k.y1) return true;
    return false;
  }

  /** Blend one pixel of colour at an opacity of 0..255 over what is there. */
  private blend(to: number, r: number, g: number, b: number, a: number): void {
    const d = this.canvas.data;
    if (a >= 255) {
      d[to] = r;
      d[to + 1] = g;
      d[to + 2] = b;
      d[to + 3] = 255;
      return;
    }
    d[to] = Math.round((r * a + (d[to] as number) * (255 - a)) / 255);
    d[to + 1] = Math.round((g * a + (d[to + 1] as number) * (255 - a)) / 255);
    d[to + 2] = Math.round((b * a + (d[to + 2] as number) * (255 - a)) / 255);
    d[to + 3] = Math.max(d[to + 3] as number, a);
  }

  private alpha255(): number {
    return Math.round(Math.max(0, Math.min(1, this.globalAlpha)) * 255);
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    const s = this.span(x, y, w, h);
    if (s === null) return;
    const simple = this.simpleClip();
    for (let yy = s[1]; yy < s[3]; yy += 1) {
      if (simple) this.canvas.data.fill(0, (yy * this.canvas.width + s[0]) * 4, (yy * this.canvas.width + s[2]) * 4);
      else for (let xx = s[0]; xx < s[2]; xx += 1) if (this.inClip(xx, yy)) this.canvas.data.fill(0, (yy * this.canvas.width + xx) * 4, (yy * this.canvas.width + xx + 1) * 4);
    }
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const s = this.span(x, y, w, h);
    if (s === null) return;
    const [r, g, b] = this.rgb();
    const a = this.alpha255();
    if (a === 0) return;
    const simple = this.simpleClip();
    for (let yy = s[1]; yy < s[3]; yy += 1) {
      for (let xx = s[0]; xx < s[2]; xx += 1) if (simple || this.inClip(xx, yy)) this.blend((yy * this.canvas.width + xx) * 4, r, g, b, a);
    }
  }

  /** One character at its design bitmap, scaled to the font size, centred on the point. */
  fillText(text: string, cx: number, cy: number): void {
    const mask = this.masks?.get(text);
    if (mask === undefined) return;
    const size = Number(/(\d+)px/.exec(this.font)?.[1] ?? 16);
    const scale = size / ATLAS_FONT_DESIGN_PX;
    const x0 = Math.round(cx - size / 2);
    const y0 = Math.round(cy - size / 2);
    for (let y = 0; y < ATLAS_FONT_DESIGN_PX; y += 1) {
      for (let x = 0; x < ATLAS_FONT_DESIGN_PX; x += 1) {
        if (mask[y * ATLAS_FONT_DESIGN_PX + x] === 1) this.fillRect(x0 + x * scale, y0 + y * scale, scale, scale);
      }
    }
  }

  measureText(text: string): { width: number } {
    const size = Number(/(\d+)px/.exec(this.font)?.[1] ?? 16);
    return { width: Array.from(text).length * size };
  }

  getImageData(sx: number, sy: number, sw: number, sh: number): ImageDataLike {
    const out = new Uint8ClampedArray(sw * sh * 4);
    const c = this.canvas;
    for (let y = 0; y < sh; y += 1) {
      for (let x = 0; x < sw; x += 1) {
        const px = sx + x;
        const py = sy + y;
        if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue;
        const from = (py * c.width + px) * 4;
        out.set(c.data.subarray(from, from + 4), (y * sw + x) * 4);
      }
    }
    return { width: sw, height: sh, data: out };
  }

  createImageData(sw: number, sh: number): ImageDataLike {
    return { width: sw, height: sh, data: new Uint8ClampedArray(sw * sh * 4) };
  }

  /** Image data written as it is: no opacity, no clip (as a canvas does). */
  putImageData(image: ImageDataLike, dx: number, dy: number): void {
    const c = this.canvas;
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const px = dx + x;
        const py = dy + y;
        if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue;
        const from = (y * image.width + x) * 4;
        c.data.set(image.data.subarray(from, from + 4), (py * c.width + px) * 4);
      }
    }
  }

  /** A rectangle of another raster canvas, scaled to whole pixels by the nearest source pixel, at the opacity. */
  drawImage(image: unknown, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void {
    if (!(image instanceof RasterCanvas)) throw new Error('raster canvas: drawImage needs a raster canvas');
    const c = this.canvas;
    // A canvas drawn onto itself is drawn from a copy of itself, as a browser's is: a pan moves the composer's base so.
    const s = image === c ? image.data.slice() : image.data;
    const ga = this.alpha255();
    if (ga === 0) return;
    const ox = Math.round(dx);
    const oy = Math.round(dy);
    const w = Math.round(dw);
    const h = Math.round(dh);
    for (let y = 0; y < h; y += 1) {
      const py = oy + y;
      if (py < 0 || py >= c.height) continue;
      const qy = Math.floor(sy + (y * sh) / h);
      if (qy < 0 || qy >= image.height) continue;
      for (let x = 0; x < w; x += 1) {
        const px = ox + x;
        if (px < 0 || px >= c.width || !this.inClip(px, py)) continue;
        const qx = Math.floor(sx + (x * sw) / w);
        if (qx < 0 || qx >= image.width) continue;
        const from = (qy * image.width + qx) * 4;
        const a = Math.round(((s[from + 3] as number) * ga) / 255);
        if (a === 0) continue;
        this.blend((py * c.width + px) * 4, s[from] as number, s[from + 1] as number, s[from + 2] as number, a);
      }
    }
  }
}

export class RasterCanvas implements CanvasLike {
  private w: number;
  private h: number;
  data: Uint8ClampedArray;
  readonly ctx: RasterCtx;

  constructor(width: number, height: number, masks: ReadonlyMap<string, GlyphMask> | null = null) {
    this.w = width;
    this.h = height;
    this.data = new Uint8ClampedArray(width * height * 4);
    this.ctx = new RasterCtx(this, masks);
  }

  get width(): number {
    return this.w;
  }

  set width(v: number) {
    this.w = v;
    this.data = new Uint8ClampedArray(this.w * this.h * 4);
  }

  get height(): number {
    return this.h;
  }

  set height(v: number) {
    this.h = v;
    this.data = new Uint8ClampedArray(this.w * this.h * 4);
  }

  getContext(_id: '2d'): Ctx2D | null {
    return this.ctx;
  }

  /** The pixel at (x, y) as `0xrrggbb`. */
  pixel(x: number, y: number): number {
    const k = (y * this.w + x) * 4;
    return ((this.data[k] as number) << 16) | ((this.data[k + 1] as number) << 8) | (this.data[k + 2] as number);
  }

  /** The buffer as a picture for `encodePng`. */
  picture(): Picture {
    const rgb = new Uint8Array(this.w * this.h * 3);
    for (let k = 0, j = 0; k < this.data.length; k += 4, j += 3) {
      rgb[j] = this.data[k] as number;
      rgb[j + 1] = this.data[k + 1] as number;
      rgb[j + 2] = this.data[k + 2] as number;
    }
    return { width: this.w, height: this.h, rgb };
  }
}

/** A factory of raster canvases that all draw text in the same font. */
export function rasterCanvasFactory(masks: ReadonlyMap<string, GlyphMask> | null): CanvasFactory {
  return (width, height) => new RasterCanvas(width, height, masks);
}
