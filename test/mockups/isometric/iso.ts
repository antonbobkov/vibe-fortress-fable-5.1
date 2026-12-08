/**
 * T-921: the mock's 2:1 isometric projection and its one drawing primitive, an axis-aligned box.
 *
 * View space is the world turned by the camera: `u` runs toward the screen's lower right, `v`
 * toward its lower left and `z` up. A point projects to
 *
 *     sx = ox + (u - v) · TW/2        sy = oy + (u + v) · TH/2 - (z - zRef) · ZH
 *
 * so a tile's top is a 32 × 16 diamond and a level is ZH pixels tall. The viewer looks from +u,
 * +v and +z, so a box shows three faces: its top, its +u face (lower right, in shade) and its +v
 * face (lower left, half lit). Every pixel of a box is found by inverting the projection for each
 * face, so the faces of a box never overlap and its edges fall on whole pixels.
 */

import { type Raster, type Rgb, shade } from './raster';

/** The geometry's scale: 1 is the 32 x 16 diamond; a style may draw at 2 or 4 and resample. */
export let K = 1;
export let TW = 32;
export let TH = 16;
export let ZH = 20;

/** Draw at `k` times the base geometry (live bindings: every importer sees the change). */
export function setGeometry(k: number): void {
  K = k;
  TW = 32 * k;
  TH = 16 * k;
  ZH = 20 * k;
}

export type Face = 'top' | 'u' | 'v';

/** Light on each face: the sun stands high to the viewer's left. */
export const LIGHT: Readonly<Record<Face, number>> = { top: 1, v: 0.8, u: 0.6 };

export function lit(face: Face, c: Rgb): Rgb {
  return shade(c, LIGHT[face]);
}

export interface Projection {
  readonly ox: number;
  readonly oy: number;
  readonly zRef: number;
  /** The geometry scale the picture was drawn at. */
  readonly k: number;
}

export function project(p: Projection, u: number, v: number, z: number): { x: number; y: number } {
  return { x: p.ox + (u - v) * 16 * p.k, y: p.oy + (u + v) * 8 * p.k - (z - p.zRef) * 20 * p.k };
}

/**
 * A face pixel's colour: `a` and `b` are the pixel's place on the face, each 0 … 1. On the top
 * `a` runs along +u and `b` along +v; on the +u face `a` runs along +v and `b` down from the top
 * edge; on the +v face `a` runs along +u and `b` down. Return -1 for a hole.
 */
export type FaceShader = (face: Face, a: number, b: number, px: number, py: number) => Rgb;

export interface Box {
  readonly u: number;
  readonly v: number;
  readonly z: number;
  readonly du: number;
  readonly dv: number;
  readonly dz: number;
}

/** Draw the visible faces of a box; `faces` limits which are drawn. */
export function drawBox(r: Raster, p: Projection, box: Box, shader: FaceShader, alpha = 1, faces: Readonly<Record<Face, boolean>> = ALL_FACES): void {
  const { u, v, z, du, dv, dz } = box;
  const hw = TW / 2, hh = TH / 2;
  // The screen bounds of the box's hexagon.
  const left = p.ox + (u - (v + dv)) * hw;
  const right = p.ox + (u + du - v) * hw;
  const top = p.oy + (u + v) * hh - (z + dz - p.zRef) * ZH;
  const bottom = p.oy + (u + du + v + dv) * hh - (z - p.zRef) * ZH;
  const x0 = Math.floor(left), x1 = Math.ceil(right), y0 = Math.floor(top), y1 = Math.ceil(bottom);
  const zt = z + dz - p.zRef;
  const zb = z - p.zRef;
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const X = (px + 0.5 - p.ox) / hw;
      const Y = (py + 0.5 - p.oy) / hh;
      // Top: u - v = X, u + v = Y + zt·ZH/hh.
      if (faces.top && dz >= 0) {
        const s = Y + (zt * ZH) / hh;
        const fu = (X + s) / 2, fv = (s - X) / 2;
        if (fu >= u && fu < u + du && fv >= v && fv < v + dv) {
          const c = shader('top', (fu - u) / du, (fv - v) / dv, px, py);
          if (c >= 0) {
            r.set(px, py, c, alpha);
            if (alpha >= 0.5) r.mark(px, py, fu, fv, zt + p.zRef, 0);
          }
          continue;
        }
      }
      if (dz <= 0) continue;
      // +u face at u = u + du: v = u' - X; height from u' + v = Y + h·ZH/hh.
      if (faces.u) {
        const ut = u + du;
        const fv = ut - X;
        if (fv >= v && fv < v + dv) {
          const h = ((ut + fv - Y) * hh) / ZH; // the face point's z above zRef
          if (h >= zb && h < zt) {
            const c = shader('u', (fv - v) / dv, (zt - h) / dz, px, py);
            if (c >= 0) {
              r.set(px, py, c, alpha);
              if (alpha >= 0.5) r.mark(px, py, ut, fv, h + p.zRef, 1);
            }
            continue;
          }
        }
      }
      if (faces.v) {
        const vt = v + dv;
        const fu = X + vt;
        if (fu >= u && fu < u + du) {
          const h = ((fu + vt - Y) * hh) / ZH;
          if (h >= zb && h < zt) {
            const c = shader('v', (fu - u) / du, (zt - h) / dz, px, py);
            if (c >= 0) {
              r.set(px, py, c, alpha);
              if (alpha >= 0.5) r.mark(px, py, fu, vt, h + p.zRef, 2);
            }
          }
        }
      }
    }
  }
}

export const ALL_FACES: Readonly<Record<Face, boolean>> = { top: true, u: true, v: true };

/** A box in plain colours, lit by face. */
export function solidBox(r: Raster, p: Projection, box: Box, c: Rgb, alpha = 1, outline = false): void {
  drawBox(r, p, box, (face, a, b) => {
    let col = lit(face, c);
    if (outline) {
      const edge = face === 'top' ? a < 0.08 || b < 0.08 || a > 0.92 || b > 0.92 : a > 0.9 || b > 0.9;
      if (edge) col = shade(col, face === 'top' ? 1.15 : 0.75);
    }
    return col;
  }, alpha);
}
