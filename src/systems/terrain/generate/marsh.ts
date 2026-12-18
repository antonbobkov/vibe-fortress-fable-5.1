/**
 * The marsh of a wetland: shallow pools in the hollows of its ground, wet mud round them and bare
 * mud banks beside them. `03-terrain-and-mining.md` § Local map generation, stage 2b (the pools,
 * after the rivers), the water pass (their water) and stage 9a (the mud, after the vegetation);
 * the reeds come by stage 10's conversions, as beside any water.
 */
import { FluidType, Map3D, TileFlag, TileKind } from '@core/map3d';
import { noise2 } from '@core/noise';
import { MARSH_BANK_RADIUS, MARSH_EDGE_MARGIN, MARSH_POOL_LEVEL, MARSH_POOL_PERMILLE, MARSH_WET_RADIUS } from '../constants';
import { COL_LAKE, COL_RIVER, stageStream, type LocalGen } from './common';

/** The biomes whose ground is a marsh. */
const MARSH_BIOMES: ReadonlySet<string> = new Set(['wetland']);

/** Whether a biome's ground is a marsh, with shallow pools (stage 2b). */
export function marshBiome(biome: string): boolean {
  return MARSH_BIOMES.has(biome);
}

const N8: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

const wet = (g: LocalGen, c: number): boolean => ((g.colFlags[c] as number) & (COL_RIVER | COL_LAKE)) !== 0;

/**
 * Stage 2b: on a marsh biome, `MARSH_POOL_PERMILLE` of the dry columns become pools one level deep.
 * A candidate is a dry soil column at least `MARSH_EDGE_MARGIN` from every edge whose eight
 * neighbours are dry and none lower (a hollow or a flat, so the water stands); candidates are
 * ranked by a patch field (stream `terrain.marsh`; two octaves, periods 7 and 3, weights 0.7 and
 * 0.3) raised 25 for each level the neighbours stand above it, ties by column, and the first are
 * lowered one level and marked as lake, their water surface the old ground.
 */
export function stageMarshPools(g: LocalGen): void {
  if (!MARSH_BIOMES.has(g.spec.biome)) return;
  const salt = stageStream(g.s, 'terrain.marsh').nextU32();
  const candidates: { c: number; score: number }[] = [];
  let land = 0;
  for (let c = 0; c < g.w * g.h; c += 1) if (!wet(g, c)) land += 1;
  for (let y = MARSH_EDGE_MARGIN; y < g.h - MARSH_EDGE_MARGIN; y += 1) {
    for (let x = MARSH_EDGE_MARGIN; x < g.w - MARSH_EDGE_MARGIN; x += 1) {
      const c = y * g.w + x;
      if (wet(g, c) || g.rocky[c] === 1 || g.beach[c] === 1) continue;
      const h = g.heights[c] as number;
      let contained = true;
      let around = 0;
      for (const [dx, dy] of N8) {
        const n = (y + dy) * g.w + x + dx;
        if ((g.heights[n] as number) < h || wet(g, n)) { contained = false; break; }
        around += (g.heights[n] as number) - h;
      }
      if (!contained) continue;
      candidates.push({ c, score: noise2(salt, x, y, [7, 3], [0.7, 0.3]) + around * 25 });
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.c - b.c);
  const take = Math.min(candidates.length, Math.round((land * MARSH_POOL_PERMILLE) / 1000));
  for (let k = 0; k < take; k += 1) {
    const c = (candidates[k] as { c: number }).c;
    const h = g.heights[c] as number;
    g.heights[c] = h - 1;
    g.waterTop[c] = h;
    g.colFlags[c] = (g.colFlags[c] as number) | COL_LAKE;
    g.marsh[c] = 1;
  }
}

/** After the water pass: a marsh pool's water stands at `MARSH_POOL_LEVEL`, shallow enough to wade. */
export function fillMarshPools(g: LocalGen): void {
  const shallow = Map3D.packFluid(MARSH_POOL_LEVEL, FluidType.Water);
  for (let c = 0; c < g.w * g.h; c += 1) {
    if (g.marsh[c] !== 1) continue;
    g.map.fluid[g.map.index(c % g.w, Math.floor(c / g.w), g.heights[c] as number)] = shallow;
  }
}

/**
 * Stage 9a, after the vegetation: every surface `floor` within `MARSH_WET_RADIUS` (Chebyshev) of a
 * marsh pool is mud (04 § Mud); within `MARSH_BANK_RADIUS` it is bare mud, its grass taken.
 */
export function stageMarshBanks(g: LocalGen): void {
  const map = g.map;
  const r = MARSH_WET_RADIUS;
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      const c = y * g.w + x;
      if (g.marsh[c] === 1) continue;
      let d = r + 1;
      for (let dy = -r; dy <= r && d > 1; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h || g.marsh[ny * g.w + nx] !== 1) continue;
          d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
        }
      }
      if (d > r) continue;
      const i = map.index(x, y, g.heights[c] as number);
      if (map.kindAt(i) !== TileKind.Floor) continue;
      let flags = (map.flags[i] as number) | TileFlag.Mud;
      if (d <= MARSH_BANK_RADIUS) flags &= ~TileFlag.Grass;
      map.flags[i] = flags;
    }
  }
}
