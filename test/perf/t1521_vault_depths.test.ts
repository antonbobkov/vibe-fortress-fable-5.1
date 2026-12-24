/**
 * T-1521: how deep the sealed vaults of real sites lie, for the budget of their artifacts
 * (`03-terrain-and-mining.md` § Sealed vaults, `ARTIFACT_VAULT_MID_Z` / `_DEEP_Z`). A measurement, not a
 * gate: it runs only with `T1521_DEPTHS=1`, and prints the vaults by floor level and kind over 200 maps,
 * 25 sites spread over each of eight worlds.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1521_vault_depths.test.ts -f perf_env="T1521_DEPTHS=1"
 */
import { describe, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { localMapSpec } from '@systems/embark';
import { generateLocalMap } from '@systems/terrain/generate';
import { VAULT_KINDS } from '@systems/terrain/generate/vaults';
import { vaultCarving } from '@systems/terrain/generate/vault-artifacts';
import { generate } from '@systems/worldgen';

const WORLDS = 8;
const SITES = 25;

describe.runIf(process.env['T1521_DEPTHS'] === '1')('T-1521 the vaults by depth', () => {
  it('counts them by floor level, kind and cut', () => {
    const registry = contentRegistry();
    const biomes = registry.table<{ id: string; embarkable: boolean }>('biomes');
    const levels = new Map<number, Record<string, number>>();
    const cuts = new Map<number, number>();
    let vaults = 0;
    for (let s = 0; s < WORLDS; s += 1) {
      const world = generate(`t1521-depth-${s}`, WORLD_SIZE_STANDARD, registry);
      const sites = world.regions.filter((r) => biomes.byId(r.biome)?.embarkable === true);
      for (let k = 0; k < SITES; k += 1) {
        const { result } = generateLocalMap(localMapSpec(world, sites[Math.floor(((k + 0.5) * sites.length) / SITES)]!.id, registry), registry);
        for (const v of result.vaults) {
          const row = levels.get(v.z0 + 1) ?? {};
          row[v.kind] = (row[v.kind] ?? 0) + 1;
          levels.set(v.z0 + 1, row);
          const cut = vaultCarving(v, registry)?.artCut ?? 0;
          cuts.set(cut, (cuts.get(cut) ?? 0) + 1);
          vaults += 1;
        }
      }
    }
    let below = 0;
    const lines = Array.from(levels.keys()).sort((a, b) => a - b).map((z) => {
      const row = levels.get(z) as Record<string, number>;
      const n = Object.values(row).reduce((a, b) => a + b, 0);
      below += n;
      return `| ${z} | ${VAULT_KINDS.map(([kind]) => row[kind] ?? 0).join(' | ')} | ${n} | ${Math.round((below / vaults) * 100)}% |`;
    });
    console.log([`T-1521: ${vaults} vaults on ${WORLDS * SITES} maps`, `| floor z | ${VAULT_KINDS.map(([kind]) => kind).join(' | ')} | all | at or under |`, ...lines,
      `by cut: ${Array.from(cuts.keys()).sort().map((c) => `${c}: ${cuts.get(c)}`).join(', ')}`].join('\n'));
  }, 1_200_000);
});
