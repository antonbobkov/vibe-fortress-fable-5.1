/**
 * 20 § Party, Old work: the artifact a caravan now and then brings to sell, an extra good on a stream of
 * its own, carried once more by that people's next caravan when nobody bought it.
 */
import type { KeptArtifact } from '@core/artifacts';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { Civ } from '@core/types';
import { artifactFacts } from '@systems/items/artifacts';
import type { ItemsApi } from '@core/system';
import { ARTIFACT_TRADE_DEEP_METAL, ARTIFACT_TRADE_DEEP_REP, ARTIFACT_TRADE_PERMILLE, ARTIFACT_TRADE_REP, ARTIFACT_TRADE_YEAR } from './constants';

/**
 * The old work a caravan of `civ` brings, if any. Before `ARTIFACT_TRADE_YEAR` or under
 * `ARTIFACT_TRADE_REP` the stream is not even asked for, so nothing else is drawn differently.
 */
export function rollOldWork(registry: Registry, items: Pick<ItemsApi, 'designArtifact'>, civ: Civ, year: number, reputation: number, tick: number, stream: () => RngStream): KeptArtifact | null {
  if (year < ARTIFACT_TRADE_YEAR || reputation < ARTIFACT_TRADE_REP) return null;
  const rng = stream();
  if (!rng.chance(ARTIFACT_TRADE_PERMILLE)) return null;
  const facts = artifactFacts(registry);
  const source = facts.source(`trader_${civ}`);
  const materials = civ === 'mountainhome' && reputation >= ARTIFACT_TRADE_DEEP_REP ? [...source.materials, ARTIFACT_TRADE_DEEP_METAL] : source.materials;
  const design = items.designArtifact?.({ road: 'trader', types: source.types, materials, budget: source.budget + rng.int(0, source.roll ?? 0) }, rng) ?? null;
  if (design === null) return null;
  const quality = rng.pick(source.quality);
  const gems = facts.channelGems(design.type, design.traits);
  return { design, quality, road: 'trader', fromTick: tick, ...(gems.length === 0 ? {} : { stone: rng.pick(gems) }) };
}
