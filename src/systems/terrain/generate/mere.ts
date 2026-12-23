/**
 * The black mere of a `black_mere` map: `03-terrain-and-mining.md` § Local map generation, stage 2d,
 * and § The black mere; `algorithms/local-map-generation.md`. A second lake, on the half of the map
 * far from the arrival edge, in banks of bare peat, and the bog bodies it holds. Everything it draws
 * comes from its own stream (`terrain.mere`), which no other map draws, and its water stands at a
 * level of its own, so the map's river, lake and sea are what they would be without it.
 */

import { envNumber } from '@core/dead-off';
import { TileFlag, TileKind } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { TileIndex } from '@core/types';
import {
  MERE_BODIES_MAX,
  MERE_BODIES_MIN,
  MERE_CLEARANCE,
  MERE_CLEARANCE_MIN,
  MERE_FIND_QUALITY,
  MERE_MIDDLE,
  MERE_PEAT_RING,
  MERE_RADIUS_MAX,
  MERE_RADIUS_MIN,
} from '../constants';
import { COL_LAKE, COL_RIVER, hasTrait, materialIndex, stageStream, type LocalGen } from './common';
import { carveLake, cutLakeSteps, discColumns, waterSurface, type Point } from './rivers';

/** The trait whose map has the mere. */
export const BLACK_MERE = 'black_mere';
/** The material of the mere's bed and banks. */
export const MERE_SOIL = 'peat';
/** What may lie with a bog body, one drawn for each. */
export const MERE_FINDS: readonly { readonly type: string; readonly material: string }[] = [
  { type: 'ring', material: 'gold' },
  { type: 'amulet', material: 'gold' },
  { type: 'ring', material: 'bronze' },
  { type: 'amulet', material: 'bronze' },
];

/** A thing that lies with a bog body when the mere gives it up. */
export interface MereFind {
  readonly type: string;
  readonly material: string;
  readonly quality: number;
}

/** One of the mere's dead, still in the mere: the bank tile it comes up on and what lies with it. */
export interface MereBody {
  readonly tile: TileIndex;
  readonly find: MereFind;
}

/** The mere as generation leaves it, for 03's state. */
export interface MereRecord {
  /** The surface water tile of its middle column. */
  readonly centre: TileIndex;
  /** The surface water tile of each of its columns, ascending. */
  readonly tiles: readonly TileIndex[];
  readonly bodies: readonly MereBody[];
}

/** The mere while the map is made: its disc and its stream, whose next draws are the bodies'. */
export interface MereWork {
  readonly center: Point;
  readonly disc: ReadonlySet<number>;
  readonly st: RngStream;
}

const wet = (g: LocalGen, c: number): boolean => ((g.colFlags[c] as number) & (COL_RIVER | COL_LAKE)) !== 0;

/** The least number of steps (eight ways) from each column to the nearest wet one; the map's size with no water. */
function stepsToWater(g: LocalGen): Int16Array {
  const out = new Int16Array(g.w * g.h).fill(g.w + g.h);
  let frontier: number[] = [];
  for (let c = 0; c < out.length; c += 1) {
    if (!wet(g, c)) continue;
    out[c] = 0;
    frontier.push(c);
  }
  for (let d = 1; frontier.length > 0; d += 1) {
    const next: number[] = [];
    for (const c of frontier) {
      const x = c % g.w;
      const y = Math.floor(c / g.w);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
          const n = ny * g.w + nx;
          if ((out[n] as number) <= d) continue;
          out[n] = d;
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return out;
}

/** Whether a point lies in the half of the map far from the arrival edge. */
function farHalf(g: LocalGen, x: number, y: number): boolean {
  switch (g.spec.arrivalEdge) {
    case 'n': return y * 2 >= g.h;
    case 's': return y * 2 < g.h - 1;
    case 'w': return x * 2 >= g.w;
    case 'e': return x * 2 < g.w - 1;
  }
}

/** How uneven the ground of a disc and its bank is: the sum, over its columns, of their height above the lowest. */
function unevenness(g: LocalGen, x: number, y: number, r: number): number {
  let low = 0x7fff;
  let sum = 0;
  let n = 0;
  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      if (dx * dx + dy * dy > r * r) continue;
      const h = g.heights[(y + dy) * g.w + x + dx] as number;
      low = Math.min(low, h);
      sum += h;
      n += 1;
    }
  }
  return sum - low * n;
}

/** The centres that fit a mere of radius `r` with `clear` dry tiles round it, in column order. */
function centres(g: LocalGen, dist: Int16Array, r: number, clear: number): number[] {
  const out: number[] = [];
  const m = r + clear;
  for (let y = m; y < g.h - m; y += 1) {
    for (let x = m; x < g.w - m; x += 1) {
      const c = y * g.w + x;
      if (Math.max(Math.abs(x - (g.w >> 1)), Math.abs(y - (g.h >> 1))) < envNumber('MERE_MIDDLE', MERE_MIDDLE)) continue;
      if (farHalf(g, x, y) && (dist[c] as number) > m) out.push(c);
    }
  }
  return out;
}

/**
 * Stage 2d. The radius is drawn first; the centre is drawn among the flattest quarter of the places
 * that fit, so the mere lies in level ground and not at the bottom of a pit. Where none fits, the
 * radius falls to the least, then the clearance; a map with no place even then has no mere. It is
 * carved, and its drinking steps cut, as the lake is.
 */
export function stageMere(g: LocalGen): void {
  if (!hasTrait(g, BLACK_MERE)) return;
  const st = stageStream(g.s, 'terrain.mere');
  const drawn = st.int(MERE_RADIUS_MIN, MERE_RADIUS_MAX);
  const dist = stepsToWater(g);
  let r = drawn;
  let found: number[] = [];
  for (let clear = MERE_CLEARANCE; clear >= MERE_CLEARANCE_MIN && found.length === 0; clear -= 1) {
    for (r = drawn; r >= MERE_RADIUS_MIN; r -= 1) {
      found = centres(g, dist, r, clear);
      if (found.length > 0) break;
    }
  }
  if (found.length === 0) return;
  const ranked = found
    .map((c) => ({ c, score: unevenness(g, c % g.w, Math.floor(c / g.w), r + 1) }))
    .sort((a, b) => a.score - b.score || a.c - b.c);
  const c = ranked[st.int(0, Math.ceil(ranked.length / 4) - 1)]?.c as number;
  const center = { x: c % g.w, y: Math.floor(c / g.w) };
  const disc = discColumns(g, center, r);
  const surface = waterSurface(g, [...disc]);
  carveLake(g, disc, surface);
  cutLakeSteps(g, center, surface);
  g.mereWork = { center, disc, st };
}

/** The dry columns within `reach` tiles (Euclid) of the mere's disc, in column order. */
function bank(g: LocalGen, work: MereWork, reach: number): number[] {
  const near = new Set<number>();
  for (const c of work.disc) {
    const x = c % g.w;
    const y = Math.floor(c / g.w);
    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (dx * dx + dy * dy > reach * reach || nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
        const n = ny * g.w + nx;
        if (!work.disc.has(n) && !wet(g, n)) near.add(n);
      }
    }
  }
  return [...near].sort((a, b) => a - b);
}

/**
 * After the columns are built: the mere's bed is peat, and so are the ground of every column
 * within `MERE_PEAT_RING` of it, bare rock too, and the soil under that. Draws nothing.
 */
export function layPeat(g: LocalGen): void {
  const work = g.mereWork;
  if (work === null) return;
  const map = g.map;
  const peat = materialIndex(g, MERE_SOIL);
  const materials = g.registry.table<{ id: string; class: string }>('materials');
  for (const c of [...work.disc].sort((a, b) => a - b)) map.material[map.index(c % g.w, Math.floor(c / g.w), g.heights[c] as number)] = peat;
  for (const c of bank(g, work, MERE_PEAT_RING)) {
    const x = c % g.w;
    const y = Math.floor(c / g.w);
    for (let z = g.heights[c] as number; z > 0; z -= 1) {
      const i = map.index(x, y, z);
      if (z < (g.heights[c] as number) && materials.byIndex(map.materialAt(i))?.class !== 'soil') break;
      map.material[i] = peat;
    }
  }
}

/** Stage 9a, after the vegetation: the peat of the bank is bare, its grass taken. Draws nothing. */
export function bareMereBank(g: LocalGen): void {
  const work = g.mereWork;
  if (work === null) return;
  const peat = materialIndex(g, MERE_SOIL);
  for (const c of bank(g, work, MERE_PEAT_RING)) {
    const i = g.map.index(c % g.w, Math.floor(c / g.w), g.heights[c] as number);
    if (g.map.materialAt(i) === peat) g.map.flags[i] = (g.map.flags[i] as number) & ~TileFlag.Grass;
  }
}

/**
 * At the end of stage 10, when the ground is what it will be: the bog bodies, on the mere's stream.
 * Their number, then for each a tile of the bank beside the water (a dry floor, no two the same) and
 * a find. They are no items until the mere gives them up (18).
 */
export function layMereBodies(g: LocalGen): void {
  const work = g.mereWork;
  if (work === null) return;
  const { map } = g;
  const { st } = work;
  const surfaceTile = (c: number): TileIndex => map.index(c % g.w, Math.floor(c / g.w), g.heights[c] as number);
  const free = (reach: number): TileIndex[] => bank(g, work, reach).map(surfaceTile)
    .filter((i) => (map.kindAt(i) === TileKind.Floor || map.kindAt(i) === TileKind.Ramp) && map.fluidLevelAt(i) === 0);
  const n = st.int(MERE_BODIES_MIN, MERE_BODIES_MAX);
  let tiles = free(1);
  if (tiles.length < n) tiles = free(MERE_PEAT_RING);
  const bodies: MereBody[] = [];
  for (let k = 0; k < n && tiles.length > 0; k += 1) {
    const tile = tiles.splice(st.int(0, tiles.length - 1), 1)[0] as TileIndex;
    bodies.push({ tile, find: { ...st.pick(MERE_FINDS), quality: MERE_FIND_QUALITY } });
  }
  const top = (x: number, y: number): TileIndex => map.index(x, y, (g.waterTop[y * g.w + x] as number) - 1);
  g.mere = {
    centre: top(work.center.x, work.center.y),
    tiles: [...work.disc].map((c) => top(c % g.w, Math.floor(c / g.w))).sort((a, b) => a - b),
    bodies,
  };
}
