/**
 * T-1385: an island had the sea along all four edges, and its arrivals came in over three-column
 * sand "landings" laid across the sea. Now an island keeps the edge its party arrives from as land,
 * no dry strip crosses the sea on any map, and a civilization whose nearest edge is sea comes in
 * over the nearest land edge (02 § Local map specification, `civEdges`; 03 stage 2c; 18, 20, 21).
 * Play-test 26's island Deephollow (region 1160 of seed deep-8980-1) and the coast Greenmoor (1249,
 * the sea to its west).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, WORLD_SIZE_STANDARD } from '@core/constants';
import type { Map3D } from '@core/map3d';
import type { Civ, Edge } from '@core/types';
import { WorldMapCompositor } from '@render/world-map';
import { coastOf, localMapSpec, seaEdgesOf, siteSummary, type LocalMapSpec } from '@systems/embark';
import { generateLocalMap } from '@systems/terrain/generate';
import { seaAlongEdge } from '@systems/terrain/shore';
import { findEdgeTiles } from '@systems/threats/parties';
import type { TradeSystem } from '@systems/trade';
import { generate } from '@systems/worldgen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, registry, strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

const world = generate('deep-8980-1', WORLD_SIZE_STANDARD, registry);
const ISLAND = 1160;
const COAST = 1249;
const EDGES: readonly Edge[] = ['n', 'e', 's', 'w'];

const all = (edge: Edge): Record<Civ, Edge> => ({ mountainhome: edge, gloam: edge, hillfolk: edge, wildwood: edge });
const surfaceOf = (map: Map3D, x: number, y: number): number => map.index(x, y, map.columnSurfaceZ(x, y));
const edgeColumn = (map: Map3D, edge: Edge, k: number): { x: number; y: number } =>
  ({ x: edge === 'w' ? 0 : edge === 'e' ? map.w - 1 : k, y: edge === 'n' ? 0 : edge === 's' ? map.h - 1 : k });

describe('T-1385 the edges a coast\'s arrivals come over', () => {
  it('an island keeps the edge its party arrives from as land', () => {
    expect(coastOf(EDGES, { ...all('e'), gloam: 's' })).toEqual({ seaEdges: ['n', 's', 'w'], civEdges: all('e') });
    expect(coastOf(EDGES, all('w')).seaEdges).toEqual(['n', 'e', 's']);
  });

  it('a civilization whose nearest edge is sea comes over the land edge beside it that faces its home', () => {
    // The sea to the west; the home lies west and a little south: the south edge.
    expect(coastOf(['w'], { ...all('e'), gloam: 'w' }, { ...{ mountainhome: [5, 0], hillfolk: [5, 0], wildwood: [5, 0] }, gloam: [-24, 9] }).civEdges.gloam).toBe('s');
    // West and a little north: the north edge.
    expect(coastOf(['w'], { ...all('e'), gloam: 'w' }, { ...{ mountainhome: [5, 0], hillfolk: [5, 0], wildwood: [5, 0] }, gloam: [-16, -1] }).civEdges.gloam).toBe('n');
    // Straight across the sea (or no home given): the next edge clockwise.
    expect(coastOf(['w'], all('w')).civEdges).toEqual(all('n'));
    expect(coastOf(['n'], all('n')).civEdges).toEqual(all('e'));
    // The edge clockwise is sea too: the other one beside it.
    expect(coastOf(['n', 'e'], all('n')).civEdges).toEqual(all('w'));
    // Both beside it are sea: the opposite edge.
    expect(coastOf(['n', 'e', 'w'], all('n')).civEdges).toEqual(all('s'));
    // A land edge is kept, and a map with no sea is as it was.
    expect(coastOf(['n'], { ...all('s'), gloam: 'w' })).toEqual({ seaEdges: ['n'], civEdges: { ...all('s'), gloam: 'w' } });
    expect(coastOf([], all('n'))).toEqual({ seaEdges: [], civEdges: all('n') });
  });

  it('on every site of the world, every arrival edge is land and no map has the sea on four sides', () => {
    let coasts = 0;
    for (const r of world.regions) {
      if (r.biome === 'ocean') continue;
      const spec = localMapSpec(world, r.id, registry);
      const sea = spec.seaEdges ?? [];
      if (seaEdgesOf(world, r.id).length > 0) coasts += 1;
      expect(sea.length, r.name).toBeLessThan(4);
      for (const e of Object.values(spec.civEdges)) expect(sea, `${r.name} ${e}`).not.toContain(e);
      expect(spec.arrivalEdge).toBe(spec.civEdges.mountainhome);
      // A coast's arrivals keep their nearest edge when it is land.
      for (const civ of Object.keys(spec.civEdges) as Civ[]) {
        if (!sea.includes(r.nearestEdgeTo[civ])) expect(spec.civEdges[civ]).toBe(r.nearestEdgeTo[civ]);
      }
    }
    expect(coasts).toBeGreaterThan(100);
  });
});

describe('T-1385 Deephollow, an island with a land edge', () => {
  let spec: LocalMapSpec;
  let map: Map3D;
  beforeAll(() => {
    spec = localMapSpec(world, ISLAND, registry);
    map = generateLocalMap(spec, registry).map;
  });

  it('the sea on three sides; the east, where the party arrives from, is land', () => {
    expect(world.regions[ISLAND]?.name).toBe('Deephollow');
    expect(seaEdgesOf(world, ISLAND)).toEqual(['n', 'e', 's', 'w']);
    expect(world.regions[ISLAND]?.nearestEdgeTo.mountainhome).toBe('e');
    expect(spec.seaEdges).toEqual(['n', 's', 'w']);
    expect(spec.arrivalEdge).toBe('e');
    // The goblins' nearest edge is the south, which is sea: it comes over the east too.
    expect(world.regions[ISLAND]?.nearestEdgeTo.gloam).toBe('s');
    expect(spec.civEdges).toEqual({ mountainhome: 'e', gloam: 'e', hillfolk: 'e', wildwood: 'e' });
    for (const e of EDGES) expect(seaAlongEdge(map, e), e).toBe(e !== 'e');
  });

  it('no sand landing crosses the sea: every column of a sea edge is under water', () => {
    for (const e of spec.seaEdges ?? []) {
      for (let k = 0; k < (e === 'n' || e === 's' ? map.w : map.h); k += 1) {
        const { x, y } = edgeColumn(map, e, k);
        expect(map.fluidLevelAt(surfaceOf(map, x, y)), `${e} ${k}`).toBe(7);
      }
    }
    // The east edge is dry but where the north and south seas reach round its corners.
    let dry = 0;
    for (let y = 0; y < map.h; y += 1) if (map.fluidLevelAt(surfaceOf(map, map.w - 1, y)) === 0) dry += 1;
    expect(dry).toBeGreaterThan(map.h / 2);
  });

  it('the summary names the sea on three sides', () => {
    expect(siteSummary(spec, registry).water.sea).toEqual(['n', 's', 'w']);
    const screen = new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
    screen.cursor = { x: ISLAND % world.size, y: Math.floor(ISLAND / world.size) };
    const text = screen.regionLines().join(' ').replace(/\s+/g, ' ');
    expect(text).toContain('the sea to the north, south and west, with a sandy shore');
  });

  it('arrivals come in over the east edge, on dry ground', () => {
    const tiles = findEdgeTiles(map, 'e', 8);
    expect(tiles.length).toBe(8);
    for (const t of tiles) {
      expect(map.xOf(t)).toBe(map.w - 1);
      expect(map.fluidLevelAt(t)).toBe(0);
    }
  });

  it('a caravan arrives over the land edge', () => {
    const w = new TestWorld({ seed: 't1385-caravan', world: 'local', spec, embark: 'none', startTick: 31 * TICKS_PER_DAY });
    w.until(() => w.events('CaravanArrived').length > 0, 30 * TICKS_PER_DAY);
    const caravan = (w.game.world.scheduler.byId('20') as TradeSystem).serialize().activeCaravan!;
    const at = caravan.edgeTile;
    expect(w.map.xOf(at)).toBe(w.map.w - 1);
    for (const id of [...caravan.merchants, ...caravan.guards, ...caravan.animals]) {
      expect(w.map.fluidLevelAt(w.movement.tileOf(id)), `member ${id}`).toBe(0);
    }
  });
});

describe('T-1385 Greenmoor, a coast with the sea to the west', () => {
  it('keeps its one sea edge; the civilizations from the west come over the north or the south, and the panel says so', () => {
    const spec = localMapSpec(world, COAST, registry);
    const r = world.regions[COAST]!;
    expect(spec.seaEdges).toEqual(['w']);
    expect(r.nearestEdgeTo).toEqual({ mountainhome: 'e', gloam: 'w', hillfolk: 'n', wildwood: 'w' });
    // The goblins' home is west and south of it, the Wildwood's west and a little north.
    expect(spec.civEdges).toEqual({ mountainhome: 'e', gloam: 's', hillfolk: 'n', wildwood: 'n' });
    const screen = new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
    screen.cursor = { x: COAST % world.size, y: Math.floor(COAST / world.size) };
    const panel = screen.panelLines(90).map((l) => ('text' in l ? l.text : ''));
    // A quiet region does not say where the goblins would come from (T-1570).
    expect(r.peril).toBe(0);
    expect(panel.some((l) => l.startsWith('Goblins'))).toBe(false);
    expect(panel).toContain('Wildwood            20 regions (N)');
    expect(panel).toContain('Mountainhome        12 regions (E)');
  });
});
