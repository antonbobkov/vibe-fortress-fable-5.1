/**
 * Stage 6: caverns. `03-terrain-and-mining.md` § Local map generation stage 6;
 * `algorithms/local-map-generation.md` step 4.
 */

import {
  CAVERN_1_Z_MAX,
  CAVERN_1_Z_MIN,
  CAVERN_2_Z_MAX,
  CAVERN_2_Z_MIN,
  CAVERN_3_Z_MAX,
  CAVERN_3_Z_MIN,
  FLUID_MAX_LEVEL,
} from '@core/constants';
import { FIXED_SCALE, type Fixed } from '@core/fixed';
import { FluidType, Map3D, TileFlag, TileKind } from '@core/map3d';
import { noise3 } from '@core/noise';
import type { RngStream } from '@core/rng';
import type { TileIndex } from '@core/types';
import {
  CAVE_LOAM_PERMILLE,
  CAVERN_LAKE_PERCENT,
  CAVERN_OPEN_FRACTION_MAX,
  CAVERN_OPEN_FRACTION_MIN,
  DEEP_WELL_LAKE_PERCENT,
  DEEP_WELL_OPEN_FRACTION,
  FUNGAL_DEPTHS_OPEN_BONUS,
  MAGMA_POOL_PERMILLE,
  MAGMA_POOL_RADIUS_MAX,
  MAGMA_POOL_RADIUS_MIN,
  ROOST_PERMILLE,
} from '../constants';
import { hasTrait, materialIndex, stageStream, type LocalGen } from './common';
import { isRim } from './sea';
import { roostCeilingOver } from '../rules/transitions';

export const CAVERN_PERIODS: readonly number[] = [14, 6];
export const CAVERN_AMPS: readonly number[] = [70, 30];
export const CAVERN_LAKE_PERIOD = 10;

/** The z band of a cavern tier (1 shallowest, 3 deepest). */
export function cavernBand(tier: number): [number, number] {
  return tier === 1 ? [CAVERN_1_Z_MIN, CAVERN_1_Z_MAX] : tier === 2 ? [CAVERN_2_Z_MIN, CAVERN_2_Z_MAX] : [CAVERN_3_Z_MIN, CAVERN_3_Z_MAX];
}

/** The tier whose band holds z, or 0. */
export function cavernTierAt(z: number): number {
  for (let t = 1; t <= 3; t += 1) {
    const [lo, hi] = cavernBand(t);
    if (z >= lo && z <= hi) return t;
  }
  return 0;
}

/**
 * `CAVERN_OPEN_FRACTION`: 0.25 at deepness 0 to 0.55 at 255, `fungal_depths` +0.15, `deep_well`
 * cavern one 0.7. A `Fixed`, capped at 1.
 */
export function cavernOpenTarget(deepness: number, tier: number, traits: readonly string[]): Fixed {
  if (tier === 1 && traits.includes('deep_well')) return DEEP_WELL_OPEN_FRACTION;
  const base =
    CAVERN_OPEN_FRACTION_MIN + Math.floor(((CAVERN_OPEN_FRACTION_MAX - CAVERN_OPEN_FRACTION_MIN) * deepness) / 255);
  return Math.min(FIXED_SCALE, base + (traits.includes('fungal_depths') ? FUNGAL_DEPTHS_OPEN_BONUS : 0));
}

/**
 * The indices of the lowest `fraction` of `values` (ties by position): "a 3D noise field
 * thresholded so that roughly `CAVERN_OPEN_FRACTION` of the band is open" (docs/04-implementation/algorithms/local-map-generation.md).
 */
export function lowestFraction(values: readonly number[], fraction: Fixed): number[] {
  const order = values.map((_, k) => k).sort((a, b) => (values[a] as number) - (values[b] as number) || a - b);
  return order.slice(0, Math.floor((values.length * fraction) / FIXED_SCALE));
}

/** The dry `Floor` tiles of a disc at one level: what a magma pool rolled at `center` would take (`03` stage 6). */
export function poolFloors(g: LocalGen, center: TileIndex, radius: number): TileIndex[] {
  const map = g.map;
  const cx = map.xOf(center);
  const cy = map.yOf(center);
  const z = map.zOf(center);
  const out: TileIndex[] = [];
  for (let y = cy - radius; y <= cy + radius; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      if (!map.inBounds(x, y, z) || (x - cx) * (x - cx) + (y - cy) * (y - cy) > radius * radius) continue;
      const i = map.index(x, y, z);
      if (map.kindAt(i) === TileKind.Floor && map.fluidLevelAt(i) === 0) out.push(i);
    }
  }
  return out;
}

/** Whether the tile holds magma. */
function isMagma(map: Map3D, i: TileIndex): boolean {
  return i >= 0 && map.fluidLevelAt(i) > 0 && map.fluidTypeAt(i) === FluidType.Magma;
}

/**
 * Magma pools (`03` stage 6), sunk as the lakes are (T-1761): of the floors the discs took, each whose bed (the tile
 * under it) has rock at its four sides and rock or the Sea of Fire under it becomes `open` over a bed of full magma,
 * no source. Magma so has no floor beside it on its level, and lies still whatever is felled or built by it. A floor of
 * the third cavern right over the Sea of Fire is the Sea's own roof: it only opens, and the pool is the Sea. Not on a
 * map with a volcano, whose pipe stands higher than that floor and would well up through it. Every other floor stays.
 */
export function sinkPools(g: LocalGen, floors: readonly TileIndex[]): void {
  const map = g.map;
  const magma = Map3D.packFluid(FLUID_MAX_LEVEL, FluidType.Magma);
  // Judged on the rock as it stands, before any is sunk, as the lakes are.
  const sunk = Array.from(new Set(floors)).sort((a, b) => a - b).filter((f) => sinks(g, f));
  for (const f of sunk) {
    openFloor(map, f);
    const bed = map.below(f);
    if (map.kindAt(bed) !== TileKind.Wall) continue;
    map.kind[bed] = TileKind.Floor;
    map.fluid[bed] = magma;
  }
}

/** Whether a cavern floor may become a pool's (`sinkPools`). */
export function sinks(g: LocalGen, f: TileIndex): boolean {
  const map = g.map;
  const bed = map.below(f);
  if (bed < 0) return false;
  if (map.kindAt(bed) === TileKind.Open && isMagma(map, bed)) return !g.spec.volcano;
  const under = map.below(bed);
  return walledBed(map, bed) && under >= 0 && (map.kindAt(under) === TileKind.Wall || isMagma(map, under));
}

/** Whether a tile is rock with rock at its four sides: a fluid laid in it has nowhere to go. */
function walledBed(map: Map3D, bed: TileIndex): boolean {
  if (map.kindAt(bed) !== TileKind.Wall) return false;
  const { x, y, z } = map.unpack(bed);
  return CARDINAL.every(([dx, dy]) => map.inBounds(x + dx, y + dy, z) && map.kindAt(map.index(x + dx, y + dy, z)) === TileKind.Wall);
}

/** A cavern floor taken away for the bed under it. */
function openFloor(map: Map3D, f: TileIndex): void {
  map.kind[f] = TileKind.Open;
  map.material[f] = 0;
  map.flags[f] = (map.flags[f] as number) & ~TileFlag.Grass;
}

/**
 * Cavern lakes (`03` § Local map generation, stage 6): the lowest-noise `percent` of the band's
 * floors are the lake's candidates. A candidate is sunk one level when the rock under it and the
 * rock cardinally beside that tile are all `wall`, and no magma lies under it: the floor becomes `open` and the tile under it a
 * stone `floor`, the lake's bed, holding full water. Every bed's neighbours on its level are then
 * bed or wall, and nothing stands above the water's level, so the lake is at rest as generated and
 * stays as it is when a dig wakes it (04 § Waking a body). Returns the beds, ascending.
 */
export function sinkLakes(g: LocalGen, floors: readonly TileIndex[], tier: number, salt: number): TileIndex[] {
  const map = g.map;
  const lakeNoise = floors.map((i) => noise3(salt, map.xOf(i), map.yOf(i), map.zOf(i), [CAVERN_LAKE_PERIOD], [100]));
  const percent = tier === 1 && hasTrait(g, 'deep_well') ? DEEP_WELL_LAKE_PERCENT : CAVERN_LAKE_PERCENT;
  const candidates = lowestFraction(lakeNoise, percent * 10).map((k) => floors[k] as TileIndex);
  // Decide every candidate on the rock as carved, before any is sunk: a bed's neighbour is a wall
  // now, and stays a wall or becomes another bed.
  const sunk = candidates.filter((f) => {
    const bed = map.below(f);
    // Not over the Sea of Fire: water touching magma turns it to obsidian (04 § Water and magma contact).
    return bed >= 0 && walledBed(map, bed) && !isMagma(map, map.below(bed));
  });
  const water = Map3D.packFluid(FLUID_MAX_LEVEL, FluidType.Water);
  const beds: TileIndex[] = [];
  for (const f of sunk) {
    openFloor(map, f);
    const bed = map.below(f);
    map.kind[bed] = TileKind.Floor;
    map.fluid[bed] = water;
    beds.push(bed);
  }
  return beds.sort((a, b) => a - b);
}

const CARDINAL: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** One tier carved, handing back after each level of noise and after the carving: a survey takes it a piece at a time. */
function* carveTier(g: LocalGen, tier: number, st: RngStream): Generator<null> {
  const map = g.map;
  const [zmin, zmax] = cavernBand(tier);
  const salt = st.nextU32();
  const tiles: TileIndex[] = [];
  const values: number[] = [];
  for (let z = zmin; z <= zmax; z += 1) {
    for (let y = 0; y < g.h; y += 1) {
      for (let x = 0; x < g.w; x += 1) {
        if (isRim(g, x, y)) continue;
        tiles.push(map.index(x, y, z));
        values.push(noise3(salt, x, y, z, CAVERN_PERIODS, CAVERN_AMPS));
      }
    }
    yield null;
  }
  const open = lowestFraction(values, cavernOpenTarget(g.spec.deepness, tier, g.spec.traits));
  for (const k of open) {
    const i = tiles[k] as TileIndex;
    map.kind[i] = TileKind.Open;
    map.material[i] = 0;
  }
  g.cavernOpen[tier] = Math.floor((open.length * FIXED_SCALE) / Math.max(1, tiles.length));
  yield null;

  // "the tile below [an] open tile … becomes floor"; 60% of floors are cave loam with grass.
  const loam = materialIndex(g, 'cave_loam');
  const floors: TileIndex[] = [];
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      for (let z = zmin; z <= zmax; z += 1) {
        const i = map.index(x, y, z);
        if (map.kindAt(i) !== TileKind.Open) continue;
        const below = map.index(x, y, z - 1);
        if (map.kindAt(below) !== TileKind.Wall) continue;
        map.kind[below] = TileKind.Floor;
        if (st.chance(CAVE_LOAM_PERMILLE)) {
          map.material[below] = loam;
          map.flags[below] = (map.flags[below] as number) | TileFlag.Grass;
        }
        floors.push(below);
      }
    }
  }
  floors.sort((a, b) => a - b);

  sinkLakes(g, floors, tier, st.nextU32());

  // Magma pools in caverns two and three.
  if (tier >= 2) {
    const pools = new Set<TileIndex>();
    for (const f of floors) {
      if (map.kindAt(f) !== TileKind.Floor || map.fluidLevelAt(f) > 0 || pools.has(f)) continue;
      if (st.chance(MAGMA_POOL_PERMILLE)) for (const t of poolFloors(g, f, st.int(MAGMA_POOL_RADIUS_MIN, MAGMA_POOL_RADIUS_MAX))) pools.add(t);
    }
    sinkPools(g, [...pools]);
  }
  g.cavernFloors[tier] = floors.filter((i) => map.kindAt(i) === TileKind.Floor);
}

export function* stageCaverns(g: LocalGen): Generator<null> {
  for (let tier = 1; tier <= 3; tier += 1) yield* carveTier(g, tier, stageStream(g.s, `terrain.cavern${tier}`));
}


/**
 * After stage 6, on its own stream (`terrain.roosts`): each floor of cavern one and two under the
 * cavern's ceiling becomes a bat roost's drop tile with `ROOST_PERMILLE` (doubled by `fungal_depths`).
 * Nothing is drawn on the map, and no other stream draws differently.
 */
export function stageRoosts(g: LocalGen): void {
  const st = stageStream(g.s, 'terrain.roosts');
  const permille = ROOST_PERMILLE * (hasTrait(g, 'fungal_depths') ? 2 : 1);
  for (const tier of [1, 2]) {
    for (const i of g.cavernFloors[tier] ?? []) {
      if (roostCeilingOver(g.map, i) && st.chance(permille)) g.roosts.push(i);
    }
  }
  g.roosts.sort((a, b) => a - b);
}
