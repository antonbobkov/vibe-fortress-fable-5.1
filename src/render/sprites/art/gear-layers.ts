/**
 * T-953: the armour, clothing and weapons drawn on a dwarf, and the ammunition in flight (23 §
 * Graphical mode › Creatures, Projectiles and effects, The sprite atlas;
 * `01-architecture/graphical-mode.md` § The sprite atlas).
 *
 * Every piece a dwarf wears or holds is a layer the creatures layer stacks over the dwarf body of
 * `creatures-humanoid.ts`, at the same anchor: `gear:<item id>`, one per row of the weapons and
 * armour tables and of the clothing items. A layer is drawn in every frame of the adult body (idle
 * 2, walk 4, attack 3, hurt 1, lying 1, asleep 1, work 3) in its two drawn facings, placed by
 * {@link humanoidPose}, so it follows the arms, the legs and the weapon's swing; a lying frame is
 * the standing one laid down by {@link lieDown}, as the body's is, so a fallen dwarf's gear lies on
 * it and its weapon on the ground beside it. Each layer is drawn in neutral greys and coloured by
 * its item's material (`tint: 'material'`); a haft, a grip, a string or a fletching is drawn in its
 * own warm hue, so it still reads as wood or gut under the one tint of the layer.
 *
 * {@link gearStack} orders a dwarf's pieces as the body's layers are ordered: the worn pieces over
 * the clothes (clothing, then armour from the legs up, the cloak outermost), then the beard and the
 * hair, then the headgear, then the shield and the weapon.
 *
 * Classic style, all of it drawn here by code for Deepholm: whole pixels, no smoothing, a lit left
 * side and a shaded right side (1, 0.8 and 0.6 at the far edge), the weapon arm at 0.75, and a
 * one-pixel dark outline round what reaches past the body (a helm's crown, a hem, a shield, a
 * blade). What lies on the body takes the body's outline.
 */

import { type Measured, measured } from '../measured';
import { grey, OUTLINE_COLOR, type Point, Raster, type Rgb, shade, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '../raster';
import { defineSprite, SPRITES, type SpriteDef, type SpriteDrawContext } from '../registry';
import { CHISEL_ANGLE, CHISEL_REACH, DWARF_FRAME, DWARF_FRAMES, dwarfKey, dwarfStanding, HANDS_BUSY, type HumanoidGeom, humanoidPose, lieDown, type Rect } from './creatures-humanoid';

// ---------- colours ----------

/** The grey a material part is drawn in at full light: the tint colours it, a glint can go above. */
const MAT = 0.88;

/** A material part at a light level. */
function mat(l: number): Rgb {
  return grey(255 * MAT * l);
}

/** A wooden haft or stock, a leather grip, a bowstring and a fletching: their own hues under the tint. */
const WOOD: Rgb = 0x8a6a48;
const GRIP: Rgb = 0x5a3e2a;
const STRING: Rgb = 0xe0d8c8;
const FLETCH: Rgb = 0xe8e4dc;

/** The light across a piece `w` px wide: the left half lit, the right half at 0.8, its far edge at 0.6 (the body's rule). */
function sideLight(i: number, w: number): number {
  if (w <= 1) return 1;
  if (w >= 4 && i === w - 1) return 0.62;
  return i < Math.ceil(w / 2) ? 1 : 0.8;
}

/** The light of the weapon arm, which the body draws in shade. */
const WEAPON_ARM = 0.75;

// ---------- the body under the gear ----------

const ADULT = DWARF_FRAME.adult;

/**
 * The adult dwarf's body and clothes, as a mask of the frame of {@link DWARF_FRAME} (outline and
 * shadow left out), per drawn frame: a layer outlines only where it reaches past the body, and a
 * piece seen behind the body (a cloak's edge, a shield carried on the far side) is drawn only where
 * the body is not. A lying frame is masked by the standing frame it is laid down from.
 */
const MASKS = new Map<string, Uint8Array>();

function bodyMask(anim: string, frame: number, facing: 0 | 3): Uint8Array {
  // A lying body is masked by its pose as it stands, before both are laid down, drawn from the front whichever way it faced.
  const lying = anim === 'lying' || anim === 'asleep';
  const drawn = lying ? 0 : facing;
  const id = `${anim}|${frame}|${drawn}`;
  const hit = MASKS.get(id);
  if (hit !== undefined) return hit;
  const { w, h } = ADULT.size;
  const r = new Raster(w, h);
  const origin = tileOrigin(ADULT.anchor, STEEP_TILE_BASIS);
  for (const part of ['body', 'clothes'] as const) {
    const def = SPRITES.get(dwarfKey('adult', part));
    if (def === undefined) throw new Error('gear art: the dwarf body is not registered');
    if (lying) dwarfStanding(r, part, anim, frame, drawn, STEEP_TILE_BASIS);
    else def.draw(r, { facing: drawn, anim, frame, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin });
  }
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = r.get(x, y);
      if (p.a >= 1 && p.c !== OUTLINE_COLOR) m[y * w + x] = 1;
    }
  }
  MASKS.set(id, m);
  return m;
}

// ---------- a layer being drawn ----------

/** One frame of a gear layer: its pixels, which are its own, and the body it lies on. */
class Layer {
  readonly r: Raster;
  private readonly mine: Uint8Array;

  constructor(
    readonly w: number,
    readonly h: number,
    /** Whether the body covers a pixel of this raster. */
    readonly body: (x: number, y: number) => boolean,
  ) {
    this.r = new Raster(w, h);
    this.mine = new Uint8Array(w * h);
  }

  /** A pixel of the piece, over the body. */
  put(x: number, y: number, c: Rgb): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.r.set(x, y, c);
    this.mine[y * this.w + x] = 1;
  }

  /** A pixel of the piece seen behind the body: drawn only where the body is not. */
  behind(x: number, y: number, c: Rgb): void {
    if (this.body(Math.round(x), Math.round(y))) return;
    this.put(x, y, c);
  }

  has(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.mine[y * this.w + x] === 1;
  }

  /** The dark outline round the piece's pixels that lie past the body, never over the body or the piece. */
  outline(): void {
    const past = (x: number, y: number): boolean => this.has(x, y) && !this.body(x, y);
    const add: number[] = [];
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (this.has(x, y) || this.body(x, y)) continue;
        if (past(x - 1, y) || past(x + 1, y) || past(x, y - 1) || past(x, y + 1)) add.push(x, y);
      }
    }
    for (let k = 0; k < add.length; k += 2) this.r.set(add[k] as number, add[k + 1] as number, OUTLINE_COLOR);
  }
}

/** What a piece is drawn with: the frame's geometry, the animation frame and the layer. */
interface FrameKey {
  readonly anim: string;
  readonly frame: number;
}

type Draw = (L: Layer, g: HumanoidGeom, k: FrameKey) => void;

// ---------- geometry helpers ----------

/** The pixels of a one-pixel line, as the body's arms are drawn (Bresenham on rounded ends). */
function linePoints(x0: number, y0: number, x1: number, y1: number): Point[] {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const out: Point[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ x: x0, y: y0 });
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
  return out;
}

/** An arm's pixels from the shoulder to the pixel before the hand, and its light and outer side. */
interface Arm {
  readonly pts: readonly Point[];
  readonly hand: Point;
  readonly light: number;
  /** -1 for the off arm (its outer side is the screen's left), +1 for the weapon arm. */
  readonly out: -1 | 1;
}

function arms(g: HumanoidGeom): readonly [Arm, Arm] {
  const of = (s: Point, h: Point, light: number, out: -1 | 1): Arm => ({ pts: linePoints(s.x, s.y, h.x, h.y).slice(0, -1), hand: h, light, out });
  return [of(g.shoulderL, g.handL, 1, -1), of(g.shoulderR, g.handR, WEAPON_ARM, 1)];
}

/** The torso's centre column. */
function centre(t: Rect): number {
  return t.x + Math.floor(t.w / 2);
}

/** The legs with their light (the far leg in shade, as the body draws it). */
function legs(g: HumanoidGeom): readonly (readonly [Rect, number])[] {
  return [
    [g.legL, 1],
    [g.legR, 0.85],
  ];
}

// ---------- worn: the body ----------

/** Sleeves down the first `n` pixels of each arm (all of it when `n` is large). */
function sleeves(L: Layer, g: HumanoidGeom, n: number, light: (k: number, a: Arm) => number): void {
  for (const a of arms(g)) a.pts.slice(0, n).forEach((p, k) => L.put(p.x, p.y, mat(light(k, a) * a.light)));
}

/** A hem: a row just below the torso, `grow` px wider each side; `every` 2 for a ragged edge. */
function hem(L: Layer, g: HumanoidGeom, light: number, grow = 0, every = 1, dy = 0): void {
  const t = g.torso;
  const y = t.y + t.h + dy;
  for (let i = -grow; i < t.w + grow; i += 1) if ((i + grow) % every === 0) L.put(t.x + i, y, mat(light * sideLight(Math.max(0, Math.min(t.w - 1, i)), t.w)));
}

const mailShirt: Draw = (L, g) => {
  const t = g.torso;
  for (let j = 0; j < t.h; j += 1) for (let i = 0; i < t.w; i += 1) L.put(t.x + i, t.y + j, mat(sideLight(i, t.w) * ((i + j) % 2 === 0 ? 1.08 : 0.74)));
  sleeves(L, g, 3, (k) => (k % 2 === 0 ? 1.05 : 0.74));
  hem(L, g, 0.9, 0, 2);
};

const breastplate: Draw = (L, g) => {
  const t = g.torso;
  const cx = centre(t);
  for (let j = 0; j < t.h - 1; j += 1) {
    for (let i = 0; i < t.w; i += 1) {
      let l = sideLight(i, t.w);
      if (j === 0) l *= 0.9;
      if (j === t.h - 2) l *= 0.72;
      if (!g.back && t.x + i === cx && j > 0 && j < t.h - 2) l = 1.13;
      if (g.back && t.x + i === cx) l *= 0.85;
      L.put(t.x + i, t.y + j, mat(l));
    }
  }
  // Pauldrons over the shoulders, standing out past them.
  L.put(g.shoulderL.x, g.shoulderL.y, mat(1.1));
  L.put(g.shoulderL.x - 1, g.shoulderL.y, mat(0.9));
  L.put(g.shoulderR.x, g.shoulderR.y, mat(0.8));
  L.put(g.shoulderR.x + 1, g.shoulderR.y, mat(0.62));
  // Tassets over the hips.
  L.put(t.x, t.y + t.h, mat(0.8));
  L.put(t.x + t.w - 1, t.y + t.h, mat(0.6));
};

const scaleShirt: Draw = (L, g) => {
  const t = g.torso;
  const scale = (i: number, j: number): number => (j % 2 === 0 ? (i % 2 === 0 ? 1.08 : 0.86) : i % 2 === 1 ? 0.98 : 0.66);
  for (let j = 0; j < t.h; j += 1) for (let i = 0; i < t.w; i += 1) L.put(t.x + i, t.y + j, mat(sideLight(i, t.w) * scale(i, j)));
  sleeves(L, g, 2, (k) => scale(0, k));
  // A rounded edge of scales over the hips, a pixel wider.
  for (let i = -1; i <= t.w; i += 1) if ((i + 1) % 2 === 0) L.put(t.x + i, t.y + t.h, mat(0.86 * sideLight(Math.max(0, Math.min(t.w - 1, i)), t.w)));
};

const gambeson: Draw = (L, g) => {
  const t = g.torso;
  const cx = centre(t);
  for (let j = 0; j < t.h; j += 1) {
    for (let i = 0; i < t.w; i += 1) {
      let l = sideLight(i, t.w) * (j % 2 === 1 ? 0.8 : 1);
      if (t.x + i === cx && !g.back) l *= 0.85;
      L.put(t.x + i, t.y + j, mat(l));
    }
  }
  sleeves(L, g, 2, (k) => (k === 0 ? 1 : 0.82));
  hem(L, g, 0.92);
};

const jerkin: Draw = (L, g) => {
  const t = g.torso;
  const cx = centre(t);
  for (let j = 0; j < t.h - 1; j += 1) {
    for (let i = 0; i < t.w; i += 1) {
      const x = t.x + i;
      // A V at the neck shows the shirt beneath.
      if (!g.back && ((j === 0 && Math.abs(x - cx) <= 1) || (j === 1 && x === cx))) continue;
      let l = sideLight(i, t.w);
      if (!g.back && x === cx && j >= 2) l *= j % 2 === 0 ? 0.45 : 0.9;
      if (g.back && j === 0) l *= 0.85;
      L.put(x, t.y + j, mat(l));
    }
  }
  // Its own belt and buckle.
  for (let i = 0; i < t.w; i += 1) L.put(t.x + i, t.y + t.h - 1, mat(0.42 * sideLight(i, t.w)));
  if (!g.back) L.put(cx, t.y + t.h - 1, mat(1.12));
};

const runeRobe: Draw = (L, g) => {
  const t = g.torso;
  const cx = centre(t);
  for (let j = 0; j < t.h; j += 1) {
    for (let i = 0; i < t.w; i += 1) {
      let l = sideLight(i, t.w);
      if (j === t.h - 1) l *= 0.55;
      if (!g.back && t.x + i === cx && j < t.h - 1) l = j % 2 === 0 ? 1.13 : 0.7;
      L.put(t.x + i, t.y + j, mat(l));
    }
  }
  // Wide sleeves to the wrist, belled at the end.
  for (const a of arms(g)) {
    a.pts.forEach((p) => L.put(p.x, p.y, mat(a.light)));
    const last = a.pts[a.pts.length - 1];
    if (last !== undefined) L.put(last.x + a.out, last.y, mat(a.light * 0.8));
  }
  // The skirt to the shins over both legs, a pixel wider at the hem, the hem trimmed.
  const bottom = g.anchor.y - 1;
  for (let y = t.y + t.h; y <= bottom; y += 1) {
    const grow = y === bottom ? 1 : 0;
    for (let i = -grow; i < t.w + grow; i += 1) {
      const side = sideLight(Math.max(0, Math.min(t.w - 1, i)), t.w);
      const l = y === bottom ? 1.1 : !g.back && t.x + i === cx ? 0.75 : 1;
      L.put(t.x + i, y, mat(side * l * 0.95));
    }
  }
};

const tunic: Draw = (L, g) => {
  const t = g.torso;
  const cx = centre(t);
  for (let j = 0; j < t.h - 1; j += 1) for (let i = 0; i < t.w; i += 1) L.put(t.x + i, t.y + j, mat(sideLight(i, t.w) * (!g.back && j === 0 && t.x + i === cx ? 0.55 : 0.95)));
  sleeves(L, g, 99, () => 0.92);
  hem(L, g, 0.88);
};

const cloak: Draw = (L, g, k) => {
  const t = g.torso;
  const cx = centre(t);
  if (g.back) {
    // The whole back, from the shoulders to above the heels, widening below the waist; a fold of hood at the neck.
    for (let y = t.y; y < g.anchor.y; y += 1) {
      const grow = y - t.y >= 4 ? 1 : 0;
      for (let x = t.x - 1 - grow; x <= t.x + t.w + grow; x += 1) {
        const fold = (x - t.x + 9) % 3 === 2 ? 0.8 : 1;
        L.put(x, y, mat(fold * (x < cx ? 1 : 0.82) * (y === g.anchor.y - 1 ? 0.85 : 1)));
      }
    }
    for (let x = t.x + 1; x < t.x + t.w - 1; x += 1) L.put(x, t.y - 1, mat(x < cx ? 0.9 : 0.75));
    return;
  }
  // From the front: its edges hang behind the body, its mantle lies over the shoulders, a clasp at the throat.
  for (let y = t.y + 1; y < g.anchor.y; y += 1) {
    L.behind(t.x - 2, y, mat(0.8));
    L.behind(t.x + t.w + 1, y, mat(0.6));
    // Flared below the waist while it hangs; under a fallen body it lies flat, and it swings in close
    // behind a dwarf at work or in its seat.
    if (y > t.y + 3 && !g.lying && !HANDS_BUSY.has(k.anim)) {
      L.behind(t.x - 3, y, mat(0.7));
      L.behind(t.x + t.w + 2, y, mat(0.5));
    }
  }
  for (let x = t.x - 1; x <= t.x + t.w; x += 1) L.put(x, t.y, mat(x < cx ? 1 : 0.8));
  L.put(t.x - 1, t.y + 1, mat(0.9));
  L.put(t.x + t.w, t.y + 1, mat(0.7));
  L.put(cx, t.y, mat(1.13));
};

// ---------- worn: arms, legs, feet ----------

const bracers: Draw = (L, g) => {
  for (const a of arms(g)) {
    const n = a.pts.length;
    a.pts.slice(Math.max(1, n - 2)).forEach((p, k) => L.put(p.x, p.y, mat(a.light * (k === 0 ? 0.7 : 1))));
    const wrist = a.pts[n - 1];
    if (wrist !== undefined) L.put(wrist.x + a.out, wrist.y, mat(a.light * 0.85));
  }
};

const gauntlets: Draw = (L, g) => {
  for (const a of arms(g)) {
    const wrist = a.pts[a.pts.length - 1];
    if (wrist !== undefined) {
      L.put(wrist.x, wrist.y, mat(a.light * 0.9));
      L.put(wrist.x + a.out, wrist.y, mat(a.light * 0.7));
    }
    L.put(a.hand.x, a.hand.y, mat(a.light * 1.12));
    L.put(a.hand.x + a.out, a.hand.y, mat(a.light * 0.8));
  }
};

/** Over each leg, the rows from `top` to `bottom` counted from the hip (negative: from the foot). */
function legRows(L: Layer, g: HumanoidGeom, top: number, bottom: number, light: (i: number, row: number, leg: Rect) => number): void {
  for (const [leg, l] of legs(g)) {
    // A crouch's short shins keep at least one row of the leg.
    const y0 = Math.min(leg.y + leg.h - 1, leg.y + (top < 0 ? leg.h + top : top));
    const y1 = Math.max(y0, leg.y + (bottom < 0 ? leg.h + bottom : bottom));
    for (let y = y0; y <= y1; y += 1) for (let i = 0; i < leg.w; i += 1) L.put(leg.x + i, y, mat(sideLight(i, leg.w) * l * light(i, y - leg.y, leg)));
  }
}

const trousers: Draw = (L, g) => legRows(L, g, 0, -2, () => 0.9);

const leggings: Draw = (L, g) =>
  legRows(L, g, 0, -2, (i, row, leg) => {
    // Laced down the outer side.
    const outer = leg === g.legL ? i === 0 : i === leg.w - 1;
    return outer && row % 2 === 1 ? 0.62 : 0.95;
  });

const greaves: Draw = (L, g) => legRows(L, g, 1, -2, (i, row) => (row === 1 && i === 1 ? 1.13 : row === 1 ? 1 : 0.88));

const scaleSkirt: Draw = (L, g) => {
  const t = g.torso;
  const y = t.y + t.h;
  for (let i = 0; i < t.w; i += 1) L.put(t.x + i, y, mat(sideLight(i, t.w) * (i % 2 === 0 ? 1.05 : 0.8)));
  for (let i = -1; i <= t.w; i += 1) L.put(t.x + i, y + 1, mat(sideLight(Math.max(0, Math.min(t.w - 1, i)), t.w) * (i % 2 === 0 ? 0.68 : 0.95)));
};

/** Boots over the foot and the row above it, a toe forward from the front, a cuff on top. */
function boots(cuff: number, toe: number, shine: boolean): Draw {
  return (L, g) => {
    for (const [leg, l] of legs(g)) {
      const foot = leg.y + leg.h - 1;
      for (let i = 0; i < leg.w; i += 1) {
        L.put(leg.x + i, foot - 1, mat(sideLight(i, leg.w) * l * cuff));
        L.put(leg.x + i, foot, mat(sideLight(i, leg.w) * l * (shine && i === 0 ? 1.1 : 0.82)));
      }
      if (!g.back) L.put(leg.x + leg.w, foot, mat(l * toe));
    }
  };
}

// ---------- the head ----------

const helm: Draw = (L, g) => {
  const hd = g.head;
  const cx = hd.x + Math.floor(hd.w / 2);
  for (let i = 1; i < hd.w - 1; i += 1) L.put(hd.x + i, hd.y - 1, mat(i === 2 ? 1.13 : sideLight(i, hd.w)));
  const rows = g.back ? 4 : 2;
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < hd.w; i += 1) L.put(hd.x + i, hd.y + j, mat(sideLight(i, hd.w) * (j === 1 ? 0.7 : 1)));
  if (!g.back) {
    // Cheek guards and a nose guard between the eyes.
    L.put(hd.x, hd.y + 2, mat(0.85));
    L.put(hd.x + hd.w - 1, hd.y + 2, mat(0.6));
    L.put(cx + 1, hd.y + 2, mat(0.9));
  }
};

const cap: Draw = (L, g) => {
  const hd = g.head;
  for (let i = 2; i < hd.w - 2; i += 1) L.put(hd.x + i, hd.y - 1, mat(sideLight(i, hd.w)));
  for (let i = 1; i < hd.w - 1; i += 1) L.put(hd.x + i, hd.y, mat(sideLight(i, hd.w)));
  for (let i = 0; i < hd.w; i += 1) L.put(hd.x + i, hd.y + 1, mat(sideLight(i, hd.w) * 0.72));
  if (g.back) for (let i = 0; i < hd.w; i += 1) L.put(hd.x + i, hd.y + 2, mat(sideLight(i, hd.w) * 0.9));
  else {
    // Ear flaps.
    L.put(hd.x, hd.y + 2, mat(0.8));
    L.put(hd.x + hd.w - 1, hd.y + 2, mat(0.6));
  }
};

const circlet: Draw = (L, g) => {
  const hd = g.head;
  const cx = hd.x + Math.floor(hd.w / 2);
  for (let i = 0; i < hd.w; i += 1) L.put(hd.x + i, hd.y + 1, mat(sideLight(i, hd.w) * (i % 2 === 0 ? 0.95 : 0.78)));
  if (!g.back) {
    L.put(cx + 1, hd.y + 1, mat(1.15));
    L.put(cx + 1, hd.y, mat(1.05));
  }
};

// ---------- held: shields ----------

/**
 * A round shield on the off arm: its face before the body from the front, its back behind the body
 * from behind. At work or seated (both hands busy) it is slung on the back at the off shoulder: its
 * face over the back from behind, its edge past the shoulder from the front.
 */
function roundShield(rx: number, ry: number, dy: number): Draw {
  return (L, g, k) => {
    const slung = HANDS_BUSY.has(k.anim);
    const c = slung ? { x: g.shoulderL.x + 1, y: g.torso.y + ry } : { x: g.handL.x - (rx - 1), y: g.handL.y + dy };
    // The side of it seen: its face (before the body) or its back (behind it).
    const face = slung ? g.back : !g.back;
    for (let j = -ry; j <= ry - 1; j += 1) {
      for (let i = -rx; i <= rx; i += 1) {
        if ((j === -ry || j === ry - 1) && Math.abs(i) === rx) continue;
        const rim = Math.abs(i) === rx || j === -ry || j === ry - 1;
        const side = i < 0 ? 1 : i === rx ? 0.62 : 0.82;
        if (face) L.put(c.x + i, c.y + j, mat(side * (rim ? 0.78 : 1)));
        else L.behind(c.x + i, c.y + j, mat(side * (rim ? 0.75 : 0.55)));
      }
    }
    if (face) L.put(c.x, c.y - 1 + (ry > 2 ? 1 : 0), mat(1.15));
    else if (!slung) L.behind(c.x, c.y, GRIP);
  };
}

// ---------- held: weapons ----------

/** A weapon in the weapon hand, along an angle: `at(t, s)` is `t` px along it and `s` across (positive: the forward edge). */
interface Grip {
  at(t: number, s?: number): Point;
  /** A line along the weapon from `t0` to `t1`. */
  shaft(t0: number, t1: number, c: Rgb | ((t: number) => Rgb)): void;
  dot(t: number, s: number, c: Rgb): void;
  /** A line beside the shaft, `s` across, from `t0` to `t1`, kept parallel to it pixel for pixel. */
  side(t0: number, t1: number, s: number, c: Rgb): void;
}

function grip(L: Layer, h: Point, deg: number): Grip {
  const a = (deg * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const at = (t: number, s = 0): Point => ({ x: Math.round(h.x + dx * t - dy * s), y: Math.round(h.y + dy * t + dx * s) });
  // The hand's own pixel stays the fist's (the body's, or a gauntlet's): the weapon passes under it.
  const put = (p: Point, c: Rgb): void => {
    if (p.x === h.x && p.y === h.y) return;
    L.put(p.x, p.y, c);
  };
  return {
    at,
    shaft(t0, t1, c) {
      const p0 = at(t0);
      const p1 = at(t1);
      const pts = linePoints(p0.x, p0.y, p1.x, p1.y);
      pts.forEach((p, k) => put(p, typeof c === 'function' ? c(t0 + ((t1 - t0) * k) / Math.max(1, pts.length - 1)) : c));
    },
    dot(t, s, c) {
      put(at(t, s), c);
    },
    side(t0, t1, s, c) {
      // The shaft's own pixels moved a whole pixel across: along the steeper axis, so it never touches the shaft.
      const p0 = at(t0);
      const p1 = at(t1);
      const steep = Math.abs(dy) >= Math.abs(dx);
      const ox = steep ? Math.sign(-dy * s) * Math.abs(s) : 0;
      const oy = steep ? 0 : Math.sign(dx * s) * Math.abs(s);
      for (const p of linePoints(p0.x, p0.y, p1.x, p1.y)) put({ x: p.x + ox, y: p.y + oy }, c);
    },
  };
}

/** The weapon's angle in a frame: the pose's swing, or a launcher's aim. */
function angleOf(g: HumanoidGeom, k: FrameKey, aim: boolean): number {
  if (aim && k.anim === 'attack') return k.frame === 2 ? 15 : -4;
  return g.weapon;
}

/** A melee weapon drawn along the pose's swing. */
function melee(body: (w: Grip) => void): Draw {
  return (L, g, k) => body(grip(L, g.handR, angleOf(g, k, false)));
}

const sword = (len: number, edge: boolean): Draw =>
  melee((w) => {
    w.shaft(2, len, mat(1.05));
    if (edge) w.side(2, len - 1, 1, mat(0.72));
    w.dot(len + 1, 0, mat(0.85));
    for (const s of [-1, 0, 1]) w.dot(1, s, mat(s < 0 ? 0.75 : 0.6));
    w.dot(-1, 0, mat(0.8));
  });

const axe = (haft: number, great: boolean, wooden: boolean): Draw =>
  melee((w) => {
    w.shaft(-2, haft, wooden ? mat(0.8) : WOOD);
    const head = haft - 2;
    for (let t = head; t <= haft; t += 1) {
      w.dot(t, 1, mat(0.95));
      w.dot(t, 2, mat(0.85));
      if (great) {
        w.dot(t, -1, mat(1));
        w.dot(t, -2, mat(0.9));
      }
    }
    if (!wooden) {
      w.dot(head - 1, 2, mat(0.8));
      w.dot(haft + 1, 2, mat(0.8));
      w.dot(head + 1, 3, mat(1.13));
      if (great) {
        w.dot(head - 1, -2, mat(0.9));
        w.dot(haft + 1, -2, mat(0.9));
        w.dot(head + 1, -3, mat(1.08));
      } else w.dot(head + 1, -1, mat(0.75));
    }
  });

const pick: Draw = melee((w) => {
  w.shaft(-2, 7, WOOD);
  for (let s = -3; s <= 3; s += 1) w.dot(Math.abs(s) === 3 ? 7 : 8, s, mat(s < 0 ? 1.05 : 0.8));
});

const mace: Draw = melee((w) => {
  w.shaft(-1, 5, WOOD);
  for (let t = 6; t <= 8; t += 1) for (let s = -1; s <= 1; s += 1) w.dot(t, s, mat(s < 0 ? 1 : 0.78));
  // Flanges.
  w.dot(7, -2, mat(1.1));
  w.dot(7, 2, mat(0.65));
  w.dot(9, 0, mat(0.9));
});

const warhammer: Draw = melee((w) => {
  w.shaft(-2, 7, WOOD);
  for (let t = 7; t <= 8; t += 1) for (let s = -1; s <= 2; s += 1) w.dot(t, s, mat(s === 2 ? 1.12 : s < 0 ? 0.95 : 0.8));
  w.dot(7, -2, mat(0.8));
});

const maul: Draw = melee((w) => {
  w.shaft(-3, 8, WOOD);
  for (let t = 9; t <= 11; t += 1) for (let s = -2; s <= 2; s += 1) w.dot(t, s, mat((s < 0 ? 1 : s === 2 ? 0.62 : 0.82) * (t === 11 ? 1.1 : 1)));
});

const club: Draw = melee((w) => {
  w.shaft(-1, 9, mat(0.88));
  for (let t = 5; t <= 8; t += 1) {
    w.dot(t, -1, mat(1));
    w.dot(t, 1, mat(0.72));
  }
});

const spear = (haft: number, head: number): Draw =>
  melee((w) => {
    w.shaft(-haft / 2, haft, WOOD);
    for (let t = haft + 1; t <= haft + head; t += 1) w.dot(t, 0, mat(t === haft + head ? 1.13 : 1));
    w.dot(haft + 1, -1, mat(0.95));
    w.dot(haft + 1, 1, mat(0.7));
  });

const trainingSpear: Draw = melee((w) => {
  w.shaft(-5, 10, mat(0.8));
  for (let t = 11; t <= 12; t += 1) for (let s = -1; s <= 1; s += 1) w.dot(t, s, mat(s < 0 ? 1.05 : 0.85));
});

const staff: Draw = melee((w) => {
  w.shaft(-5, 10, mat(0.78));
  // An open ring at the head with a stone in it.
  for (const [t, s] of [[11, -1], [11, 1], [12, -1], [12, 1], [13, 0]] as const) w.dot(t, s, mat(s < 0 ? 1 : 0.75));
  w.dot(12, 0, mat(1.15));
});

const wand: Draw = melee((w) => {
  w.shaft(1, 5, mat(0.75));
  w.dot(6, 0, mat(1.15));
});

/** A bow upright in the weapon hand, bellied forward; drawn back on the wind-up, loosed on the blow. */
function bow(horn: boolean): Draw {
  return (L, g, k) => {
    const h = g.handR;
    const drawn = k.anim === 'attack' && k.frame === 0;
    const belly = (j: number): number => {
      const a = Math.abs(j);
      if (horn) return a <= 1 ? 1 : a <= 3 ? 2 : a === 4 ? 1 : 2;
      return a <= 2 ? 2 : a <= 4 ? 1 : 0;
    };
    for (let j = -5; j <= 5; j += 1) {
      const grip = Math.abs(j) <= 1;
      L.put(h.x + belly(j), h.y + j, grip ? GRIP : mat(j < 0 ? 1 : 0.82));
    }
    // The string from tip to tip: pulled back to the chest with an arrow on it, or straight.
    const top = { x: h.x + belly(-5), y: h.y - 5 };
    const bottom = { x: h.x + belly(5), y: h.y + 5 };
    const nock = drawn ? { x: h.x - 3, y: h.y } : { x: Math.min(top.x, bottom.x) - 1, y: h.y };
    for (const p of [...linePoints(top.x, top.y + 1, nock.x, nock.y), ...linePoints(nock.x, nock.y, bottom.x, bottom.y - 1)]) if (!(p.x === h.x && p.y === h.y)) L.put(p.x, p.y, STRING);
    if (drawn) {
      for (let x = nock.x; x <= h.x + 4; x += 1) if (x !== h.x) L.put(x, h.y, x >= h.x + 3 ? mat(1.1) : WOOD);
    }
  };
}

/** A crossbow: upright on the shoulder at rest, levelled to shoot; spanned and loaded until the blow looses it. */
const crossbow: Draw = (L, g, k) => {
  const w = grip(L, g.handR, angleOf(g, k, true));
  w.shaft(-3, 5, WOOD);
  const loaded = !(k.anim === 'attack' && k.frame >= 1);
  for (let s = -3; s <= 3; s += 1) w.dot(Math.abs(s) === 3 ? 4 : 5, s, mat(s < 0 ? 1 : 0.78));
  if (loaded) {
    for (const s of [-2, 2]) {
      const a = w.at(4, s);
      const b = w.at(1, 0);
      for (const p of linePoints(a.x, a.y, b.x, b.y)) L.put(p.x, p.y, STRING);
    }
    w.dot(2, 0, mat(0.7));
    w.dot(3, 0, mat(0.7));
    w.dot(6, 0, mat(1.1));
  } else for (const s of [-2, -1, 0, 1, 2]) w.dot(4, s, STRING);
  // The trigger under the stock.
  w.dot(-1, 1, mat(0.6));
};

/** A sling: hanging from the hand, whirled overhead on the wind-up, its cord flung out on the blow. */
const sling: Draw = (L, g, k) => {
  const h = g.handR;
  const cord = (pts: readonly Point[], pouch: readonly Point[]): void => {
    for (const p of pts) L.put(p.x, p.y, GRIP);
    pouch.forEach((p, i) => L.put(p.x, p.y, mat(i === 0 ? 1 : 0.75)));
  };
  if (k.anim === 'attack' && k.frame === 0) cord(linePoints(h.x, h.y - 1, h.x - 2, h.y - 3), [{ x: h.x - 3, y: h.y - 4 }, { x: h.x - 2, y: h.y - 4 }]);
  else if (k.anim === 'attack' && k.frame === 1) cord(linePoints(h.x + 1, h.y, h.x + 4, h.y - 1), [{ x: h.x + 5, y: h.y - 1 }]);
  else {
    const swing = k.anim === 'walk' ? (k.frame % 2 === 0 ? 1 : 0) : 0;
    cord(linePoints(h.x, h.y + 1, h.x + swing, h.y + 2), [{ x: h.x + swing, y: h.y + 3 }, { x: h.x + swing + 1, y: h.y + 3 }]);
  }
};

// ---------- the work's own tools ----------

/** A mallet's head: wood of its own, darker than the haft. */
const MALLET: Rgb = 0x6e5236;
/** A fishing line, pale. */
const LINE: Rgb = 0xd8d8d0;

/** A builder's hammer: an iron head across a short haft. */
const hammer: Draw = melee((w) => {
  w.shaft(-1, 5, WOOD);
  for (let t = 5; t <= 6; t += 1) for (let s = -1; s <= 2; s += 1) w.dot(t, s, mat(s === -1 ? 1.1 : s === 2 ? 0.7 : 0.9));
});

/** A mason's mallet in the weapon hand and a chisel held to the work in the off hand, its edge bright. */
const chisel: Draw = (L, g, k) => {
  const m = grip(L, g.handR, angleOf(g, k, false));
  m.shaft(-1, 3, WOOD);
  for (let t = 4; t <= 5; t += 1) for (let s = -1; s <= 1; s += 1) m.dot(t, s, s < 0 ? shade(MALLET, 1.15) : MALLET);
  const c = grip(L, g.handL, g.back ? CHISEL_ANGLE.back : CHISEL_ANGLE.front);
  c.shaft(1, CHISEL_REACH - 1, mat(1));
  c.dot(CHISEL_REACH, 0, mat(1.25));
};

/** A fishing rod held out over the water, its line hanging from the tip. */
const rod: Draw = (L, g, k) => {
  const r = grip(L, g.handR, angleOf(g, k, false));
  r.shaft(-1, 6, WOOD);
  r.shaft(7, 11, shade(WOOD, 0.8));
  const tip = r.at(11);
  for (let j = 1; j <= 5; j += 1) L.put(tip.x, tip.y + j, LINE);
};

// ---------- what a meal brings ----------

/** A mug of ale: its wood, and the froth on top. */
const MUG: Rgb = 0x7a5232;
const FROTH: Rgb = 0xf0e8c8;
const FROTH_SHADE: Rgb = 0xe0d4b0;
/** A bite of bread: its crust lit, its crumb shaded. */
const BREAD: readonly Rgb[] = [0xd8a060, 0xc08848, 0xb07838, 0x986430];

/** A mug at the weapon hand, three px tall with its handle; froth on top while it is held low, none tipped up at the mouth (the second frame). */
const mug: Draw = (L, g, k) => {
  const h = g.handR;
  for (let j = 0; j < 3; j += 1) for (let i = 1; i <= 2; i += 1) L.put(h.x + i, h.y - j, shade(MUG, i === 2 ? 0.8 : 1.05));
  L.put(h.x + 3, h.y - 1, shade(MUG, 0.7));
  if (k.frame % 2 === 0) {
    L.put(h.x + 1, h.y - 3, FROTH);
    L.put(h.x + 2, h.y - 3, FROTH_SHADE);
  }
};

/** A bite of bread at the weapon hand, two px square. */
const bread: Draw = (L, g) => {
  const h = g.handR;
  L.put(h.x + 1, h.y - 1, BREAD[0] as Rgb);
  L.put(h.x + 2, h.y - 1, BREAD[1] as Rgb);
  L.put(h.x + 1, h.y, BREAD[2] as Rgb);
  L.put(h.x + 2, h.y, BREAD[3] as Rgb);
};

/**
 * The tools a dwarf's work brings with it (23 § Creatures › Work poses) and what its meal puts in its
 * hand (› Need poses), which are no item it holds: `tool:<id>`, drawn only in the animations that use
 * them, in their own colours, over the dwarf's other held gear and its beard. The mug and the bread
 * are drawn at a drink and a meal standing and in the seat.
 */
const TOOLS: Readonly<Record<string, { readonly anims: readonly string[]; readonly draw: Draw }>> = {
  hammer: { anims: ['tap'], draw: hammer },
  chisel: { anims: ['tap'], draw: chisel },
  rod: { anims: ['tend'], draw: rod },
  mug: { anims: ['drink', 'sit'], draw: mug },
  bread: { anims: ['eat', 'sit'], draw: bread },
};

/** The key of a work tool's layer. */
export function toolKey(tool: string): string {
  return `tool:${tool}`;
}

/** The work tools that have a layer. */
export const TOOL_IDS: readonly string[] = Object.keys(TOOLS).sort();

// ---------- the table ----------

/** Where a layer goes in a dwarf's stack: over the clothes (`worn`), over the hair (`helm`), or last (`held`). */
export type GearGroup = 'worn' | 'helm' | 'held';

interface GearArt {
  readonly group: GearGroup;
  /** The order within the group, lowest first. */
  readonly rank: number;
  readonly draw: Draw;
}

/**
 * The worn pieces' order: clothing under armour (16's layers put clothing under padding), each
 * from the legs up (legs, feet, body, arms) so a shirt's hem and a robe's skirt lie over the leg
 * pieces and boots over the trousers, and the cloak outermost.
 */
const CLOTHING = 0;
const ARMOUR = 10;
const OUTER = 20;
const SLOT = { legs: 0, feet: 1, body: 2, arms: 3 } as const;

/** Every gear layer, by item id: the 18 armour rows, the 4 clothing items and the 20 weapons. */
const GEAR: Readonly<Record<string, GearArt>> = {
  // Clothing.
  trousers: { group: 'worn', rank: CLOTHING + SLOT.legs, draw: trousers },
  boots: { group: 'worn', rank: CLOTHING + SLOT.feet, draw: boots(0.95, 0.75, false) },
  tunic: { group: 'worn', rank: CLOTHING + SLOT.body, draw: tunic },
  cloak: { group: 'worn', rank: OUTER, draw: cloak },
  // Armour, worn.
  leggings: { group: 'worn', rank: ARMOUR + SLOT.legs, draw: leggings },
  greaves: { group: 'worn', rank: ARMOUR + SLOT.legs, draw: greaves },
  scale_skirt: { group: 'worn', rank: ARMOUR + SLOT.legs, draw: scaleSkirt },
  leather_boots: { group: 'worn', rank: ARMOUR + SLOT.feet, draw: boots(1.12, 0.8, false) },
  metal_boots: { group: 'worn', rank: ARMOUR + SLOT.feet, draw: boots(1, 1.1, true) },
  gambeson: { group: 'worn', rank: ARMOUR + SLOT.body, draw: gambeson },
  rune_robe: { group: 'worn', rank: ARMOUR + SLOT.body, draw: runeRobe },
  leather_jerkin: { group: 'worn', rank: ARMOUR + SLOT.body, draw: jerkin },
  scale_shirt: { group: 'worn', rank: ARMOUR + SLOT.body, draw: scaleShirt },
  mail_shirt: { group: 'worn', rank: ARMOUR + SLOT.body, draw: mailShirt },
  breastplate: { group: 'worn', rank: ARMOUR + SLOT.body, draw: breastplate },
  bracers: { group: 'worn', rank: ARMOUR + SLOT.arms, draw: bracers },
  gauntlets: { group: 'worn', rank: ARMOUR + SLOT.arms, draw: gauntlets },
  // Headgear, over the hair.
  cap: { group: 'helm', rank: 0, draw: cap },
  helm: { group: 'helm', rank: 0, draw: helm },
  circlet: { group: 'helm', rank: 0, draw: circlet },
  // Held: the shield on the off arm, then the weapon.
  buckler: { group: 'held', rank: 0, draw: roundShield(1, 2, -1) },
  shield: { group: 'held', rank: 0, draw: roundShield(2, 3, -1) },
  axe: { group: 'held', rank: 1, draw: axe(7, false, false) },
  great_axe: { group: 'held', rank: 1, draw: axe(10, true, false) },
  training_axe: { group: 'held', rank: 1, draw: axe(6, false, true) },
  bow: { group: 'held', rank: 1, draw: bow(false) },
  horn_bow: { group: 'held', rank: 1, draw: bow(true) },
  crossbow: { group: 'held', rank: 1, draw: crossbow },
  club: { group: 'held', rank: 1, draw: club },
  dagger: { group: 'held', rank: 1, draw: sword(3, false) },
  short_sword: { group: 'held', rank: 1, draw: sword(7, true) },
  training_sword: { group: 'held', rank: 1, draw: sword(6, false) },
  mace: { group: 'held', rank: 1, draw: mace },
  warhammer: { group: 'held', rank: 1, draw: warhammer },
  maul: { group: 'held', rank: 1, draw: maul },
  pick: { group: 'held', rank: 1, draw: pick },
  spear: { group: 'held', rank: 1, draw: spear(10, 3) },
  pike: { group: 'held', rank: 1, draw: spear(15, 3) },
  training_spear: { group: 'held', rank: 1, draw: trainingSpear },
  staff: { group: 'held', rank: 1, draw: staff },
  wand: { group: 'held', rank: 1, draw: wand },
  sling: { group: 'held', rank: 1, draw: sling },
};

/** The key of an item's gear layer. */
export function gearKey(item: string): string {
  return `gear:${item}`;
}

/** A gear layer as the creatures layer stacks it. */
export interface GearLayer {
  readonly item: string;
  readonly key: string;
  readonly group: GearGroup;
  readonly rank: number;
}

/** The items that have a gear layer, as drawn by this batch (the ammunition is not worn). */
export const GEAR_ITEMS: readonly string[] = Object.keys(GEAR).sort();

/**
 * A dwarf's worn and held items as layers, in drawing order within each group (`worn`, then
 * `helm`, then `held`), the items without a layer left out. The creatures layer draws the body and
 * the clothes, the `worn` layers, the beard and the hair, the `helm` layers, then the `held` ones.
 */
export function gearStack(items: readonly string[]): GearLayer[] {
  const group = { worn: 0, helm: 1, held: 2 } as const;
  return items
    .filter((id) => GEAR[id] !== undefined)
    .map((id) => {
      const g = GEAR[id] as GearArt;
      return { item: id, key: gearKey(id), group: g.group, rank: g.rank };
    })
    .sort((a, b) => group[a.group] - group[b.group] || a.rank - b.rank || (a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
}

// ---------- frames ----------

/** The two drawn facings of the dwarf: the front (0) and the back (3). */
const DRAWN: readonly (0 | 3)[] = [0, 3];

/** Draw one frame of a gear layer with the dwarf's anchor at `anchor` in a raster `w` x `h`. */
function gearFrame(art: GearArt, w: number, h: number, anchor: Point, anim: string, frame: number, facing: 0 | 3): Raster {
  const dx = anchor.x - ADULT.anchor.x;
  const dy = anchor.y - ADULT.anchor.y;
  const mask = bodyMask(anim, frame, facing);
  const fw = ADULT.size.w;
  const fh = ADULT.size.h;
  const body = (x: number, y: number): boolean => {
    const bx = x - dx;
    const by = y - dy;
    return bx >= 0 && by >= 0 && bx < fw && by < fh && mask[by * fw + bx] === 1;
  };
  const g0 = humanoidPose('adult', anim, frame, facing);
  const g = shift(g0, dx, dy);
  const L = new Layer(w, h, body);
  art.draw(L, g, { anim, frame });
  L.outline();
  return g.lying ? lieDown(L.r, anchor, g.standH, facing) : L.r;
}

function shiftRect(r: Rect, dx: number, dy: number): Rect {
  return { x: r.x + dx, y: r.y + dy, w: r.w, h: r.h };
}

function shiftPoint(p: Point, dx: number, dy: number): Point {
  return { x: p.x + dx, y: p.y + dy };
}

/** A frame's geometry moved by (dx, dy). */
function shift(g: HumanoidGeom, dx: number, dy: number): HumanoidGeom {
  return {
    ...g,
    anchor: shiftPoint(g.anchor, dx, dy),
    head: shiftRect(g.head, dx, dy),
    torso: shiftRect(g.torso, dx, dy),
    legL: shiftRect(g.legL, dx, dy),
    legR: shiftRect(g.legR, dx, dy),
    shoulderL: shiftPoint(g.shoulderL, dx, dy),
    shoulderR: shiftPoint(g.shoulderR, dx, dy),
    handL: shiftPoint(g.handL, dx, dy),
    handR: shiftPoint(g.handR, dx, dy),
  };
}

/** The anchor of a frame, from the draw context's tile origin and basis: the tile's top centre. */
function anchorOf(ctx: SpriteDrawContext): Point {
  return { x: Math.round(ctx.origin.x + 0.5 * (ctx.basis.ax + ctx.basis.bx)), y: Math.round(ctx.origin.y + 0.5 * (ctx.basis.ay + ctx.basis.by)) };
}

/** Room round the dwarf's frame for a long weapon, upright or laid down, when measuring. */
const PAD = 40;

/**
 * The smallest frame holding every frame of `drawFrame`, with a clear pixel round the edge, and its
 * anchor: measured by drawing every frame once on a canvas with `PAD` px round the dwarf's frame.
 */
function measure(frames: Readonly<Record<string, number>>, drawFrame: (w: number, h: number, anchor: Point, anim: string, frame: number, facing: 0 | 3) => Raster): Measured {
  const w = ADULT.size.w + 2 * PAD;
  const h = ADULT.size.h + 2 * PAD;
  const anchor = { x: ADULT.anchor.x + PAD, y: ADULT.anchor.y + PAD };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const facing of DRAWN) {
    for (const anim of Object.keys(frames)) {
      for (let fr = 0; fr < (frames[anim] as number); fr += 1) {
        const r = drawFrame(w, h, anchor, anim, fr, facing);
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            if (r.alphaAt(x, y) === 0) continue;
            if (x === 0 || y === 0 || x === w - 1 || y === h - 1) throw new Error('gear art: a frame reaches the measuring canvas edge');
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
        }
      }
    }
  }
  if (x0 === Infinity) throw new Error('gear art: a layer draws nothing');
  return { size: { w: x1 - x0 + 3, h: y1 - y0 + 3 }, anchor: { x: anchor.x - x0 + 1, y: anchor.y - y0 + 1 } };
}

function gearDef(item: string, art: GearArt): SpriteDef {
  const m = measured(gearKey(item), () => measure(DWARF_FRAMES, (w, h, a, anim, fr, facing) => gearFrame(art, w, h, a, anim, fr, facing)));
  return {
    key: gearKey(item),
    size: m.size,
    anchor: m.anchor,
    facings: 2,
    frames: DWARF_FRAMES,
    tint: 'material',
    draw(r, ctx) {
      r.draw(gearFrame(art, r.width, r.height, anchorOf(ctx), ctx.anim, ctx.frame, ctx.facing === 3 ? 3 : 0), 0, 0);
    },
  };
}

// ---------- ammunition in flight ----------

/** A work tool's or a meal's layer: the frames of its animations, in its own colours. */
function toolDef(tool: string): SpriteDef {
  const t = TOOLS[tool] as { readonly anims: readonly string[]; readonly draw: Draw };
  const art: GearArt = { group: 'held', rank: 2, draw: t.draw };
  const frames = Object.fromEntries(t.anims.map((a) => [a, DWARF_FRAMES[a] as number]));
  const m = measured(toolKey(tool), () => measure(frames, (w, h, a, anim, fr, facing) => gearFrame(art, w, h, a, anim, fr, facing)));
  return {
    key: toolKey(tool),
    size: m.size,
    anchor: m.anchor,
    facings: 2,
    frames,
    tint: 'none',
    draw(r, ctx) {
      r.draw(gearFrame(art, r.width, r.height, anchorOf(ctx), ctx.anim, ctx.frame, ctx.facing === 3 ? 3 : 0), 0, 0);
    },
  };
}

/** The ammunition drawn in flight: its one animation. */
export const AMMO_FRAMES: Readonly<Record<string, number>> = Object.freeze({ fly: 1 });

/** The ammunition rows with a picture in flight. */
export const AMMO_ITEMS: readonly string[] = ['arrow', 'bolt', 'sling_stone'];

/** How far above the tile's top centre a projectile flies: half a level of the steep basis. */
const FLIGHT_LIFT = Math.round(-STEEP_TILE_BASIS.cy / 2);

/**
 * One frame of a projectile, flying along the facing's diagonal: facing 0 toward the screen's lower
 * right (+u), facing 3 toward its upper right (−v); the atlas mirrors them to the other two. Its
 * centre is half a level above the tile's top centre.
 */
function ammoFrame(item: string, w: number, h: number, anchor: Point, facing: 0 | 3): Raster {
  const L = new Layer(w, h, () => false);
  const b = STEEP_TILE_BASIS;
  const len = Math.hypot(b.ax, b.ay);
  const dx = b.ax / len;
  const dy = (facing === 0 ? b.ay : -b.by) / len;
  const c = { x: anchor.x, y: anchor.y - FLIGHT_LIFT };
  const at = (t: number, s = 0): Point => ({ x: Math.round(c.x + dx * t - dy * s), y: Math.round(c.y + dy * t + dx * s) });
  const line = (t0: number, t1: number, col: Rgb): void => {
    const p0 = at(t0);
    const p1 = at(t1);
    for (const p of linePoints(p0.x, p0.y, p1.x, p1.y)) L.put(p.x, p.y, col);
  };
  switch (item) {
    case 'arrow':
      line(-3, 1, WOOD);
      line(2, 3, mat(1));
      L.put(at(4).x, at(4).y, mat(1.13));
      for (const s of [-1, 1]) for (const t of [-4, -3]) L.put(at(t, s).x, at(t, s).y, FLETCH);
      break;
    case 'bolt':
      // Short and stout: a square head with barbs.
      line(-2, 1, WOOD);
      line(2, 3, mat(1.1));
      for (const s of [-1, 1]) L.put(at(2, s).x, at(2, s).y, mat(s < 0 ? 0.9 : 0.7));
      for (const s of [-1, 1]) L.put(at(-3, s).x, at(-3, s).y, FLETCH);
      break;
    case 'sling_stone': {
      // A trail fading behind the stone.
      for (let t = -4; t <= -2; t += 1) L.r.set(at(t).x, at(t).y, mat(0.9), 0.15 * (t + 5));
      const p = at(0);
      L.put(p.x, p.y, mat(1.1));
      L.put(p.x + 1, p.y, mat(0.8));
      L.put(p.x, p.y + 1, mat(0.82));
      L.put(p.x + 1, p.y + 1, mat(0.6));
      // The stone stands out: outlined (the trail is not the layer's own).
      L.outline();
      break;
    }
    default:
      throw new Error(`gear art: no flight picture for ${item}`);
  }
  return L.r;
}

function ammoDef(item: string): SpriteDef {
  const m = measured(gearKey(item), () => measure(AMMO_FRAMES, (w, h, a, _anim, _fr, facing) => ammoFrame(item, w, h, a, facing)));
  return {
    key: gearKey(item),
    size: m.size,
    anchor: m.anchor,
    facings: 2,
    frames: AMMO_FRAMES,
    tint: 'material',
    draw(r, ctx) {
      r.draw(ammoFrame(item, r.width, r.height, anchorOf(ctx), ctx.facing === 3 ? 3 : 0), 0, 0);
    },
  };
}

// ---------- registration ----------

/** Every key this batch defines. */
export const GEAR_KEYS: string[] = [];

function register(def: SpriteDef): void {
  defineSprite(def);
  GEAR_KEYS.push(def.key);
}

/** The work tools' keys (`tool:<id>`), defined beside the gear but not gear: no item draws them. */
export const TOOL_KEYS: string[] = [];

for (const item of GEAR_ITEMS) register(gearDef(item, GEAR[item] as GearArt));
for (const item of AMMO_ITEMS) register(ammoDef(item));
for (const tool of TOOL_IDS) {
  const def = toolDef(tool);
  defineSprite(def);
  TOOL_KEYS.push(def.key);
}

