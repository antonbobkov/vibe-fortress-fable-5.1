/** T-1568: 01 § The signature set: a region's own later animals. */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { WORLD_SIZE_SMALL } from '@core/constants';
import { hash64 } from '@core/noise';
import { localMapSpec } from '@systems/embark';
import { siteSummary } from '@systems/embark/site';
import { generate, regionFauna, stageFauna, type GenWorld, type WorldMap } from '@systems/worldgen';

const registry = contentRegistry();
const world = generate('t1568-fauna', WORLD_SIZE_SMALL, registry);
const sizes = { minPool: 3, surface: 2, cavern: 2 };

describe('01 § The signature set', () => {
  it('no pool is past six yet: no region has a record, and each has every one of its biome', () => {
    expect(world.regions.every((r) => r.fauna === undefined)).toBe(true);
    for (const r of world.regions) expect(regionFauna(hash64(world.seed), r, registry).drawn).toBe(false);
    const taiga = { id: 5, biome: 'taiga', traits: [], lake: false, peril: 0, river: null };
    // No brook and no water, and peril 0: neither beaver, otter nor warg.
    expect(regionFauna('s', taiga, registry).species).toEqual(expect.arrayContaining(['raven', 'wolverine', 'goose', 'cave_cricket', 'slag_crab']));
    expect(regionFauna('s', taiga, registry).species).not.toContain('beaver');
    expect(regionFauna('s', { ...taiga, peril: 2, river: { class: 'brook' } }, registry).species).toEqual(expect.arrayContaining(['beaver', 'otter', 'warg']));
    const forest = { ...taiga, biome: 'temperate_forest' };
    expect(regionFauna('s', forest, registry).species).not.toContain('warg');
    // A trait brings its own, at any peril.
    expect(regionFauna('s', { ...forest, traits: ['beastwood'] }, registry).species).toContain('aurochs');
    expect(regionFauna('s', { ...forest, biome: 'dark_forest', traits: ['beastwood'] }, registry).species).toEqual(expect.arrayContaining(['warg', 'aurochs']));
    expect(regionFauna('s', { ...taiga, peril: 4, traits: ['serene_vale'] }, registry).species).not.toContain('warg');
  });

  it('a larger pool is drawn from: the same for a seed, each region its own, and the site screen names no other', () => {
    const drawn = (): (readonly string[] | undefined)[] => {
      const regions = world.regions.map((r) => ({ ...r, fauna: undefined as string[] | undefined }));
      stageFauna({ ...world, s: hash64(world.seed), regions } as unknown as GenWorld, registry, sizes);
      return regions.map((r) => r.fauna);
    };
    const sets = drawn();
    expect(drawn()).toEqual(sets);
    const hills = world.regions.filter((r) => r.biome === 'temperate_hills' && r.traits.length === 0 && sets[r.id] !== undefined);
    expect(hills.length).toBeGreaterThan(1);
    expect(new Set(hills.map((r) => sets[r.id]!.join())).size).toBeGreaterThan(1);
    const at = hills[0]!;
    const with4: WorldMap = { ...world, regions: world.regions.map((r) => (r.id === at.id ? { ...r, fauna: sets[at.id]! } : r)) };
    const spec = localMapSpec(with4, at.id, registry);
    expect(spec.fauna).toEqual(sets[at.id]);
    expect(localMapSpec(world, at.id, registry)).not.toHaveProperty('fauna');
    // The site screen lists no animal the region has not.
    const listed = (fauna: readonly string[]): string[] => {
      const { dangerous, other } = siteSummary({ ...spec, fauna }, registry).wildlife;
      return [...dangerous, ...other].filter((id) => registry.table<{ id: string; flags?: { fauna?: boolean } }>('creatures').byId(id)?.flags?.fauna === true);
    };
    expect(listed(['raven'])).toEqual(['raven']);
    expect(listed([])).toEqual([]);
  });
});
