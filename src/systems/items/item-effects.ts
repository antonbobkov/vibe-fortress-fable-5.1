/**
 * The one reader of what an item does beside its row (`02-systems/25-runecraft.md` § Enchantments in
 * combat): a stone's effects and an artifact's. An item with neither costs two field reads.
 */

import { C, type Item } from '@core/components';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { effectSum, itemEnchantEffects, type EntityGet } from '@systems/magic/enchant';
import { artifactFacts, type ArtifactEffectKind, type ItemArtEffect } from './artifacts';

const NO_EFFECTS: readonly ItemArtEffect[] = Object.freeze([]);

/** An artifact's effects with their settings, its quirk's last; empty for item 0 and for an item that is no artifact. */
export function artifactEffects(entities: EntityGet, registry: Registry, itemId: EntityId): readonly ItemArtEffect[] {
  const art = itemId === 0 ? undefined : entities.get<Item>(itemId, C.Item)?.art;
  return art === undefined ? NO_EFFECTS : artifactFacts(registry).effectsOf(art);
}

/**
 * `items.effect(itemId, kind)`: the larger of the stone's sum and the artifact's sum of the kind; the
 * one there is when the other has none; 0 for neither. `vs_kind_percent` depends on the foe: read it
 * from {@link artifactEffects}.
 */
export function itemEffect(entities: EntityGet, registry: Registry, itemId: EntityId, kind: ArtifactEffectKind | (string & {})): number {
  const stones = itemEnchantEffects(entities, registry, itemId);
  const stone = stones.length === 0 ? 0 : effectSum(stones, kind);
  let art: number | undefined;
  for (const e of artifactEffects(entities, registry, itemId)) if (e.kind === kind) art = (art ?? 0) + e.value;
  if (art === undefined) return stone;
  return stones.some((e) => e.kind === kind) ? Math.max(stone, art) : art;
}
