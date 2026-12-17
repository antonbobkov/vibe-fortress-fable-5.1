/**
 * T-1283 and T-1286 mock-up options (not for master): the code the source hooks of `patches.mjs`
 * call, switched per picture by `globalThis.__tlook`. Nothing here changes the game.
 */

import { TileKind } from '@core/map3d';
import { ISO_FIRE_LIGHT_ADD, ISO_FIRE_LIGHT_COLOR, ISO_FIRE_LIGHT_PARTS } from '@render/constants';
import { blend, type Rgb } from '@render/palette';
import { worldDelta } from '@render/iso/projection';
import type { LayerContext, LayerTile } from '@render/iso/renderer';
import type { SceneTerrain } from '@render/scene/types';

type G = Record<string, any>;
const g = (): G => (globalThis as unknown as { __tlook: G }).__tlook;

/** A 4 × 4 ordered (Bayer) threshold, 0 … 15. */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** A tile's light in parts, or null for a tile that stops the light (a wall) or lies off the map. */
function partAt(ctx: LayerContext, x: number, y: number, z: number): number | null {
  const map = ctx.readers.map;
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return null;
  const plane = map.w * map.h;
  const i = z * plane + y * map.w + x;
  if (map.kindAt(i) === TileKind.Wall) return null;
  return g().fire?.at(i, plane) ?? 0;
}

/**
 * The light at one of a tile's view corners `(a, b)` (0 or 1 along u and v): the mean of the four
 * view tiles round it that are not walls.
 */
function cornerLight(ctx: LayerContext, tile: LayerTile, a: number, b: number): number {
  let sum = 0;
  let n = 0;
  for (const du of [a - 1, a]) {
    for (const dv of [b - 1, b]) {
      const d = worldDelta(du, dv, ctx.turn);
      const p = partAt(ctx, tile.x + d.dx, tile.y + d.dy, tile.z);
      if (p === null) continue;
      sum += p;
      n += 1;
    }
  }
  return n === 0 ? 0 : sum / n;
}

/**
 * A lit floor's light over it, world pixel by pixel: the light at each pixel blended from the
 * diamond's four corners (`corners`), drawn as the fire's colour at `ISO_FIRE_LIGHT_ADD` of it;
 * `dither` quantizes it to the light's parts by a 4 × 4 ordered dither instead.
 */
export function floorLight(dither: boolean): (ctx: LayerContext, tile: LayerTile) => void {
  return (ctx, tile) => {
    const c00 = cornerLight(ctx, tile, 0, 0);
    const c10 = cornerLight(ctx, tile, 1, 0);
    const c01 = cornerLight(ctx, tile, 0, 1);
    const c11 = cornerLight(ctx, tile, 1, 1);
    if (c00 + c10 + c01 + c11 === 0) return;
    // By a clear day outdoors the light warms a share only (the tile's warmth over its part).
    const own = g().fire?.at(tile.i, ctx.readers.map.w * ctx.readers.map.h) ?? 0;
    const share = own > 0 ? (tile.light ?? 0) / own : 1;
    const x0 = Math.floor(tile.sx - 16);
    const y0 = Math.floor(tile.sy - 12);
    for (let wy = y0; wy < y0 + 24; wy += 1) {
      for (let wx = x0; wx < x0 + 32; wx += 1) {
        const dx = wx + 0.5 - tile.sx;
        const dy = wy + 0.5 - tile.sy;
        if (Math.abs(dx) / 16 + Math.abs(dy) / 12 >= 1) continue;
        const fu = Math.min(1, Math.max(0, (dx / 16 + dy / 12) / 2 + 0.5));
        const fv = Math.min(1, Math.max(0, (dy / 12 - dx / 16) / 2 + 0.5));
        let l = (1 - fu) * (1 - fv) * c00 + fu * (1 - fv) * c10 + (1 - fu) * fv * c01 + fu * fv * c11;
        if (dither) {
          const t = ((BAYER4[(((wy % 4) + 4) % 4) * 4 + (((wx % 4) + 4) % 4)] as number) + 0.5) / 16;
          l = Math.floor(l + t);
        }
        if (l <= 0) continue;
        const alpha = ISO_FIRE_LIGHT_ADD * share * (l / ISO_FIRE_LIGHT_PARTS);
        ctx.push({ kind: 'line', x0: wx, y0: wy, x1: wx, y1: wy, color: ISO_FIRE_LIGHT_COLOR, alpha: Math.round(alpha * 64) / 64, dash: 0 });
      }
    }
  };
}

/** T-1286: the grass's season tints, the colour it leans toward and how far, by season (spring 0 … winter 3). */
export interface SeasonTints {
  readonly tint: readonly (Rgb | null)[];
  readonly alpha: readonly number[];
}

export function grassSeason(s: SeasonTints): (tone: Rgb, season: number) => Rgb {
  const memo = new Map<number, Rgb>();
  return (tone, season) => {
    const t = s.tint[season] ?? null;
    if (t === null) return tone;
    const key = tone * 4 + season;
    let c = memo.get(key);
    if (c === undefined) {
      c = blend(tone, t, s.alpha[season] as number);
      memo.set(key, c);
    }
    return c;
  };
}

/**
 * T-1286 B: out of spring and summer the meadow's flowers gone (autumn: half of them), and a share of
 * the tiles with dead tufts (the small flowers' picture in straw and brown).
 */
export function tufts(share: readonly number[], colours: readonly Rgb[]): (ctx: LayerContext, tile: LayerTile, t: SceneTerrain, s: { flower: Rgb | null; wet?: boolean }) => void {
  return (ctx, tile, t, s) => {
    const season = ctx.readers.calendar.season as number;
    const h = t.variant >>> 0;
    if (s.flower !== null && (season < 2 || (season === 2 && (h >>> 9) % 2 === 0))) {
      ctx.sprite(tile, 'tile:flowers/small', tile.sx, tile.sy, { variant: t.variant >>> 20, tint: s.flower });
      return;
    }
    const k = share[season] ?? 0;
    if (k <= 0 || ((h >>> 11) % 1000) / 1000 >= k) return;
    ctx.sprite(tile, 'tile:flowers/small', tile.sx, tile.sy, { variant: (h >>> 16) + 3, tint: colours[(h >>> 13) % colours.length] as Rgb });
  };
}
