/**
 * The art of water, magma, fire, mist and smoke (23 § Graphical mode › Fluids, fire and weather;
 * `01-architecture/graphical-mode.md` § The sprite atlas). Every pixel is drawn here by code, with
 * no random stream: variety is `hash01`. Rain, snow, the storm and the fog, heat and frost veils are
 * T-955's (`art/effects.ts`, `WEATHER_FX`); this file draws no drops or flakes.
 *
 * The keys, and the animations the fluids layer picks:
 *
 * - `fluid:water`: drawn in greys and tinted at draw time by the water ramp colour of the tile's
 *   band (`tint: 'material'`), so the ramp has one definition, the palette's: `u1` … `u7` and
 *   `v1` … `v7`, the +u and +v sides of water standing at that level, anchored at the floor's top
 *   centre. `fluid:water-top`, `top`, 16 frames: the surface diamond, one piece of its texture a frame,
 *   anchored at its own centre, so the layer lifts it by {@link fluidHeightPx}.
 * - `fluid:water-light`: the light on water, in its own colours: `still`, 3 frames, two glints
 *   (every water tile, settled or not; 3 variants); `flow`, 4 frames, pale streaks moving down the view's +u
 *   axis by an eighth of a tile a frame (an active tile). Anchored as `top`.
 * - `fluid:magma`: the melt in greys tinted at draw time by the magma ramp colour of the tile's band
 *   (`tint: 'material'`), as water is, with its bright seams in the frame's glow layer, in their own
 *   colours: `u1` … `u7`, `v1` … `v7`, its sides glowing in bands. `fluid:magma-top`, `top`,
 *   {@link MAGMA_VARIANTS} frames: the surface, its dark crust drifting on the melt and its seams and
 *   bubbles glowing, each piece of the square in sixteen swellings of its crust ({@link magmaVariant}).
 * - `fluid:magma-light`: `flow`, 4 frames, bright seams moving as `fluid:water-light`'s streaks do.
 * - `fx:fire`: `burn`, 3 frames, three flame tongues over embers, anchored at the floor's top centre.
 * - `fx:veil/mist` (`drift`, 4 frames): pale blue banks drifting over a tile; `fx:veil/smoke`
 *   (`drift`, 4 frames): dark puffs rising and thinning. Both in the frame of T-955's veils.
 */

import { FLUID_MAX_LEVEL } from '@core/constants';
import { ISO_MAGMA_BUBBLE_SHARE, ISO_MAGMA_SWELL } from '../../constants';
import { defineSprite, setPaint, type SpriteDrawContext } from '../registry';
import { ditherThreshold, drawBox, type Face, grey, hash01, lit, mix, type Point, type Raster, type Rgb, shade } from '../raster';

// ---------- geometry ----------

/** A level's height, px at zoom 1 (the terrain basis's `cy`). */
const LEVEL_PX = 10;

/**
 * The height of a fluid's surface over its floor, whole px at zoom 1: `level / FLUID_MAX_LEVEL` of
 * a level (23 › Fluids, fire and weather), rounded so the surface and its sides meet on a pixel.
 */
export function fluidHeightPx(level: number): number {
  const l = Math.max(0, Math.min(FLUID_MAX_LEVEL, Math.floor(level)));
  return Math.round((l * LEVEL_PX) / FLUID_MAX_LEVEL);
}

/** The fluid ramp's band of a level: 0 for 1–2, 1 for 3–4, 2 for 5–6, 3 for 7. */
export function fluidBand(level: number): number {
  if (level >= FLUID_MAX_LEVEL) return 3;
  return Math.max(0, Math.min(2, Math.floor((level - 1) / 2)));
}

/** The side of the square, in tiles, that a surface's texture repeats over. */
const SQUARE = 4;

/**
 * The surface variants: the sixteen tiles of a texture four tiles square in the view, so a body of
 * water or magma reads as one surface with no seam between its tiles and no short repeat. A tile
 * takes the piece of its view place modulo four ({@link surfaceVariant}).
 */
export const FLUID_VARIANTS = SQUARE * SQUARE;

/** The piece of the surface texture a view tile shows. */
export function surfaceVariant(u: number, v: number): number {
  return (u & (SQUARE - 1)) + SQUARE * (v & (SQUARE - 1));
}

/**
 * Magma's surface variants (T-1287): each of the {@link FLUID_VARIANTS} pieces of the square with its
 * crust raised or sunk at each of the tile's four corners, a bit a corner, so sixteen to a piece.
 */
export const MAGMA_VARIANTS = FLUID_VARIANTS * 16;

/**
 * The magma surface frame a view tile shows: its piece of the square ({@link surfaceVariant}) and
 * which of its corners (top, +u, +v and +u+v in the view, as drawn: bits 0 … 3) are raised, each by a
 * hash of that corner, so two tiles sharing a corner swell alike there and the crust runs on.
 * `corner(du, dv)` is the hash's bit of the tile's view corner `(u + du, v + dv)`.
 */
export function magmaVariant(u: number, v: number, corner: (du: number, dv: number) => number): number {
  return surfaceVariant(u, v) + FLUID_VARIANTS * (corner(0, 0) | (corner(1, 0) << 1) | (corner(0, 1) << 2) | (corner(1, 1) << 3));
}

/** A point of a surface in the texture's square, in tiles: the tile's piece and its place on the tile. */
function inSquare(variant: number, a: number, b: number): { U: number; V: number } {
  return { U: (variant % SQUARE) + a, V: Math.floor(variant / SQUARE) + b };
}

/** One wave of the square: `sin(π/2 · (m·U + n·V) + phase)`, whole `m` and `n`, so it repeats over the square. */
function wave(U: number, V: number, m: number, n: number, phase: number): number {
  return Math.sin((Math.PI / 2) * (m * U + n * V) + phase);
}
/** The flow frames of an active surface. */
export const FLOW_FRAMES = 4;
/** The flame frames. */
export const FIRE_FRAMES = 3;

/** The surface's frame: the floor diamond alone, anchored at its centre. */
const TOP_SIZE = { w: 32, h: 24 } as const;
const TOP_ANCHOR = { x: 16, y: 12 } as const;
/** The sides' frame: a block's, anchored at the floor's top centre. */
const SIDE_SIZE = { w: 32, h: 34 } as const;
const SIDE_ANCHOR = { x: 16, y: 22 } as const;

const TOP_ONLY: Readonly<Record<Face, boolean>> = { top: true, u: false, v: false };
const U_ONLY: Readonly<Record<Face, boolean>> = { top: false, u: true, v: false };
const V_ONLY: Readonly<Record<Face, boolean>> = { top: false, u: false, v: true };

/** The unit diamond at the anchor's plane. */
const FLAT = { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 0 } as const;

/** The animations of every level's two sides. */
function sideFrames(): Record<string, number> {
  const out: Record<string, number> = {};
  for (let l = 1; l <= FLUID_MAX_LEVEL; l += 1) {
    out[`u${l}`] = 1;
    out[`v${l}`] = 1;
  }
  return out;
}

/** The level of a side animation (`u3` → 3), and its face. */
function sideOf(anim: string): { face: 'u' | 'v'; level: number } | null {
  const m = /^([uv])(\d)$/.exec(anim);
  if (m === null) return null;
  return { face: m[1] as 'u' | 'v', level: Number(m[2]) };
}

/** Draw one side of fluid standing at `level`: the box from the floor to its surface, that face only. */
function side(r: Raster, ctx: SpriteDrawContext, face: 'u' | 'v', level: number, shader: (a: number, b: number, px: number, py: number) => number): void {
  const dz = fluidHeightPx(level) / LEVEL_PX;
  if (dz <= 0) return;
  drawBox(r, ctx.origin, ctx.basis, { u: 0, v: 0, z: 0, du: 1, dv: 1, dz }, (_f, a, b, px, py) => shader(a, b, px, py), 1, face === 'u' ? U_ONLY : V_ONLY);
}

// ---------- water ----------

/** The surface's base light, below white so its ripples can lift it. */
const WATER_BASE = 0.92;

/**
 * Water's surface in greys: soft ripples, periodic over the square so they run on from tile
 * to tile, and a darker fleck here and there. No rim: a body of water reads as one surface.
 */
function waterTop(r: Raster, ctx: SpriteDrawContext, variant: number): void {
  drawBox(r, ctx.origin, ctx.basis, FLAT, (_f, a, b, px, py) => {
    const { U, V } = inSquare(variant, a, b);
    const w = wave(U, V, 3, 2, 0.8 * wave(U, V, 0, 1, 0)) * 0.6 + wave(U, V, 2, -5, 1.1) * 0.4;
    let f = WATER_BASE + w * 0.05;
    if (hash01(px, py, variant, 21) < 0.03) f -= 0.07;
    return grey(Math.round(255 * Math.min(1, f)));
  }, 1, TOP_ONLY);
}

defineSprite({
  key: 'fluid:water',
  size: SIDE_SIZE,
  anchor: SIDE_ANCHOR,
  facings: 1,
  frames: sideFrames(),
  tint: 'material',
  draw(r, ctx) {
    const s = sideOf(ctx.anim);
    if (s === null) return;
    side(r, ctx, s.face, s.level, (_a, b) => {
      // Darker toward the floor, as the light fades through the depth.
      const f = WATER_BASE * (1 - b * 0.18);
      return lit(s.face, grey(Math.round(255 * f)));
    });
  },
});

/** The surface, in a frame of the diamond alone, anchored at its centre: `top`, one variant a frame. */
defineSprite({
  key: 'fluid:water-top',
  size: TOP_SIZE,
  anchor: TOP_ANCHOR,
  facings: 1,
  frames: { top: FLUID_VARIANTS },
  tint: 'material',
  draw(r, ctx) {
    waterTop(r, ctx, ctx.frame);
  },
});

/** The glints' variants, picked by tile. */
export const GLINT_VARIANTS = 3;

const GLINT: Rgb = 0xe8f8ff;
const FOAM: Rgb = 0xd0ecff;

defineSprite({
  key: 'fluid:water-light',
  size: TOP_SIZE,
  anchor: TOP_ANCHOR,
  facings: 1,
  frames: { still: GLINT_VARIANTS, flow: FLOW_FRAMES },
  tint: 'none',
  draw(r, ctx) {
    if (ctx.anim === 'still') {
      // Two glints, each a bright pixel with a fainter one beside it.
      for (let k = 0; k < 2; k += 1) {
        const a = 0.15 + hash01(ctx.frame, k, 31) * 0.7;
        const b = 0.15 + hash01(ctx.frame, k, 37) * 0.7;
        const x = Math.floor(ctx.origin.x + a * ctx.basis.ax + b * ctx.basis.bx);
        const y = Math.floor(ctx.origin.y + a * ctx.basis.ay + b * ctx.basis.by);
        r.set(x, y, GLINT, 0.85);
        r.set(x + 1, y, GLINT, 0.45);
      }
      return;
    }
    // Streaks along +u, on three lanes across v, moving an eighth of a tile a frame: after four frames
    // they have moved one period, so the loop has no seam, and a lane runs on into the next tile.
    const f = ctx.frame;
    drawBox(r, ctx.origin, ctx.basis, FLAT, (_face, a, b) => {
      for (let k = 0; k < 3; k += 1) {
        const lane = (k + 0.5) / 3 + (hash01(k, 41) - 0.5) * 0.12;
        if (Math.abs(b - lane) > 0.035) continue;
        const t = (((a * 2 - f / FLOW_FRAMES + hash01(k, 43)) % 1) + 1) % 1;
        if (t < 0.32) return t < 0.1 ? GLINT : FOAM;
      }
      return -1;
    }, 0.7, TOP_ONLY);
  },
});

// ---------- magma ----------

/** Magma's melt and crust in greys: the band's ramp colour tints them, the melt taking it exactly. */
const MELT: Rgb = grey(255);
const CRUST: Rgb = grey(100);
/** The seams' heat, in their own colours (the glow layer). */
const SEAM: Rgb = 0xffd040;
const SEAM_CORE: Rgb = 0xfff0a0;

/** A magma pixel: its colour, and whether it glows (a seam: the glow layer) or is melt and crust (tinted). */
function magmaPixel(ctx: SpriteDrawContext, c: Rgb, glows: boolean): Rgb {
  // drawBox sets the pixel right after its shader answers, so the paint set here is the pixel's.
  setPaint(ctx, glows ? 'glow' : 'tinted');
  return c;
}

/**
 * Magma's surface: the glowing melt with islands of dark crust drifting on it, their rims bright
 * where the melt shows through. The field is periodic over the square, so the crust runs on from
 * tile to tile; each corner of the tile raises or sinks it by `ISO_MAGMA_SWELL` (its bit of the
 * variant, blended across the tile), so the crust of one copy of the square grows into a raft where
 * another's thins to a fleck, and the sea has no repeat to read. A bubble of the hottest melt breaks
 * it on `ISO_MAGMA_BUBBLE_SHARE` of the frames, picked by the frame.
 */
function magmaTop(r: Raster, ctx: SpriteDrawContext, variant: number): void {
  const piece = variant % FLUID_VARIANTS;
  const bits = Math.floor(variant / FLUID_VARIANTS);
  const c0 = (bits & 1) !== 0 ? ISO_MAGMA_SWELL : -ISO_MAGMA_SWELL;
  const c1 = (bits & 2) !== 0 ? ISO_MAGMA_SWELL : -ISO_MAGMA_SWELL;
  const c2 = (bits & 4) !== 0 ? ISO_MAGMA_SWELL : -ISO_MAGMA_SWELL;
  const c3 = (bits & 8) !== 0 ? ISO_MAGMA_SWELL : -ISO_MAGMA_SWELL;
  drawBox(r, ctx.origin, ctx.basis, FLAT, (_f, a, b, px, py) => {
    const { U, V } = inSquare(piece, a, b);
    const field =
      c0 * (1 - a) * (1 - b) + c1 * a * (1 - b) + c2 * (1 - a) * b + c3 * a * b +
      0.5 * wave(U, V, 1, 1, 0.4 + 1.2 * wave(U, V, 0, 1, 0)) +
      0.4 * wave(U, V, -1, 2, 1.3 + 1.0 * wave(U, V, 1, 0, 0.7)) +
      0.3 * wave(U, V, 3, 1, 2.1 + 0.8 * wave(U, V, 1, -1, 0)) +
      0.2 * wave(U, V, 2, -3, 0.5);
    if (field > 0.42) return magmaPixel(ctx, hash01(px, py, 59) < 0.08 ? shade(CRUST, 1.35) : CRUST, false);
    if (field > 0.3) return magmaPixel(ctx, mix(CRUST, MELT, 0.55), false);
    if (field > 0.2) return magmaPixel(ctx, SEAM, true);
    if (field > 0.12 && ditherThreshold(px, py) < 0.5) return magmaPixel(ctx, SEAM, true);
    return magmaPixel(ctx, MELT, false);
  }, 1, TOP_ONLY);
  // A bubble, on a share of the frames: a bright core with a ring.
  if (hash01(variant, 77) < ISO_MAGMA_BUBBLE_SHARE) {
    setPaint(ctx, 'glow');
    const a = 0.25 + hash01(variant, 1, 51) * 0.5;
    const b = 0.25 + hash01(variant, 1, 53) * 0.5;
    const x = Math.floor(ctx.origin.x + a * ctx.basis.ax + b * ctx.basis.bx);
    const y = Math.floor(ctx.origin.y + a * ctx.basis.ay + b * ctx.basis.by);
    r.set(x, y, SEAM_CORE);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]] as const) r.set(x + dx, y + dy, SEAM, 0.9);
  }
  setPaint(ctx, 'tinted');
}

defineSprite({
  key: 'fluid:magma',
  size: SIDE_SIZE,
  anchor: SIDE_ANCHOR,
  facings: 1,
  frames: sideFrames(),
  tint: 'material',
  draw(r, ctx) {
    const s = sideOf(ctx.anim);
    if (s === null) return;
    side(r, ctx, s.face, s.level, (a, b, px, py) => {
      // Glowing bands across the side, a darker crust near the surface.
      const stripe = Math.sin((b * 3 + a * 0.8) * Math.PI * 2) > 0.6;
      if (b >= 0.15 && stripe && ditherThreshold(px, py) < 0.6) return magmaPixel(ctx, lit(s.face, SEAM), true);
      return magmaPixel(ctx, lit(s.face, b < 0.15 ? mix(CRUST, MELT, 0.4) : MELT), false);
    });
    setPaint(ctx, 'tinted');
  },
});

/** Magma's surface, in the diamond's own frame: `top`, one variant a frame ({@link magmaVariant}). */
defineSprite({
  key: 'fluid:magma-top',
  size: TOP_SIZE,
  anchor: TOP_ANCHOR,
  facings: 1,
  frames: { top: MAGMA_VARIANTS },
  tint: 'material',
  draw(r, ctx) {
    magmaTop(r, ctx, ctx.frame);
  },
});

defineSprite({
  key: 'fluid:magma-light',
  size: TOP_SIZE,
  anchor: TOP_ANCHOR,
  facings: 1,
  frames: { flow: FLOW_FRAMES },
  tint: 'none',
  draw(r, ctx) {
    const f = ctx.frame;
    drawBox(r, ctx.origin, ctx.basis, FLAT, (_face, a, b) => {
      for (let k = 0; k < 2; k += 1) {
        const lane = (k + 0.5) / 2 + Math.sin(a * Math.PI * 2 + k) * 0.06;
        if (Math.abs(b - lane) > 0.045) continue;
        const t = (((a * 2 - f / FLOW_FRAMES + hash01(k, 61)) % 1) + 1) % 1;
        if (t < 0.4) return t < 0.15 ? SEAM_CORE : SEAM;
      }
      return -1;
    }, 0.85, TOP_ONLY);
  },
});

// ---------- fire ----------

/** Fire's bands, hottest first, as T-955's spells draw theirs. */
const FIRE_CORE: Rgb = 0xfff8d0;
const FIRE_HOT: Rgb = 0xffd040;
const FIRE_MID: Rgb = 0xff8a20;
const FIRE_EDGE: Rgb = 0xc83810;
const EMBER: Rgb = 0x8a2008;

/** A flame tongue standing on (x, base), `h` tall and `half` wide, swaying by `seed`. */
function flame(r: Raster, x: number, base: number, h: number, half: number, seed: number): void {
  for (let j = 0; j < h; j += 1) {
    const t = j / h;
    const hw = Math.max(0, Math.round(half * (1 - t * t)));
    const sway = Math.round(Math.sin(j * 0.6 + seed * 1.7) * (0.3 + t * 1.4));
    for (let i = -hw; i <= hw; i += 1) {
      const inner = Math.abs(i) <= hw * 0.4;
      const c = t > 0.8 ? FIRE_EDGE : inner ? (t < 0.45 ? FIRE_CORE : FIRE_HOT) : Math.abs(i) === hw && hw > 1 ? FIRE_EDGE : FIRE_MID;
      r.set(x + i + sway, base - j, c);
    }
  }
}

/** The fire's frame: the floor diamond and the flames over it. */
const FIRE_SIZE = { w: 32, h: 40 } as const;
const FIRE_ANCHOR = { x: 16, y: 28 } as const;

/** Where the three tongues stand, px from the anchor, and their heights in each frame. */
const TONGUES: readonly { dx: number; dy: number; h: readonly number[]; half: number }[] = [
  { dx: -6, dy: 1, h: [11, 14, 10], half: 3 },
  { dx: 1, dy: -2, h: [17, 13, 19], half: 4 },
  { dx: 7, dy: 2, h: [9, 12, 13], half: 3 },
];

defineSprite({
  key: 'fx:fire',
  size: FIRE_SIZE,
  anchor: FIRE_ANCHOR,
  facings: 1,
  frames: { burn: FIRE_FRAMES },
  tint: 'none',
  draw(r, ctx) {
    const at: Point = FIRE_ANCHOR;
    const f = ctx.frame;
    // Embers on the floor: a glowing patch, dithered at its rim.
    for (let y = at.y - 5; y <= at.y + 5; y += 1) {
      for (let x = at.x - 11; x <= at.x + 11; x += 1) {
        const d = Math.hypot((x + 0.5 - at.x) / 11, (y + 0.5 - at.y) / 5.5);
        if (d > 1) continue;
        if (d < 0.5) r.set(x, y, hash01(x, y, f, 71) < 0.3 ? FIRE_MID : EMBER, 0.9);
        else if ((1 - d) * 1.6 > ditherThreshold(x, y)) r.set(x, y, EMBER, 0.7);
      }
    }
    TONGUES.forEach((t, k) => flame(r, at.x + t.dx, at.y + t.dy, t.h[f] as number, t.half, k * 3 + f));
    // Sparks over the flames, a different few each frame.
    for (let k = 0; k < 3; k += 1) {
      const x = Math.round(at.x - 8 + hash01(f, k, 73) * 16);
      const y = Math.round(at.y - 18 - hash01(f, k, 79) * 9);
      r.set(x, y, k === 0 ? FIRE_CORE : FIRE_HOT, 0.9);
    }
  },
});

// ---------- mist and smoke ----------

/** The veils' frame: as T-955's, a tile's top and the air a creature's height over it. */
const VEIL_SIZE = { w: 36, h: 48 } as const;
const VEIL_ANCHOR = { x: 18, y: 32 } as const;

/** Whether (x, y) lies inside the tile's diamond round `at`, and how near its edge (0 at the centre, 1 at the edge). */
function diamondEdge(x: number, y: number, at: Point): number {
  return Math.abs(x + 0.5 - at.x) / 16 + Math.abs(y + 0.5 - at.y) / 12;
}

defineSprite({
  key: 'fx:veil/mist',
  size: VEIL_SIZE,
  anchor: VEIL_ANCHOR,
  facings: 1,
  frames: { drift: 4 },
  tint: 'none',
  draw(r, ctx) {
    // Low pale banks of spray drifting down the view's +u, wrapping within the tile so neighbours join.
    const at: Point = VEIL_ANCHOR;
    const f = ctx.frame;
    for (let y = at.y - 18; y < at.y + 12; y += 1) {
      for (let x = at.x - 16; x < at.x + 16; x += 1) {
        const rel = x - at.x + 16;
        const band = Math.sin(((rel - f * 8) / 32) * 2 * Math.PI + Math.floor(y / 2) * 0.9) * 0.5 + 0.5;
        const low = 1 - Math.abs(y - (at.y - 3)) / 15;
        const e = diamondEdge(x, y + 6, at);
        const fade = Math.max(0, Math.min(1, (1.2 - e) * 2));
        const t = band * low * fade * 0.75;
        if (t > ditherThreshold(x, y)) r.set(x, y, mix(0xb8dcec, 0xf0fbff, band), 0.35 + 0.25 * band);
      }
    }
  },
});

defineSprite({
  key: 'fx:veil/smoke',
  size: VEIL_SIZE,
  anchor: VEIL_ANCHOR,
  facings: 1,
  frames: { drift: 4 },
  tint: 'none',
  draw(r, ctx) {
    // Dark puffs rising from the tile, a quarter of their climb a frame, thinning as they rise.
    const at: Point = VEIL_ANCHOR;
    const f = ctx.frame;
    for (let k = 0; k < 4; k += 1) {
      const t = ((k + f / 4) % 4) / 4;
      const cx = at.x - 9 + hash01(k, 81) * 18 + Math.sin(t * 5 + k) * 2;
      const cy = at.y + 2 - t * 28;
      const rad = 3 + t * 5;
      for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y += 1) {
        for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x += 1) {
          const d = Math.hypot((x + 0.5 - cx) / rad, (y + 0.5 - cy) / (rad * 0.8));
          if (d > 1) continue;
          if ((1 - d * d) * (1 - t * 0.7) > ditherThreshold(x, y) * 0.9) r.set(x, y, mix(0x2a2826, 0x5a5652, d), 0.55 - t * 0.3);
        }
      }
    }
  },
});
