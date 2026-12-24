/**
 * T-949: the goods batch's art: every item row that is not gear (food and drink, seeds, plants and
 * their products, bars and fuel, blocks and logs, stone, gems, crafts, textiles, medical supplies,
 * powders, farm goods and remains), lying on a tile's floor, in the classic code-drawn style of
 * 23 § Graphical mode (lit tops, sides at 0.8 and 0.6, a one-pixel dark outline, whole pixels).
 *
 * - **Keys.** Each row is drawn under `item:<id>`; the stackable rows of food, bars, blocks, logs
 *   and seed have a pile under `pile:<id>` (the items layer's pile for a stack of more than one,
 *   beside the generic `pile:generic`); the categories only these rows have are drawn as
 *   `item-cat:<path>`, each by a row of the category, so a new row in one of them is drawn as its
 *   kind until it has art of its own. The gear categories (weapon, armor, ammo, tool, container,
 *   clothing, furniture) are the gear batch's.
 * - **Solids.** Items are small and round, so they are modelled as solids (boxes, ellipsoids,
 *   lathes, tubes, slabs, tori, carved by one another) and drawn by casting the view ray through
 *   each pixel's centre; a pixel takes the nearest solid, lit by its surface's facing with the
 *   faces' lights (top 1, +v 0.8, +u 0.6) in steps of a tenth, so a flat face is lit exactly as a
 *   box is and a round one in bands. A part of a pile in front of another is edged in a darker
 *   shade of what it covers, then the whole is outlined.
 * - **Tints.** Every row is drawn in neutral greys and coloured by its material, or by its row's
 *   own colour where the row names one (a draught, a meal, cheese), its brightest pixel white. The
 *   rows whose own colour is too dark for a multiply to show their shape (coal, charcoal, peat,
 *   black powder, the powder keg, a corpse, a bog body) are drawn in colour (`tint: 'none'`), near the row's
 *   colour.
 * - **Facings and frames.** An item lies as it was dropped: one drawing, mirrored for the facings
 *   to the left, and one frame, except the rotten heap's flies (two frames).
 * - **Frame.** 34 px wide (the tile's diamond and its outline) and `head + 26` px tall, the
 *   tile's top centre at (17, head + 13).
 */

import { grey, hash01, outline, project, shade, type Point, type Raster, type Rgb } from '../raster';
import { defineSprite, setPaint, type SpriteDef, type SpriteDrawContext } from '../registry';

// ---------- the frame ----------

const FRAME_W = 34;

function frame(head: number): Pick<SpriteDef, 'size' | 'anchor'> {
  return { size: { w: FRAME_W, h: head + 26 }, anchor: { x: FRAME_W / 2, y: head + 13 } };
}

// ---------- greys and colours ----------

/** The greys a material-tinted picture is drawn in: white takes the material's colour exactly. */
const W = grey(255);
const L = grey(216);
const M = grey(172);
const D = grey(124);
const K = grey(84);
/** A hole or a shadow: dark whatever the material. */
const X = grey(44);

// ---------- vectors and distance functions ----------

interface V3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
const len2 = (x: number, y: number): number => Math.sqrt(x * x + y * y);
const len3 = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);

/** A local shape: a function below zero inside, and its box. */
interface Prim {
  readonly f: (x: number, y: number, z: number) => number;
  /** x0, y0, z0, x1, y1, z1. */
  readonly b: readonly [number, number, number, number, number, number];
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Smooth value noise in [0, 1): the art's rough surfaces, from `hash01`, no random stream. */
function noise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = smooth(x - xi);
  const fy = smooth(y - yi);
  const fz = smooth(z - zi);
  const x00 = lerp(hash01(seed, xi, yi, zi), hash01(seed, xi + 1, yi, zi), fx);
  const x10 = lerp(hash01(seed, xi, yi + 1, zi), hash01(seed, xi + 1, yi + 1, zi), fx);
  const x01 = lerp(hash01(seed, xi, yi, zi + 1), hash01(seed, xi + 1, yi, zi + 1), fx);
  const x11 = lerp(hash01(seed, xi, yi + 1, zi + 1), hash01(seed, xi + 1, yi + 1, zi + 1), fx);
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

/** A box centred on (x, y), from z0 up `sz`, its edges rounded by `round`. */
function pBox(x: number, y: number, z0: number, sx: number, sy: number, sz: number, round = 0): Prim {
  const hx = sx / 2 - round;
  const hy = sy / 2 - round;
  const hz = sz / 2 - round;
  const zc = z0 + sz / 2;
  return {
    f: (px, py, pz) => {
      const qx = Math.abs(px - x) - hx;
      const qy = Math.abs(py - y) - hy;
      const qz = Math.abs(pz - zc) - hz;
      return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
    },
    b: [x - sx / 2, y - sy / 2, z0, x + sx / 2, y + sy / 2, z0 + sz],
  };
}

/** A box whose sides lean in: its top is `1 − taper` of its foot. */
function pIngot(x: number, y: number, z0: number, sx: number, sy: number, sz: number, taper: number): Prim {
  return {
    f: (px, py, pz) => {
      const t = clamp01((pz - z0) / sz);
      const k = 1 - taper * t;
      return Math.max(Math.abs(px - x) - (sx / 2) * k, Math.abs(py - y) - (sy / 2) * k, Math.abs(pz - z0 - sz / 2) - sz / 2);
    },
    b: [x - sx / 2, y - sy / 2, z0, x + sx / 2, y + sy / 2, z0 + sz],
  };
}

function pEll(x: number, y: number, z: number, rx: number, ry: number, rz: number): Prim {
  const m = Math.min(rx, ry, rz);
  return { f: (px, py, pz) => (len3((px - x) / rx, (py - y) / ry, (pz - z) / rz) - 1) * m, b: [x - rx, y - ry, z - rz, x + rx, y + ry, z + rz] };
}

/** A solid of revolution about the upright through (x, y), from z0 up `h`; `r(t)` its radius at height t·h. */
function pLathe(x: number, y: number, z0: number, h: number, r: (t: number) => number): Prim {
  let rmax = 0;
  for (let i = 0; i <= 32; i += 1) rmax = Math.max(rmax, r(i / 32));
  return {
    f: (px, py, pz) => Math.max(len2(px - x, py - y) - r(clamp01((pz - z0) / h)), z0 - pz, pz - z0 - h),
    b: [x - rmax, y - rmax, z0, x + rmax, y + rmax, z0 + h],
  };
}

function pCyl(x: number, y: number, z0: number, h: number, r: number): Prim {
  return pLathe(x, y, z0, h, () => r);
}

/** A cylinder lying along x from x0 to x1, its axis at (y, z), its ends flat. */
function pRod(x0: number, x1: number, y: number, z: number, r: number): Prim {
  const xc = (x0 + x1) / 2;
  const hx = (x1 - x0) / 2;
  return { f: (px, py, pz) => Math.max(len2(py - y, pz - z) - r, Math.abs(px - xc) - hx), b: [x0, y - r, z - r, x1, y + r, z + r] };
}

/** The wedge of bearings from a0 to a1 (radians, less than a half turn apart) round the upright through the origin. */
function pWedge(a0: number, a1: number): Prim {
  const c0 = Math.cos(a0);
  const s0 = Math.sin(a0);
  const c1 = Math.cos(a1);
  const s1 = Math.sin(a1);
  return { f: (x, y) => Math.max(-(c0 * y - s0 * x), -(x * s1 - y * c1)), b: [-1, -1, -1, 1, 1, 1] };
}

/** A tube through points, its radius running from one point's to the next; its ends round. */
function pTube(pts: readonly (readonly [number, number, number])[], radii: readonly number[]): Prim {
  let x0 = Infinity;
  let y0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let z1 = -Infinity;
  pts.forEach((p, i) => {
    const r = radii[i] ?? radii[radii.length - 1] ?? 0;
    x0 = Math.min(x0, p[0] - r);
    y0 = Math.min(y0, p[1] - r);
    z0 = Math.min(z0, p[2] - r);
    x1 = Math.max(x1, p[0] + r);
    y1 = Math.max(y1, p[1] + r);
    z1 = Math.max(z1, p[2] + r);
  });
  return {
    f: (px, py, pz) => {
      let d = Infinity;
      for (let i = 0; i + 1 < pts.length; i += 1) {
        const a = pts[i] as readonly [number, number, number];
        const b = pts[i + 1] as readonly [number, number, number];
        const ex = b[0] - a[0];
        const ey = b[1] - a[1];
        const ez = b[2] - a[2];
        const wx = px - a[0];
        const wy = py - a[1];
        const wz = pz - a[2];
        const t = clamp01((wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez));
        const ra = radii[i] ?? radii[radii.length - 1] ?? 0;
        const rb = radii[i + 1] ?? ra;
        d = Math.min(d, len3(wx - ex * t, wy - ey * t, wz - ez * t) - (ra + (rb - ra) * t));
      }
      return d;
    },
    b: [x0, y0, z0, x1, y1, z1],
  };
}

/** A ring lying flat: radius `big` round the upright through (x, y), its section `small`. */
function pTorus(x: number, y: number, z: number, big: number, small: number): Prim {
  return { f: (px, py, pz) => len2(len2(px - x, py - y) - big, pz - z) - small, b: [x - big - small, y - big - small, z - small, x + big + small, y + big + small, z + small] };
}

/** The signed distance to a polygon in the plane (negative inside). */
function sdPoly(px: number, py: number, poly: readonly (readonly [number, number])[]): number {
  let d = Infinity;
  let s = 1;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i] as readonly [number, number];
    const b = poly[j] as readonly [number, number];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const wx = px - a[0];
    const wy = py - a[1];
    const h = clamp01((wx * ex + wy * ey) / (ex * ex + ey * ey));
    d = Math.min(d, len2(wx - ex * h, wy - ey * h));
    const c1 = py >= a[1];
    const c2 = py < b[1];
    const c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * d;
}

/** A flat piece cut to a polygon, from z0 up `h`, its edges rounded by `round`. */
function pSlab(poly: readonly (readonly [number, number])[], z0: number, h: number, round = 0): Prim {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const zc = z0 + h / 2;
  return {
    f: (px, py, pz) => {
      const a = sdPoly(px, py, poly) + round;
      const b = Math.abs(pz - zc) - h / 2 + round;
      return len2(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - round;
    },
    b: [Math.min(...xs) - round, Math.min(...ys) - round, z0, Math.max(...xs) + round, Math.max(...ys) + round, z0 + h],
  };
}

/** A six-sided crystal standing on (x, y), `r` across its flats, pointed over its top `tip` of `h`. */
function pCrystal(x: number, y: number, z0: number, r: number, h: number, tip: number, rot = 0): Prim {
  const dirs = [0, 1, 2].map((k) => rot + (k * Math.PI) / 3);
  return {
    f: (px, py, pz) => {
      const dx = px - x;
      const dy = py - y;
      let d = 0;
      for (const a of dirs) d = Math.max(d, Math.abs(dx * Math.cos(a) + dy * Math.sin(a)));
      const t = (pz - z0) / h;
      const k = t > 1 - tip ? Math.max(0, (1 - t) / tip) : 1;
      return Math.max(d - r * k, z0 - pz, pz - z0 - h);
    },
    b: [x - r * 1.2, y - r * 1.2, z0, x + r * 1.2, y + r * 1.2, z0 + h],
  };
}

/** A prim made rough: its surface pushed in and out by noise of `scale` cells and `amp` depth. */
function rough(p: Prim, amp: number, scale: number, seed: number): Prim {
  return {
    f: (x, y, z) => p.f(x, y, z) + amp * (noise3(x * scale, y * scale, z * scale, seed) - 0.5) * 2,
    b: [p.b[0] - amp, p.b[1] - amp, p.b[2] - amp, p.b[3] + amp, p.b[4] + amp, p.b[5] + amp],
  };
}

// ---------- solids and the pen ----------

/** A surface colour before light, from the point in the pen's frame and the world normal. */
type Shader = (p: V3, n: V3) => Rgb;

interface Solid {
  f: (x: number, y: number, z: number) => number;
  readonly b: readonly [number, number, number, number, number, number];
  readonly toLocal: (x: number, y: number, z: number) => V3;
  readonly shader: Shader;
  readonly part: number;
  /** Facets round the upright: the normal's bearing is snapped to this many. */
  readonly facets: number;
}

/** A placement: a scale `k`, a rotation about the upright by θ (`c`, `s` its cosine and sine), then a move. */
interface Xform {
  readonly tx: number;
  readonly ty: number;
  readonly tz: number;
  readonly c: number;
  readonly s: number;
  readonly k: number;
}

const IDENTITY: Xform = { tx: 0, ty: 0, tz: 0, c: 1, s: 0, k: 1 };

type Decal = (r: Raster, pt: (x: number, y: number, z: number) => Point) => void;

/** What a picture is built of, in the frame whose origin is the tile's top centre (x along +u, y along +v, z up; one unit a tile). */
class Scene {
  readonly solids: Solid[] = [];
  readonly decals: { t: Xform; d: Decal }[] = [];
  private parts = 0;

  nextPart(): number {
    this.parts += 1;
    return this.parts;
  }
}

/** Drawing in a placed frame: every solid and decal it adds is placed by its transform. */
class Pen {
  constructor(
    private readonly scene: Scene,
    private readonly t: Xform,
    private readonly partId: number,
    /** The animation frame drawn. */
    readonly frame: number,
  ) {}

  /** A frame moved by (dx, dy, dz), turned by `deg` degrees and scaled by `scale`, in this frame. */
  at(dx: number, dy: number, dz = 0, deg = 0, scale = 1): Pen {
    const a = (deg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const t = this.t;
    return new Pen(
      this.scene,
      { tx: t.tx + t.k * (t.c * dx - t.s * dy), ty: t.ty + t.k * (t.s * dx + t.c * dy), tz: t.tz + t.k * dz, c: t.c * c - t.s * s, s: t.s * c + t.c * s, k: t.k * scale },
      this.partId,
      this.frame,
    );
  }

  /** The same frame, its solids a part of their own (edged where they cover another part). */
  part(): Pen {
    return new Pen(this.scene, this.t, this.scene.nextPart(), this.frame);
  }

  private toLocal(x: number, y: number, z: number): V3 {
    const t = this.t;
    const dx = (x - t.tx) / t.k;
    const dy = (y - t.ty) / t.k;
    return { x: t.c * dx + t.s * dy, y: -t.s * dx + t.c * dy, z: (z - t.tz) / t.k };
  }

  add(p: Prim, shader: Shader | Rgb, facets = 0): Solid {
    const t = this.t;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const lx of [p.b[0], p.b[3]]) {
      for (const ly of [p.b[1], p.b[4]]) {
        xs.push(t.tx + t.k * (t.c * lx - t.s * ly));
        ys.push(t.ty + t.k * (t.s * lx + t.c * ly));
      }
    }
    const toLocal = (x: number, y: number, z: number): V3 => this.toLocal(x, y, z);
    const pf = p.f;
    const { tx, ty, tz, c, s, k } = t;
    const solid: Solid = {
      // The point in the pen's frame, worked out in place: this runs for every step of every ray.
      f: (x, y, z) => {
        const dx = (x - tx) / k;
        const dy = (y - ty) / k;
        return pf(c * dx + s * dy, -s * dx + c * dy, (z - tz) / k) * k;
      },
      b: [Math.min(...xs), Math.min(...ys), t.tz + t.k * p.b[2], Math.max(...xs), Math.max(...ys), t.tz + t.k * p.b[5]],
      toLocal,
      shader: typeof shader === 'number' ? () => shader : shader,
      part: this.partId,
      facets,
    };
    this.scene.solids.push(solid);
    return solid;
  }

  /** Cut `p` (in this frame) out of a solid. */
  carve(solid: Solid, p: Prim): void {
    const f = solid.f;
    const pf = p.f;
    const { tx, ty, tz, c, s, k } = this.t;
    solid.f = (x, y, z) => {
      const dx = (x - tx) / k;
      const dy = (y - ty) / k;
      return Math.max(f(x, y, z), -pf(c * dx + s * dy, -s * dx + c * dy, (z - tz) / k) * k);
    };
  }

  /** Pixels drawn over the solids (and under the outline), at points of this frame. */
  decal(d: Decal): void {
    this.scene.decals.push({ t: this.t, d });
  }
}

/** The light of a surface by its normal: each face's light weighted by how much the surface faces it, in steps of a tenth. */
function lightOf(n: V3): number {
  const l = n.z * n.z * (n.z >= 0 ? 1 : 0.45) + n.y * n.y * (n.y >= 0 ? 0.8 : 0.45) + n.x * n.x * (n.x >= 0 ? 0.6 : 0.45);
  return Math.round(l * 10) / 10;
}

/** How dark the edge of a part is drawn where it lies behind another. */
const CONTOUR = 0.62;
/** The share of a solid's distance a ray steps at once: under 1, since rough and tapered solids' functions overstate it. */
const TRACE_SHARE = 0.5;
/** The shortest step along a view ray, in tile units: thinner than any part drawn. */
const MIN_STEP = 0.003;

/**
 * Draw a scene's solids by casting the view ray through each pixel's centre, then its decals, then
 * the outline. With `toWhite` (a material-tinted picture) the solids' greys are brightened together
 * until the brightest is white, so the brightest pixel takes the material's colour exactly.
 */
function render(r: Raster, ctx: SpriteDrawContext, scene: Scene, toWhite: boolean, shine = false): void {
  const b = ctx.object;
  const o = ctx.origin;
  // The direction toward the viewer: the null vector of the projection, pointing up.
  let du = b.bx * b.cy - b.cx * b.by;
  let dv = b.cx * b.ay - b.ax * b.cy;
  let dz = b.ax * b.by - b.bx * b.ay;
  if (dz < 0) {
    du = -du;
    dv = -dv;
    dz = -dz;
  }
  const dl = len3(du, dv, dz);
  du /= dl;
  dv /= dl;
  dz /= dl;
  const det = b.ax * b.by - b.bx * b.ay;
  const w = r.width;
  const h = r.height;
  const depth = new Float64Array(w * h).fill(-Infinity);
  const ids = new Int32Array(w * h).fill(-1);
  const colour = new Int32Array(w * h);
  // The surface's normal at each pixel, up and toward +v: a metal's rim is found by them.
  const upN = new Float64Array(w * h);
  const vN = new Float64Array(w * h);
  // The frame's points: the tile's top centre is (0, 0, 0), at u = v = 0.5.
  const screen = (x: number, y: number, z: number): Point => project(o, b, x + 0.5, y + 0.5, z);

  for (const s of scene.solids) {
    let sx0 = Infinity;
    let sy0 = Infinity;
    let sx1 = -Infinity;
    let sy1 = -Infinity;
    for (const x of [s.b[0], s.b[3]]) {
      for (const y of [s.b[1], s.b[4]]) {
        for (const z of [s.b[2], s.b[5]]) {
          const p = screen(x, y, z);
          sx0 = Math.min(sx0, p.x);
          sy0 = Math.min(sy0, p.y);
          sx1 = Math.max(sx1, p.x);
          sy1 = Math.max(sy1, p.y);
        }
      }
    }
    const px0 = Math.max(0, Math.floor(sx0) - 1);
    const py0 = Math.max(0, Math.floor(sy0) - 1);
    const px1 = Math.min(w - 1, Math.ceil(sx1) + 1);
    const py1 = Math.min(h - 1, Math.ceil(sy1) + 1);
    for (let py = py0; py <= py1; py += 1) {
      for (let px = px0; px <= px1; px += 1) {
        const X = px + 0.5 - o.x;
        const Y = py + 0.5 - o.y;
        const x0 = (X * b.by - Y * b.bx) / det - 0.5;
        const y0 = (b.ax * Y - b.ay * X) / det - 0.5;
        // The ray's span inside the solid's box.
        let ta = -Infinity;
        let tb = Infinity;
        const slab = (p0: number, d: number, lo: number, hi: number): boolean => {
          if (Math.abs(d) < 1e-9) return p0 >= lo && p0 <= hi;
          let t0 = (lo - p0) / d;
          let t1 = (hi - p0) / d;
          if (t0 > t1) [t0, t1] = [t1, t0];
          ta = Math.max(ta, t0);
          tb = Math.min(tb, t1);
          return ta <= tb;
        };
        if (!slab(x0, du, s.b[0], s.b[3]) || !slab(y0, dv, s.b[1], s.b[4]) || !slab(0, dz, s.b[2], s.b[5])) continue;
        const i = py * w + px;
        if (tb <= (depth[i] as number)) continue;
        const f = (t: number): number => s.f(x0 + du * t, y0 + dv * t, dz * t);
        // Step toward the far side by a share of the distance the solid's function gives, so no
        // surface is stepped over, then halve the last step until the surface is found.
        let hit = NaN;
        let prev = tb;
        let t = tb;
        let fv = f(t);
        while (t >= ta - MIN_STEP) {
          if (fv < 0) {
            let lo = t;
            let hi = prev;
            for (let k = 0; k < 8 && hi > lo; k += 1) {
              const mid = (lo + hi) / 2;
              if (f(mid) < 0) lo = mid;
              else hi = mid;
            }
            hit = lo;
            break;
          }
          prev = t;
          t -= Math.max(fv * TRACE_SHARE, MIN_STEP);
          fv = f(t);
        }
        if (Number.isNaN(hit) || hit <= (depth[i] as number)) continue;
        const hx = x0 + du * hit;
        const hy = y0 + dv * hit;
        const hz = dz * hit;
        const e = 0.004;
        let nx = s.f(hx + e, hy, hz) - s.f(hx - e, hy, hz);
        let ny = s.f(hx, hy + e, hz) - s.f(hx, hy - e, hz);
        const nz = s.f(hx, hy, hz + e) - s.f(hx, hy, hz - e);
        if (s.facets > 0) {
          const step = (2 * Math.PI) / s.facets;
          const lh = len2(nx, ny);
          const a = Math.round(Math.atan2(ny, nx) / step) * step + step / 4;
          nx = Math.cos(a) * lh;
          ny = Math.sin(a) * lh;
        }
        const nl = len3(nx, ny, nz) || 1;
        const n = { x: nx / nl, y: ny / nl, z: nz / nl };
        depth[i] = hit;
        ids[i] = s.part;
        colour[i] = shade(s.shader(s.toLocal(hx, hy, hz), n), lightOf(n));
        upN[i] = n.z;
        vN[i] = n.y;
      }
    }
  }

  // A part's pixel beside a nearer part's is its edge, drawn darker.
  const edge = new Uint8Array(w * h);
  for (let py = 0; py < h; py += 1) {
    for (let px = 0; px < w; px += 1) {
      const i = py * w + px;
      const id = ids[i] as number;
      if (id < 0) continue;
      for (const j of [i - 1, i + 1, i - w, i + w]) {
        if (j < 0 || j >= w * h || Math.abs((j % w) - px) > 1) continue;
        const other = ids[j] as number;
        if (other >= 0 && other !== id && (depth[j] as number) > (depth[i] as number) + 0.03) {
          edge[i] = 1;
          break;
        }
      }
    }
  }
  let gain = 1;
  if (toWhite) {
    let top = 0;
    for (let i = 0; i < w * h; i += 1) if ((ids[i] as number) >= 0 && edge[i] === 0) top = Math.max(top, ((colour[i] as number) >> 16) & 255);
    if (top > 0) gain = 255 / top;
  }
  for (let py = 0; py < h; py += 1) {
    for (let px = 0; px < w; px += 1) {
      const i = py * w + px;
      if ((ids[i] as number) < 0) continue;
      r.set(px, py, shade(colour[i] as number, edge[i] === 1 ? gain * CONTOUR : gain));
    }
  }
  if (shine) metalRim(r, ctx, ids, edge, upN, vN);
  for (const { t, d } of scene.decals) {
    d(r, (x, y, z) => {
      const p = screen(t.tx + t.k * (t.c * x - t.s * y), t.ty + t.k * (t.s * x + t.c * y), t.tz + t.k * z);
      return { x: Math.floor(p.x), y: Math.floor(p.y) };
    });
  }
  outline(r);
}

/** T-1285: a worked metal's rim and glint, in their own colours (the accent layer), so a dark metal still shines. */
const METAL_RIM: Rgb = 0xf0f0f0;
const METAL_GLINT: Rgb = 0xffffff;

/**
 * T-1285: a worked metal catches the light on its edges: every pixel of a part's top (its normal up)
 * that lies on that part's face toward +v (the lit side) and under the top's own pixel is drawn in
 * {@link METAL_RIM}, and the leftmost of each part's rim has a glint, a white pixel and a fainter one
 * over it. They are the accent layer's, kept out of the material's tint, so iron's dark grey shines
 * as gold's yellow does.
 */
function metalRim(r: Raster, ctx: SpriteDrawContext, ids: Int32Array, edge: Uint8Array, up: Float64Array, toV: Float64Array): void {
  const w = r.width;
  const h = r.height;
  const was = setPaint(ctx, 'accent');
  const first = new Map<number, [number, number]>();
  for (let py = 1; py < h - 1; py += 1) {
    for (let px = 0; px < w; px += 1) {
      const i = py * w + px;
      const id = ids[i] as number;
      if (id < 0 || edge[i] === 1 || (up[i] as number) < 0.8) continue;
      const below = i + w;
      if ((ids[below] as number) !== id || (up[below] as number) > 0.5 || (toV[below] as number) < 0.5) continue;
      if ((ids[i - w] as number) !== id) continue;
      r.set(px, py, METAL_RIM);
      const f = first.get(id);
      if (f === undefined || px < f[0]) first.set(id, [px, py]);
    }
  }
  for (const [gx, gy] of first.values()) {
    r.set(gx + 1, gy, METAL_GLINT);
    r.set(gx + 1, gy - 1, METAL_GLINT, 0.6);
  }
  setPaint(ctx, was);
}

// ---------- shaders ----------

/** One colour on the top (a surface facing up), another on the sides. */
const topSide =
  (top: Rgb, side: Rgb, at = 0.6): Shader =>
  (_p, n) =>
    n.z > at ? top : side;

/** A colour flecked with another on a share of cells `cell` across. */
const flecked =
  (base: Rgb, fleck: Rgb, share: number, cell: number, seed: number): Shader =>
  (p) =>
    hash01(seed, Math.floor(p.x / cell), Math.floor(p.y / cell), Math.floor(p.z / cell)) < share ? fleck : base;

/** Mottled between three colours by cells `cell` across. */
const mottled =
  (a: Rgb, b: Rgb, c: Rgb, cell: number, seed: number): Shader =>
  (p) => {
    const v = hash01(seed, Math.floor(p.x / cell), Math.floor(p.y / cell), Math.floor(p.z / cell));
    return v < 0.2 ? c : v < 0.6 ? a : b;
  };

// ---------- the rows ----------

type Draw = (k: Pen) => void;

/** A heap of loose stuff: a low dome, a little rough. */
function heap(k: Pen, rx: number, ry: number, rz: number, shader: Shader, seed: number, amp = 0.012): Solid {
  const dome = rough(pEll(0, 0, 0, rx, ry, rz), amp, 18, seed);
  const s = k.add(dome, shader);
  k.carve(s, pBox(0, 0, -1, 2, 2, 1));
  return s;
}

/** A sack tied at its neck, `h` tall and `r` round. */
function sack(k: Pen, r: number, h: number, body: Shader, tie: Rgb, seed: number): void {
  const prof = (t: number): number => (t < 0.62 ? r * (0.82 + 0.18 * Math.sin(Math.PI * (0.25 + t * 0.9))) : t < 0.82 ? r * (0.9 - (t - 0.62) * 4.1) : r * (0.08 + (t - 0.82) * 1.4));
  k.add(rough(pLathe(0, 0, 0, h, prof), 0.008, 20, seed), (p, n) => (p.z > h * 0.74 && p.z < h * 0.84 ? tie : body(p, n)));
}

/** A bone: a shaft between two knobbed ends. */
function bone(k: Pen, x0: number, y0: number, x1: number, y1: number, z: number, r: number, c: Rgb): void {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const nx = -Math.sin(a) * r * 0.9;
  const ny = Math.cos(a) * r * 0.9;
  k.add(pTube([[x0, y0, z], [x1, y1, z]], [r, r]), c);
  for (const [x, y] of [[x0, y0], [x1, y1]] as const) {
    k.add(pEll(x + nx, y + ny, z, r * 1.5, r * 1.5, r * 1.4), c);
    k.add(pEll(x - nx, y - ny, z, r * 1.5, r * 1.5, r * 1.4), c);
  }
}

/** A skull facing +u + v (toward the viewer), its cranium `r` round; a giant's has horns. */
function skull(k: Pen, r: number, c: Rgb, horns: boolean): void {
  const front = Math.PI / 4;
  const eyes = [front - 0.45, front + 0.45].map((a) => ({ x: Math.cos(a) * r * 0.8, y: Math.sin(a) * r * 0.8, z: r * 0.95 }));
  const er = r * 0.27;
  const nose = { x: Math.cos(front) * r * 0.98, y: Math.sin(front) * r * 0.98, z: r * 0.62 };
  const shader: Shader = (p) => {
    for (const e of eyes) if (len3(p.x - e.x, p.y - e.y, p.z - e.z) < er * 1.2) return X;
    if (len3(p.x - nose.x, p.y - nose.y, p.z - nose.z) < r * 0.16) return X;
    const bearing = Math.atan2(p.y, p.x) - front;
    if (p.z < r * 0.42 && Math.abs(bearing) < 0.6 && len2(p.x, p.y) > r * 0.7) return Math.floor(bearing * 9 + 10) % 2 === 0 ? L : K;
    return c;
  };
  const head = k.add(pEll(0, 0, r * 0.95, r, r, r * 0.9), shader);
  const jaw = k.add(pEll(Math.cos(front) * r * 0.35, Math.sin(front) * r * 0.35, r * 0.45, r * 0.72, r * 0.72, r * 0.45), shader);
  for (const e of eyes) {
    k.carve(head, pEll(e.x, e.y, e.z, er, er, er));
    k.carve(jaw, pEll(e.x, e.y, e.z, er, er, er));
  }
  for (const s of [head, jaw]) k.carve(s, pBox(0, 0, -1, 4, 4, 1));
  if (horns) {
    for (const side of [-1, 1]) {
      const a = front + side * 1.75;
      const ox = Math.cos(a);
      const oy = Math.sin(a);
      k.part().add(
        pTube(
          [
            [ox * r * 0.7, oy * r * 0.7, r * 1.45],
            [ox * r * 1.35, oy * r * 1.35, r * 1.7],
            [ox * r * 1.6, oy * r * 1.6, r * 2.3],
          ],
          [r * 0.24, r * 0.15, r * 0.05],
        ),
        (p) => (Math.floor(p.z * 60) % 3 === 0 ? D : L),
      );
    }
  }
}

/** A bottle or flask as a lathe with a stopper; `label` paints a band. */
function vessel(k: Pen, h: number, prof: (t: number) => number, glass: Shader, stopper: Rgb, stopH: number): void {
  k.add(pLathe(0, 0, 0, h, prof), glass);
  const top = prof(1);
  k.add(pCyl(0, 0, h - 0.005, stopH, top * 0.85 + 0.004), stopper);
}

/** A glass with a shine: a pale streak on its lit side. */
const glassShade =
  (body: Rgb, shine: Rgb, h: number): Shader =>
  (p, n) =>
    n.y > 0.55 && n.x < 0.35 && p.z > h * 0.25 && p.z < h * 0.7 ? shine : body;

/** A fish lying on its side along +x, its head forward: `len` long, `flank` its half depth, `thick` its half width. */
function fish(k: Pen, len: number, flank: number, thick: number): void {
  const gill = len / 2 - len * 0.22;
  k.add(pEll(0, 0, thick, len / 2, flank, thick), (p, n) => {
    if (n.z < 0.4) return M;
    if (Math.abs(p.x - gill) < 0.01 && Math.abs(p.y) < flank * 0.75) return D;
    if (p.y < -flank * 0.6) return L;
    return hash01(35, Math.floor(p.x * 50), Math.floor(p.y * 50)) < 0.2 ? L : W;
  });
  const tx = -len / 2 + 0.03;
  k.add(
    pSlab(
      [
        [tx, 0],
        [tx - 0.1, flank * 0.95],
        [tx - 0.07, 0],
        [tx - 0.1, -flank * 0.95],
      ],
      thick * 0.6,
      0.02,
      0.005,
    ),
    (p) => (Math.floor(p.y * 60) % 2 === 0 ? L : M),
  );
  k.add(
    pSlab(
      [
        [len * 0.18, -flank * 0.8],
        [-len * 0.2, -flank * 0.8],
        [-len * 0.08, -flank * 1.45],
      ],
      thick * 0.7,
      0.018,
      0.005,
    ),
    M,
  );
  k.decal((r, pt) => {
    const e = pt(len / 2 - len * 0.1, flank * 0.1, thick * 2);
    r.set(e.x, e.y, X);
  });
}

/** A round cake or wheel: a short cylinder with rounded edges. */
function wheel(k: Pen, r: number, h: number, shader: Shader): Solid {
  return k.add(pLathe(0, 0, 0, h, (t) => r - 0.016 * (1 - Math.sin(Math.PI * t))), shader);
}

/** The rows of the batch: how each is drawn, its head room, and whether it is drawn in colour. */
interface Row {
  readonly draw: Draw;
  readonly head: number;
  readonly colour?: true;
  readonly frames?: number;
  /** The drawing's scale (1 when not given). */
  readonly scale?: number;
  /** T-1285: worked metal: its rim and a glint in their own colours (`metalRim`). */
  readonly shine?: true;
}

const DRAUGHT_HEAD = 12;

/** A cork. */
const CORK = M;

const ROWS: Readonly<Record<string, Row>> = {
  // ----- bars and fuel -----
  bar: {
    head: 6,
    shine: true,
    draw: (k) => {
      // T-1285: the sides a step darker than the top, as worked metal's are.
      k.add(pIngot(0, 0, 0, 0.44, 0.2, 0.11, 0.2), (_p, n) => (n.z > 0.8 ? W : M));
    },
  },
  charcoal_bar: {
    head: 6,
    colour: true,
    draw: (k) => {
      const c = (p: V3, n: V3): Rgb => (Math.floor((p.x + 1) * 14) % 3 === 0 ? 0x2c2c2e : n.z > 0.75 && hash01(5, Math.floor(p.x * 40), Math.floor(p.y * 40)) < 0.3 ? 0x7a7a82 : 0x4a4a4e);
      for (const [y, z] of [[-0.055, 0.045], [0.055, 0.045], [0, 0.13]] as const) k.add(pTube([[-0.19, y, z], [0.19, y, z]], [0.048, 0.048]), c);
    },
  },
  coal_bar: {
    head: 6,
    colour: true,
    draw: (k) => {
      k.add(rough(pBox(0, 0, 0, 0.32, 0.2, 0.14, 0.035), 0.01, 22, 7), (p, n) => (n.z > 0.5 && hash01(9, Math.floor(p.x * 30), Math.floor(p.y * 30), Math.floor(p.z * 30)) < 0.2 ? 0x8a96a8 : 0x2e2e34));
    },
  },
  dung_cake: {
    head: 6,
    draw: (k) => {
      wheel(k, 0.17, 0.07, (p, n) => (n.z > 0.6 ? flecked(L, W, 0.25, 0.03, 3)(p, n) : M));
    },
  },
  peat_brick: {
    head: 6,
    colour: true,
    draw: (k) => {
      k.add(rough(pBox(0, 0, 0, 0.36, 0.17, 0.13, 0.015), 0.006, 30, 11), (p) => (Math.floor(p.y * 70 + Math.floor(p.x * 9)) % 3 === 0 ? 0x6e5838 : hash01(4, Math.floor(p.x * 30), Math.floor(p.z * 50)) < 0.2 ? 0x33281a : 0x54422c));
    },
  },

  // ----- crafts -----
  amulet: {
    head: 6,
    scale: 1.4,
    draw: (k) => {
      k.add(pTorus(-0.05, -0.05, 0.02, 0.13, 0.02), (p) => (Math.floor(Math.atan2(p.y + 0.05, p.x + 0.05) * 6) % 2 === 0 ? W : D));
      k.add(pEll(0.08, 0.08, 0.03, 0.075, 0.075, 0.03), L);
      k.add(pEll(0.08, 0.08, 0.05, 0.038, 0.038, 0.026), K, 6);
      k.decal((r, pt) => {
        const s = pt(0.07, 0.07, 0.08);
        r.set(s.x, s.y, W);
      });
    },
  },
  crown: {
    head: 10,
    scale: 1.4,
    draw: (k) => {
      const rin = 0.1;
      const rout = 0.125;
      const prim: Prim = {
        f: (x, y, z) => {
          const d = len2(x, y);
          const a = Math.atan2(y, x) - Math.PI / 4;
          const top = 0.1 + 0.14 * Math.max(0, Math.cos(5 * a)) ** 3;
          return Math.max(d - rout, rin - d, -z, z - top);
        },
        b: [-rout, -rout, 0, rout, rout, 0.25],
      };
      k.add(prim, (p) => {
        const d = len2(p.x, p.y);
        if (d < (rin + rout) / 2) return p.z < 0.05 ? M : L;
        const a = Math.atan2(p.y, p.x) - Math.PI / 4;
        if (p.z > 0.035 && p.z < 0.075 && Math.cos(5 * a + Math.PI) > 0.8) return K;
        return p.z < 0.022 || (p.z > 0.085 && p.z < 0.1) ? M : W;
      });
      k.decal((r, pt) => {
        for (let i = 0; i < 5; i += 1) {
          const a = Math.PI / 4 + (i * 2 * Math.PI) / 5;
          const s = pt(Math.cos(a) * 0.113, Math.sin(a) * 0.113, 0.245);
          r.set(s.x, s.y, W);
        }
      });
    },
  },
  figurine: {
    head: 12,
    scale: 1.3,
    draw: (k) => {
      k.add(pBox(0, 0, 0, 0.17, 0.17, 0.045, 0.008), M);
      k.add(pLathe(0, 0, 0.045, 0.27, (t) => 0.08 - t * 0.035), (p) => (Math.abs(Math.atan2(p.y, p.x) - Math.PI / 4) < 0.25 && p.z < 0.25 ? L : W));
      k.add(pEll(0.035, 0.035, 0.25, 0.04, 0.04, 0.06), L);
      k.add(pEll(0, 0, 0.35, 0.055, 0.055, 0.055), W);
      k.add(pLathe(0, 0, 0.37, 0.13, (t) => 0.06 * (1 - t)), D);
      for (const s of [-1, 1]) {
        const a = Math.PI / 4 + s * 1.25;
        k.add(pTube([[Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.26], [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0.15]], [0.022]), W);
      }
    },
  },
  mug: {
    head: 8,
    draw: (k) => {
      const h = 0.3;
      const body = k.add(pLathe(0, 0, 0, h, (t) => 0.105 - t * 0.012), (p) => {
        if (len2(p.x, p.y) < 0.085) return X;
        return (p.z > 0.04 && p.z < 0.07) || (p.z > 0.23 && p.z < 0.26) ? D : W;
      });
      k.carve(body, pCyl(0, 0, 0.04, 1, 0.08));
      const hk = k.at(0, 0, 0, -45);
      hk.add(
        pTube(
          [
            [0.09, 0, 0.24],
            [0.17, 0, 0.23],
            [0.18, 0, 0.12],
            [0.16, 0, 0.06],
            [0.09, 0, 0.06],
          ],
          [0.022],
        ),
        L,
      );
    },
  },
  ring: {
    head: 5,
    scale: 1.6,
    draw: (k) => {
      k.add(pTorus(0, 0, 0.025, 0.08, 0.025), topSide(W, L, 0.7));
      k.add(pEll(0.075, 0.075, 0.065, 0.042, 0.042, 0.036), K, 6);
      k.decal((r, pt) => {
        const s = pt(0.068, 0.068, 0.1);
        r.set(s.x, s.y, W);
      });
    },
  },
  totem: {
    head: 18,
    draw: (k) => {
      const h = 0.85;
      k.add(pBox(0, 0, 0, 0.15, 0.15, h, 0.01), (p) => {
        const band = (p.z / h) * 4;
        const f = band - Math.floor(band);
        if (f < 0.08) return K;
        const facing = Math.abs(p.x - 0.075) < 0.01 || Math.abs(p.y - 0.075) < 0.01;
        if (facing && f > 0.5 && f < 0.66 && Math.abs(Math.abs(p.x - p.y) - 0.04) < 0.022) return X;
        if (facing && f > 0.22 && f < 0.32 && Math.abs(p.x - p.y) < 0.03) return D;
        return Math.floor(band) % 2 === 0 ? W : L;
      });
      k.add(pBox(0, 0, h * 0.72, 0.4, 0.07, 0.08, 0.01), M);
      k.add(pLathe(0, 0, h, 0.12, (t) => 0.085 * (1 - t)), L);
    },
  },

  // ----- drink -----
  drink: {
    head: 10,
    draw: (k) => {
      const h = 0.42;
      vessel(k, h, (t) => (t < 0.55 ? 0.11 : t < 0.72 ? 0.11 - (t - 0.55) * 0.42 : t < 0.94 ? 0.038 : 0.048), glassShade(L, W, h), K, 0.05);
      k.decal((r, pt) => {
        const a = pt(0.11, 0.0, h * 0.3);
        const b = pt(0.0, 0.11, h * 0.3);
        r.line(a.x, a.y, b.x, b.y, D);
      });
    },
  },

  // ----- farm goods -----
  bone_ash: {
    head: 5,
    draw: (k) => {
      heap(k, 0.21, 0.2, 0.12, mottled(L, W, D, 0.03, 21), 21);
      k.add(pTube([[0.05, -0.1, 0.06], [0.15, -0.02, 0.03]], [0.014]), W);
    },
  },
  compost: {
    head: 5,
    draw: (k) => {
      heap(k, 0.22, 0.2, 0.13, mottled(D, K, M, 0.035, 22), 22, 0.025);
      k.add(pTube([[-0.05, 0.02, 0.1], [0.14, 0.12, 0.16]], [0.012]), L);
      k.add(pTube([[0.06, -0.1, 0.08], [-0.02, -0.2, 0.15]], [0.011]), M);
    },
  },
  dung: {
    head: 6,
    draw: (k) => {
      const c = flecked(L, M, 0.25, 0.035, 23);
      k.part().add(pEll(0, 0, 0.05, 0.16, 0.15, 0.06), c);
      k.part().add(pEll(0.01, 0.01, 0.12, 0.11, 0.11, 0.05), c);
      k.part().add(pEll(0.02, 0.02, 0.18, 0.06, 0.06, 0.045), c);
    },
  },
  guano: {
    head: 4,
    draw: (k) => {
      k.add(
        pSlab(
          [
            [-0.2, -0.05],
            [-0.1, -0.19],
            [0.06, -0.16],
            [0.2, -0.08],
            [0.18, 0.1],
            [0.04, 0.2],
            [-0.14, 0.15],
          ],
          0,
          0.03,
          0.01,
        ),
        mottled(M, D, W, 0.04, 24),
      );
      k.add(rough(pEll(0.02, 0.0, 0.03, 0.1, 0.09, 0.05), 0.01, 25, 24), mottled(W, L, M, 0.03, 25));
    },
  },
  nitre: {
    head: 7,
    draw: (k) => {
      k.add(rough(pSlab([[-0.2, -0.08], [-0.06, -0.19], [0.17, -0.12], [0.2, 0.08], [0.02, 0.19], [-0.17, 0.1]], 0, 0.035, 0.01), 0.006, 30, 26), M);
      const spots: readonly (readonly [number, number, number, number])[] = [
        [-0.08, -0.05, 0.2, 0.2],
        [0.04, -0.07, 0.15, 1.1],
        [-0.02, 0.06, 0.24, 0.5],
        [0.1, 0.04, 0.12, 0.9],
        [-0.12, 0.08, 0.1, 0.3],
        [0.06, 0.12, 0.09, 0.7],
      ];
      for (const [x, y, hh, rot] of spots) k.add(pCrystal(x, y, 0.02, 0.028, hh, 0.35, rot), topSide(W, L));
    },
  },
  potash: {
    head: 5,
    draw: (k) => {
      heap(k, 0.18, 0.17, 0.08, mottled(L, M, D, 0.03, 27), 27);
      const lumps: readonly (readonly [number, number, number, number])[] = [
        [-0.05, -0.04, 0.09, 0.06],
        [0.07, 0.0, 0.07, 0.05],
        [0.0, 0.08, 0.075, 0.05],
      ];
      lumps.forEach(([x, y, z, rr], i) => k.add(rough(pEll(x, y, z, rr, rr, rr * 0.8), 0.012, 28, 40 + i), topSide(W, L)));
    },
  },

  // ----- food -----
  cheese: {
    head: 6,
    scale: 1.15,
    draw: (k) => {
      const r = 0.19;
      const s = wheel(k, r, 0.15, (p, n) => {
        const d = len2(p.x, p.y);
        if (n.z > 0.6) return d > r - 0.035 ? M : L;
        if (d < r - 0.014) return hash01(31, Math.floor(p.x * 45), Math.floor(p.y * 45), Math.floor(p.z * 45)) < 0.14 ? D : W;
        return M;
      });
      // A wedge cut out toward the lower right.
      k.carve(s, pWedge(-0.45, 0.45));
    },
  },
  egg: {
    head: 6,
    scale: 1.4,
    draw: (k) => {
      k.add(pLathe(0, 0, 0, 0.24, (t) => 0.09 * Math.sqrt(Math.max(0, Math.sin(Math.PI * t))) * (1 - 0.25 * t)), (p, n) => (n.z > 0.5 ? W : hash01(32, Math.floor(p.x * 60), Math.floor(p.z * 60)) < 0.12 ? M : L));
    },
  },
  fat: {
    head: 5,
    draw: (k) => {
      k.add(rough(pEll(0, 0, 0.06, 0.17, 0.13, 0.07), 0.015, 14, 33), (p) => (Math.sin(p.x * 60 + Math.sin(p.y * 40) * 2) > 0.6 ? L : W));
    },
  },
  cured_fish: {
    head: 4,
    scale: 1.2,
    draw: (k) => {
      const q = k.at(0, 0, 0, -25);
      const body: readonly (readonly [number, number])[] = [
        [0.24, 0],
        [0.16, 0.1],
        [0.0, 0.12],
        [-0.13, 0.07],
        [-0.18, 0.02],
        [-0.28, 0.1],
        [-0.25, 0],
        [-0.28, -0.1],
        [-0.18, -0.02],
        [-0.13, -0.07],
        [0.0, -0.12],
        [0.16, -0.1],
      ];
      q.add(pSlab(body, 0, 0.035, 0.012), (p, n) => {
        if (n.z < 0.6) return M;
        if (Math.abs(p.y) < 0.012 && p.x > -0.16) return D;
        if (p.x > -0.12 && p.x < 0.15 && Math.abs(p.y) > 0.02 && Math.floor(p.x * 50) % 2 === 0) return M;
        return p.x > 0.17 ? L : W;
      });
    },
  },
  raw_fish: {
    head: 5,
    scale: 1.2,
    draw: (k) => {
      fish(k.at(0, 0, 0, -25), 0.44, 0.1, 0.05);
    },
  },
  honey: {
    head: 9,
    draw: (k) => {
      const h = 0.27;
      k.add(pLathe(0, 0, 0, h, (t) => (t < 0.75 ? 0.115 + 0.01 * Math.sin(Math.PI * t) : t < 0.85 ? 0.115 - (t - 0.75) * 0.35 : 0.08)), glassShade(L, W, h));
      k.add(pLathe(0, 0, h - 0.01, 0.05, (t) => 0.1 - t * 0.02), (p) => (p.z < h + 0.012 ? D : M));
    },
  },
  honeycomb: {
    head: 5,
    draw: (k) => {
      const cell = (p: V3, n: V3): Rgb => {
        if (n.z < 0.6) return Math.floor(p.z * 60) % 2 === 0 ? L : M;
        const s = 0.045;
        const q = p.y / (s * 0.866);
        const row = Math.floor(q);
        const off = row % 2 === 0 ? 0 : 0.5;
        const col = p.x / s + off;
        const fx = col - Math.floor(col);
        const fy = q - row;
        return fx < 0.22 || fy < 0.2 ? L : hash01(36, Math.floor(col), row) < 0.25 ? M : W;
      };
      k.add(pSlab([[-0.2, -0.1], [-0.08, -0.17], [0.16, -0.14], [0.2, 0.0], [0.12, 0.15], [-0.14, 0.13]], 0, 0.08, 0.01), cell);
    },
  },
  easy_meal: {
    head: 6,
    scale: 1.1,
    draw: (k) => {
      const bowl = k.add(pLathe(0, 0, 0, 0.13, (t) => 0.07 + 0.1 * Math.sqrt(t)), (p) => (len2(p.x, p.y) > 0.155 ? L : D));
      k.carve(bowl, pLathe(0, 0, 0.03, 0.2, (t) => 0.06 + 0.1 * Math.sqrt(Math.min(1, t * 1.1))));
      k.add(rough(pCyl(0, 0, 0.03, 0.07, 0.14), 0.008, 30, 37), mottled(W, L, M, 0.035, 38));
      k.add(pTube([[0.02, 0.02, 0.09], [0.21, -0.07, 0.19]], [0.015]), L);
    },
  },
  fine_meal: {
    head: 6,
    draw: (k) => {
      k.add(pLathe(0, 0, 0, 0.03, (t) => 0.15 + t * 0.07), (p) => (len2(p.x, p.y) > 0.18 ? L : M));
      const pie = k.add(pLathe(0, 0, 0.025, 0.09, (t) => 0.135 * Math.sqrt(1 - t * t * 0.6)), (p, n) => {
        if (n.z < 0.5 && len2(p.x, p.y) < 0.12) return D;
        return Math.abs(Math.sin(p.x * 70) * Math.sin(p.y * 70)) > 0.7 ? L : W;
      });
      k.carve(pie, pWedge(0.3, 1.1));
    },
  },
  lavish_meal: {
    head: 7,
    draw: (k) => {
      k.add(pLathe(0, 0, 0, 0.03, (t) => 0.17 + t * 0.07), (p) => (len2(p.x, p.y) > 0.2 ? L : M));
      k.add(pEll(-0.03, -0.02, 0.08, 0.13, 0.09, 0.07), (p, n) => (n.z > 0.75 ? W : Math.floor(p.x * 40) % 2 === 0 ? L : M));
      bone(k, 0.08, 0.05, 0.15, 0.1, 0.07, 0.012, L);
      for (const [x, y] of [[0.06, 0.12], [-0.08, 0.12], [0.13, -0.05]] as const) k.add(pEll(x, y, 0.055, 0.035, 0.035, 0.032), D);
    },
  },
  feast: {
    head: 9,
    draw: (k) => {
      k.add(pLathe(0, 0, 0, 0.035, (t) => 0.22 + t * 0.08), (p) => (len2(p.x, p.y) > 0.25 ? L : K));
      // A roast bird, its legs up.
      const bird = k.part();
      bird.add(pEll(-0.04, -0.02, 0.1, 0.14, 0.11, 0.09), (p, n) => (n.z > 0.8 ? W : Math.floor((p.x + p.y) * 40) % 3 === 0 ? M : L));
      for (const y of [-0.06, 0.04]) {
        bird.add(pTube([[0.06, y, 0.12], [0.13, y + 0.02, 0.2]], [0.04, 0.025]), L);
        bird.add(pEll(0.14, y + 0.02, 0.21, 0.02, 0.02, 0.02), W);
      }
      // A loaf, and grapes.
      k.part().add(pEll(-0.12, 0.17, 0.06, 0.09, 0.05, 0.05), (p) => (Math.floor(p.x * 40) % 3 === 0 ? D : M));
      const grapes = k.part();
      for (const [x, y, z] of [[0.15, -0.16, 0.05], [0.19, -0.12, 0.05], [0.14, -0.11, 0.05], [0.16, -0.135, 0.09]] as const) grapes.add(pEll(x, y, z, 0.032, 0.032, 0.032), D);
    },
  },
  cured_meat: {
    head: 6,
    scale: 1.1,
    draw: (k) => {
      // Three sausages on a string.
      const links: readonly (readonly [number, number, number, number])[] = [
        [-0.22, 0.06, -0.08, -0.04],
        [-0.06, -0.06, 0.08, -0.04],
        [0.1, -0.03, 0.22, 0.08],
      ];
      for (const [x0, y0, x1, y1] of links) {
        k.part().add(pTube([[x0, y0, 0.055], [x1, y1, 0.055]], [0.055]), (p, n) => (n.z > 0.8 ? W : hash01(76, Math.floor(p.x * 50), Math.floor(p.y * 50)) < 0.2 ? M : L));
      }
      k.decal((r, pt) => {
        for (const [x, y] of [[-0.07, -0.05], [0.09, -0.04]] as const) {
          const s = pt(x, y, 0.1);
          r.set(s.x, s.y, X);
        }
        const e = pt(0.25, 0.11, 0.06);
        const f = pt(0.31, 0.06, 0.0);
        r.line(e.x, e.y, f.x, f.y, D);
      });
    },
  },
  raw_meat: {
    head: 4,
    scale: 1.1,
    draw: (k) => {
      const q = k.at(0, 0, 0, 20);
      const poly: readonly (readonly [number, number])[] = [
        [-0.2, -0.04],
        [-0.12, -0.14],
        [0.05, -0.15],
        [0.19, -0.08],
        [0.2, 0.06],
        [0.1, 0.13],
        [-0.04, 0.1],
        [-0.16, 0.12],
      ];
      q.add(pSlab(poly, 0, 0.06, 0.02), (p, n) => {
        const edge = sdPoly(p.x, p.y, poly);
        if (edge > -0.035 && p.y > -0.02) return W;
        if (n.z > 0.6 && Math.abs(Math.sin(p.x * 45 + p.y * 30)) < 0.18) return L;
        return n.z > 0.6 ? M : D;
      });
      q.part().add(pTorus(-0.06, 0.0, 0.06, 0.03, 0.012), W);
    },
  },
  milk: {
    head: 10,
    draw: (k) => {
      const h = 0.38;
      k.add(pLathe(0, 0, 0, h, (t) => (t < 0.55 ? 0.12 - t * 0.02 : t < 0.75 ? 0.109 - (t - 0.55) * 0.3 : t < 0.92 ? 0.05 : 0.065)), (p) => ((p.z > 0.05 && p.z < 0.075) || (p.z > 0.17 && p.z < 0.195) ? D : W));
      for (const s of [-1, 1]) {
        const hk = k.at(0, 0, 0, 45 + s * 90);
        hk.add(pTorus(0.105, 0, h * 0.62, 0.035, 0.012), L);
      }
    },
  },
  flour: {
    head: 9,
    draw: (k) => {
      sack(k, 0.15, 0.36, flecked(L, W, 0.3, 0.03, 41), D, 41);
      k.add(pSlab([[0.12, 0.0], [0.24, 0.05], [0.22, 0.16], [0.1, 0.17]], 0, 0.015, 0.005), W);
    },
  },
  plant_food: {
    head: 6,
    scale: 1.15,
    draw: (k) => {
      const fruit = (p: V3, n: V3): Rgb => (n.z > 0.85 ? W : hash01(43, Math.floor(p.x * 40), Math.floor(p.y * 40), Math.floor(p.z * 40)) < 0.15 ? M : L);
      const spots: readonly (readonly [number, number, number])[] = [
        [-0.08, -0.06, 0.085],
        [0.09, -0.07, 0.08],
        [0.0, 0.09, 0.085],
      ];
      for (const [x, y, r] of spots) {
        const f = k.part();
        f.add(pEll(x, y, r * 0.95, r, r, r * 0.95), fruit);
        f.decal((ras, pt) => {
          const s = pt(x, y, r * 1.9);
          ras.set(s.x, s.y, K);
          ras.set(s.x, s.y - 1, K);
        });
      }
      k.part().add(pSlab([[-0.02, -0.02], [0.06, 0.02], [0.16, 0.13], [0.05, 0.1]], 0.16, 0.015), D);
    },
  },
  salt: {
    head: 6,
    draw: (k) => {
      k.add(pLathe(0, 0, 0, 0.16, (t) => 0.19 * (1 - t) ** 0.85 + 0.01), (p, n) => (hash01(44, Math.floor(p.x * 45), Math.floor(p.y * 45), Math.floor(p.z * 45)) < 0.15 ? (n.z > 0.5 ? L : M) : W), 9);
      for (const [x, y, s] of [[0.17, 0.05, 0.05], [0.08, 0.17, 0.04]] as const) k.add(pBox(x, y, 0, s, s, s), W);
    },
  },
  tallow: {
    head: 5,
    scale: 1.15,
    draw: (k) => {
      const s = k.add(pLathe(0, 0, 0, 0.11, (t) => 0.16 - t * 0.035), (p, n) => (n.z > 0.6 && len2(p.x, p.y) > 0.1 ? L : n.z > 0.6 ? W : M));
      k.carve(s, pEll(0, 0, 0.13, 0.07, 0.07, 0.04));
    },
  },
  beeswax: {
    head: 5,
    draw: (k) => {
      k.add(pBox(0, 0, 0, 0.3, 0.2, 0.11, 0.03), (p, n) => {
        if (n.z < 0.7) return L;
        const s = 0.04;
        const q = p.y / (s * 0.866);
        const row = Math.floor(q);
        const col = p.x / s + (row % 2 === 0 ? 0 : 0.5);
        return col - Math.floor(col) < 0.2 || q - row < 0.18 ? L : W;
      });
    },
  },

  // ----- medical -----
  bandage: {
    head: 6,
    scale: 1.3,
    draw: (k) => {
      // A ribbon of linen folded back and forth in three layers, each a little short of the one under
      // it, the folds' edges pale and the faces a step darker, so the layers stand apart: soft folded
      // cloth, with no tube or bend to read as a pipe or a hook.
      const layer = (_p: V3, n: V3): Rgb => (n.z > 0.9 ? L : W);
      k.add(pBox(0, 0, 0, 0.32, 0.15, 0.024, 0.01), layer);
      k.at(-0.03, 0, 0.024).part().add(pBox(0, 0, 0, 0.27, 0.15, 0.024, 0.01), layer);
      k.at(-0.06, 0, 0.048).part().add(pBox(0, 0, 0, 0.21, 0.15, 0.024, 0.01), layer);
    },
  },
  brightleaf: {
    head: 5,
    draw: (k) => {
      const leaf = (q: Pen, len: number, wid: number): void => {
        q.add(
          pSlab(
            [
              [0, 0],
              [len * 0.3, wid],
              [len * 0.75, wid * 0.8],
              [len, 0],
              [len * 0.75, -wid * 0.8],
              [len * 0.3, -wid],
            ],
            0.02,
            0.02,
          ),
          (p) => (Math.abs(p.y) < 0.008 ? M : Math.abs(p.y) > wid * 0.55 ? L : W),
        );
      };
      k.add(pTube([[-0.2, -0.05, 0.02], [0.08, 0.02, 0.025]], [0.012]), D);
      leaf(k.at(-0.05, -0.02, 0, 60), 0.18, 0.06);
      leaf(k.at(-0.02, -0.01, 0.005, -40), 0.17, 0.055);
      leaf(k.at(0.06, 0.02, 0.01, 15), 0.16, 0.06);
      leaf(k.at(0.02, 0.0, 0.015, 110), 0.13, 0.05);
    },
  },
  calm_draught: {
    head: DRAUGHT_HEAD,
    draw: (k) => {
      const h = 0.34;
      vessel(k, h, (t) => (t < 0.62 ? Math.max(0.032, 0.125 * Math.sqrt(Math.max(0, Math.sin(Math.PI * (0.05 + (0.95 * t) / 0.62))))) : 0.032), glassShade(L, W, h * 0.6), CORK, 0.045);
    },
  },
  hollowsight_draught: {
    head: DRAUGHT_HEAD,
    draw: (k) => {
      const h = 0.44;
      vessel(k, h, (t) => (t < 0.78 ? 0.06 : t < 0.86 ? 0.06 - (t - 0.78) * 0.4 : 0.03), (p, n) => {
        const front = n.x > 0.3 && n.y > 0.3;
        if (front && Math.abs(p.z - h * 0.45) < 0.03 && Math.abs(p.x - p.y) < 0.03) return K;
        return glassShade(L, W, h)(p, n);
      }, CORK, 0.04);
    },
  },
  mending_draught: {
    head: DRAUGHT_HEAD,
    draw: (k) => {
      const h = 0.26;
      k.add(pBox(0, 0, 0, 0.18, 0.18, h, 0.025), (p, n) => {
        if (n.y > 0.8 && ((Math.abs(p.x) < 0.02 && Math.abs(p.z - h * 0.48) < 0.075) || (Math.abs(p.z - h * 0.48) < 0.02 && Math.abs(p.x) < 0.065))) return K;
        if (n.x > 0.8 && ((Math.abs(p.y) < 0.02 && Math.abs(p.z - h * 0.48) < 0.075) || (Math.abs(p.z - h * 0.48) < 0.02 && Math.abs(p.y) < 0.065))) return K;
        return n.z > 0.7 ? W : L;
      });
      k.add(pCyl(0, 0, h - 0.01, 0.06, 0.035), L);
      k.add(pCyl(0, 0, h + 0.045, 0.04, 0.03), CORK);
    },
  },
  murky_draught: {
    head: DRAUGHT_HEAD,
    draw: (k) => {
      const h = 0.26;
      vessel(k, h, (t) => (t < 0.72 ? 0.12 + 0.025 * Math.sin(Math.PI * t / 0.72) : 0.05), mottled(W, L, M, 0.04, 45), D, 0.04);
      k.at(0, 0, 0, -45).add(
        pTube(
          [
            [0.05, 0, 0.22],
            [0.15, 0, 0.21],
            [0.14, 0, 0.1],
          ],
          [0.018],
        ),
        L,
      );
    },
  },
  quick_draught: {
    head: 14,
    draw: (k) => {
      const h = 0.55;
      vessel(k, h, (t) => (t < 0.45 ? 0.075 : t < 0.55 ? 0.075 - (t - 0.45) * 0.45 : 0.028), (p, n) => {
        if (p.z < h * 0.45 && Math.floor((p.z + Math.atan2(p.y, p.x) * 0.03) * 25) % 3 === 0) return M;
        return glassShade(L, W, h * 0.45)(p, n);
      }, CORK, 0.04);
    },
  },
  stout_draught: {
    head: DRAUGHT_HEAD,
    draw: (k) => {
      const h = 0.24;
      vessel(k, h, (t) => (t < 0.62 ? 0.14 : t < 0.78 ? 0.14 - (t - 0.62) * 0.55 : 0.05), (p, n) => (p.z > h * 0.18 && p.z < h * 0.42 ? M : glassShade(L, W, h * 0.6)(p, n)), D, 0.05);
    },
  },
  wyrmblood_draught: {
    head: DRAUGHT_HEAD,
    draw: (k) => {
      const h = 0.36;
      vessel(k, h, (t) => (t < 0.4 ? 0.12 * Math.sqrt(Math.sin(Math.PI * (0.1 + t * 1.1))) + 0.005 : Math.max(0.025, 0.12 * (1 - (t - 0.4) / 0.6) ** 1.3)), glassShade(L, W, h * 0.45), K, 0.035);
      k.add(pLathe(0, 0, h + 0.03, 0.08, (t) => 0.035 * (1 - t)), K);
    },
  },
  ember_gland: {
    head: 6,
    draw: (k) => {
      k.add(rough(pEll(0, 0, 0.08, 0.15, 0.12, 0.08), 0.018, 13, 46), (p) => (Math.abs(Math.sin(p.x * 45 + Math.sin(p.y * 35) * 3)) < 0.18 ? M : W));
      k.add(pTube([[0.1, 0.05, 0.05], [0.2, 0.12, 0.02]], [0.025, 0.012]), L);
    },
  },
  glowcap: {
    head: 9,
    scale: 1.3,
    draw: (k) => {
      const cap = (q: Pen, r: number, h: number): void => {
        q.add(pLathe(0, 0, 0, h, (t) => r * 0.28 * (1 - t * 0.3)), L);
        const c = q.add(pEll(0, 0, h, r, r, r * 0.55), (p, n) => (n.z > 0.2 && hash01(47, Math.floor(p.x * 30), Math.floor(p.y * 30)) < 0.2 ? M : n.z < -0.2 ? D : W));
        q.carve(c, pBox(0, 0, h - 1, 2, 2, 1));
      };
      cap(k.at(-0.04, -0.03).part(), 0.13, 0.14);
      cap(k.at(0.1, 0.08).part(), 0.08, 0.08);
    },
  },
  hollow_ichor: {
    head: 9,
    draw: (k) => {
      const h = 0.3;
      vessel(k, h, (t) => (t < 0.4 ? 0.1 * Math.sqrt(Math.sin(Math.PI * (0.12 + t * 1.2))) : Math.max(0.026, 0.1 - (t - 0.4) * 0.22)), (p) => (Math.floor((p.z * 30 + Math.atan2(p.y, p.x) * 0.8) * 1.2) % 3 === 0 ? L : W), K, 0.04);
    },
  },
  salve: {
    head: 4,
    scale: 1.3,
    draw: (k) => {
      k.add(pCyl(0, 0, 0, 0.06, 0.13), M);
      k.add(pLathe(0, 0, 0.06, 0.035, (t) => 0.14 - t * 0.012), (p, n) => (n.z > 0.6 && Math.abs(len2(p.x, p.y) - 0.07) < 0.014 ? D : W));
    },
  },
  soap: {
    head: 8,
    scale: 1.3,
    draw: (k) => {
      k.add(pBox(0, 0, 0, 0.27, 0.17, 0.09, 0.04), (p, n) => (n.z > 0.7 && Math.abs(len2(p.x / 1.5, p.y) - 0.045) < 0.012 ? M : W));
      for (const [x, y, z, r] of [[0.06, 0.05, 0.16, 0.028], [-0.03, 0.08, 0.23, 0.02], [0.1, -0.02, 0.27, 0.016]] as const) {
        k.part().add(pEll(x, y, z, r, r, r), (_p, n) => (n.z > 0.4 && n.y > 0 ? W : M));
      }
    },
  },
  splint: {
    head: 4,
    draw: (k) => {
      const q = k.at(0, 0, 0, -30);
      for (const y of [-0.045, 0.045]) q.add(pBox(0, y, 0, 0.42, 0.06, 0.03, 0.006), (p, n) => (n.z > 0.6 && Math.floor(p.x * 60) % 4 === 0 ? L : W));
      for (const x of [-0.12, 0.1]) q.add(pBox(x, 0, -0.005, 0.06, 0.18, 0.045, 0.012), M);
    },
  },
  spider_venom: {
    head: 6,
    scale: 1.2,
    draw: (k) => {
      const q = k.at(0, 0, 0, -35);
      q.add(pSlab([[0.17, -0.04], [0.26, -0.06], [0.28, 0.04], [0.19, 0.05]], 0, 0.012, 0.004), M);
      const v = q.part();
      v.add(pRod(-0.13, 0.04, 0, 0.055, 0.055), glassShade(L, W, 1));
      v.add(pTube([[0.04, 0, 0.055], [0.11, 0, 0.05]], [0.032, 0.022]), L);
      v.add(pTube([[0.11, 0, 0.05], [0.15, 0, 0.048]], [0.026]), K);
    },
  },
  rune_vial: {
    head: 11,
    draw: (k) => {
      const h = 0.4;
      k.add(pCrystal(0, 0, 0, 0.065, h, 0.0, 0.3), (p, n) => (n.z < 0.5 && (Math.abs(p.z - h * 0.3) < 0.012 || Math.abs(p.z - h * 0.6) < 0.012) ? W : n.z > 0.5 ? W : L));
      k.add(pCrystal(0, 0, h - 0.01, 0.04, 0.09, 0.6, 0.3), K);
    },
  },
  wyrmscale: {
    head: 5,
    draw: (k) => {
      const scale = (q: Pen): void => {
        const poly: readonly (readonly [number, number])[] = [
          [0.2, 0],
          [0.08, 0.12],
          [-0.1, 0.13],
          [-0.16, 0],
          [-0.1, -0.13],
          [0.08, -0.12],
        ];
        const s = q.add(pEll(0, 0, -0.03, 0.22, 0.15, 0.08), (p) => (Math.abs(p.y) < 0.012 || Math.floor((p.x + 0.3) * 30) % 4 === 0 ? L : W));
        q.carve(s, {
          f: (x, y, z) => Math.max(-sdPoly(x, y, poly), -z),
          b: [-1, -1, -1, 1, 1, 1],
        });
        q.carve(s, pBox(0, 0, -1, 2, 2, 1));
      };
      scale(k.at(-0.06, -0.03, 0, 20).part());
      scale(k.at(0.07, 0.06, 0.02, -15).part());
    },
  },

  // ----- ore and stone -----
  ore: {
    head: 7,
    draw: (k) => {
      k.add(rough(pEll(0, 0, 0.1, 0.19, 0.16, 0.12), 0.03, 12, 51), (p) => {
        const v = hash01(52, Math.floor(p.x * 28), Math.floor(p.y * 28), Math.floor(p.z * 28));
        return v < 0.18 ? W : v < 0.3 ? K : M;
      });
    },
  },
  raw_stone: {
    head: 7,
    draw: (k) => {
      k.add(rough(pEll(0, 0, 0.1, 0.2, 0.16, 0.13), 0.035, 9, 53), mottled(W, L, M, 0.06, 54));
    },
  },
  stone_block: {
    head: 9,
    draw: (k) => {
      k.add(pBox(0, 0, 0, 0.44, 0.44, 0.34, 0.012), (p, n) => {
        const top = n.z > 0.7;
        const edge = top ? Math.max(Math.abs(p.x), Math.abs(p.y)) > 0.185 : p.z > 0.31;
        if (edge) return W;
        return hash01(55, Math.floor(p.x * 35), Math.floor(p.y * 35), Math.floor(p.z * 35)) < 0.12 ? M : L;
      });
    },
  },
  fossil: {
    head: 5,
    draw: (k) => {
      k.add(rough(pBox(0, 0, 0, 0.32, 0.26, 0.08, 0.025), 0.006, 25, 56), (p, n) => {
        if (n.z < 0.7) return M;
        const r = len2(p.x, p.y);
        const a = Math.atan2(p.y, p.x);
        if (r > 0.1) return L;
        const s = (Math.log(Math.max(r, 0.004) / 0.004) / 0.55 - a / (2 * Math.PI)) % 1;
        return (s + 1) % 1 < 0.28 ? D : W;
      });
    },
  },
  cut_gem: {
    head: 7,
    scale: 1.3,
    draw: (k) => {
      k.add(pCrystal(0, 0, 0, 0.13, 0.1, 0, Math.PI / 8), (p) => (p.z < 0.04 ? K : D));
      k.add(
        {
          f: (x, y, z) => {
            let d = 0;
            for (let i = 0; i < 4; i += 1) {
              const a = Math.PI / 8 + (i * Math.PI) / 4;
              d = Math.max(d, Math.abs(x * Math.cos(a) + y * Math.sin(a)));
            }
            const t = clamp01((z - 0.1) / 0.1);
            return Math.max(d - (0.13 - t * 0.06), 0.1 - z, z - 0.2);
          },
          b: [-0.15, -0.15, 0.1, 0.15, 0.15, 0.2],
        },
        (_p, n) => (n.z > 0.9 ? W : n.y > 0.2 ? W : n.x > 0.2 ? L : M),
      );
      k.decal((r, pt) => {
        const s = pt(-0.02, -0.02, 0.2);
        r.set(s.x, s.y, W);
        r.set(s.x - 1, s.y, W);
        r.set(s.x, s.y - 1, W);
      });
    },
  },
  rough_gem: {
    head: 9,
    scale: 1.2,
    draw: (k) => {
      k.add(rough(pEll(0, 0, 0.03, 0.16, 0.14, 0.06), 0.015, 14, 57), D);
      k.part().add(pCrystal(-0.02, -0.02, 0.02, 0.055, 0.3, 0.3, 0.2), topSide(W, L, 0.5));
      k.part().add(pCrystal(0.07, -0.05, 0.02, 0.04, 0.2, 0.35, 0.7), topSide(W, L, 0.5));
      k.part().add(pCrystal(-0.05, 0.07, 0.02, 0.035, 0.16, 0.35, 1.1), topSide(W, L, 0.5));
    },
  },
  soil_load: {
    head: 5,
    draw: (k) => {
      heap(k, 0.23, 0.21, 0.12, mottled(L, M, D, 0.035, 58), 58, 0.02);
      for (const [x, y, r] of [[0.14, 0.1, 0.045], [-0.1, 0.16, 0.035]] as const) k.add(rough(pEll(x, y, r * 0.7, r, r, r * 0.8), 0.01, 30, 59), M);
      k.add(pEll(0.17, -0.1, 0.02, 0.03, 0.025, 0.022), W);
    },
  },
  wood_block: {
    head: 9,
    draw: (k) => {
      k.add(pBox(0, 0, 0, 0.44, 0.44, 0.3, 0.01), (p, n) => {
        if (n.x > 0.7) {
          const ring = len2(p.y + 0.05, p.z - 0.1);
          return Math.floor(ring * 60) % 2 === 0 ? L : W;
        }
        if (n.z > 0.7) return Math.floor((p.y + Math.sin(p.x * 18) * 0.012) * 55) % 3 === 0 ? M : W;
        return Math.floor((p.z + Math.sin(p.x * 18 + p.y * 18) * 0.01) * 55) % 3 === 0 ? M : W;
      });
    },
  },
  log: {
    head: 7,
    draw: (k) => {
      const q = k.at(0, 0, 0, -20);
      const r = 0.1;
      q.add(pRod(-0.3, 0.3, 0, r, r), (p) => {
        if (p.x > 0.3 - 0.006) return Math.floor(len2(p.y, p.z - r) * 70) % 2 === 0 ? W : L;
        const a = Math.atan2(p.z - r, p.y);
        if (hash01(61, Math.floor(p.x * 12), Math.floor(a * 2)) < 0.08) return K;
        return Math.floor(a * 7 + Math.sin(p.x * 25)) % 2 === 0 ? D : M;
      });
    },
  },

  // ----- powder -----
  powder: {
    head: 5,
    colour: true,
    draw: (k) => {
      heap(k, 0.2, 0.19, 0.1, (p) => {
        const v = hash01(62, Math.floor(p.x * 45), Math.floor(p.y * 45), Math.floor(p.z * 45));
        return v < 0.15 ? 0x6a6a6e : v < 0.3 ? 0x242426 : 0x3e3e42;
      }, 62);
    },
  },
  powder_keg: {
    head: 9,
    colour: true,
    draw: (k) => {
      const h = 0.36;
      k.add(pLathe(0, 0, 0, h, (t) => 0.13 + 0.025 * Math.sin(Math.PI * t)), (p, n) => {
        const t = p.z / h;
        if (n.z > 0.8) return len2(p.x - 0.04, p.y - 0.04) < 0.025 ? 0x3a2a1c : 0x8a6a46;
        if ((t > 0.1 && t < 0.18) || (t > 0.82 && t < 0.9)) return 0x50525a;
        if (t > 0.44 && t < 0.56) return 0xb83226;
        return Math.floor(Math.atan2(p.y, p.x) * 3.2) % 2 === 0 ? 0x7a5634 : 0x6a4a2c;
      });
      k.decal((r, pt) => {
        const a = pt(0.04, 0.04, h);
        r.line(a.x, a.y, a.x + 2, a.y - 3, 0x2a2420);
        r.set(a.x + 3, a.y - 3, 0x2a2420);
      });
    },
  },
  blasting_oil: {
    head: 10,
    draw: (k) => {
      const h = 0.36;
      vessel(k, h, (t) => (t < 0.7 ? 0.13 * Math.sqrt(Math.max(0, Math.sin(Math.PI * (0.06 + t * 1.2)))) + 0.02 : t < 0.9 ? 0.045 : 0.06), glassShade(L, W, h * 0.6), K, 0.04);
      k.add(pEll(0, 0, h + 0.045, 0.06, 0.06, 0.02), M);
    },
  },
  burst_rune: {
    head: 4,
    draw: (k) => {
      k.add(pBox(0, 0, 0, 0.32, 0.32, 0.06, 0.02), (p, n) => {
        if (n.z < 0.7) return D;
        const a = Math.abs(p.x);
        const b = Math.abs(p.y);
        const diamond = Math.abs(a + b - 0.1) < 0.013;
        const cross = (a < 0.011 && b < 0.13) || (b < 0.011 && a < 0.13);
        return diamond || cross ? W : M;
      });
    },
  },
  wet_powder: {
    head: 4,
    draw: (k) => {
      k.add(pSlab([[-0.22, 0.02], [-0.12, -0.14], [0.1, -0.17], [0.22, -0.02], [0.16, 0.16], [-0.06, 0.2]], 0, 0.012, 0.005), D);
      heap(k, 0.17, 0.15, 0.07, mottled(L, M, D, 0.04, 63), 63, 0.015);
    },
  },

  // ----- remains -----
  corpse: {
    head: 9,
    colour: true,
    draw: (k) => {
      k.add(pSlab([[-0.24, -0.02], [-0.1, -0.2], [0.12, -0.18], [0.24, 0.0], [0.15, 0.18], [-0.12, 0.17]], 0, 0.01, 0.004), 0x5a1414);
      const q = k.at(0, 0, 0, -25);
      const hide = (p: V3, n: V3): Rgb => (n.z > 0.7 ? 0x9a6a54 : hash01(64, Math.floor(p.x * 40), Math.floor(p.z * 40)) < 0.2 ? 0x6a4232 : 0x84584a);
      q.add(pEll(-0.02, 0, 0.09, 0.17, 0.1, 0.09), hide);
      q.add(pEll(0.18, 0.03, 0.06, 0.07, 0.06, 0.055), hide);
      for (const [x, y] of [[-0.11, -0.05], [-0.1, 0.05], [0.07, -0.05], [0.07, 0.05]] as const) q.add(pTube([[x, y, 0.13], [x + (x < 0 ? -0.03 : 0.03), y * 1.6, 0.27]], [0.022, 0.016]), 0x7a4e3e);
      q.decal((r, pt) => {
        const e = pt(0.22, 0.06, 0.09);
        r.set(e.x, e.y, 0x1a0c0a);
      });
    },
  },
  bog_body: {
    // One of the drowned on its side, the knees drawn up, on a smear of peat: in the colours it walks in.
    head: 9,
    colour: true,
    draw: (k) => {
      k.add(pSlab([[-0.3, 0.02], [-0.16, -0.16], [0.14, -0.18], [0.32, 0.0], [0.16, 0.17], [-0.16, 0.18]], 0, 0.01, 0.004), 0x2a2018);
      const q = k.at(0, 0, 0, -20);
      const skin = 0x7ab4a8;
      q.add(pEll(0.02, 0, 0.07, 0.12, 0.085, 0.07), 0x35564f);
      q.add(pEll(0.22, 0, 0.075, 0.07, 0.065, 0.065), skin);
      q.add(pEll(0.25, -0.03, 0.1, 0.055, 0.05, 0.05), 0x16241f);
      q.add(pTube([[-0.08, 0.0, 0.07], [-0.16, 0.12, 0.08]], [0.045, 0.036]), 0x28403c);
      q.add(pTube([[-0.16, 0.12, 0.08], [-0.28, 0.02, 0.05]], [0.034, 0.024]), skin);
      q.add(pTube([[0.1, 0.05, 0.12], [0.03, 0.15, 0.1], [0.13, 0.15, 0.07]], [0.026, 0.022, 0.02]), skin);
    },
  },
  rotten: {
    head: 9,
    frames: 2,
    draw: (k) => {
      heap(k, 0.2, 0.18, 0.11, mottled(L, M, D, 0.04, 65), 65, 0.03);
      k.add(pEll(0.06, 0.05, 0.03, 0.07, 0.06, 0.05), mottled(W, L, M, 0.03, 66));
      const f = k.frame;
      k.decal((r, pt) => {
        const spots: readonly (readonly [number, number, number])[] = f === 0 ? [[-0.05, -0.1, 0.25], [0.1, 0.0, 0.33], [0.0, 0.12, 0.22]] : [[-0.1, -0.05, 0.3], [0.06, -0.05, 0.25], [0.04, 0.1, 0.32]];
        for (const [x, y, z] of spots) {
          const s = pt(x, y, z);
          r.set(s.x, s.y, X);
          r.set(s.x + (f === 0 ? 1 : -1), s.y - 1, D);
        }
      });
    },
  },
  skeleton: {
    head: 7,
    draw: (k) => {
      skull(k.at(0.1, 0.1, 0, 0).part(), 0.075, W, false);
      const b = k.part();
      bone(b, -0.2, -0.04, 0.02, -0.14, 0.02, 0.018, L);
      bone(b, -0.18, 0.06, -0.02, -0.02, 0.05, 0.016, W);
      for (let i = 0; i < 4; i += 1) b.add(pTorus(-0.08 + i * 0.035, 0.1 - i * 0.035, 0.02, 0.035, 0.008), L);
    },
  },
  seed: {
    head: 4,
    scale: 1.5,
    draw: (k) => {
      const spots: readonly (readonly [number, number, number])[] = [
        [-0.08, -0.04, 10],
        [0.0, -0.09, 60],
        [0.08, -0.03, 120],
        [-0.03, 0.05, 30],
        [0.06, 0.07, 90],
        [-0.11, 0.08, 150],
        [0.0, 0.0, 80],
      ];
      spots.forEach(([x, y, a], i) => {
        const z = i === spots.length - 1 ? 0.035 : 0;
        k.at(x, y, z, a).part().add(pEll(0, 0, 0.022, 0.045, 0.028, 0.024), (p) => (p.x > 0.022 ? D : W));
      });
    },
  },

  // ----- textiles and animal goods -----
  bone_pile: {
    head: 6,
    draw: (k) => {
      bone(k.part(), -0.2, 0.05, 0.15, -0.1, 0.02, 0.02, L);
      bone(k.part(), -0.12, -0.14, 0.12, 0.14, 0.055, 0.018, W);
      bone(k.part(), -0.18, -0.06, 0.18, 0.04, 0.09, 0.017, W);
    },
  },
  // A knuckle bone as broad as a dwarf's chest: a waisted shaft on two double knobs.
  giant_knuckle: {
    head: 7,
    draw: (k) => {
      const c = mottled(W, L, M, 0.05, 31);
      k.part().add(pTube([[-0.12, 0.05, 0.09], [0, 0, 0.085], [0.12, -0.05, 0.09]], [0.085, 0.055, 0.085]), c);
      for (const s of [-1, 1]) {
        const end = k.at(s * 0.15, -s * 0.06, 0, 0).part();
        end.add(pEll(0.02 * s, 0.055, 0.085, 0.07, 0.07, 0.08), c);
        end.add(pEll(-0.01 * s, -0.055, 0.085, 0.07, 0.065, 0.075), c);
      }
    },
  },
  // A drake's heart, as big as a bucket: two lobes to a point, and the stumps of its great vessels.
  drake_heart: {
    head: 7,
    draw: (k) => {
      const c = mottled(W, L, M, 0.06, 17);
      const q = k.at(0, 0, 0, -20).part();
      q.add(pEll(-0.06, 0.05, 0.11, 0.1, 0.09, 0.1), c);
      q.add(pEll(-0.05, -0.06, 0.105, 0.1, 0.085, 0.095), c);
      q.add(pEll(0.07, 0, 0.08, 0.12, 0.07, 0.07), c);
      const v = k.at(0, 0, 0, -20).part();
      v.add(pTube([[-0.1, 0.03, 0.17], [-0.16, 0.05, 0.22]], [0.032, 0.026]), D);
      v.add(pTube([[-0.07, -0.05, 0.18], [-0.08, -0.09, 0.24]], [0.026, 0.02]), D);
    },
  },
  // An iron boar's bristles, tied: stiff as wire, as long as a forearm.
  iron_bristle: {
    head: 5,
    scale: 1.2,
    draw: (k) => {
      const q = k.at(0, 0, 0, -30);
      for (let i = 0; i < 7; i += 1) {
        const y = (i - 3) * 0.016;
        const z = 0.03 + (i % 2) * 0.022;
        q.part().add(pTube([[-0.18, y * 0.7, z], [0.04, y, z], [0.24, y * 2.6, z + 0.03]], [0.013, 0.012, 0.004]), i % 3 === 0 ? D : i % 2 === 0 ? L : M);
      }
      q.part().add(pTube([[-0.09, -0.055, 0.04], [-0.09, 0, 0.075], [-0.09, 0.055, 0.04]], [0.018]), W);
    },
  },
  // A roc's feather, as long as a dwarf: a bent quill and a barred vane, split where the wind has had it.
  roc_feather: {
    head: 5,
    scale: 1.25,
    draw: (k) => {
      const q = k.at(0, 0, 0, -35);
      for (let i = 0; i < 9; i += 1) {
        const x = -0.1 + i * 0.043;
        const w = 0.075 * Math.sin(((i + 1.4) / 10.4) * Math.PI);
        q.part().add(pEll(x, 0, 0.03 + 0.01 * Math.sin(i), 0.03, Math.max(0.018, w), 0.012), i % 3 === 1 ? D : i % 3 === 2 ? M : L);
      }
      q.part().add(pTube([[-0.27, 0, 0.02], [0, 0, 0.046], [0.27, 0, 0.03]], [0.014, 0.012, 0.005]), W);
    },
  },
  // A billet of old root's heartwood: split wood, darker in the middle, and one twig on it that is still green in spirit.
  heartwood: {
    head: 6,
    draw: (k) => {
      const q = k.at(0, 0, 0, 25);
      const c = mottled(L, M, D, 0.05, 23);
      q.part().add(pTube([[-0.22, 0.02, 0.08], [-0.05, -0.02, 0.09], [0.2, 0.01, 0.08]], [0.085, 0.075, 0.08]), c);
      q.part().add(pEll(0.215, 0.01, 0.08, 0.02, 0.055, 0.055), W);
      q.part().add(pEll(0.23, 0.01, 0.08, 0.015, 0.025, 0.025), D);
      q.part().add(pTube([[-0.06, 0.03, 0.15], [-0.09, 0.08, 0.22], [-0.03, 0.11, 0.27]], [0.02, 0.014, 0.006]), M);
    },
  },
  // The rime wyrm's heart: a lump of clear ice with something dark in the middle, and the frost standing off it in needles.
  rime_heart: {
    head: 7,
    draw: (k) => {
      const q = k.at(0, 0, 0, 15).part();
      q.add(pEll(-0.05, 0.04, 0.11, 0.11, 0.1, 0.1), mottled(W, W, L, 0.05, 29));
      q.add(pEll(0.06, -0.03, 0.085, 0.11, 0.08, 0.075), mottled(W, L, M, 0.05, 31));
      q.add(pEll(0.03, -0.09, 0.1, 0.04, 0.03, 0.04), K);
      for (const [x, y, z] of [[-0.19, 0.08, 0.16], [-0.12, 0.12, 0.25], [0, 0.09, 0.27], [0.13, 0.03, 0.2], [0.2, -0.05, 0.12], [-0.17, -0.07, 0.12]] as const) {
        k.at(0, 0, 0, 15).part().add(pTube([[x * 0.5, y * 0.5, 0.11 + (z - 0.11) * 0.5], [x, y, z]], [0.02, 0.004]), W);
      }
    },
  },
  // The black hound's pelt, thrown down in a heap: long hair, and hardly a highlight on it.
  hound_pelt: {
    head: 6,
    draw: (k) => {
      const q = k.at(0, 0, 0, 10).part();
      q.add(pEll(0, 0.01, 0.05, 0.24, 0.15, 0.05), mottled(K, D, K, 0.05, 43));
      q.add(pEll(-0.06, 0.04, 0.1, 0.13, 0.09, 0.06), mottled(K, D, M, 0.05, 47));
      for (const [x, y] of [[-0.24, -0.08], [-0.22, 0.12], [0.24, -0.09], [0.22, 0.11]] as const) q.add(pTube([[x * 0.7, y * 0.7, 0.05], [x, y, 0.025]], [0.05, 0.025]), K);
    },
  },
  // The heart of a dawn troll: a grey pebble as big as a head, split across, with something glittering in the split.
  troll_heartstone: {
    head: 6,
    draw: (k) => {
      const q = k.at(0, 0, 0, 20).part();
      q.add(pEll(-0.08, 0.03, 0.12, 0.13, 0.12, 0.12), mottled(M, L, D, 0.05, 37));
      q.add(pEll(0.1, -0.02, 0.1, 0.1, 0.1, 0.1), mottled(M, L, D, 0.05, 41));
      q.add(pTube([[0.03, -0.1, 0.06], [0.01, -0.09, 0.13], [0.04, -0.06, 0.2]], [0.012, 0.02, 0.012]), K);
      q.add(pEll(0.015, -0.105, 0.12, 0.014, 0.012, 0.03), W);
    },
  },
  cloth: {
    head: 6,
    draw: (k) => {
      for (let i = 0; i < 3; i += 1) {
        const q = k.at((i - 1) * 0.012, (1 - i) * 0.01, i * 0.045, (i - 1) * 4);
        q.add(pBox(0, 0, 0, 0.36, 0.26, 0.045, 0.016), (p, n) => (n.z > 0.7 ? (Math.floor((p.x + p.y) * 30) % 2 === 0 ? W : L) : Math.abs(p.z - 0.0225) < 0.006 ? M : L));
      }
    },
  },
  feather: {
    head: 4,
    scale: 1.3,
    draw: (k) => {
      const q = k.at(0, 0, 0, -35);
      const vane: readonly (readonly [number, number])[] = [
        [-0.12, 0],
        [-0.04, 0.07],
        [0.14, 0.07],
        [0.26, 0.01],
        [0.14, -0.055],
        [-0.04, -0.06],
      ];
      q.add(pSlab(vane, 0.01, 0.02, 0.005), (p) => (Math.abs(p.y) < 0.01 ? M : Math.floor((p.x - Math.abs(p.y) * 0.8) * 60) % 3 === 0 ? L : W));
      q.add(pTube([[-0.22, 0, 0.015], [-0.1, 0, 0.018]], [0.014]), M);
    },
  },
  fiber: {
    head: 5,
    scale: 1.2,
    draw: (k) => {
      const q = k.at(0, 0, 0, -25);
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 24; i += 1) {
        const a = (i / 24) * Math.PI * 2;
        pts.push([Math.cos(a) * 0.2, Math.sin(a) * 0.075, 0.04]);
      }
      q.add(pTube(pts, [0.04]), (p) => (Math.floor((p.z * 2 + Math.atan2(p.y, p.x) * 0.15) * 40) % 2 === 0 ? W : L));
      q.add(pRod(0.13, 0.17, 0, 0.04, 0.05), D);
    },
  },
  raw_hide: {
    head: 4,
    draw: (k) => {
      const poly: readonly (readonly [number, number])[] = [
        [-0.26, -0.06],
        [-0.3, -0.14],
        [-0.16, -0.11],
        [-0.06, -0.17],
        [0.1, -0.15],
        [0.18, -0.2],
        [0.22, -0.09],
        [0.28, 0.0],
        [0.22, 0.1],
        [0.18, 0.2],
        [0.08, 0.13],
        [-0.08, 0.16],
        [-0.17, 0.1],
        [-0.3, 0.14],
        [-0.26, 0.04],
      ];
      k.at(0, 0, 0, 10).add(pSlab(poly, 0, 0.025, 0.008), (p, n) => (n.z < 0.6 ? M : hash01(67, Math.floor(p.x * 45 + p.y * 12), Math.floor(p.y * 18)) < 0.3 ? L : W));
    },
  },
  salted_hide: {
    head: 6,
    draw: (k) => {
      const q = k.at(0, 0, 0, -20);
      q.add(pRod(-0.2, 0.2, 0, 0.075, 0.075), (p) => {
        if (p.x > 0.194) return Math.floor(Math.atan2(p.z - 0.075, p.y) * 1.6 + len2(p.y, p.z - 0.075) * 50) % 2 === 0 ? L : M;
        return hash01(68, Math.floor(p.x * 50), Math.floor(p.y * 50), Math.floor(p.z * 50)) < 0.22 ? W : L;
      });
      for (const x of [-0.1, 0.1]) q.add(pRod(x - 0.015, x + 0.015, 0, 0.075, 0.082), D);
    },
  },
  horn: {
    head: 7,
    scale: 1.1,
    draw: (k) => {
      const pts: [number, number, number][] = [];
      const radii: number[] = [];
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12;
        const a = t * 2.6;
        pts.push([-0.16 + Math.sin(a) * 0.17, 0.12 - (1 - Math.cos(a)) * 0.12, 0.07 + t * 0.06]);
        radii.push(0.075 * (1 - t) + 0.01);
      }
      k.at(0, 0, 0, -30).add(pTube(pts, radii), (p) => (Math.floor(len2(p.x + 0.16, p.y - 0.12) * 45) % 3 === 0 ? D : W));
    },
  },
  leather_piece: {
    head: 4,
    draw: (k) => {
      const poly: readonly (readonly [number, number])[] = [
        [-0.22, -0.13],
        [0.18, -0.15],
        [0.22, 0.12],
        [-0.2, 0.14],
      ];
      k.at(0, 0, 0, 8).add(pSlab(poly, 0, 0.03, 0.012), (p, n) => {
        if (n.z < 0.6) return M;
        const e = -sdPoly(p.x, p.y, poly);
        if (e > 0.02 && e < 0.034 && Math.floor((p.x + p.y) * 45) % 2 === 0) return D;
        return hash01(69, Math.floor(p.x * 30), Math.floor(p.y * 30)) < 0.15 ? L : W;
      });
      k.at(0.02, 0.0, 0.03, 8).add(
        pSlab(
          [
            [-0.18, 0.02],
            [0.16, 0.01],
            [0.18, 0.12],
            [-0.16, 0.13],
          ],
          0,
          0.03,
          0.012,
        ),
        (_p, n) => (n.z > 0.6 ? L : M),
      );
    },
  },
  reed: {
    head: 5,
    draw: (k) => {
      const q = k.at(0, 0, 0, -25);
      for (let i = 0; i < 6; i += 1) {
        const y = (i - 2.5) * 0.025;
        const z = 0.02 + (i % 2) * 0.025;
        q.add(pTube([[-0.3, y * 1.4, 0.015], [0.2, y, z]], [0.014]), (p) => (Math.floor(p.x * 18) % 4 === 0 ? M : W));
        q.add(pEll(0.25, y * 1.1, z, 0.06, 0.02, 0.02), D);
      }
      q.add(pTube([[-0.06, -0.09, 0.04], [-0.06, 0.09, 0.04]], [0.04]), M);
    },
  },
  shell_piece: {
    head: 5,
    draw: (k) => {
      const q = k.at(0, 0, 0, 15);
      const fan: [number, number][] = [[-0.12, 0]];
      for (let i = 0; i <= 10; i += 1) {
        const a = -1.0 + (i / 10) * 2.0;
        fan.push([-0.12 + Math.cos(a) * 0.3, Math.sin(a) * 0.3]);
      }
      const s = q.add(pEll(-0.12, 0, -0.07, 0.3, 0.3, 0.13), (p) => (Math.floor((Math.atan2(p.y, p.x + 0.12) + 2) * 9) % 2 === 0 ? W : M));
      q.carve(s, { f: (x, y) => -sdPoly(x, y, fan), b: [-1, -1, -1, 1, 1, 1] });
      q.carve(s, pBox(0, 0, -1, 2, 2, 1));
      q.add(pBox(-0.14, 0, 0, 0.06, 0.1, 0.03, 0.01), L);
    },
  },
  giant_skull: {
    head: 14,
    draw: (k) => {
      skull(k.at(-0.02, -0.02), 0.15, W, true);
    },
  },
  skull: {
    head: 7,
    scale: 1.3,
    draw: (k) => {
      skull(k, 0.13, W, false);
    },
  },
  straw: {
    head: 6,
    draw: (k) => {
      heap(k, 0.22, 0.19, 0.1, (p) => (Math.floor((p.x * 0.8 + p.y * 0.6 + Math.sin(p.y * 30) * 0.03) * 50) % 3 === 0 ? M : W), 70, 0.018);
      for (const [x0, y0, x1, y1] of [[-0.22, 0.05, -0.05, 0.08], [0.06, -0.2, 0.2, -0.1], [0.1, 0.14, 0.26, 0.12]] as const) k.add(pTube([[x0, y0, 0.012], [x1, y1, 0.03]], [0.009]), L);
    },
  },
  thread: {
    head: 8,
    scale: 1.2,
    draw: (k) => {
      k.add(pCyl(0, 0, 0, 0.03, 0.11), D);
      k.add(pCyl(0, 0, 0.03, 0.17, 0.08), (p) => (Math.floor(p.z * 100) % 2 === 0 ? W : M));
      k.add(pCyl(0, 0, 0.2, 0.03, 0.11), D);
      k.add(pTube([[0.07, 0.06, 0.11], [0.12, 0.15, 0.012], [0.26, 0.1, 0.012]], [0.012]), W);
    },
  },
  tusk: {
    head: 8,
    draw: (k) => {
      const pts: [number, number, number][] = [];
      const radii: number[] = [];
      for (let i = 0; i <= 10; i += 1) {
        const t = i / 10;
        const a = t * 1.3;
        pts.push([-0.3 + Math.sin(a) * 0.45, (1 - Math.cos(a)) * 0.25 - 0.1, 0.06 + t * t * 0.12]);
        radii.push(0.06 * (1 - t * 0.85));
      }
      k.at(0, 0, 0, -20).add(pTube(pts, radii), (p, n) => (n.z > 0.75 ? W : p.x < -0.26 ? D : L));
    },
  },
  wool_raw: {
    head: 6,
    draw: (k) => {
      const blobs: readonly (readonly [number, number, number, number])[] = [
        [-0.08, -0.04, 0.06, 0.08],
        [0.07, -0.06, 0.06, 0.075],
        [0.0, 0.08, 0.06, 0.08],
        [-0.01, -0.01, 0.13, 0.07],
        [0.1, 0.06, 0.05, 0.06],
      ];
      for (const [x, y, z, r] of blobs) k.add(rough(pEll(x, y, z, r, r, r * 0.85), 0.012, 40, 71), (p, n) => (n.z > 0.4 && hash01(72, Math.floor(p.x * 60), Math.floor(p.y * 60)) < 0.3 ? L : W));
    },
  },
};

/** The rows that take their material's colour, drawn at the floor's centre. */
function itemDef(key: string, row: Row, draw: Draw = row.draw, scale = row.scale ?? 1): SpriteDef {
  return {
    key,
    ...frame(row.head),
    facings: 1,
    frames: { idle: row.frames ?? 1 },
    tint: row.colour === true ? 'none' : 'material',
    draw(r, ctx) {
      const scene = new Scene();
      draw(new Pen(scene, IDENTITY, scene.nextPart(), ctx.frame).at(0, 0, 0, 0, scale));
      render(r, ctx, scene, row.colour !== true, row.shine === true);
    },
  };
}

// ---------- piles ----------

/** A pile: the row drawn again at a few places, each a part of its own. */
interface Pile {
  readonly head: number;
  readonly draw: Draw;
}

/** How much smaller a row is drawn in its pile than alone. */
const PILE_SCALE = 0.85;

/** The row's drawing at (x, y, z) turned `deg` and scaled, as a part of its own. */
const place = (draw: Draw, k: Pen, x: number, y: number, z: number, deg: number, scale = 1): void => draw(k.at(x, y, z, deg, scale).part());

/** Three of the row in a triangle, each a little turned. */
const spread =
  (id: string, d = 0.15, head = 0, scale = PILE_SCALE): Pile => {
    const row = ROWS[id] as Row;
    const sc = (row.scale ?? 1) * scale;
    return {
      head: row.head + head,
      draw: (k) => {
        place(row.draw, k, -d, -d * 0.6, 0, 20, sc);
        place(row.draw, k, d * 0.9, -d * 0.8, 0, -35, sc);
        place(row.draw, k, 0, d * 0.9, 0, 60, sc);
      },
    };
  };

/** The row stacked `n` high, each `dz` above the last, fanned toward the back so each shows. */
const stacked =
  (id: string, n: number, dz: number): Pile => {
    const row = ROWS[id] as Row;
    const sc = (row.scale ?? 1) * PILE_SCALE;
    return {
      head: row.head + Math.ceil(n * dz * sc * 15),
      draw: (k) => {
        for (let i = 0; i < n; i += 1) {
          const f = i - (n - 1) / 2;
          place(row.draw, k, f * 0.06, -f * 0.06, i * dz * sc, i * 17, sc);
        }
      },
    };
  };

/** Bars, bricks, blocks and logs laid in courses, each course across the one below. */
const courses =
  (id: string, rows: readonly (readonly (readonly [number, number])[])[], dz: number, deg0 = 0): Pile => {
    const row = ROWS[id] as Row;
    return {
      head: row.head + Math.ceil((rows.length - 1) * dz * 15),
      draw: (k) => {
        rows.forEach((course, c) => {
          for (const [a, b] of course) place(row.draw, k, a, b, c * dz, deg0 + (c % 2) * 90);
        });
      },
    };
  };

/** Four blocks on the floor and one on them. */
const blocks =
  (id: string, dz: number): Pile => {
    const row = ROWS[id] as Row;
    const sc = 0.8;
    return {
      head: row.head + Math.ceil(dz * sc * 15) - 3,
      draw: (k) => {
        for (const [x, y] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]] as const) place(row.draw, k, x, y, 0, 0, sc);
        place(row.draw, k, 0, 0, dz * sc, 0, sc);
      },
    };
  };

const PILES: Readonly<Record<string, Pile>> = {
  // T-1285: three ingots lying the same way, two and one on them, so each shows.
  bar: {
    head: 8,
    draw: (k) => {
      for (const [y, z] of [[-0.11, 0], [0.11, 0], [0, 0.11]] as const) place((ROWS['bar'] as Row).draw, k, 0, y, z, 0);
    },
  },
  charcoal_bar: courses('charcoal_bar', [[[0, -0.13], [0, 0.13]], [[-0.1, 0], [0.1, 0]], [[0, 0]]], 0.17),
  coal_bar: courses('coal_bar', [[[-0.17, -0.11], [0.17, -0.11], [-0.17, 0.11], [0.17, 0.11]], [[0, -0.1], [0, 0.1]]], 0.14),
  dung_cake: stacked('dung_cake', 4, 0.075),
  peat_brick: courses('peat_brick', [[[0, -0.09], [0, 0.09]], [[-0.09, 0], [0.09, 0]], [[0, -0.09], [0, 0.09]]], 0.13),
  stone_block: blocks('stone_block', 0.34),
  wood_block: blocks('wood_block', 0.3),
  log: {
    head: 12,
    draw: (k) => {
      // Logs side by side, three, two and one, all along one way.
      const log = (ROWS['log'] as Row).draw;
      const across = (n: number): [number, number] => [Math.sin((20 * Math.PI) / 180) * n, Math.cos((20 * Math.PI) / 180) * n];
      for (const [n, z] of [[-1, 0], [0, 0], [1, 0], [-0.5, 1], [0.5, 1], [0, 2]] as const) {
        const [x, y] = across(n * 0.2);
        place(log, k, x, y, z * 0.17, 0);
      }
    },
  },
  cheese: {
    head: 9,
    draw: (k) => {
      for (const [x, y, z] of [[-0.13, -0.08, 0], [0.12, -0.12, 0], [0.0, 0.14, 0], [0, 0, 0.15]] as const) wheel(k.at(x, y, z).part(), 0.17, 0.15, (_p, n) => (n.z > 0.6 ? L : M));
    },
  },
  egg: {
    head: 7,
    draw: (k) => {
      for (const [x, y, z] of [[-0.11, -0.09, 0], [0.07, -0.13, 0], [0.13, 0.05, 0], [-0.04, 0.11, 0], [-0.15, 0.09, 0], [0.0, -0.01, 0.08]] as const) place((ROWS['egg'] as Row).draw, k, x, y, z, 0, 1.2);
    },
  },
  fat: spread('fat'),
  cured_fish: stacked('cured_fish', 3, 0.035),
  raw_fish: stacked('raw_fish', 3, 0.06),
  honey: spread('honey', 0.14),
  honeycomb: stacked('honeycomb', 3, 0.08),
  easy_meal: spread('easy_meal', 0.15),
  fine_meal: spread('fine_meal', 0.14, 0, 0.62),
  lavish_meal: spread('lavish_meal', 0.15, 0, 0.6),
  feast: spread('feast', 0.16, 0, 0.55),
  cured_meat: spread('cured_meat', 0.13),
  raw_meat: stacked('raw_meat', 3, 0.055),
  milk: spread('milk', 0.15),
  flour: spread('flour', 0.15),
  plant_food: {
    head: 10,
    draw: (k) => {
      heap(k.part(), 0.24, 0.22, 0.12, flecked(M, D, 0.3, 0.05, 73), 73);
      const fruit = (p: V3, n: V3): Rgb => (n.z > 0.85 ? W : hash01(43, Math.floor(p.x * 40), Math.floor(p.y * 40), Math.floor(p.z * 40)) < 0.15 ? M : L);
      const spots: readonly (readonly [number, number, number])[] = [
        [-0.08, -0.06, 0.1],
        [0.08, -0.08, 0.1],
        [0.0, 0.06, 0.13],
        [-0.12, 0.1, 0.05],
        [0.14, 0.08, 0.06],
        [0.03, -0.0, 0.2],
      ];
      spots.forEach(([x, y, z], i) => k.part().add(pEll(x, y, z, 0.075, 0.075, 0.07), (p, n) => (i === 5 ? (n.z > 0.85 ? W : L) : fruit(p, n))));
    },
  },
  salt: {
    head: 9,
    draw: (k) => {
      k.add(pLathe(0, 0, 0, 0.26, (t) => 0.27 * (1 - t) ** 0.85 + 0.01), (p, n) => (hash01(44, Math.floor(p.x * 45), Math.floor(p.y * 45), Math.floor(p.z * 45)) < 0.15 ? (n.z > 0.5 ? L : M) : W), 9);
    },
  },
  tallow: spread('tallow', 0.14),
  beeswax: courses('beeswax', [[[0, -0.1], [0, 0.1]], [[-0.15, 0], [0.15, 0]]], 0.11),
  seed: {
    head: 9,
    draw: (k) => {
      const s = k.add(pLathe(0, 0, 0, 0.3, (t) => (t < 0.85 ? 0.16 + 0.03 * Math.sin(Math.PI * t * 0.9) : 0.17)), (p) => (Math.floor(p.z * 40) % 4 === 0 ? D : L));
      k.carve(s, pCyl(0, 0, 0.25, 1, 0.15));
      k.add(rough(pEll(0, 0, 0.24, 0.15, 0.15, 0.04), 0.008, 50, 74), flecked(W, M, 0.3, 0.02, 75));
      for (const [x, y] of [[0.2, 0.06], [0.14, 0.17], [0.23, -0.04]] as const) k.at(x, y, 0, x * 300).add(pEll(0, 0, 0.022, 0.04, 0.026, 0.022), W);
    },
  },
};

// ---------- categories ----------

/** The categories only these rows have, each drawn by one of its rows (in its material's colour). */
export const GOODS_CATEGORIES: Readonly<Record<string, string>> = {
  bar: 'bar',
  craft: 'figurine',
  drink: 'drink',
  farm: 'bone_ash',
  food: 'flour',
  'food/meal': 'easy_meal',
  'food/meat': 'cured_meat',
  'food/fish': 'raw_fish',
  medical: 'bandage',
  'medical/draught': 'calm_draught',
  ore: 'ore',
  powder: 'wet_powder',
  refuse: 'rotten',
  seed: 'seed',
  stone: 'raw_stone',
  textile: 'cloth',
  'textile/bone': 'bone_pile',
  wood: 'log',
};

// ---------- registration ----------

/** The item rows the batch draws. */
export const GOODS_ITEM_IDS: readonly string[] = Object.keys(ROWS).sort();
/** The rows with a pile of their own. */
export const GOODS_PILE_IDS: readonly string[] = Object.keys(PILES).sort();

for (const id of GOODS_ITEM_IDS) defineSprite(itemDef(`item:${id}`, ROWS[id] as Row));
for (const id of GOODS_PILE_IDS) {
  const pile = PILES[id] as Pile;
  const row = ROWS[id] as Row;
  defineSprite(itemDef(`pile:${id}`, { ...row, head: pile.head }, pile.draw, 1));
}
for (const [cat, id] of Object.entries(GOODS_CATEGORIES)) {
  const row = ROWS[id] as Row;
  if (row.colour === true) throw new Error(`items-goods: item-cat:${cat} is drawn by ${id}, which is drawn in colour`);
  defineSprite(itemDef(`item-cat:${cat}`, row));
}

/** The rows drawn in colour (`tint: 'none'`): their own colour is too dark for a multiply to show their shape. */
export const GOODS_IN_COLOUR: readonly string[] = GOODS_ITEM_IDS.filter((id) => (ROWS[id] as Row).colour === true);

