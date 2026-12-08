/**
 * A 2D canvas that draws into an RGBA buffer, for the graphical interface's tests and picture
 * goldens (`01-architecture/graphical-mode.md` § Testing: the graphical mode is drawn in Node).
 *
 * It does what the painter and the glyph atlas ask of a canvas: opaque `#rrggbb` rectangles, image
 * data in and out, and `drawImage` from another raster canvas at whole scales with alpha. Its
 * `fillText` stamps the bundled font's design bitmaps (`gameGlyphMasks`), so the atlas reads back
 * the real glyphs and a picture's words are the game's.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Registry } from '@core/registry';
import type { CanvasFactory, CanvasLike, Ctx2D, ImageDataLike } from '@platform/canvas';
import { gameGlyphMasks, type Picture } from '@app/screenshot';
import { glyphChars, type GlyphMask } from '@render/atlas';
import { ATLAS_FONT_DESIGN_PX } from '@render/constants';

/** The bundled font, from the repository root (the tests run there). */
const FONT = resolve('src/assets/unscii-8.ttf');

/** The bundled font's design bitmaps by character. */
export function fontMasks(registry: Registry): Map<string, GlyphMask> {
  const chars = glyphChars(registry);
  const masks = gameGlyphMasks(new Uint8Array(readFileSync(FONT)), registry);
  const out = new Map<string, GlyphMask>();
  chars.forEach((ch, k) => {
    if (!out.has(ch)) out.set(ch, masks[k] as GlyphMask);
  });
  return out;
}

export class RasterCtx implements Ctx2D {
  fillStyle: string | CanvasGradient | CanvasPattern = '#000000';
  globalCompositeOperation = 'source-over';
  font = '';
  textAlign = 'start';
  textBaseline = 'alphabetic';
  imageSmoothingEnabled = false;

  constructor(private readonly canvas: RasterCanvas, private readonly masks: ReadonlyMap<string, GlyphMask> | null) {}

  private rgb(): [number, number, number] {
    const m = /^#([0-9a-f]{6})$/i.exec(String(this.fillStyle));
    if (m === null) throw new Error(`raster canvas: fillStyle ${String(this.fillStyle)} is not #rrggbb`);
    const v = parseInt(m[1] as string, 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  private span(x: number, y: number, w: number, h: number): [number, number, number, number] | null {
    const c = this.canvas;
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(c.width, Math.round(x + w));
    const y1 = Math.min(c.height, Math.round(y + h));
    return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    const s = this.span(x, y, w, h);
    if (s === null) return;
    for (let yy = s[1]; yy < s[3]; yy += 1) this.canvas.data.fill(0, (yy * this.canvas.width + s[0]) * 4, (yy * this.canvas.width + s[2]) * 4);
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const s = this.span(x, y, w, h);
    if (s === null) return;
    const [r, g, b] = this.rgb();
    const d = this.canvas.data;
    for (let yy = s[1]; yy < s[3]; yy += 1) {
      for (let xx = s[0]; xx < s[2]; xx += 1) {
        const k = (yy * this.canvas.width + xx) * 4;
        d[k] = r;
        d[k + 1] = g;
        d[k + 2] = b;
        d[k + 3] = 255;
      }
    }
  }

  /** One character at its design bitmap, scaled to the font size, centred on the point. */
  fillText(text: string, cx: number, cy: number): void {
    const mask = this.masks?.get(text);
    if (mask === undefined) return;
    const size = Number(/(\d+)px/.exec(this.font)?.[1] ?? 16);
    const scale = size / ATLAS_FONT_DESIGN_PX;
    const [r, g, b] = this.rgb();
    const x0 = Math.round(cx - size / 2);
    const y0 = Math.round(cy - size / 2);
    for (let y = 0; y < ATLAS_FONT_DESIGN_PX; y += 1) {
      for (let x = 0; x < ATLAS_FONT_DESIGN_PX; x += 1) {
        if (mask[y * ATLAS_FONT_DESIGN_PX + x] !== 1) continue;
        this.fillStyle = `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
        this.fillRect(x0 + x * scale, y0 + y * scale, scale, scale);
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

  drawImage(image: unknown, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void {
    if (!(image instanceof RasterCanvas)) throw new Error('raster canvas: drawImage needs a raster canvas');
    const c = this.canvas;
    const d = c.data;
    const s = image.data;
    for (let y = 0; y < dh; y += 1) {
      const py = dy + y;
      if (py < 0 || py >= c.height) continue;
      const qy = sy + Math.floor((y * sh) / dh);
      if (qy < 0 || qy >= image.height) continue;
      for (let x = 0; x < dw; x += 1) {
        const px = dx + x;
        if (px < 0 || px >= c.width) continue;
        const qx = sx + Math.floor((x * sw) / dw);
        if (qx < 0 || qx >= image.width) continue;
        const from = (qy * image.width + qx) * 4;
        const a = s[from + 3] as number;
        if (a === 0) continue;
        const to = (py * c.width + px) * 4;
        if (a === 255) {
          d[to] = s[from] as number;
          d[to + 1] = s[from + 1] as number;
          d[to + 2] = s[from + 2] as number;
          d[to + 3] = 255;
        } else {
          for (let k = 0; k < 3; k += 1) d[to + k] = Math.round(((s[from + k] as number) * a + (d[to + k] as number) * (255 - a)) / 255);
          d[to + 3] = Math.max(d[to + 3] as number, a);
        }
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
