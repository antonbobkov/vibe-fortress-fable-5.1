/**
 * The art of the later animals and the great beasts that are neither humanoid nor quadruped (23 §
 * Graphical mode › Creatures, The sprite atlas), on the models of `creatures-other.ts`: lit
 * ellipsoids and limbs in the creature's own space, cast onto whole pixels in greys for its species'
 * colour. A part with a `paint` keeps a colour of its own (a goose's beak), or shines in the night.
 *
 * Each has one feature that no other creature has, so it is told from its nearest neighbour at a
 * glance. A great beast is drawn larger than its tile, in a frame of its own size. A picture is
 * keyed by its species' id and waits, unused, until the content has a row for it.
 *
 * Every shape here is drawn by this code for Deepholm; nothing is traced from or modelled on any
 * other game's art.
 */

import { defineSprite, type SpriteDef } from '../registry';
import { add, bob, gait, legs, Model, type OtherCreature, otherSprite, type Paint, type Pose, type V3 } from './creatures-other';

const FLAME: Paint = { color: 0xffd860, shines: true };
const FLAME_EDGE: Paint = { color: 0xff8a20, shines: true };

/**
 * The hoard drake: four legs and two wings, a long neck and a horned head, a spined tail.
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
  if (st === 1) for (let k = 0; k < 6; k += 1) m.ball(add(hd, [6.4 + k * 2.1, Math.sin(k * 2.1) * 0.9, -0.8 - k * 0.8]), 1.1 + k * 0.45, { glow: true, tone: 1, paint: k % 2 === 0 ? FLAME : FLAME_EDGE });
  if (p.lying) m.lieOver(Math.PI / 2, H);
  return m;
}

// ---------- the birds ----------

const BEAK: Paint = { color: 0xf09020 };
const HORN: Paint = { color: 0xd8b040 };
const JET: Paint = { color: 0x1c1c26 };
const WHITE: Paint = { color: 0xf4f4f4 };

/**
 * The goose: a long white body held level, a long neck up in a bend, an orange beak and feet. It
 * hisses with its neck stretched out low, and sleeps with its head laid back.
 */
function goose(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = p.asleep ? 2.2 : 4 + bob(p, 0.4);
  m.ell([-0.6, 0, H], [4.2, 2.3, 2.2], { pitch: 0.08, tone: 1 });
  m.ell([-4.8, 0, H + 1], [1.6, 1, 0.8], { pitch: -0.4, tone: 0.8 });
  for (const s of [1, -1]) {
    if (st >= 0 || p.hurt) m.ell([-0.6, s * 2.8, H + 1.8], [2.8, 0.5, 2.4], { roll: -s * 0.9, tone: 0.9 });
    else m.ell([-1.4, s * 1.9, H + 0.5], [3.2, 0.6, 1.4], { pitch: 0.12, tone: 0.85 });
  }
  const step = p.walk >= 0 ? (p.frame % 2 === 0 ? 0.6 : -0.2) : 0;
  let head: V3 = [4.2 + step, 0, H + 6.6 - (p.idle === 1 ? 0.6 : 0)];
  let bend: V3 = [3.8 + step * 0.5, 0, H + 3.4];
  if (st === 1) [head, bend] = [[8, 0, H + 1.4], [5, 0, H + 1.6]];
  if (st === 0) [head, bend] = [[3.2, 0, H + 6.4], [2.6, 0, H + 3.8]];
  if (p.asleep) [head, bend] = [[0.4, 1.4, H + 2.2], [3.4, 0.8, H + 2]];
  if (p.lying) [head, bend] = [[7, 0, H], [5, 0, H]];
  m.limb([[2.6, 0, H + 0.8], bend, head], 1.05, { r1: 0.95, tone: 1 });
  m.ell(add(head, [0.3, 0, 0.2]), [1.4, 1, 1], { tone: 1 });
  m.ell(add(head, [2, 0, -0.1]), [1.1, 0.6, 0.5], { tone: 1, glow: true, paint: BEAK });
  m.ball(add(head, [0.7, 0.95, 0.4]), 0.35, { glow: true, tone: 0.1 });
  if (!p.asleep) for (const s of [1, -1]) {
    const g = gait(p, s > 0 ? 0 : 1);
    const ft: V3 = p.lying ? [0.4, s * 0.9, H - 4] : [0.2 + g.off * 1.4, s * 1, g.lift];
    m.limb([[0, s * 0.9, H - 1.8], ft, add(ft, [1.3, 0, 0])], 0.5, { tone: 1, paint: BEAK });
  }
  if (p.lying) m.lieOver(Math.PI / 2, H);
  return m;
}

/** A flier that stands on the ground or a perch when it rests: its wings folded in `idle`, spread as it moves. */
interface BirdLook {
  /** The light of its body, its wings, its head. */
  readonly body: number;
  readonly wing: number;
  readonly head: number;
  /** The tail's length, and the wings' span and depth, to a raven's 1. */
  readonly tail: number;
  readonly span: number;
  /** A great beak, straight or hooked. */
  readonly beak: number;
  readonly hooked?: boolean;
  readonly beakPaint?: Paint;
  readonly bodyPaint?: Paint;
  readonly headPaint?: Paint;
  readonly wingPaint?: Paint;
  readonly legPaint?: Paint;
  /** A bare head on a bent bare neck out of a ruff (the vulture's), its shoulders above it. */
  readonly bare?: Paint;
  /** A ruff of pale feathers round the neck. */
  readonly ruff?: Paint;
  /** A patch on the folded wing. */
  readonly patch?: Paint;
  /** Legs with some thickness, for one drawn large. */
  readonly stout?: true;
  /** The broad feathers at the wings' tips, spread as fingers. */
  readonly fingers?: boolean;
}

function bird(look: BirdLook, p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const air = p.walk >= 0 || st === 1 || st === 2;
  const down = p.lying || p.asleep;
  const H = down ? 2.2 : air ? 6 - (st === 1 ? 1.6 : 0) : 4.4;
  const lean = down ? 0.1 : air ? (st === 1 ? -0.35 : 0.05) : 0.65;
  const body = { tone: look.body, paint: look.bodyPaint };
  m.ell([0, 0, H], [3.3, 1.8, 1.8], { pitch: lean, ...body });
  // The tail, straight behind it, or down behind it as it stands.
  const tl = look.tail;
  m.ell([-3 - tl * 1.5, 0, H - Math.sin(lean) * (3 + tl * 1.6)], [1 + tl * 1.9, air ? 1.1 : 0.7, 0.4], { pitch: lean, tone: look.wing, paint: look.wingPaint });
  // The head, on its neck.
  let head: V3 = air || down ? [3.8, 0, H + 0.7] : [2.6, 0, H + 3.2];
  if (p.idle === 1) head = add(head, [0.4, 0.5, -0.3]);
  if (st === 0) head = add(head, [-0.8, 0, 0.8]);
  if (st === 1) head = add(head, [0.8, 0, -1.8]);
  const hr = 1.35;
  if (look.bare !== undefined && !down) {
    head = air ? add(head, [1.4, 0, -0.6]) : [5.2, 0, H + 1.8 - (p.idle === 1 ? 0.6 : 0)];
    m.limb([[2, 0, H + 1.6], air ? [3.4, 0, H + 0.8] : [3.8, 0, H + 2.8], head], 0.95, { r1: 0.9, tone: 1, paint: look.bare });
    m.ell([1.6, 0, H + 1.6], [1.5, 1.9, 1.4], { tone: 1, paint: look.ruff });
  } else {
    m.limb([[1.8, 0, H + 1.1], head], 1.4, { r1: 1.2, tone: look.ruff ? 1 : look.head, paint: look.ruff ?? look.headPaint });
  }
  m.ball(head, hr, { tone: look.head, paint: look.bare ?? look.headPaint });
  const bk = look.beak;
  m.ell(add(head, [hr + bk * 0.5, 0, -0.1]), [bk * 0.9, 0.5, 0.55], { pitch: -0.1, tone: look.beakPaint ? 1 : 0.5, paint: look.beakPaint });
  if (look.hooked === true) m.ell(add(head, [hr + bk * 1.2, 0, -0.8]), [0.45, 0.4, 0.8], { tone: look.beakPaint ? 0.8 : 0.5, paint: look.beakPaint });
  m.ball(add(head, [0.5, 1.1, 0.4]), 0.4, { glow: true, tone: down || p.hurt ? 0.3 : 0.08 });
  const wing = { tone: look.wing, paint: look.wingPaint };
  if (!air && !p.hurt && st !== 0) {
    // Folded: along the flanks, their tips crossed over the tail.
    for (const s of [1, -1]) {
      m.ell([-0.9, s * 1.5, H + 0.1], [3.9, 0.7, 1.7], { pitch: lean, ...wing });
      if (look.patch !== undefined) m.ell([0.8, s * 2.1, H + 0.9], [1.9, 0.5, 0.8], { pitch: lean, tone: 1, paint: look.patch });
      if (look.fingers === true && !down) m.ell([0.8, s * 1.7, H + 2.4], [1.7, 0.8, 1.4], { pitch: lean, ...wing });
    }
  } else {
    const beat = p.walk >= 0 ? Math.cos(2 * Math.PI * p.walk + 0.7) : st === 0 ? 1 : st === 1 ? 0.9 : 0.7;
    const w = look.span;
    // One feathered sheet from the shoulder to the tip, bowed by the beat, its trailing edge scalloped.
    const tip = 9 * w;
    const n = Math.round(tip / 0.8);
    for (const s of [1, -1]) {
      const part = m.newPart();
      const at = (t: number): V3 => [0.9 - t * t * 1.6 * w, s * (1.2 + t * tip * (1 - Math.abs(beat) * 0.18)), H + 0.9 + beat * t ** 1.4 * 3.4 * w];
      for (let k = 0; k <= n; k += 1) {
        const t = k / n;
        const chord = 2.4 * w * (1 - t * 0.45) * (k % 3 === 2 ? 0.88 : 1);
        m.ell(at(t), [chord, 0.95, 0.75], { roll: -s * beat * 0.45 * t, tone: look.wing * (k % 3 === 2 ? 0.8 : 1), paint: t < 0.45 ? look.patch ?? look.wingPaint : look.wingPaint, part });
      }
      if (look.fingers === true) for (const k of [0, 1, 2]) m.limb([add(at(1), [1 * w - k * 1.1 * w, 0, 0]), add(at(1), [0.9 * w - k * 1.4 * w, s * 1.9 * w, beat * 0.9 * w])], 0.5, { tone: look.wing * 0.6, paint: look.wingPaint });
    }
  }
  // The legs: under it on the ground, thrust out in the stoop, tucked in the air.
  if (!p.asleep) for (const s of [1, -1]) {
    if (look.stout === true) {
      const claw = { tone: 1, paint: look.legPaint };
      if (!air && !down) {
        m.ell([0.3, s * 1.1, 1.6], [0.9, 0.7, 1.7], { tone: look.wing });
        for (const d of [-0.7, 0, 0.7]) m.ell([1.4, s * 1.1 + d, 0.2], [1.1, 0.28, 0.35], claw);
      } else if (st >= 1) for (const d of [-0.5, 0.5]) m.ell([2.8, s * 1 + d, H - 2.6], [1.2, 0.3, 0.4], { pitch: -0.4, ...claw });
    } else if (st === 1 || st === 2) m.limb([[1, s * 0.7, H - 1.4], [3, s * 0.8, H - 3.4], [4, s * 0.8, H - 3.2]], 0.5, { tone: 0.45, paint: look.legPaint });
    else if (!air) m.limb([[0.1, s * 0.8, H - 1.6], [0.3, s * 0.9, down ? H - 4 : 0], [1.5, s * 0.9, down ? H - 4 : 0]], 0.5, { tone: 0.45, paint: look.legPaint });
  }
  if (p.lying) m.lieOver(Math.PI / 2, H);
  return m;
}

/** The raven: all dark, a heavy straight beak, a wedge of a tail. */
const RAVEN: BirdLook = { body: 0.62, wing: 0.5, head: 0.7, tail: 1, span: 0.72, beak: 1.7, fingers: true };
/** The magpie: black and white, its tail as long as itself. */
const MAGPIE: BirdLook = { body: 1, wing: 1, head: 1, tail: 2.2, span: 0.85, beak: 1, headPaint: JET, wingPaint: { color: 0x2c4466 }, beakPaint: JET, legPaint: JET, ruff: JET, patch: WHITE };
/** The bone vulture: hunched shoulders of pale feathers, a bare red neck and head bent out of a ruff, a hooked beak. */
const BONE_VULTURE: BirdLook = { body: 0.8, wing: 0.6, head: 1, tail: 0.6, span: 1, beak: 1.2, hooked: true, fingers: true, bare: { color: 0xd06a5a }, ruff: WHITE, beakPaint: HORN };
/** The roc: an eagle the size of a house, a pale crest and ruff, a great yellow beak and talons. */
const ROC: BirdLook = { body: 0.85, wing: 0.7, head: 1, tail: 1.3, span: 1.45, beak: 1.8, hooked: true, fingers: true, headPaint: { color: 0xf0e4c8 }, ruff: { color: 0xe0cca0 }, beakPaint: { color: 0xf0b030 }, legPaint: { color: 0xf0b030 }, stout: true };

// ---------- the crawlers ----------

/** The dune scorpion: low and long, two pincers held out before it, a jointed tail arched over its back to a dark sting. */
function scorpion(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = (p.asleep ? 1.7 : 2.7) + bob(p, 0.4);
  const T = 0.85;
  m.ell([1.6, 0, H], [3.6, 2.4, 1.4], { tone: T });
  for (let k = 0; k < 3; k += 1) m.ell([-1.4 - k * 1.7, 0, H + 0.2], [1.5, 2.3 - k * 0.35, 1.4 - k * 0.1], { tone: k % 2 === 0 ? T * 0.8 : T });
  for (const s of [0.6, -0.6]) m.ball([4.4, s, H + 1], 0.45, { glow: true, tone: 0.08 });
  // The tail: up and over; it whips forward past the head in the blow.
  const w = p.idle === 1 ? 0.6 : 0;
  let tail: V3[] = [[-5.6, 0, H + 0.6], [-8.6, 0, H + 3.4], [-8, 0, H + 7.4 + w], [-4.4, 0, H + 9.6 + w], [-1.2, 0, H + 8 + w]];
  if (st === 0) tail = [[-5.6, 0, H + 0.6], [-9, 0, H + 3], [-9.6, 0, H + 7.4], [-7.2, 0, H + 10.4], [-4, 0, H + 10]];
  if (st === 1) tail = [[-5.6, 0, H + 0.6], [-6.6, 0, H + 4.6], [-2.4, 0, H + 7.6], [3, 0, H + 6.6], [7, 0, H + 3]];
  if (p.asleep || p.lying) tail = [[-5.6, 0, H], [-8.6, 1.4, 1.4], [-9.6, 4, 1.2], [-7.4, 6.4, 1.1], [-4.6, 6.6, 1.1]];
  tail.forEach((c, k) => {
    if (k > 0) m.limb([tail[k - 1] as V3, c], 1.25, { r1: 1.15, tone: k % 2 === 0 ? T : T * 0.8 });
  });
  const tip = tail[4] as V3;
  m.ball(tip, 1.4, { tone: T });
  m.limb([add(tip, [1, 0, -0.4]), add(tip, [2, 0, -1.8])], 0.5, { tone: 1, paint: { color: 0x6a1408 } });
  // The pincers.
  for (const s of [1, -1]) {
    const reach = st === 0 ? -1 : st === 1 ? 1.4 : p.asleep ? -2 : 0;
    const open = p.idle === 1 || st === 0 ? 0.7 : 0.25;
    const hand: V3 = [7 + reach, s * 4.2, p.asleep || p.lying ? 1.4 : H + 0.8];
    m.limb([[3.8, s * 1.8, H], [5 + reach * 0.5, s * 4.6, H + 0.5], hand], 0.9, { tone: T * 0.8 });
    m.ell(add(hand, [0.8, 0, 0]), [1.9, 1.5, 1.2], { tone: 1 });
    for (const q of [1, -1]) m.ell(add(hand, [3, q * (0.5 + open), 0]), [1.4, 0.45, 0.6], { yaw: -q * 0.25, tone: q > 0 ? 1 : 0.7 });
  }
  legs(m, p, [
    { hip: [3, 1.8, H], foot: [4.6, 6.4], knee: H + 1.6, stride: 1.3, lift: 1.4 },
    { hip: [1.4, 2, H], foot: [1.4, 7], knee: H + 1.8, stride: 1.3, lift: 1.4 },
    { hip: [-0.2, 2, H], foot: [-1.8, 7], knee: H + 1.8, stride: 1.3, lift: 1.4 },
    { hip: [-1.8, 1.8, H], foot: [-4.8, 6.4], knee: H + 1.6, stride: 1.3, lift: 1.4 },
  ], { tone: 0.42 });
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

/** The rust grub: a fat ringed maggot, its ends down and its middle humped as it goes, a dark head with jaws; flecks of rust. */
function grub(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const n = 6;
  const hump = p.walk >= 0 ? [0.4, 1.8, 2.8, 1.4][p.frame] as number : p.idle === 1 ? 0.7 : 0.3;
  const rear = st === 0 ? 4 : st === 1 ? 1 : p.hurt ? 2.4 : 0;
  const nodes: V3[] = [];
  for (let k = 0; k <= n; k += 1) {
    const t = k / n;
    let c: V3 = [5.6 - t * (11.4 - hump * 0.8), 0, 2.7 + Math.sin(t * Math.PI) * hump + rear * Math.max(0, 1 - t * 2.4)];
    if (p.asleep || p.lying) {
      // Curled up asleep; dead, half uncurled on its side.
      const a = t * (p.asleep ? 4.4 : 2.4);
      const R = p.asleep ? 3.7 : 5;
      c = [Math.cos(a) * R, Math.sin(a) * R - (p.asleep ? 0 : 2), 2.5];
    }
    nodes.push(c);
  }
  for (let k = n; k >= 0; k -= 1) {
    const g = [2.3, 2.8, 3, 3, 2.9, 2.4, 1.7][k] as number;
    m.ell(nodes[k] as V3, [1.5, g, g * 0.95], { tone: k % 2 === 0 ? 0.95 : 0.72 });
    if (k > 0 && k < 6) m.ball(add(nodes[k] as V3, [0.3, g * 0.55, g * 0.6]), 0.55, { tone: 1, glow: true, paint: { color: 0xf0a050 } });
  }
  const head = add(nodes[0] as V3, [p.asleep || p.lying ? 0.4 : 1.7 + (st === 1 ? 1.4 : 0), p.asleep || p.lying ? -1 : 0, -0.1]);
  m.ball(head, 1.7, { tone: 0.35 });
  const gape = st === 0 ? 0.9 : 0.4;
  for (const s of [1, -1]) m.limb([add(head, [1.2, s * 0.8, -0.3]), add(head, [2.6, s * gape, -0.8])], 0.5, { tone: 1, paint: { color: 0xe8d8b0 } });
  if (!p.asleep && !p.lying) for (const k of [1, 2, 3]) m.limb([add(nodes[k] as V3, [0, 2, -1.6]), [(nodes[k] as V3)[0] + 0.4, 2.6, 0]], 0.5, { tone: 0.35 });
  return m;
}

/** The slag crab: a craggy lump of slag on six short legs, its cracks aglow, one hammer of a claw. */
function slagCrab(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const H = (p.asleep ? 2.4 : 3.8) + bob(p, 0.4);
  const T = 0.6;
  // The shell: a heap of clinker, high in the middle.
  m.ell([0, 0, H], [5.6, 4.2, 2.6], { tone: T });
  for (const [f, s, h, r, t] of [[-2.6, 0.6, 2, 2.1, 0.9], [1, -1, 3, 2.4, 1], [3, 1, 1.6, 1.7, 0.8], [-0.6, 2, 1.6, 1.8, 1.05], [-4, -1, 0.8, 1.6, 0.8]] as const) m.ell([f, s, H + h], [r, r * 0.85, r * 0.9], { tone: T * t, yaw: f });
  m.ell([1, -1, H + 5.2], [1, 0.9, 1.2], { tone: T * 0.8 });
  // The cracks between, hot.
  const hot = p.lying ? 0.3 : p.idle === 1 ? 1 : 0.82;
  for (const pts of [[[-3.6, 3.2, H + 1.6], [-2, 3.6, H + 0.4], [-0.4, 3.9, H + 0.6]], [[1, 3.7, H + 1.2], [2.6, 3.4, H + 0.2], [4, 2.7, H + 0.7]], [[0.6, 1.6, H + 3.4], [1.8, 1.6, H + 2.4]], [[-2.4, 2.5, H + 3], [-1.4, 3, H + 2.2]]] as const) m.limb(pts, 0.5, { tone: hot, paint: { color: 0xffa030, shines: true } });
  for (const f of [1.6, -0.6]) m.ball([f, 4.6, H - 0.7], 0.55, { glow: true, tone: hot, paint: { color: 0xffe080, shines: true } });
  // A small claw, and a great one like a hammer.
  const up = st === 0 ? 5 : st === 1 ? 0 : p.hurt ? 1.6 : p.idle === 1 ? 0.5 : 0;
  const reach = st === 1 ? 2.4 : p.asleep ? -1.6 : 0;
  m.limb([[4.4, 2.4, H], [6.6, 4 + reach * 0.4, H + 0.8 + up * 0.5]], 1.1, { tone: T * 0.8 });
  m.ell([6.4, 5.6 + reach, H + 0.6 + up], [2.6, 2.4, 2.2], { tone: 0.95 });
  m.ell([6.4, 7.7 + reach, H - 0.4 + up], [1.5, 1.3, 0.7], { tone: 0.45 });
  m.limb([[-4.4, 2.4, H], [-5.4, 4.6, H - 0.2]], 0.95, { tone: T * 0.8 });
  m.ell([-5, 5.6, H - 0.2], [1.2, 1.4, 1], { tone: 0.8 });
  for (const hs of [1.4, 0, -1.4]) for (const end of [1, -1]) {
    const g = gait(p, (Math.round(hs) + (end > 0 ? 0 : 1) + 2) % 2);
    const foot: V3 = p.lying ? [end * 6, hs * 1.4, H - 4] : [end * (7.6 + g.off * 0.8), hs * 2 + 0.6, g.lift * 1.3];
    m.limb([[end * 4.6, hs, H - 0.6], [end * 6.8, hs * 1.6, p.lying ? H - 2 : H + 0.8], foot], 1, { r1: 0.7, tone: 0.42 });
  }
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

/** The cave cricket: a small humped back, hind legs that fold above it, feelers longer than itself. It goes in leaps. */
function cricket(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const jump = p.walk >= 0 ? [0, 2.6, 3.6, 1.2][p.frame] as number : st === 1 ? 2.4 : 0;
  const H = (p.asleep ? 1.7 : st === 0 ? 2 : p.hurt ? 1.8 : 2.6) + jump;
  m.ell([-1.2, 0, H + 0.2], [3.4, 1.6, 1.6], { pitch: -0.18, tone: 0.9 });
  m.ell([1.4, 0, H + 0.4], [1.6, 1.5, 1.5], { tone: 0.75 });
  m.ball([3.2, 0, H], 1.3, { tone: 1 });
  m.ball([3.9, 0.9, H + 0.4], 0.4, { glow: true, tone: 0.08 });
  // The hind legs: knees high over the back; stretched out behind in the leap.
  for (const s of [1, -1]) {
    const leap = jump > 2;
    const knee: V3 = leap ? [-5.4, s * 2.2, H + 1] : [-3.6, s * 2.6, H + (p.asleep ? 1.6 : 4.4)];
    const foot: V3 = p.lying ? [-3, s * 2.4, H - 3] : leap ? [-9, s * 2.4, H - 1] : [-7, s * 2.8, 0];
    m.limb([[-0.6, s * 1.4, H - 0.2], knee], 1, { r1: 0.6, tone: s > 0 ? 1 : 0.55 });
    m.limb([knee, foot], 0.5, { tone: s > 0 ? 0.8 : 0.4 });
    if (s > 0) for (const f of [0.6, 2.4]) m.limb([[f, 1, H - 0.8], [f + 0.6, 2.2, p.lying ? H - 3 : jump]], 0.5, { tone: 0.35 });
    // The feelers: long, out before it, waving.
    const wave = p.idle === 1 ? 1.2 : 0;
    m.limb([[4, s * 0.4, H + 0.9], [6, s * 1.4, H + 4 + wave * 0.4], [(st === 0 || p.hurt ? 5.6 : 8.4) - wave, s * 3, H + 5.6 + wave]], 0.5, { tone: s > 0 ? 1 : 0.6 });
  }
  if (p.lying) m.lieOver(Math.PI, H);
  return m;
}

// ---------- the great beasts ----------

const ICE: Paint = { color: 0xe4fbff };
const FROST: Paint = { color: 0xbcf4ff, shines: true };
const FROST_EDGE: Paint = { color: 0x70c8f4, shines: true };

/**
 * The rime wyrm: a long worm with neither legs nor wings, going in humps along the ground, its neck
 * reared high; a ridge of ice down its back and a crown of it on its head; it breathes frost.
 */
function rimeWyrm(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const T = 0.82;
  const down = p.asleep || p.lying;
  const n = 34;
  const wave = p.walk >= 0 ? 2 * Math.PI * p.walk : p.idle * 0.4;
  const nodes: V3[] = [];
  for (let k = 0; k <= n; k += 1) {
    const t = k / n;
    const g = 3.4 * Math.max(0.22, 1 - Math.max(0, t - 0.4) / 0.72);
    if (down) {
      const a = 0.4 + t * (p.asleep ? 8.4 : 4.6);
      const R = p.asleep ? 10.5 - t * 6 : 9 + t * 3;
      nodes.push([Math.cos(a) * R * 1.05, Math.sin(a) * R * 0.95, g + (p.asleep ? t * 3 : 0)]);
      continue;
    }
    // The neck, then the humps behind it.
    const neck = Math.max(0, 1 - t / 0.3);
    const lunge = st === 1 ? 5 * neck : st === 0 ? -2.6 * neck : 0;
    const f = 8 - (t < 0.3 ? -Math.sin(neck * 2.4) * 3.6 : 0) - Math.max(0, t - 0.12) * 32 + lunge;
    const h = g + 19 * neck ** 1.1 * (st === 1 ? 0.72 : 1) + Math.max(0, Math.sin((t - 0.34) * 15 - wave)) * 9 * (t > 0.3 ? 1 - t * 0.6 : 0) - (p.idle === 1 ? neck * 0.6 : 0);
    nodes.push([f, Math.sin(t * 7 + wave) * 2.2 * (1 - neck), h]);
  }
  const body = m.newPart();
  for (let k = n; k >= 0; k -= 1) {
    const t = k / n;
    const g = 3.4 * Math.max(0.22, 1 - Math.max(0, t - 0.4) / 0.72) * (t < 0.2 ? 0.78 + t : 1);
    const c = nodes[k] as V3;
    m.ball(c, g, { part: body, tone: k % 4 === 0 ? T * 0.86 : T });
    // The ridge of ice.
    if (k % 3 === 1 && t < 0.9) m.ell(add(c, [t < 0.25 ? -g * 0.8 : -0.4, 0, g * (t < 0.25 ? 0.5 : 1.05)]), [0.9, 0.5, 1.7 * (1.1 - t * 0.7)], { pitch: t < 0.25 ? 0.9 : 0.35, tone: 1, paint: ICE });
  }
  const hd = add(nodes[0] as V3, down ? [0, 1, 0.4] : [1.4, 0, 1]);
  const hp = st === 0 ? 0.35 : st === 1 ? -0.15 : -0.12;
  m.ell(hd, [3.2, 2.5, 2.2], { pitch: hp, tone: T * 1.1 });
  m.ell(add(hd, [3.2, 0, -0.4 + hp * 2]), [2.4, 1.6, 1.15], { pitch: hp, tone: T * 1.1 });
  const open = st === 1 ? 0.8 : st === 0 ? 0.3 : p.hurt ? 0.5 : 0;
  m.ell(add(hd, [2.8, 0, -1.7 - open * 1.5 + hp * 2]), [2.2, 1.4, 0.7], { pitch: hp - open * 0.5, tone: T * 0.75 });
  for (const f of [3.4, 4.6]) m.limb([add(hd, [f, 1.3, -1 + hp * 2]), add(hd, [f, 1.4, -2.8 + hp * 2])], 0.5, { tone: 1, paint: ICE });
  for (const s of [1, -1]) {
    m.ball(add(hd, [1.5, s * 1.9, 0.9]), 0.65, { glow: true, tone: down || p.hurt ? 0.35 : 1, paint: { color: 0x40d8ff, shines: true } });
    // The crown: shards standing back from the brow.
    for (const [k, len] of [[0, 4.6], [1, 3.6], [2, 2.6]] as const) m.limb([add(hd, [0.4 - k * 0.9, s * (0.7 + k * 0.6), 1.6 - k * 0.4]), add(hd, [-1.2 - k * 1.4, s * (1 + k * 1.1), 1.6 + len])], 0.95, { r1: 0.4, tone: 1, paint: ICE });
  }
  if (st === 1) for (let k = 0; k < 6; k += 1) m.ball(add(hd, [7 + k * 2.2, Math.sin(k * 2.3), -2.4 - k * 0.7]), 1.1 + k * 0.4, { glow: true, tone: 1, paint: k % 2 === 0 ? FROST : FROST_EDGE });
  if (p.lying) m.ground();
  return m;
}

const MOSS: Paint = { color: 0x5c7a34 };

/**
 * The dawn troll: a heap of boulders that walks. A small head sunk between shoulders higher than it,
 * arms to the ground, moss on its back, two eyes like embers. By day it is stone (its statue is this
 * picture at its blow).
 */
function dawnTroll(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const T = 0.85;
  const sit = p.asleep;
  const H = sit ? 6.4 : 11 + bob(p, 0.8);
  const lean = st === 1 ? 2.6 : st === 0 ? -1 : 0;
  // The legs: short pillars.
  for (const s of [1, -1]) {
    const g = gait(p, s > 0 ? 0 : 1);
    const foot: V3 = p.lying ? [0, s * 3.2, H - 10.5] : sit ? [4.6, s * 4, 1.4] : [0.4 + g.off * 2.4, s * 3.4, 1.4 + g.lift * 1.6];
    m.limb([[-0.4, s * 2.8, H - 4], foot], 2.6, { r1: 2.2, step: 0.9, tone: T * 0.8 });
    m.ell(add(foot, [1, 0, -0.4]), [2.8, 2.1, 1.2], { tone: T * 0.7 });
  }
  // The trunk and the shoulders: boulders, one on another.
  const br = p.idle === 1 ? 0.3 : 0;
  m.ell([lean * 0.3, 0, H - 1.6], [4.6, 5, 4.2], { tone: T * 0.92 });
  m.ell([lean * 0.8 - 0.4, 0, H + 3.6 + br], [4.9, 6.2, 4.4], { tone: T });
  for (const s of [1, -1]) m.ball([lean - 0.6, s * 5.8, H + 6 + br], 3.3, { tone: T * 1.05 });
  m.ell([lean - 2.6, 0, H + 7 + br], [3, 4.4, 2.8], { tone: T * 0.9 });
  for (const [f, s, h, r] of [[-3, 1.4, 9.4, 1.8], [-1, 5.8, 9, 1.7], [-1.6, -5.4, 9, 1.8], [-3.8, 3.6, 7.6, 1.3]] as const) m.ell([lean + f, s, H + h + br], [r * 1.2, r * 1.1, 0.6], { tone: 1, paint: MOSS });
  // The head: low, before the shoulders.
  const hd: V3 = [lean + 4, 0.4, H + 6 + br - (sit ? 1.4 : 0)];
  m.ell(hd, [2.7, 2.7, 2.6], { tone: T * 1.08 });
  m.ell(add(hd, [1.8, 0, 0.9]), [1.2, 2.5, 0.7], { tone: T * 1.15 });
  m.ell(add(hd, [2.4, 0, -0.6]), [1.2, 0.9, 1.1], { tone: T * 1.1 });
  m.ell(add(hd, [1.6, 0, -1.9]), [1.7, 2.1, 0.9], { tone: T * 0.75 });
  const shut = p.asleep || p.lying || p.hurt;
  for (const s of [1, -1]) {
    m.ball(add(hd, [2.6, s * 1.3, 0]), shut ? 0.4 : 0.65, { glow: true, tone: shut ? 0.3 : 1, ...(shut ? {} : { paint: { color: 0xffa020, shines: true } }) });
    m.limb([add(hd, [2.6, s * 1.2, -1.6]), add(hd, [3, s * 1.3, 0])], 0.5, { tone: 1, paint: WHITE });
  }
  // The arms: to the ground, fists like stones; the near one falls in the blow.
  for (const s of [1, -1]) {
    const g = gait(p, s > 0 ? 1 : 0);
    const sh: V3 = [lean, s * 6.6, H + 5];
    let el: V3 = [1.4 + g.off, s * 8.4, H - 1.4];
    let fist: V3 = [2.8 + g.off * 2.2, s * 7.6, 3 + g.lift];
    if (sit) [el, fist] = [[2, s * 8, H - 1], [6, s * 5.6, 3]];
    if (p.lying) [el, fist] = [[2, s * 9, H], [5, s * 9, H - 4]];
    if (p.hurt) [el, fist] = [[2, s * 10, H + 3], [4, s * 10, H + 8]];
    if (st === 0) [el, fist] = [[-0.6, s * 8.6, H + 11], [1.6, s * 5.4, H + 15]];
    if (st === 1) [el, fist] = [[6, s * 7.6, H + 4], [10.4, s * 4.4, H - 2.6]];
    if (st === 2) [el, fist] = [[5, s * 8, H + 1], [8.4, s * 6, 3]];
    m.limb([sh, el, fist], 2.2, { r1: 2, step: 0.9, tone: T * 0.95 });
    m.ell(fist, [2.8, 2.7, 2.7], { tone: T });
  }
  if (p.lying) m.lieOver(Math.PI / 2, H);
  return m;
}

const BARK: Paint = { color: 0x7a5434 };
const BARK_DARK: Paint = { color: 0x4c3220 };

/**
 * Old root: a hollow oak that has pulled up its roots and walks on them. A bent trunk with a face in
 * its hollows, two boughs for arms, its crown of leaves in its species' colour.
 */
function oldRoot(p: Pose): Model {
  const m = new Model();
  const st = p.strike;
  const sit = p.asleep;
  const sway = p.walk >= 0 ? Math.sin(2 * Math.PI * p.walk) * 0.9 : p.idle === 1 ? 0.5 : 0;
  const lean = (st === 1 ? 3.4 : st === 0 ? -1.4 : 0) + sway;
  const B = sit ? 3 : 5.6 + bob(p, 0.7);
  // The roots: six, feeling their way.
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * 2 * Math.PI + 0.5;
    const g = gait(p, k % 2);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const lift = p.lying ? 0 : g.lift * 2;
    m.limb([[c * 1.6, s * 1.6, B + 1.5], [c * 4.8 + g.off, s * 4.6, B * 0.75 + lift], [c * 7 + g.off * 2, s * 6.4, 0.9 + lift], [c * 9.2 + g.off * 2, s * 8, 0.6 + lift]], 1.6, { r1: 0.6, step: 0.6, tone: 0.85, paint: BARK });
  }
  const top: V3 = [lean, 0, B + 18];
  m.limb([[0, 0, B], [lean * 0.4 - 0.5, 0, B + 6], top], 3.6, { r1: 2.8, step: 0.9, tone: 1, paint: BARK });
  for (const [f, s] of [[-1.2, 3.2], [1.2, 3], [2.8, 1.8]] as const) m.limb([[f, s, B + 1], [f + lean * 0.4, s * 0.98, B + 5.4]], 0.5, { tone: 1, paint: BARK_DARK });
  // The face: two hollows with a light in them, a knot for a nose, a crack for a mouth.
  const fh = B + 9.4;
  const at = (s: number, h: number): V3 => [lean * 0.7 + Math.sqrt(Math.max(0, 11 - s * s)), s, fh + h];
  const shut = sit || p.lying || p.hurt;
  for (const s of [2.4, -0.4]) {
    m.ell(at(s, 0.9), [0.8, 1.1, 1.1], { tone: 1, paint: BARK_DARK });
    m.ball(add(at(s, 0.9), [0.7, 0.2, 0]), 0.6, { glow: true, tone: shut ? 0.35 : 1, paint: { color: 0xd8ff70, shines: true } });
  }
  m.ell(add(at(1, -0.6), [0.6, 0.2, 0]), [0.9, 0.7, 1.1], { tone: 1, paint: BARK });
  m.ell(at(1, -3 - (st === 1 ? 0.6 : 0)), [0.8, 1.7, st >= 0 ? 1.3 : 0.5], { tone: 1, paint: BARK_DARK });
  // The boughs.
  for (const s of [1, -1]) {
    const g = gait(p, s > 0 ? 1 : 0);
    let el: V3 = [1.6 + lean + g.off, s * 7, B + 9.4];
    let hand: V3 = [3.4 + lean + g.off * 2, s * 8.4, B + 3.6];
    if (st === 0) [el, hand] = [[-1, s * 7.4, B + 16], [1, s * 7, B + 22]];
    if (st === 1) [el, hand] = [[7, s * 6, B + 11], [12.6, s * 4, B + 4]];
    if (st === 2) [el, hand] = [[5.6, s * 7, B + 9], [9.4, s * 6, B + 1.4]];
    if (p.hurt) [el, hand] = [[1, s * 8.4, B + 13], [2.6, s * 10.4, B + 18]];
    m.limb([[lean * 0.8, s * 2.4, B + 12], el, hand], 1.6, { r1: 1, step: 0.9, tone: 0.95, paint: BARK });
    for (const [df, ds, dh] of [[2, 0.6, -2], [2.4, -0.8, -0.8], [0.4, 1.4, -2.4]] as const) m.limb([hand, add(hand, [df, s * ds, dh])], 0.5, { tone: 1, paint: BARK });
    m.ball(add(el, [-0.6, s * 0.6, 1.4]), 1.7, { tone: 0.75 });
  }
  // The crown: leaves in heaps, bare twigs above.
  for (const [f, s, h, r, t] of [[-3, -4, 1.6, 3.8, 0.62], [-3.4, 3.4, 2, 3.9, 0.75], [3, -3.4, 3, 3.6, 0.7], [0, 0, 5.6, 4.6, 0.95], [3.2, 2.8, 3, 3.3, 0.9], [-0.4, 5.6, 1.4, 2.8, 0.8]] as const) {
    const part = m.newPart();
    m.ball(add(top, [f, s, h]), r, { tone: t, part });
    for (let k = 0; k < 5; k += 1) m.ball(add(top, [f + Math.cos(k * 1.26) * r * 0.75, s + Math.sin(k * 1.26) * r * 0.75, h + ((k * 7) % 3) - 1]), r * 0.42, { tone: t * (k % 2 === 0 ? 1.08 : 0.82), part });
  }
  for (const pts of [[[-1, 0, 8], [-2.4, 0.4, 12.6], [-4.2, 0.6, 14]], [[-2, 0.2, 11.4], [-0.8, 0.8, 13.8]], [[2, 1, 8], [3.6, 1, 11.4]]] as const) m.limb(pts.map((q) => add(top, q)), 0.5, { tone: 1, paint: BARK });
  if (p.lying) m.lieOver(Math.PI / 2, B + 6);
  return m;
}

// ---------- the table ----------

/** The species drawn here, alphabetical; `size` is their row's. */
export const MONSTER_CREATURES: readonly OtherCreature[] = [
  { id: 'bone_vulture', plan: 'winged', size: 12, build: (p) => bird(BONE_VULTURE, p), scale: 0.95 },
  { id: 'cave_cricket', plan: 'crawler', size: 1, build: cricket, scale: 0.9 },
  { id: 'dawn_troll', plan: 'humanoid', size: 260, build: dawnTroll, scale: 1.7, great: true, turn: 0.75 },
  { id: 'dune_scorpion', plan: 'crawler', size: 30, build: scorpion, scale: 0.95 },
  { id: 'goose', plan: 'bird', size: 8, build: goose, scale: 0.95 },
  { id: 'hoard_drake', plan: 'serpent', size: 230, build: drake, scale: 1.45, great: true },
  { id: 'magpie', plan: 'winged', size: 3, build: (p) => bird(MAGPIE, p), scale: 0.95 },
  { id: 'old_root', plan: 'humanoid', size: 280, build: oldRoot, scale: 1.7, great: true, turn: 0.5 },
  { id: 'raven', plan: 'winged', size: 4, build: (p) => bird(RAVEN, p), scale: 0.95 },
  { id: 'rime_wyrm', plan: 'serpent', size: 200, build: rimeWyrm, scale: 1.4, great: true },
  { id: 'roc', plan: 'winged', size: 180, build: (p) => bird(ROC, p), scale: 3.2, great: true },
  { id: 'rust_grub', plan: 'crawler', size: 20, build: grub, scale: 0.95 },
  { id: 'slag_crab', plan: 'crawler', size: 35, build: slagCrab, scale: 0.95 },
];

export const MONSTER_SPRITES: readonly SpriteDef[] = MONSTER_CREATURES.map(otherSprite);

for (const def of MONSTER_SPRITES) defineSprite(def);
