/**
 * T-947: the furniture batch's art: the single-tile buildings (furniture, mechanisms and traps) and
 * their states, in the classic code-drawn style of 23 § Graphical mode (lit tops, sides at 0.8 and
 * 0.6, a one-pixel dark outline, whole pixels), in the steep basis.
 *
 * Each row of `buildings` with a one-tile footprint that is not a construction is drawn under its
 * own key, `building:<id>`, and the function tags only these rows carry are drawn as the shared
 * `building-tag:<tag>` pictures (the first row with the tag lends its drawing), so a new row with
 * one of those tags is drawn as its kind until it has art of its own.
 *
 * - **States are animations.** A building's state (the scene's `SceneBuildingState`) names the
 *   animation it is drawn in; `idle` is the state a building is built in: a door, hatch or
 *   floodgate shut, a bridge lowered, a lever off (to the left), a plate up, a trap armed, a light
 *   lit. The other states are `open`, `locked` (a door, with its bar), `raised`, `on` (a lever to
 *   the right, a plate pressed), `sprung` and `off` (a light out). A state a sprite lacks falls back
 *   to `idle` in the atlas (`jammed`, `closed`, `lowered`, `armed`).
 * - **A cage holding a creature** is drawn in three passes: `back` (the floor and the far bars),
 *   the creature, then `front` (the near bars and the roof). `idle` is the whole empty cage.
 * - **Facings.** Every drawing is made once in the thing's own frame, its front toward +u; the back
 *   drawing (facing 3) is the same thing turned a quarter, its front toward −v. A door, a floodgate
 *   and a raised bridge lie across the facing: facings 0 and 2 stand along v, 1 and 3 along u.
 * - **Tints.** Every row is neutral greys coloured by its material. What a thing carries of its own
 *   colour is painted apart from the greys (`SpriteDrawContext.paint`): the light of the hearth,
 *   the candles, the lantern and the rune circle in the glow layer, in its own colours under any
 *   material and at night; the logs, the candles' wax, the bedding, the target's painted straw and
 *   the beehive's skep and bees in the accent layer, in their own colours and lit as the tile.
 */

import { drawBox, grey, hash01, lit, litBox, mix, outline, project, shade, type Box, type Face, type Point, type Raster, type Rgb } from '../raster';
import { defineSprite, setPaint, type SpriteDef, type SpriteDrawContext, type SpritePaint } from '../registry';

// ---------- the frame ----------

/** A frame is the tile's diamond (32 × 24) with a pixel of outline round it, and `head` px above. */
const FRAME_W = 34;

function frame(head: number): Pick<SpriteDef, 'size' | 'anchor'> {
  return { size: { w: FRAME_W, h: head + 26 }, anchor: { x: FRAME_W / 2, y: head + 13 } };
}

// ---------- greys and colours ----------

/** The greys a material-tinted picture is drawn in: white takes the material's colour exactly. */
const W = grey(255);
const L = grey(216);
const M = grey(176);
const D = grey(128);
const K = grey(84);
/** A hole, a gap or a shadow: dark whatever the material. */
const X = grey(40);

/** The fixed colours of the accents and lights. */
const WOOD = 0x8a6038;
const STRAW = 0xd8b050;
const WAX = 0xece4d0;
/** Bedding: a woollen blanket, its turned-down sheet and the pillow. */
const BLANKET = 0x8a3a34;
const SHEET = 0xe8e0cc;
const FLAME_HOT = 0xfff0a0;
const FLAME = 0xffb030;
const FLAME_EDGE = 0xe04010;
const EMBER = 0x7a2a10;
const RUNE = 0x60e0ff;
const RUNE_DIM = 0x2a90b0;
/** A locked door's bar: red, darkened by the material it is drawn on. */
const LOCK_RED = 0xe03030;
/** T-1284: a door's ring pull. */
const DOOR_IRON = 0x2a2a30;
const DOOR_IRON_SHINE = 0xb0b0bc;
/** The well's water: blue, darkened by the stone. */
const WATER = 0x5a8ad0;
/** A coffin's name plate: brass, its engraved lines darker. */
const BRASS = 0xd8b048;
const BRASS_DARK = 0x8a6a28;

// ---------- the pen ----------

/** A face of the thing in its own frame: its front looks toward +u. */
type Side = 'top' | 'front' | 'right' | 'back';

/** A face shader in the thing's own frame: `a` along the face (on the sides, along +v or +u), `b` down from its top edge. */
type LocalShader = (side: Side, a: number, b: number, px: number, py: number) => number;

/**
 * Drawing in the thing's own frame. A box or a point is given with the front toward +u; on the back
 * drawing (facing 3) it is turned a quarter, so (u, v) goes to (v, 1 − u).
 */
class Pen {
  private readonly back: boolean;
  private readonly late: ((r: Raster) => void)[] = [];

  constructor(
    readonly r: Raster,
    readonly ctx: SpriteDrawContext,
  ) {
    this.back = ctx.facing === 3;
  }

  /** Whether this is the back drawing. */
  get isBack(): boolean {
    return this.back;
  }

  box(u: number, v: number, z: number, du: number, dv: number, dz: number): Box {
    return this.back ? { u: v, v: 1 - u - du, z, du: dv, dv: du, dz } : { u, v, z, du, dv, dz };
  }

  /** The screen point of a point of the thing, in whole pixels. */
  at(u: number, v: number, z: number): Point {
    const s = this.back ? project(this.ctx.origin, this.ctx.object, v, 1 - u, z) : project(this.ctx.origin, this.ctx.object, u, v, z);
    return { x: Math.round(s.x), y: Math.round(s.y) };
  }

  /** A box in one colour, its faces lit. */
  solid(u: number, v: number, z: number, du: number, dv: number, dz: number, c: Rgb): void {
    litBox(this.r, this.ctx.origin, this.ctx.object, this.box(u, v, z, du, dv, dz), c);
  }

  /** A box whose faces are coloured by a shader in the thing's own frame; the shader returns a colour before the face's light, or −1 for a hole. */
  shaded(u: number, v: number, z: number, du: number, dv: number, dz: number, shader: LocalShader): void {
    const back = this.back;
    drawBox(this.r, this.ctx.origin, this.ctx.object, this.box(u, v, z, du, dv, dz), (face: Face, a: number, b: number, px: number, py: number) => {
      let side: Side;
      let la = a;
      let lb = b;
      if (face === 'top') {
        side = 'top';
        // On the top, `a` runs along +u and `b` along +v of the thing.
        if (back) {
          la = 1 - b;
          lb = a;
        }
      } else if (face === 'u') {
        side = back ? 'right' : 'front';
        if (back) la = 1 - a;
      } else {
        side = back ? 'back' : 'right';
      }
      const c = shader(side, la, lb, px, py);
      return c < 0 ? -1 : lit(face, c);
    });
  }

  /** A post: a thin upright box centred on (u, v). */
  post(u: number, v: number, z: number, w: number, dz: number, c: Rgb): void {
    this.solid(u - w / 2, v - w / 2, z, w, w, dz, c);
  }

  /** A one-pixel line between two points of the thing; `thick` 2 doubles it to the right. */
  line(a: readonly [number, number, number], b: readonly [number, number, number], c: Rgb, thick = 1): void {
    const p = this.at(a[0], a[1], a[2]);
    const q = this.at(b[0], b[1], b[2]);
    for (let k = 0; k < thick; k += 1) this.r.line(p.x + k, p.y, q.x + k, q.y, c);
  }

  /** Draw after the outline: light, which is not outlined. */
  afterOutline(f: (r: Raster) => void): void {
    this.late.push(f);
  }

  /** Draw in a paint (an accent, a glow), then go back to the paint it was. */
  in(paint: SpritePaint, f: () => void): void {
    const was = setPaint(this.ctx, paint);
    f();
    setPaint(this.ctx, was);
  }

  finish(withOutline: boolean): void {
    if (withOutline) outline(this.r);
    for (const f of this.late) f(this.r);
  }
}

// ---------- shared pieces ----------

/** Planks along the thing's u (or v): a darker seam every `n`th of the face. */
function planks(c: Rgb, n: number, alongU: boolean): LocalShader {
  return (side, a, b) => {
    if (side !== 'top') return shade(c, 0.9);
    const t = alongU ? b : a;
    return (t * n) % 1 < 0.14 ? shade(c, 0.78) : c;
  };
}

/** A flame `size` px tall with its foot at (x, y), flickering by `frame`. */
function flame(r: Raster, x: number, y: number, size: number, frame: number, seed: number): void {
  for (let j = 0; j < size; j += 1) {
    const half = Math.round(((size - j) / size) * (size / 3));
    for (let i = -half; i <= half; i += 1) {
      if (j > 0 && Math.abs(i) === half && hash01(seed, frame, i, j) < 0.5) continue;
      const tip = j >= size - 1 - Math.round(hash01(seed, frame, j) * 1.5);
      if (tip && i !== 0) continue;
      const c = j < size / 4 && Math.abs(i) < half ? FLAME_HOT : j < (size * 2) / 3 ? FLAME : FLAME_EDGE;
      r.set(x + i + (j > size / 2 && hash01(seed, frame) < 0.5 ? (frame % 2 === 0 ? 1 : -1) : 0), y - j, c);
    }
  }
}

/** A small flame two or three pixels tall: a candle's. */
function candleFlame(r: Raster, x: number, y: number, frame: number): void {
  r.set(x, y - 1, FLAME);
  r.set(x, y - 2, frame % 2 === 0 ? FLAME_HOT : FLAME);
  if (frame % 2 === 0) r.set(x, y - 3, FLAME_EDGE);
  else r.set(x + 1, y - 2, FLAME_EDGE);
}

/** A trap's floor plate: a low square with a dark seam round its lid. */
function trapPlate(p: Pen, c: Rgb): void {
  p.shaded(0.1, 0.1, 0, 0.8, 0.8, 0.06, (side, a, b) => {
    if (side !== 'top') return shade(c, 0.85);
    const edge = a < 0.08 || a > 0.92 || b < 0.08 || b > 0.92;
    return edge ? shade(c, 0.7) : c;
  });
}

// ---------- the rows ----------

type Drawer = (p: Pen) => void;

interface Spec {
  readonly head: number;
  readonly facings: 1 | 2;
  readonly frames?: Readonly<Record<string, number>>;
  readonly tint?: 'material' | 'none';
  /** False for things that lie flat on the floor (a plate, a rune circle): no outline. */
  readonly outlined?: boolean;
}

/** The pictures of this batch by building id. */
const DRAWINGS = new Map<string, SpriteDef>();

function furniture(id: string, spec: Spec, draw: Drawer): void {
  DRAWINGS.set(id, {
    key: `building:${id}`,
    ...frame(spec.head),
    facings: spec.facings,
    frames: spec.frames ?? { idle: 1 },
    tint: spec.tint ?? 'material',
    draw(r, ctx) {
      const p = new Pen(r, ctx);
      draw(p);
      p.finish(spec.outlined ?? true);
    },
  });
}

// Beds: the head toward −u, the foot toward the viewer.

function bedding(p: Pen, z: number, foot: number): void {
  // The blanket, turned down at the head; the pillow: cloth of their own colours.
  p.in('accent', () => {
    p.shaded(0.36, 0.22, z, foot - 0.36, 0.56, 0.08, (side, a, b) => {
      if (side === 'top') return a < 0.14 ? SHEET : a < 0.2 ? shade(SHEET, 0.85) : (a * 6) % 1 < 0.12 ? shade(BLANKET, 0.7) : BLANKET;
      return b < 0.4 ? BLANKET : shade(BLANKET, 0.8);
    });
    p.solid(0.15, 0.27, z, 0.19, 0.46, 0.1, SHEET);
  });
}

furniture('bed', { head: 8, facings: 2 }, (p) => {
  for (const [lu, lv] of [[0.12, 0.2], [0.82, 0.2], [0.12, 0.74], [0.82, 0.74]] as const) p.solid(lu, lv, 0, 0.06, 0.06, 0.08, K);
  p.solid(0.1, 0.18, 0.08, 0.8, 0.64, 0.1, D);
  p.solid(0.12, 0.2, 0.18, 0.74, 0.6, 0.04, W);
  bedding(p, 0.22, 0.86);
  p.shaded(0.06, 0.16, 0, 0.08, 0.68, 0.44, (side, a, b) => (side === 'top' ? W : b < 0.15 ? W : a > 0.2 && a < 0.8 && b > 0.3 && b < 0.75 ? M : L));
  p.solid(0.86, 0.16, 0, 0.06, 0.68, 0.24, L);
});

furniture('stone_bed', { head: 8, facings: 2 }, (p) => {
  p.shaded(0.08, 0.16, 0, 0.84, 0.68, 0.22, (side, a, b) => (side === 'top' ? W : b < 0.18 ? L : (a * 3) % 1 < 0.06 ? D : M));
  bedding(p, 0.22, 0.88);
  p.shaded(0.04, 0.14, 0, 0.1, 0.72, 0.5, (side, _a, b) => (side === 'top' ? W : b < 0.2 ? L : M));
});

furniture('pallet', { head: 4, facings: 2 }, (p) => {
  p.shaded(0.12, 0.2, 0, 0.76, 0.6, 0.06, (side, a) => (side === 'top' ? ((a * 6) % 1 < 0.15 ? L : W) : M));
  // A folded blanket at the foot and a rolled pillow at the head.
  p.in('accent', () => {
    p.solid(0.62, 0.22, 0.06, 0.24, 0.56, 0.06, BLANKET);
    p.solid(0.62, 0.22, 0.12, 0.2, 0.56, 0.04, shade(BLANKET, 0.85));
    p.solid(0.14, 0.26, 0.06, 0.14, 0.48, 0.08, SHEET);
  });
});

furniture('straw_pallet', { head: 4, facings: 2 }, (p) => {
  p.shaded(0.12, 0.2, 0, 0.76, 0.6, 0.08, (side, a, b, px, py) => {
    if (side !== 'top') return hash01(px, py) < 0.4 ? D : M;
    const strand = hash01(Math.floor(b * 14), Math.floor(a * 3 + b * 5)) < 0.3;
    return strand ? L : hash01(px, py, 7) < 0.15 ? M : W;
  });
  // A bundle tied at the head.
  p.shaded(0.12, 0.22, 0.08, 0.16, 0.56, 0.06, (side, a) => (side === 'top' && Math.abs(a - 0.5) > 0.3 ? M : L));
});

furniture('table', { head: 9, facings: 1 }, (p) => {
  for (const [lu, lv] of [[0.18, 0.18], [0.74, 0.18], [0.18, 0.74], [0.74, 0.74]] as const) p.solid(lu, lv, 0, 0.08, 0.08, 0.46, M);
  p.solid(0.16, 0.16, 0.4, 0.68, 0.68, 0.04, D);
  p.shaded(0.1, 0.1, 0.44, 0.8, 0.8, 0.08, planks(W, 4, false));
});

furniture('chair', { head: 13, facings: 2 }, (p) => {
  for (const [lu, lv] of [[0.3, 0.3], [0.64, 0.3], [0.3, 0.64], [0.64, 0.64]] as const) p.solid(lu, lv, 0, 0.06, 0.06, 0.26, M);
  p.shaded(0.28, 0.28, 0.26, 0.44, 0.44, 0.06, (side) => (side === 'top' ? W : L));
  // The back: two uprights and a board between them.
  for (const lv of [0.28, 0.66]) p.solid(0.28, lv, 0.32, 0.06, 0.06, 0.5, L);
  p.shaded(0.28, 0.34, 0.5, 0.06, 0.32, 0.3, (side, _a, b) => (side === 'top' ? W : b < 0.3 ? W : L));
});

furniture('chest', { head: 6, facings: 2 }, (p) => {
  p.shaded(0.24, 0.18, 0, 0.54, 0.64, 0.28, (side, a, b) => {
    if (side === 'top') return W;
    // Bands near each end, and the lock on the front.
    if (side === 'front' && Math.abs(a - 0.5) < 0.07 && b > 0.05 && b < 0.4) return K;
    if ((side === 'front' || side === 'back') && (Math.abs(a - 0.16) < 0.05 || Math.abs(a - 0.84) < 0.05)) return M;
    return b < 0.1 ? L : W;
  });
  // The lid, a little wider, banded as the body.
  p.shaded(0.22, 0.16, 0.28, 0.58, 0.68, 0.1, (side, a, b) => {
    if (side === 'top') return Math.abs(b - 0.16) < 0.05 || Math.abs(b - 0.84) < 0.05 ? M : W;
    return Math.abs(a - 0.16) < 0.05 || Math.abs(a - 0.84) < 0.05 ? M : L;
  });
});

furniture('cabinet', { head: 17, facings: 2 }, (p) => {
  p.shaded(0.3, 0.14, 0, 0.44, 0.72, 0.96, (side, a, b) => {
    if (side === 'top') return L;
    if (side !== 'front') return b < 0.06 ? L : W;
    // Two doors, each with a panel and a knob.
    if (b < 0.06 || b > 0.94 || a < 0.05 || a > 0.95 || Math.abs(a - 0.5) < 0.025) return M;
    if ((Math.abs(a - 0.43) < 0.04 || Math.abs(a - 0.57) < 0.04) && Math.abs(b - 0.5) < 0.04) return K;
    const inA = a % 0.5;
    return inA > 0.1 && inA < 0.4 && b > 0.14 && b < 0.86 ? L : W;
  });
  p.solid(0.27, 0.11, 0.96, 0.5, 0.78, 0.06, W);
});

furniture('coffin', { head: 5, facings: 2, frames: { idle: 1, occupied: 1 } }, (p) => {
  // Long along v, the head toward −v and wider. Empty (`idle`) it stands open, its dark hollow
  // showing and no lid; holding its dead (`occupied`) its lid is shut, with a brass name plate.
  const shut = p.ctx.anim === 'occupied';
  p.shaded(0.28, 0.08, 0, 0.44, 0.84, 0.2, (side, a, b) => {
    if (side === 'top') return shut ? W : a > 0.14 && a < 0.86 && b > 0.07 && b < 0.93 ? (a < 0.3 || b < 0.14 ? K : X) : W;
    return b < 0.15 ? L : (side === 'front' && (a < 0.04 || a > 0.96)) ? D : M;
  });
  if (!shut) return;
  const cross = (a: number, b: number): boolean => (Math.abs(b - 0.5) < 0.05 && a > 0.12 && a < 0.62) || (Math.abs(a - 0.3) < 0.04 && b > 0.28 && b < 0.72);
  p.shaded(0.26, 0.06, 0.2, 0.48, 0.88, 0.08, (side, a, b) => (side === 'top' ? (cross(a, b) ? M : W) : L));
  // The name plate, toward the foot below the cross: engraved lines on brass.
  p.in('accent', () => {
    p.shaded(0.36, 0.7, 0.28, 0.28, 0.16, 0.0, (side, a, b) => (side !== 'top' ? -1 : Math.abs(a - 0.5) < 0.2 && Math.abs(b - 0.5) < 0.12 ? BRASS_DARK : BRASS));
  });
});

furniture('armor_stand', { head: 18, facings: 2 }, (p) => {
  p.solid(0.3, 0.3, 0, 0.4, 0.4, 0.06, M);
  p.post(0.5, 0.5, 0.06, 0.08, 0.86, L);
  // Shoulders: a crossbar along v, a breastplate on the front, a helm on top.
  p.solid(0.46, 0.22, 0.74, 0.08, 0.56, 0.06, L);
  p.shaded(0.52, 0.3, 0.42, 0.12, 0.4, 0.32, (side, _a, b) => (side === 'top' ? W : b < 0.2 ? W : side === 'front' && b > 0.85 ? D : L));
  p.shaded(0.42, 0.4, 0.92, 0.2, 0.2, 0.18, (side, a, b) => (side === 'front' && b > 0.4 && b < 0.55 && a > 0.2 && a < 0.8 ? X : side === 'top' ? W : L));
});

furniture('weapon_rack', { head: 17, facings: 2 }, (p) => {
  p.solid(0.4, 0.12, 0, 0.2, 0.76, 0.06, D);
  for (const lv of [0.14, 0.8]) p.solid(0.44, lv, 0.06, 0.08, 0.06, 0.84, M);
  p.solid(0.44, 0.14, 0.72, 0.08, 0.72, 0.06, L);
  p.solid(0.44, 0.14, 0.3, 0.08, 0.72, 0.04, L);
  // Hafts standing in the rack, each with its head: an axe, a spear, a hammer, a sword.
  const heads: readonly (readonly [number, number])[] = [[0.28, 1.05], [0.42, 1.25], [0.58, 1.0], [0.72, 1.08]];
  heads.forEach(([lv, top], k) => {
    p.line([0.5, lv, 0.06], [0.5, lv, top], k === 3 ? W : D);
    const t = p.at(0.5, lv, top);
    if (k === 0) p.r.rect(t.x, t.y, 3, 3, W);
    else if (k === 1) {
      p.r.set(t.x, t.y - 1, W);
      p.r.set(t.x, t.y - 2, W);
    } else if (k === 2) p.r.rect(t.x - 1, t.y, 3, 2, W);
    else p.r.rect(t.x - 1, t.y + 4, 3, 1, M);
  });
});

furniture('statue', { head: 28, facings: 2 }, (p) => {
  p.shaded(0.18, 0.18, 0, 0.64, 0.64, 0.24, (side, _a, b) => (side === 'top' ? L : b < 0.15 ? L : b > 0.85 ? D : M));
  // A dwarf in a cloak, arms folded, its face toward the front.
  p.shaded(0.32, 0.3, 0.24, 0.36, 0.4, 0.86, (side, a, b) => {
    if (side === 'top') return W;
    if (side === 'front' && b > 0.3 && b < 0.42 && a > 0.15 && a < 0.85) return L;
    if (side === 'front' && Math.abs(a - 0.5) < 0.05 && b > 0.45) return M;
    return b > 0.9 ? M : W;
  });
  p.solid(0.4, 0.26, 0.66, 0.2, 0.06, 0.36, L);
  p.solid(0.4, 0.68, 0.66, 0.2, 0.06, 0.36, L);
  p.shaded(0.38, 0.36, 1.1, 0.26, 0.28, 0.3, (side, a, b) => {
    if (side === 'top') return W;
    if (side === 'front' && b > 0.3 && b < 0.45 && (Math.abs(a - 0.3) < 0.08 || Math.abs(a - 0.7) < 0.08)) return D;
    if (side === 'front' && b > 0.55) return L;
    return W;
  });
  // The beard, down the front.
  p.solid(0.62, 0.4, 0.94, 0.06, 0.2, 0.22, L);
});

furniture('memorial_slab', { head: 14, facings: 2, frames: { idle: 1, occupied: 1 } }, (p) => {
  p.solid(0.22, 0.12, 0, 0.56, 0.76, 0.12, M);
  // An upright slab along v, its face toward the front: blank (`idle`), or carved with a name and
  // its lines (`occupied`, a slab made for a dead dwarf).
  const named = p.ctx.anim === 'occupied';
  p.shaded(0.42, 0.18, 0.12, 0.14, 0.64, 0.66, (side, a, b) => {
    if (side === 'top') return W;
    if (side === 'front' && named) {
      if (b > 0.12 && b < 0.2 && a > 0.3 && a < 0.7) return D;
      if (b > 0.3 && b < 0.9 && a > 0.15 && a < 0.85 && Math.floor(b * 14) % 2 === 0 && hash01(Math.floor(a * 9), Math.floor(b * 14)) < 0.7) return M;
    }
    return W;
  });
  p.shaded(0.42, 0.28, 0.78, 0.14, 0.44, 0.08, (side) => (side === 'top' ? W : L));
});

// Doors, gates and bridges. They lie across their facing: along v on the front drawing.

/**
 * T-1284: a door's leaf, set back in its frame and a step darker than it, as upright boards (a seam
 * every fourth of its width): no panels, which on a stone door between stone walls read as a
 * cabinet's front.
 */
function doorLeaf(p: Pen, u: number, v: number, du: number, dv: number, dz: number, locked: boolean): void {
  p.shaded(u, v, 0, du, dv, dz, (side, a, b) => {
    if (side === 'top') return L;
    if (side !== 'front' && side !== 'back') return M;
    if (locked && b > 0.42 && b < 0.54) return LOCK_RED;
    if (a < 0.05 || a > 0.95 || b < 0.04) return K;
    return (a * 4) % 1 < 0.1 ? K : D;
  });
}

/** T-1284: a shut door's ring pull on its leaf's front, in iron (an accent). */
function ringPull(p: Pen, u: number, v: number, dv: number, dz: number): void {
  p.in('accent', () => {
    const c = p.at(u, v + dv * 0.85, 0.42 * dz);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, 1], [0, 2]] as const) p.r.set(c.x + dx, c.y + dy, DOOR_IRON);
    p.r.set(c.x - 1, c.y - 1, DOOR_IRON_SHINE);
    p.r.set(c.x, c.y - 2, DOOR_IRON_SHINE);
  });
}

furniture('door', { head: 16, facings: 2, frames: { idle: 1, open: 1, locked: 1 } }, (p) => {
  // The frame's posts and lintel, then the leaf: shut in the middle, or swung back against the post.
  const open = p.ctx.anim === 'open';
  p.solid(0.4, 0.0, 0, 0.2, 0.08, 1.0, M);
  p.solid(0.4, 0.92, 0, 0.2, 0.08, 1.0, M);
  p.solid(0.4, 0.0, 1.0, 0.2, 1.0, 0.08, L);
  if (open) doorLeaf(p, 0.46, 0.1, 0.48, 0.08, 0.94, false);
  else {
    doorLeaf(p, 0.45, 0.08, 0.1, 0.84, 0.94, p.ctx.anim === 'locked');
    ringPull(p, 0.55, 0.08, 0.84, 0.94);
  }
  if (open) p.solid(0.4, 0.08, 0, 0.2, 0.84, 0.02, K);
});

furniture('hatch', { head: 13, facings: 2, frames: { idle: 1, open: 1 } }, (p) => {
  // A frame in the floor; the leaf lies in it, or stands open on its hinge with the dark hole below.
  p.solid(0.08, 0.08, 0, 0.84, 0.84, 0.04, D);
  if (p.ctx.anim === 'open') {
    p.solid(0.14, 0.14, 0, 0.72, 0.72, 0.042, X);
    p.shaded(0.06, 0.14, 0.04, 0.08, 0.72, 0.72, (side, a, b) => (side === 'top' ? L : (a * 3) % 1 < 0.08 ? M : b < 0.08 ? L : W));
    return;
  }
  p.shaded(0.14, 0.14, 0.04, 0.72, 0.72, 0.04, (side, a, b) => {
    if (side !== 'top') return M;
    if (Math.abs(a - 0.25) < 0.05 || Math.abs(a - 0.75) < 0.05) return D;
    if (Math.hypot(a - 0.7, b - 0.5) < 0.1 && Math.hypot(a - 0.7, b - 0.5) > 0.05) return K;
    return (b * 4) % 1 < 0.1 ? L : W;
  });
});

furniture('floodgate_building', { head: 18, facings: 2, frames: { idle: 1, open: 1 } }, (p) => {
  // Two posts, a beam across their tops and a gate between them, down or wound up to the beam.
  const open = p.ctx.anim === 'open';
  p.solid(0.36, 0.0, 0, 0.28, 0.12, 1.12, M);
  p.solid(0.36, 0.88, 0, 0.28, 0.12, 1.12, M);
  p.solid(0.36, 0.0, 1.12, 0.28, 1.0, 0.1, L);
  p.solid(0.44, 0.12, 0, 0.12, 0.76, 0.03, X);
  const z = open ? 0.62 : 0;
  p.shaded(0.42, 0.12, z, 0.16, 0.76, 0.5, (side, a, b) => {
    if (side === 'top') return L;
    if (b < 0.08 || b > 0.92 || a < 0.04 || a > 0.96) return D;
    return (a * 5) % 1 < 0.1 ? M : W;
  });
  // The winch's wheel on the beam.
  p.solid(0.4, 0.44, 1.22, 0.2, 0.12, 0.12, D);
});

furniture('drawbridge', { head: 18, facings: 2, frames: { idle: 1, raised: 1 } }, (p) => {
  if (p.ctx.anim === 'raised') {
    // The span stands up across the tile: a wall of planks with iron bands.
    p.shaded(0.42, 0.0, 0, 0.16, 1.0, 1.12, (side, a, b) => {
      if (side === 'top') return L;
      if (Math.abs(b - 0.2) < 0.04 || Math.abs(b - 0.75) < 0.04) return D;
      return (a * 5) % 1 < 0.08 ? M : W;
    });
    p.solid(0.4, 0.0, 0, 0.2, 1.0, 0.04, K);
    return;
  }
  // The span lies flat: planks across it, a band at each edge.
  p.shaded(0.0, 0.0, 0, 1.0, 1.0, 0.12, (side, a, b) => {
    if (side !== 'top') return (a * 5) % 1 < 0.1 ? D : M;
    if (b < 0.06 || b > 0.94) return D;
    return (a * 5) % 1 < 0.1 ? M : W;
  });
});

furniture('lever', { head: 13, facings: 2, frames: { idle: 1, on: 1 } }, (p) => {
  p.shaded(0.34, 0.34, 0, 0.32, 0.32, 0.18, (side, a) => (side === 'top' ? (Math.abs(a - 0.5) < 0.12 ? X : L) : M));
  // The handle leans to the thing's left (−v) when off and to its right when on, its knob red.
  const tip = p.ctx.anim === 'on' ? 0.78 : 0.22;
  p.line([0.5, 0.5, 0.18], [0.5, tip, 0.8], L, 2);
  const t = p.at(0.5, tip, 0.8);
  p.r.rect(t.x - 1, t.y - 2, 3, 3, LOCK_RED);
});

furniture('pressure_plate', { head: 3, facings: 1, frames: { idle: 1, on: 1 } }, (p) => {
  // A plate in a sunken frame: up, with a dark gap round it, or pressed flush.
  const up = p.ctx.anim !== 'on';
  p.solid(0.1, 0.1, 0, 0.8, 0.8, 0.03, X);
  p.shaded(0.2, 0.2, 0.02, 0.6, 0.6, up ? 0.1 : 0.015, (side, a, b) => {
    if (side !== 'top') return D;
    const c = (a < 0.1 || a > 0.9 || b < 0.1 || b > 0.9) ? L : Math.hypot(a - 0.5, b - 0.5) < 0.1 ? M : W;
    return up ? c : shade(c, 0.75);
  });
});

furniture('cage_trap', { head: 15, facings: 1, frames: { idle: 1, sprung: 1 } }, (p) => {
  trapPlate(p, D);
  // Four corner posts hold the cage up; sprung, it has dropped over the plate.
  const z = p.ctx.anim === 'sprung' ? 0.06 : 0.5;
  for (const [lu, lv] of [[0.1, 0.1], [0.84, 0.1], [0.1, 0.84]] as const) p.solid(lu, lv, 0, 0.06, 0.06, 1.06, M);
  cageBars(p, true, z, 0.44);
  cageBars(p, false, z, 0.44);
  cageRoof(p, z + 0.44);
  p.solid(0.84, 0.84, 0, 0.06, 0.06, 1.06, M);
});

furniture('spike_trap', { head: 10, facings: 1, frames: { idle: 1, sprung: 1 } }, (p) => {
  trapPlate(p, D);
  const sprung = p.ctx.anim === 'sprung';
  for (let k = 0; k < 9; k += 1) {
    const u = 0.24 + (k % 3) * 0.26;
    const v = 0.24 + Math.floor(k / 3) * 0.26;
    const s = p.at(u, v, 0.06);
    if (!sprung) {
      // Armed: the spikes' holes, a glint of each point.
      p.r.set(s.x, s.y, X);
      p.r.set(s.x + 1, s.y, X);
      p.r.set(s.x, s.y - 1, W);
      continue;
    }
    for (let j = 0; j < 8; j += 1) p.r.set(s.x, s.y - j, j >= 6 ? W : j % 3 === 0 ? D : L);
    p.r.set(s.x + 1, s.y, D);
    p.r.set(s.x + 1, s.y - 1, M);
  }
});

furniture('weapon_trap', { head: 13, facings: 2, frames: { idle: 1, sprung: 1 } }, (p) => {
  trapPlate(p, D);
  // An axle across the plate with three blades: folded flat in their slots, or swung up.
  p.solid(0.12, 0.47, 0.06, 0.76, 0.06, 0.06, K);
  const sprung = p.ctx.anim === 'sprung';
  for (const u of [0.26, 0.5, 0.74]) {
    if (sprung) {
      p.shaded(u - 0.02, 0.36, 0.1, 0.04, 0.28, 0.7, (side, a, b) => (side === 'top' ? W : b < 0.5 && (a < 0.15 || a > 0.85) ? -1 : side === 'front' ? W : L));
    } else {
      p.solid(u - 0.03, 0.2, 0.06, 0.06, 0.6, 0.02, X);
      p.solid(u - 0.02, 0.22, 0.06, 0.04, 0.56, 0.03, L);
    }
  }
});

furniture('stone_fall_trap', { head: 22, facings: 2, frames: { idle: 1, sprung: 1 } }, (p) => {
  trapPlate(p, D);
  // A frame of two posts and a beam; armed, the stone hangs from it; sprung, it lies on the plate.
  for (const lv of [0.1, 0.84]) p.solid(0.12, lv, 0, 0.06, 0.06, 1.3, M);
  p.solid(0.12, 0.1, 1.3, 0.06, 0.8, 0.06, L);
  const sprung = p.ctx.anim === 'sprung';
  const z = sprung ? 0.06 : 0.72;
  if (!sprung) p.line([0.15, 0.5, 1.3], [0.4, 0.5, z + 0.5], D);
  p.shaded(0.3, 0.3, z, 0.4, 0.4, 0.42, (side, a, b, px, py) => {
    const n = hash01(px, py, 3);
    const base = side === 'top' ? W : L;
    if ((a < 0.1 || a > 0.9) && b < 0.15) return -1;
    return n < 0.2 ? M : base;
  });
});

furniture('blast_trap', { head: 13, facings: 2, frames: { idle: 1, sprung: 1 } }, (p) => {
  if (p.ctx.anim === 'sprung') {
    // A scorched plate and the keg's broken staves.
    p.shaded(0.1, 0.1, 0, 0.8, 0.8, 0.04, (side, a, b) => (side !== 'top' ? K : Math.hypot(a - 0.5, b - 0.5) < 0.3 ? X : K));
    for (let k = 0; k < 6; k += 1) {
      const u = 0.18 + hash01(k, 1) * 0.64;
      const v = 0.18 + hash01(k, 2) * 0.64;
      p.solid(u, v, 0.04, 0.12, 0.04, 0.04, k % 2 === 0 ? M : D);
    }
    return;
  }
  trapPlate(p, D);
  // A keg standing on the plate, banded, its fuse from the bung to the trigger.
  p.shaded(0.34, 0.34, 0.06, 0.32, 0.32, 0.5, (side, a, b) => {
    if (side === 'top') return Math.hypot(a - 0.5, b - 0.5) < 0.14 ? K : (a < 0.1 || a > 0.9 || b < 0.1 || b > 0.9) ? M : L;
    if (Math.abs(b - 0.18) < 0.06 || Math.abs(b - 0.82) < 0.06) return K;
    return (a * 4) % 1 < 0.12 ? L : W;
  });
  p.line([0.5, 0.5, 0.56], [0.84, 0.18, 0.06], K);
});

furniture('chain_post', { head: 16, facings: 1 }, (p) => {
  p.solid(0.32, 0.32, 0, 0.36, 0.36, 0.08, D);
  p.post(0.5, 0.5, 0.08, 0.12, 0.9, L);
  p.solid(0.42, 0.42, 0.98, 0.16, 0.16, 0.05, W);
  // A ring near the top and the chain hanging from it in a loop on the floor.
  const ring = p.at(0.56, 0.56, 0.8);
  p.r.set(ring.x, ring.y, M);
  p.r.set(ring.x + 1, ring.y + 1, M);
  const pts: readonly (readonly [number, number, number])[] = [[0.56, 0.56, 0.8], [0.66, 0.6, 0.45], [0.76, 0.66, 0.1], [0.84, 0.5, 0.0], [0.8, 0.3, 0.0], [0.66, 0.24, 0.0]];
  for (let k = 0; k + 1 < pts.length; k += 1) {
    const a = pts[k] as readonly [number, number, number];
    const b = pts[k + 1] as readonly [number, number, number];
    const s = p.at(a[0], a[1], a[2]);
    const e = p.at(b[0], b[1], b[2]);
    const n = Math.max(Math.abs(e.x - s.x), Math.abs(e.y - s.y), 1);
    for (let i = 0; i <= n; i += 1) {
      const x = Math.round(s.x + ((e.x - s.x) * i) / n);
      const y = Math.round(s.y + ((e.y - s.y) * i) / n);
      p.r.set(x, y, (i + k) % 2 === 0 ? W : M);
    }
  }
});

/** A cage's bars from `z`, `dz` tall: those along its far edges (`back`) or its near ones. */
function cageBars(p: Pen, back: boolean, z: number, dz: number): void {
  const lo = 0.14;
  const hi = 0.86;
  const n = 3;
  for (let k = 0; k <= n; k += 1) {
    const t = lo + ((hi - lo) * k) / n;
    const far = [[lo, t], [t, lo]] as const;
    const near = [[hi, t], [t, hi]] as const;
    for (const [u, v] of back ? far : near) if (back || u === hi || v === hi) p.post(u, v, z, 0.04, dz, L);
  }
}

/** A cage's roof at `z`: a grid of bars with a ring on top. */
function cageRoof(p: Pen, z: number): void {
  p.shaded(0.1, 0.1, z, 0.8, 0.8, 0.06, (side, a, b) => (side === 'top' ? (a < 0.08 || a > 0.92 || b < 0.08 || b > 0.92 || Math.abs(a - 0.5) < 0.06 || Math.abs(b - 0.5) < 0.06 ? W : -1) : M));
  p.solid(0.44, 0.44, z + 0.06, 0.12, 0.12, 0.08, M);
}

furniture('cage_building', { head: 13, facings: 1, frames: { idle: 1, back: 1, front: 1 } }, (p) => {
  const part = p.ctx.anim;
  if (part !== 'front') {
    p.solid(0.1, 0.1, 0, 0.8, 0.8, 0.06, D);
    cageBars(p, true, 0.06, 0.72);
  }
  if (part !== 'back') {
    cageBars(p, false, 0.06, 0.72);
    cageRoof(p, 0.78);
  }
});

/** 10 § The harvest evening: a fire of whole logs on the grass, higher than a hearth's, and the baskets of the year beside it. */
furniture('harvest_fire', { head: 24, facings: 1, frames: { idle: 3 }, tint: 'none' }, (p) => {
  for (let k = 0; k < 9; k += 1) {
    const a = (k / 9) * Math.PI * 2;
    p.solid(0.45 + Math.cos(a) * 0.34, 0.45 + Math.sin(a) * 0.34, 0, 0.12, 0.12, 0.08, shade(0x8a8680, 0.85 + hash01(k, 3) * 0.3));
  }
  p.solid(0.26, 0.42, 0.02, 0.5, 0.12, 0.11, WOOD);
  p.solid(0.42, 0.26, 0.1, 0.12, 0.5, 0.11, shade(WOOD, 0.85));
  p.solid(0.32, 0.36, 0.2, 0.36, 0.1, 0.1, shade(WOOD, 1.1));
  // Two baskets, heaped.
  for (const [u, v, one, two] of [[0.76, 0.06, 0xd8782a, 0x9a4a90], [0.04, 0.78, 0x74a840, 0xe0c060]] as const) {
    p.shaded(u, v, 0, 0.22, 0.22, 0.17, (side, a, b) => (side === 'top' ? shade(WOOD, 0.6) : (Math.floor(a * 6) + Math.floor(b * 4)) % 2 === 0 ? 0xb08a50 : 0x927040));
    for (const [du, dv, c] of [[0.02, 0.02, one], [0.11, 0.03, two], [0.03, 0.11, two], [0.11, 0.11, one]] as const) p.solid(u + du, v + dv, 0.16, 0.09, 0.09, 0.08, c);
  }
  const c = p.at(0.5, 0.5, 0.28);
  const frameNo = p.ctx.frame;
  p.afterOutline((r) => {
    p.in('glow', () => {
      flame(r, c.x, c.y, 19, frameNo, 21);
      flame(r, c.x - 5, c.y + 2, 11, frameNo + 1, 23);
      flame(r, c.x + 5, c.y + 2, 12, frameNo + 2, 27);
      for (let k = 0; k < 4; k += 1) r.set(c.x + Math.round((hash01(k, frameNo, 31) - 0.5) * 12), c.y - 15 - Math.floor(hash01(k, frameNo, 33) * 8), EMBER);
    });
  });
});

furniture('hearth', { head: 14, facings: 1, frames: { idle: 3, off: 1 } }, (p) => {
  // A ring of fitted stones round a pit, two logs crossed in it, and the fire.
  p.shaded(0.04, 0.04, 0, 0.92, 0.92, 0.2, (side, a, b, px, py) => {
    if (side === 'top') {
      if (a > 0.2 && a < 0.8 && b > 0.2 && b < 0.8) return -1;
      const seam = (Math.floor(a * 5) + Math.floor(b * 5)) % 2 === 0;
      return shade(L, seam ? 1.08 : 0.94 + hash01(px, py) * 0.08);
    }
    return (a * 5) % 1 < 0.06 || Math.abs(b - 0.5) < 0.06 ? shade(L, 0.7) : L;
  });
  p.solid(0.2, 0.2, 0.02, 0.6, 0.6, 0.02, X);
  const off = p.ctx.anim === 'off';
  p.in('accent', () => {
    p.solid(0.28, 0.44, 0.04, 0.44, 0.12, 0.08, off ? 0x3a3028 : WOOD);
    p.solid(0.44, 0.28, 0.06, 0.12, 0.44, 0.08, off ? 0x2a2420 : shade(WOOD, 0.9));
  });
  const c = p.at(0.5, 0.5, 0.12);
  if (off) {
    p.in('glow', () => {
      p.r.set(c.x - 1, c.y, EMBER);
      p.r.set(c.x + 2, c.y + 1, EMBER);
    });
    return;
  }
  const frameNo = p.ctx.frame;
  p.afterOutline((r) => {
    p.in('glow', () => {
      flame(r, c.x, c.y, 11, frameNo, 5);
      flame(r, c.x - 3, c.y + 1, 6, frameNo + 1, 9);
      flame(r, c.x + 3, c.y + 1, 7, frameNo + 2, 13);
    });
  });
});

furniture('candle_stand', { head: 15, facings: 1, frames: { idle: 2, off: 1 } }, (p) => {
  // A tripod foot, a stem, a dish and three candles.
  p.solid(0.36, 0.36, 0, 0.28, 0.28, 0.05, M);
  p.post(0.5, 0.5, 0.05, 0.08, 0.66, L);
  p.solid(0.32, 0.32, 0.71, 0.36, 0.36, 0.04, W);
  const tops: Point[] = [];
  p.in('accent', () => {
    for (const [u, v] of [[0.38, 0.5], [0.5, 0.38], [0.56, 0.56]] as const) {
      p.solid(u - 0.03, v - 0.03, 0.75, 0.06, 0.06, 0.18, WAX);
      tops.push(p.at(u, v, 0.93));
    }
  });
  if (p.ctx.anim === 'off') return;
  const frameNo = p.ctx.frame;
  p.afterOutline((r) => {
    p.in('glow', () => tops.forEach((t, k) => candleFlame(r, t.x, t.y, frameNo + k)));
  });
});

furniture('lantern', { head: 15, facings: 1, frames: { idle: 2, off: 1 } }, (p) => {
  // A post with a lantern on it: a metal cage round lit panes, a cap and a ring.
  p.solid(0.38, 0.38, 0, 0.24, 0.24, 0.06, M);
  p.post(0.5, 0.5, 0.06, 0.08, 0.5, L);
  const lit_ = p.ctx.anim !== 'off';
  const pane = lit_ ? (p.ctx.frame === 0 ? 0xffd070 : 0xffc050) : 0x3a3a40;
  const frameAt = (a: number, b: number): boolean => a < 0.14 || a > 0.86 || b < 0.1 || b > 0.9;
  p.shaded(0.36, 0.36, 0.56, 0.28, 0.28, 0.3, (side, a, b) => (side === 'top' || frameAt(a, b) ? L : -1));
  // The panes, in the cage's frame: lit, they glow; out, they are dark glass.
  p.in(lit_ ? 'glow' : 'accent', () => {
    p.shaded(0.36, 0.36, 0.56, 0.28, 0.28, 0.3, (side, a, b) => {
      if (side === 'top' || frameAt(a, b)) return -1;
      return lit_ && Math.abs(a - 0.5) < 0.18 && b > 0.3 && b < 0.7 ? 0xfff0b0 : pane;
    });
  });
  p.solid(0.33, 0.33, 0.86, 0.34, 0.34, 0.05, W);
  p.post(0.5, 0.5, 0.91, 0.06, 0.08, L);
});

furniture('beehive', { head: 16, facings: 2, frames: { idle: 2 } }, (p) => {
  // A straw skep of coils on a stand of the material, its door toward the front, and a few bees.
  p.solid(0.3, 0.3, 0, 0.4, 0.4, 0.28, L);
  p.solid(0.26, 0.26, 0.28, 0.48, 0.48, 0.04, W);
  const c = p.at(0.5, 0.5, 0.32);
  p.in('accent', () => {
    for (let j = 0; j < 12; j += 1) {
      const half = Math.round(7 * Math.sqrt(1 - ((j - 1) / 12) ** 2));
      for (let i = -half; i <= half; i += 1) p.r.set(c.x + i, c.y - j, shade(STRAW, (j % 3 === 0 ? 0.78 : 1) * (i < 0 ? 1.04 : 0.86)));
    }
    if (!p.isBack) {
      const d = p.at(0.72, 0.6, 0.32);
      p.r.rect(Math.min(d.x, c.x + 3) - 1, c.y - 3, 3, 2, 0x2a2010);
    }
  });
  const frameNo = p.ctx.frame;
  p.afterOutline((r) => {
    p.in('accent', () => {
      for (let k = 0; k < 4; k += 1) {
        const x = c.x + Math.round((hash01(k, frameNo, 1) - 0.5) * 24);
        const y = c.y - 4 - Math.round(hash01(k, frameNo, 2) * 12);
        r.set(x, y, 0x201808);
        r.set(x + 1, y, 0xe8c040);
      }
    });
  });
});

furniture('drying_rack', { head: 16, facings: 2 }, (p) => {
  // Two posts and a beam along v, with hides and bundles hanging from it.
  for (const lv of [0.1, 0.84]) p.solid(0.46, lv, 0, 0.06, 0.06, 0.9, M);
  p.solid(0.45, 0.08, 0.9, 0.08, 0.84, 0.05, L);
  const hangs: readonly (readonly [number, Rgb, number])[] = [[0.2, W, 0.5], [0.36, L, 0.32], [0.52, M, 0.56], [0.68, L, 0.3]];
  for (const [lv, c, len] of hangs) p.shaded(0.47, lv, 0.9 - len, 0.04, 0.12, len, (side, a, b) => (side === 'top' ? c : b > 0.85 && (a < 0.2 || a > 0.8) ? -1 : c));
});

furniture('nest_box', { head: 7, facings: 2 }, (p) => {
  // A box with a low front, straw heaped in it and an egg.
  p.solid(0.2, 0.2, 0, 0.6, 0.6, 0.1, D);
  p.solid(0.2, 0.2, 0.1, 0.1, 0.6, 0.3, L);
  for (const lv of [0.2, 0.72]) p.solid(0.3, lv, 0.1, 0.5, 0.08, 0.22, L);
  p.solid(0.74, 0.28, 0.1, 0.06, 0.44, 0.1, L);
  p.shaded(0.3, 0.28, 0.1, 0.44, 0.44, 0.1, (side, _a, _b, px, py) => (side === 'top' ? (hash01(px, py) < 0.3 ? M : W) : M));
  p.solid(0.5, 0.44, 0.2, 0.1, 0.1, 0.08, W);
});

furniture('archery_target', { head: 18, facings: 2 }, (p) => {
  // Two legs of the material and a straw boss painted with rings, its face toward the front.
  for (const lv of [0.26, 0.68]) p.solid(0.52, lv, 0, 0.06, 0.06, 0.8, L);
  p.solid(0.4, 0.46, 0, 0.06, 0.06, 0.66, M);
  p.in('accent', () => {
    p.shaded(0.46, 0.18, 0.3, 0.1, 0.64, 0.78, (side, a, b) => {
      const d = Math.hypot((a - 0.5) * 1.1, b - 0.5);
      if (d > 0.5) return -1;
      if (side !== 'front') return shade(STRAW, 0.85);
      return d < 0.11 ? 0xd03030 : d < 0.24 ? 0xf0f0e8 : d < 0.37 ? 0xd03030 : STRAW;
    });
  });
});

furniture('rune_circle', { head: 8, facings: 1, frames: { idle: 2 }, outlined: true }, (p) => {
  // Four standing stones of the material round a ring of runes cut in the floor, glowing.
  const bright = p.ctx.frame === 0;
  p.in('glow', () => {
    p.shaded(0.06, 0.06, 0, 0.88, 0.88, 0.01, (_side, a, b) => {
      const d = Math.hypot(a - 0.5, b - 0.5);
      if (d > 0.34 && d < 0.42) {
        const mark = Math.floor((Math.atan2(b - 0.5, a - 0.5) + Math.PI) * 4) % 3;
        return mark === 0 ? (bright ? 0xc0f8ff : RUNE) : mark === 1 ? RUNE : RUNE_DIM;
      }
      if (d < 0.08) return bright ? 0xe0fcff : RUNE;
      return -1;
    });
  });
  for (const [u, v] of [[0.06, 0.45], [0.84, 0.45], [0.45, 0.06], [0.45, 0.84]] as const) p.solid(u, v, 0, 0.1, 0.1, 0.42, L);
});

furniture('well', { head: 18, facings: 1 }, (p) => {
  // A round-cornered stone wall, dark water inside, two posts, a beam with a rope and a bucket, a roof.
  p.shaded(0.12, 0.12, 0, 0.76, 0.76, 0.32, (side, a, b) => {
    if (side === 'top') return a > 0.16 && a < 0.84 && b > 0.16 && b < 0.84 ? -1 : (Math.floor(a * 4) + Math.floor(b * 4)) % 2 === 0 ? W : L;
    return (Math.floor(a * 4) + (b < 0.5 ? 0 : 1)) % 2 === 0 ? (Math.abs(b - 0.5) < 0.06 ? D : W) : (Math.abs(b - 0.5) < 0.06 ? D : L);
  });
  p.solid(0.24, 0.24, 0.12, 0.52, 0.52, 0.0, mix(X, WATER, 0.5));
  for (const lv of [0.14, 0.8]) p.solid(0.46, lv, 0.32, 0.06, 0.06, 0.62, M);
  p.solid(0.47, 0.14, 0.8, 0.04, 0.72, 0.04, L);
  p.line([0.49, 0.5, 0.8], [0.49, 0.5, 0.5], D);
  p.solid(0.45, 0.46, 0.38, 0.08, 0.08, 0.12, M);
  p.shaded(0.08, 0.06, 0.94, 0.84, 0.88, 0.08, (side, a) => (side === 'top' ? ((a * 6) % 1 < 0.15 ? L : W) : M));
});

// ---------- registration ----------

/**
 * The function tags only these rows carry, with the row whose drawing is the tag's shared picture.
 * `fire`, `rack`, `container` and `blocks_fluid` are left out: workshops carry them too.
 */
const TAG_PICTURES: Readonly<Record<string, string>> = Object.freeze({
  archery_target: 'archery_target',
  bridge: 'drawbridge',
  cage: 'cage_building',
  chain: 'chain_post',
  coffin: 'coffin',
  door: 'door',
  eat_at: 'table',
  floodgate: 'floodgate_building',
  hatch: 'hatch',
  hearth: 'hearth',
  hive: 'beehive',
  lever: 'lever',
  light: 'candle_stand',
  memorial: 'memorial_slab',
  nest_box: 'nest_box',
  plate: 'pressure_plate',
  rune_circle: 'rune_circle',
  sit: 'chair',
  sleep: 'bed',
  store: 'chest',
  'trap:blast': 'blast_trap',
  'trap:cage': 'cage_trap',
  'trap:spike': 'spike_trap',
  'trap:stone_fall': 'stone_fall_trap',
  'trap:weapon': 'weapon_trap',
  well: 'well',
});

/** The building ids this batch draws, in the order they are registered. */
export const FURNITURE_IDS: readonly string[] = Object.freeze(Array.from(DRAWINGS.keys()).sort());

/** The shared tag keys this batch draws, with the row each borrows its drawing from. */
export const FURNITURE_TAGS: Readonly<Record<string, string>> = TAG_PICTURES;

for (const id of FURNITURE_IDS) defineSprite(DRAWINGS.get(id) as SpriteDef);
for (const [tag, id] of Object.entries(TAG_PICTURES)) {
  const def = DRAWINGS.get(id);
  if (def === undefined) throw new Error(`furniture art: the tag ${tag} borrows ${id}, which has no drawing`);
  defineSprite({ ...def, key: `building-tag:${tag}` });
}

/** T-1823, MOCK-UP, NOT FOR MASTER. */
export { Pen as MockPen, planks as mockPlanks };
