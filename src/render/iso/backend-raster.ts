/**
 * The raster backend: a draw list into an RGBA buffer, with no canvas
 * (`01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * The unit tests, the picture goldens and the screenshots of the graphical mode draw through it in
 * Node. It draws what the canvas backend draws: every op at whole pixels, scaled by the list's
 * whole-number zoom with no smoothing, a sprite tinted per pixel by multiplying (`tint.ts`) and its
 * accent and glow layers over it as the op says (`SpriteOp.light`), a shaded diamond pixel by pixel,
 * each pixel blended over what is under it at its coverage times the op's opacity.
 */

import { blue, green, red, type Rgb } from '../palette';
import type { FrameRef, SpriteAtlas } from '../sprites/atlas';
import { Raster } from '../sprites/raster';
import { rimMask, tintChannel } from '../sprites/tint';
import { type Bounds, type DrawList, type DrawOp, flashed, flashMask, inDiamond, shadeAlpha } from './draw-list';
import { SILHOUETTE_ALPHA, silhouettePixels } from './silhouette';

/** Draws lists into rasters; keeps the atlas frames it has cut out. */
export class RasterBackend {
  private readonly frames = new Map<number, Raster>();
  private readonly rims = new Map<number, Uint8Array>();

  constructor(private readonly atlas: SpriteAtlas) {}

  /** The list drawn into a new raster of its view's size (or into `out`, from its top left). */
  draw(list: DrawList, out: Raster = new Raster(list.viewW, list.viewH)): Raster {
    this.lit(out, list);
    // The same view in the light being passed to, laid over it; then a flash, over both.
    if (list.over !== undefined) overRaster(out, this.lit(new Raster(list.viewW, list.viewH), list.over.list), list.over.share);
    if (list.flash !== undefined && list.flash.length > 0) flashRaster(out, list);
    return out;
  }

  /** A list drawn in its own light alone, with no flash. */
  private lit(out: Raster, list: DrawList): Raster {
    out.rect(0, 0, list.viewW, list.viewH, list.background);
    for (const level of list.levels) {
      for (const layer of level.layers) for (const op of layer.ops) this.op(out, list, op);
      for (const op of level.moving) this.op(out, list, op);
    }
    for (const op of list.top) this.op(out, list, op);
    return out;
  }

  private pixels(frame: FrameRef): Raster {
    let r = this.frames.get(frame.id);
    if (r === undefined) {
      r = this.atlas.packedPixels(frame);
      this.frames.set(frame.id, r);
    }
    return r;
  }

  private rimOf(frame: FrameRef): Uint8Array {
    let m = this.rims.get(frame.id);
    if (m === undefined) {
      m = rimMask(this.pixels(frame));
      this.rims.set(frame.id, m);
    }
    return m;
  }

  /** One layer of a sprite at world px `(x, y)`, tinted per pixel by `tint` (null: as it is), its rim by `rim`: its packed cut, at its place in the frame. */
  private layer(out: Raster, list: DrawList, f: FrameRef, x: number, y: number, tint: Rgb | null, alpha: number, rim: Rgb | null = null, clip?: Bounds): void {
    const z = list.zoom;
    const { w, h } = f.cut;
    const left = x - f.anchor.x + f.cut.x;
    const top = y - f.anchor.y + f.cut.y;
    const sx = list.originX + left * z;
    const sy = list.originY + top * z;
    if (w === 0 || h === 0 || sx >= out.width || sy >= out.height || sx + w * z <= 0 || sy + h * z <= 0) return;
    const d = this.pixels(f).data;
    const rims = rim === null ? null : this.rimOf(f);
    // The cut's part within the clip (a static picture drawn again over a moving one), in cut px.
    const i0 = clip === undefined ? 0 : Math.max(0, clip.x0 - left);
    const i1 = clip === undefined ? w : Math.min(w, clip.x1 - left);
    const j0 = clip === undefined ? 0 : Math.max(0, clip.y0 - top);
    const j1 = clip === undefined ? h : Math.min(h, clip.y1 - top);
    for (let j = j0; j < j1; j += 1) {
      for (let i = i0; i < i1; i += 1) {
        const at = (j * w + i) * 4;
        const a = (d[at + 3] as number) / 255;
        if (a === 0) continue;
        let r = d[at] as number;
        let g = d[at + 1] as number;
        let b = d[at + 2] as number;
        const t = rims !== null && rims[j * w + i] === 1 ? rim : tint;
        if (t !== null) {
          r = tintChannel(r, red(t));
          g = tintChannel(g, green(t));
          b = tintChannel(b, blue(t));
        }
        const c = (r << 16) | (g << 8) | b;
        const x0 = sx + i * z;
        const y0 = sy + j * z;
        for (let q = 0; q < z; q += 1) for (let p = 0; p < z; p += 1) out.set(x0 + p, y0 + q, c, a * alpha);
      }
    }
  }

  /** One op at the list's camera: world px `(x, y)` lands on `origin + (x, y) × zoom`. */
  op(out: Raster, list: DrawList, op: DrawOp): void {
    const z = list.zoom;
    const block = (wx: number, wy: number, c: Rgb, a: number): void => {
      const x0 = list.originX + wx * z;
      const y0 = list.originY + wy * z;
      if (x0 >= out.width || y0 >= out.height || x0 + z <= 0 || y0 + z <= 0) return;
      for (let j = 0; j < z; j += 1) for (let i = 0; i < z; i += 1) out.set(x0 + i, y0 + j, c, a);
    };
    switch (op.kind) {
      case 'sprite': {
        // The frame tinted; with the light step, its accent lit only by it and its glow as it is, else both tinted too.
        const f = op.frame;
        this.layer(out, list, f, op.x, op.y, op.tint, op.alpha, op.rim ?? null, op.clip);
        if (f.accent !== undefined) this.layer(out, list, f.accent, op.x, op.y, op.light === undefined ? op.tint : op.light, op.alpha, null, op.clip);
        if (f.glow !== undefined) this.layer(out, list, f.glow, op.x, op.y, op.light === undefined ? op.tint : null, op.alpha, null, op.clip);
        return;
      }
      case 'diamond': {
        const x0 = Math.floor(op.x - op.w / 2);
        const y0 = Math.floor(op.y - op.h / 2);
        for (let wy = y0; wy <= y0 + op.h; wy += 1) {
          for (let wx = x0; wx <= x0 + op.w; wx += 1) {
            if (!inDiamond(wx, wy, op.x, op.y, op.w, op.h)) continue;
            if (!op.fill && diamondInterior(wx, wy, op)) continue;
            block(wx, wy, op.color, op.fill && op.shade !== undefined ? shadeAlpha(wx, wy, op, op.shade) : op.alpha);
          }
        }
        return;
      }
      case 'line':
        linePixels(op.x0, op.y0, op.x1, op.y1, op.dash, (wx, wy) => block(wx, wy, op.color, op.alpha));
        return;
      case 'silhouette': {
        const s = silhouettePixels(this.atlas, op);
        for (let j = 0; j < s.h; j += 1) {
          for (let i = 0; i < s.w; i += 1) {
            const k = s.px[j * s.w + i] as number;
            if (k !== 0) block(s.x0 + i, s.y0 + j, op.color, ((SILHOUETTE_ALPHA[k] as number) / 255) * op.alpha);
          }
        }
        return;
      }
    }
  }
}

/** A view in the light being passed to (`DrawList.over`) laid over the same view, every pixel at `share`. */
export function overRaster(out: Raster, over: Raster, share: number): void {
  const w = Math.min(out.width, over.width);
  const h = Math.min(out.height, over.height);
  for (let y = 0; y < h; y += 1) {
    let p = y * out.width * 4;
    let q = y * over.width * 4;
    for (let x = 0; x < w; x += 1, p += 4, q += 4) {
      for (let c = 0; c < 3; c += 1) out.data[p + c] = Math.round((out.data[p + c] as number) * (1 - share) + (over.data[q + c] as number) * share);
    }
  }
}

/**
 * A flash frame's outdoor pictures added over themselves (`DrawList.flash`): each pixel of the view
 * whose world px the flash's mask holds, every channel {@link flashed}.
 */
export function flashRaster(out: Raster, list: DrawList): void {
  const z = list.zoom;
  const wx0 = Math.floor(-list.originX / z);
  const wy0 = Math.floor(-list.originY / z);
  const ww = Math.ceil((list.viewW - list.originX) / z) - wx0 + 1;
  const wh = Math.ceil((list.viewH - list.originY) / z) - wy0 + 1;
  const mask = flashMask(list.flash ?? [], wx0, wy0, ww, wh);
  const d = out.data;
  for (let y = 0; y < Math.min(list.viewH, out.height); y += 1) {
    const my = (Math.floor((y - list.originY) / z) - wy0) * ww;
    for (let x = 0; x < Math.min(list.viewW, out.width); x += 1) {
      if (mask[my + Math.floor((x - list.originX) / z) - wx0] !== 1) continue;
      const at = (y * out.width + x) * 4;
      d[at] = flashed(d[at] as number);
      d[at + 1] = flashed(d[at + 1] as number);
      d[at + 2] = flashed(d[at + 2] as number);
    }
  }
}

/** A pixel of a diamond all four of whose neighbours are in it too: not on its outline. */
export function diamondInterior(wx: number, wy: number, op: { x: number; y: number; w: number; h: number }): boolean {
  return inDiamond(wx - 1, wy, op.x, op.y, op.w, op.h) && inDiamond(wx + 1, wy, op.x, op.y, op.w, op.h)
    && inDiamond(wx, wy - 1, op.x, op.y, op.w, op.h) && inDiamond(wx, wy + 1, op.x, op.y, op.w, op.h);
}

/** The pixels of a one-pixel line (Bresenham), with dashes of `dash` px when it is above 0. */
export function linePixels(x0: number, y0: number, x1: number, y1: number, dash: number, put: (x: number, y: number) => void): void {
  let x = Math.floor(x0);
  let y = Math.floor(y0);
  const xe = Math.floor(x1);
  const ye = Math.floor(y1);
  const dx = Math.abs(xe - x);
  const dy = -Math.abs(ye - y);
  const sx = x < xe ? 1 : -1;
  const sy = y < ye ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; ; n += 1) {
    if (dash <= 0 || Math.floor(n / dash) % 2 === 0) put(x, y);
    if (x === xe && y === ye) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}
