/**
 * The raster backend: a draw list into an RGBA buffer, with no canvas
 * (`01-architecture/graphical-mode.md` § Draw lists and backends).
 *
 * The unit tests, the picture goldens and the screenshots of the graphical mode draw through it in
 * Node. It draws what the canvas backend draws: every op at whole pixels, scaled by the list's
 * whole-number zoom with no smoothing, a sprite tinted per pixel by multiplying (`tint.ts`), each
 * pixel blended over what is under it at its coverage times the op's opacity.
 */

import { blue, green, red, type Rgb } from '../palette';
import type { SpriteAtlas } from '../sprites/atlas';
import { Raster } from '../sprites/raster';
import { tintChannel } from '../sprites/tint';
import { type DrawList, type DrawOp, inDiamond } from './draw-list';

/** Draws lists into rasters; keeps the atlas frames it has cut out. */
export class RasterBackend {
  private readonly frames = new Map<number, Raster>();

  constructor(private readonly atlas: SpriteAtlas) {}

  /** The list drawn into a new raster of its view's size (or into `out`, from its top left). */
  draw(list: DrawList, out: Raster = new Raster(list.viewW, list.viewH)): Raster {
    out.rect(0, 0, list.viewW, list.viewH, list.background);
    for (const level of list.levels) {
      for (const layer of level.layers) for (const op of layer.ops) this.op(out, list, op);
      for (const op of level.moving) this.op(out, list, op);
    }
    for (const op of list.top) this.op(out, list, op);
    return out;
  }

  private pixels(op: DrawOp & { kind: 'sprite' }): Raster {
    let r = this.frames.get(op.frame.id);
    if (r === undefined) {
      r = this.atlas.pixels(op.frame);
      this.frames.set(op.frame.id, r);
    }
    return r;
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
        const f = op.frame;
        const left = op.x - f.anchor.x;
        const top = op.y - f.anchor.y;
        const sx = list.originX + left * z;
        const sy = list.originY + top * z;
        if (sx >= out.width || sy >= out.height || sx + f.w * z <= 0 || sy + f.h * z <= 0) return;
        const src = this.pixels(op);
        const d = src.data;
        const tint = op.tint;
        const c = op.clip;
        const i0 = c === undefined ? 0 : Math.max(0, c.x0 - left);
        const i1 = c === undefined ? f.w : Math.min(f.w, c.x1 - left);
        const j0 = c === undefined ? 0 : Math.max(0, c.y0 - top);
        const j1 = c === undefined ? f.h : Math.min(f.h, c.y1 - top);
        for (let j = j0; j < j1; j += 1) {
          for (let i = i0; i < i1; i += 1) {
            const at = (j * f.w + i) * 4;
            const a = (d[at + 3] as number) / 255;
            if (a === 0) continue;
            let r = d[at] as number;
            let g = d[at + 1] as number;
            let b = d[at + 2] as number;
            if (tint !== null) {
              r = tintChannel(r, red(tint));
              g = tintChannel(g, green(tint));
              b = tintChannel(b, blue(tint));
            }
            block(left + i, top + j, (r << 16) | (g << 8) | b, a * op.alpha);
          }
        }
        return;
      }
      case 'diamond': {
        const x0 = Math.floor(op.x - op.w / 2);
        const y0 = Math.floor(op.y - op.h / 2);
        for (let wy = y0; wy <= y0 + op.h; wy += 1) {
          for (let wx = x0; wx <= x0 + op.w; wx += 1) {
            if (!inDiamond(wx, wy, op.x, op.y, op.w, op.h)) continue;
            if (!op.fill && diamondInterior(wx, wy, op)) continue;
            block(wx, wy, op.color, op.alpha);
          }
        }
        return;
      }
      case 'line':
        linePixels(op.x0, op.y0, op.x1, op.y1, op.dash, (wx, wy) => block(wx, wy, op.color, op.alpha));
        return;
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
