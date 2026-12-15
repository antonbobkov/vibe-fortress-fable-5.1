/**
 * `acceptance-tests.md` st_sites (`12` § Studies; `workshops-and-recipes.md` § Studies): on every
 * kind of embark site, a Balanced party can work out every workshop from its own stone, wood and
 * supplies. (A ST_SITES_DEBUG run prints what fed each workshop's trial.)
 *
 * Each site is a generated local map of its biome (the Glasslands a volcano), with no river or lake,
 * and the Balanced party's arrival. What the hall has is what lies on it at the arrival (the wagon's
 * supplies, the logs of cleared trees) and what its map gives: a dug tile's stone, ore, gem, soil load
 * or fossil, a tree's logs, a wild plant's yield, a crop grown from a seed it brought on soil, the
 * kills of its wildlife (dressed in the field above size 100, else at the butcher's) and fish where
 * it has water and a rod. From the four starting workshops it then makes what their known recipes
 * make of what it has, burns fuel only where it has some, and works out each workshop whose host it
 * knows and whose trial it can feed, until nothing more opens.
 */
import { expect } from 'vitest';
import { HeadlessGame, regionSpec } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { LOCAL_MAP_Z } from '@core/constants';
import { FluidType, Map3D, TileKind } from '@core/map3d';
import type { RecipeRow, StudyRow } from '@systems/workshops';
import { generateLocal } from '@systems/terrain/generate';
import type { Scenario } from './runner';
import { TestWorld } from './test-world';

/** Every biome a fortress can embark on, and the Glasslands (a volcano trait) on a mountain. */
const SITES: readonly { readonly name: string; readonly biome: string; readonly traits?: readonly string[]; readonly volcano?: boolean }[] = [
  'alpine', 'badlands', 'cold_steppe', 'dark_forest', 'desert', 'mountain', 'savanna', 'taiga', 'temperate_forest',
  'temperate_grassland', 'temperate_hills', 'tropical_forest', 'tundra', 'wetland',
].map((biome) => ({ name: biome, biome })).concat([{ name: 'glasslands', biome: 'mountain', traits: ['glasslands'], volcano: true } as never]);

type Had = Map<string, Set<string>>;

const scenario: Scenario = {
  id: 'st_sites', milestone: 8, seed: 'st-sites', world: 'flat-test', embark: 'none', timeoutMs: 600_000,
  run: () => {
    const registry = contentRegistry();
    const items = registry.table<{ id: string; tags?: string[] }>('items');
    const materials = registry.table<{ id: string; class: string; tags?: string[] }>('materials');
    const plants = registry.table<{ id: string; kind: string; yieldItem?: string; yieldMaterial?: string; secondary?: { item: string } }>('plants');
    const creatures = registry.table<{ id: string; size: number; biomes?: { biome: string }[] }>('creatures');
    const recipes = registry.table<RecipeRow>('recipes').ids().map((id) => registry.table<RecipeRow>('recipes').byId(id) as RecipeRow);
    const studyTable = registry.table<StudyRow>('studies');
    const studies = studyTable.ids().map((id) => studyTable.byId(id) as StudyRow).filter((row) => row.workshop !== undefined);
    const report: string[] = [];

    for (const site of SITES) {
      const seed = `st-sites-${site.name}`;
      const spec = regionSpec(seed, { biome: site.biome, peril: 0, wealth: 2, geology: 'mixed', traits: [...(site.traits ?? [])], volcano: site.volcano ?? false, relief: 1 }, registry);
      const map = new Map3D(48, 48, LOCAL_MAP_Z);
      const local = generateLocal(spec, map, registry);
      const w = new TestWorld({ seed, registry, map, spec, systems: HeadlessGame.standardSystems(spec, local.layerStack, local), embark: 'default', studies: true });

      const had: Had = new Map();
      const add = (item: string, material = '*'): boolean => {
        const set = had.get(item) ?? new Set<string>();
        const fresh = !set.has(material);
        set.add(material);
        had.set(item, set);
        return fresh;
      };
      // What lies on the site at the arrival: the wagon's supplies, cleared trees' logs.
      const ent = w.game.world.entities;
      for (const id of ent.with(C.Item)) {
        const it = ent.get(id, C.Item);
        if (it === undefined) continue;
        add(items.byIndex(it.type)?.id ?? '', materials.byIndex(it.material)?.id ?? '*');
      }
      // What its map gives when dug, felled or gathered.
      let water = false;
      let soil = false;
      for (let t = 0; t < map.tileCount; t += 1) {
        const kind = map.kindAt(t);
        const m = materials.byIndex(map.materialAt(t));
        if (map.fluidLevelAt(t) > 0 && map.fluidTypeAt(t) === FluidType.Water) water = true;
        if (kind === TileKind.Wall && m !== undefined) {
          if (m.class === 'stone' || m.class === 'obsidian') add('raw_stone', m.id);
          else if (m.class === 'ore') add('ore', m.id);
          else if (m.class === 'gem') add('rough_gem', m.id);
          else if (m.class === 'bone') add('fossil', m.id);
          else if (m.class === 'soil') { soil = true; if (m.tags?.includes('soil_drop') === true) add('soil_load', m.id); }
        } else if (kind === TileKind.Tree || kind === TileKind.Shrub) {
          const plant = plants.byIndex(map.materialAt(t));
          if (kind === TileKind.Tree) add('log');
          if (plant?.yieldItem !== undefined) add(plant.yieldItem, plant.yieldMaterial ?? '*');
          if (plant?.secondary !== undefined) add(plant.secondary.item);
        }
      }
      // Crops from the seeds it brought, on soil (or mud).
      for (const material of had.get('seed') ?? []) {
        const crop = plants.byId(material);
        if (crop === undefined || !soil) continue;
        if (crop.yieldItem !== undefined) add(crop.yieldItem, crop.yieldMaterial ?? '*');
        if (crop.secondary !== undefined) add(crop.secondary.item);
      }
      // Kills of its wildlife, and fish where there is water and a rod.
      const wild = creatures.ids().map((id) => creatures.byId(id) as { id: string; size: number; biomes?: { biome: string }[] })
        .filter((c) => c.biomes?.some((b) => b.biome === site.biome) === true);
      if (wild.length > 0) add('corpse');
      if (wild.some((c) => c.size > 100)) { add('raw_meat'); add('raw_hide'); }
      if (water && had.has('fishing_rod')) add('raw_fish');

      const known = new Set(['carpenter', 'mason', 'kitchen', 'still']);
      const alternativesHad = (input: RecipeRow['inputs'][number]): string[] | null => {
        const wanted = input.materials ?? (input.material !== undefined && input.material !== 'fuel' ? [input.material] : null);
        const mats: string[] = [];
        for (const alt of input.match.split('|')) {
          const set = had.get(alt);
          if (set !== undefined) {
            for (const m of set) if (wanted === null || wanted.includes(m) || m === '*') mats.push(m);
          } else if (materials.ids().some((id) => materials.byId(id)?.class === alt)) {
            for (const [, ms] of had) for (const m of ms) if (materials.byId(m)?.class === alt) mats.push(m);
          }
        }
        return mats.length > 0 ? mats : null;
      };
      const fuel = (): boolean => ['charcoal_bar', 'coal_bar', 'dung_cake', 'peat_brick'].some((id) => had.has(id));
      let grew = true;
      while (grew) {
        grew = false;
        for (const recipe of recipes) {
          if (!known.has(recipe.workshop) || recipe.transform === true || (recipe.fuel && !fuel())) continue;
          const mats = recipe.inputs.map(alternativesHad);
          if (mats.some((m) => m === null)) continue;
          for (const out of recipe.outputs) {
            const from = 'from' in out.material ? mats[out.material.index] ?? ['*'] : 'fixed' in out.material ? [out.material.fixed] : 'alloy' in out.material ? [out.material.alloy] : ['*'];
            for (const m of from) if (add(out.item, m)) grew = true;
          }
        }
        // The butcher's dresses a kill.
        if (known.has('butcher') && had.has('corpse')) for (const it of ['raw_meat', 'raw_hide', 'bone_pile', 'tallow']) if (add(it)) grew = true;
        for (const row of studies) {
          const type = row.workshop as string;
          if (known.has(type) || !known.has(row.at)) continue;
          if (row.trial.every((input) => alternativesHad(input) !== null)) {
            known.add(type); grew = true;
            if (process.env['ST_SITES_DEBUG'] !== undefined) report.push(`  ${site.name} ${type} by ${row.trial.map((i) => `${i.match}=${JSON.stringify(alternativesHad(i))}`).join(' ')}`);
          }
        }
      }
      const missing = studies.map((row) => row.workshop as string).filter((type) => !known.has(type)).sort();
      report.push(`${site.name}: ${missing.length === 0 ? 'every workshop' : `waits for ${missing.join(', ')}`}`);
      expect(missing, `${site.name}: workshops its hall cannot work out`).toEqual([]);
    }
    console.log(`[st_sites]\n${report.join('\n')}`);
  },
};

export default scenario;
