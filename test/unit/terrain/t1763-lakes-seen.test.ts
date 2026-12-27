/**
 * T-1763: the lakes and the pools under the air a breach shows are seen with it, though their beds lie below the
 * cavern's band (`03` § Discovery); an older save's are seen on its load, once, and its half-seen halls whole; and Look
 * names the lake under the air (`24` § Inspection).
 */
import { describe, expect, it } from 'vitest';
import { HeadlessGame, regionSpec } from '@app/headless';
import { FluidType, TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { TerrainSystem } from '@systems/terrain';
import { cavernBand } from '@systems/terrain/generate/caverns';
import { cavernSight, wonderText } from '@ui/great-moments';
import { fluidText } from '@ui/panels/look';
import { strings } from '../ui/ui-fixture';

/** The fluid tiles nobody has seen under air that somebody has, in and under a cavern's band. */
function hidden(map: Map3D, cavern: number): TileIndex[] {
  const [lo, hi] = cavernBand(cavern);
  const level = map.w * map.h;
  const out: TileIndex[] = [];
  for (let i = Math.max(0, lo - 2) * level; i <= hi * level; i += 1) {
    const over = map.above(i);
    if (map.fluidLevelAt(i) > 0 && !map.hasFlag(i, TileFlag.Discovered) && map.kindAt(over) === TileKind.Open && map.hasFlag(over, TileFlag.Discovered)) out.push(i);
  }
  return out;
}

/** A wall of the band beside the hall that holds a sunk lake, or a pool (`type`), where a miner might break in. */
function brink(map: Map3D, cavern: number, type: FluidType): TileIndex {
  const [lo] = cavernBand(cavern);
  const level = map.w * map.h;
  const bed = Array.from({ length: level }, (_, c) => (lo - 2) * level + c)
    .find((i) => map.fluidLevelAt(i) > 0 && map.fluidTypeAt(i) === type && map.kindAt(map.above(i)) === TileKind.Open) as TileIndex;
  const air = new Set([map.above(map.above(bed))]);
  for (const t of air) for (const n of map.neighbors6(t)) {
    if (map.zOf(n) !== lo) continue;
    if (map.kindAt(n) === TileKind.Wall) return n;
    if (map.kindAt(n) === TileKind.Open) air.add(n);
  }
  throw new Error('no wall beside the cavern');
}

function game(): { g: HeadlessGame; terrain: TerrainSystem } {
  const g = new HeadlessGame({ seed: 't1763', world: 'local', embark: 'none', spec: regionSpec('t1763', { biome: 'temperate_forest', deepness: 200, wealth: 2, peril: 1 }) });
  return { g, terrain: g.terrain as TerrainSystem };
}

const floorsAt = (map: Map3D, z: number): TileIndex[] => {
  const level = map.w * map.h;
  return Array.from({ length: level }, (_, c) => z * level + c).filter((i) => map.kindAt(i) === TileKind.Floor && map.kindAt(map.above(i)) === TileKind.Open);
};

describe('T-1763 lakes under seen air', () => {
  it('no water and no magma lies unseen under the air a breach shows, in any of the three', () => {
    const { g, terrain } = game();
    for (const cavern of [1, 2, 3]) {
      const dug = brink(g.map, cavern, cavern === 3 ? FluidType.Magma : FluidType.Water);
      terrain.core.writeMany([{ tile: dug, kind: TileKind.Floor, material: g.map.materialAt(dug) }]);
      expect(terrain.core.checkBreach(dug)).toBe(cavern);
      terrain.core.discoverAround(dug);
      expect(hidden(g.map, cavern), `cavern ${cavern}`).toEqual([]);
    }
    // The water is there to be seen, and the great moment's line knows it: the first cavern's lakes lie under its band.
    const seen = Array.from({ length: g.map.w * g.map.h }, (_, c) => (cavernBand(1)[0] - 2) * g.map.w * g.map.h + c)
      .filter((i) => g.map.fluidLevelAt(i) > 0 && g.map.hasFlag(i, TileFlag.Discovered));
    expect(seen.length).toBeGreaterThan(50);
    expect(['lake', 'shrooms']).toContain(cavernSight(g.world.readers, 1));
    expect(cavernSight(g.world.readers, 3)).toBe('fire');
    // T-1786: where the surface has no water, the first look at a cavern's lakes says so; where it has some, nothing more.
    const said = strings.get('announce.cavern_wonder.water');
    expect(wonderText(g.world.readers, strings, 1, seen[0] as TileIndex)).toContain(said);
    (g.world.scheduler.byId('04') as unknown as { sim: { pour(i: TileIndex, level: number, magma: boolean, source: boolean): void } }).sim.pour((g.map.d - 1) * g.map.w * g.map.h, 3, false, false);
    expect(wonderText(g.world.readers, strings, 1, seen[0] as TileIndex)).not.toContain(said);
    const air = g.map.above(seen[0] as TileIndex);
    expect(fluidText(g.world.readers, strings, air)).toBe('a cavern lake, 7 deep, 1 level down');
    expect(fluidText(g.world.readers, strings, g.map.above(air))).toBe('a cavern lake, 7 deep, 2 levels down');
  });

  it('an older save has them seen on its load, and only a save that does not say so', () => {
    const { g, terrain } = game();
    const [lo] = cavernBand(1);
    const dug = brink(g.map, 1, FluidType.Water);
    expect(terrain.serialize().cavernsWhole).toBeUndefined();
    terrain.core.checkBreach(dug);
    const state = terrain.serialize();
    expect(state.cavernsWhole).toBe(true);
    // As the older build left it: the beds dark under the air.
    const level = g.map.w * g.map.h;
    for (let i = (lo - 2) * level; i < (lo - 1) * level; i += 1) if (g.map.fluidLevelAt(i) > 0) g.map.setFlag(i, TileFlag.Discovered, false);
    const dark = hidden(g.map, 1).length;
    expect(dark).toBeGreaterThan(50);
    terrain.deserialize(state, undefined as never);
    expect(hidden(g.map, 1)).toHaveLength(dark);
    const { cavernsWhole: _new, ...older } = state;
    terrain.deserialize(older, undefined as never);
    expect(hidden(g.map, 1)).toEqual([]);
    // A cavern nobody has seen stays so.
    expect(floorsAt(g.map, cavernBand(2)[0] - 1).some((i) => g.map.hasFlag(i, TileFlag.Discovered))).toBe(false);
  });
});
