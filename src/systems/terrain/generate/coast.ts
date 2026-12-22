/**
 * The sea of a coast or an island: open water along every sea edge of the map (`LocalMapSpec.seaEdges`:
 * those whose neighbour on the world map is ocean, an island keeping one as land), and a shore of sand
 * above it. Every arrival comes in over a land edge (02). `03-terrain-and-mining.md` § Local map generation, stage 2c (with stage 2's water
 * surface), stage 3 (the sand) and stage 9 (a bare shore).
 */
import { FIXED_SCALE } from '@core/fixed';
import { noise2 } from '@core/noise';
import type { Edge } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import {
  SEA_BAND,
  SEA_BAND_JITTER,
  SEA_BAND_PERIOD,
  SEA_BEACH,
  SEA_COAST_RUN,
  SEA_DEPTH,
  SEA_SHELF,
} from '../constants';
import { COL_LAKE, COL_RIVER, COL_SEA, COL_SINK, COL_SOURCE, stageStream, type LocalGen } from './common';

/** The edges in the order their coastlines draw on the stream. */
const EDGE_ORDER: readonly Edge[] = ['n', 'e', 's', 'w'];

const N8: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** The edges a spec's map has sea along, in `EDGE_ORDER`. */
export function seaEdgesOfSpec(spec: Pick<LocalMapSpec, 'seaEdges'>): Edge[] {
  const sea = spec.seaEdges ?? [];
  return EDGE_ORDER.filter((e) => sea.includes(e));
}

/** A column's distance in from an edge (0 on the edge's own row or column). */
export function inwardOf(w: number, h: number, x: number, y: number, edge: Edge): number {
  return edge === 'n' ? y : edge === 's' ? h - 1 - y : edge === 'w' ? x : w - 1 - x;
}

/** A column's place along an edge. */
function alongOf(x: number, y: number, edge: Edge): number {
  return edge === 'n' || edge === 's' ? x : y;
}

/**
 * Stage 2c, before the water surface is found: the sea's columns, 1 where sea. Along each sea edge,
 * in `EDGE_ORDER`, a band whose width at each place along the edge is `SEA_BAND` plus up to
 * `SEA_BAND_JITTER` either way, from a field on the stage's stream (`terrain.coast`; one octave of
 * period `SEA_BAND_PERIOD`, its own salt per edge); a column in any band is sea. Null when the map
 * has no sea.
 */
export function seaColumns(g: LocalGen): Uint8Array | null {
  const edges = seaEdgesOfSpec(g.spec);
  if (edges.length === 0) return null;
  const st = stageStream(g.s, 'terrain.coast');
  const sea = new Uint8Array(g.w * g.h);
  for (const e of edges) {
    const salt = st.nextU32();
    const length = e === 'n' || e === 's' ? g.w : g.h;
    const width: number[] = [];
    for (let a = 0; a < length; a += 1) {
      // `noise2` is a `Fixed` 0 … 1: a jitter of −J … +J columns round SEA_BAND.
      const n = noise2(salt, a, 0, [SEA_BAND_PERIOD], [1]);
      width.push(SEA_BAND + Math.round(((n - FIXED_SCALE / 2) * 2 * SEA_BAND_JITTER) / FIXED_SCALE));
    }
    for (let y = 0; y < g.h; y += 1) {
      for (let x = 0; x < g.w; x += 1) {
        if (inwardOf(g.w, g.h, x, y, e) < (width[alongOf(x, y, e)] as number)) sea[y * g.w + x] = 1;
      }
    }
  }
  return sea;
}

/** Chebyshev steps from every column to the nearest column with `from[c] === 1` (`-1` where none). */
function distanceFrom(g: LocalGen, from: Uint8Array, through: (c: number) => boolean): Int16Array {
  const d = new Int16Array(g.w * g.h).fill(-1);
  const queue: number[] = [];
  for (let c = 0; c < g.w * g.h; c += 1) {
    if (from[c] === 1) {
      d[c] = 0;
      queue.push(c);
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const c = queue[head] as number;
    const x = c % g.w;
    const y = Math.floor(c / g.w);
    for (const [dx, dy] of N8) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
      const n = ny * g.w + nx;
      if (d[n] !== -1 || !through(n)) continue;
      d[n] = (d[c] as number) + 1;
      queue.push(n);
    }
  }
  return d;
}

/**
 * Stage 2c, after the rivers and the lake are carved, at the map's one water surface: the coast
 * comes down to the sea, which is carved below it.
 *
 * - Every dry column `d` steps from the sea (Chebyshev) stands no higher than the water surface plus
 *   `floor((d − 1) / SEA_COAST_RUN)`: the bank is one level above the water, and the ground climbs a
 *   level every `SEA_COAST_RUN` columns inland, so no cliff faces the sea. Lowering only.
 * - The dry columns within `SEA_BEACH` of the sea are the shore: sand (stage 3), with no tree, shrub,
 *   grass or boulder (stage 9).
 * - A sea column `k` steps from the land has its bed `min(SEA_DEPTH, 1 + floor((k − 1) / SEA_SHELF))`
 *   levels below the water surface, so the sea shelves down from the shore; its water is level 7 to
 *   one level below the surface, as a river's, over a bed of sand. The sea's columns on the map's edge
 *   are `source`, so the sea stays full; a river that runs out into the sea has no sinks there.
 */
export function carveSea(g: LocalGen, sea: Uint8Array, surface: number): void {
  const wetRiver = (c: number): boolean => ((g.colFlags[c] as number) & (COL_RIVER | COL_LAKE)) !== 0;
  const fromSea = distanceFrom(g, sea, (c) => sea[c] !== 1);
  for (let c = 0; c < g.w * g.h; c += 1) {
    const d = fromSea[c] as number;
    if (sea[c] === 1 || d < 1 || wetRiver(c)) continue;
    const cap = surface + Math.floor((d - 1) / SEA_COAST_RUN);
    if ((g.heights[c] as number) > cap) g.heights[c] = cap;
    if (d <= SEA_BEACH) {
      g.beach[c] = 1;
      g.bare[c] = 1;
    }
  }
  const land = new Uint8Array(g.w * g.h);
  for (let c = 0; c < g.w * g.h; c += 1) land[c] = sea[c] === 1 ? 0 : 1;
  const fromLand = distanceFrom(g, land, (c) => sea[c] === 1);
  const edges = seaEdgesOfSpec(g.spec);
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      const c = y * g.w + x;
      if (sea[c] !== 1) continue;
      const k = Math.max(1, fromLand[c] as number);
      const bed = surface - Math.min(SEA_DEPTH, 1 + Math.floor((k - 1) / SEA_SHELF));
      if ((g.heights[c] as number) > bed) g.heights[c] = bed;
      g.waterTop[c] = surface;
      let flags = ((g.colFlags[c] as number) | COL_LAKE | COL_SEA) & ~(COL_RIVER | COL_SINK);
      if (edges.some((e) => inwardOf(g.w, g.h, x, y, e) === 0)) flags |= COL_SOURCE;
      g.colFlags[c] = flags;
    }
  }
}
