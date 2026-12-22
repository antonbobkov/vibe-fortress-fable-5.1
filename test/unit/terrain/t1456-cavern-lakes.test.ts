/**
 * T-1456: cavern lakes are made at rest (`reports/audits/2026-12-22-playtest-30.md`, finding 2).
 * Generation filled each lake floor with full water through one above the band's lowest open
 * level: columns three levels tall in open air, which a dig woke and spread over the whole cavern
 * floor, too deep to walk. A lake is now one level of full water on a bed sunk below the cavern
 * floor, walled on its level (03 § Local map generation, stage 6), and the fluid rules leave it as
 * it is.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FLUID_DEEP_LEVEL, FLUID_MAX_LEVEL } from '@core/constants';
import { FluidType, TileKind, type Map3D } from '@core/map3d';
import { RngStream } from '@core/rng';
import type { TerrainApi } from '@core/system';
import type { TileIndex } from '@core/types';
import { FLAT_TEST_SPEC } from '@app/headless';
import { FluidSim } from '@systems/fluids';
import { generateLocalMap } from '@systems/terrain/generate';
import { cavernBand } from '@systems/terrain/generate/caverns';

const registry = contentRegistry();

/** Fungal Depths and Deep Well sites, and a plain one, at several deepnesses. */
const SITES: readonly { seed: string; traits: string[]; deepness: number }[] = [
  { seed: 't1456-fungal-1', traits: ['fungal_depths'], deepness: 120 },
  { seed: 't1456-fungal-2', traits: ['fungal_depths'], deepness: 230 },
  { seed: 't1456-well-1', traits: ['deep_well'], deepness: 130 },
  { seed: 't1456-well-2', traits: ['deep_well'], deepness: 40 },
  { seed: 't1456-plain', traits: [], deepness: 200 },
];

/** Water steps the test runs: 500 steps of 2 ticks, far past settling (`FLUID_SETTLE_STEPS`). */
const STEPS = 500;

/** The tiles of each cavern band from two below its floor level to its ceiling, by tier. */
function cavernTiles(map: Map3D, tier: number): TileIndex[] {
  const [lo, hi] = cavernBand(tier);
  const out: TileIndex[] = [];
  for (let z = lo - 2; z <= hi; z += 1) for (let c = 0; c < map.w * map.h; c += 1) out.push(z * map.w * map.h + c);
  return out;
}

function water(map: Map3D, i: TileIndex): number {
  return map.fluidTypeAt(i) === FluidType.Water ? map.fluidLevelAt(i) : 0;
}

/** A bare fluid simulation over a generated map: nothing blocks, nothing stands in the water. */
function simOver(map: Map3D, seed: string): FluidSim {
  const terrain: TerrainApi = {
    setKind: (i, kind, material) => map.setKind(i, kind, material),
    setFlag: (i, flag, value) => map.setFlag(i, flag, value),
    setDesignation: () => {},
  };
  return new FluidSim({
    map,
    rng: RngStream.forStream(seed, '04'),
    terrain: () => terrain,
    blocksFluidAt: () => false,
    blocksFallAt: () => false,
    mudMaterial: () => false,
    obsidian: 0,
    entitiesAt: () => [],
    creatureSize: () => -1,
    emit: () => {},
  });
}

describe('T-1456 cavern lakes are generated at rest', () => {
  it('woken, a fresh map\'s cavern water does not move: every tile keeps its level', () => {
    for (const site of SITES) {
      const { map } = generateLocalMap({ ...FLAT_TEST_SPEC, ...site }, registry);
      const tiles = [1, 2, 3].flatMap((tier) => cavernTiles(map, tier));
      const before = tiles.map((i) => water(map, i));
      const wet = tiles.filter((_, k) => (before[k] as number) > 0);
      expect(wet.length, site.seed).toBeGreaterThan(0);
      const sim = simOver(map, site.seed);
      // Every water tile of the caverns is woken, as a dig beside the lake wakes its body.
      for (const i of wet) sim.activate(i);
      for (let k = 0; k < STEPS; k += 1) sim.step(false);
      const moved = tiles.filter((i, k) => water(map, i) !== before[k]);
      expect([site.seed, moved.length]).toEqual([site.seed, 0]);
    }
  });

  it('a lake is one level of full water on a stone bed, walled on its level, under open air', () => {
    for (const site of SITES) {
      const { map, result } = generateLocalMap({ ...FLAT_TEST_SPEC, ...site }, registry, { until: 'caverns' });
      for (let tier = 1; tier <= 3; tier += 1) {
        const floors = result.cavernFloors[tier] ?? [];
        let beds = 0;
        for (const i of cavernTiles(map, tier)) {
          const level = water(map, i);
          if (level === 0) continue;
          beds += 1;
          expect(level).toBe(FLUID_MAX_LEVEL);
          expect(map.kindAt(i)).toBe(TileKind.Floor);
          const above = map.above(i);
          expect(map.kindAt(above)).toBe(TileKind.Open);
          expect(map.fluidLevelAt(above)).toBe(0);
          for (const n of map.neighbors6(i)) {
            if (map.zOf(n) !== map.zOf(i)) continue;
            expect(map.kindAt(n) === TileKind.Wall || water(map, n) === FLUID_MAX_LEVEL).toBe(true);
          }
        }
        // The lakes are still there: at least two thirds of the lake share of the floor (18%, Deep
        // Well's cavern one 60%) is lake. Cavern three's floor lies on the Sea of Fire, so only its
        // ledges hold lakes.
        if (tier === 3) continue;
        const share = tier === 1 && site.traits.includes('deep_well') ? 0.6 : 0.18;
        expect(beds, `${site.seed} cavern ${tier}`).toBeGreaterThan(((floors.length + beds) * share * 2) / 3);
      }
    }
  });

  it('the cavern floor stays dry ground: no floor of the band\'s own levels is deep water after the run', () => {
    const site = SITES[2] as (typeof SITES)[number];
    const { map, result } = generateLocalMap({ ...FLAT_TEST_SPEC, ...site }, registry);
    const sim = simOver(map, site.seed);
    for (let tier = 1; tier <= 3; tier += 1) for (const i of cavernTiles(map, tier)) if (water(map, i) > 0) sim.activate(i);
    for (let k = 0; k < STEPS; k += 1) sim.step(false);
    for (let tier = 1; tier <= 3; tier += 1) {
      const floors = (result.cavernFloors[tier] ?? []).filter((i) => map.kindAt(i) === TileKind.Floor);
      const deep = floors.filter((i) => water(map, i) >= FLUID_DEEP_LEVEL);
      expect([tier, deep.length]).toEqual([tier, 0]);
    }
  });
});
