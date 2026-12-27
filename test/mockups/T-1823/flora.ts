/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1823, mock-up code, NOT FOR MASTER: where flowers grow in each of the three ways, and how a hive being placed shows them. */
import { FIXED_SCALE } from '@core/fixed';
import { flowerByHash, surfaceTileHash } from '@core/flowers';
import { TileFlag, TileKind } from '@core/map3d';
import { valueNoise2 } from '@core/noise';
import { ISO_TILE_H, ISO_TILE_W } from '@render/constants';
import { MOCK, type Stage } from './mock';
import type { Color } from './flowers';

export type Way = 'single' | 'drift' | 'clump';
/** The biome's flowers by season (a temperate forest): spring, summer, autumn. */
const BIOME: readonly (readonly Color[])[] = [['white', 'yellow', 'blue'], ['yellow', 'red', 'white'], ['violet', 'white', 'violet']];
/** The share of a temperate forest's grass that carries a flower today (regions-biomes-and-traits.md). */
export const SHARE = 12;
const DRIFT = 0x1823; const HUE = 0x1824;

export interface Flower { color: Color; thin: boolean; variant: number }

/** The flower of a grass tile in one of the ways, or null: a function of its place, as today. */
export function flowerOf(way: Way, x: number, y: number, z: number, season: number): Flower | null {
  const h = surfaceTileHash(x, y, z); const list = BIOME[Math.min(season, 2)] as readonly Color[];
  const pick = surfaceTileHash(y, x, z + 7);
  if (way === 'single') return flowerByHash(SHARE, h) ? { color: list[pick % list.length] as Color, thin: false, variant: h >>> 20 } : null;
  if (way === 'clump') return flowerByHash(SHARE, h) && pick % 5 < 3 ? { color: list[(pick >>> 3) % list.length] as Color, thin: false, variant: h >>> 20 } : null;
  const d = valueNoise2(DRIFT, x, y, 6, 1); const over = d - 690;
  if (over < 0) return null;
  // Whole in the middle of a drift, a scattering at its edge.
  if (over < 60 && (h >>> 8) % 100 < 45) return null;
  const hue = Math.floor((valueNoise2(HUE, x, y, 13, 1) * list.length) / (FIXED_SCALE + 1));
  const odd = (h >>> 16) % 7 === 0 ? 1 : 0;
  return { color: list[(hue + odd) % list.length] as Color, thin: over < 60, variant: h >>> 20 };
}

export interface Hive { x: number; y: number; z: number; r: number }
const GOLD = 0xffe070;

/** Whether the tile is grass that shows its flowers: as `plants.flowerAt`, with nothing standing there. */
export function meadow(map: any, i: number): boolean { return map.kindAt(i) === TileKind.Floor && (map.flagsAt(i) & (TileFlag.Grass | TileFlag.Outdoor)) === (TileFlag.Grass | TileFlag.Outdoor); }

export function grow(s: Stage, way: Way, o: { hive?: Hive; season: number; bare?: (x: number, y: number) => boolean }): { at: (x: number, y: number, z: number) => Flower | null; inReach: () => number } {
  const map = s.map; const anim = (f: Flower): string => (f.thin ? 'thin' : o.season === 2 ? 'late' : 'full');
  const at = (x: number, y: number, z: number): Flower | null => (meadow(map, map.index(x, y, z)) && o.bare?.(x, y) !== true ? flowerOf(way, x, y, z, o.season) : null);
  const near = (x: number, y: number, z: number): boolean => o.hive !== undefined && z === o.hive.z && Math.max(Math.abs(x - o.hive.x), Math.abs(y - o.hive.y)) <= o.hive.r;
  const lit = (ctx: any, tile: any): void => {
    // The flowers' ground in the bees' gold, with one edge round those that touch; the reach's edge as a zone's.
    const { x, y, z, sx, sy } = tile; const W = ISO_TILE_W / 2; const H = ISO_TILE_H / 2; const on = (a: number, b: number): boolean => near(a, b, z) && at(a, b, z) !== null;
    ctx.push({ kind: 'diamond', x: sx, y: sy, w: ISO_TILE_W, h: ISO_TILE_H, color: GOLD, alpha: 0.26, fill: true });
    const line = (x0: number, y0: number, x1: number, y1: number, into: number): void => { for (let k = 0; k < 2; k++) ctx.push({ kind: 'line', x0, y0: y0 + k * into, x1, y1: y1 + k * into, color: GOLD, alpha: 1, dash: 0 }); };
    if (!on(x - 1, y)) line(sx - W, sy, sx, sy - H, 1);
    if (!on(x, y - 1)) line(sx, sy - H, sx + W - 1, sy, 1);
    if (!on(x + 1, y)) line(sx, sy + H - 1, sx + W - 1, sy, -1);
    if (!on(x, y + 1)) line(sx - W, sy, sx, sy + H - 1, -1);
  };
  const rim = (ctx: any, tile: any): void => {
    const { x, y, z } = tile; const W = ISO_TILE_W / 2; const H = ISO_TILE_H / 2; const sx = tile.sx; const sy = tile.sy;
    const line = (x0: number, y0: number, x1: number, y1: number, into: number): void => { for (let k = 0; k < 2; k++) ctx.push({ kind: 'line', x0, y0: y0 + k * into, x1, y1: y1 + k * into, color: GOLD, alpha: 0.7, dash: 0 }); };
    if (!near(x - 1, y, z)) line(sx - W, sy, sx, sy - H, 1);
    if (!near(x, y - 1, z)) line(sx, sy - H, sx + W - 1, sy, 1);
    if (!near(x + 1, y, z)) line(sx, sy + H - 1, sx + W - 1, sy, -1);
    if (!near(x, y + 1, z)) line(sx - W, sy, sx, sy + H - 1, -1);
  };
  MOCK.flora = ((ctx: any, tile: any, _t: any, under: boolean) => {
    if (near(tile.x, tile.y, tile.z)) rim(ctx, tile);
    if (under) return; const f = at(tile.x, tile.y, tile.z); if (f === null) return;
    if (near(tile.x, tile.y, tile.z)) lit(ctx, tile);
    if (way !== 'clump') return;
  }) as never;
  MOCK.standing = ((ctx: any, tile: any) => {
    const f = at(tile.x, tile.y, tile.z); if (f === null) return;
    ctx.sprite(tile, `mock:flower/${way}/${f.color}`, tile.sx, tile.sy, { anim: anim(f), variant: f.variant });
  }) as never;
  return { at, inReach: () => { let n = 0; const h = o.hive; if (h !== undefined) for (let y = h.y - h.r; y <= h.y + h.r; y++) for (let x = h.x - h.r; x <= h.x + h.r; x++) if (at(x, y, h.z) !== null) n++; return n; } };
}
