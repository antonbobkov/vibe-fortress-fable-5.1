/**
 * T-1489 and T-1491, the land: the `barrow_downs` and `black_mere` region traits
 * (`01-world-generation.md` § Traits), the barrows and the black mere
 * (`03-terrain-and-mining.md` § Local map generation stages 2d and 10a, § Barrows, § The black mere).
 */
import { describe, expect, it } from 'vitest';
import { regionSpec } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { tilesApart } from '@core/keeper';
import { Designation, Map3D, TileFlag, TileKind } from '@core/map3d';
import { StateHasher } from '@core/serialize';
import type { TileIndex } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import type { LocalMapSpec } from '@systems/embark';
import { siteSummary } from '@systems/embark/site';
import type { ItemsReader } from '@systems/items';
import type { TerrainReader, TerrainSystem } from '@systems/terrain';
import {
  BARROWS_MAX,
  BARROWS_MIN,
  BARROW_APART,
  BARROW_EDGE,
  BARROW_MIDDLE,
  MERE_BODIES_MAX,
  MERE_BODIES_MIN,
  MERE_MIDDLE,
  MERE_PEAT_RING,
  MERE_RADIUS_MAX,
  MERE_RADIUS_MIN,
} from '@systems/terrain/constants';
import { generateLocalMap, newLocalGen } from '@systems/terrain/generate';
import { barrowWeapons } from '@systems/terrain/generate/barrows';
import { stageHeight } from '@systems/terrain/generate/height';
import { MERE_FINDS, stageMere } from '@systems/terrain/generate/mere';
import { stageRivers } from '@systems/terrain/generate/rivers';
import { generate } from '@systems/worldgen';
import { drawTileList } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from '../ui/ui-fixture';

const registry = contentRegistry();
const materials = registry.table<{ id: string; class: string }>('materials');

/** The world hashes with starfall and before these two (`world-hashes.json`'s values until they came). */
const BEFORE: Readonly<Record<string, string>> = { 'test-1': '924826c0d42651b0', 'test-2': '032ad6edb36f28d7', 'test-3': '9022d4050d078e78' };
const ELIGIBLE: Readonly<Record<string, readonly string[]>> = {
  barrow_downs: ['temperate_grassland', 'temperate_hills', 'cold_steppe', 'tundra'],
  black_mere: ['wetland', 'taiga', 'dark_forest', 'tundra'],
};

describe('barrow_downs and black_mere are rolled last, each on its own stream (01 § Traits)', () => {
  it('bar_world: each lands in a few percent of its eligible regions, and no other trait of any region moves', () => {
    const got = { barrow_downs: 0, black_mere: 0 };
    const eligible = { barrow_downs: 0, black_mere: 0 };
    for (const seed of Object.keys(BEFORE)) {
      const world = generate(seed, WORLD_SIZE_STANDARD, registry);
      for (const r of world.regions) {
        expect(r.traits.length).toBeLessThanOrEqual(2);
        for (const id of ['barrow_downs', 'black_mere'] as const) {
          const fits = (ELIGIBLE[id] as readonly string[]).includes(r.biome) && (id === 'barrow_downs' || r.peril >= 1);
          if (fits) eligible[id] += 1;
          if (!r.traits.includes(id)) continue;
          expect(fits, `${seed} ${r.id}`).toBe(true);
          got[id] += 1;
        }
      }
      const stripped = { ...world, regions: world.regions.map((r) => ({ ...r, traits: r.traits.filter((t) => t !== 'barrow_downs' && t !== 'black_mere') })) };
      expect(new StateHasher().value(stripped).digest()).toBe(BEFORE[seed]);
    }
    for (const id of ['barrow_downs', 'black_mere'] as const) {
      const permille = (got[id] * 1000) / eligible[id];
      expect(permille, id).toBeGreaterThan(30);
      expect(permille, id).toBeLessThan(80);
    }
  });
});

function pair(seed: string, trait: string, region: Parameters<typeof regionSpec>[1]): { spec: LocalMapSpec; plain: ReturnType<typeof generateLocalMap>; made: ReturnType<typeof generateLocalMap> } {
  const spec = regionSpec(seed, { ...region, traits: [trait] });
  return { spec, plain: generateLocalMap(regionSpec(seed, { ...region, traits: [] }), registry), made: generateLocalMap(spec, registry) };
}

const differs = (a: Map3D, b: Map3D, i: number): boolean => a.kind[i] !== b.kind[i] || a.material[i] !== b.material[i] || a.fluid[i] !== b.fluid[i];

describe('the barrows (03 § Barrows)', () => {
  const arms = barrowWeapons(registry);

  it('are laid with melee weapons of metal', () => {
    expect(arms).toEqual(expect.arrayContaining(['axe', 'short_sword', 'spear']));
    for (const id of ['bow', 'crossbow', 'staff', 'training_sword', 'club', 'pick']) expect(arms).not.toContain(id);
  });

  for (const [biome, relief] of [['temperate_grassland', 0], ['temperate_hills', 3], ['cold_steppe', 2], ['tundra', 1]] as const) {
    it(`bar_generated, ${biome} at relief ${relief}: green mounds, a stone on each, a chamber nobody sees and three goods; no other ground moves`, () => {
      const { plain, made: { map, result } } = pair(`t1489-${biome}`, 'barrow_downs', { biome, relief });
      const { barrows } = result;
      expect(barrows.length).toBeGreaterThanOrEqual(BARROWS_MIN);
      expect(barrows.length).toBeLessThanOrEqual(BARROWS_MAX);
      expect(result.spawns).toEqual(plain.result.spawns);
      const near = new Uint8Array(map.w * map.h);
      barrows.forEach((b, k) => {
        const x = map.xOf(b.centre);
        const y = map.yOf(b.centre);
        const z = map.zOf(b.centre);
        expect(Math.min(x, y, map.w - 1 - x, map.h - 1 - y)).toBeGreaterThanOrEqual(BARROW_EDGE);
        expect(Math.max(Math.abs(x - map.w / 2), Math.abs(y - map.h / 2))).toBeGreaterThanOrEqual(BARROW_MIDDLE);
        for (const o of barrows.slice(k + 1)) expect(Math.max(Math.abs(map.xOf(o.centre) - x), Math.abs(map.yOf(o.centre) - y))).toBeGreaterThanOrEqual(BARROW_APART);
        expect(b.stone).toBe(map.index(x, y, z + 2));
        expect(map.kindAt(b.stone)).toBe(TileKind.Boulder);
        for (let dy = -3; dy <= 3; dy += 1) {
          for (let dx = -3; dx <= 3; dx += 1) {
            near[(y + dy) * map.w + x + dx] = 1;
            const r = Math.max(Math.abs(dx), Math.abs(dy));
            if (r > 2) continue;
            const body = map.index(x + dx, y + dy, z + 1);
            expect(map.kindAt(body)).toBe(TileKind.Wall);
            expect(materials.byIndex(map.materialAt(body))?.class).toBe('soil');
            if (r > 0) expect(map.kindAt(map.index(x + dx, y + dy, z + 2))).toBe(TileKind.Floor);
            if (r > 1) continue;
            const floor = map.index(x + dx, y + dy, z);
            expect(map.kindAt(floor)).toBe(TileKind.Floor);
            expect(map.hasFlag(floor, TileFlag.Discovered)).toBe(false);
          }
        }
        // The goods: arms of bronze and a gold ring, fine or superior, on three tiles round the middle.
        const [weapon, armor, ring] = b.goods;
        expect(arms).toContain(weapon?.type);
        expect(['helm', 'shield']).toContain(armor?.type);
        expect([weapon?.material, armor?.material, ring?.type, ring?.material]).toEqual(['bronze', 'bronze', 'ring', 'gold']);
        for (const g of b.goods) expect([2, 3]).toContain(g.quality);
        expect(new Set(b.goods.map((g) => g.tile)).size).toBe(3);
        for (const g of b.goods) expect(map.neighbors26(b.centre)).toContain(g.tile);
      });
      for (let i = 0; i < map.kind.length; i += 1) {
        if (differs(map, plain.map, i)) expect(near[(map.yOf(i)) * map.w + map.xOf(i)], `tile ${i}`).toBe(1);
      }
    });
  }

  it('a miner who digs into a mound opens it: BarrowOpened once, the goods laid and marked; the arrival names the barrows; saves keep it', () => {
    const spec = regionSpec('t1489-dig', { biome: 'temperate_grassland', relief: 0, traits: ['barrow_downs'] });
    const w = new TestWorld({ seed: 't1489-dig', world: 'local', spec, embark: 'default' });
    const terrain = (): TerrainReader => w.readers.of<TerrainReader>('03');
    const items = (): ItemsReader => w.readers.of<ItemsReader>('13');
    const { map } = w.game;
    w.step(2);
    expect(w.events('BarrowsKnown')).toHaveLength(1);
    expect(w.events('BarrowsKnown')[0]).toEqual(expect.objectContaining({ count: terrain().barrows().length }));
    const wagon = w.game.arrival!.wagon;
    const far = (t: number): number => Math.max(Math.abs(map.xOf(t) - wagon.x), Math.abs(map.yOf(t) - wagon.y));
    const seen = terrain().barrows();
    const index = seen.map((_, k) => k).sort((a, b) => far(seen[a]!.stone) - far(seen[b]!.stone))[0]!;
    const barrow = seen[index]!;
    expect(barrow.opened).toBe(false);
    expect('keeperId' in barrow).toBe(false);
    expect(terrain().barrowStoneAt(barrow.stone)).toBe(index);
    expect(terrain().barrowAt(barrow.centre)).toBe(index);
    expect(terrain().barrowAt(barrow.stone)).toBe(index);
    expect(items().count('ring')).toBe(0);
    const look = (): string => {
      const out = surface(120, 14);
      drawTileList(out, { col: 0, row: 0, cols: 120, rows: 14 }, w.readers, registry, strings, barrow.stone);
      return out.lines().join('\n');
    };
    expect(look()).toContain('Unopened.');
    // One wall of the mound's side, on the wagon's side of it: the chamber lies beside it, a level down.
    const x = map.xOf(barrow.centre);
    const y = map.yOf(barrow.centre);
    const z = map.zOf(barrow.centre) + 1;
    const side = Math.abs(wagon.x - x) >= Math.abs(wagon.y - y) ? map.index(x + 2 * Math.sign(wagon.x - x), y, z) : map.index(x, y + 2 * Math.sign(wagon.y - y), z);
    const loaded = roundTrip(w.game).game;
    expect(loaded.hash()).toBe(w.game.hash());
    w.replaceGame(loaded);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority: 1, tiles: [side] })).toEqual({ ok: true });
    expect(w.game.map.designationAt(side)).toBe(Designation.Dig);
    w.until((v) => v.events('BarrowOpened').length > 0, 4000);
    const opened = w.events('BarrowOpened')[0]!;
    expect(opened).toEqual(expect.objectContaining({ barrow: index, centre: barrow.centre }));
    expect(w.game.world.entities.get(opened['byId'] as number, C.Creature)?.faction).toBe('fortress');
    const goods = w.game.world.entities.with(C.Item).filter((id) => w.game.world.entities.get(id, C.Item)?.graveOf === index);
    expect(goods).toHaveLength(3);
    expect(items().count('ring')).toBe(1);
    expect(terrain().barrows()[index]?.opened).toBe(true);
    expect(look()).toContain('has been opened');
    w.replaceGame(roundTrip(w.game).game);
    w.step(50);
    expect(w.events('BarrowOpened')).toHaveLength(1);
    expect(terrain().barrows().filter((b) => b.opened)).toHaveLength(1);
  });
});

describe('the black mere (03 § The black mere)', () => {
  for (const [biome, relief, water] of [['taiga', 2, { river: { inflow: ['w'], outflow: 'e', class: 'river' } }], ['wetland', 0, {}], ['dark_forest', 3, {}], ['tundra', 1, { lake: true }]] as const) {
    it(`mere_generated, ${biome} at relief ${relief}: a second lake far from the edge the wagon came over, in bare peat, its dead on the bank; the other water stays`, () => {
      const { spec, plain, made: { map, result } } = pair(`t1491-${biome}`, 'black_mere', { biome, relief, ...water } as never);
      const mere = result.mere!;
      const cx = map.xOf(mere.centre);
      const cy = map.yOf(mere.centre);
      const radius = Math.max(...mere.tiles.map((t) => Math.abs(map.xOf(t) - cx)));
      expect(radius).toBeGreaterThanOrEqual(MERE_RADIUS_MIN);
      expect(radius).toBeLessThanOrEqual(MERE_RADIUS_MAX);
      const e = spec.arrivalEdge;
      expect(e === 'n' ? cy : e === 's' ? map.h - 1 - cy : e === 'w' ? cx : map.w - 1 - cx).toBeGreaterThanOrEqual(map.h / 2 - 1);
      expect(Math.max(Math.abs(cx - map.w / 2), Math.abs(cy - map.h / 2))).toBeGreaterThanOrEqual(MERE_MIDDLE);
      const peat = materials.index('peat');
      for (const t of mere.tiles) {
        expect(map.fluidLevelAt(t)).toBe(7);
        expect(map.fluidLevelAt(map.above(t))).toBe(0);
        expect(map.fluidLevelAt(map.below(t))).toBe(7);
        expect(map.materialAt(map.below(t))).toBe(peat);
      }
      expect(mere.bodies.length).toBeGreaterThanOrEqual(MERE_BODIES_MIN);
      expect(mere.bodies.length).toBeLessThanOrEqual(MERE_BODIES_MAX);
      expect(new Set(mere.bodies.map((b) => b.tile)).size).toBe(mere.bodies.length);
      for (const b of mere.bodies) {
        expect(map.materialAt(b.tile)).toBe(peat);
        expect(map.hasFlag(b.tile, TileFlag.Grass)).toBe(false);
        expect(map.fluidLevelAt(b.tile)).toBe(0);
        expect(MERE_FINDS).toContainEqual({ type: b.find.type, material: b.find.material });
        expect(Math.hypot(map.xOf(b.tile) - cx, map.yOf(b.tile) - cy)).toBeLessThanOrEqual(radius + MERE_PEAT_RING + 1);
      }
      // The river and the lake of the map lie where they lay, at the level they had (a marsh's pools are the mere's to move).
      if (biome === 'wetland') return;
      const disc = new Set(mere.tiles.map((t) => map.yOf(t) * map.w + map.xOf(t)));
      for (let c = 0; c < result.columns.length; c += 1) if (!disc.has(c)) expect(result.columns[c]).toBe(plain.result.columns[c]);
      for (let i = 0; i < plain.map.fluid.length; i += 1) if (plain.map.fluidLevelAt(i) > 0 && map.zOf(i) > 25) expect(map.fluidLevelAt(i)).toBe(plain.map.fluidLevelAt(i));
    });
  }

  it('finds its place, as the site summary promises, on the map with the most water: the sea on three edges, a lake, and a major river from every side', () => {
    const map = new Map3D();
    for (let k = 0; k < 20; k += 1) {
      const spec = regionSpec(`mere-crowded-${k}`, {
        biome: 'taiga', relief: 3, lake: true, seaEdges: ['n', 'e', 's', 'w'], river: { inflow: ['n', 'e', 'w'], outflow: 's', class: 'major' }, traits: ['black_mere'],
      });
      expect(spec.seaEdges).toHaveLength(3);
      const g = newLocalGen(spec, map, registry);
      stageHeight(g);
      stageRivers(g);
      stageMere(g);
      expect(g.mereWork, spec.seed).not.toBeNull();
    }
  });

  it('is named at arrival, has a shore of dry outdoor tiles beside its unfrozen water, counts as water on the site summary, and is saved', () => {
    const spec = regionSpec('t1491-shore', { biome: 'taiga', relief: 1, traits: ['black_mere'] });
    const site = siteSummary(spec, registry);
    expect(site.water.mere).toBe(true);
    expect(site.lacks).not.toContain('water');
    const w = new TestWorld({ seed: 't1491-shore', world: 'local', spec, embark: 'default' });
    const terrain = (): TerrainReader => w.readers.of<TerrainReader>('03');
    w.step(2);
    expect(w.events('MereKnown')).toHaveLength(1);
    const mere = terrain().mere()!;
    const shore = terrain().mereShore();
    // T-1509: the line goes to the shore on the wagon's side, not to the water a level under it.
    const told = w.events('MereKnown')[0]!['tile'] as TileIndex;
    expect(shore).toContain(told);
    expect(w.readers.pathing.passable(told, 'walker', { faction: 'fortress' })).toBe(true);
    const from = w.readers.of<DwarvesReader>('10').wagonTile();
    const apart = (t: TileIndex): number => tilesApart(w.game.map, t, from);
    expect(apart(told)).toBe(Math.min(...shore.map(apart)));
    expect(shore.length).toBeGreaterThan(8);
    const { map } = w.game;
    for (const t of shore) {
      expect(map.hasFlag(t, TileFlag.Outdoor)).toBe(true);
      expect(map.fluidLevelAt(t)).toBe(0);
    }
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    expect(roundTrip(w.game).game.world.readers.of<TerrainReader>('03').mere()).toEqual(mere);
    for (const t of mere.tiles) map.fluid[t] = 0;
    expect(terrain().mereShore()).toEqual([]);
  });
});

describe('a map with neither', () => {
  it('has no barrow and no mere, saves neither field, and emits no note', () => {
    const w = new TestWorld({ seed: 't1489-none', world: 'flat-test', embark: 'default' });
    w.step(2);
    const saved = (w.game.world.scheduler.byId('03') as unknown as TerrainSystem).serialize() as object;
    expect('barrows' in saved).toBe(false);
    expect('mere' in saved).toBe(false);
    expect(w.events('BarrowsKnown').length + w.events('MereKnown').length).toBe(0);
    const t = w.readers.of<TerrainReader>('03');
    expect([t.barrows(), t.barrowAt(w.index(20, 20, 32)), t.mere(), t.mereShore()]).toEqual([[], -1, null, []]);
  });
});
