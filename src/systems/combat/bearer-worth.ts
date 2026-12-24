/**
 * What an artifact would be to the dwarf who bears it (`02-systems/16-combat.md` § Bearing an artifact, What
 * it is worth to them): the numbers the rules reckon with, as the dwarf stands now and as it would stand with
 * the artifact in its place and what it takes the place of put down. Every number is asked of the rule's own
 * function, over a view of the dwarf in which only its gear differs. Nothing is drawn and nothing is changed.
 */

import { C, type Equipment, type Worker } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import { BODY_SLOTS, type BodySlot, type DamageType, type EntityId, type Tick } from '@core/types';
import { artifactFacts } from '@systems/items/artifacts';
import { artifactEffects, itemEffect } from '@systems/items/item-effects';
import { toolPaceOf } from '@systems/jobs/tool-pace';
import { channelPowerOf, isChannelRow } from '@systems/magic/cast';
import { effectSum, itemEnchantEffects } from '@systems/magic/enchant';
import { MILLI, metalPercent, metalPieces, runeGear, runeMaxMilli, runeRegenMilli, skillLevel } from '@systems/magic/rune';
import { gearWith, putsDown, type BearerView } from './bearer';
import { SHOT_RECKON_TILES } from './constants';
import { armorSpeedModifier, type ArmorDefRow, type ItemDefRow } from './equipment';
import {
  armorReduction, attackCooldownTicks, blowProfile, getAttribute, getSkill, meleeHitChance, rawBlow, shieldBlocks, shieldOf, strikesAs, weaponOf, type WieldedWeapon,
} from './melee';
import { getLauncherPower, rawShot, shotHitChance } from './ranged';

/**
 * `damage`: what its blows or shots do in 100 ticks to a foe with no armor, misses counted. `armor`: what a hit
 * loses on the parts either piece covers. `block`, `missiles`: the percent of blows and of missiles its shield
 * stops. `power`: a channel's, in percent. `rune`, `regen`: its rune's maximum, and what it regains in ten hours.
 * `pace`: its pick's or axe's, in percent of iron's. `speed`: the percent of its pace on foot its armor leaves.
 */
export type WorthUnit = 'damage' | 'armor' | 'block' | 'missiles' | 'power' | 'rune' | 'regen' | 'pace' | 'speed';

export interface BearerMeasure {
  readonly unit: WorthUnit;
  readonly now: number;
  /** With the artifact borne. */
  readonly then: number;
}

export interface BearerWorth {
  /** The number that matters most for a thing of its kind first, then every other one that changes; empty for one that has none (a cloak, a crutch). */
  readonly measures: readonly BearerMeasure[];
  /** The skill it is used with, and the bearer's level; absent for armor and clothes. */
  readonly skill?: { readonly id: string; readonly level: number };
  /** The skill of the weapon in hand now, when that is another. */
  readonly skillNow?: { readonly id: string; readonly level: number };
  /** The names of the traits and the quirk that do anything no number here tells. */
  readonly beside: readonly string[];
}

/** The effect kinds the measures count. */
const COUNTED: ReadonlySet<string> = new Set(['damage_percent', 'size_delta', 'armor', 'block_missile', 'power_percent', 'rune_max', 'tool_percent']);
const HIT_TYPES: readonly DamageType[] = ['edge', 'pierce', 'blunt'];
const ORDER: readonly WorthUnit[] = ['damage', 'armor', 'block', 'missiles', 'power', 'rune', 'regen', 'pace', 'speed'];

/** The entities as they would be with the dwarf in this gear and with this tool in hand: all the rules' functions read. */
function dressed(entities: EntityStore, dwarfId: EntityId, gear: Equipment, toolId: EntityId): EntityStore {
  const worker = entities.get(dwarfId, C.Worker);
  const own = (id: EntityId, key: unknown): unknown => (id !== dwarfId ? undefined : key === C.Equipment ? gear : key === C.Worker && worker !== undefined ? { ...worker, toolId } satisfies Worker : undefined);
  const get = (id: EntityId, key: never): unknown => own(id, key) ?? entities.get(id, key);
  return { get, has: (id: EntityId, key: never) => own(id, key) !== undefined || entities.has(id, key), alive: (id: EntityId) => entities.alive(id) } as unknown as EntityStore;
}

/** What a creature's blows, or its shots, do in 100 ticks to a foe with no armor, misses counted, and the skill it uses. */
function damageIn100(entities: EntityStore, registry: Registry, id: EntityId): { readonly damage: number; readonly skill: string } {
  const held = weaponOf(entities, registry, id);
  const agi = getAttribute(entities, id, 'agi');
  const rate = (damage: number, size: number, hit: number): number => (damage * hit) / attackCooldownTicks(size, agi);
  const launcher = held?.weaponDef.launcher;
  if (held !== null && launcher?.ammo !== undefined) {
    const { skill, size } = held.weaponDef;
    const ammo = registry.table<{ id: string; damage: number }>('ammo').byId(launcher.ammo)?.damage ?? 0;
    const hit = shotHitChance(getSkill(entities, registry, id, skill), SHOT_RECKON_TILES, 60, 0, false, 0);
    return { damage: rate(rawShot(ammo, getLauncherPower(registry, held), 1), size, hit), skill };
  }
  const w = strikesAs(registry, held, artifactEffects(entities, registry, held?.item ?? 0));
  const chance = (skill: string): number => meleeHitChance({ skill: getSkill(entities, registry, id, skill), dodge: 0, agiAttacker: agi, agiDefender: agi,
    helpless: false, fleeing: false, deepWater: false, bonus: effectSum(itemEnchantEffects(entities, registry, w?.item ?? 0), 'to_hit') });
  if (w === null) {
    const attacks = registry.table<{ id: string; attacks: readonly { damage: number; size: number }[] }>('creatures').byIndex(entities.get(id, C.Creature)?.species ?? 0)?.attacks ?? [];
    const sum = attacks.reduce((n, a) => n + rate(rawBlow(entities, registry, id, null, a.damage, 'blunt'), a.size, chance('unarmed')), 0);
    return { damage: sum / Math.max(1, attacks.length), skill: 'unarmed' };
  }
  const blow = blowProfile(w);
  const raw = rawBlow(entities, registry, id, blow.launcher ? null : w, blow.damage, blow.type);
  return { damage: rate((raw * (100 + itemEffect(entities, registry, w.item, 'damage_percent'))) / 100, blow.size, chance(blow.skill)), skill: blow.skill };
}

/** What a hit loses to its armor on these parts: the mean over an edge, a point and a blunt blow, a part counted as often as it is hit. */
function armorOn(entities: EntityStore, registry: Registry, id: EntityId, parts: ReadonlySet<BodySlot>, tick: Tick): number {
  const species = registry.table<{ id: string; plan: string }>('creatures').byIndex(entities.get(id, C.Creature)?.species ?? 0);
  const plan = registry.table<{ id: string; parts: Readonly<Record<BodySlot, { hit: number }>> }>('bodyPlans').byId(species?.plan ?? '');
  let sum = 0;
  let weights = 0;
  for (const part of BODY_SLOTS) {
    const weight = parts.has(part) ? plan?.parts[part].hit ?? 0 : 0;
    if (weight === 0) continue;
    weights += weight;
    for (const type of HIT_TYPES) sum += (weight * armorReduction(entities, registry, id, part, type, tick)) / HIT_TYPES.length;
  }
  return weights === 0 ? 0 : sum / weights;
}

export function bearerWorth(v: BearerView, itemId: EntityId, dwarfId: EntityId, tick: Tick): BearerWorth | null {
  const { entities } = v.world;
  const { registry } = v;
  const item = entities.get(itemId, C.Item);
  const gear = gearWith(v, itemId, dwarfId);
  if (item?.art === undefined || gear === null) return null;
  const down = putsDown(v, itemId, dwarfId);
  const tool = entities.get(dwarfId, C.Worker)?.toolId ?? 0;
  const then = dressed(entities, dwarfId, gear, down.includes(tool) ? 0 : tool);

  const items = registry.table<ItemDefRow>('items');
  const armorRow = (id: EntityId): ArmorDefRow | undefined => registry.table<ArmorDefRow>('armor').byId(items.byIndex(entities.get(id, C.Item)?.type ?? 0)?.id ?? '');
  const category = items.byIndex(item.type)?.category ?? '';
  const armor = armorRow(itemId);
  const weapon = registry.table<WieldedWeapon['weaponDef']>('weapons').byId(items.byIndex(item.type)?.id ?? '');

  const parts = new Set([itemId, ...down].flatMap((id) => armorRow(id)?.covers.filter((c) => c.coverage > 0).map((c) => c.part) ?? []));
  const heldPower = (e: EntityStore): number => {
    const w = weaponOf(e, registry, dwarfId);
    return w === null || !isChannelRow(w.weaponDef) ? 0 : 100 * channelPowerOf(e, registry, w.item, w.weaponDef, w.material, w.quality);
  };
  const level = skillLevel(entities, registry, dwarfId, 'runecraft');
  const blocks = (e: EntityStore, missile: boolean): number => {
    const shield = shieldOf(e, registry, dwarfId);
    return shield === 0 ? 0 : shieldBlocks(e, registry, dwarfId, shield, missile);
  };
  const pace = (e: EntityStore): number => {
    if (category !== 'tool/pick' && category !== 'tool/axe') return 0;
    const own = [e.get(dwarfId, C.Worker)?.toolId ?? 0, e.get(dwarfId, C.Equipment)?.weapon ?? 0].find((id) => items.byIndex(e.get(id, C.Item)?.type ?? 0)?.category === category);
    return own === undefined ? 0 : toolPaceOf(e, registry, own, e.get(own, C.Item)?.material ?? 0) / 10;
  };
  const read = (e: EntityStore): Record<WorthUnit, number> => {
    const rune = runeGear(e, registry, dwarfId);
    return {
      damage: damageIn100(e, registry, dwarfId).damage,
      armor: armorOn(e, registry, dwarfId, parts, tick),
      block: blocks(e, false),
      missiles: blocks(e, true),
      power: heldPower(e),
      rune: level < 1 ? 0 : runeMaxMilli(level, rune.maxBonus) / MILLI,
      regen: (10 * runeRegenMilli(level, metalPercent(metalPieces(e, registry, dwarfId).length), rune.regenPercent)) / MILLI,
      pace: pace(e),
      speed: armorSpeedModifier(e, registry, dwarfId),
    };
  };
  const was = read(entities);
  const will = read(then);
  const measure = (unit: WorthUnit): BearerMeasure => ({ unit, now: Math.round(was[unit]), then: Math.round(will[unit]) });
  const differs = (unit: WorthUnit): boolean => measure(unit).now !== measure(unit).then;

  // The number a thing of its kind is borne for; of several, the first that changes.
  const mine: readonly WorthUnit[] = category === 'tool/pick' ? ['pace']
    : weapon !== undefined ? (isChannelRow(weapon) ? ['power'] : ['damage'])
    : armor === undefined ? []
    : armor.armorSlot === 'shield' ? ['block', 'missiles']
    : armor.rune !== undefined ? ['rune', 'regen', 'armor'] : ['armor'];
  const main = mine.find(differs) ?? mine[0];
  // An axe's pace is told only to one who has an axe to compare it with.
  const told = (unit: WorthUnit): boolean => unit !== main && differs(unit) && (unit !== 'pace' || measure(unit).now > 0);
  const skillId = weapon !== undefined ? weapon.skill : armor?.armorSlot === 'shield' ? 'shield' : undefined;
  const heldNow = weaponOf(entities, registry, dwarfId);
  const skillNow = weapon === undefined || heldNow === null ? undefined : heldNow.weaponDef.skill;
  const ofSkill = (id: string): { id: string; level: number } => ({ id, level: getSkill(entities, registry, dwarfId, id) });
  return {
    measures: main === undefined ? [] : [main, ...ORDER.filter(told)].map(measure),
    ...(skillId === undefined ? {} : { skill: ofSkill(skillId) }),
    ...(skillNow === undefined || skillNow === skillId ? {} : { skillNow: ofSkill(skillNow) }),
    beside: artifactFacts(registry).namesBeside(item.art, COUNTED),
  };
}
