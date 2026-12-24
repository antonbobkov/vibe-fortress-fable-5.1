/**
 * The one reader of what an item does beside its row (`02-systems/25-runecraft.md` § Enchantments in
 * combat): a stone's effects and an artifact's. An item with neither costs two field reads.
 */

import { C, type Equipment, type Item, type Worker } from '@core/components';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { effectSum, itemEnchantEffects, type EntityGet } from '@systems/magic/enchant';
import { artifactFacts, ofKind, type ArtifactEffectKind, type ItemArtEffect } from './artifacts';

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

/**
 * `vs_kind_percent`: what a hit with the item adds against this foe: the largest among the stone's
 * `vs_deep_percent` (a foe of the `deep` faction) and the artifact's killer when the foe is of its kind.
 */
export function kindPercent(entities: EntityGet, registry: Registry, itemId: EntityId, foeId: EntityId): number {
  const art = artifactEffects(entities, registry, itemId);
  const stones = itemEnchantEffects(entities, registry, itemId);
  if (art.length === 0 && stones.length === 0) return 0;
  const foe = entities.get(foeId, C.Creature);
  if (foe === undefined) return 0;
  let best = foe.faction === 'deep' ? effectSum(stones, 'vs_deep_percent') : 0;
  for (const e of art) {
    if (e.kind !== 'vs_kind_percent' || e.against === undefined) continue;
    const row = registry.table<{ id: string; size: number }>('creatures').byIndex(foe.species);
    if (row !== undefined && ofKind(e.against, { species: row.id, faction: foe.faction, size: row.size })) best = Math.max(best, e.value);
  }
  return best;
}

// ---------- borne: in use ----------

const ARMOR_SLOTS = ['head', 'body', 'arms', 'legs', 'feet'] as const;
const CLOTHING_SLOTS = ['body', 'legs', 'feet', 'over'] as const;

/** What the creature strikes with: its weapon, else the tool of its job; 0 for neither. */
export function wieldedItem(entities: EntityGet, id: EntityId): EntityId {
  return entities.get<Equipment>(id, C.Equipment)?.weapon || (entities.get<Worker>(id, C.Worker)?.toolId ?? 0);
}

/** Whether the item is in use by the creature that carries it: in its hands, on its arm or worn. */
export function inUseBy(entities: EntityGet, id: EntityId, itemId: EntityId): boolean {
  const equip = entities.get<Equipment>(id, C.Equipment);
  if (itemId === 0) return false;
  if (wieldedItem(entities, id) === itemId || entities.get<Worker>(id, C.Worker)?.toolId === itemId) return true;
  return equip !== undefined && (equip.shield === itemId || ARMOR_SLOTS.some((s) => equip.armor[s] === itemId) || CLOTHING_SLOTS.some((s) => equip.clothing[s] === itemId));
}

/** An artifact on the map that is in use and does `kind`, with its bearer. */
export interface BorneArtifact { readonly itemId: EntityId; readonly bearerId: EntityId; readonly effect: ItemArtEffect }

/**
 * The artifacts in use on the map that do `kind`, found from 13's list and not from the creatures, so a
 * fortress that never met one pays nothing. `items` is `ItemsReader.artifactItems()`.
 */
export function borneArtifacts(entities: EntityGet, registry: Registry, items: readonly EntityId[], kind: ArtifactEffectKind): BorneArtifact[] {
  const out: BorneArtifact[] = [];
  for (const itemId of items) {
    const bearerId = entities.get<Item>(itemId, C.Item)?.carriedBy ?? 0;
    if (bearerId === 0) continue;
    const effect = artifactEffects(entities, registry, itemId).find((e) => e.kind === kind);
    if (effect !== undefined && inUseBy(entities, bearerId, itemId)) out.push({ itemId, bearerId, effect });
  }
  return out;
}

/**
 * The effects of every artifact the creature bears (`13` § Artifacts: borne means in use): the weapon
 * and the tool in its hands, its shield, its armor head to feet, its clothing. Empty with none.
 */
export function borneArtEffects(entities: EntityGet, registry: Registry, id: EntityId): readonly ItemArtEffect[] {
  let out: ItemArtEffect[] | undefined;
  const add = (itemId: EntityId): void => {
    const effects = artifactEffects(entities, registry, itemId);
    if (effects.length > 0) (out ??= []).push(...effects);
  };
  const equip = entities.get<Equipment>(id, C.Equipment);
  const tool = entities.get<Worker>(id, C.Worker)?.toolId ?? 0;
  if (equip !== undefined) {
    add(equip.weapon);
    add(equip.shield);
    for (const slot of ARMOR_SLOTS) add(equip.armor[slot]);
    for (const slot of CLOTHING_SLOTS) add(equip.clothing[slot]);
  }
  if (tool !== equip?.weapon) add(tool);
  return out ?? NO_EFFECTS;
}
