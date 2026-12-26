/**
 * 18 § Artifacts in captains' hands: whether a warned raid's or siege's first captain carries an
 * artifact, which one, and whether the captain uses it. It is drawn with the warning, on a stream of
 * its own, so that a party without one is planned and equipped with the numbers it always was.
 */

import type { ArtifactDesign, KeptArtifact } from '@core/artifacts';
import { C, ItemFlag } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { ItemsApi } from '@core/system';
import type { EntityId, Tick } from '@core/types';
import { QUALITY_COMBAT_MULT } from '@systems/combat/constants';
import { getBluntBonus, getMetalArmorMult, getMetalWeaponMult } from '@systems/combat/melee';
import type { ArtifactRecord } from '@systems/items/artifact-list';
import { artifactFacts, type ArtifactParts } from '@systems/items/artifacts';
import { itemEffect } from '@systems/items/item-effects';
import {
  ARTIFACT_CAPTAIN_PERIL, ARTIFACT_CAPTAIN_PERMILLE, ARTIFACT_CAPTAIN_YEAR, ARTIFACT_CAPTAIN_YEAR_WORST, ARTIFACT_RETURN_PERMILLE,
  ARTIFACT_SIEGE_PERMILLE, PERIL_MAX,
  CALL_WEAPON,
} from './constants';
import { CAPTAIN_QUALITY, kitMaterial, type GearTierRow } from './gear';

/** What a warned party's first captain will carry: a design made with the warning, or one of 13's list that is away, by its name. */
export type CaptainArt = { design: ArtifactDesign; quality: number } | { returning: string };

/** Whose it was, for the item view and the log of the day it is ours. */
export const CAPTAIN_FROM = 'a goblin captain';

/** The slots an artifact takes the kit's place in. */
export type CaptainSlot = 'weapon' | 'shield' | 'head' | 'body' | 'arms' | 'legs' | 'feet';

/** The draw of a new one's slot: four in ten a weapon, two each a shield, a helm and a body piece. */
const SLOT_DRAW: readonly CaptainSlot[] = ['weapon', 'weapon', 'weapon', 'weapon', 'shield', 'shield', 'head', 'head', 'body', 'body'];

/** One piece a captain's kit names, with the slot it goes in and the material the kit makes it of. */
export interface CaptainPiece {
  readonly type: string;
  readonly slot: CaptainSlot;
  readonly material: string;
}

interface WeaponRow { readonly id: string; readonly damage: number; readonly size: number; readonly damageType: string | null }
interface ArmorRow { readonly id: string; readonly armor: number; readonly armorSlot?: CaptainSlot }

/** Every piece a captain of the tier may roll (threat-schedules.md § Hostile gear by tier: the warrior's kit and the captain's extra), each type once, in the kit's order. */
export function captainKit(registry: Registry, tier: number): CaptainPiece[] {
  const row = registry.derived<readonly GearTierRow[]>('gearTiers').find((r) => r.tier === tier);
  if (row === undefined) return [];
  const weapons = registry.table<WeaponRow>('weapons');
  const armor = registry.table<ArmorRow>('armor');
  const out: CaptainPiece[] = [];
  for (const entry of [...row.kits.warrior, ...row.kits.captain]) {
    for (const type of [...(entry.oneOf ?? [entry.item]), ...(entry.fallback === undefined ? [] : [entry.fallback])]) {
      const slot = weapons.has(type) ? 'weapon' : armor.has(type) ? armor.byId(type)?.armorSlot : undefined;
      if (slot !== undefined && !out.some((p) => p.type === type)) out.push({ type, slot, material: entry.material ?? kitMaterial(type, row.metal ?? 'iron') });
    }
  }
  return out;
}

/** The types a new artifact of the slot may be: any weapon the kit's entry names; of a shield or armor, the best. */
export function captainTypes(registry: Registry, tier: number, slot: CaptainSlot): string[] {
  const pieces = captainKit(registry, tier).filter((p) => p.slot === slot);
  if (slot === 'weapon' || pieces.length === 0) return pieces.map((p) => p.type);
  const worth = (p: CaptainPiece): number => piece(registry, p.type, p.material, CAPTAIN_QUALITY, () => 0).armor;
  return [pieces.reduce((best, p) => (worth(p) > worth(best) ? p : best)).type];
}

/** What a piece does in a captain's hands: its damage a blow before the foe's armor, its size (its cooldown), its armor. */
interface PieceNumbers { readonly damage: number; readonly size: number; readonly armor: number }

function piece(registry: Registry, type: string, material: string, quality: number, effect: (kind: string) => number): PieceNumbers {
  const metal = registry.table('materials').index(material);
  const mult = QUALITY_COMBAT_MULT[quality] ?? 1;
  const weapon = registry.table<WeaponRow>('weapons').has(type) ? registry.table<WeaponRow>('weapons').byId(type) : undefined;
  const armor = registry.table<ArmorRow>('armor').has(type) ? registry.table<ArmorRow>('armor').byId(type) : undefined;
  const blunt = weapon?.damageType === 'blunt' ? getBluntBonus(registry, metal) : 0;
  return {
    damage: weapon === undefined ? 0 : (weapon.damage * getMetalWeaponMult(registry, metal) * mult * (100 + blunt) * (100 + effect('damage_percent'))) / 10000,
    size: weapon === undefined ? 0 : weapon.size + effect('size_delta'),
    armor: armor === undefined ? 0 : (armor.armor + effect('armor')) * getMetalArmorMult(registry, metal) * mult,
  };
}

/**
 * Never weaker than the kit: the slot a captain of the tier uses the artifact in, or null when it is
 * only carried. It is used when its type is one the kit names and, against that piece of the kit's own
 * metal and quality, its blow, its armor and its speed are no worse.
 */
export function captainUses(entities: EntityStore, registry: Registry, itemId: EntityId, tier: number): CaptainSlot | null {
  const item = entities.get(itemId, C.Item);
  if (item === undefined) return null;
  const type = registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '';
  const kit = captainKit(registry, tier).find((p) => p.type === type);
  if (kit === undefined) return null;
  const own = piece(registry, type, registry.table<{ id: string }>('materials').byIndex(item.material)?.id ?? '', item.quality, (kind) => itemEffect(entities, registry, itemId, kind));
  const plain = piece(registry, type, kit.material, CAPTAIN_QUALITY, () => 0);
  return own.damage >= plain.damage && own.size <= plain.size && own.armor >= plain.armor ? kit.slot : null;
}

/** The chance, permille, that the captain of such a party carries an artifact; 0: nothing is drawn. */
export function captainArtPermille(kind: string, schedulePeril: number, year: number): number {
  if (schedulePeril < ARTIFACT_CAPTAIN_PERIL || year < (schedulePeril >= PERIL_MAX ? ARTIFACT_CAPTAIN_YEAR_WORST : ARTIFACT_CAPTAIN_YEAR)) return 0;
  return kind === 'raid' ? ARTIFACT_CAPTAIN_PERMILLE : kind === 'siege' ? ARTIFACT_SIEGE_PERMILLE : 0;
}

export interface CaptainArtRoll {
  readonly kind: string;
  readonly schedulePeril: number;
  /** The year the party arrives in. */
  readonly year: number;
  /** The captain's gear tier. */
  readonly tier: number;
  /** 13's list. */
  readonly records: readonly ArtifactRecord[];
  /** What parties warned of and still to come carry already. */
  readonly pending: readonly CaptainArt[];
  /** 18 § What an old hall is worth, the call: he has one for sure, and a new one is `CALL_WEAPON`. */
  readonly sure?: true;
}

/** The draw at the warning: null for none. `stream` is asked for only when there is a chance of one. */
export function rollCaptainArt(registry: Registry, roll: CaptainArtRoll, stream: () => RngStream): CaptainArt | null {
  const permille = captainArtPermille(roll.kind, roll.schedulePeril, roll.year);
  if (permille === 0) return null;
  const rng = stream();
  if (roll.sure !== true && !rng.chance(permille)) return null;
  const back = longestAway(roll);
  if (back !== null && rng.chance(ARTIFACT_RETURN_PERMILLE)) return { returning: back };
  const taken = (name: string): boolean => roll.records.some((r) => r.name === name) || roll.pending.some((p) => 'design' in p && p.design.name === name);
  const design = captainDesign(registry, roll.tier, roll.schedulePeril, rng, taken, roll.sure === true ? [CALL_WEAPON] : undefined);
  return design === null ? null : { design, quality: CAPTAIN_QUALITY };
}

/** A new artifact for a captain of a gear tier, drawn on `rng`: null when nothing fits. */
export function captainDesign(registry: Registry, tier: number, peril: number, rng: RngStream, taken?: (name: string) => boolean, only?: readonly string[]): ArtifactDesign | null {
  const facts = artifactFacts(registry);
  const source = facts.source('captain');
  const types = only ?? captainTypes(registry, tier, rng.pick(SLOT_DRAW));
  const material = registry.derived<readonly GearTierRow[]>('gearTiers').find((r) => r.tier === tier)?.metal ?? 'iron';
  const firstNames = registry.derived<{ gloamPrefix: readonly string[] }>('names').gloamPrefix;
  return facts.design({ road: 'captain', budget: source.budget + peril, types, material, firstNames }, rng, taken);
}

/** The artifact raiders or thieves have had the longest, by name, that no party still to come carries; null with none. */
function longestAway({ records, pending }: CaptainArtRoll): string | null {
  let best: ArtifactRecord | undefined;
  for (const r of records) {
    const how = r.away?.how;
    if (how !== 'stolen' && how !== 'looted' && how !== 'carried_off') continue;
    if (pending.some((p) => 'returning' in p && p.returning === r.name)) continue;
    if (best === undefined || (r.away?.tick ?? 0) < (best.away?.tick ?? 0)) best = r;
  }
  return best?.name ?? null;
}

/** The artifact itself: a new one of the captain's, or the one away as it was; undefined for one that is away no more. */
export function captainArtifact(art: CaptainArt, records: readonly ArtifactRecord[], tick: Tick): KeptArtifact | undefined {
  if ('design' in art) return { design: art.design, quality: art.quality, road: 'captain', fromTick: tick, from: CAPTAIN_FROM };
  return records.find((r) => r.name === art.returning && r.away !== undefined)?.away?.item;
}

/** What the warning and the Threats panel say of it. */
export interface CaptainArtSeen {
  readonly name: string;
  readonly itemType: string;
  readonly material: string;
  /** Every sentence of its traits and its quirk. */
  readonly lines: readonly string[];
  /** It was the hall's. */
  readonly returned: boolean;
}

export function captainArtSeen(registry: Registry, art: CaptainArt, records: readonly ArtifactRecord[]): CaptainArtSeen | null {
  const kept = captainArtifact(art, records, 0);
  if (kept === undefined) return null;
  const facts = artifactFacts(registry);
  const { design } = kept;
  const returned = 'returning' in art && records.some((r) => r.name === art.returning && r.had === true);
  return { name: design.name, itemType: design.type, material: design.material, lines: sentences(facts.parts(facts.artOf(design, kept.road, 0))), returned };
}

/** Every sentence of an artifact, its quirk's last. */
export function sentences(parts: ArtifactParts): string[] {
  return [...parts.traits, ...(parts.quirk === undefined ? [] : [parts.quirk])].map((p) => p.line);
}

/** Lays the artifact in a captain's hands, foreign as the rest of the kit; the slot it is used in, or null when it is only carried. */
export function layCaptainArt(
  world: { readonly entities: EntityStore; readonly services: { readonly items?: ItemsApi | null } },
  registry: Registry, captain: EntityId, art: KeptArtifact, tier: number,
): { readonly itemId: EntityId; readonly slot: CaptainSlot } | null {
  const items = world.services.items;
  const itemId = items?.layArtifact?.(art.design, art.quality, { carrierId: captain }, { ...art, flags: ItemFlag.Foreign }) ?? 0;
  if (itemId === 0) return null;
  items?.setOwner(itemId, captain);
  const slot = captainUses(world.entities, registry, itemId, tier);
  return slot === null ? null : { itemId, slot };
}
