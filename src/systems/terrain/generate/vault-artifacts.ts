/**
 * Stage 10a, the vaults' artifacts (`03-terrain-and-mining.md` § Sealed vaults, The artifact): one in
 * every vault, drawn after every vault is placed and filled, on a stream of its own
 * (`terrain.artifacts`), so nothing else of a map draws other numbers for it. It joins the vault's
 * contents and is laid with them when the vault opens.
 */

import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TileIndex } from '@core/types';
import type { Map3D } from '@core/map3d';
import { ARTIFACT_STREAMS, artifactFacts } from '@systems/items/artifacts';
import { ARTIFACT_RELIC_BUDGET, ARTIFACT_VAULT_DEEP_Z, ARTIFACT_VAULT_MID_Z } from '../constants';
import { stageStream, type LocalGen } from './common';
import { VAULT_RELIC_CROWN, type VaultContent, type VaultRecord } from './vaults';

/** What the carving says the artifact is. */
export type VaultArtClass = 'weapon' | 'armor' | 'tool' | 'staff';

/** The budget of a vault's artifact, and how deeply its carving is cut: a king's tomb's, else by the level of the chamber's floor. */
export function vaultArtifactBudget(vault: { readonly kind: string; readonly z0: number }, registry: Registry): number {
  if (vault.kind === 'tomb') return ARTIFACT_RELIC_BUDGET;
  const floor = vault.z0 + 1;
  return artifactFacts(registry).source('vault').budget + (floor <= ARTIFACT_VAULT_DEEP_Z ? 2 : floor <= ARTIFACT_VAULT_MID_Z ? 1 : 0);
}

/** The carving's word for an artifact of the type: a battle axe fells trees and is a weapon all the same. */
export function vaultArtClass(type: string, registry: Registry): VaultArtClass {
  const on = artifactFacts(registry).classesOf(type);
  if (on.has('staff')) return 'staff';
  if (on.has('pick')) return 'tool';
  return on.has('armor') || on.has('shield') ? 'armor' : 'weapon';
}

/** What a vault's carving names of its artifact; nothing of one with none (an older map's, or a vault already open). */
export function vaultCarving(vault: { readonly kind: string; readonly z0: number; readonly contents: readonly VaultContent[] }, registry: Registry): { artClass: VaultArtClass; artCut: number } | undefined {
  const art = vault.contents.find((c) => c.art !== undefined);
  return art === undefined ? undefined : { artClass: vaultArtClass(art.type, registry), artCut: vaultArtifactBudget(vault, registry) };
}

/**
 * A vault's contents with its artifact among them. The draws: the quality (where the source names
 * more than one), the design (13 § Artifacts, The draws), a staff's gem, and its tile among the
 * chamber's floor tiles nothing else lies on. A king's relic weapon is the artifact itself and draws
 * its traits alone; beside a crown, which no trait fits, lies the king's helm or shield. `taken` says
 * a name is in use.
 */
export function withArtifact(map: Map3D, registry: Registry, st: RngStream, vault: Omit<VaultRecord, 'guardian'>, taken: (name: string) => boolean): VaultContent[] {
  const facts = artifactFacts(registry);
  const source = facts.source(vault.kind === 'tomb' ? 'tomb' : vault.kind === 'hollow' ? 'hollow_vault' : 'vault');
  const budget = vaultArtifactBudget(vault, registry);
  const contents = vault.contents.slice();
  const relicAt = contents.findIndex((c) => c.name !== undefined && c.type !== VAULT_RELIC_CROWN);
  const relic = contents[relicAt];
  if (relic !== undefined) {
    const design = facts.design({ ...source, budget, type: relic.type, material: relic.material, name: relic.name as string }, st);
    if (design !== null) contents[relicAt] = { ...relic, art: artOf(design) };
    return contents;
  }
  const quality = st.pick(source.quality);
  const design = facts.design({ ...source, budget }, st, taken);
  if (design === null) return contents;
  const gems = facts.channelGems(design.type, design.traits);
  const stone = gems.length === 0 ? undefined : st.pick(gems);
  const used = new Set(contents.map((c) => c.tile));
  const free: TileIndex[] = [];
  for (let y = vault.y0 + 1; y < vault.y1; y += 1) {
    for (let x = vault.x0 + 1; x < vault.x1; x += 1) {
      const i = map.index(x, y, vault.z0 + 1);
      if (!used.has(i)) free.push(i);
    }
  }
  if (free.length === 0) return contents;
  contents.push({
    type: design.type, material: design.material, count: 1, quality, tile: st.pick(free), name: design.name, art: artOf(design),
    ...(stone === undefined ? {} : { stone }),
  });
  return contents;
}

function artOf(design: NonNullable<VaultContent['art']>): NonNullable<VaultContent['art']> {
  const { traits, kind, quirk } = design;
  return { traits, ...(kind === undefined ? {} : { kind }), ...(quirk === undefined ? {} : { quirk }) };
}

/** An artifact in every vault, in the order the vaults were laid. */
export function stageVaultArtifacts(g: LocalGen): void {
  if (g.vaults.length === 0) return;
  const st = stageStream(g.s, ARTIFACT_STREAMS.vault);
  const taken = (name: string): boolean => g.vaults.some((v) => v.contents.some((c) => c.name === name));
  for (let k = 0; k < g.vaults.length; k += 1) {
    const vault = g.vaults[k] as VaultRecord;
    g.vaults[k] = { ...vault, contents: withArtifact(g.map, g.registry, st, vault, taken) };
  }
}
