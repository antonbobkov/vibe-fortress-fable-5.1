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
import { add, Model, type OtherCreature, otherSprite, type Paint, type Pose, type V3 } from './creatures-other';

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

// ---------- the table ----------

/** The species drawn here, alphabetical; `size` is their row's. */
export const MONSTER_CREATURES: readonly OtherCreature[] = [
  { id: 'hoard_drake', plan: 'serpent', size: 230, build: drake, scale: 1.45, great: true },
];

export const MONSTER_SPRITES: readonly SpriteDef[] = MONSTER_CREATURES.map(otherSprite);

for (const def of MONSTER_SPRITES) defineSprite(def);
