/**
 * T-1365: since a wetland's marsh pools are water (T-1361), the world map's starting cursor landed on
 * wetlands, with mud, crocodiles and no stone near the surface. Among the sites that lack nothing
 * within its reach, it now takes the nearest of an easy start's biome (temperate grassland and
 * forest), else of a biome that is no hard start's, before a wetland, desert, tundra or alpine site
 * (`ui-screens/menus-and-world.md` § World map; `START_SITE_EASY_BIOMES`, `START_SITE_HARD_BIOMES`).
 */
import { describe, expect, it, vi } from 'vitest';
import { WORLD_SIZE_SMALL, WORLD_SIZE_STANDARD } from '@core/constants';
import { WorldMapCompositor } from '@render/world-map';
import { localMapSpec, siteLacks } from '@systems/embark';
import { generate, type RegionRecord, type WorldMap } from '@systems/worldgen';
import { START_SITE_EASY_BIOMES, START_SITE_HARD_BIOMES } from '@ui/constants';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, registry, strings } from './ui-fixture';

const compositor = new WorldMapCompositor(registry, palette);
const base: WorldMap = generate('t1365', WORLD_SIZE_SMALL, registry);
const mid = Math.floor(base.size / 2);
const id = (x: number, y: number): number => y * base.size + x;

/** A mild site by a lake that lacks nothing, of a biome. */
const site = (biome: string): Partial<RegionRecord> => ({ biome, tempC: 12, temper: 1, traits: [], river: null, lake: true });

/** The world as a glacier but for the regions given. */
function world(sites: ReadonlyMap<number, Partial<RegionRecord>>): WorldMap {
  return { ...base, regions: base.regions.map((r) => (sites.has(r.id) ? { ...r, ...sites.get(r.id) } : { ...r, biome: 'glacier' })) };
}

function start(w: WorldMap): number {
  return new WorldMapScreen(w, { embark: vi.fn(), back: vi.fn() }, keymap, strings, compositor, registry).regionId;
}

describe('T-1365 the world map starts on an easy site', () => {
  it('passes over a nearer wetland to a grassland or a forest', () => {
    const wet = id(mid, mid);
    const forest = id(mid + 3, mid);
    const w = world(new Map([[wet, site('wetland')], [forest, site('temperate_forest')]]));
    expect(siteLacks(localMapSpec(w, wet, registry), registry)).toEqual([]);
    expect(start(w)).toBe(forest);
    const grass = id(mid - 2, mid + 2);
    expect(start(world(new Map([[wet, site('wetland')], [forest, site('temperate_forest')], [grass, site('temperate_grassland')]])))).toBe(grass);
  });

  it('with no easy site, takes the nearest that is no hard start before a nearer hard one', () => {
    const desert = id(mid, mid);
    const taiga = id(mid + 2, mid + 1);
    expect(start(world(new Map([[desert, site('desert')], [taiga, site('taiga')]])))).toBe(taiga);
  });

  it('with only hard sites, the nearest of them', () => {
    const tundra = id(mid + 1, mid);
    const alpine = id(mid + 2, mid);
    expect(start(world(new Map([[alpine, site('alpine')], [tundra, site('tundra')]])))).toBe(tundra);
  });

  it('T-1772: among the easiest, one that goblins visit before a quiet one before a worse one, and [n] leads from quiet to visited', () => {
    const quiet = id(mid, mid);
    const visited = id(mid + 3, mid + 1);
    const worse = id(mid + 1, mid);
    const at = (peril: number): Partial<RegionRecord> => ({ ...site('temperate_forest'), peril });
    expect(start(world(new Map([[quiet, at(0)], [worse, at(4)], [visited, at(2)]])))).toBe(visited);
    expect(start(world(new Map([[quiet, at(0)], [worse, at(3)]])))).toBe(quiet);
    expect(start(world(new Map([[quiet, { ...at(0), biome: 'taiga' }], [worse, at(4)]])))).toBe(worse);

    const map = new WorldMapScreen(world(new Map([[quiet, at(0)], [visited, at(1)]])), { embark: vi.fn(), back: vi.fn() }, keymap, strings, compositor, registry);
    expect(map.regionLines()).not.toContain('[n] goes to a place that goblins');
    map.focus(quiet);
    expect(map.regionLines(60)).toContain('[n] goes to a place that goblins visit.');
    map.key({ key: 'n', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    expect(map.regionId).toBe(visited);
    // There it does nothing more.
    map.nextMatch();
    expect(map.regionId).toBe(visited);
  });

  it('play-test 62: of two alike the one without Beastwood, though it is farther; a place with it before a quiet one', () => {
    const [woods, plain, quiet] = [id(mid, mid), id(mid + 3, mid), id(mid + 1, mid)];
    const at = (peril: number, traits: string[]): Partial<RegionRecord> => ({ ...site('temperate_forest'), peril, traits });
    expect(start(world(new Map([[woods, at(1, ['beastwood'])], [plain, at(1, [])], [quiet, at(0, [])]])))).toBe(plain);
    expect(start(world(new Map([[woods, at(1, ['beastwood'])], [quiet, at(0, [])]])))).toBe(woods);
  });

  it('the easy and hard biomes are biomes of the table, and none is both', () => {
    const biomes = registry.table('biomes');
    for (const b of [...START_SITE_EASY_BIOMES, ...START_SITE_HARD_BIOMES]) expect(biomes.has(b)).toBe(true);
    expect(START_SITE_EASY_BIOMES.filter((b) => START_SITE_HARD_BIOMES.includes(b))).toEqual([]);
  });

  it('on the standard seeds the cursor starts on a grassland or a forest that lacks nothing, never a wetland', () => {
    const perils = [0, 0, 0, 0, 0];
    let beastwood = 0;
    for (const seed of ['test-1', 'deep-8980-1', ...Array.from({ length: 30 }, (_, k) => `probe-${k + 1}`)]) {
      const w = generate(seed, WORLD_SIZE_STANDARD, registry);
      const region = start(w);
      const biome = w.regions[region]?.biome ?? '';
      expect(biome, seed).not.toBe('wetland');
      expect(START_SITE_EASY_BIOMES, seed).toContain(biome);
      expect(siteLacks(localMapSpec(w, region, registry), registry), seed).toEqual([]);
      perils[w.regions[region]?.peril ?? 4]! += 1;
      if (w.regions[region]?.traits.includes('beastwood')) beastwood += 1;
    }
    // Goblins visit nearly every one of them, and none is a hard place.
    expect(perils[1]! + perils[2]!).toBeGreaterThanOrEqual(30);
    expect(beastwood).toBe(0);
  });
});
