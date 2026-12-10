/**
 * A small software 2D canvas for the canvas backend's tests: the calls the backend makes (fills,
 * clears, blits scaled by a whole number with no smoothing, a clip rect, the opacity) on real RGBA
 * pixels. Blending is source-over on straight alpha, rounded to bytes after each call, so a picture
 * drawn in another order, or composed in another grouping, comes out different, as a browser's can.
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
  private clipRect: Clip;
  private readonly stack: { clip: Clip; alpha: number }[] = [];
  private path: Clip | null = null;

  constructor(readonly canvas: PixelCanvas) {
    this.clipRect = { x0: 0, y0: 0, x1: canvas.width, y1: canvas.height };
  }

  save(): void {
    this.stack.push({ clip: { ...this.clipRect }, alpha: this.globalAlpha });
  }

  restore(): void {
    const s = this.stack.pop();
    if (s === undefined) return;
    this.clipRect = s.clip;
    this.globalAlpha = s.alpha;
  }

  beginPath(): void {
    this.path = null;
  }

  rect(x: number, y: number, w: number, h: number): void {
    this.path = { x0: x, y0: y, x1: x + w, y1: y + h };
  }

  clip(): void {
    const p = this.path;
    if (p === null) return;
    const c = this.clipRect;
    this.clipRect = { x0: Math.max(c.x0, p.x0), y0: Math.max(c.y0, p.y0), x1: Math.min(c.x1, p.x1), y1: Math.min(c.y1, p.y1) };
  }

  /** Blend one pixel of colour `(r, g, b)` at opacity `a` (0 … 1) into `(x, y)`, inside the clip. */
  private blend(x: number, y: number, r: number, g: number, b: number, a: number): void {
    const c = this.clipRect;
    if (x < c.x0 || y < c.y0 || x >= c.x1 || y >= c.y1 || x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height || a <= 0) return;
    const d = this.canvas.data;
    const at = (y * this.canvas.width + x) * 4;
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
    const c = this.clipRect;
    const d = this.canvas.data;
    for (let py = Math.max(c.y0, Math.round(y), 0); py < Math.min(c.y1, Math.round(y + h), this.canvas.height); py += 1) {
      for (let px = Math.max(c.x0, Math.round(x), 0); px < Math.min(c.x1, Math.round(x + w), this.canvas.width); px += 1) d.fill(0, (py * this.canvas.width + px) * 4, (py * this.canvas.width + px) * 4 + 4);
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
    const src = image as PixelCanvas;
    const zx = dw / sw;
    const zy = dh / sh;
    for (let j = 0; j < sh; j += 1) {
      for (let i = 0; i < sw; i += 1) {
        const x = sx + i;
        const y = sy + j;
        if (x < 0 || y < 0 || x >= src.width || y >= src.height) continue;
        const at = (y * src.width + x) * 4;
        const a = ((src.data[at + 3] as number) / 255) * this.globalAlpha;
        if (a === 0) continue;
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
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
    this.ctx = new PixelCtx(this);
  }

  getContext(_id: '2d'): PixelCtx {
    return this.ctx;
  }
}

export const pixelCanvasFactory: CanvasFactory = (w, h) => new PixelCanvas(w, h);
