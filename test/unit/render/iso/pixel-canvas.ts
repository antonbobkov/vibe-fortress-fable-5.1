/**
 * A small software 2D canvas for the canvas backend's tests: the calls the backend makes (fills,
 * clears, blits scaled by a whole number with no smoothing, a clip rect, the opacity) on real RGBA
 * pixels; a clip is the union of the path's rects. Blending is source-over on straight alpha, rounded to bytes after each call, so a picture
 * drawn in another order, or composed in another grouping, comes out different, as a browser's can.
 * T-1185: a blit also composes `copy` (the source replaces the destination), `destination-in` (the
 * destination keeps the source's opacity) and `lighter` (the source added on), as the flash does.
 * T-1160: a canvas made with `originPath` blends as Chrome does a blit at less than full opacity,
 * unscaled, from its source's top-left pixel: on another path, which rounds otherwise (here the
 * opacity is cut to a byte first), so where a picture lies on its canvas shows in the pixels.
 */

import type { CanvasFactory, CanvasLike, Ctx2D, ImageDataLike } from '@platform/canvas';

interface Clip {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export class PixelCtx implements Ctx2D {
  fillStyle: string | CanvasGradient | CanvasPattern = '#000000';
  globalCompositeOperation = 'source-over';
  font = '';
  textAlign = 'start';
  textBaseline = 'alphabetic';
  imageSmoothingEnabled = true;
  globalAlpha = 1;
  /** The clip: the union of these rects. */
  private clipRects: Clip[];
  private readonly stack: { clip: Clip[]; alpha: number }[] = [];
  private path: Clip[] = [];

  constructor(readonly canvas: PixelCanvas) {
    this.clipRects = [{ x0: 0, y0: 0, x1: canvas.width, y1: canvas.height }];
  }

  save(): void {
    this.stack.push({ clip: this.clipRects, alpha: this.globalAlpha });
  }

  restore(): void {
    const s = this.stack.pop();
    if (s === undefined) return;
    this.clipRects = s.clip;
    this.globalAlpha = s.alpha;
  }

  beginPath(): void {
    this.path = [];
  }

  rect(x: number, y: number, w: number, h: number): void {
    this.path.push({ x0: x, y0: y, x1: x + w, y1: y + h });
  }

  clip(): void {
    const out: Clip[] = [];
    for (const c of this.clipRects) {
      for (const p of this.path) {
        const r = { x0: Math.max(c.x0, p.x0), y0: Math.max(c.y0, p.y0), x1: Math.min(c.x1, p.x1), y1: Math.min(c.y1, p.y1) };
        if (r.x1 > r.x0 && r.y1 > r.y0) out.push(r);
      }
    }
    this.clipRects = out;
  }

  private inClip(x: number, y: number): boolean {
    for (const c of this.clipRects) if (x >= c.x0 && y >= c.y0 && x < c.x1 && y < c.y1) return true;
    return false;
  }

  /** Blend one pixel of colour `(r, g, b)` at opacity `a` (0 … 1) into `(x, y)`, inside the clip. */
  private blend(x: number, y: number, r: number, g: number, b: number, a: number): void {
    if (!this.inClip(x, y) || x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height) return;
    const d = this.canvas.data;
    const at = (y * this.canvas.width + x) * 4;
    const op = this.globalCompositeOperation;
    if (op === 'copy') {
      d[at] = r;
      d[at + 1] = g;
      d[at + 2] = b;
      d[at + 3] = Math.round(a * 255);
      return;
    }
    if (op === 'destination-in') {
      d[at + 3] = Math.round((d[at + 3] as number) * a);
      return;
    }
    if (a <= 0) return;
    if (op === 'lighter') {
      // Straight colours of opaque pixels: the source's, by its opacity, added on.
      d[at] = Math.min(255, (d[at] as number) + Math.round(r * a));
      d[at + 1] = Math.min(255, (d[at + 1] as number) + Math.round(g * a));
      d[at + 2] = Math.min(255, (d[at + 2] as number) + Math.round(b * a));
      d[at + 3] = Math.min(255, (d[at + 3] as number) + Math.round(a * 255));
      return;
    }
    const da = (d[at + 3] as number) / 255;
    const oa = a + da * (1 - a);
    const mix = (s: number, t: number): number => (oa === 0 ? 0 : Math.round((s * a + t * da * (1 - a)) / oa));
    d[at] = mix(r, d[at] as number);
    d[at + 1] = mix(g, d[at + 1] as number);
    d[at + 2] = mix(b, d[at + 2] as number);
    d[at + 3] = Math.round(oa * 255);
  }

  private rgb(): [number, number, number] {
    const s = String(this.fillStyle);
    const n = Number.parseInt(s.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const [r, g, b] = this.rgb();
    for (let py = Math.round(y); py < Math.round(y + h); py += 1) for (let px = Math.round(x); px < Math.round(x + w); px += 1) this.blend(px, py, r, g, b, this.globalAlpha);
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    const d = this.canvas.data;
    for (let py = Math.max(Math.round(y), 0); py < Math.min(Math.round(y + h), this.canvas.height); py += 1) {
      for (let px = Math.max(Math.round(x), 0); px < Math.min(Math.round(x + w), this.canvas.width); px += 1) if (this.inClip(px, py)) d.fill(0, (py * this.canvas.width + px) * 4, (py * this.canvas.width + px) * 4 + 4);
    }
  }

  fillText(): void {}

  measureText(text: string): { width: number } {
    return { width: text.length * 8 };
  }

  getImageData(sx: number, sy: number, sw: number, sh: number): ImageDataLike {
    const data = new Uint8ClampedArray(sw * sh * 4);
    for (let y = 0; y < sh; y += 1) {
      for (let x = 0; x < sw; x += 1) {
        const from = ((sy + y) * this.canvas.width + sx + x) * 4;
        if (sx + x < 0 || sy + y < 0 || sx + x >= this.canvas.width || sy + y >= this.canvas.height) continue;
        data.set(this.canvas.data.subarray(from, from + 4), (y * sw + x) * 4);
      }
    }
    return { width: sw, height: sh, data };
  }

  createImageData(sw: number, sh: number): ImageDataLike {
    return { width: sw, height: sh, data: new Uint8ClampedArray(sw * sh * 4) };
  }

  putImageData(image: ImageDataLike, dx: number, dy: number): void {
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const tx = dx + x;
        const ty = dy + y;
        if (tx < 0 || ty < 0 || tx >= this.canvas.width || ty >= this.canvas.height) continue;
        const from = (y * image.width + x) * 4;
        this.canvas.data.set(image.data.subarray(from, from + 4), (ty * this.canvas.width + tx) * 4);
      }
    }
  }

  /** A blit whose size is the source's times a whole number (or 1), each source pixel a square of device pixels. */
  drawImage(image: unknown, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void {
    // A canvas drawn onto itself is drawn from a copy of itself, as a browser's is.
    const src = image === this.canvas ? Object.assign(Object.create(PixelCanvas.prototype) as PixelCanvas, { width: this.canvas.width, height: this.canvas.height, data: this.canvas.data.slice() }) : (image as PixelCanvas);
    const zx = dw / sw;
    const zy = dh / sh;
    const alpha = this.canvas.originPath && this.globalAlpha < 1 && sx === 0 && sy === 0 && zx === 1 && zy === 1 ? Math.floor(this.globalAlpha * 255) / 255 : this.globalAlpha;
    for (let j = 0; j < sh; j += 1) {
      for (let i = 0; i < sw; i += 1) {
        const x = sx + i;
        const y = sy + j;
        if (x < 0 || y < 0 || x >= src.width || y >= src.height) continue;
        const at = (y * src.width + x) * 4;
        const a = ((src.data[at + 3] as number) / 255) * alpha;
        if (a === 0 && this.globalCompositeOperation !== 'copy' && this.globalCompositeOperation !== 'destination-in') continue;
        for (let v = 0; v < zy; v += 1) for (let u = 0; u < zx; u += 1) this.blend(dx + i * zx + u, dy + j * zy + v, src.data[at] as number, src.data[at + 1] as number, src.data[at + 2] as number, a);
      }
    }
  }
}

export class PixelCanvas implements CanvasLike {
  readonly data: Uint8ClampedArray;
  private readonly ctx: PixelCtx;

  constructor(
    readonly width: number,
    readonly height: number,
    /** Whether it blends a blit from a source's top-left pixel on another path, as Chrome does (T-1160). */
    readonly originPath = false,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
    this.ctx = new PixelCtx(this);
  }

  getContext(_id: '2d'): PixelCtx {
    return this.ctx;
  }
}

export const pixelCanvasFactory: CanvasFactory = (w, h) => new PixelCanvas(w, h);

/** Canvases that blend a blit from a source's top-left pixel on another path, as Chrome does (T-1160). */
export const originPathCanvasFactory: CanvasFactory = (w, h) => new PixelCanvas(w, h, true);
