/**
 * The base tile art of the graphical map (23 § Graphical mode › Terrain pictures, The cut).
 *
 * Every picture here is drawn once at startup in neutral greys and coloured by its material at
 * draw time (`tint: 'material'`; 23 § Graphical mode › Materials), lit as the projection lights a
 * box: the top at full light, the +v face at 0.8, the +u face at 0.6. The brightest pixel of a
 * material is white, so nothing is brighter than the material's colour.
 *
 * Keys and what the iso terrain layer asks of them:
 *
 * - blocks (`tile:wall/<finish>`, `tile:fortification/rough`, `tile:undiscovered/rough`): the
 *   animations `top`, `u` and `v` each draw one face of the unit block, so the layer draws only the
 *   faces the cut shows; an animation's frames are the texture's variants, picked by tile hash;
 * - the cut (`tile:cut/section`): the top of a block cut at the view's level, white hatched, which
 *   the layer tints with the cut's colour leaning toward the material's;
 * - floors (`tile:floor/<finish or surface>`): the floor diamond, variants as frames;
 * - `tile:ramp/rough`: the animations `pu`, `pv`, `mu`, `mv`, a slope rising toward +u, +v, −u
 *   or −v of the view; `tile:stair/up`, `tile:stair/down`, `tile:stair/updown`; `tile:boulder/rough`;
 *   `tile:flowers/small`, a few flowers over grass in their colour.
 *
 * A key the layer tries before these (a floor of snow, a wall of ore) shows as soon as an art
 * batch defines it; until then the layer draws the base picture in that surface's colour.
 */

import { CUT_HATCH, drawBox, type Face, FACE_LIGHT, grey, hash01, outline, type Raster } from '../raster';
import { defineSprite, type SpriteDrawContext } from '../registry';

/** A block's frame: the floor diamond and one level of height; the anchor is the floor diamond's top centre. */
const BLOCK_SIZE = { w: 32, h: 34 } as const;
const BLOCK_ANCHOR = { x: 16, y: 22 } as const;
/** A floor's frame: the diamond alone. */
const FLOOR_SIZE = { w: 32, h: 24 } as const;
const FLOOR_ANCHOR = { x: 16, y: 12 } as const;
/** A boulder's frame, with a pixel round it for its outline. */
const BOULDER_SIZE = { w: 34, h: 36 } as const;
const BOULDER_ANCHOR = { x: 17, y: 23 } as const;

/** The light a textured surface is drawn at before its grain: below white, so the grain can lift it. */
const BASE = 0.84;

/** The texture variants of a rough wall, a rough floor and grass. */
const VARIANTS = 3;

const UNIT = { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 1 } as const;

/** A grey at light `f` (1 is white), clamped. */
const lv = (f: number): number => grey(Math.max(0, Math.min(255, Math.round(255 * f))));

const onlyFace = (face: Face): Readonly<Record<Face, boolean>> => ({ top: face === 'top', u: face === 'u', v: face === 'v' });

/** A face texture: the light (before the face's own light) of a face pixel. */
type Texture = (face: Face, a: number, b: number, px: number, py: number, variant: number) => number;

/**
 * Broken stone: the face split into irregular stones round a few seeds, each stone its own shade,
 * the cracks between them dark, and a fine grain over all.
 */
function brokenStone(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const seeds = face === 'top' ? 7 : 5;
  const salt = face === 'top' ? 11 : face === 'u' ? 13 : 17;
  // Face space is stretched on the sides (16 px along, 10 px down): measure in pixels.
  const sx = face === 'top' ? 1 : 1.6;
  let near = Infinity;
  let second = Infinity;
  let pick = 0;
  for (let k = 0; k < seeds; k += 1) {
    const qa = hash01(variant, salt, k, 1);
    const qb = hash01(variant, salt, k, 2);
    const d = Math.hypot((a - qa) * sx, b - qb);
    if (d < near) {
      second = near;
      near = d;
      pick = k;
    } else if (d < second) second = d;
  }
  if (second - near < 0.05) return BASE * 0.62;
  const stone = 0.86 + hash01(variant, salt, pick, 3) * 0.2;
  const grain = (hash01(px, py, variant, salt) - 0.5) * 0.08;
  return BASE * (stone + grain);
}

/** A worked face: plain, with a seam every half block on the sides and faint grain. */
function smoothed(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  let f = 0.97 + (hash01(px, py, variant, 5) - 0.5) * 0.03;
  if (face !== 'top' && (a * 2) % 1 < 0.05) f *= 0.9;
  if (face === 'top' && (a < 0.04 || b < 0.04)) f *= 1.02;
  return Math.min(1, f) * 0.98 + (b < 0.04 && face !== 'top' ? 0.02 : 0);
}

/** An engraved face: a smoothed face carved with rows of figures on the sides and a border on the top. */
function engraved(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const f = smoothed(face, a, b, px, py, variant);
  if (face === 'top') {
    const ring = (a > 0.12 && a < 0.17) || (a > 0.83 && a < 0.88) || (b > 0.12 && b < 0.17) || (b > 0.83 && b < 0.88);
    const inside = a > 0.12 && a < 0.88 && b > 0.12 && b < 0.88;
    return ring && inside ? f * 0.78 : f;
  }
  if (b > 0.25 && b < 0.75 && hash01(Math.floor(a * 8), Math.floor(b * 5), variant, 7) < 0.45) return f * 0.76;
  return f;
}

/** Coursed blocks of cut stone with mortar, each course offset by half a block. */
function coursed(face: Face, a: number, b: number, _px: number, _py: number, variant: number): number {
  if (face === 'top') {
    const joint = (a * 2) % 1 < 0.06 || (b * 2) % 1 < 0.06;
    return joint ? 0.68 : 0.92 + hash01(variant, Math.floor(a * 2), Math.floor(b * 2), 3) * 0.06;
  }
  const course = Math.floor(b * 3);
  const off = course % 2 === 0 ? 0 : 0.25;
  const mortar = (b * 3) % 1 < 0.16 || ((a + off) * 2) % 1 < 0.06;
  return mortar ? 0.6 : 0.88 + hash01(variant, course, Math.floor((a + off) * 2), face === 'u' ? 1 : 2) * 0.1;
}

/** A plain surface: unexplored rock has no texture. */
const plain: Texture = () => 1;

/** A fortification: coursed blocks with an arrow slit in each side and merlons on the top. */
function fortification(face: Face, a: number, b: number, px: number, py: number, variant: number): number {
  const f = coursed(face, a, b, px, py, variant);
  if (face !== 'top' && Math.abs(a - 0.5) < 0.09 && b > 0.18 && b < 0.8) return 0.06;
  if (face === 'top' && (Math.abs(a - 0.5) < 0.14 || Math.abs(b - 0.5) < 0.14)) return f * 0.62;
  return f;
}

/** A block's faces under a texture, one animation per face, the variants as its frames. */
function defineBlock(key: string, texture: Texture, variants: number): void {
  defineSprite({
    key,
    size: BLOCK_SIZE,
    anchor: BLOCK_ANCHOR,
    facings: 1,
    frames: { top: variants, u: variants, v: variants },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      const face = ctx.anim as Face;
      drawBox(r, ctx.origin, ctx.basis, UNIT, (f, a, b, px, py) => {
        let level = texture(f, a, b, px, py, ctx.frame) * FACE_LIGHT[f];
        // The sides catch the light at their top edge and darken at their foot.
        if (f !== 'top' && b < 0.06) level *= 1.1;
        if (f !== 'top' && b > 0.93) level *= 0.82;
        return lv(level);
      }, 1, onlyFace(face));
    },
  });
}

/** A floor diamond under a texture, the variants as frames of its one animation. */
function defineFloor(key: string, texture: (a: number, b: number, px: number, py: number, variant: number) => number, variants: number): void {
  defineSprite({
    key,
    size: FLOOR_SIZE,
    anchor: FLOOR_ANCHOR,
    facings: 1,
    frames: { idle: variants },
    tint: 'material',
    draw(r: Raster, ctx: SpriteDrawContext): void {
      drawBox(r, ctx.origin, ctx.basis, { ...UNIT, dz: 0 }, (_f, a, b, px, py) => lv(texture(a, b, px, py, ctx.frame)), 1, onlyFace('top'));
    },
  });
}

/** Rough natural ground: grain, with loose pebbles and stones by variant. */
function roughFloor(a: number, b: number, px: number, py: number, variant: number): number {
  const n = hash01(Math.floor(a * 12), Math.floor(b * 12), variant, 21);
  let f = BASE * (0.9 + n * 0.16);
  const stones = variant === 0 ? 0 : variant === 1 ? 3 : 6;
  for (let k = 0; k < stones; k += 1) {
    const sa = 0.12 + hash01(variant, k, 22) * 0.76;
    const sb = 0.12 + hash01(variant, k, 23) * 0.76;
    const d = Math.hypot((a - sa) * 1.3, b - sb);
    const rad = 0.045 + hash01(variant, k, 24) * 0.035;
    if (d < rad) return BASE * (d < rad * 0.5 ? 1.12 : 1.02);
    if (d < rad + 0.04 && b > sb) f = BASE * 0.7;
  }
  if (hash01(px, py, variant, 25) < 0.04) f = BASE * 0.66;
  return f;
}

/** Grass: a varied green with bright blades and dark tufts. */
function grass(a: number, b: number, px: number, py: number, variant: number): number {
  const n = hash01(Math.floor(a * 10), Math.floor(b * 10), variant, 31);
  let f = 0.8 + n * 0.12;
  const blade = hash01(px, py, variant, 32);
  if (blade < 0.09) f = 1;
  else if (blade > 0.93) f = 0.6;
  return f;
}

/** A smoothed floor: plain, with the joints of large slabs. */
function smoothFloor(a: number, b: number, px: number, py: number, variant: number): number {
  const seam = (a * 3) % 1 < 0.04 || (b * 3) % 1 < 0.04;
  return seam ? 0.84 : 0.96 + (hash01(px, py, variant, 41) - 0.5) * 0.04;
}

/** An engraved floor: smoothed, with a carved ring round each slab's middle. */
function engravedFloor(a: number, b: number, px: number, py: number, variant: number): number {
  const f = smoothFloor(a, b, px, py, variant);
  const ca = (a * 3) % 1 - 0.5;
  const cb = (b * 3) % 1 - 0.5;
  const d = Math.hypot(ca, cb);
  return d > 0.22 && d < 0.3 ? f * 0.78 : f;
}

/** A paved floor: square tiles with dark joints. */
function pavedFloor(a: number, b: number, _px: number, _py: number, variant: number): number {
  const joint = (a * 2) % 1 < 0.07 || (b * 2) % 1 < 0.07;
  return joint ? 0.7 : 0.92 + hash01(variant, Math.floor(a * 2), Math.floor(b * 2), 51) * 0.08;
}

defineBlock('tile:wall/rough', brokenStone, VARIANTS);
defineBlock('tile:wall/smoothed', smoothed, 1);
defineBlock('tile:wall/engraved', engraved, 1);
defineBlock('tile:wall/constructed', coursed, 1);
defineBlock('tile:fortification/rough', fortification, 1);
defineBlock('tile:undiscovered/rough', plain, 1);

defineFloor('tile:floor/rough', roughFloor, VARIANTS);
defineFloor('tile:floor/smoothed', smoothFloor, 1);
defineFloor('tile:floor/engraved', engravedFloor, 1);
defineFloor('tile:floor/constructed', pavedFloor, 1);
defineFloor('tile:floor/grass', grass, VARIANTS);

// The cut: the top of a block at the view's level whose tile above is not open; white with the
// hatching of `raster.ts`'s `cutTop`, so tinting it by the cut's colour draws exactly that.
defineSprite({
  key: 'tile:cut/section',
  size: BLOCK_SIZE,
  anchor: BLOCK_ANCHOR,
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    drawBox(r, ctx.origin, ctx.basis, { ...UNIT, z: 1, dz: 0 }, (_f, _a, _b, px, py) => ((px + py) % 4 === 0 ? lv(CUT_HATCH) : lv(1)), 1, onlyFace('top'));
  },
});

/** The view directions a ramp's high side may lie toward, as its animations. */
const RAMP_SIDES: Readonly<Record<string, readonly [number, number]>> = { pu: [1, 0], pv: [0, 1], mu: [-1, 0], mv: [0, -1] };

defineSprite({
  key: 'tile:ramp/rough',
  size: BLOCK_SIZE,
  anchor: BLOCK_ANCHOR,
  facings: 1,
  frames: { pu: 1, pv: 1, mu: 1, mv: 1 },
  tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    const [du, dv] = RAMP_SIDES[ctx.anim] ?? [-1, 0];
    const steps = 8;
    for (let s = 0; s < steps; s += 1) {
      // Strip s, from the low side (s = 0) to the high side, each a step higher.
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      let u = 0;
      let v = 0;
      let su = 1;
      let sv = 1;
      if (du === -1) {
        u = 1 - t1;
        su = t1 - t0;
      } else if (du === 1) {
        u = t0;
        su = t1 - t0;
      } else if (dv === -1) {
        v = 1 - t1;
        sv = t1 - t0;
      } else {
        v = t0;
        sv = t1 - t0;
      }
      drawBox(r, ctx.origin, ctx.basis, { u, v, z: 0, du: su, dv: sv, dz: (s + 1) / steps }, (face, a, b, px, py) => {
        const n = hash01(s, Math.floor(a * 8), Math.floor(b * 8), 61);
        if (face === 'top') return lv(BASE * (0.92 + n * 0.16) + (hash01(px, py, 62) < 0.05 ? 0.08 : 0));
        return lv(BASE * 0.86 * FACE_LIGHT[face] * (0.92 + n * 0.1));
      });
    }
  },
});

/** A stair's footing: a worked floor under the steps. */
function stairFloor(r: Raster, ctx: SpriteDrawContext): void {
  drawBox(r, ctx.origin, ctx.basis, { ...UNIT, dz: 0 }, (_f, a, b, px, py) => lv(smoothFloor(a, b, px, py, 0) * 0.92), 1, onlyFace('top'));
}

/** The well of a down stair: a dark opening with steps going down into it. */
function stairWell(r: Raster, ctx: SpriteDrawContext, from: number, to: number): void {
  drawBox(r, ctx.origin, ctx.basis, { u: 0.12, v: from, z: 0, du: 0.76, dv: to - from, dz: 0 }, (_f, a, b) => {
    const depth = Math.min(1, (a + b) / 1.6);
    const step = ((a + b) * 3) % 1 < 0.16;
    return lv((step ? 0.6 : 0.42) - depth * 0.3);
  }, 1, onlyFace('top'));
}

/** The flight of an up stair, rising toward the back so it is seen. */
function stairFlight(r: Raster, ctx: SpriteDrawContext, from: number, depth: number): void {
  const n = 4;
  for (let s = 0; s < n; s += 1) {
    const d = (n - s) / n;
    drawBox(r, ctx.origin, ctx.basis, { u: 0.15, v: from, z: 0, du: 0.7 * d, dv: depth * (depth < 0.5 ? 1 : d), dz: (s + 1) * 0.22 }, (face, a, b) => {
      const edge = face === 'top' && (a > 0.85 || b > 0.85);
      return lv(0.95 * FACE_LIGHT[face] * (edge ? 1.05 : 1));
    });
  }
}

const defineStair = (key: string, draw: (r: Raster, ctx: SpriteDrawContext) => void): void =>
  defineSprite({ key, size: BLOCK_SIZE, anchor: BLOCK_ANCHOR, facings: 1, frames: { idle: 1 }, tint: 'material', draw });

defineStair('tile:stair/up', (r, ctx) => {
  stairFloor(r, ctx);
  stairFlight(r, ctx, 0.15, 0.7);
});
defineStair('tile:stair/down', (r, ctx) => {
  stairFloor(r, ctx);
  stairWell(r, ctx, 0.12, 0.88);
});
defineStair('tile:stair/updown', (r, ctx) => {
  stairFloor(r, ctx);
  stairWell(r, ctx, 0.5, 0.88);
  stairFlight(r, ctx, 0.12, 0.35);
});

defineSprite({
  key: 'tile:boulder/rough',
  size: BOULDER_SIZE,
  anchor: BOULDER_ANCHOR,
  facings: 1,
  frames: { idle: 1 },
  tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    drawBox(r, ctx.origin, ctx.basis, { u: 0.2, v: 0.2, z: 0, du: 0.6, dv: 0.6, dz: 0.45 }, (face, a, b) => {
      const n = hash01(Math.floor(a * 6), Math.floor(b * 6), 71);
      const round = face === 'top' ? 1 - Math.hypot(a - 0.4, b - 0.4) * 0.5 : 1 - b * 0.3;
      return lv(BASE * FACE_LIGHT[face] * round * (n < 0.2 ? 1.15 : 1));
    });
    outline(r);
  },
});

defineSprite({
  key: 'tile:flowers/small',
  size: FLOOR_SIZE,
  anchor: FLOOR_ANCHOR,
  facings: 1,
  frames: { idle: VARIANTS },
  tint: 'material',
  draw(r: Raster, ctx: SpriteDrawContext): void {
    const count = 3 + ctx.frame;
    for (let k = 0; k < count; k += 1) {
      const x = Math.round(ctx.origin.x + (hash01(ctx.frame, k, 81) - 0.5) * 18);
      const y = Math.round(ctx.origin.y + 6 + hash01(ctx.frame, k, 82) * 12);
      r.set(x, y, lv(1));
      r.set(x + 1, y, lv(0.8));
      r.set(x, y - 1, lv(0.9));
      r.set(x, y + 1, grey(40));
    }
  },
});
