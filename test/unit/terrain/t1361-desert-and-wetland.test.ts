/**
 * T-1361: a desert's surface is sand with no grass; a wetland's ground has shallow marsh pools with
 * reeds, mud round them and bare mud banks (03 § Local map generation, stages 2b and 9c). Play-test
 * 26's sites of seed deep-8980-1: Crackmoor (region 477, desert) and Mirereach (region 553, wetland).
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { FluidType, TileFlag, TileKind } from '@core/map3d';
import { localMapSpec } from '@systems/embark/spec';
import { siteSummary } from '@systems/embark/site';
import { MARSH_POOL_LEVEL } from '@systems/terrain/constants';
import { generateLocalMap } from '@systems/terrain/generate';
import { generate } from '@systems/worldgen';

const registry = contentRegistry();
const world = generate('deep-8980-1', WORLD_SIZE_STANDARD, registry);

function site(regionId: number) {
  const spec = localMapSpec(world, regionId, registry);
  const { map } = generateLocalMap(spec, registry);
  const surface = (x: number, y: number): number => map.index(x, y, map.columnSurfaceZ(x, y));
  return { spec, map, surface };
}

describe('T-1361 a desert draws as sand', () => {
  it('Crackmoor: no grass on the surface, and every soil floor is sand', () => {
    const { spec, map, surface } = site(477);
    expect(spec.biome).toBe('desert');
    const materials = registry.table<{ id: string; class: string }>('materials');
    const sand = materials.index('sand');
    let floors = 0;
    for (let y = 0; y < map.h; y += 1) {
      for (let x = 0; x < map.w; x += 1) {
        const i = surface(x, y);
        expect((map.flagsAt(i) & TileFlag.Grass) !== 0).toBe(false);
        if (map.kindAt(i) !== TileKind.Floor || materials.byIndex(map.materialAt(i))?.class !== 'soil') continue;
        floors += 1;
        expect(map.materialAt(i)).toBe(sand);
      }
    }
    expect(floors).toBeGreaterThan(1000);
    expect(siteSummary(spec, registry).grass).toBe(false);
  });
});

describe('T-1361 a wetland gets marsh pools and wet ground', () => {
  it('Mirereach: shallow pools, reeds by them, mud round them and no grass on their banks', () => {
    const { spec, map, surface } = site(553);
    expect(spec.biome).toBe('wetland');
    const reed = registry.table('materials').index('reed_bed');
    const pools = new Set<number>();
    for (let y = 0; y < map.h; y += 1) {
      for (let x = 0; x < map.w; x += 1) {
        const i = surface(x, y);
        if (map.fluidTypeAt(i) === FluidType.Water && map.fluidLevelAt(i) === MARSH_POOL_LEVEL) pools.add(y * map.w + x);
      }
    }
    // About a tenth of the dry ground.
    expect(pools.size).toBeGreaterThan(500);
    let banks = 0;
    let reeds = 0;
    for (let y = 1; y < map.h - 1; y += 1) {
      for (let x = 1; x < map.w - 1; x += 1) {
        if (pools.has(y * map.w + x)) continue;
        let beside = false;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (pools.has((y + dy) * map.w + x + dx)) beside = true;
        if (!beside) continue;
        const i = surface(x, y);
        if (map.kindAt(i) !== TileKind.Floor) continue;
        banks += 1;
        expect((map.flagsAt(i) & TileFlag.Mud) !== 0).toBe(true);
        expect((map.flagsAt(i) & TileFlag.Grass) !== 0).toBe(false);
      }
    }
    expect(banks).toBeGreaterThan(100);
    // Reeds grow on the grass a little way from the pools (stage 10's `near_water`), as by any water.
    for (let i = 0; i < map.kind.length; i += 1) if (map.kindAt(i) === TileKind.Shrub && map.materialAt(i) === reed) reeds += 1;
    expect(reeds).toBeGreaterThan(20);
    const summary = siteSummary(spec, registry);
    expect(summary.water.marsh).toBe(true);
    expect(summary.lacks).not.toContain('water');
  });
});
