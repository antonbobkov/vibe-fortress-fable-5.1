/**
 * The art of the creatures that are neither humanoid nor quadruped (23 § Graphical mode ›
 * Creatures, The sprite atlas): the crawlers (cave crab, cave crawler, giant cave spider, glow
 * beetle, hollow crawler, wisp), the serpents (crocodile, ember newt, giant lizard, magma wyrm), the
 * chicken, the fliers (cave bat, blood bat, crag eagle; 08 § Fliers), the blind fish, the Hollow Maw, and the Gloam catapult
 * (a machine on the `engine` plan).
 *
 * These bodies are wide and low, seen from the steep camera mostly from above, so they are not
 * drawn as flat profiles: each frame is a small model of lit ellipsoids and limbs in the creature's
 * own space (forward, side, up), posed for its animation and frame, and cast onto whole pixels by
 * the same steep orthographic view the object basis describes (a thing's true height at the
 * camera's pitch). The creature is turned a little off its walking diagonal, toward the profile the
 * quadrupeds and humanoids are drawn in, so all the creatures read alike. Classic light: a surface
 * that faces up at 1, one that faces the viewer's lower left (+v) at 0.8, one that faces the lower
 * right (+u) at 0.6, an underside a step darker; a part behind a nearer part darkened along their
 * seam; a one-pixel dark outline round it all and a soft shadow on the ground.
 *
 * Every frame is in neutral greys and takes the species' colour at draw time (`tint: 'species'`):
 * the brightest pixel is white, the colour exactly, so a glowing eye, an ember spot or a tooth is
 * a white part on a body drawn darker. Two facings are drawn (the atlas mirrors them): facing 0,
 * toward the lower right, is the front drawing; facing 3, toward the upper right, the back drawing.
 * Every species has idle 2, walk 4, attack 3, hurt 1, lying 1 and asleep 1 frames, and a frame of
 * its size class's size (the quadrupeds' classes, by the row's `size`), its anchor placed so every
 * frame fits with a clear pixel round the edge.
 *
 * Every shape here is drawn by this code for Deepholm; nothing is traced from or modelled on any
 * other game's art. The giant cave spider and the bird take their look from T-921's mock.
 */

import { defineSprite, type SpriteDef, type SpriteDrawContext } from '../registry';
import { GREAT_FRAME, QUADRUPED_CLASSES, type QuadrupedClass, quadrupedClass } from './creatures-quadruped';
import { grey, outline, type Point, type Raster, type SpriteBasis, STEEP_OBJECT_BASIS } from '../raster';

// ---------- vectors and turns ----------

/** A point or direction in a creature's own space: forward (f), side toward the viewer (s), up (h). */
type V3 = readonly [number, number, number];
/** A 3 × 3 matrix, row-major. */
type M3 = readonly [number, number, number, number, number, number, number, number, number];


function mul(a: M3, b: M3): M3 {
  const o: number[] = [];
  const x = a as readonly number[];
  const y = b as readonly number[];
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) o.push((x[r * 3] as number) * (y[c] as number) + (x[r * 3 + 1] as number) * (y[3 + c] as number) + (x[r * 3 + 2] as number) * (y[6 + c] as number));
  return o as unknown as M3;
}

function apply(m: M3, v: V3): V3 {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
}

function inverse(m: M3): M3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const k = 1 / det;
  return [A * k, -(b * i - c * h) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, -(a * f - c * d) * k, C * k, -(a * h - b * g) * k, (a * e - b * d) * k];
}

function transpose(m: M3): M3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

function diag(r: V3): M3 {
  return [r[0], 0, 0, 0, r[1], 0, 0, 0, r[2]];
}

/** A turn about the up axis: positive turns forward toward the viewer's side. */
function yawM(a: number): M3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

/** A turn about the side axis: positive raises the front. */
function pitchM(a: number): M3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, -s, 0, 1, 0, s, 0, c];
}

/** A turn about the forward axis: positive turns the top away from the viewer. */
function rollM(a: number): M3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---------- the model ----------

/** An ellipsoid: its centre and its axes (the columns of `m`, each as long as its radius). */
interface Ellipsoid {
  readonly kind: 'ell';
  readonly c: V3;
  readonly m: M3;
  /** The light it is shaded by (a share of white), or the light it glows at. */
  readonly tone: number;
  readonly glow: boolean;
  readonly part: number;
}

/** A thin limb: a one-pixel line through points, at one light. */
interface Line {
  readonly kind: 'line';
  readonly pts: readonly V3[];
  readonly tone: number;
  readonly part: number;
}

type Prim = Ellipsoid | Line;

interface PartOpts {
  readonly yaw?: number;
  readonly pitch?: number;
  readonly roll?: number;
  readonly tone?: number;
  readonly glow?: boolean;
  /** Join an earlier part, so no seam is drawn between them. */
  readonly part?: number;
}

/** A creature's frame as parts in its own space, the ground at h = 0. */
class Model {
  prims: Prim[] = [];
  private parts = 0;

  newPart(): number {
    this.parts += 1;
    return this.parts;
  }

  /** An ellipsoid of radii `r` along its turned forward, side and up axes. */
  ell(c: V3, r: V3, o: PartOpts = {}): number {
    const turn = mul(yawM(o.yaw ?? 0), mul(pitchM(o.pitch ?? 0), rollM(o.roll ?? 0)));
    const part = o.part ?? this.newPart();
    this.prims.push({ kind: 'ell', c, m: mul(turn, diag(r)), tone: o.tone ?? 1, glow: o.glow ?? false, part });
    return part;
  }

  ball(c: V3, r: number, o: PartOpts = {}): number {
    return this.ell(c, [r, r, r], o);
  }

  /**
   * A limb through points: below a radius of 0.9 a one-pixel line at its tone, else a chain of
   * balls tapering from `r` to `r1`, lit like any body.
   */
  limb(pts: readonly V3[], r: number, o: PartOpts & { readonly r1?: number } = {}): number {
    const part = o.part ?? this.newPart();
    const r1 = o.r1 ?? r;
    if (Math.max(r, r1) < 0.9) {
      this.prims.push({ kind: 'line', pts, tone: o.tone ?? 0.5, part });
      return part;
    }
    let total = 0;
    for (let k = 1; k < pts.length; k += 1) total += Math.hypot(...sub(pts[k] as V3, pts[k - 1] as V3));
    let run = 0;
    for (let k = 1; k < pts.length; k += 1) {
      const a = pts[k - 1] as V3;
      const b = pts[k] as V3;
      const len = Math.hypot(...sub(b, a));
      const n = Math.max(1, Math.ceil(len / 0.4));
      for (let j = k === 1 ? 0 : 1; j <= n; j += 1) {
        const t = (run + (len * j) / n) / Math.max(total, 1e-6);
        this.ball(lerp(a, b, j / n), r + (r1 - r) * t, { tone: o.tone ?? 1, glow: o.glow ?? false, part });
      }
      run += len;
    }
    return part;
  }

  /** Turn every part by `m` about `pivot`. */
  turn(m: M3, pivot: V3): void {
    this.prims = this.prims.map((p) => {
      if (p.kind === 'line') return { ...p, pts: p.pts.map((q) => add(apply(m, sub(q, pivot)), pivot)) };
      return { ...p, c: add(apply(m, sub(p.c, pivot)), pivot), m: mul(m, p.m) };
    });
  }

  move(d: V3): void {
    this.prims = this.prims.map((p) => (p.kind === 'line' ? { ...p, pts: p.pts.map((q) => add(q, d)) } : { ...p, c: add(p.c, d) }));
  }

  /** The lowest point of the model. */
  bottom(): number {
    let lo = Infinity;
    for (const p of this.prims) {
      if (p.kind === 'line') for (const q of p.pts) lo = Math.min(lo, q[2]);
      else lo = Math.min(lo, p.c[2] - Math.hypot(p.m[6], p.m[7], p.m[8]));
    }
    return lo;
  }

  /** Scale the whole model about its ground origin. */
  scale(k: number): void {
    const K = diag([k, k, k]);
    this.prims = this.prims.map((p) => (p.kind === 'line' ? { ...p, pts: p.pts.map((q) => apply(K, q)) } : { ...p, c: apply(K, p.c), m: mul(K, p.m) }));
  }

  /** Set the model down on the ground. */
  ground(): void {
    this.move([0, 0, -this.bottom()]);
  }

  /** Lay the model on its back (`a` = π) or its side (`a` = ±π/2), down on the ground. */
  lieOver(a: number, pivotH: number): void {
    this.turn(rollM(a), [0, 0, pivotH]);
    this.ground();
  }
}

// ---------- the view ----------

/** How far the drawings turn the body off its walking diagonal toward a profile: forward at 20° below (front) or above (back) the screen's right. */
const TURN = (20 * Math.PI) / 180;

/** The steep view of a drawn facing: the creature's space onto the camera's (right, toward the viewer, up). */
interface View {
  readonly L: M3;
  readonly back: boolean;
  /** The camera's pitch: a step toward the viewer moves down `sin`, a step up moves up `cos`. */
  readonly sin: number;
  readonly cos: number;
}

function viewOf(facing: number, basis: SpriteBasis): View {
  const back = facing === 3;
  const sin = basis.ay / basis.ax;
  const cos = -basis.cy / (basis.ax * Math.SQRT2);
  return { L: yawM(back ? -TURN : TURN), back, sin, cos };
}

/** How far up a surface must face to be lit as a top. */
const TOP = 0.66;

/** The light of a surface by its normal in the creature's space (classic: top 1, +v 0.8, +u 0.6, under a step darker). */
function faceLight(n: V3, back: boolean): number {
  if (n[2] >= TOP) return 1;
  if (n[2] <= -0.45) return 0.45;
  // The drawing walks +u (front: forward is +u, the side toward the viewer +v) or −v (back: the side is +u, the rear +v).
  const wu = back ? n[1] : n[0];
  const wv = back ? -n[0] : n[1];
  return wv >= wu ? 0.8 : 0.6;
}

/** A frame's light levels while its model is cast (−1 empty), with each pixel's depth and part. */
class Canvas {
  readonly light: Float32Array;
  readonly depth: Float32Array;
  readonly part: Int16Array;

  constructor(readonly w: number, readonly h: number) {
    this.light = new Float32Array(w * h).fill(-1);
    this.depth = new Float32Array(w * h).fill(-Infinity);
    this.part = new Int16Array(w * h);
  }

  put(x: number, y: number, d: number, light: number, part: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (d <= (this.depth[i] as number)) return;
    this.depth[i] = d;
    this.light[i] = light;
    this.part[i] = part;
  }
}

/** How much nearer a neighbouring part must be for a seam to be drawn on the farther one, in px of the model. */
const SEAM_DEPTH = 1.5;
/** A seam's light, as a share of the farther part's. */
const SEAM_LIGHT = 0.65;
/** The shadow's darkness. */
const SHADOW_ALPHA = 0.28;

/** The screen point (relative to the anchor) and depth of a point of the creature's space. */
function screenOf(v: View, p: V3): { x: number; y: number; d: number } {
  const c = apply(v.L, p);
  return { x: c[0], y: c[1] * v.sin - c[2] * v.cos, d: c[1] * v.cos + c[2] * v.sin };
}

/** The screen box of a part, relative to the anchor. */
function boxOf(v: View, p: Prim): { x0: number; y0: number; x1: number; y1: number } {
  if (p.kind === 'line') {
    const s = p.pts.map((q) => screenOf(v, q));
    return { x0: Math.min(...s.map((q) => q.x)), x1: Math.max(...s.map((q) => q.x)), y0: Math.min(...s.map((q) => q.y)), y1: Math.max(...s.map((q) => q.y)) };
  }
  const M = mul(v.L, p.m);
  const c = screenOf(v, p.c);
  const ex = Math.hypot(M[0], M[1], M[2]);
  const ey = Math.hypot(v.sin * M[3] - v.cos * M[6], v.sin * M[4] - v.cos * M[7], v.sin * M[5] - v.cos * M[8]);
  return { x0: c.x - ex, x1: c.x + ex, y0: c.y - ey, y1: c.y + ey };
}

/** The shadow on the ground under a model: centre and radii on the screen, relative to the anchor. */
function shadowOf(v: View, m: Model): { x: number; y: number; rx: number; ry: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of m.prims) {
    const pts = p.kind === 'line' ? p.pts : [p.c];
    for (const q of pts) {
      if (p.kind === 'line' && q[2] > 1.5) continue;
      const s = screenOf(v, [q[0], q[1], 0]);
      x0 = Math.min(x0, s.x);
      x1 = Math.max(x1, s.x);
      y0 = Math.min(y0, s.y);
      y1 = Math.max(y1, s.y);
    }
  }
  const rx = Math.max(2, (x1 - x0) / 2 + 1);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 0.5, rx, ry: Math.min(Math.max(1.2, (y1 - y0) / 2 + 0.5), rx * 0.45) };
}

/** Cast a model onto a raster with its ground origin at `anchor`. */
function cast(r: Raster, model: Model, v: View, anchor: Point): void {
  const cv = new Canvas(r.width, r.height);
  const S = v.sin;
  const C = v.cos;
  const dirD = C * C + S * S;
  for (const p of model.prims) {
    if (p.kind === 'line') {
      for (let k = 1; k < p.pts.length; k += 1) {
        const a = screenOf(v, p.pts[k - 1] as V3);
        const b = screenOf(v, p.pts[k] as V3);
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2));
        for (let j = 0; j <= n; j += 1) {
          const t = j / n;
          const x = Math.floor(anchor.x + a.x + (b.x - a.x) * t);
          const y = Math.floor(anchor.y + a.y + (b.y - a.y) * t);
          cv.put(x, y, a.d + (b.d - a.d) * t, p.tone, p.part);
        }
      }
      continue;
    }
    const M = mul(v.L, p.m);
    const N = inverse(M);
    const NT = transpose(inverse(p.m));
    const cc = apply(v.L, p.c);
    const dd = apply(N, [0, C, S]);
    const A = dd[0] * dd[0] + dd[1] * dd[1] + dd[2] * dd[2];
    const box = boxOf(v, p);
    for (let py = Math.floor(anchor.y + box.y0) - 1; py <= Math.ceil(anchor.y + box.y1); py += 1) {
      for (let px = Math.floor(anchor.x + box.x0) - 1; px <= Math.ceil(anchor.x + box.x1); px += 1) {
        const X = px + 0.5 - anchor.x;
        const q = py + 0.5 - anchor.y;
        const o = apply(N, [X - cc[0], q / S - cc[1], -cc[2]]);
        const B = 2 * (o[0] * dd[0] + o[1] * dd[1] + o[2] * dd[2]);
        const Cq = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - 1;
        const disc = B * B - 4 * A * Cq;
        if (disc < 0) continue;
        const t = (-B + Math.sqrt(disc)) / (2 * A);
        const d = (q / S) * C + t * dirD;
        let light = p.tone;
        if (!p.glow) {
          const u: V3 = [o[0] + t * dd[0], o[1] + t * dd[1], o[2] + t * dd[2]];
          const n = apply(NT, u);
          const len = Math.hypot(n[0], n[1], n[2]) || 1;
          light = p.tone * faceLight([n[0] / len, n[1] / len, n[2] / len], v.back);
        }
        cv.put(px, py, d, light, p.part);
      }
    }
  }
  // The seams: a part's pixel beside a nearer part is darkened.
  const out = Float32Array.from(cv.light);
  for (let y = 0; y < cv.h; y += 1) {
    for (let x = 0; x < cv.w; x += 1) {
      const i = y * cv.w + x;
      if ((cv.light[i] as number) < 0) continue;
      const d = cv.depth[i] as number;
      const part = cv.part[i] as number;
      let seam = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cv.w || ny >= cv.h) continue;
        const j = ny * cv.w + nx;
        if ((cv.light[j] as number) >= 0 && cv.part[j] !== part && (cv.depth[j] as number) > d + SEAM_DEPTH) seam = true;
      }
      if (seam) out[i] = (out[i] as number) * SEAM_LIGHT;
    }
  }
  for (let y = 0; y < cv.h; y += 1) {
    for (let x = 0; x < cv.w; x += 1) {
      const l = out[y * cv.w + x] as number;
      if (l >= 0) r.set(x, y, grey(Math.round(255 * Math.min(1, l))));
    }
  }
  outline(r);
  const sh = shadowOf(v, model);
  const cx = anchor.x + sh.x;
  const cy = anchor.y + sh.y;
  for (let y = Math.floor(cy - sh.ry); y <= Math.ceil(cy + sh.ry); y += 1) {
    for (let x = Math.floor(cx - sh.rx); x <= Math.ceil(cx + sh.rx); x += 1) {
      const a = (x + 0.5 - cx) / sh.rx;
      const b = (y + 0.5 - cy) / sh.ry;
      if (a * a + b * b <= 1 && r.alphaAt(x, y) === 0) r.set(x, y, 0x000000, SHADOW_ALPHA);
    }
  }
}

/** The screen extent of a cast model relative to its anchor, outline and shadow included. */
function extentOf(model: Model, v: View): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of model.prims) {
    const b = boxOf(v, p);
    x0 = Math.min(x0, b.x0);
    y0 = Math.min(y0, b.y0);
    x1 = Math.max(x1, b.x1);
    y1 = Math.max(y1, b.y1);
  }
  const sh = shadowOf(v, model);
  x0 = Math.min(x0 - 1, sh.x - sh.rx);
  x1 = Math.max(x1 + 1, sh.x + sh.rx);
  y0 = Math.min(y0 - 1, sh.y - sh.ry);
  y1 = Math.max(y1 + 1, sh.y + sh.ry);
  return { x0, y0, x1, y1 };
}

// ---------- poses ----------

/** A frame's pose. */
export interface Pose {
  readonly anim: string;
  readonly frame: number;
  /** The walk's phase in turns (frame / 4), or −1 when not walking. */
  readonly walk: number;
  /** The idle frame, 0 or 1 (0 in every other animation). */
  readonly idle: number;
  /** The attack's stage: 0 wind-up, 1 the blow, 2 recovery; −1 when not attacking. */
  readonly strike: number;
  readonly hurt: boolean;
  readonly lying: boolean;
  readonly asleep: boolean;
}

export function poseOf(anim: string, frame: number): Pose {
  return {
    anim,
    frame,
    walk: anim === 'walk' ? frame / 4 : -1,
    idle: anim === 'idle' ? frame % 2 : 0,
    strike: anim === 'attack' ? frame : -1,
    hurt: anim === 'hurt',
    lying: anim === 'lying',
    asleep: anim === 'asleep',
  };
}

/** A foot's step in the walk: its offset along the walk (−1 … 1) and its lift (0 … 1); two groups half a cycle apart. */
function gait(p: Pose, group: number): { off: number; lift: number } {
  if (p.walk < 0) return { off: 0, lift: 0 };
  const a = 2 * Math.PI * p.walk + group * Math.PI;
  return { off: -Math.cos(a), lift: Math.max(0, Math.sin(a)) };
}

/** The walk's bob: up on the frames between the strides. */
function bob(p: Pose, amount: number): number {
  return p.walk >= 0 && p.frame % 2 === 1 ? amount : 0;
}

/** A jointed leg: hip, a knee raised between, the foot. */
interface LegSpec {
  /** The hip, on the +s side (mirrored to −s). */
  readonly hip: V3;
  /** The foot on the ground: forward and out. */
  readonly foot: readonly [number, number];
  /** The knee's height. */
  readonly knee: number;
  /** How far the knee reaches out beyond the middle, as a share. */
  readonly out?: number;
  /** The stride, along f, and the lift of a stepping foot. */
  readonly stride: number;
  readonly lift: number;
}

interface LegsOpts {
  readonly tone: number;
  /** The leg's radius: under 0.9 a line. */
  readonly r?: number;
  readonly r1?: number;
  /** A gait group's offset, so pairs alternate. */
  readonly groupOf?: (index: number, side: number) => number;
  /** Lift the legs of these indices (an attack's raised forelegs): [forward, up]. */
  readonly raise?: (index: number) => readonly [number, number] | null;
}

/** Both sides' legs in a pose: walking, splayed when hurt, curled when lying, tucked asleep. */
function legs(m: Model, p: Pose, specs: readonly LegSpec[], o: LegsOpts): void {
  specs.forEach((sp, i) => {
    for (const side of [1, -1]) {
      const g = gait(p, o.groupOf ? o.groupOf(i, side) : (i + (side > 0 ? 0 : 1)) % 2);
      const hip: V3 = [sp.hip[0], sp.hip[1] * side, sp.hip[2]];
      let foot: V3 = [sp.foot[0] + g.off * sp.stride, sp.foot[1] * side, g.lift * sp.lift];
      let kneeH = sp.knee + g.lift * sp.lift * 0.5;
      const out = 1 + (sp.out ?? 0.15);
      if (p.hurt) {
        foot = [sp.foot[0] * 1.1, sp.foot[1] * side * 1.15, 0];
        kneeH = sp.knee * 0.85;
      } else if (p.asleep) {
        foot = [hip[0] + (sp.foot[0] - hip[0]) * 0.6, hip[1] + (sp.foot[1] * side - hip[1]) * 0.6, 0];
        kneeH = sp.knee * 0.7;
      } else if (p.lying) {
        // Curled in, to be turned up into the air.
        foot = [hip[0] + (sp.foot[0] - hip[0]) * 0.3, hip[1] + side * 2.5, hip[2] - 5];
        kneeH = hip[2] - 2.5;
      }
      const lift = o.raise ? o.raise(i) : null;
      if (lift !== null && !p.lying && !p.asleep) {
        foot = [foot[0] + lift[0], foot[1] * 0.8, lift[1]];
        kneeH = Math.max(kneeH, lift[1] + 1.5);
      }
      const mid = lerp(hip, foot, 0.45);
      const knee: V3 = [mid[0], hip[1] + (foot[1] - hip[1]) * 0.45 * out, kneeH];
      m.limb([hip, knee, foot], o.r ?? 0.5, { tone: o.tone, r1: o.r1 ?? o.r ?? 0.5 });
    }
  });
}

// ---------- the species ----------

type Build = (p: Pose) => Model;

/** The giant cave spider: a dark body high on eight jointed legs, eight glowing eyes, fangs. */
function spider(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = (p.asleep ? 3 : 5.2) + bob(p, 0.5) + (st === 0 ? 1 : 0);
  const lunge = st === 1 ? 2.5 : st === 2 ? 1 : 0;
  const rear = st === 0 ? 0.28 : st === 1 ? -0.08 : p.hurt ? 0.2 : 0;
  const body = 0.42;
  const fb = 3 + lunge;
  m.ell([fb, 0, H + 0.4], [3.8, 3.1, 2.3], { pitch: rear, tone: body });
  const breathe = p.idle === 1 ? 0.3 : 0;
  m.ell([-4.6 + lunge * 0.6, 0, H + 1.6], [5.8 + breathe, 4.8 + breathe, 4.3 + breathe], { pitch: 0.18 + rear * 0.5, tone: body * 1.05 });
  // The pale chevrons on the abdomen's back.
  for (const [f, w] of [[-2.6, 2.4], [-4.6, 2], [-6.6, 1.3]] as const) m.ell([f + lunge * 0.6, 0, H + 5.6 - (f + 2.6) * -0.12], [0.6, w, 0.5], { tone: 0.95, pitch: 0.18 });
  const eyes = p.hurt || p.lying ? 0.18 : p.asleep ? 0.3 : 1;
  const eh = H + 1.7 + rear * 4;
  m.ball([fb + 3.2, 0.9, eh], 0.75, { glow: true, tone: eyes });
  m.ball([fb + 3.2, -0.9, eh], 0.75, { glow: true, tone: eyes });
  for (const s of [1.9, -1.9]) m.ball([fb + 2.5, s, eh + 0.6], 0.5, { glow: true, tone: eyes * 0.9 });
  // Fangs and palps.
  const open = st === 1 ? 1.2 : st === 0 ? 0.6 : 0;
  for (const s of [1, -1]) {
    m.ell([fb + 3.8, s * (0.8 + open), H - 0.8 + rear * 3], [1, 0.6, 1.4], { pitch: -0.5 + rear, tone: 0.3 });
    const twitch = p.idle === 1 ? 0.8 : 0;
    m.limb([[fb + 3, s * 1.4, H], [fb + 5 + twitch, s * 2.3, H - 0.5 + rear * 3], [fb + 5.8 + twitch, s * 2.4, H - 2.6 + rear * 4 + twitch]], 0.5, { tone: 0.3 });
  }
  legs(m, p, [
    { hip: [fb + 1.4, 2, H], foot: [fb + 8.5, 8.5], knee: H + 4.5, stride: 2, lift: 2.5 },
    { hip: [fb + 0.5, 2.4, H], foot: [fb + 2.8, 11.5], knee: H + 4.8, stride: 2, lift: 2.5 },
    { hip: [fb - 0.5, 2.4, H], foot: [-4, 11.5], knee: H + 4.8, stride: 2, lift: 2.5 },
    { hip: [fb - 1.4, 2, H], foot: [-10, 8.5], knee: H + 4.2, stride: 2, lift: 2.5 },
  ], { tone: 0.32, raise: (i) => (i === 0 && (st === 0 || st === 1) ? [st === 1 ? 3 : 1, st === 1 ? 4 : 7] : null) });
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

/** The cave crab: a broad shell carried sideways, two claws held toward the viewer, eyes on stalks. It walks sideways. */
function crab(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = (p.asleep ? 1.8 : 3) + bob(p, 0.4);
  const sway = p.walk >= 0 ? Math.sin(2 * Math.PI * p.walk) * 0.6 : 0;
  // The shell: broad across the walk, a raised middle, a darker front rim.
  m.ell([sway, 0, H], [5.4, 3.8, 1.7], { tone: 0.82 });
  m.ell([sway, -0.5, H + 0.9], [3.8, 2.6, 1.1], { tone: 1 });
  for (const f of [-2.6, 0, 2.6]) m.ball([sway + f, -1.2, H + 1.9], 0.55, { tone: 0.9 });
  const eyes = 0.12;
  for (const f of [1.2, -1.2]) {
    m.limb([[sway + f, 3, H + 0.6], [sway + f * 1.1, 3.4, H + 2.2]], 0.5, { tone: 0.6 });
    if (p.hurt || p.lying || p.asleep) m.ell([sway + f * 1.1, 3.5, H + 2.3], [0.6, 0.3, 0.2], { tone: eyes, glow: true });
    else m.ball([sway + f * 1.1, 3.5, H + 2.4], 0.6, { tone: eyes, glow: true });
  }
  const snap = p.idle === 1 ? 0.5 : 0;
  for (const side of [1, -1]) {
    const big = side > 0 ? 1.2 : 0.95;
    const up = st === 0 && side > 0 ? 3.5 : st === 1 && side > 0 ? 1 : p.hurt ? 2.5 : 0;
    const reach = st === 1 && side > 0 ? 2.2 : p.asleep ? -1 : 0;
    const open = (st === 0 && side > 0 ? 1 : 0) + (side > 0 ? snap : 0);
    const elbow: V3 = [sway + side * 4.4, 4 + reach * 0.4, H + 0.4 + up * 0.6];
    const hand: V3 = [sway + side * 3, 5.2 + reach, H + 0.4 + up];
    m.limb([[sway + side * 3, 2.8, H], elbow, hand], 0.9, { tone: 0.7 });
    m.ell(add(hand, [0, 1.1 * big, 0.2]), [1.5 * big, 1.5 * big, 1.1 * big], { tone: 0.95, yaw: -side * 0.5 });
    m.ell(add(hand, [-side * 0.5, 2.6 * big, 0.2 + open * 0.6]), [0.55, 1.1 * big, 0.5], { tone: 0.95, yaw: -side * 0.5, pitch: open * 0.4 });
    m.ell(add(hand, [side * 0.5, 2.4 * big, -0.5 - open * 0.4]), [0.5, 1 * big, 0.45], { tone: 0.5, yaw: -side * 0.5, pitch: -open * 0.4 });
  }
  // Four legs out to each end of the shell: the walk is along them, sideways.
  const hips = [1.8, 0.6, -0.6, -1.8];
  hips.forEach((hs, i) => {
    for (const end of [1, -1]) {
      const g = gait(p, (i + (end > 0 ? 0 : 1)) % 2);
      const hip: V3 = [end * 4.6 + sway, hs, H - 0.3];
      let foot: V3 = [end * (8.6 + g.off * 0.8 - Math.abs(hs) * 0.4) + sway, hs * 1.7 + g.off * 0.3, g.lift * 1.4];
      let kneeH = H + 2.6 + g.lift * 0.6;
      if (p.hurt) foot = [end * 9.6, hs * 2, 0];
      if (p.asleep) {
        foot = [end * 6.4, hs * 1.4, 0];
        kneeH = H + 1;
      }
      if (p.lying) {
        foot = [end * 5.6 + sway, hs * 1.4, H - 4];
        kneeH = H - 2;
      }
      const knee: V3 = [(hip[0] + foot[0]) / 2 + end * 1.2, (hip[1] + foot[1]) / 2, kneeH];
      m.limb([hip, knee, foot], 0.5, { tone: 0.48 });
    }
  });
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

/** The glow beetle: a small dark-shelled beetle whose tail glows. */
function beetle(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = (p.asleep ? 1.2 : 1.7) + bob(p, 0.3);
  m.ball([2.9, 0, H], 1, { tone: 0.5 });
  m.ell([1.5, 0, H + 0.3], [1.1, 1.5, 1], { tone: 0.55 });
  const open = st === 0 || st === 1 ? 0.55 : p.hurt ? 0.3 : 0;
  const glow = p.hurt || p.lying ? 0.45 : p.asleep ? 0.6 : st === 1 ? 1 : p.idle === 1 ? 0.92 : 1;
  const gr = st === 1 ? 1.5 : p.idle === 1 ? 1.05 : 1.25;
  m.ball([-2.9, 0, H + 0.1], gr, { glow: true, tone: glow });
  if (open > 0) {
    // Wings unfolded under the lifted shell.
    for (const s of [1, -1]) m.ell([-0.8, s * 2.4, H + 1], [2.4, 1.3, 0.3], { tone: 0.95, roll: -s * 0.3 });
  }
  for (const s of [1, -1]) m.ell([-0.6, s * (0.85 + open), H + 0.5 + open], [2.3, 0.95, 1.2], { tone: 0.62, roll: -s * open });
  const tw = p.idle === 1 ? 0.6 : 0;
  for (const s of [1, -1]) m.limb([[3.6, s * 0.5, H + 0.4], [4.4, s * (1.1 + tw), H + 1.4], [5.2, s * (1.2 + tw * 0.5), H + 1.8 - tw]], 0.5, { tone: 0.35 });
  legs(m, p, [
    { hip: [1.7, 0.9, H - 0.4], foot: [3.6, 2.8], knee: H + 0.5, stride: 0.8, lift: 1 },
    { hip: [0.9, 1, H - 0.4], foot: [0.6, 3.2], knee: H + 0.5, stride: 0.8, lift: 1 },
    { hip: [0, 0.9, H - 0.4], foot: [-2.6, 2.9], knee: H + 0.5, stride: 0.8, lift: 1 },
  ], { tone: 0.3 });
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

/** The cave crawler: a long armoured crawler of overlapping plates on many short legs, with mandibles and clawed forelegs. */
function caveCrawler(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const segs = 6;
  const H = 2.6 + bob(p, 0.4);
  if (p.asleep) {
    // Rolled up into a ball of plates.
    for (let k = 0; k < segs + 1; k += 1) {
      const a = Math.PI * 0.35 + (k / segs) * Math.PI * 1.55;
      const c: V3 = [Math.cos(a) * 4.2, 0, 4.6 + Math.sin(a) * 4.2];
      m.ell(c, [1.8, 4 - k * 0.15, 1.6], { pitch: a + Math.PI / 2, tone: k % 2 === 0 ? 0.9 : 0.8 });
    }
    m.ground();
    return m;
  }
  const rear = st === 0 ? 0.5 : st === 1 ? 0.25 : p.hurt ? 0.3 : 0;
  const wave = p.walk >= 0 ? 2 * Math.PI * p.walk : p.idle * 0.6;
  const spine: { f: number; s: number; h: number; yaw: number; pitch: number }[] = [];
  let f = 9 + (st === 1 ? 2 : 0);
  let h = H;
  for (let k = 0; k <= segs; k += 1) {
    const s = Math.sin(wave + k * 0.9) * (p.walk >= 0 ? 0.6 : 0.25) * (k / segs + 0.3) + (p.hurt ? Math.sin(k * 0.8) * 0.8 : 0);
    const lift = k < 3 ? rear * (3 - k) * 2 : 0;
    spine.push({ f, s, h: h + lift, yaw: 0, pitch: k < 3 ? rear * 0.6 : 0 });
    f -= k === 0 ? 3 : 2.75;
    h = H;
  }
  for (let k = 1; k <= segs; k += 1) {
    const sg = spine[k] as (typeof spine)[number];
    const w = 3.5 - Math.max(0, k - 3) * 0.55;
    m.ell([sg.f, sg.s, sg.h + 0.2], [2, w, 2.3 - k * 0.08], { pitch: sg.pitch, tone: k % 2 === 0 ? 0.92 : 1 });
    m.ell([sg.f + 0.6, sg.s, sg.h + 1.6 - k * 0.05], [0.7, w * 0.55, 0.6], { tone: 0.8, pitch: sg.pitch });
  }
  const hd = spine[0] as (typeof spine)[number];
  m.ell([hd.f, hd.s, hd.h + 0.3], [1.9, 2.3, 1.8], { pitch: rear * 0.5, tone: 0.85 });
  const eyes = p.hurt ? 0.1 : 0.95;
  for (const s of [1, -1]) m.ball([hd.f + 1.2, hd.s + s * 1.4, hd.h + 1.2], 0.45, { glow: true, tone: eyes });
  const open = st === 0 ? 0.9 : st === 1 ? 0.1 : p.idle === 1 ? 0.5 : 0.2;
  for (const s of [1, -1]) {
    m.limb([[hd.f + 1.4, hd.s + s * 1.2, hd.h - 0.3], [hd.f + 2.8, hd.s + s * (1.2 + open), hd.h - 0.2], [hd.f + 3.6, hd.s + s * (0.4 + open * 0.6), hd.h - 0.3]], 0.5, { tone: 0.3 });
    const sweep = p.idle === 1 ? 1 : 0;
    m.limb([[hd.f + 1, hd.s + s * 0.9, hd.h + 1.4], [hd.f + 3.5, hd.s + s * (2.5 + sweep), hd.h + 3.2], [hd.f + 5.5, hd.s + s * (3.2 + sweep * 1.5), hd.h + 3 - sweep]], 0.5, { tone: 0.4 });
  }
  // The clawed forelegs, then the walking legs.
  const claw = st === 1 ? 3 : st === 0 ? -1 : 0;
  for (const s of [1, -1]) {
    const a = spine[1] as (typeof spine)[number];
    m.limb([[a.f, a.s + s * 2.6, a.h], [a.f + 2.4 + claw * 0.3, a.s + s * 4.4, a.h + 2 + (st === 0 ? 2 : 0)], [a.f + 4.2 + claw, a.s + s * 3.4, a.h + 0.6 + (st === 0 ? 2.5 : 0)]], 0.9, { tone: 0.6, r1: 0.6 });
  }
  const specs: LegSpec[] = [];
  for (let k = 2; k <= segs; k += 1) {
    const sg = spine[k] as (typeof spine)[number];
    const w = 3.5 - Math.max(0, k - 3) * 0.55;
    specs.push({ hip: [sg.f, w * 0.7, sg.h - 0.8], foot: [sg.f - 0.4, w + 2.4], knee: sg.h + 0.6, stride: 1, lift: 1.2 });
  }
  legs(m, p, specs, { tone: 0.38 });
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

/** The hollow crawler: a hunched, eyeless Hollow-born crawler with spines, scythe forelegs and glowing veins. */
function hollowCrawler(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = (p.asleep ? 3.2 : 4.8) + bob(p, 0.5);
  const lunge = st === 1 ? 2 : 0;
  const rear = st === 0 ? 0.3 : p.hurt ? 0.25 : 0;
  m.ell([2.6 + lunge, 0, H + 1], [3.6, 2.8, 2.6], { pitch: 0.35 + rear, tone: 0.55 });
  m.ell([-3.4 + lunge * 0.5, 0, H + 1.8], [5, 3.6, 3.4], { pitch: -0.15 + rear * 0.3, tone: 0.5 });
  // The head: eyeless, a jaw split sideways.
  const hf = 6.4 + lunge;
  const hh = H + 1.6 + rear * 5;
  m.ell([hf, 0, hh], [2, 1.8, 1.5], { pitch: -0.2, tone: 0.6 });
  const open = st === 0 ? 1.2 : st === 1 ? 0.3 : p.idle === 1 ? 0.6 : 0.15;
  for (const s of [1, -1]) m.ell([hf + 1.9, s * (0.6 + open), hh - 0.8], [1.6, 0.5, 0.6], { yaw: s * (0.3 + open * 0.4), tone: 0.45 });
  if (open > 0.5) m.ell([hf + 1.6, 0, hh - 0.7], [0.8, open * 0.7, 0.5], { glow: true, tone: 0.08 });
  // Spines along the back.
  for (let k = 0; k < 5; k += 1) {
    const f = 3.5 - k * 2.2 + lunge * (k < 2 ? 1 : 0.5);
    const top = k < 2 ? H + 3.4 + rear * 3 : H + 5 - (k - 2) * 0.4;
    m.ell([f, 0, top], [0.5, 0.45, 1.4 - k * 0.12], { pitch: -0.6, tone: 0.75 });
  }
  // The veins: a pulse of light along each flank.
  const vein = p.hurt || p.lying ? 0.4 : p.idle === 1 || p.walk >= 0.5 ? 1 : 0.8;
  for (const s of [1, -1]) {
    for (const [f, h] of [[1.6, 1.4], [0, 1.6], [-2, 2], [-4, 2], [-6, 1.6]] as const) m.ball([f + lunge * 0.5, s * (f > 0 ? 2.6 : 3.3), H + h], 0.42, { glow: true, tone: vein });
  }
  // The tail's barb, curled over.
  const curl = p.idle === 1 ? 0.6 : 0;
  m.limb([[-7.8, 0, H + 1.8], [-9.6, 0, H + 3.6], [-9.4 + curl, 0, H + 6], [-7.6 + curl, 0, H + 7.2]], 1.2, { r1: 0.6, tone: 0.55 });
  // The scythes: raised high and folded, swung down in the blow.
  for (const s of [1, -1]) {
    const sh: V3 = [hf - 2, s * 1.8, H + 1.2];
    let elbow: V3 = [hf + 0.6, s * 3, H + 5.2];
    let tip: V3 = [hf + 2.4, s * 2.6, H + 1.6];
    if (st === 0) {
      elbow = [hf - 0.5, s * 3, H + 8];
      tip = [hf + 1.5, s * 2.8, H + 10];
    } else if (st === 1) {
      elbow = [hf + 2.6, s * 3, H + 3];
      tip = [hf + 5.6, s * 2.4, H - 1.5];
    } else if (p.asleep) {
      elbow = [hf, s * 2.8, H + 2.6];
      tip = [hf + 1.6, s * 2.2, H];
    }
    m.limb([sh, elbow, tip], 1, { r1: 0.6, tone: 0.65 });
  }
  legs(m, p, [
    { hip: [1.2, 2.2, H], foot: [4.6, 8.6], knee: H + 4, stride: 1.8, lift: 2.2 },
    { hip: [-1.5, 2.6, H + 0.4], foot: [-2, 9.6], knee: H + 4.6, stride: 1.8, lift: 2.2 },
    { hip: [-4.2, 2.6, H + 0.6], foot: [-8.6, 8.4], knee: H + 4.4, stride: 1.8, lift: 2.2 },
  ], { tone: 0.38 });
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

/** The wisp: a floating ember with a streaming tail, two dark eyes and sparks. */
function wisp(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  let H = 6.5 + (p.idle === 1 ? 0.7 : 0) + (p.walk >= 0 ? Math.sin(2 * Math.PI * p.walk) * 0.6 : 0);
  let core = 1;
  let outer = 0.72;
  let r = 2.4;
  let f0 = 0;
  if (p.asleep) {
    H = 3.6;
    core = 0.8;
    outer = 0.55;
  } else if (p.lying) {
    H = 1.6;
    core = 0.55;
    outer = 0.4;
    r = 1.9;
  } else if (p.hurt) {
    core = 0.8;
    outer = 0.5;
    r = 2;
  } else if (st === 0) {
    r = 2;
    f0 = -1;
  } else if (st === 1) {
    r = 2.9;
    f0 = 2;
  }
  if (p.lying) m.ell([f0, 0, H], [r * 1.2, r * 1.2, r * 0.65], { glow: true, tone: outer });
  else m.ball([f0, 0, H], r, { glow: true, tone: outer });
  m.ball([f0 + 0.3, 0.2, H + 0.2], r * 0.62, { glow: true, tone: core });
  // The eyes: dots on the side toward the viewer, shut as lines asleep, hurt or down.
  const shut = p.asleep || p.hurt || p.lying;
  for (const s of [0.8, -0.6]) {
    if (shut) m.ell([f0 + r * 0.75, s + 0.6, H + 0.3], [0.3, 0.45, 0.2], { glow: true, tone: 0.12 });
    else m.ell([f0 + r * 0.7, s + 0.6, H + 0.5], [0.4, 0.35, 0.6], { glow: true, tone: 0.1 });
  }
  if (!p.lying) {
    // The tail streams back and up, longer while it moves.
    const len = p.walk >= 0 || st === 1 ? 1.4 : 1;
    const flick = p.idle === 1 ? 0.6 : p.walk >= 0 ? Math.cos(2 * Math.PI * p.walk) * 0.7 : 0;
    const tail: [number, number, number, number][] = [[-2.2, 0.8, 1.7, 0.62], [-3.8, 1.8, 1.2, 0.55], [-5, 3, 0.8, 0.5], [-5.8, 4.3, 0.5, 0.45]];
    for (const [f, h, tr, t] of tail) m.ball([f0 + f * len, flick * (h / 4), H + h * (p.asleep ? 0.4 : 1)], tr, { glow: true, tone: t * (p.hurt ? 0.8 : 1) });
  }
  // Sparks round it.
  const sparks = p.asleep || p.lying ? 1 : st === 1 ? 4 : 2;
  for (let k = 0; k < sparks; k += 1) {
    const a = k * ((2 * Math.PI) / sparks) + p.frame * 1.1 + (p.anim === 'idle' ? 0 : 0.5);
    m.ball([f0 + Math.cos(a) * (r + 1.6), Math.sin(a) * (r + 1.6), H + Math.sin(a * 2) * 1.2 + 0.6], 0.45, { glow: true, tone: 0.9 });
  }
  return m;
}

/** The chicken: a round body, a tail cocked up, a comb; its wings flap as it runs. */
function chicken(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const sit = p.asleep;
  const H = sit ? 2.1 : 3.4 + bob(p, 0.3);
  m.ell([0, 0, H], [3, 2.1, 2.2], { pitch: 0.2, tone: 1 });
  m.ell([-2.8, 0, H + 1.6], [1.3, 0.8, 2], { pitch: -0.55, tone: 0.8 });
  // The head: forward and back with each step, down to peck.
  let head: V3 = [2.5, 0, H + 2.8];
  if (p.walk >= 0) head = add(head, [p.frame % 2 === 0 ? 0.7 : -0.2, 0, 0]);
  if (p.idle === 1) head = add(head, [0.3, 0.4, -0.3]);
  if (st === 0) head = [1.8, 0, H + 3.4];
  if (st === 1) head = [4.2, 0, 1.3];
  if (st === 2) head = [3.2, 0, H + 1.8];
  if (p.hurt) head = [1.6, 0, H + 3.2];
  if (sit) head = [1.4, 0.3, H + 1.6];
  const neck = st === 1 ? 1 : 0;
  m.ell(lerp([1.6, 0, H + 1], head, 0.5), [1, 0.9, 1.4], { pitch: neck ? 0.9 : -0.2, tone: 1 });
  m.ball(head, 1.3, { tone: 1 });
  const peckDown = st === 1;
  const bf = peckDown ? head[0] + 0.6 : head[0] + 1.3;
  m.ell([bf, head[1], peckDown ? head[2] - 1 : head[2] - 0.2], [0.8, 0.45, 0.4], { pitch: peckDown ? -1.1 : -0.15, tone: 0.55 });
  for (const df of [-0.6, 0, 0.6]) m.ball(add(head, peckDown ? [df * 0.5 - 0.6, 0, 1 + df * 0.3] : [df, 0, 1.4 - Math.abs(df) * 0.3]), 0.6, { tone: 0.5 });
  if (!peckDown) m.ball(add(head, [1, 0, -1]), 0.45, { tone: 0.62 });
  const eyeShut = p.hurt || sit || p.lying;
  m.ell(add(head, [0.5, 1.05, 0.3]), eyeShut ? [0.4, 0.3, 0.15] : [0.32, 0.3, 0.32], { glow: true, tone: 0.1 });
  // The wings: folded, or flapped up and out on the strides between steps and when hurt.
  const flap = (p.walk >= 0 && p.frame % 2 === 1) || p.hurt || st === 0;
  for (const s of [1, -1]) {
    if (flap) m.ell([-0.3, s * 2.4, H + 1.6], [2, 0.4, 1.7], { roll: -s * 1.05, pitch: 0.15, tone: 0.95 });
    else m.ell([-0.3, s * 1.75, H + 0.3], [2.2, 0.55, 1.3], { pitch: 0.25, tone: 0.9 });
  }
  if (!sit) {
    for (const s of [1, -1]) {
      const g = gait(p, s > 0 ? 0 : 1);
      const ft: V3 = [0.4 + g.off * 1.2, s * 0.9, g.lift * 1];
      m.limb([[0.3, s * 0.8, H - 1.6], ft, add(ft, [1.1, 0, 0])], 0.5, { tone: 0.42 });
    }
  }
  if (p.lying) m.lieOver(Math.PI / 2, H);
  return m;
}

/** A bat's look: the cave bat's, or the blood bat's longer fangs and ragged wings. */
interface BatLook {
  readonly fangs: boolean;
  readonly ears: number;
}

const CAVE_BAT: BatLook = { fangs: false, ears: 0.8 };
const BLOOD_BAT: BatLook = { fangs: true, ears: 1.05 };

/**
 * A bat (08 § Fliers): a furred body and big ears between two webbed wings, flying well above the
 * floor, its shadow small under it; the wings beat through the walk and the idle, and fold round it
 * asleep, hanging as at its roost.
 */
function bat(look: BatLook, p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = p.lying ? 1.2 : p.asleep ? 4 : 3.4 + (p.idle === 1 ? 0.5 : 0) + bob(p, 0.6) - (st === 1 ? 0.8 : 0);
  // The beat: up (1) to down (−1).
  const beat = p.lying ? 0 : p.walk >= 0 ? Math.cos(2 * Math.PI * p.walk + 0.7) : p.idle === 1 ? -0.5 : st === 0 ? 1 : st === 1 ? -0.8 : p.hurt ? 0.8 : 0.4;
  const lunge = st === 1 ? 1.2 : 0;
  m.ell([lunge, 0, H], [1.7, 1.2, 1.3], { pitch: 0.15, tone: 0.85 });
  const head: V3 = [1.7 + lunge, 0, H + 0.5];
  m.ball(head, 1.05, { tone: 1 });
  for (const s of [1, -1]) {
    m.ell(add(head, [-0.1, s * 0.55, 1.1 * look.ears]), [0.35, 0.3, 0.8 * look.ears], { roll: -s * 0.35, tone: 0.8 });
    const shut = p.asleep || p.lying || p.hurt;
    m.ell(add(head, [0.8, s * 0.45, 0.2]), shut ? [0.2, 0.25, 0.1] : [0.22, 0.22, 0.22], { glow: true, tone: shut ? 0.2 : 1 });
  }
  if (look.fangs && !p.asleep) for (const s of [1, -1]) m.ell(add(head, [0.85, s * 0.25, -0.7]), [0.15, 0.15, 0.35], { glow: true, tone: 1 });
  if (p.asleep) {
    // Wrapped in its wings.
    for (const s of [1, -1]) m.ell([0.1, s * 0.95, H - 0.2], [1.6, 0.45, 1.7], { pitch: 0.2, tone: 0.65 });
    return m;
  }
  for (const s of [1, -1]) {
    const lift = beat * 1.1;
    m.ell([-0.1 + lunge * 0.6, s * 2.6, H + lift * 0.5], [1.7, 1.9, 0.25], { roll: -s * beat * 0.6, tone: 0.72 });
    m.ell([-0.5 + lunge * 0.4, s * 4.8, H + lift * 1.3], [1.3, 1.5, 0.2], { roll: -s * beat * 0.9, yaw: s * 0.2, tone: 0.66 });
    // The finger bones along the wing's leading edge.
    m.limb([[0.3 + lunge, s * 1, H + 0.3], [0.4 + lunge * 0.6, s * 3, H + lift * 0.6 + 0.2], [-0.2 + lunge * 0.4, s * 6, H + lift * 1.5]], 0.5, { tone: 0.5 });
  }
  return m;
}

/**
 * The crag eagle (08 § Fliers): a broad-winged bird of prey gliding high, its hooked beak and pale
 * head forward; it beats its wings through the walk, stoops with its talons down in the attack, and
 * sleeps perched with its wings folded.
 */
function eagle(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const perched = p.asleep || p.lying;
  const H = p.lying ? 1.6 : p.asleep ? 3 : 4.4 + (p.idle === 1 ? 0.4 : 0) - (st === 1 ? 1.4 : st === 2 ? 0.6 : 0);
  const dive = st === 1 ? 0.5 : st === 0 ? -0.25 : 0;
  m.ell([0, 0, H], [3.1, 1.6, 1.5], { pitch: dive, tone: 0.85 });
  // The tail fan.
  m.ell([-3.3, 0, H + 0.2 + dive * 1.5], [1.6, 1.3, 0.3], { pitch: -dive, tone: 0.75 });
  const head: V3 = [3.1, 0, H + 0.9 - dive * 2];
  m.ball(head, 1.25, { tone: 1 });
  m.ell(add(head, [1.2, 0, -0.35]), [0.75, 0.4, 0.45], { pitch: -0.6, tone: 0.55 });
  m.ball(add(head, [0.55, 0.85, 0.35]), 0.25, { glow: true, tone: p.asleep || p.hurt ? 0.2 : 0.1 });
  if (perched) {
    for (const s of [1, -1]) m.ell([-0.4, s * 1.4, H + 0.2], [3, 0.55, 1.2], { pitch: 0.2, tone: 0.7 });
    if (!p.lying) for (const s of [1, -1]) m.limb([[0.3, s * 0.7, H - 1.2], [0.5, s * 0.8, 0]], 0.5, { tone: 0.45 });
    if (p.lying) m.lieOver(Math.PI / 2, H);
    return m;
  }
  const beat = p.walk >= 0 ? Math.cos(2 * Math.PI * p.walk + 0.7) : p.idle === 1 ? 0.15 : st === 0 ? 1 : st === 1 ? 0.9 : p.hurt ? 0.8 : 0;
  for (const s of [1, -1]) {
    const lift = beat * 1.1;
    m.ell([0.2, s * 3.2, H + lift * 0.4], [2, 2.4, 0.3], { roll: -s * beat * 0.4, tone: 0.78 });
    m.ell([-0.3, s * 6.3, H + lift * 1.2], [1.6, 2, 0.25], { roll: -s * beat * 0.7, yaw: s * 0.15, tone: 0.72 });
    // The primaries: dark fingers at the tip.
    for (const k of [0, 1, 2]) m.limb([[-0.6 + k * 0.6, s * 7.6, H + lift * 1.6], [-1.2 + k * 0.9, s * 8.9, H + lift * 1.9]], 0.5, { tone: 0.4 });
  }
  // The talons: tucked in flight, thrust forward and down in the stoop.
  if (st >= 0) for (const s of [1, -1]) m.limb([[0.8, s * 0.6, H - 1], [2.4, s * 0.7, H - 2.6]], 0.5, { tone: 0.45 });
  return m;
}

/** The blind fish: a pale fish with no eyes, swimming above the floor. */
function fish(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = p.asleep ? 2 : 3.6 + (p.idle === 1 ? 0.3 : 0);
  const a = p.walk >= 0 ? Math.sin(2 * Math.PI * p.walk) * 0.35 : p.idle === 1 ? 0.12 : p.hurt ? 0.6 : 0;
  const lunge = st === 1 ? 1.5 : 0;
  m.ell([1.4 + lunge, 0, H], [2.2, 1.15, 1.6], { yaw: -a * 0.4, tone: 1 });
  m.ell([-1.2 + lunge, -a * 0.6, H], [2.4, 1, 1.4], { yaw: a * 0.5, tone: 0.96 });
  const ta = a * 1.4 + (p.walk >= 0 ? Math.cos(2 * Math.PI * p.walk) * 0.45 : 0);
  const tb: V3 = [-3.6 + lunge, -ta * 1.1, H + 0.1];
  m.ell(add(tb, [-0.3, -ta * 0.45, 0]), [1.3, 0.25, 1.7], { yaw: ta, tone: 0.85 });
  m.ell([-0.3 + lunge, -a * 0.2, H + 1.6], [1.5, 0.22, 0.7], { pitch: -0.3, yaw: a * 0.3, tone: 0.82 });
  const fin = p.idle === 1 ? 0.5 : 0.2;
  for (const s of [1, -1]) m.ell([1 + lunge, s * 1.2, H - 0.7], [0.9, 0.7, 0.25], { roll: -s * fin, tone: 0.8 });
  // Where the eyes would be: pale pits.
  m.ball([2.6 + lunge, 0.85, H + 0.5], 0.35, { tone: 0.72 });
  if (st === 0 || st === 1) m.ell([3.55 + lunge, 0, H - 0.2], [0.2, 0.5, st === 1 ? 0.6 : 0.35], { glow: true, tone: 0.12 });
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

/** A serpent's build: a long body on sprawled legs (four, or the forelegs only). */
interface SerpentSpec {
  /** The body's length, head to tail tip, and its widest radius. */
  readonly len: number;
  readonly girth: number;
  /** Height of the body's centre above the ground. */
  readonly stand: number;
  /** The head: its length and width, the snout's length and height. */
  readonly head: readonly [number, number];
  readonly snout: readonly [number, number];
  /** The legs' hip places along the body (0 the head, 1 the tail), their reach out and thickness. */
  readonly legsAt: readonly number[];
  readonly reach: number;
  readonly legR: number;
  /** The body's tone, the belly's, and features. */
  readonly tone: number;
  /** How far the neck rises toward the head. */
  readonly neckRise?: number;
  readonly scutes?: boolean;
  readonly crest?: boolean;
  readonly bands?: boolean;
  readonly spots?: boolean;
  readonly horns?: boolean;
  readonly spines?: boolean;
  readonly fire?: boolean;
  readonly tongue?: boolean;
}

/** The body's radius along it: a neck behind the head, full at a third, tapering to the tail's tip. */
function girthAt(t: number): number {
  if (t < 0.12) return 0.75 + t * 1.5;
  if (t < 0.35) return 0.93 + (t - 0.12) * 0.3;
  return Math.max(0.12, 1 - ((t - 0.35) / 0.65) * 0.9);
}

/** A serpent: crocodile, lizard, newt or wyrm. */
function serpent(sp: SerpentSpec, p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const L = sp.len;
  const n = Math.max(8, Math.round(L / 1.5));
  const wave = p.walk >= 0 ? 2 * Math.PI * p.walk : p.idle * 0.5;
  const amp = p.walk >= 0 ? sp.girth * 0.35 : 0.15 * sp.girth;
  const lunge = st === 1 ? L * 0.08 : st === 0 ? -L * 0.04 : 0;
  // The spine, from the neck back.
  const nodes: V3[] = [];
  for (let k = 0; k <= n; k += 1) {
    const t = k / n;
    let f = L * 0.42 - t * L;
    let s = Math.sin(wave + t * 5) * amp * (0.3 + t);
    let h = sp.stand * (1 - t * 0.55) + bob(p, 0.3) * (1 - t) + (sp.neckRise ?? 0) * Math.max(0, 1 - t / 0.3) ** 2;
    if (p.asleep) {
      // Curled round: the tail wraps forward along the near side.
      const a = Math.max(0, t - 0.35) * 4.2;
      const R = L * 0.22;
      if (t > 0.35) {
        f = L * 0.42 - 0.35 * L - Math.sin(a) * R;
        s = (1 - Math.cos(a)) * R * 0.9;
      }
      h = sp.girth * 0.75 * (1 - t * 0.5);
    }
    if (p.hurt) s += Math.sin(t * 6) * sp.girth * 0.4;
    if (st >= 0 && t < 0.25) f += lunge * (1 - t * 3);
    nodes.push([f, s, h]);
  }
  for (let k = n; k >= 0; k -= 1) {
    const t = k / n;
    const c = nodes[k] as V3;
    const prev = nodes[Math.max(0, k - 1)] as V3;
    const next = nodes[Math.min(n, k + 1)] as V3;
    const yaw = Math.atan2(prev[1] - next[1], prev[0] - next[0]);
    const g = sp.girth * girthAt(t);
    const band = sp.bands === true && t > 0.45 && k % 3 === 0 ? 0.72 : 1;
    m.ell(c, [Math.max(g * 1.1, L / n), g, g * 0.78], { yaw, tone: sp.tone * band });
    if (sp.scutes === true && k % 2 === 0 && t > 0.1 && t < 0.9) for (const s of t < 0.55 ? [0.45, -0.45] : [0]) m.ell(add(c, [0, s * g, g * 0.72]), [g * 0.32, g * 0.22, g * 0.2], { yaw, tone: sp.tone * 0.8 });
    if (sp.crest === true && k % 2 === 1 && t > 0.08 && t < 0.7) m.ell(add(c, [0, 0, g * 0.85]), [g * 0.25, g * 0.12, g * 0.4 * (1 - t)], { yaw, tone: sp.tone * 0.85 });
    if (sp.spines === true && k % 2 === 0 && t > 0.05 && t < 0.85) m.ell(add(c, [-g * 0.2, 0, g * 0.95]), [g * 0.28, g * 0.18, g * 0.55 * (1.1 - t)], { yaw, pitch: -0.5, tone: sp.tone * 1.1 });
    if (sp.spots === true && k % 2 === 1 && t < 0.75) m.ball(add(c, [0, (k % 4 === 1 ? 0.55 : -0.55) * g, g * 0.55]), Math.max(0.42, g * 0.22), { glow: true, tone: p.lying || p.hurt ? 0.55 : p.idle === 1 ? 1 : 0.85 });
    if (sp.fire === true && k % 3 === 1 && t > 0.1 && t < 0.8) for (const s of [0.7, -0.7]) m.ell(add(c, [0, s * g, 0.05 * g]), [g * 0.35, g * 0.15, g * 0.12], { yaw, glow: true, tone: p.lying ? 0.4 : 0.95 });
  }
  // The head, on the first node, the jaw open in the attack.
  const neck = nodes[0] as V3;
  const raise = st === 0 ? sp.girth * 0.9 : p.hurt ? sp.girth * 0.6 : 0;
  const hc: V3 = [neck[0] + sp.head[0] * 0.55, neck[1], neck[2] + sp.girth * 0.1 + raise];
  const lower = p.asleep || p.lying ? -sp.girth * 0.25 : 0;
  const hp = st === 0 ? 0.25 : st === 1 ? 0.05 : p.asleep ? -0.1 : 0;
  m.ell(add(hc, [0, 0, lower]), [sp.head[0] * 0.55, sp.head[1] * 0.5, sp.head[1] * 0.38], { pitch: hp, tone: sp.tone });
  const gape = st === 0 ? 0.35 : st === 1 ? 0.7 : p.hurt ? 0.4 : 0;
  const sc: V3 = add(hc, [sp.head[0] * 0.45 + sp.snout[0] * 0.5, 0, lower + sp.snout[1] * 0.1 + hp * sp.head[0] * 0.5]);
  m.ell(sc, [sp.snout[0] * 0.55, sp.head[1] * 0.36, sp.snout[1] * 0.5], { pitch: hp + gape * 0.5, tone: sp.tone });
  const jaw = add(sc, [-sp.snout[0] * 0.05, 0, -sp.snout[1] * 0.55]);
  m.ell(jaw, [sp.snout[0] * 0.55, sp.head[1] * 0.33, sp.snout[1] * 0.3], { pitch: hp - gape * 0.6, tone: sp.tone * 0.85 });
  if (gape > 0.2) {
    m.ell(add(sc, [-sp.snout[0] * 0.05, 0, -sp.snout[1] * 0.3]), [sp.snout[0] * 0.45, sp.head[1] * 0.25, sp.snout[1] * 0.25 * (1 + gape)], { pitch: hp, glow: true, tone: 0.12 });
    for (let k = 0; k < 3; k += 1) {
      const tf = sc[0] + sp.snout[0] * (0.35 - k * 0.3);
      m.ball([tf, sc[1] + sp.head[1] * 0.3, sc[2] - sp.snout[1] * 0.15 + (tf - sc[0]) * Math.sin(hp)], Math.max(0.42, sp.snout[1] * 0.14), { glow: true, tone: 1 });
    }
  }
  const eyeShut = p.asleep || p.lying || p.hurt;
  const eye = add(hc, [sp.head[0] * 0.05, sp.head[1] * 0.32, sp.head[1] * 0.32 + lower]);
  m.ball(eye, Math.max(0.45, sp.head[1] * 0.16), { tone: sp.tone * 1.1 });
  m.ell(add(eye, [0.1, 0.25, eyeShut ? 0 : 0.1]), eyeShut ? [0.45, 0.3, 0.15] : [0.35, 0.3, 0.35], { glow: true, tone: sp.fire === true && !eyeShut ? 1 : 0.1 });
  if (sp.horns === true) {
    for (const s of [1, -1]) m.limb([add(hc, [-sp.head[0] * 0.2, s * sp.head[1] * 0.3, sp.head[1] * 0.3 + lower]), add(hc, [-sp.head[0] * 0.8, s * sp.head[1] * 0.55, sp.head[1] * 0.75 + lower]), add(hc, [-sp.head[0] * 1.2, s * sp.head[1] * 0.5, sp.head[1] * 1.2 + lower])], sp.head[1] * 0.18, { r1: 0.45, tone: sp.tone * 1.3 });
  }
  if (sp.tongue === true && p.idle === 1) m.limb([add(sc, [sp.snout[0] * 0.5, 0, -sp.snout[1] * 0.2]), add(sc, [sp.snout[0] * 0.5 + 1.6, 0.3, -sp.snout[1] * 0.25]), add(sc, [sp.snout[0] * 0.5 + 2.2, 0.8, -sp.snout[1] * 0.1])], 0.5, { tone: 0.5 });
  if (sp.fire === true && st === 1) {
    // The fire breath: a gout of flame ahead of the jaws.
    for (let k = 0; k < 4; k += 1) {
      const d = 2 + k * 2.4;
      m.ball(add(sc, [sp.snout[0] * 0.5 + d, Math.sin(k * 2.1) * 0.8, -0.4 - k * 0.7]), 1.3 + k * 0.6, { glow: true, tone: k % 2 === 0 ? 1 : 0.85 });
    }
  }
  // The legs: sprawled out from the body's sides, elbows up.
  sp.legsAt.forEach((at, i) => {
    const k = Math.round(at * n);
    const c = nodes[k] as V3;
    const g = sp.girth * girthAt(at);
    for (const side of [1, -1]) {
      const gg = gait(p, (i + (side > 0 ? 0 : 1)) % 2);
      const hip: V3 = [c[0], c[1] + side * g * 0.6, c[2] - g * 0.2];
      let foot: V3 = [c[0] + (i === 0 ? 0.8 : -0.8) * sp.reach * 0.4 + gg.off * sp.reach * 0.45, c[1] + side * (g + sp.reach), gg.lift * sp.reach * 0.35];
      let elbowH = c[2] + g * 0.2 + gg.lift * 0.5;
      if (p.asleep) {
        foot = [c[0] + (i === 0 ? 1 : -1) * sp.reach * 0.6, c[1] + side * (g + sp.reach * 0.3), 0];
        elbowH = c[2];
      }
      if (p.lying) {
        foot = [c[0] + (i === 0 ? 0.6 : -0.6) * sp.reach, c[1] + side * (g + sp.reach * 0.9), c[2] - g - sp.reach * 0.3];
        elbowH = c[2] - g * 0.4;
      }
      if (p.hurt) foot = [foot[0], c[1] + side * (g + sp.reach * 1.2), 0];
      const elbow: V3 = [(hip[0] + foot[0]) / 2, c[1] + side * (g + sp.reach * 0.55), elbowH];
      m.limb([hip, elbow, foot], sp.legR, { r1: sp.legR * 0.75, tone: sp.tone * 0.9 });
      if (sp.legR >= 0.9) for (const df of [-0.5, 0.4]) m.limb([foot, add(foot, [df + 0.7, side * 0.5, 0])], 0.5, { tone: sp.tone * 0.6 });
    }
  });
  if (p.lying) m.lieOver(Math.PI / 2, sp.stand);
  return m;
}

const CROCODILE: SerpentSpec = { len: 29, girth: 3.2, stand: 3.2, head: [5, 4], snout: [6.5, 1.8], legsAt: [0.22, 0.48], reach: 2.6, legR: 1, tone: 0.8, scutes: true };
const GIANT_LIZARD: SerpentSpec = { len: 22, girth: 2.4, stand: 3.4, head: [4, 3.4], snout: [2.6, 1.6], legsAt: [0.2, 0.46], reach: 3, legR: 0.9, tone: 0.9, crest: true, bands: true, tongue: true };
const EMBER_NEWT: SerpentSpec = { len: 10, girth: 1.15, stand: 1.3, head: [2, 2.1], snout: [1, 0.9], legsAt: [0.2, 0.48], reach: 1.4, legR: 0.5, tone: 0.72, spots: true };
const MAGMA_WYRM: SerpentSpec = { len: 29, girth: 5.2, stand: 5.4, neckRise: 5, head: [6.5, 5.4], snout: [4.6, 2.6], legsAt: [0.18], reach: 3.6, legR: 1.5, tone: 0.62, horns: true, spines: true, fire: true };

/** The Hollow Maw: a heaving mass with a gaping mouth ringed in teeth, a cluster of eyes and tendrils. */
function maw(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const pulse = p.idle === 1 ? 0.6 : 0;
  let sq = 1;
  let lean = 0;
  if (p.walk >= 0) {
    sq = [1.12, 0.96, 0.88, 1][p.frame] as number;
    lean = [1.5, 0.5, -0.8, 0][p.frame] as number;
  }
  if (st === 0) sq = 0.88;
  if (st === 1) {
    sq = 1.1;
    lean = 2.5;
  }
  if (p.hurt) sq = 1.25;
  const flat = p.lying ? 0.38 : p.asleep ? 0.78 : 1 / sq;
  const R = 11 + pulse;
  const H = R * 0.8 * flat;
  const tone = p.lying ? 0.5 : 0.62;
  m.ell([lean, 0, H], [R * sq, R * 0.95 * sq, R * 0.85 * flat], { tone });
  for (const [a, f, h, r] of [[0.6, 0.3, 0.75, 0.55], [2.2, -0.2, 0.55, 0.6], [3.6, 0.1, 0.4, 0.5], [5, -0.3, 0.7, 0.55], [-0.9, 0.2, 1.35, 0.45], [2.8, 0, 1.4, 0.4]] as const) {
    m.ball([lean * 0.6 + Math.cos(a) * R * 0.75 * sq + f, Math.sin(a) * R * 0.7 * sq, H * h], R * r * (p.lying ? 0.8 : 1), { tone: tone * 0.92 });
  }
  if (!p.lying) m.ball([lean * 1.2 - 1, 1, H + R * 0.7 * flat], R * 0.45, { tone: tone * 1.05 });
  // A point of the body's surface: `phi` down from the top, `psi` round from the front toward the viewer.
  const A = R * sq;
  const B = R * 0.95 * sq;
  const Cz = R * 0.85 * flat;
  const surf = (phi: number, psi: number): { at: V3; n: V3 } => {
    const u: V3 = [Math.sin(phi) * Math.cos(psi), Math.sin(phi) * Math.sin(psi), Math.cos(phi)];
    const n: V3 = [u[0] / A, u[1] / B, u[2] / Cz];
    const len = Math.hypot(...n);
    return { at: [lean + A * u[0], B * u[1], H + Cz * u[2]], n: [n[0] / len, n[1] / len, n[2] / len] };
  };
  // The maw: a mouth on the upper front, laid along the surface, gaping in the attack, shut asleep.
  const gape = p.asleep ? 0.1 : p.lying ? 0.4 : st === 0 ? 0.5 : st === 1 ? 1.3 : p.hurt ? 0.75 : 0.8 + pulse * 0.08;
  const mouth = surf(0.72, 0.3);
  const yaw = Math.atan2(mouth.n[1], mouth.n[0]);
  const pitch = -Math.atan2(Math.hypot(mouth.n[0], mouth.n[1]), mouth.n[2]);
  const F: V3 = [Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch)];
  const Sx: V3 = [-Math.sin(yaw), Math.cos(yaw), 0];
  const ma = R * 0.34 * gape;
  const mb = R * 0.5;
  m.ell(add(mouth.at, [mouth.n[0] * 0.2, mouth.n[1] * 0.2, mouth.n[2] * 0.2]), [Math.max(0.6, ma), mb, 0.6], { yaw, pitch, glow: true, tone: 0.06 });
  if (gape > 0.3) {
    const teeth = 14;
    for (let k = 0; k < teeth; k += 1) {
      const th = (k / teeth) * 2 * Math.PI;
      const rim = 0.86;
      const at = add(mouth.at, [
        Math.cos(th) * ma * rim * F[0] + Math.sin(th) * mb * rim * Sx[0] + mouth.n[0] * 0.5,
        Math.cos(th) * ma * rim * F[1] + Math.sin(th) * mb * rim * Sx[1] + mouth.n[1] * 0.5,
        Math.cos(th) * ma * rim * F[2] + Math.sin(th) * mb * rim * Sx[2] + mouth.n[2] * 0.5,
      ]);
      m.ball(at, k % 2 === 0 ? 0.75 : 0.55, { tone: 1, glow: true });
    }
  }
  // The eyes: scattered round the maw and over the top, shut asleep or hurt and dark when down.
  const shut = p.asleep || p.hurt;
  const eyeTone = p.lying ? 0.18 : shut ? 0.25 : 1;
  for (const [phi, psi, big] of [[0.75, 1.25, 1], [0.95, -0.55, 0], [0.32, 1.9, 1], [0.38, -1.2, 0], [0.12, 3, 0], [0.55, 2.6, 0], [1.05, 1.05, 0]] as const) {
    const e = surf(phi, psi);
    const at = add(e.at, [e.n[0] * 0.3, e.n[1] * 0.3, e.n[2] * 0.3]);
    if (shut || p.lying) m.ell(at, [0.4, 0.8, 0.3], { glow: true, tone: eyeTone });
    else m.ball(at, big === 1 ? 1.1 : 0.8, { glow: true, tone: eyeTone });
  }
  // The tendrils: thick at the body, thin at the tip, reaching out on the ground; forward in the blow.
  const reach = st === 1 ? 1 : st === 0 ? -0.3 : 0;
  for (let k = 0; k < 6; k += 1) {
    const a = -2.5 + k * 1 + (p.idle === 1 ? 0.15 : 0) + (p.walk >= 0 ? Math.sin(2 * Math.PI * p.walk + k) * 0.2 : 0);
    const front = Math.cos(a) > 0.2;
    const ext = R * (1.25 + (front ? reach * 0.6 : 0)) * (p.asleep || p.lying ? 0.95 : 1);
    const base: V3 = [lean * 0.5 + Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7, 2];
    const mid: V3 = [lean * 0.5 + Math.cos(a) * ext * 0.95, Math.sin(a) * ext * 0.95, front && st === 1 ? 3.5 : 1.6];
    const tip: V3 = [lean * 0.5 + Math.cos(a + 0.35) * ext * 1.15, Math.sin(a + 0.35) * ext * 1.15, front && st === 1 ? 5 : 0.9];
    m.limb([base, mid, tip], 1.8, { r1: 0.7, tone: tone * 0.85 });
  }
  return m;
}

/**
 * The Gloam catapult (18 § Siege breakers, the catapult): a machine, not a body. A low timber frame
 * on four wheels, two uprights with a crossbar, and a throwing arm with a sling cup that rests back
 * over the frame, swings up in the throw (the attack's blow) and is wound down again; the wheels turn
 * as it rolls. Wrecked (lying) it is the frame tipped, the arm across it. Its timbers take the
 * species' colour, its iron fittings white.
 */
function catapult(p: Pose): Model {
  const m = new Model();
  const roll = p.walk >= 0 ? p.frame * 0.5 : 0;
  // The frame: two long beams and the cross-pieces, on four dark wheels with pale spokes.
  const H = 3.4;
  for (const side of [-1, 1]) {
    m.limb([[-9, side * 4, H], [9, side * 4, H]], 1.1, { tone: 0.7 });
    for (const f of [-6.5, 6.5]) {
      const spin = roll + (f > 0 ? 0.3 : 0);
      m.ell([f, side * 4.9, 2.4], [2.4, 0.7, 2.4], { tone: 0.38 });
      m.limb([[f - Math.cos(spin) * 2, side * 5.4, 2.4 - Math.sin(spin) * 2], [f + Math.cos(spin) * 2, side * 5.4, 2.4 + Math.sin(spin) * 2]], 0.5, { tone: 1 });
    }
  }
  for (const f of [-8, 8]) m.limb([[f, -4, H], [f, 4, H]], 1, { tone: 0.62 });
  // The uprights and the crossbar the arm strikes, the tallest part.
  for (const side of [-1, 1]) m.limb([[2, side * 3.6, H], [2, side * 3.2, H + 8]], 1, { tone: 0.85 });
  m.limb([[2, -3.6, H + 8], [2, 3.6, H + 8]], 1.1, { tone: 0.95 });
  // The arm, from its pivot low on the frame: wound back with its cup over the rear in rest, swung up
  // against the crossbar in the blow, part-way in the wind-up and the recovery; let down, unloaded, asleep.
  const st = p.strike;
  const angle = st === 1 ? 1.45 : st === 2 ? 0.9 : st === 0 ? 0.3 : p.asleep ? 0.2 : p.idle === 1 ? 0.42 : 0.38;
  const pivot: V3 = [1, 0, H + 1];
  const len = 12;
  const tip: V3 = [pivot[0] - Math.cos(angle) * len, 0, pivot[2] + Math.sin(angle) * len];
  const butt: V3 = [pivot[0] + Math.cos(angle) * 2.5, 0, pivot[2] - Math.sin(angle) * 2.5];
  m.limb([butt, tip], 1, { tone: 1 });
  // The sling cup, with a stone in it until the throw.
  m.ell(tip, [1.7, 1.7, 1], { tone: 0.55 });
  if (st !== 1 && st !== 2 && !p.asleep) m.ball([tip[0], 0, tip[2] + 1.1], 1.25, { tone: 1, glow: true });
  // The counterweight box at the butt.
  m.ell(butt, [1.8, 2.2, 1.6], { tone: 0.45 });
  if (p.hurt) m.turn(rollM(0.12), [0, 0, 0]);
  if (p.lying) m.lieOver(Math.PI / 2, 2);
  else m.ground();
  return m;
}

/**
 * The hoard drake (T-1567): four legs and two wings, a long neck and a horned head, a spined tail.
 * It flies when it moves and in its blow, its legs tucked; standing still it is perched, its wings
 * half folded over its back and its tail hung over the edge; it breathes fire.
 */
function drake(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const down = p.lying || p.asleep;
  const air = p.walk >= 0;
  const H = down ? 3 : air ? 9 : 7;
  const T = 0.82;
  // The body and the belly.
  m.ell([0, 0, H], [6.4, 3.4, 3.4], { pitch: air ? 0.05 : 0.22, tone: T });
  m.ell([3.6, 0, H + 0.8], [3.2, 3, 3.1], { tone: T });
  // The neck, in a curve up to the head, forward in flight.
  const rise = down ? 0 : air ? 3.4 : 7.6;
  const reach = down ? 6 : air ? 8.5 : st === 1 ? 7.4 : 5;
  const neck: V3[] = [[5, 0, H + 1.6], [6.6 + (reach - 5) * 0.4, 0, H + 2.4 + rise * 0.45], [5.4 + reach * 0.55, 0, H + 1.6 + rise * 0.85], [5 + reach * 0.85, 0, H + 1.6 + rise]];
  if (p.asleep) neck.splice(0, 4, [5, 0, H + 0.6], [7, 1.6, H - 0.4], [7.6, 4, 1.7], [5.4, 6, 1.6]);
  m.limb(neck, 2, { r1: 1.45, tone: T });
  const hd = neck[neck.length - 1] as V3;
  const hp = st === 0 ? 0.35 : st === 1 ? -0.1 : p.idle === 1 ? -0.08 : 0;
  m.ell(add(hd, [1.2, 0, 0.3]), [2.4, 1.7, 1.5], { pitch: hp, tone: T * 1.05 });
  m.ell(add(hd, [3.7, 0, 0 + hp * 2.4]), [1.9, 1.05, 0.85], { pitch: hp, tone: T * 1.05 });
  const open = st === 1 ? 0.7 : st === 0 ? 0.35 : p.hurt ? 0.4 : 0;
  m.ell(add(hd, [3.4, 0, -0.9 - open * 1.4 + hp * 2.4]), [1.7, 0.9, 0.5], { pitch: hp - open * 0.6, tone: T * 0.8 });
  for (const s of [1, -1]) {
    m.limb([add(hd, [0.2, s * 0.9, 1.2]), add(hd, [-1.8, s * 1.4, 2.4]), add(hd, [-3.8, s * 1.5, 2.8])], 0.95, { r1: 0.4, tone: 1 });
    m.ball(add(hd, [2, s * 1.35, 0.8]), 0.45, { glow: true, tone: p.asleep || p.lying || p.hurt ? 0.25 : 0.06 });
  }
  // The spines down the neck and the back.
  for (const [f, h] of [[4.4, 4.2], [2, 3.9], [-0.6, 3.6], [-3.2, 2.8]] as const) m.ell([f, 0, H + h], [0.8, 0.35, 1], { pitch: -0.5, tone: 1 });
  // The tail.
  const sway = air ? Math.sin(2 * Math.PI * p.walk) * 1.6 : p.idle === 1 ? 0.7 : 0;
  const tail: V3[] = down ? [[-5, 0, H - 0.6], [-9, 1.8, 1.7], [-12, 5, 1.2], [-11, 8, 0.9]] : air ? [[-5, 0, H], [-9.5, sway * 0.5, H + 0.6], [-14, sway, H + 0.4], [-18, sway * 1.4, H + 1.2]] : [[-5, 0, H - 1.4], [-8.8, 0.8, 3.2], [-12.4, 2 + sway, 1.3], [-15.4, 4.6 + sway, 1]];
  m.limb(tail, 2.1, { r1: 0.6, tone: T * 0.95 });
  const tip = tail[3] as V3;
  m.ell(add(tip, [-0.8, 0, 0.1]), [1.5, 1.5, 0.4], { yaw: 0.8, tone: 1 });
  // The legs: under it perched, its claws over the edge; tucked in the air.
  for (const s of [1, -1]) {
    if (down) continue;
    if (air) {
      m.limb([[3.6, s * 2, H - 1.6], [2.4, s * 2.6, H - 3.6], [0.4, s * 2.6, H - 3.9]], 1, { r1: 0.7, tone: T * 0.8 });
      m.limb([[-3, s * 2.2, H - 1.4], [-4.8, s * 2.8, H - 3.2], [-7.2, s * 2.8, H - 3]], 1.2, { r1: 0.7, tone: T * 0.8 });
    } else {
      const up = st === 1 && s === 1 ? 2.4 : 0;
      m.limb([[3.8, s * 2.2, H - 1], [4.6, s * 3, 3.2 + up], [4.4 + up, s * 3, up]], 1.15, { r1: 0.85, tone: T * 0.85 });
      m.limb([[-3, s * 2.4, H - 1.4], [-1.8, s * 3.6, 3.6], [-2.8, s * 3.6, 0]], 1.6, { r1: 0.9, tone: T * 0.85 });
      for (const d of [0.9, 1.6]) m.limb([[4 + up + d, s * 3 + (d - 1.2) * 0.8, up], [5 + up + d, s * 3 + (d - 1.2) * 1.2, up]], 0.5, { tone: 1 });
    }
  }
  // The wings: spread and beating in the air and in its threat, folded high over the back when it sits.
  const spread = air || st === 0 || st === 1 || p.hurt;
  const beat = air ? Math.cos(2 * Math.PI * p.walk + 0.7) : st === 0 ? 0.9 : st === 1 ? 0.5 : p.hurt ? 0.6 : 0;
  for (const s of [1, -1]) {
    if (spread) {
      const L = (k: number): number => H + 3 + beat * 4.2 * k;
      m.ell([1.4, s * 4.6, L(0.35)], [3.6, 3.2, 0.4], { roll: -s * beat * 0.7, tone: T * 0.72 });
      m.ell([0.2, s * 9, L(0.85)], [3.9, 3.4, 0.35], { roll: -s * beat * 0.85, yaw: s * 0.15, tone: T * 0.66 });
      m.ell([-1.4, s * 13, L(1.35)], [2.9, 2.6, 0.3], { roll: -s * beat, yaw: s * 0.3, tone: T * 0.6 });
      m.limb([[3, s * 2, H + 2.6], [4.8, s * 7, L(0.7) + 0.5], [2.6, s * 11.4, L(1.2) + 0.4], [-1.6, s * 15.8, L(1.7)]], 0.95, { r1: 0.5, tone: 0.95 });
      m.limb([[4.8, s * 7, L(0.7) + 0.5], [-0.8, s * 7.6, L(0.7)], [-3.8, s * 7.4, L(0.65)]], 0.5, { tone: 0.35 });
      m.limb([[2.6, s * 11.4, L(1.2) + 0.4], [-1.6, s * 11.6, L(1.1)], [-3.8, s * 11, L(1.05)]], 0.5, { tone: 0.35 });
    } else if (!down) {
      m.ell([-2.4, s * 2.9, H + 3.4], [6.4, 0.6, 3.6], { pitch: 0.55, roll: s * 0.18, tone: T * 0.7 });
      m.limb([[2.6, s * 2.6, H + 1.8], [3.4, s * 3.2, H + 8.2], [-2.6, s * 3.6, H + 4.6], [-8.4, s * 3.4, H + 0.6]], 0.95, { r1: 0.5, tone: 0.95 });
      m.limb([[3.4, s * 3.3, H + 8.2], [-0.8, s * 3.6, H + 2.4]], 0.5, { tone: 0.35 });
      m.limb([[3.4, s * 3.3, H + 8.2], [-4.4, s * 3.6, H + 1.6]], 0.5, { tone: 0.35 });
    } else m.ell([-2, s * 3, H + 0.6], [6, 1, 2.6], { pitch: 0.2, tone: T * 0.68 });
  }
  if (st === 1) for (let k = 0; k < 6; k += 1) m.ball(add(hd, [6.4 + k * 2.1, Math.sin(k * 2.1) * 0.9, -0.8 - k * 0.8]), 1.1 + k * 0.45, { glow: true, tone: k % 2 === 0 ? 1 : 0.88 });
  if (p.lying) m.lieOver(Math.PI / 2, H);
  return m;
}

/** T-1567, the other drawing of the drake: the magma wyrm's long body, with small wings. */
const DRAKE_WYRM: SerpentSpec = { len: 26, girth: 4.2, stand: 4.6, neckRise: 5, head: [6, 4.6], snout: [4.4, 2.2], legsAt: [0.18, 0.5], reach: 3.4, legR: 1.3, tone: 0.78, horns: true, spines: true };
function wyrmDrake(p: Pose): Model {
  const m = serpent(DRAKE_WYRM, p);
  if (!p.lying) for (const s of [1, -1]) {
    const beat = p.walk >= 0 ? Math.cos(2 * Math.PI * p.walk) : 0.5;
    m.ell([3, s * 6.5, 8 + beat * 1.4], [3, 3.6, 0.4], { roll: -s * (0.3 + beat * 0.5), tone: 0.6 });
    m.limb([[5, s * 3, 7], [5.6, s * 7, 9 + beat * 1.6], [2, s * 10.6, 9.4 + beat * 3]], 0.9, { r1: 0.5, tone: 0.95 });
  }
  return m;
}

// ---------- the table ----------

/** One species of this batch: its row's `size` (the size class must stay the row's) and its build. */
export interface OtherCreature {
  readonly id: string;
  readonly plan: 'crawler' | 'serpent' | 'bird' | 'fish' | 'amorphous' | 'winged' | 'engine';
  readonly size: number;
  readonly build: Build;
  /** Drawn larger than life, so a small body keeps enough pixels to read. */
  readonly scale?: number;
  /** Drawn in a great beast's frame, sized to its frames (T-1567). */
  readonly great?: boolean;
}

/** The 17 species of `creatures.json` whose plan is neither humanoid nor quadruped, alphabetical. */
export const OTHER_CREATURES: readonly OtherCreature[] = [
  { id: 'blind_fish', plan: 'fish', size: 3, build: fish, scale: 1.35 },
  { id: 'blood_bat', plan: 'winged', size: 10, build: (p) => bat(BLOOD_BAT, p), scale: 1.25 },
  { id: 'cave_bat', plan: 'winged', size: 3, build: (p) => bat(CAVE_BAT, p), scale: 1.25 },
  { id: 'cave_crab', plan: 'crawler', size: 12, build: crab, scale: 1.1 },
  { id: 'cave_crawler', plan: 'crawler', size: 45, build: caveCrawler },
  { id: 'chicken', plan: 'bird', size: 4, build: chicken, scale: 1.35 },
  { id: 'crag_eagle', plan: 'winged', size: 25, build: eagle, scale: 1.3 },
  { id: 'crocodile', plan: 'serpent', size: 120, build: (p) => serpent(CROCODILE, p) },
  { id: 'ember_newt', plan: 'serpent', size: 8, build: (p) => serpent(EMBER_NEWT, p), scale: 1.25 },
  { id: 'giant_cave_spider', plan: 'crawler', size: 70, build: spider },
  { id: 'giant_lizard', plan: 'serpent', size: 70, build: (p) => serpent(GIANT_LIZARD, p) },
  { id: 'gloam_catapult', plan: 'engine', size: 200, build: catapult, scale: 1.3 },
  { id: 'glow_beetle', plan: 'crawler', size: 5, build: beetle, scale: 1.4 },
  { id: 'hollow_crawler', plan: 'crawler', size: 55, build: hollowCrawler },
  { id: 'hollow_maw', plan: 'amorphous', size: 250, build: maw },
  { id: 'magma_wyrm', plan: 'serpent', size: 220, build: (p) => serpent(MAGMA_WYRM, p) },
  { id: 'wisp', plan: 'crawler', size: 10, build: wisp, scale: 1.15 },
  // T-1567.
  { id: 'hoard_drake', plan: 'serpent', size: 230, build: drake, scale: 1.45, great: true },
  { id: 'hoard_drake-mass', plan: 'serpent', size: 230, build: drake, scale: 0.92, great: true },
  { id: 'hoard_drake-tower', plan: 'serpent', size: 230, build: drake, scale: 1.9, great: true },
  { id: 'hoard_drake-wyrm', plan: 'serpent', size: 230, build: wyrmDrake, scale: 1.35, great: true },
  { id: 'magpie', plan: 'winged', size: 3, build: eagle, scale: 0.7 },
];

/** Every creature's animations and their frames (`ASSETS.md` § Assumptions), as the other creature batches draw them. */
export const OTHER_FRAMES: Readonly<Record<string, number>> = Object.freeze({ idle: 2, walk: 4, attack: 3, hurt: 1, lying: 1, asleep: 1 });

/** A size class: its upper bound on `size` and its frame (the quadrupeds' classes; this batch places its own anchors). */
export type SizeClass = QuadrupedClass;

/** The creatures' size classes, shared with the quadrupeds. */
export const SIZE_CLASSES: readonly SizeClass[] = QUADRUPED_CLASSES;

/** The size class of a row's `size`. */
export function sizeClass(size: number): SizeClass {
  return quadrupedClass(size);
}

/** A species' model in a pose, at its drawing scale. */
function modelOf(c: OtherCreature, p: Pose): Model {
  const m = c.build(p);
  if (c.scale !== undefined) m.scale(c.scale);
  return m;
}

/**
 * The anchor (the tile's top centre, where the creature's ground origin stands) that centres the
 * union of every frame of both drawings in the class's frame.
 */
function anchorFor(c: OtherCreature, cls: SizeClass): Point {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const facing of [0, 3]) {
    const v = viewOf(facing, STEEP_OBJECT_BASIS);
    for (const anim of Object.keys(OTHER_FRAMES)) {
      for (let f = 0; f < (OTHER_FRAMES[anim] as number); f += 1) {
        const e = extentOf(modelOf(c, poseOf(anim, f)), v);
        x0 = Math.min(x0, e.x0);
        y0 = Math.min(y0, e.y0);
        x1 = Math.max(x1, e.x1);
        y1 = Math.max(y1, e.y1);
      }
    }
  }
  return { x: Math.round(cls.w / 2 - (x0 + x1) / 2), y: Math.round(cls.h / 2 - (y0 + y1) / 2) };
}

/** A great beast's frame (T-1567): the union of its frames, with two clear pixels round the edge. */
function greatFrame(c: OtherCreature): SizeClass {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const facing of [0, 3]) {
    const v = viewOf(facing, STEEP_OBJECT_BASIS);
    for (const anim of Object.keys(OTHER_FRAMES)) {
      for (let f = 0; f < (OTHER_FRAMES[anim] as number); f += 1) {
        const e = extentOf(modelOf(c, poseOf(anim, f)), v);
        x0 = Math.min(x0, e.x0);
        y0 = Math.min(y0, e.y0);
        x1 = Math.max(x1, e.x1);
        y1 = Math.max(y1, e.y1);
      }
    }
  }
  return { ...GREAT_FRAME, w: 2 * Math.ceil((x1 - x0) / 2) + 4, h: 2 * Math.ceil((y1 - y0) / 2) + 4 };
}

/** The sprite of a species. */
export function otherSprite(c: OtherCreature): SpriteDef {
  const cls = c.great === true ? greatFrame(c) : sizeClass(c.size);
  const anchor = anchorFor(c, cls);
  return {
    key: `creature:${c.id}`,
    size: { w: cls.w, h: cls.h },
    anchor,
    facings: 2,
    frames: OTHER_FRAMES,
    tint: 'species',
    draw(r: Raster, ctx: SpriteDrawContext) {
      cast(r, modelOf(c, poseOf(ctx.anim, ctx.frame)), viewOf(ctx.facing, ctx.object), anchor);
    },
  };
}

/** Every sprite of this batch. */
export const OTHER_SPRITES: readonly SpriteDef[] = OTHER_CREATURES.map(otherSprite);

for (const def of OTHER_SPRITES) defineSprite(def);
