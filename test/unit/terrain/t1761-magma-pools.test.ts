/**
 * T-1761: a cavern's magma pools are sunk one level, as its lakes are, so that nothing felled or built beside one
 * lets it out (`03` § Local map generation, stage 6); and a mark is no change to a fluid (`04` § Step algorithm), so
 * that a pool of an older save, which stands on the floor, lies still until something opens beside it. Magma that
 * runs out where dwarves walk is told (`04` § Magma where dwarves walk).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { FLUID_MAX_LEVEL } from '@core/constants';
import { Designation, FluidType, TileFlag, TileKind, type Map3D } from '@core/map3d';
import { RngStream } from '@core/rng';
import type { TerrainApi } from '@core/system';
import type { TileIndex } from '@core/types';
import { FluidSim } from '@systems/fluids';
import { generateLocalMap } from '@systems/terrain/generate';
import { cavernBand } from '@systems/terrain/generate/caverns';
import { AnnouncementLog } from '@ui/announcements';
import { letsMagmaOut } from '@ui/panels/designate';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

const SITES: readonly { seed: string; deepness: number; volcano?: boolean; traits?: string[]; wealth?: number }[] = [
  { seed: 't1761-a', deepness: 60 },
  { seed: 't1761-b', deepness: 200, wealth: 4 },
  { seed: 't1761-c', deepness: 255, traits: ['fungal_depths', 'wyrm_roost'] },
  { seed: 't1761-glass', deepness: 150, volcano: true, traits: ['glasslands'] },
];

const magma = (map: Map3D, i: TileIndex): number => (map.fluidTypeAt(i) === FluidType.Magma ? map.fluidLevelAt(i) : 0);

/** The magma of the caverns: from one level under the lowest floor of each to its ceiling, without the volcano's pipe. */
function poolTiles(map: Map3D, volcano: number): TileIndex[] {
  const out: TileIndex[] = [];
  for (const tier of [1, 2, 3]) {
    const [lo, hi] = cavernBand(tier);
    for (let z = lo - 2; z <= hi; z += 1) for (let c = 0; c < map.w * map.h; c += 1) {
      const i = z * map.w * map.h + c;
      if (volcano >= 0 && Math.max(Math.abs((c % map.w) - (volcano % map.w)), Math.abs(Math.floor(c / map.w) - Math.floor(volcano / map.w))) <= 6) continue;
      if (magma(map, i) > 0) out.push(i);
    }
  }
  return out;
}

function simOver(map: Map3D, seed: string): FluidSim {
  const terrain: TerrainApi = { setKind: (i, kind, m) => map.setKind(i, kind, m), setFlag: () => {}, setDesignation: () => {} };
  return new FluidSim({
    map, rng: RngStream.forStream(seed, '04'), terrain: () => terrain, blocksFluidAt: () => false, blocksFallAt: () => false,
    mudMaterial: () => false, obsidian: 0, entitiesAt: () => [], creatureSize: () => -1, emit: () => {},
  });
}

describe('T-1761 magma pools of a new map', () => {
  it('lie one level under the cavern floor, walled on their level, and do not move when every one is woken', () => {
    for (const site of SITES) {
      const { map, result } = generateLocalMap({ ...FLAT_TEST_SPEC, ...site }, contentRegistry());
      const pools = poolTiles(map, result.volcano).filter((i) => map.zOf(i) > 3 || map.kindAt(map.above(i)) === TileKind.Open);
      expect(pools.length, site.seed).toBeGreaterThan(0);
      for (const i of pools) {
        expect(magma(map, i)).toBe(FLUID_MAX_LEVEL);
        // Open air over it, or the floor a feature laid over the pool later; never more magma standing up.
        expect(map.fluidLevelAt(map.above(i))).toBe(0);
        const { x, y, z } = map.unpack(i);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const n = map.index(x + dx, y + dy, z);
          expect(map.kindAt(n) === TileKind.Wall || magma(map, n) === FLUID_MAX_LEVEL, `${site.seed} ${x + dx},${y + dy},${z}`).toBe(true);
        }
        // No vault stands over a pool or has one in its shell.
        for (const v of result.vaults) expect(x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1 && z >= v.z0 - 1 && z <= v.z1).toBe(false);
      }
      const before = map.fluid.map((f) => f & 0x0f);
      const sim = simOver(map, site.seed);
      sim.scanSources();
      for (const i of pools) sim.activate(i);
      for (let k = 0; k < 200; k += 1) sim.step(true);
      expect(map.fluid.reduce((n, f, i) => n + ((f & 0x0f) === before[i] ? 0 : 1), 0), site.seed).toBe(0);
    }
  });

  it('are still there: the third cavern\'s open on the Sea of Fire, but not beside a volcano', () => {
    const windows = (volcano: boolean): number => {
      const { map, result } = generateLocalMap({ ...FLAT_TEST_SPEC, seed: 't1761-sea', deepness: 200, volcano }, contentRegistry(), { until: 'caverns' });
      expect(result.cavernFloors[3]?.length).toBeGreaterThan(500);
      let n = 0;
      for (let c = 0; c < map.w * map.h; c += 1) {
        const roof = 4 * map.w * map.h + c;
        if (map.kindAt(roof) === TileKind.Open && magma(map, map.below(roof)) > 0) n += 1;
      }
      return n;
    };
    expect(windows(false)).toBeGreaterThan(20);
    expect(windows(true)).toBe(0);
  });
});

const Z = FLAT_TEST_SURFACE_Z - 6;

/** A cavern of an older save: a pool of magma on the floor itself, a tree at its east side, and a dwarf in the hall. */
function oldPool(seed: string): { w: TestWorld; pool: TileIndex[]; tree: TileIndex; dwarf: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 23; y < 28; y += 1) for (let x = 20; x < 29; x += 1) {
    w.carve(w.index(x, y, Z), TileKind.Floor);
    w.carve(w.index(x, y, Z + 1), TileKind.Open);
  }
  for (let y = 19; y <= 30; y += 1) for (let x = 19; x <= 45; x += 1) for (const z of [Z, Z + 1]) w.discover(w.index(x, y, z));
  // A corridor east out of the hall, and a stair in the middle of it.
  for (let x = 29; x < 44; x += 1) w.carve(w.index(x, 25, Z), x === 33 ? TileKind.StairsUp : TileKind.Floor);
  const pool: TileIndex[] = [];
  for (let y = 23; y < 28; y += 1) for (let x = 22; x < 27; x += 1) {
    const i = w.index(x, y, Z);
    pool.push(i);
    w.carve(i, TileKind.Open);
    // As generation wrote it: at rest, and awake to nobody.
    w.map.fluid[i] = FLUID_MAX_LEVEL | (1 << 3);
  }
  const tree = w.index(27, 25, Z);
  w.carve(tree, TileKind.Tree, registry.table('materials').index('glowcap'));
  const dwarf = w.spawnDwarf({ at: w.index(43, 25, Z) });
  w.pathing.connectivity.rebuildDirty();
  w.step(4);
  return { w, pool, tree, dwarf };
}

describe('T-1761 a pool of an older save', () => {
  it('a mark beside it, moss or mud on the floor, and a floor laid over it leave it at rest', () => {
    const { w, pool, tree } = oldPool('t1761-mark');
    const full = w.fluidSum(pool, 'magma');
    expect(full).toBe(pool.length * FLUID_MAX_LEVEL);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'chop', tiles: [tree], priority: 5 }).ok).toBe(true);
    const terrain = w.game.world.services.terrain;
    terrain.setFlag(w.index(21, 25, Z), TileFlag.Mud, true);
    terrain.setKind(w.index(24, 25, Z + 1), TileKind.Floor, w.map.materialAt(w.index(20, 20, Z)));
    w.step(300);
    expect(w.map.designationAt(tree)).toBe(Designation.Chop);
    expect(w.fluidSum(pool, 'magma')).toBe(full);
    expect(w.fluids.sim.activeCount()).toBe(0);
    expect(w.events('MagmaLoose')).toEqual([]);
    // The floor taken up again opens nothing beside the pool.
    terrain.setKind(w.index(24, 25, Z + 1), TileKind.Open, 0);
    w.step(300);
    expect(w.fluidSum(pool, 'magma')).toBe(full);
  });

  it('the order says so before it is given, and the tree felled lets it out: told once, then the corridor and the stair', () => {
    const { w, pool, tree } = oldPool('t1761-felled');
    expect(letsMagmaOut(w.readers.map, [{ type: 'Designate', kind: 'chop', tiles: [tree, w.index(28, 23, Z)] }])).toBe(1);
    expect(letsMagmaOut(w.readers.map, [{ type: 'Designate', kind: 'gather', tiles: [tree] }])).toBe(0);
    w.game.world.services.terrain.setKind(tree, TileKind.Floor, w.map.materialAt(w.index(20, 20, Z)));
    w.step(1200);
    expect(w.fluidSum(pool, 'magma')).toBeLessThan(pool.length * FLUID_MAX_LEVEL);
    const told = w.events('MagmaLoose');
    expect(told.map((e) => e['way'])).toEqual(['floor', 'corridor', 'stair']);
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const said = told.map((e) => log.announce(e, w.readers, w.tick)?.line);
    expect(said.map((l) => l?.severity)).toEqual(['alert', 'alert', 'alert']);
    expect(said[0]?.text).toMatch(/^Magma is running out over the floor, by \(2\d,2\d,z\d+\)\.$/);
    expect(said[1]?.text).toMatch(/^Magma lies in the corridor at \((29|3\d),25,z\d+\): nobody can pass\.$/);
    expect(said[2]?.text).toBe(`Magma lies on the stair at (33,25,z${Z}): nobody can pass.`);
  });

  it('in a cave nobody has seen it runs out untold', () => {
    const { w, tree } = oldPool('t1761-unseen');
    for (let y = 19; y <= 30; y += 1) for (let x = 19; x <= 45; x += 1) w.discover(w.index(x, y, Z), false);
    w.game.world.services.terrain.setKind(tree, TileKind.Floor, w.map.materialAt(w.index(20, 20, Z)));
    w.step(100);
    expect(w.events('MagmaLoose')).toEqual([]);
  });
});

describe('T-1761 what lets a fluid go still does', () => {
  it('a floodgate taken down lets the water behind it out', () => {
    const w = new TestWorld({ seed: 't1761-gate', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    for (let x = 20; x < 30; x += 1) w.carve(w.index(x, 20, Z), TileKind.Floor);
    const gate = w.index(24, 20, Z);
    for (let y = 19; y < 22; y += 1) for (let x = 19; x < 31; x += 1) w.discover(w.index(x, y, Z));
    const id = w.build('floodgate_building', gate, 'granite');
    for (let x = 20; x < 24; x += 1) w.setFluid(w.index(x, 20, Z), 7);
    w.step(100);
    const dry = [25, 26, 27, 28].map((x) => w.index(x, 20, Z));
    expect(w.fluidSum(dry)).toBe(0);
    expect(w.fluids.sim.activeCount()).toBe(0);
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: id }).ok).toBe(true);
    (w.game.world.scheduler.byId('14') as unknown as { buildings: { remove(id: number): void } }).buildings.remove(id);
    w.step(100);
    expect(w.fluidSum(dry)).toBeGreaterThan(5);
  });
});
