/**
 * The look mock-ups' option code (not for master): the sprites and draw hooks `patches.mjs` switches
 * in by `globalThis.__tl3`. Nothing here changes the game.
 */

import { defineSprite, setPaint, type SpriteDrawContext } from '@render/sprites/registry';
import { ditherThreshold, drawBox, grey, hash01, mix, type Raster, type Rgb, shade } from '@render/sprites/raster';
import type { LayerContext, LayerTile } from '@render/iso/renderer';

// ---------- T-1287: magma ----------

const MELT: Rgb = grey(255);
const CRUST: Rgb = grey(100);
const SEAM: Rgb = 0xffd040;
const SEAM_CORE: Rgb = 0xfff0a0;
const TOP_SIZE = { w: 32, h: 24 } as const;
const TOP_ANCHOR = { x: 16, y: 12 } as const;
const FLAT = { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 0 } as const;
const TOP_ONLY = { top: true, u: false, v: false } as const;

function px(ctx: SpriteDrawContext, c: Rgb, glows: boolean): Rgb {
  setPaint(ctx, glows ? 'glow' : 'tinted');
  return c;
}

/** One wave over a square of `s` tiles: whole `m`, `n`, so it repeats over the square. */
function wave(s: number, U: number, V: number, m: number, n: number, phase: number): number {
  return Math.sin(((2 * Math.PI) / s) * (m * U + n * V) + phase);
}

/** A tile's piece of a square `s` and the point (a, b) on it, in tiles of the square. */
function at(s: number, variant: number, a: number, b: number): { U: number; V: number } {
  return { U: (variant % s) + a, V: Math.floor(variant / s) + b };
}

/** A: one field over a square of eight tiles (64 pieces), the game's thresholds. */
function top8(r: Raster, ctx: SpriteDrawContext, variant: number): void {
  const S = 8;
  drawBox(r, ctx.origin, ctx.basis, FLAT, (_f, a, b, x, y) => {
    const { U, V } = at(S, variant, a, b);
    const field =
      0.5 * wave(S, U, V, 2, 1, 0.4 + 1.2 * wave(S, U, V, 0, 1, 0)) +
      0.4 * wave(S, U, V, -1, 3, 1.3 + 1.0 * wave(S, U, V, 1, 0, 0.7)) +
      0.3 * wave(S, U, V, 3, 2, 2.1 + 0.8 * wave(S, U, V, 1, -1, 0)) +
      0.25 * wave(S, U, V, 1, -2, 0.5 + 0.9 * wave(S, U, V, 2, 1, 1.9)) +
      0.2 * wave(S, U, V, 5, -3, 0.5);
    if (field > 0.48) return px(ctx, hash01(x, y, 59) < 0.08 ? shade(CRUST, 1.35) : CRUST, false);
    if (field > 0.36) return px(ctx, mix(CRUST, MELT, 0.55), false);
    if (field > 0.26) return px(ctx, SEAM, true);
    if (field > 0.18 && ditherThreshold(x, y) < 0.5) return px(ctx, SEAM, true);
    return px(ctx, MELT, false);
  }, 1, TOP_ONLY);
  bubble(r, ctx, variant, 0.6);
  setPaint(ctx, 'tinted');
}

/** A bubble on a piece, with chance `p`: a bright core with a ring. */
function bubble(r: Raster, ctx: SpriteDrawContext, variant: number, p: number): void {
  if (hash01(variant, 77) >= p) return;
  setPaint(ctx, 'glow');
  const a = 0.25 + hash01(variant, 1, 51) * 0.5;
  const b = 0.25 + hash01(variant, 1, 53) * 0.5;
  const x = Math.floor(ctx.origin.x + a * ctx.basis.ax + b * ctx.basis.bx);
  const y = Math.floor(ctx.origin.y + a * ctx.basis.ay + b * ctx.basis.by);
  r.set(x, y, SEAM_CORE);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]] as const) r.set(x + dx, y + dy, SEAM, 0.9);
}

/** B's melt: the glowing melt over a square of four, a faint swirl of darker melt, no crust. */
function melt4(r: Raster, ctx: SpriteDrawContext, variant: number): void {
  const S = 4;
  drawBox(r, ctx.origin, ctx.basis, FLAT, (_f, a, b, x, y) => {
    const { U, V } = at(S, variant, a, b);
    const f = 0.6 * wave(S, U, V, 1, 1, 0.4 + 1.2 * wave(S, U, V, 0, 1, 0)) + 0.4 * wave(S, U, V, -1, 2, 1.3);
    if (f > 0.55 && ditherThreshold(x, y) < 0.5) return px(ctx, mix(MELT, CRUST, 0.18), false);
    return px(ctx, MELT, false);
  }, 1, TOP_ONLY);
  setPaint(ctx, 'tinted');
}

/** B's crust: islands of dark crust over a square of `S` tiles, their rims glowing; clear elsewhere. */
function crust(S: number, salt: number, t: number) {
  return (r: Raster, ctx: SpriteDrawContext, variant: number): void => {
    drawBox(r, ctx.origin, ctx.basis, FLAT, (_f, a, b, x, y) => {
      const { U, V } = at(S, variant, a, b);
      const p = salt * 1.7;
      const field =
        0.5 * wave(S, U, V, 1, 1, p + 1.2 * wave(S, U, V, 0, 1, 0.3 * salt)) +
        0.4 * wave(S, U, V, -1, 2, 1.3 + p + 1.0 * wave(S, U, V, 1, 0, 0.7)) +
        0.3 * wave(S, U, V, 2, 1, 2.1 + 0.8 * wave(S, U, V, 1, -1, p)) +
        0.2 * wave(S, U, V, 2, -3, 0.5 + p);
      if (field > t + 0.12) return px(ctx, hash01(x, y, 59, salt) < 0.08 ? shade(CRUST, 1.35) : CRUST, false);
      if (field > t) return px(ctx, mix(CRUST, MELT, 0.55), false);
      if (field > t - 0.1) return px(ctx, SEAM, true);
      if (field > t - 0.18 && ditherThreshold(x, y) < 0.5) return px(ctx, SEAM, true);
      return -1;
    }, 1, TOP_ONLY);
    bubble(r, ctx, variant + salt * 1000, 0.35);
    setPaint(ctx, 'tinted');
  };
}

/**
 * A corner's plate: none (0), a small three-lobed plate (1) or a large two-lobed one (2), its kernel
 * at the point `(dx, dy)` from the corner, tiles. Both reach less than a tile, so a tile's field
 * hangs on its own four corners only.
 */
function plateAt(kind: number, dx: number, dy: number): number {
  if (kind === 0) return 0;
  const d = Math.hypot(dx, dy);
  const t = Math.atan2(dy, dx);
  const r = kind === 1 ? 0.68 * (1 + 0.13 * Math.sin(3 * t + 0.7)) : 0.84 * (1 + 0.15 * Math.sin(2 * t + 2.1) + 0.04 * Math.sin(5 * t));
  return d >= r ? 0 : (1 - (d / r) ** 2) ** 2;
}

/**
 * Corner plates (81 pieces, one by each pattern of the four corners' kinds): a plate of crust on
 * each corner that has one, merging with a neighbour's along an edge; clear elsewhere. The corners'
 * kinds come from a hash of their place, so no pattern repeats.
 */
function plates(r: Raster, ctx: SpriteDrawContext, variant: number): void {
  const c = [variant % 3, Math.floor(variant / 3) % 3, Math.floor(variant / 9) % 3, Math.floor(variant / 27) % 3];
  drawBox(r, ctx.origin, ctx.basis, FLAT, (_f, a, b, x, y) => {
    let f = plateAt(c[0] as number, a, b) + plateAt(c[1] as number, a - 1, b) + plateAt(c[2] as number, a, b - 1) + plateAt(c[3] as number, a - 1, b - 1);
    f += 0.07 * Math.sin(2 * Math.PI * 2 * a) * Math.sin(2 * Math.PI * 3 * b);
    if (f > 0.55) return px(ctx, hash01(x, y, 59) < 0.08 ? shade(CRUST, 1.35) : CRUST, false);
    if (f > 0.45) return px(ctx, mix(CRUST, MELT, 0.55), false);
    if (f > 0.35) return px(ctx, SEAM, true);
    if (f > 0.27 && ditherThreshold(x, y) < 0.5) return px(ctx, SEAM, true);
    return -1;
  }, 1, TOP_ONLY);
  setPaint(ctx, 'tinted');
}

/**
 * C: the game's field over its square of four, its level swelled or sunk by a hashed bit at each of
 * the tile's four corners (± `delta`, blended across the tile), so each copy of the square's crust
 * grows or thins apart from the others: 16 pieces × 16 corner patterns.
 */
function swell(delta: number) {
  return (r: Raster, ctx: SpriteDrawContext, variant: number): void => {
    const piece = variant % 16;
    const bits = variant >> 4;
    const c = [bits & 1, (bits >> 1) & 1, (bits >> 2) & 1, (bits >> 3) & 1].map((q) => (q === 1 ? delta : -delta));
    drawBox(r, ctx.origin, ctx.basis, FLAT, (_f, a, b, x, y) => {
      const { U, V } = at(4, piece, a, b);
      const W = (m: number, n: number, ph: number): number => wave(4, U, V, m, n, ph);
      const lift = (c[0] as number) * (1 - a) * (1 - b) + (c[1] as number) * a * (1 - b) + (c[2] as number) * (1 - a) * b + (c[3] as number) * a * b;
      const field = lift +
        0.5 * W(1, 1, 0.4 + 1.2 * W(0, 1, 0)) +
        0.4 * W(-1, 2, 1.3 + 1.0 * W(1, 0, 0.7)) +
        0.3 * W(3, 1, 2.1 + 0.8 * W(1, -1, 0)) +
        0.2 * W(2, -3, 0.5);
      if (field > 0.42) return px(ctx, hash01(x, y, 59) < 0.08 ? shade(CRUST, 1.35) : CRUST, false);
      if (field > 0.3) return px(ctx, mix(CRUST, MELT, 0.55), false);
      if (field > 0.2) return px(ctx, SEAM, true);
      if (field > 0.12 && ditherThreshold(x, y) < 0.5) return px(ctx, SEAM, true);
      return px(ctx, MELT, false);
    }, 1, TOP_ONLY);
    bubble(r, ctx, variant, 0.3);
    setPaint(ctx, 'tinted');
  };
}

/** A1's fine base: the game's field at twice its frequency, its crust in small flecks, over a square of four. */
function fine4(r: Raster, ctx: SpriteDrawContext, variant: number): void {
  const S = 4;
  drawBox(r, ctx.origin, ctx.basis, FLAT, (_f, a, b, x, y) => {
    const { U, V } = at(S, variant, a, b);
    const field =
      0.5 * wave(S, U, V, 2, 2, 0.4 + 1.2 * wave(S, U, V, 0, 2, 0)) +
      0.4 * wave(S, U, V, -2, 4, 1.3 + 1.0 * wave(S, U, V, 2, 0, 0.7)) +
      0.3 * wave(S, U, V, 3, 1, 2.1 + 0.8 * wave(S, U, V, 1, -1, 0));
    if (field > 0.75) return px(ctx, CRUST, false);
    if (field > 0.62) return px(ctx, mix(CRUST, MELT, 0.55), false);
    if (field > 0.52 && ditherThreshold(x, y) < 0.5) return px(ctx, SEAM, true);
    return px(ctx, MELT, false);
  }, 1, TOP_ONLY);
  bubble(r, ctx, variant, 0.5);
  setPaint(ctx, 'tinted');
}

const crust5 = crust(5, 1, 0.5);
const crust7 = crust(7, 2, 0.55);

for (const [key, frames, draw] of [
  ['mock:magma-top8', 64, top8],
  ['mock:magma-melt4', 16, melt4],
  ['mock:magma-crust5', 25, crust5],
  ['mock:magma-crust7', 49, crust7],
  ['mock:magma-plates', 81, plates],
  ['mock:magma-fine4', 16, fine4],
  ['mock:magma-swell25', 256, swell(0.25)],
  ['mock:magma-swell40', 256, swell(0.4)],
] as const) {
  defineSprite({ key, size: TOP_SIZE, anchor: TOP_ANCHOR, facings: 1, frames: { top: frames }, tint: 'material', draw(r, ctx) { draw(r, ctx, ctx.frame); } });
}

const mod = (a: number, s: number): number => ((a % s) + s) % s;

/** T-1287's top: the option's pictures for a magma tile's surface (null: the game's). */
export function magmaTop(option: string): (ctx: LayerContext, tile: LayerTile, h: number, tint: Rgb) => void {
  return (ctx, tile, h, tint) => {
    const o = { anim: 'top', tint, steps: 0 } as const;
    if (option === 'A') {
      ctx.sprite(tile, 'mock:magma-top8', tile.sx, tile.sy - h, { ...o, variant: mod(tile.u, 8) + 8 * mod(tile.v, 8) });
      return;
    }
    if (option === 'C1' || option === 'C2') {
      const bit = (du: number, dv: number): number => (hash01(tile.u + du, tile.v + dv, tile.z, 93) < 0.5 ? 1 : 0);
      const bits = bit(0, 0) | (bit(1, 0) << 1) | (bit(0, 1) << 2) | (bit(1, 1) << 3);
      ctx.sprite(tile, option === 'C1' ? 'mock:magma-swell25' : 'mock:magma-swell40', tile.sx, tile.sy - h, { ...o, variant: mod(tile.u, 4) + 4 * mod(tile.v, 4) + 16 * bits });
      return;
    }
    if (option === 'A1' || option === 'A2') {
      const kind = (du: number, dv: number): number => {
        const q = hash01(tile.u + du, tile.v + dv, tile.z, 91);
        return q < 0.2 ? 1 : q < 0.36 ? 2 : 0;
      };
      const corners = kind(0, 0) + 3 * kind(1, 0) + 9 * kind(0, 1) + 27 * kind(1, 1);
      if (option === 'A1') ctx.sprite(tile, 'mock:magma-fine4', tile.sx, tile.sy - h, { ...o, variant: mod(tile.u, 4) + 4 * mod(tile.v, 4) });
      else ctx.sprite(tile, 'mock:magma-melt4', tile.sx, tile.sy - h, { ...o, variant: mod(tile.u, 4) + 4 * mod(tile.v, 4) });
      ctx.sprite(tile, 'mock:magma-plates', tile.sx, tile.sy - h, { ...o, variant: corners });
      return;
    }
    ctx.sprite(tile, 'mock:magma-melt4', tile.sx, tile.sy - h, { ...o, variant: mod(tile.u, 4) + 4 * mod(tile.v, 4) });
    ctx.sprite(tile, 'mock:magma-crust5', tile.sx, tile.sy - h, { ...o, variant: mod(tile.u, 5) + 5 * mod(tile.v, 5) });
    ctx.sprite(tile, 'mock:magma-crust7', tile.sx, tile.sy - h, { ...o, variant: mod(tile.u, 7) + 7 * mod(tile.v, 7) });
  };
}

// ---------- T-1304: the fire's lift of the night ----------

import { DIM_FACTOR, ISO_FIRE_LIGHT_NIGHT_LIFT, ISO_FIRE_LIGHT_PARTS, ISO_TILE_H, ISO_TILE_W } from '@render/constants';
import { shadeOf } from '@render/iso/draw-list';

/** What the renderer's patch keeps on a lit outdoor floor: the outdoors' steps and its corners' light, parts. */
interface Lift {
  readonly sky: number;
  readonly c: readonly number[];
}

const stepsAt = (sky: number, part: number): number => sky * (1 - ISO_FIRE_LIGHT_NIGHT_LIFT * (part / ISO_FIRE_LIGHT_PARTS));

/**
 * A: the floor drawn at its brightest corner's lift, and a veil of black over it shaded from its
 * corners, so each pixel is dimmed by the steps its blended light leaves (a multiply: the floor's
 * own colours and grain kept). B: the floor drawn at the night's full dark, and a wash of its own
 * colour at the brightest corner's lift laid over it by the corners.
 */
export function lift(option: 'A' | 'B') {
  return (ctx: LayerContext, tile: LayerTile, key: string, opt: Record<string, unknown>, color: Rgb): boolean => {
    const l = (tile as unknown as { __lift?: Lift }).__lift;
    if (l === undefined || l.sky <= 0) return false;
    const steps = l.c.map((p) => stepsAt(l.sky, p));
    const lo = Math.min(...steps);
    if (option === 'A') {
      ctx.sprite(tile, key, tile.sx, tile.sy, { ...opt, light: undefined, steps: lo });
      const a = steps.map((s) => 1 - DIM_FACTOR ** (s - lo));
      const sh = shadeOf(a[0] as number, a[1] as number, a[2] as number, a[3] as number);
      if (sh !== null) ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: 0x000000, alpha: (opt['alpha'] as number) ?? 1, fill: true, shade: sh });
      return true;
    }
    ctx.sprite(tile, key, tile.sx, tile.sy, { ...opt, light: undefined, steps: l.sky });
    const dark = DIM_FACTOR ** l.sky;
    const bright = DIM_FACTOR ** lo;
    const a = steps.map((s) => (bright - dark <= 0 ? 0 : (DIM_FACTOR ** s - dark) / (bright - dark)));
    const sh = shadeOf(a[0] as number, a[1] as number, a[2] as number, a[3] as number);
    const wash = ctx.palette.lit(mix(0, color, 0.82), lo, 0);
    if (sh !== null) ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy, w: ISO_TILE_W, h: ISO_TILE_H, color: wash, alpha: (opt['alpha'] as number) ?? 1, fill: true, shade: sh });
    return true;
  };
}
