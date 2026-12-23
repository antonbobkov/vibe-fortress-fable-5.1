/**
 * T-1495: how often `barrow_downs` and `black_mere` come up on the world map: a count over
 * `T1495_WORLDS` (100) generated standard worlds, no play. For each trait: the regions with it as a
 * share of those that meet its requirements, and of those that could still roll it (01 § Traits, the
 * late traits), and the worlds that offer at least one. `T1495_TRAITS=1`; not part of `npm test`.
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1495_trait_count.test.ts -f perf_env="T1495_TRAITS=1"
 */
import { describe, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { generate, type GenRegion } from '@systems/worldgen';
import { TRAIT_MAX_PER_REGION } from '@systems/worldgen/constants';
import { LATE_TRAITS, meets, traitsInTableOrder } from '@systems/worldgen/stages/traits';

describe('T-1495 trait frequency', () => {
  it.runIf(process.env['T1495_TRAITS'] === '1')('counts', () => {
    const registry = contentRegistry();
    const worlds = Number(process.env['T1495_WORLDS'] ?? 100);
    const traits = traitsInTableOrder(registry);
    const companion = new Map(traits.map((t) => [t.id, t.companion]));
    const biomes = registry.table<{ id: string; embarkable: boolean }>('biomes');
    const rows = new Map(traits.map((t) => [t.id, { embarkable: 0, meets: 0, rolled: 0, has: 0, worlds: 0, perWorld: [] as number[] }]));
    for (let i = 0; i < worlds; i += 1) {
      const world = generate(`t1495-world-${i}`, WORLD_SIZE_STANDARD, registry);
      const land = world.regions.filter((r) => biomes.byId(r.biome)?.embarkable === true) as unknown as GenRegion[];
      for (const t of traits) {
        const row = rows.get(t.id)!;
        const late = LATE_TRAITS.indexOf(t.id);
        let here = 0;
        for (const r of land) {
          row.embarkable += 1;
          const has = r.traits.includes(t.id);
          if (has) here += 1;
          if (!has && !meets(t.requirements, r)) continue;
          row.meets += 1;
          // What the region had when this late trait was rolled: all but the late ones after it.
          const before = r.traits.filter((id) => id !== t.id && (late < 0 || LATE_TRAITS.indexOf(id) < late));
          if (before.length < TRAIT_MAX_PER_REGION && before.every((id) => companion.get(id) === true)) row.rolled += 1;
        }
        row.has += here;
        row.perWorld.push(here);
        if (here > 0) row.worlds += 1;
      }
    }
    for (const [id, r] of rows) {
      const sorted = r.perWorld.sort((a, b) => a - b);
      console.log(`[t1495_traits] ${JSON.stringify({ id, worlds: r.worlds, regions: r.has, percentOfMeeting: Math.round(10000 * r.has / Math.max(1, r.meets)) / 100,
        percentOfRolled: Math.round(10000 * r.has / Math.max(1, r.rolled)) / 100, percentOfEmbarkable: Math.round(10000 * r.has / Math.max(1, r.embarkable)) / 100,
        perWorldMedian: sorted[Math.floor(sorted.length / 2)], perWorldMin: sorted[0], perWorldMax: sorted[sorted.length - 1] })}`);
    }
  });
});
