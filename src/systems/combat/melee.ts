/**
 * Melee combat resolution: `02-systems/16-combat.md` § Melee resolution,
 * `04-implementation/algorithms/combat-and-health.md` § Melee.
 */

import { C, type Attributes, type Body } from '@core/components';
import { FLUID_DEEP_LEVEL } from '@core/constants';
import { crowdTicks } from '@core/crowding';
import { effectValue, hastedTicks, immuneToBurn } from '@core/effects';
import { speciesHas } from '@core/species-flags';
import { BODY_SLOTS } from '@core/types';
import type { BodySlot, DamageType, EntityId, Quality } from '@core/types';
import type { EntityStore } from '@core/entities';
import type { Map3D } from '@core/map3d';
import { liesAsleep } from '@core/movement';
import { isQuiet } from '@core/keeper';
import type { Registry } from '@core/registry';
import { BEAST_HOLDS_BACK_PERCENT } from '@systems/threats/constants';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import { grantXp } from '@systems/dwarves';
import { woundTypeFor } from '@systems/health/wounds';
import { artifactEffects, itemEffect, kindPercent } from '@systems/items/item-effects';
import type { ItemArtEffect } from '@systems/items/artifacts';
import { applyEnchantOnHit } from '@systems/magic/cast';
import { effectSum, itemEnchantEffects } from '@systems/magic/enchant';
import { leftFight } from './called-back';
import type { ChargeTrait } from './charge';
import {
  BLUNT_THROUGH_PERCENT,
  CHARGE_KNOCK_TICKS,
  CREATURE_ATTRIBUTE_DEFAULT,
  CREATURE_BASE_SKILL,
  MIN_ATTACK_COOLDOWN,
  PERCEPTION_RADIUS,
  QUALITY_COMBAT_MULT,
  TARGET_LOSE_TICKS,
} from './constants';

export type MeleeOutcome = 'hit' | 'miss' | 'parried' | 'blocked';

export interface MeleeResult {
  outcome: MeleeOutcome;
  damage: number;
  part: BodySlot | null;
  damageType: DamageType | string;
}

export interface ArmorPiece {
  id: EntityId;
  layer: 'plate' | 'mail' | 'scale' | 'leather' | 'padding';
  armor: number;
  armorMult: number;
  coverage: number;
  qualityArmorMult: number;
}

interface WeaponRow {
  readonly id: string;
  readonly name: string;
  readonly weaponClass: string;
  readonly skill: string;
  readonly damageType: DamageType | null;
  readonly damage: number;
  readonly size: number;
  readonly hands: number;
  readonly launcher?: {
    range: number;
    power: number;
    /** Absent: a channel (`25` § Channels). */
    ammo?: string;
  };
}

interface ArmorRow {
  readonly id: string;
  readonly name: string;
  readonly armorSlot: 'head' | 'body' | 'arms' | 'legs' | 'feet' | 'shield';
  readonly covers: readonly { part: BodySlot; coverage: number }[];
  readonly layer: 'plate' | 'mail' | 'scale' | 'leather' | 'padding' | 'none';
  readonly armor: number;
  readonly weight: number;
}

interface MetalRow {
  readonly id: string;
  readonly weaponMult: number;
  readonly armorMult: number;
  readonly bluntBonus: number;
}

interface MaterialRow {
  readonly id: string;
  readonly class: string;
  readonly sharpness?: number;
}

interface ItemRow {
  readonly id: string;
  readonly category: string;
}

interface AttackDef {
  readonly name: string;
  readonly type: DamageType | string;
  readonly damage: number;
  readonly size: number;
  /** A venom the attack carries (creatures.md: "(venom: pain +20 for 300 ticks)"). */
  readonly onHit?: { readonly kind: 'pain'; readonly value: number; readonly ticks: number };
  /** The bracket of a charge (creatures.md: "(charge: 4 tiles, ×2, knocks down)"). */
  readonly charge?: ChargeTrait;
}

interface SpeciesRow {
  readonly id: string;
  readonly plan: string;
  readonly naturalArmor: number;
  readonly attacks: readonly AttackDef[];
}

interface BodyPlanRow {
  readonly id: string;
  readonly parts: Record<BodySlot, { hit: number; hpFactor: number }>;
}

/** Outer layer first: plate, mail, scale (between leather and mail, 16 § Concepts), leather, padding. */
const LAYER_RANK: Record<string, number> = {
  plate: 5,
  mail: 4,
  scale: 3,
  leather: 2,
  padding: 1,
};

export type ArmorLayer = 'padding' | 'leather' | 'scale' | 'mail' | 'plate' | 'ward';

/**
 * `03-content/weapons-and-armor.md` § Damage type versus layer; a test compares it with
 * `damageVsLayer.json`. A type with no row (the wyrm's `burn`) multiplies by 1.0.
 */
export const DAMAGE_VS_LAYER: Readonly<Record<DamageType, Readonly<Record<ArmorLayer, number>>>> = {
  edge: { padding: 0.6, leather: 0.8, scale: 1.0, mail: 1.2, plate: 1.1, ward: 1.0 },
  pierce: { padding: 0.4, leather: 0.6, scale: 0.7, mail: 0.8, plate: 1.2, ward: 1.0 },
  blunt: { padding: 1.2, leather: 1.0, scale: 0.8, mail: 0.5, plate: 0.9, ward: 1.0 },
  ember: { padding: 0.3, leather: 0.6, scale: 0.6, mail: 0.4, plate: 0.8, ward: 2.0 },
  frost: { padding: 1.0, leather: 0.8, scale: 0.7, mail: 0.3, plate: 0.5, ward: 2.0 },
};

export function getDamageVsLayer(type: DamageType | string, layer: ArmorLayer): number {
  return DAMAGE_VS_LAYER[type as DamageType]?.[layer] ?? 1.0;
}

/** The damage types a natural or weapon attack may carry (`25-runecraft.md` § Damage types). */
export function isDamageType(type: string): type is DamageType {
  return type === 'edge' || type === 'pierce' || type === 'blunt' || type === 'ember' || type === 'frost';
}

export function getSkill(entities: EntityStore, registry: Registry, id: EntityId, skillId: string): number {
  const skills = entities.get(id, C.Skills);
  if (skills === undefined) return CREATURE_BASE_SKILL;
  const s = registry.table('skills').index(skillId);
  if (s < 0) return CREATURE_BASE_SKILL;
  return skills.level[s] ?? CREATURE_BASE_SKILL;
}

export function getAttribute(entities: EntityStore, id: EntityId, attr: keyof Attributes): number {
  const attrs = entities.get(id, C.Attributes);
  return attrs !== undefined ? attrs[attr] : CREATURE_ATTRIBUTE_DEFAULT;
}

export function isWarTrained(entities: EntityStore, id: EntityId): boolean {
  const tame = entities.get(id, C.Tame);
  return tame?.trained === 'war';
}

export function isConscious(entities: EntityStore, id: EntityId): boolean {
  const body = entities.get(id, C.Body);
  return body !== undefined ? body.conscious : true;
}

/**
 * Asleep (16 § Melee resolution): a dwarf lying where it sleeps, by core's {@link liesAsleep} (10 §
 * Sleeping; a dwarf on its way to bed is awake, and is hit, parries and blocks as one); a wild animal
 * in its `sleep` state (08 § Wild behavior); a cavern monster lying `asleep` (18 § Cavern monsters).
 */
export function isAsleep(entities: EntityStore, map: Map3D, id: EntityId): boolean {
  if (entities.get(id, C.Wild)?.state === 'sleep') return true;
  if (entities.get(id, C.Hostile)?.behaviorState === 'asleep') return true;
  return liesAsleep(entities, map, id);
}

/**
 * Fleeing (16 § Fleeing and morale in combat): a brain or a wild animal in flight, or a creature
 * under an unexpired `flee` effect (25 § Effects), which is hit at +10 and does not parry or block.
 */
export function isFleeing(entities: EntityStore, id: EntityId, tick: number): boolean {
  if (effectValue(entities, id, 'flee', tick) > 0) return true;
  const brain = entities.get(id, C.Brain);
  if (brain?.behavior === 'flee' || (brain?.behavior === 'patient' && leftFight(entities, id))) return true;
  const wild = entities.get(id, C.Wild);
  if (wild?.state === 'flee') return true;
  return false;
}

export function getMetalWeaponMult(registry: Registry, materialIndex: number): number {
  const matRow = registry.table<MaterialRow>('materials').byIndex(materialIndex);
  if (matRow === undefined) return 1.0;
  if (matRow.class === 'metal') {
    const metalRow = registry.table<MetalRow>('metals').byId(matRow.id);
    if (metalRow !== undefined) return metalRow.weaponMult / 1000;
  } else if (matRow.sharpness !== undefined) {
    return matRow.sharpness / 1000;
  }
  return 1.0;
}

export function getMetalArmorMult(registry: Registry, materialIndex: number): number {
  const matRow = registry.table<MaterialRow>('materials').byIndex(materialIndex);
  if (matRow === undefined) return 1.0;
  if (matRow.class === 'metal') {
    const metalRow = registry.table<MetalRow>('metals').byId(matRow.id);
    if (metalRow !== undefined) return metalRow.armorMult / 1000;
  }
  return 1.0;
}

export function getBluntBonus(registry: Registry, materialIndex: number): number {
  const matRow = registry.table<MaterialRow>('materials').byIndex(materialIndex);
  if (matRow === undefined) return 0;
  if (matRow.class === 'metal') {
    const metalRow = registry.table<MetalRow>('metals').byId(matRow.id);
    return metalRow?.bluntBonus ?? 0;
  }
  return 0;
}

export interface WieldedWeapon {
  item: EntityId;
  weaponDef: WeaponRow;
  material: number;
  quality: Quality;
}

/** 25 § Enchantments in combat: an artifact's row as its traits have it: `size_delta` on its size, `range` on its launcher's. */
function artifactRow(entities: Pick<EntityStore, 'get'>, registry: Registry, itemId: EntityId, row: WeaponRow): WeaponRow {
  const size = itemEffect(entities, registry, itemId, 'size_delta');
  const range = row.launcher === undefined ? 0 : itemEffect(entities, registry, itemId, 'range');
  if (size === 0 && range === 0) return row;
  return { ...row, size: row.size + size, ...(row.launcher === undefined ? {} : { launcher: { ...row.launcher, range: row.launcher.range + range } }) };
}

export function getWeaponDef(entities: Pick<EntityStore, 'get' | 'alive'>, registry: Registry, itemId: EntityId): WieldedWeapon | null {
  if (itemId === 0 || !entities.alive(itemId)) return null;
  const item = entities.get(itemId, C.Item);
  if (item === undefined) return null;
  const itemRow = registry.table<ItemRow>('items').byIndex(item.type);
  if (itemRow === undefined) return null;
  const weaponRow = registry.table<WeaponRow>('weapons').byId(itemRow.id);
  if (weaponRow === undefined) return null;
  return {
    item: itemId,
    weaponDef: item.art === undefined ? weaponRow : artifactRow(entities, registry, itemId, weaponRow),
    material: item.material,
    quality: item.quality,
  };
}

/**
 * Returns the weapon wielded by creature `id`.
 * Checks `Equipment.weapon` first, then worker tool (`Worker.toolId` for picks/axes).
 */
export function weaponOf(entities: Pick<EntityStore, 'get' | 'alive'>, registry: Registry, id: EntityId): WieldedWeapon | null {
  const equip = entities.get(id, C.Equipment);
  if (equip && equip.weapon !== 0) {
    const w = getWeaponDef(entities, registry, equip.weapon);
    if (w !== null) return w;
  }
  const worker = entities.get(id, C.Worker);
  if (worker && worker.toolId !== 0) {
    const w = getWeaponDef(entities, registry, worker.toolId);
    if (w !== null) return w;
  }
  return null;
}

function borneCrutch(entities: Pick<EntityStore, 'get'>, registry: Registry, itemId: EntityId): boolean {
  const item = entities.get(itemId, C.Item);
  return item?.art !== undefined && registry.table<{ id: string; category: string }>('items').byIndex(item.type)?.category === 'tool/crutch';
}

/** The shield a creature blocks with, or 0: a crutch borne in that hand (§ Bearing an artifact) blocks nothing. */
export function shieldOf(entities: Pick<EntityStore, 'get' | 'alive'>, registry: Registry, id: EntityId): EntityId {
  const equip = entities.get(id, C.Equipment);
  if (equip && equip.shield !== 0 && entities.alive(equip.shield) && !borneCrutch(entities, registry, equip.shield)) {
    return equip.shield;
  }
  return 0;
}

/**
 * 16 § Attack cooldown (T-1420): `size × 3 + 10 − Agility / 10`, rounded down, at least
 * `MIN_ATTACK_COOLDOWN`; before a crowd (22) and `haste` (25). A blow's and a shot's alike.
 */
export function attackCooldownTicks(size: number, agi: number): number {
  return Math.max(MIN_ATTACK_COOLDOWN, Math.floor(size * 3 + 10 - agi / 10));
}

/**
 * 16 § Fleeing and morale in combat (T-1420): an animal or hostile breaks off its fight when its blood
 * is strictly below `percent` of its most (`FLEE_BLOOD_PERCENT` unless its species sets one).
 */
export function bloodBelowPercent(blood: number, maxBlood: number, percent: number): boolean {
  return (blood / maxBlood) * 100 < percent;
}

/**
 * 16 § Targeting (T-1420): a target leaves perception beyond `PERCEPTION_RADIUS` (Chebyshev on the
 * level) or more than two levels away.
 */
export function outOfPerception(dx: number, dy: number, dz: number): boolean {
  return Math.max(dx, dy) > PERCEPTION_RADIUS || dz > 2;
}

/**
 * 16 § Targeting (T-1420): a target unreachable since `since` is dropped once it has been so for
 * `TARGET_LOSE_TICKS` ticks, counting the tick of the first failed approach as the first.
 */
export function targetLost(tick: number, since: number): boolean {
  return tick - since + 1 >= TARGET_LOSE_TICKS;
}

/** 16 § Melee resolution (T-1420): the chance in 100 that a defender's melee weapon parries. */
export function parryChance(skill: number): number {
  return Math.min(30, skill * 2);
}

/** The terms of a blow's hit chance (16 § Melee resolution). */
export interface MeleeHitTerms {
  readonly skill: number;
  readonly dodge: number;
  readonly agiAttacker: number;
  readonly agiDefender: number;
  /** Unconscious or asleep: +40. */
  readonly helpless: boolean;
  /** In flight (a brain or wild animal fleeing, or under a `flee` effect): +10. */
  readonly fleeing: boolean;
  /** In deep, unfrozen water: +20. */
  readonly deepWater: boolean;
  /** The weapon's enchanted `to_hit` (25). */
  readonly bonus: number;
}

/**
 * 16 § Melee resolution (T-1420): `50 + (skill − dodge) × 3 + (Agility(att) − Agility(def)) / 4`
 * (rounded down) `+ 40` helpless `+ 10` fleeing `+ 20` in deep water, clamped to 5..95.
 */
export function meleeHitChance(t: MeleeHitTerms): number {
  const hit = 50 + (t.skill - t.dodge) * 3 + Math.floor((t.agiAttacker - t.agiDefender) / 4) +
    (t.helpless ? 40 : 0) + (t.fleeing ? 10 : 0) + (t.deepWater ? 20 : 0) + t.bonus;
  return Math.max(5, Math.min(95, hit));
}

/** 16 § Melee resolution (T-1420): a launcher used in melee strikes as a club at half damage. */
export const LAUNCHER_MELEE = { damage: 6, size: 5, skill: 'hammer' } as const;

/** 16 § Melee resolution, 08 (T-1420): a war-trained animal's natural attacks deal this much more. */
export const WAR_TRAINED_DAMAGE_MULT = 1.5;
/** 08 (T-1420): natural armour a war-trained animal gains. */
export const WAR_TRAINED_ARMOR = 1;

/**
 * 16 § Melee resolution, 17 (T-1420): Toughness takes `min(10, Toughness / 10)` percent off a hit,
 * rounded to the nearest; a blow's and a missile's alike.
 */
export function afterToughness(damage: number, tou: number): number {
  const touReduction = Math.min(10, tou / 10);
  return Math.round((damage * (100 - touReduction)) / 100);
}

/** The chance in 100 that a held shield stops a hit, blow or missile (`weapons-and-armor.md` § Shields). */
export function blockChance(isBuckler: boolean, shieldSkill: number): number {
  return isBuckler ? Math.min(30, 5 + shieldSkill * 2) : Math.min(40, 10 + shieldSkill * 2);
}

/** The chance in 100 that this shield in this creature's hand stops a blow, or a missile, which `block_missile` may turn better (25 § Enchantments in combat). */
export function shieldBlocks(entities: EntityStore, registry: Registry, id: EntityId, shieldId: EntityId, missile: boolean): number {
  const usual = blockChance(shieldIsBuckler(registry, entities, shieldId), getSkill(entities, registry, id, 'shield'));
  return missile ? Math.max(usual, itemEffect(entities, registry, shieldId, 'block_missile')) : usual;
}

export function shieldIsBuckler(registry: Registry, entities: EntityStore, shieldId: EntityId): boolean {
  if (shieldId === 0 || !entities.alive(shieldId)) return false;
  const item = entities.get(shieldId, C.Item);
  if (!item) return false;
  const itemRow = registry.table<ItemRow>('items').byIndex(item.type);
  return itemRow?.id === 'buckler';
}

/**
 * Collects all armor and clothing pieces covering `part` on defender `d`,
 * sorted outer layer first (plate > mail > scale > leather > padding).
 */
export function armorCovering(
  entities: EntityStore,
  registry: Registry,
  defenderId: EntityId,
  part: BodySlot,
): ArmorPiece[] {
  const equip = entities.get(defenderId, C.Equipment);
  if (equip === undefined) return [];

  const pieces: ArmorPiece[] = [];
  const itemsTable = registry.table<ItemRow>('items');
  const armorTable = registry.table<ArmorRow>('armor');
  // `materials.md` § Animal products: a leather that armours better.
  const materials = registry.table<{ id: string; armorBonus?: number }>('materials');

  // Armor slots
  for (const slot of ['head', 'body', 'arms', 'legs', 'feet'] as const) {
    const itemId = equip.armor[slot];
    if (itemId === 0 || !entities.alive(itemId)) continue;
    const item = entities.get(itemId, C.Item);
    if (item === undefined) continue;
    const itemRow = itemsTable.byIndex(item.type);
    if (itemRow === undefined) continue;
    const armorRow = armorTable.byId(itemRow.id);
    if (armorRow === undefined || armorRow.layer === 'none') continue;

    const cover = armorRow.covers.find((c) => c.part === part);
    if (cover !== undefined && cover.coverage > 0) {
      pieces.push({
        id: itemId,
        layer: armorRow.layer,
        // 25 § Enchantments in combat: the `armor` of its stone or its traits adds to the piece's own armor.
        armor: armorRow.armor + (materials.byIndex(item.material)?.armorBonus ?? 0) + (item.enchant === undefined && item.art === undefined ? 0 : itemEffect(entities, registry, itemId, 'armor')),
        armorMult: getMetalArmorMult(registry, item.material),
        coverage: cover.coverage,
        qualityArmorMult: QUALITY_COMBAT_MULT[item.quality] ?? 1.0,
      });
    }
  }

  // Clothing pieces (`weapons-and-armor.md` line 69)
  // tunic: torso 100, arms 50; trousers: legs 100; boots: legs 10; cloak: torso 50
  for (const slot of ['body', 'legs', 'feet', 'over'] as const) {
    const itemId = equip.clothing[slot];
    if (itemId === 0 || !entities.alive(itemId)) continue;
    const item = entities.get(itemId, C.Item);
    if (item === undefined) continue;
    const itemRow = itemsTable.byIndex(item.type);
    if (itemRow === undefined) continue;

    let coverage = 0;
    if (itemRow.id === 'tunic') {
      if (part === 'torso') coverage = 100;
      else if (part === 'left_arm' || part === 'right_arm') coverage = 50;
    } else if (itemRow.id === 'trousers') {
      if (part === 'left_leg' || part === 'right_leg') coverage = 100;
    } else if (itemRow.id === 'boots') {
      if (part === 'left_leg' || part === 'right_leg') coverage = 10;
    } else if (itemRow.id === 'cloak') {
      if (part === 'torso') coverage = 50;
    }

    if (coverage > 0) {
      pieces.push({
        id: itemId,
        layer: 'padding',
        armor: 1,
        armorMult: 1.0,
        coverage,
        qualityArmorMult: QUALITY_COMBAT_MULT[item.quality] ?? 1.0,
      });
    }
  }

  // Order outer layer first: plate > mail > scale > leather > padding
  pieces.sort((a, b) => (LAYER_RANK[b.layer] ?? 0) - (LAYER_RANK[a.layer] ?? 0));
  return pieces;
}

/**
 * `armorReduction`: what the armour covering `part` takes off a hit of `type` (16 § Melee
 * resolution). Every piece covering the part, outer layer first,
 * `armor × armorMult × coverage / 100 × qualityArmorMult × damageTypeVsLayer(type, layer)`, then a
 * creature's natural armour (+1 when war-trained) as a plate layer. One function for the blow, the
 * missile and the inspector, so the three cannot drift apart. A `ward` effect (`25-runecraft.md`
 * § Effects) adds `ward × damageTypeVsLayer(type, ward)` on every part while it lasts at `tick`.
 * `armorPercent`, a sundering weapon's `armor_percent` (25 § Enchantments in combat), is the share
 * of the whole sum that counts; absent, all of it.
 */
export function armorReduction(
  entities: EntityStore,
  registry: Registry,
  defenderId: EntityId,
  part: BodySlot,
  type: DamageType | string,
  tick: number,
  armorPercent?: number,
): number {
  let red = 0;
  for (const piece of armorCovering(entities, registry, defenderId, part)) {
    const layerMult = getDamageVsLayer(type, piece.layer);
    red += piece.armor * piece.armorMult * (piece.coverage / 100) * piece.qualityArmorMult * layerMult;
  }
  // Natural armour belongs to a species: a defender with no `Creature` has none.
  const creature = entities.get(defenderId, C.Creature);
  if (creature !== undefined) {
    const sp = registry.table<SpeciesRow>('creatures').byIndex(creature.species);
    const naturalArmor = (sp?.naturalArmor ?? 0) + (isWarTrained(entities, defenderId) ? WAR_TRAINED_ARMOR : 0);
    red += naturalArmor * getDamageVsLayer(type, 'plate');
  }
  // 25 § Effects: a ward covers every part. With no `Spellbound` this adds nothing.
  const ward = effectValue(entities, defenderId, 'ward', tick);
  if (ward > 0) red += ward * getDamageVsLayer(type, 'ward');
  return armorPercent === undefined ? red : (red * armorPercent) / 100;
}

/**
 * 25 § Enchantments in combat: the damage of a fire or frost hit that gets through the enchanted
 * pieces covering `part`. Fire is a hit whose wound is a `burn` (rune's `ember`, the wyrm's
 * `burn`), frost one whose wound is `frost`. Each covering piece with `fire_percent` or
 * `frost_percent` lets that share through, so two such pieces on a part multiply. Any other hit,
 * and a part with no such piece, keeps its damage.
 */
export function throughEnchantedArmor(
  entities: EntityStore,
  registry: Registry,
  defenderId: EntityId,
  part: BodySlot,
  type: DamageType | string,
  damage: number,
): number {
  const wound = woundTypeFor(type, 0, 1);
  const kind = wound === 'burn' ? 'fire_percent' : wound === 'frost' ? 'frost_percent' : '';
  if (kind === '' || damage <= 0) return damage;
  const equip = entities.get(defenderId, C.Equipment);
  if (equip === undefined) return damage;
  const armorTable = registry.table<ArmorRow>('armor');
  const itemsTable = registry.table<ItemRow>('items');
  let out = damage;
  for (const slot of ['head', 'body', 'arms', 'legs', 'feet'] as const) {
    const itemId = equip.armor[slot];
    const item = itemId === 0 ? undefined : entities.get(itemId, C.Item);
    if (item === undefined) continue;
    // 16 § Fire and armour: a material that lets only a share of fire through (`firePercent`: cinder shell).
    const share = kind === 'fire_percent' ? registry.table<{ id: string; firePercent?: number }>('materials').byIndex(item.material)?.firePercent ?? 100 : 100;
    if (item.enchant === undefined && share === 100) continue;
    const covers = armorTable.byId(itemsTable.byIndex(item.type)?.id ?? '')?.covers.some((c) => c.part === part && c.coverage > 0) === true;
    if (!covers) continue;
    if (share !== 100) out = (out * share) / 100;
    if (item.enchant === undefined) continue;
    for (const e of itemEnchantEffects(entities, registry, itemId)) {
      if (e.kind === kind) out = (out * e.value) / 100;
    }
  }
  return out;
}

export function weightedPickPart(
  rng: RngStream,
  plan: BodyPlanRow,
  body: Body | undefined,
  headDoubled: boolean,
  /** 25 § Enchantments in combat, `part_weight`: the parts of this name weigh `mult` times. */
  weigh?: { readonly part: string; readonly mult: number },
): BodySlot {
  let totalWeight = 0;
  const weights: number[] = [];

  for (let i = 0; i < BODY_SLOTS.length; i += 1) {
    const slot = BODY_SLOTS[i] as BodySlot;
    if (body?.parts[i]?.destroyed) {
      weights.push(0);
      continue;
    }
    let w = plan.parts[slot]?.hit ?? 0;
    if (slot === 'head' && headDoubled) w *= 2;
    if (weigh !== undefined && slot === weigh.part) w *= weigh.mult;
    weights.push(w);
    totalWeight += w;
  }

  if (totalWeight <= 0) return 'torso';

  let roll = rng.int(0, totalWeight - 1);
  for (let i = 0; i < BODY_SLOTS.length; i += 1) {
    const w = weights[i] as number;
    if (roll < w) return BODY_SLOTS[i] as BodySlot;
    roll -= w;
  }
  return 'torso';
}

export interface MeleeOptions {
  forcedPart?: BodySlot;
  overrideDamage?: number;
  overrideDamageType?: DamageType;
  skipXp?: boolean;
  /** 19's installed trap weapon, resolved by the same melee rules. */
  weaponId?: EntityId;
  overrideSkill?: number;
  surprised?: boolean;
  /** § The charge: this blow ends a charge, with the attack of the row at this place. */
  charge?: number;
  /** 08 § Wild behavior, *Loses its nerve*: the share of its harm that the blow does; absent: all of it. */
  harmPercent?: number;
}

/** 25 § Enchantments in combat, `melee_as`: hand to hand it is the named weapon, of its own metal and quality; any other weapon is itself. */
export function strikesAs(registry: Registry, held: WieldedWeapon | null, art: readonly ItemArtEffect[]): WieldedWeapon | null {
  const as = held === null ? undefined : art.find((e) => e.kind === 'melee_as')?.item;
  const row = as === undefined ? undefined : registry.table<WeaponRow>('weapons').byId(as);
  return held === null || row === undefined ? held : { ...held, weaponDef: row };
}

/** What a held weapon strikes with: its row's own, or, for a launcher, a club's at half damage (`LAUNCHER_MELEE`). */
export interface BlowProfile {
  readonly damage: number;
  readonly size: number;
  readonly type: DamageType;
  readonly skill: string;
  /** A launcher used hand to hand: its metal and quality add nothing. */
  readonly launcher: boolean;
}

export function blowProfile(w: WieldedWeapon): BlowProfile {
  const def = w.weaponDef;
  if (def.damageType === null && def.launcher !== undefined) {
    return { damage: LAUNCHER_MELEE.damage, size: LAUNCHER_MELEE.size, type: 'blunt', skill: LAUNCHER_MELEE.skill, launcher: true };
  }
  return { damage: def.damage, size: def.size, type: def.damageType ?? 'blunt', skill: def.skill, launcher: false };
}

/** A blow's damage before the weapon's own effects and the armor: base × metal × quality × strength, and a heavy metal's share for a blunt one; without a weapon, base × strength, more for a war-trained animal. */
export function rawBlow(entities: EntityStore, registry: Registry, attackerId: EntityId, w: WieldedWeapon | null, damage: number, type: DamageType): number {
  const strA = getAttribute(entities, attackerId, 'str');
  const strengthFactor = (50 + strA) / 100;
  if (w === null) {
    // Natural attack or launcher in melee
    const warBonus = isWarTrained(entities, attackerId) ? WAR_TRAINED_DAMAGE_MULT : 1.0;
    return damage * strengthFactor * warBonus;
  }
  const metalMult = getMetalWeaponMult(registry, w.material);
  const qualMult = QUALITY_COMBAT_MULT[w.quality] ?? 1.0;
  let raw = damage * metalMult * qualMult * strengthFactor;
  if (type === 'blunt') {
    const bluntBonus = getBluntBonus(registry, w.material);
    if (bluntBonus > 0) raw *= (100 + bluntBonus) / 100;
  }
  return raw;
}

/**
 * Resolves a melee attack from creature `attackerId` against `defenderId`.
 */
export function resolveMelee(
  ctx: TickContext,
  attackerId: EntityId,
  defenderId: EntityId,
  cooldownUntilMap: Map<EntityId, number>,
  options?: MeleeOptions,
): MeleeResult {
  const entities = ctx.world.entities;
  const registry = ctx.registry;
  const rng = ctx.rng;
  const tick = ctx.tick;

  const held = options?.weaponId === undefined ? weaponOf(entities, registry, attackerId) : getWeaponDef(entities, registry, options.weaponId);
  const art = artifactEffects(entities, registry, held?.item ?? 0);
  const w = strikesAs(registry, held, art);
  // 25 § Enchantments in combat: the weapon's enchantment. Empty for none, and then every sum
  // below adds 0 and nothing more is drawn.
  const enchant = itemEnchantEffects(entities, registry, w?.item ?? 0);
  const creatureA = entities.get(attackerId, C.Creature);
  const creatureD = entities.get(defenderId, C.Creature);
  const speciesTable = registry.table<SpeciesRow>('creatures');

  // Determine attack profile
  let atkDamage = 0;
  let atkSize = 3;
  let atkType: DamageType = 'blunt';
  let atkSkill = 'unarmed';
  let isLauncherMelee = false;
  let atkOnHit: AttackDef['onHit'];
  let charge: ChargeTrait | undefined;

  if (w !== null) {
    const blow = blowProfile(w);
    atkDamage = blow.damage;
    atkSize = blow.size;
    atkType = blow.type;
    atkSkill = blow.skill;
    isLauncherMelee = blow.launcher;
  } else {
    // Natural attack
    const sp = creatureA ? speciesTable.byIndex(creatureA.species) : undefined;
    if (sp && sp.attacks.length > 0) {
      const idx = options?.charge ?? rng.int(0, sp.attacks.length - 1);
      const attack = sp.attacks[idx] as AttackDef;
      if (options?.charge !== undefined) charge = attack.charge;
      atkDamage = attack.damage;
      atkSize = attack.size;
      atkType = isDamageType(attack.type) ? attack.type : 'blunt';
      atkSkill = 'unarmed';
      atkOnHit = attack.onHit;
    } else {
      atkDamage = 4;
      atkSize = 3;
      atkType = 'blunt';
      atkSkill = 'unarmed';
    }
  }

  if (options?.overrideDamage !== undefined) atkDamage = options.overrideDamage;
  if (options?.overrideDamageType !== undefined) atkType = options.overrideDamageType;

  const skillA = options?.overrideSkill ?? getSkill(entities, registry, attackerId, atkSkill);
  const dodgeSkill = options?.surprised ? 0 : getSkill(entities, registry, defenderId, 'dodge');
  const agiA = getAttribute(entities, attackerId, 'agi');
  const agiD = getAttribute(entities, defenderId, 'agi');

  const unconscious = !isConscious(entities, defenderId);
  const unconOrAsleep = unconscious || isAsleep(entities, ctx.world.map, defenderId);
  const fleeing = isFleeing(entities, defenderId, tick);
  const posD = entities.get(defenderId, C.Position);
  const inDeepWater = posD !== undefined &&
    ctx.world.map.fluidLevelAt(ctx.world.map.index(posD.x, posD.y, posD.z)) >= FLUID_DEEP_LEVEL &&
    ctx.world.map.fluidTypeAt(ctx.world.map.index(posD.x, posD.y, posD.z)) === 0 &&
    !ctx.world.map.fluidFrozenAt(ctx.world.map.index(posD.x, posD.y, posD.z));

  const hit = meleeHitChance({ skill: skillA, dodge: dodgeSkill, agiAttacker: agiA, agiDefender: agiD,
    helpless: unconOrAsleep, fleeing, deepWater: inDeepWater, bonus: effectSum(enchant, 'to_hit') });

  // Cooldown
  // 22 § Crowding: a crowd on the attacker's tile slows its attacks.
  const movement = ctx.world.services.movement;
  const crowd = movement === null ? 100 : movement.crowdPercentAt(movement.tileOf(attackerId));
  // 25 § Effects: `haste` shortens the wait.
  const cooldownTicks = hastedTicks(entities, attackerId, crowdTicks(attackCooldownTicks(atkSize, agiA), crowd), tick);
  cooldownUntilMap.set(attackerId, tick + cooldownTicks);

  // Roll hit
  if (rng.int(0, 99) >= hit) {
    ctx.emit({
      type: 'AttackResolved',
      attackerId,
      defenderId,
      targetId: defenderId,
      part: null,
      damageType: atkType,
      amount: 0,
      outcome: 'miss',
    });
    if (!options?.skipXp) {
      grantXp(entities, registry, defenderId, 'dodge', 2, (e) => ctx.emit(e));
      grantXp(entities, registry, attackerId, atkSkill, 1, (e) => ctx.emit(e));
    }
    return { outcome: 'miss', damage: 0, part: null, damageType: atkType };
  }

  // Parry and block (conscious and not fleeing)
  const canAct = !unconOrAsleep && !fleeing;
  if (canAct) {
    // Parry
    const defW = weaponOf(entities, registry, defenderId);
    if (defW && defW.weaponDef.damageType !== null) {
      const defSkill = getSkill(entities, registry, defenderId, defW.weaponDef.skill);
      if (rng.int(0, 99) < parryChance(defSkill)) {
        ctx.emit({
          type: 'AttackResolved',
          attackerId,
          defenderId,
          targetId: defenderId,
          part: null,
          damageType: atkType,
          amount: 0,
          outcome: 'parried',
        });
        if (!options?.skipXp) {
          grantXp(entities, registry, defenderId, defW.weaponDef.skill, 2, (e) => ctx.emit(e));
        }
        return { outcome: 'parried', damage: 0, part: null, damageType: atkType };
      }
    }

    // Block: two-handed excludes shields
    const isTwoHanded = defW !== null && defW.weaponDef.hands === 2;
    const defShield = isTwoHanded ? 0 : shieldOf(entities, registry, defenderId);
    if (defShield !== 0) {
      if (rng.int(0, 99) < shieldBlocks(entities, registry, defenderId, defShield, false)) {
        ctx.emit({
          type: 'AttackResolved',
          attackerId,
          defenderId,
          targetId: defenderId,
          part: null,
          damageType: atkType,
          amount: 0,
          outcome: 'blocked',
        });
        if (!options?.skipXp) {
          grantXp(entities, registry, defenderId, 'shield', 2, (e) => ctx.emit(e));
        }
        return { outcome: 'blocked', damage: 0, part: null, damageType: atkType };
      }
    }
  }

  // Part pick
  let part: BodySlot = options?.forcedPart ?? 'torso';
  if (options?.forcedPart === undefined) {
    const plansTable = registry.table<BodyPlanRow>('bodyPlans');
    const spD = creatureD ? speciesTable.byIndex(creatureD.species) : undefined;
    const plan = spD ? plansTable.byId(spD.plan) : undefined;
    const bodyD = entities.get(defenderId, C.Body);
    if (plan !== undefined) {
      // 16 § Melee resolution (T-1407): the head weight is doubled for the unconscious only; a sleeper
      // is hit at +40 and does not defend, but is struck where an awake creature is.
      const weigh = art.find((e) => e.kind === 'part_weight');
      part = weightedPickPart(rng, plan, bodyD, unconscious, weigh === undefined ? undefined : { part: weigh.part ?? '', mult: weigh.value });
    }
  }

  // Raw damage calculation
  let raw = rawBlow(entities, registry, attackerId, isLauncherMelee ? null : w, atkDamage, atkType);
  if (charge !== undefined) raw *= charge.times;
  // 18 § Great beasts, The ground a beast keeps: one let be drives off, and holds back.
  if (isQuiet(entities.get(attackerId, C.Hostile))) raw *= BEAST_HOLDS_BACK_PERCENT / 100;
  if (options?.harmPercent !== undefined) raw *= options.harmPercent / 100;

  // 25 § Enchantments in combat: `damage_percent`, and what the weapon has against the target's kind
  // (`vs_deep_percent`, a killer's `vs_kind_percent`), add to the blow before armor; `armor_percent`
  // is the share of the target's armor that counts.
  let armorPercent: number | undefined;
  if (w !== null) {
    const percent = itemEffect(entities, registry, w.item, 'damage_percent') + kindPercent(entities, registry, w.item, defenderId);
    if (percent !== 0) raw = (raw * (100 + percent)) / 100;
    for (const e of enchant) if (e.kind === 'armor_percent') armorPercent = Math.min(armorPercent ?? 100, e.value);
  }

  // Armor reduction
  const red = armorReduction(entities, registry, defenderId, part, atkType, tick, armorPercent);

  let damage = Math.max(0, raw - red);
  if (atkType === 'blunt' && red > 0) {
    damage = Math.max(damage, (raw * BLUNT_THROUGH_PERCENT) / 100);
  }
  damage = throughEnchantedArmor(entities, registry, defenderId, part, atkType, damage);

  // Toughness reduction
  damage = afterToughness(damage, getAttribute(entities, defenderId, 'tou'));
  // 25 § Effects: under `fire_immune` a burn does nothing.
  if (immuneToBurn(entities, defenderId, atkType, tick)) damage = 0;

  // Emit DamageDealt and AttackResolved
  ctx.emit({
    type: 'DamageDealt',
    defenderId,
    part,
    damageType: atkType,
    amount: damage,
    attackerId,
    weaponId: w?.item ?? 0,
    // 08 § Vermin: its bite never festers.
    ...(speciesHas(registry, entities.get(attackerId, C.Creature)?.species, 'vermin') ? { clean: true } : {}),
  });
  ctx.emit({
    type: 'AttackResolved',
    attackerId,
    defenderId,
    targetId: defenderId,
    part,
    damageType: atkType,
    amount: damage,
    outcome: 'hit',
  });

  // XP grants
  if (!options?.skipXp) {
    grantXp(entities, registry, attackerId, atkSkill, 3, (e) => ctx.emit(e));
    if (red > 0) {
      grantXp(entities, registry, defenderId, 'armor_use', 1, (e) => ctx.emit(e));
    }
  }

  // 25 § Enchantments in combat: a hit that did damage carries the weapon's extra damage, slow or fear.
  if (damage > 0 && enchant.length > 0) applyEnchantOnHit(ctx, enchant, attackerId, defenderId, part, w?.item ?? 0);
  // A natural attack's venom (the giant cave spider's bite): the same timed pain as a venomed blade.
  if (damage > 0 && atkOnHit !== undefined) {
    applyEnchantOnHit(ctx, [{ kind: atkOnHit.kind, value: atkOnHit.value, type: '', chance: 0, ticks: atkOnHit.ticks }], attackerId, defenderId, part, 0);
  }

  // § The charge: whom it hits it knocks down, unless they are the bigger.
  if (charge?.knocks === true && (creatureD?.sizeClass ?? 0) <= (creatureA?.sizeClass ?? 0)) {
    ctx.emit({ type: 'CreatureStunned', id: defenderId, until: tick + CHARGE_KNOCK_TICKS });
  }

  return { outcome: 'hit', damage, part, damageType: atkType };
}

/** A blow nobody parries or dodges, on some part of him: a great beast's at home (27 § The fight, *At home*). `through`: so much of a hundred of it comes past any armour. */
export function blowPast(
  { world: { entities }, registry, tick, emit }: { readonly world: { readonly entities: EntityStore }; readonly registry: Registry; readonly tick: number; readonly emit: TickContext['emit'] },
  rng: RngStream, defenderId: EntityId, attackerId: EntityId, { damage, type, through }: { readonly damage: number; readonly type: DamageType | string; readonly through: number },
): void {
  const species = registry.table<{ id: string; plan: string }>('creatures').byIndex(entities.get(defenderId, C.Creature)?.species ?? 0);
  const plan = registry.table<BodyPlanRow>('bodyPlans').byId(species?.plan ?? '');
  const part = plan === undefined ? 'torso' : weightedPickPart(rng, plan, entities.get(defenderId, C.Body), false);
  const past = Math.max((damage * through) / 100, damage - armorReduction(entities, registry, defenderId, part, type, tick));
  const amount = afterToughness(throughEnchantedArmor(entities, registry, defenderId, part, type, past), getAttribute(entities, defenderId, 'tou'));
  // 25 § Effects: under `fire_immune` a burn does nothing.
  if (amount > 0 && !immuneToBurn(entities, defenderId, type, tick)) emit({ type: 'DamageDealt', defenderId, part, damageType: type, amount, attackerId, weaponId: 0 });
}
