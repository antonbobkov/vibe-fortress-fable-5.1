/**
 * T-1362: a site beside the ocean had no sea on its local map. Now every edge whose neighbour on the
 * world map is ocean has the sea along it, with a sandy shore, and a landing across it where the
 * civilizations that come from that edge step ashore (03 § Local map generation, stage 2c); the sea
 * stays in its bed, holds herring (09 § Fishing), and the site summary names it (02 § Site summary).
 * Play-test 26's island Deephollow (region 1160 of seed deep-8980-1, ocean on every side) and
 * Greenmoor (region 1249, a grassland with the ocean to its west).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { FluidType, TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Edge } from '@core/types';
import { WorldMapCompositor } from '@render/world-map';
import { localMapSpec, siteSummary, type LocalMapSpec } from '@systems/embark';
import { floodBodies } from '@systems/foraging';
import { SEA_BEACH, SEA_LANDING_WIDTH } from '@systems/terrain/constants';
import { generateLocalMap } from '@systems/terrain/generate';
import { landingAt } from '@systems/terrain/generate/coast';
import { seaAlongEdge } from '@systems/terrain/shore';
import { findEdgeTiles } from '@systems/threats/parties';
import { generate } from '@systems/worldgen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, registry, strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

const world = generate('deep-8980-1', WORLD_SIZE_STANDARD, registry);
const ISLAND = 1160;
const COAST = 1249;
const EDGES: readonly Edge[] = ['n', 'e', 's', 'w'];

/** The column at place `k` along an edge. */
function edgeColumn(map: Map3D, edge: Edge, k: number): { x: number; y: number } {
  return { x: edge === 'w' ? 0 : edge === 'e' ? map.w - 1 : k, y: edge === 'n' ? 0 : edge === 's' ? map.h - 1 : k };
}

const surface = (map: Map3D, x: number, y: number): number => map.index(x, y, map.columnSurfaceZ(x, y));
const wet = (map: Map3D, x: number, y: number): boolean => map.fluidLevelAt(surface(map, x, y)) > 0;

describe('T-1362 the sea along a coast', () => {
  let island: { spec: LocalMapSpec; map: Map3D };
  let coast: { spec: LocalMapSpec; map: Map3D };
  beforeAll(() => {
    const spec = localMapSpec(world, ISLAND, registry);
    island = { spec, map: generateLocalMap(spec, registry).map };
    const c = localMapSpec(world, COAST, registry);
    coast = { spec: c, map: generateLocalMap(c, registry).map };
  });

  it('Deephollow, an island: the sea on every side but at its landings, full and fed from the edge', () => {
    const { spec, map } = island;
    expect(world.regions[ISLAND]?.name).toBe('Deephollow');
    expect(spec.seaEdges).toEqual(['n', 'e', 's', 'w']);
    // Its civilizations come from the east and the south: a landing on each, none on the others.
    expect(new Set(Object.values(spec.civEdges))).toEqual(new Set(['e', 's']));
    const half = Math.floor(SEA_LANDING_WIDTH / 2);
    for (const e of EDGES) {
      const at = landingAt(map.w, map.h, e);
      const landing = e === 'e' || e === 's';
      for (let k = 0; k < map.w; k += 1) {
        const { x, y } = edgeColumn(map, e, k);
        const i = surface(map, x, y);
        if (landing && Math.abs(k - at) <= half) {
          expect(map.fluidLevelAt(i), `${e} ${k}`).toBe(0);
          expect(map.kindAt(i)).toBe(TileKind.Floor);
          continue;
        }
        expect(map.fluidLevelAt(i), `${e} ${k}`).toBe(7);
        expect(map.fluidTypeAt(i)).toBe(FluidType.Water);
        expect(map.fluidSourceAt(i)).toBe(true);
      }
      expect(seaAlongEdge(map, e)).toBe(true);
    }
  });

  it('a shore of bare sand between the sea and the wood, one level above the water', () => {
    const { map } = island;
    const sand = registry.table('materials').index('sand');
    let shore = 0;
    for (let y = 1; y < map.h - 1; y += 1) {
      for (let x = 1; x < map.w - 1; x += 1) {
        if (wet(map, x, y)) continue;
        const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => wet(map, x + (dx as number), y + (dy as number)));
        if (!beside) continue;
        shore += 1;
        const i = surface(map, x, y);
        // The bank stands one level above the water's top, so the sea cannot climb it.
        const z = map.zOf(i);
        const water = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => map.columnSurfaceZ(x + (dx as number), y + (dy as number)))
          .filter((wz, k) => wet(map, x + ([1, -1, 0, 0][k] as number), y + ([0, 0, 1, -1][k] as number)) && wz >= 0);
        expect(water.length).toBeGreaterThan(0);
        for (let up = 0; up < 3; up += 1) expect(map.fluidLevelAt(map.index(x, y, z + up))).toBe(0);
        expect([TileKind.Floor, TileKind.Ramp]).toContain(map.kindAt(i));
        expect(map.materialAt(i)).toBe(sand);
        expect((map.flagsAt(i) & TileFlag.Grass) !== 0).toBe(false);
      }
    }
    expect(shore).toBeGreaterThan(300);
    // No tree, shrub or boulder on the shore (`SEA_BEACH` columns from the sea).
    let near = 0;
    for (let y = 0; y < map.h; y += 1) {
      for (let x = 0; x < map.w; x += 1) {
        if (wet(map, x, y)) continue;
        let d = SEA_BEACH + 1;
        for (let dy = -SEA_BEACH; dy <= SEA_BEACH; dy += 1) for (let dx = -SEA_BEACH; dx <= SEA_BEACH; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < map.w && ny < map.h && wet(map, nx, ny)) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
        }
        if (d > SEA_BEACH) continue;
        near += 1;
        expect([TileKind.Tree, TileKind.Shrub, TileKind.Boulder]).not.toContain(map.kindAt(surface(map, x, y)));
      }
    }
    expect(near).toBeGreaterThan(shore);
  });

  it('Greenmoor, an ordinary coast: the sea along the west only', () => {
    const { spec, map } = coast;
    expect(world.regions[COAST]?.name).toBe('Greenmoor');
    expect(spec.seaEdges).toEqual(['w']);
    for (const e of EDGES) expect(seaAlongEdge(map, e), e).toBe(e === 'w');
    let dryEast = 0;
    for (let y = 0; y < map.h; y += 1) if (!wet(map, map.w - 1, y)) dryEast += 1;
    expect(dryEast).toBe(map.h);
  });

  it('an inland site has no sea, and its spec no sea edges', () => {
    const inland = world.regions.find((r) => r.biome === 'temperate_forest' && localMapSpec(world, r.id, registry).seaEdges === undefined);
    expect(inland).toBeDefined();
    const { map } = generateLocalMap(localMapSpec(world, (inland as { id: number }).id, registry), registry);
    for (const e of EDGES) expect(seaAlongEdge(map, e)).toBe(false);
  });

  it('arrivals from a sea edge step ashore at its landing, never on the sea bed', () => {
    const { map } = island;
    for (const e of ['e', 's'] as const) {
      const at = landingAt(map.w, map.h, e);
      const tiles = findEdgeTiles(map, e, 6);
      expect(tiles.length).toBe(6);
      for (const t of tiles) {
        expect(map.fluidLevelAt(t)).toBe(0);
        expect(Math.abs((e === 'e' ? map.yOf(t) : map.xOf(t)) - at)).toBeLessThanOrEqual(Math.floor(SEA_LANDING_WIDTH / 2));
      }
    }
  });

  it('the summary names the sea, and an island lacks no water', () => {
    const s = siteSummary(island.spec, registry);
    expect(s.water.sea).toEqual(['n', 'e', 's', 'w']);
    expect(s.lacks).not.toContain('water');
    expect(siteSummary(coast.spec, registry).water.sea).toEqual(['w']);
    const screen = new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
    const lines = (region: number): string => {
      screen.cursor = { x: region % world.size, y: Math.floor(region / world.size) };
      return screen.regionLines().join(' ').replace(/\s+/g, ' ');
    };
    expect(lines(ISLAND)).toContain('the sea on every side, with a sandy shore');
    expect(lines(ISLAND)).not.toContain('No water on the surface');
    expect(lines(COAST)).toContain('the sea to the west, with a sandy shore');
  });
});

describe('T-1362 the sea in play', () => {
  it('stays in its bed over 2000 ticks, and its water is the sea\'s, with herring to catch', () => {
    const spec = localMapSpec(world, ISLAND, registry);
    const w = new TestWorld({ seed: 't1362-sea', world: 'local', spec, embark: 'none' });
    const map = w.map;
    const dry: number[] = [];
    for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) if (!wet(map, x, y)) dry.push(y * map.w + x);
    w.step(2000);
    for (const c of dry) expect(wet(map, c % map.w, Math.floor(c / map.w)), `${c % map.w},${Math.floor(c / map.w)}`).toBe(false);
    // Every body of water that reaches the map's edge is the sea's (its levels, and the parts the
    // landings cut it into); a pond or a stream inland is not.
    const { bodies, bodyOfTile } = floodBodies(map, 1);
    for (let k = 0; k < map.w; k += 1) {
      for (const [x, y] of [[k, 0], [0, k], [k, map.h - 1], [map.w - 1, k]] as const) {
        const i = surface(map, x, y);
        if (map.fluidLevelAt(i) === 0) continue;
        expect(bodies.find((b) => b.id === bodyOfTile.get(i))?.kind, `${x},${y}`).toBe('sea');
      }
    }
    // A fisher on the bank by the western sea catches herring.
    let bank = -1;
    for (let x = 1; x < map.w && bank < 0; x += 1) {
      const y = Math.floor(map.h / 2) + 6;
      if (wet(map, x, y) || !wet(map, x - 1, y)) continue;
      bank = surface(map, x, y);
    }
    expect(bank).toBeGreaterThanOrEqual(0);
    expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'fishing', tiles: [bank] })).toEqual({ ok: true });
    w.spawnDwarf({ at: bank, skills: { fishing: 10 } });
    w.until((v) => v.events('FishCaught').length > 0, 3000);
    expect(w.events('FishCaught')[0]?.['species']).toBe('herring');
  });
});
