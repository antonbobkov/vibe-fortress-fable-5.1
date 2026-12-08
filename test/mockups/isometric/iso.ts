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

/**
 * A general projection's screen vectors for one unit of u, of v and of z. The classic 2:1 isometric
 * is the default and needs none; the interactive demo's top-down view sets one (`setProjection`).
 */
export interface Basis {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly cx: number;
  readonly cy: number;
}

/** The basis new projections take; null is the classic isometric. */
export let BASIS: Basis | null = null;

/** Draw at `k` times the base geometry (live bindings: every importer sees the change). */
export function setGeometry(k: number): void {
  K = k;
  TW = 32 * k;
  TH = 16 * k;
  ZH = 20 * k;
  BASIS = null;
}

/**
 * The 3/4 top-down view: square-ish tiles 32 wide and 24 deep, the map's rows straight across the
 * screen, and a level only 12 pixels tall, so a wall shows its top and a short front face and hides
 * little behind it. `iso` is the classic 2:1 isometric.
 */
export const TOP_DOWN: Basis = { ax: 32, ay: 0, bx: 0, by: 24, cx: 0, cy: -12 };

export function setProjection(kind: 'iso' | 'top', k = 1): void {
  setGeometry(k);
  if (kind === 'top') {
    BASIS = { ax: TOP_DOWN.ax * k, ay: 0, bx: 0, by: TOP_DOWN.by * k, cx: 0, cy: TOP_DOWN.cy * k };
    TW = 32 * k;
    TH = 24 * k;
    ZH = 12 * k;
  }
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
  /** A general projection; the classic isometric when absent. */
  readonly b?: Basis;
}

export function project(p: Projection, u: number, v: number, z: number): { x: number; y: number } {
  const b = p.b;
  if (b !== undefined) return { x: p.ox + u * b.ax + v * b.bx + (z - p.zRef) * b.cx, y: p.oy + u * b.ay + v * b.by + (z - p.zRef) * b.cy };
  return { x: p.ox + (u - v) * 16 * p.k, y: p.oy + (u + v) * 8 * p.k - (z - p.zRef) * 20 * p.k };
}

/** The current projection's basis (the classic isometric's at scale K when none is set). */
export function basisNow(): Basis {
  return BASIS ?? { ax: 16 * K, ay: 8 * K, bx: -16 * K, by: 8 * K, cx: 0, cy: -20 * K };
}

/** A box drawn under a general projection: each visible face found by inverting its two edge vectors. */
function drawBoxGeneral(r: Raster, p: Projection, b: Basis, box: Box, shader: FaceShader, alpha: number, faces: Readonly<Record<Face, boolean>>): void {
  const { u, v, z, du, dv, dz } = box;
  // The direction toward the viewer: the null vector of the projection, pointing up.
  let cu = b.bx * b.cy - b.cx * b.by, cv = b.cx * b.ay - b.ax * b.cy, cz = b.ax * b.by - b.bx * b.ay;
  if (cz < 0) { cu = -cu; cv = -cv; cz = -cz; }
  const eps = 1e-6 * (Math.abs(cu) + Math.abs(cv) + Math.abs(cz));
  const lin = (eu: number, ev: number, ez: number): [number, number] => [eu * b.ax + ev * b.bx + ez * b.cx, eu * b.ay + ev * b.by + ez * b.cy];
  const list: { face: Face; o: [number, number, number]; e1: [number, number, number]; e2: [number, number, number]; id: number }[] = [];
  if (faces.top && dz >= 0 && cz > eps) list.push({ face: 'top', o: [u, v, z + dz], e1: [du, 0, 0], e2: [0, dv, 0], id: 0 });
  if (faces.u && dz > 0 && cu > eps) list.push({ face: 'u', o: [u + du, v, z + dz], e1: [0, dv, 0], e2: [0, 0, -dz], id: 1 });
  if (faces.v && dz > 0 && cv > eps) list.push({ face: 'v', o: [u, v + dv, z + dz], e1: [du, 0, 0], e2: [0, 0, -dz], id: 2 });
  if (list.length === 0) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const cu2 of [u, u + du]) for (const cv2 of [v, v + dv]) for (const cz2 of [z, z + dz]) {
    const s = project(p, cu2, cv2, cz2);
    x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
  }
  const prepared = list.map((f) => {
    const so = project(p, f.o[0], f.o[1], f.o[2]);
    const s1 = lin(...f.e1), s2 = lin(...f.e2);
    const det = s1[0] * s2[1] - s1[1] * s2[0];
    return { ...f, so, s1, s2, det };
  }).filter((f) => Math.abs(f.det) > 1e-9);
  for (let py = Math.floor(y0); py < Math.ceil(y1); py += 1) {
    for (let px = Math.floor(x0); px < Math.ceil(x1); px += 1) {
      for (const f of prepared) {
        const qx = px + 0.5 - f.so.x, qy = py + 0.5 - f.so.y;
        const al = (qx * f.s2[1] - qy * f.s2[0]) / f.det;
        const be = (f.s1[0] * qy - f.s1[1] * qx) / f.det;
        if (al < 0 || al >= 1 || be < 0 || be >= 1) continue;
        const c = shader(f.face, al, be, px, py);
        if (c >= 0) {
          r.set(px, py, c, alpha);
          if (alpha >= 0.5) r.mark(px, py, f.o[0] + al * f.e1[0] + be * f.e2[0], f.o[1] + al * f.e1[1] + be * f.e2[1], f.o[2] + al * f.e1[2] + be * f.e2[2], f.id);
        }
        break;
      }
    }
  }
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
  if (p.b !== undefined) {
    drawBoxGeneral(r, p, p.b, box, shader, alpha, faces);
    return;
  }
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
