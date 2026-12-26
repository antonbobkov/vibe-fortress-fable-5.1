/**
 * Hostile equipment and skills generation per gear tier.
 * `02-systems/18-threats-monsters-and-raids.md` § Party composition,
 * `03-content/threat-schedules.md` § Hostile gear by tier.
 */

import { C, ItemFlag, type Equipment } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { ItemsApi } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { HOSTILE_SKILL_PER_TIER } from '@systems/combat/constants';
import { DREAD_HEXER_EVERY } from './constants';

export interface GearKitItem {
  item: string;
  chance: number; // permille 1..1000
  count?: number;
  /** The stone set in the item after spawn (a hexer's wand): a material id. */
  stone?: string;
  /** "A, B or C": when the row's roll passes, one of these, drawn uniformly (T-1399). `item` is the first. */
  oneOf?: string[];
  /** "X 50% else Y": the item taken when the row's roll fails (T-1399). */
  fallback?: string;
  /** The material the row names ("30 bone arrows"), over the tier's own (T-1399). */
  material?: string;
}

export interface GearTierRow {
  tier: number;
  metal: string | null;
  kits: {
    warrior: GearKitItem[];
    archer: GearKitItem[];
    captain: GearKitItem[];
    hexer?: GearKitItem[];
    hexerDread?: GearKitItem[];
    /** 18 § Siege breakers: the picklock's kit (T-823). */
    picklock?: GearKitItem[];
    /** 25 § Hexers, The bone-caller. */
    bonecaller?: GearKitItem[];
  };
}

/**
 * Calculates effective gear tier:
 * `tier = min(peril, 3)` for warriors and archers; sieges `+1`; captains `+1`;
 * tier 0 exists only for restless dead and bandits.
 */
export function calculateGearTier(
  peril: number,
  kind: string,
  isCaptain: boolean,
): number {
  if (kind === 'bandits' || kind === 'restless_dead') {
    return 0;
  }
  let tier = Math.min(peril, 3);
  if (kind === 'siege') tier += 1;
  if (isCaptain) tier += 1;
  return Math.min(4, Math.max(0, tier));
}

/** The quality of a captain's kit: fine. */
export const CAPTAIN_QUALITY = 2;
/** Kit pieces of wood and of leather whatever the tier's metal is. */
const WOODEN_KIT: ReadonlySet<string> = new Set(['bow', 'club', 'wand']);
const LEATHER_KIT: ReadonlySet<string> = new Set(['cap', 'leather_jerkin', 'leggings', 'leather_boots', 'quiver']);

/** The material a kit's piece is made of where its row names none (threat-schedules.md § Hostile gear by tier). */
export function kitMaterial(item: string, metal: string): string {
  return WOODEN_KIT.has(item) ? 'oak' : LEATHER_KIT.has(item) ? 'leather' : metal;
}

/** An artifact a captain has in hand or on: it takes the place of the first piece of its slot that the kit rolls. */
export interface KitArtifact { readonly itemId: EntityId; readonly slot: 'weapon' | 'shield' | keyof Equipment['armor'] }

/** A row of the skills table, as far as {@link isCombatSkill} reads it. */
export interface SkillKindRow {
  readonly id: string;
  readonly labor: string | null;
  readonly military: string | null;
}

/**
 * 18 § Party composition: a combat skill is one with a military title or no labor: every weapon
 * skill, `unarmed`, `dodge`, `shield`, `armor_use` and `runecraft` (a hexer's wand).
 */
export function isCombatSkill(row: SkillKindRow | undefined): boolean {
  return row !== undefined && (row.military !== null || row.labor === null);
}

/**
 * Assigns Skills to a hostile creature: every combat skill ({@link isCombatSkill}) at
 * `2 + HOSTILE_SKILL_PER_TIER × gear tier` (captains + 2), or `atLeast`, every other skill 0 (T-866).
 */
export function assignHostileSkills(
  entities: EntityStore,
  registry: Registry,
  creatureId: EntityId,
  gearTier: number,
  isCaptain: boolean,
  atLeast = 0,
): void {
  const table = registry.table<SkillKindRow>('skills');
  const skillsCount = table.size;
  const level = new Uint8Array(skillsCount + 1);
  const xp = new Uint16Array(skillsCount + 1);
  const skillVal = Math.max(atLeast, 2 + HOSTILE_SKILL_PER_TIER * gearTier + (isCaptain ? 2 : 0));

  for (let s = 1; s <= skillsCount; s++) {
    if (isCombatSkill(table.byIndex(s))) level[s] = skillVal;
  }

  entities.add(creatureId, C.Skills, { level, xp, lastRaised: 0 });
}

/** The highest combat skill of a creature; 0 with none. */
export function bestCombatSkill(entities: EntityStore, registry: Registry, id: EntityId): number {
  const table = registry.table<SkillKindRow>('skills');
  return Array.from(entities.get(id, C.Skills)?.level ?? []).reduce((best, level, s) => (s > 0 && level > best && isCombatSkill(table.byIndex(s)) ? level : best), 0);
}

/** 25 § Hexers: a hexer whose entity id is a multiple of `DREAD_HEXER_EVERY` takes the dread hexer kit. */
export function carriesDread(creatureId: EntityId): boolean {
  return DREAD_HEXER_EVERY > 0 && creatureId % DREAD_HEXER_EVERY === 0;
}

/**
 * Equips a hostile creature with weapons and armor according to gear tier.
 */
export function equipHostileCreature(
  world: { entities: EntityStore; services: { items?: ItemsApi | null; spawn: { item(type: number, material: number, at: number, count?: number, quality?: number): EntityId } } },
  registry: Registry,
  rng: RngStream,
  creatureId: EntityId,
  tile: TileIndex,
  role: string,
  gearTier: number,
  isCaptain: boolean,
  artifact: KitArtifact | null = null,
): void {
  const entities = world.entities;
  const itemsTable = registry.table<{ id: string; category?: string }>('items');
  const materialsTable = registry.table<{ id: string }>('materials');
  const weaponsTable = registry.table<{ id: string; weaponClass?: string }>('weapons');
  const armorTable = registry.table<{ id: string; armorSlot?: 'head' | 'body' | 'arms' | 'legs' | 'feet' | 'shield' }>('armor');

  const gearTiersList = registry.derived<readonly GearTierRow[]>('gearTiers');
  const tierRow = gearTiersList.find((r) => r.tier === gearTier);
  if (!tierRow) return;

  const equip: Equipment = {
    weapon: 0,
    shield: 0,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 },
    quiver: 0,
  };

  if (artifact !== null) {
    if (artifact.slot === 'weapon' || artifact.slot === 'shield') equip[artifact.slot] = artifact.itemId;
    else equip.armor[artifact.slot] = artifact.itemId;
  }
  // 18 § Artifacts in captains' hands: the slot whose first piece is still to be left out.
  let taken = artifact?.slot;

  const metalId = tierRow.metal ?? 'iron';
  const metalMat = materialsTable.index(metalId) > 0 ? materialsTable.index(metalId) : materialsTable.index('iron');
  const leatherMat = materialsTable.index('leather') > 0 ? materialsTable.index('leather') : metalMat;
  const woodMat = materialsTable.index('oak') > 0 ? materialsTable.index('oak') : metalMat;

  // Quality: Captain Fine (2), Tier 0 Poor (0), Common (1)
  const quality = isCaptain ? CAPTAIN_QUALITY : gearTier === 0 ? 0 : 1;

  const kitItemsToRoll: GearKitItem[] = [];
  if (role === 'archers') {
    kitItemsToRoll.push(...tierRow.kits.archer);
  } else if (role === 'hexer') {
    // 25 § Hexers: the kit is chosen by the hexer's id, so the choice draws nothing.
    kitItemsToRoll.push(...((carriesDread(creatureId) ? tierRow.kits.hexerDread : tierRow.kits.hexer) ?? []));
  } else if (role === 'bonecaller') {
    kitItemsToRoll.push(...(tierRow.kits.bonecaller ?? []));
  } else if (role === 'picklock' || role === 'sapper' || role === 'driver' || role === 'blaster' || role === 'porter' || role === 'engineer') {
    // 18 § Siege breakers (T-823, T-824, T-825, T-826): a dagger, a cap and a jerkin, whole, with no roll.
    kitItemsToRoll.push(...(tierRow.kits.picklock ?? []));
  } else if (role === 'rockgnaw' || role === 'engine') {
    // 18 § Siege breakers (T-825): the beast carries nothing, nor does the catapult.
  } else {
    kitItemsToRoll.push(...tierRow.kits.warrior);
  }
  if (isCaptain) {
    kitItemsToRoll.push(...tierRow.kits.captain);
  }

  // 25 § Hexers: a hexer's kit is fixed and draws nothing, so 18's stream runs as it would without hexers; a bone-caller's too.
  const fixedKit = role === 'hexer' || role === 'bonecaller' || role === 'picklock' || role === 'sapper' || role === 'driver' || role === 'rockgnaw' || role === 'blaster' || role === 'porter' ||
    role === 'engineer' || role === 'engine';
  for (const kitItem of kitItemsToRoll) {
    // threat-schedules.md § Hostile gear by tier: a row rolls its chance; "A, B or C" then draws one of
    // them uniformly, and "X 50% else Y" takes Y when the roll fails (T-1399). A fixed kit takes
    // each row's first item whole.
    let itemId = kitItem.item;
    if (!fixedKit) {
      if (rng.int(1, 1000) > kitItem.chance) {
        if (kitItem.fallback === undefined) continue;
        itemId = kitItem.fallback;
      } else if (kitItem.oneOf !== undefined && kitItem.oneOf.length > 1) {
        itemId = kitItem.oneOf[rng.int(0, kitItem.oneOf.length - 1)] ?? kitItem.item;
      }
    }

    const itemType = itemsTable.index(itemId);
    if (itemType <= 0) continue;

    // Pick appropriate material
    let matIdx = metalMat;
    const wDef = weaponsTable.byId(itemId);
    const aDef = armorTable.byId(itemId);
    // 18 § Siege breakers (T-839): the ram's crew carry the ram, unarmoured, with no shield. The kit
    // is still rolled, so the draws are those of any warrior.
    if (role === 'ram' && aDef !== undefined) continue;
    // 18 § Siege breakers, ladders: a ladder's carriers have their hands full; no shield (the kit is still rolled).
    if (role === 'ladder' && aDef?.armorSlot === 'shield') continue;

    if (taken !== undefined && (wDef !== undefined ? 'weapon' : aDef?.armorSlot) === taken) {
      taken = undefined;
      continue;
    }

    const named = kitItem.material === undefined ? 0 : materialsTable.index(kitItem.material);
    if (named > 0) {
      // "30 wooden arrows", "30 bone arrows": the row names its material.
      matIdx = named;
    } else if (WOODEN_KIT.has(itemId)) {
      matIdx = woodMat;
    } else if (LEATHER_KIT.has(itemId)) {
      matIdx = leatherMat;
    }

    const count = kitItem.count ?? 1;
    const spawnedId = world.services.spawn.item(itemType, matIdx, tile, count, quality);
    if (spawnedId === 0) continue;
    // 25 § Hexers: a kit row's stone is written after spawn, as a runeforge writes a channel's.
    const stone = kitItem.stone === undefined ? 0 : materialsTable.index(kitItem.stone);
    if (stone > 0) {
      const item = entities.get(spawnedId, C.Item);
      if (item !== undefined) entities.add(spawnedId, C.Item, { ...item, stone });
    }

    // Foreign equipment belongs to its carrier and uses 13 for every mutation.
    world.services.items?.setFlag(spawnedId, ItemFlag.Foreign, true);
    world.services.items?.attachToCarrier(spawnedId, creatureId);
    world.services.items?.setOwner(spawnedId, creatureId);

    if (wDef) {
      // If weapon slot is empty, equip it
      if (equip.weapon === 0) {
        equip.weapon = spawnedId;
      }
    } else if (aDef) {
      if (aDef.armorSlot === 'shield') {
        if (equip.shield === 0) {
          equip.shield = spawnedId;
        }
      } else if (aDef.armorSlot) {
        if (equip.armor[aDef.armorSlot] === 0) {
          equip.armor[aDef.armorSlot] = spawnedId;
        }
      }
    } else if (itemId === 'quiver') {
      equip.quiver = spawnedId;
    }
  }

  entities.add(creatureId, C.Equipment, equip);
}
