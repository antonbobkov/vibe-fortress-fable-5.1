/**
 * Military equipment claiming and armor speed modifiers.
 * `02-systems/16-combat.md` § Equipment.
 */

import { C, ItemFlag, type Equipment, type Item, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { ItemsApi, ReaderSetLike, TickContext } from '@core/system';
import type { Alert, BodySlot, EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { HealthReader } from '@systems/health/reader';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs/reader';
import { artifactFacts } from '@systems/items/artifacts';
import { itemEffect } from '@systems/items/item-effects';
import {
  ARMOR_MIN_SPEED_PERCENT,
  ARTIFACT_CLAIM_BONUS,
  KIT_LOCKS_NODE_LIMIT,
  OWN_WEAPON_LEVELS,
  QUALITY_COMBAT_MULT,
} from './constants';
import { ammoOf, shareAmmunition, supplyOf } from './ammunition';
import { holdsToolOf, laborOfTool, toolNeed, toolWork, type ToolNeed } from './tool-need';
import { getSkill } from './melee';
import { channelPower, isChannelRow, spellOfItem } from '@systems/magic/cast';
import { CASTER_VIALS, ENCHANT_CLAIM_BONUS } from '@systems/magic/constants';

export interface WeaponDefRow {
  readonly id: string;
  readonly name: string;
  readonly weaponClass: string;
  readonly skill: string;
  readonly hands: number;
  readonly launcher?: {
    range: number;
    power: number;
    /** Absent: a channel (`25` § Channels). */
    ammo?: string;
  };
  readonly training?: boolean;
}

export interface ArmorDefRow {
  readonly id: string;
  readonly name: string;
  readonly armorSlot: 'head' | 'body' | 'arms' | 'legs' | 'feet' | 'shield';
  readonly covers: readonly { readonly part: BodySlot; readonly coverage: number }[];
  readonly armor: number;
  readonly weight: number;
  readonly layer: string;
  /** What the piece does for its wearer's rune (`25` § Rune of one's own); absent: nothing. */
  readonly rune?: unknown;
}

export interface MetalDefRow {
  readonly id: string;
  readonly tier: number;
  readonly weaponMult: number;
  readonly armorMult: number;
}

export interface MaterialDefRow {
  readonly id: string;
  readonly class: string;
}

export interface ItemDefRow {
  readonly id: string;
  readonly category: string;
  readonly tags?: readonly string[];
}

/** More than any weapon's score: how well a launcher is supplied decides before its class, metal and quality. */
const SUPPLY_SCORE = 10_000;
/** 25 § Vials: the tag that makes an item a caster's fuel. */
const RUNE_FUEL = 'rune_fuel';
/** 25 § Draughts: the tag of a draught a squad may carry. */
const DRAUGHT = 'draught';

/** A piece's weight scale for its material, in thousandths: deepsilver 500, all else 1000. */
function armorWeightMult(registry: Registry, materialIndex: number): number {
  const id = registry.table<{ id: string }>('materials').byIndex(materialIndex)?.id;
  const metals = registry.table<{ id: string; armorWeightMult?: number }>('metals');
  return (id !== undefined && metals.has(id) ? metals.byId(id)?.armorWeightMult : undefined) ?? 1000;
}

/** Whether the creature's arms can hold this: 17's `health.canWield`, by the weapon's `hands`. */
function canWield(ctx: TickContext, id: EntityId, hands: 1 | 2): boolean {
  return !ctx.readers.has('17') || ctx.readers.of<HealthReader>('17').canWield(id, hands);
}

function canWieldWeapon(ctx: TickContext, id: EntityId, weaponItem: EntityId): boolean {
  const item = ctx.world.entities.get(weaponItem, C.Item);
  const row = item && ctx.registry.table<ItemDefRow>('items').byIndex(item.type);
  const weapon = row ? ctx.registry.table<WeaponDefRow>('weapons').byId(row.id) : undefined;
  return weapon === undefined || canWield(ctx, id, weapon.hands === 2 ? 2 : 1);
}

/**
 * The arms a creature has left decide what it holds (17 § Permanent injuries): what they cannot
 * hold falls where it stands.
 */
export function dropWhatArmsCannotHold(ctx: TickContext, id: EntityId): void {
  const equip = ctx.world.entities.get(id, C.Equipment);
  if (!equip) return;
  if (equip.weapon !== 0 && ctx.world.entities.alive(equip.weapon) && !canWieldWeapon(ctx, id, equip.weapon)) {
    dropItemAtBarracks(ctx, equip.weapon, 0, id);
    equip.weapon = 0;
  }
  if (equip.shield !== 0 && ctx.world.entities.alive(equip.shield) && !canWield(ctx, id, 2)) {
    dropItemAtBarracks(ctx, equip.shield, 0, id);
    equip.shield = 0;
  }
}

const ARMOR_SLOTS = ['head', 'body', 'arms', 'legs', 'feet'] as const;

/**
 * A worn piece's weight by its armour row and material (T-1434: the dwarves' speed asks it for every dwarf every
 * tick). Kept on the row object and checked against its `weight`, so a row replaced or changed is read afresh;
 * what is skipped is the material's multiplier, three table reads.
 */
const pieceWeights = new WeakMap<ArmorDefRow, Map<number, { readonly of: number; readonly weight: number }>>();

function wornWeight(entities: EntityStore, registry: Registry, itemId: EntityId): number {
  if (itemId === 0 || !entities.alive(itemId)) return 0;
  const item = entities.get(itemId, C.Item);
  if (!item) return 0;
  const itemRow = registry.table<ItemDefRow>('items').byIndex(item.type);
  const row = itemRow ? registry.table<ArmorDefRow>('armor').byId(itemRow.id) : undefined;
  if (!row || typeof row.weight !== 'number') return 0;
  let kept = pieceWeights.get(row);
  if (kept === undefined) { kept = new Map(); pieceWeights.set(row, kept); }
  const known = kept.get(item.material);
  if (known !== undefined && known.of === row.weight) return known.weight;
  const weight = row.weight * armorWeightMult(registry, item.material) / 1000;
  kept.set(item.material, { of: row.weight, weight });
  return weight;
}

/**
 * Calculates armor movement speed modifier:
 * Armor slows: movement * (100 - sum(armor.weight) / 4)% minimum ARMOR_MIN_SPEED_PERCENT,
 * reduced by armor_use skill (each level restores 1%).
 */
export function armorSpeedModifier(
  entities: EntityStore,
  registry: Registry,
  id: EntityId,
): number {
  const equip = entities.get(id, C.Equipment);
  if (!equip) return 100;

  let totalWeight = 0;
  for (const slot of ARMOR_SLOTS) totalWeight += wornWeight(entities, registry, equip.armor[slot]);
  totalWeight += wornWeight(entities, registry, equip.shield);

  return armorSpeedPercent(totalWeight, getSkill(entities, registry, id, 'armor_use'));
}

/**
 * 16 § Equipment (T-1420): the speed percent armour of this worn weight leaves: `100 − weight / 4`
 * (rounded down), each `armor_use` level giving back 1% of it, at least `ARMOR_MIN_SPEED_PERCENT`.
 */
export function armorSpeedPercent(totalWeight: number, armorUse: number): number {
  const penalty = Math.max(0, Math.floor(totalWeight / 4) - armorUse);
  return Math.max(ARMOR_MIN_SPEED_PERCENT, 100 - penalty);
}

/**
 * Check if an item is available in stockpiles or ground to be claimed.
 */
export function isAvailableItem(entities: EntityStore, itemId: EntityId): boolean {
  if (!entities.alive(itemId)) return false;
  const item = entities.get(itemId, C.Item);
  if (!item) return false;
  if ((item.flags & (ItemFlag.Forbidden | ItemFlag.Merchant | ItemFlag.AtDepot | ItemFlag.Foreign)) !== 0) return false;
  if ((item.flags & ItemFlag.Installed) !== 0) return false;
  if ((item.flags & ItemFlag.Reserved) !== 0 && item.reservedBy !== 0) return false;
  if ((item.flags & ItemFlag.Owned) !== 0 && item.ownerId !== 0) return false;
  return item.carriedBy === 0 && !inFoesArms(entities, item);
}

/** § Bearing an artifact, Fetched first: an artifact that lies in a vault as the old folk left it, foreign until a dwarf takes it up. */
export function inVault(item: Pick<Item, 'art' | 'carriedBy'>): boolean {
  return item.art?.road === 'vault' && item.carriedBy === 0;
}

/** Whether somebody who is not of the fortress has it, in his hands or in a bin he makes off with. */
export function inFoesArms(entities: Pick<EntityStore, 'get'>, item: Pick<Item, 'carriedBy' | 'containerId'>): boolean {
  const carrier = item.carriedBy !== 0 ? item.carriedBy : item.containerId === 0 ? 0 : entities.get(item.containerId, C.Item)?.carriedBy ?? 0;
  return carrier !== 0 && entities.get(carrier, C.Creature)?.faction !== 'fortress';
}

/**
 * § Bearing an artifact: what its art adds to an item's claim score, `ARTIFACT_CLAIM_BONUS` a trait
 * point; null for one with a quirk or a price, which no kit look takes. 0 for an ordinary item.
 */
function artClaim(registry: Registry, item: Item): number | null {
  if (item.art === undefined) return 0;
  const parts = artifactFacts(registry).parts(item.art);
  return parts.byOrder ? null : parts.traitPoints * ARTIFACT_CLAIM_BONUS;
}

/** Whether the item in a slot is an artifact its holder bears by order: no kit look puts it down. */
function borne(entities: EntityStore, itemId: EntityId, holder: EntityId): boolean {
  return itemId !== 0 && entities.get(itemId, C.Item)?.art?.bearerId === holder;
}

/** Whether the holder bears, by order, an artifact that suffers no other beside it (`sole_artifact`). */
function bearsAlone(entities: EntityStore, registry: Registry, equip: Equipment, holder: EntityId): boolean {
  const worn = [equip.weapon, equip.shield, ...Object.values(equip.armor), ...Object.values(equip.clothing)];
  return worn.some((id) => borne(entities, id, holder) && itemEffect(entities, registry, id, 'sole_artifact') > 0);
}

/** The artifacts a kit look took, borne by no order, are put down. */
function putDownArtifacts(ctx: TickContext, equip: Equipment, barracksZoneId: EntityId, holder: EntityId): void {
  const { entities } = ctx.world;
  const taken = (id: EntityId): boolean => id !== 0 && entities.get(id, C.Item)?.art !== undefined && !borne(entities, id, holder);
  for (const hand of ['weapon', 'shield'] as const) {
    if (taken(equip[hand])) { dropItemAtBarracks(ctx, equip[hand], barracksZoneId, holder); equip[hand] = 0; }
  }
  for (const slot of ARMOR_SLOTS) {
    if (taken(equip.armor[slot])) { dropItemAtBarracks(ctx, equip.armor[slot], barracksZoneId, holder); equip.armor[slot] = 0; }
  }
}

/**
 * Score a weapon for claiming: highest metalTier * qualityMult. With `drill` false (16 § Training: a
 * soldier with a hostile in hand), a training weapon scores -1: it is never claimed and any real
 * weapon replaces it.
 */
export function scoreWeapon(
  registry: Registry,
  entities: EntityStore,
  itemId: EntityId,
  preferredClass: string,
  isRanged: boolean,
  drill = true,
  ownClass = '',
): number {
  const item = entities.get(itemId, C.Item);
  if (!item) return -1;

  const itemsTable = registry.table<ItemDefRow>('items');
  const itemRow = itemsTable.byIndex(item.type);
  if (!itemRow) return -1;

  const weaponsTable = registry.table<WeaponDefRow>('weapons');
  const wRow = weaponsTable.byId(itemRow.id);
  if (!wRow) return -1;
  // A channel (25) is claimed only by a runecaster, before this score is asked for.
  if (isChannelRow(wRow)) return -1;
  if (!drill && wRow.training === true) return -1;
  const art = artClaim(registry, item);
  if (art === null) return -1;

  if (isRanged) {
    if (!wRow.launcher) return -1;
  } else {
    if (wRow.launcher) return -1;
  }

  const qualityMult = QUALITY_COMBAT_MULT[item.quality] ?? 1.0;
  const materialsTable = registry.table<MaterialDefRow>('materials');
  const matRow = materialsTable.byIndex(item.material);
  let metalTier = 0;
  if (matRow && matRow.class === 'metal') {
    const metalsTable = registry.table<MetalDefRow>('metals');
    const metalRow = metalsTable.byId(matRow.id);
    metalTier = metalRow?.tier ?? 0;
  }

  let baseScore = metalTier * qualityMult;
  if (baseScore === 0) {
    baseScore = 0.1 * qualityMult;
  }

  if (preferredClass !== 'any' && wRow.weaponClass === preferredClass) {
    baseScore += 1000;
  }
  // § Equipment, his own weapon: one of metal, no wooden one, of the class he is a master of comes before the squad's.
  if (ownClass !== '' && metalTier > 0 && wRow.weaponClass === ownClass && wRow.training !== true) baseScore += 2000;
  // 25 § Setting stones: of two otherwise equal weapons, the enchanted one is taken.
  if (item.enchant !== undefined) baseScore += ENCHANT_CLAIM_BONUS;

  return baseScore + art;
}

/**
 * § Equipment, his own weapon: the class a member is so much better with than with the squad's own that he keeps to it: `OWN_WEAPON_LEVELS`
 * levels above the squad's class, or above every other for a squad that takes any. '' for none, and in a squad that wants one kind.
 */
export function ownWeaponClass(entities: Pick<EntityStore, 'get'>, registry: Registry, squad: Pick<Squad, 'equipment'>, id: EntityId): string {
  const levels = entities.get(id, C.Skills)?.level;
  if (squad.equipment.oneKind === true || levels === undefined) return '';
  const skills = registry.table('skills');
  const best = new Map<string, number>();
  for (const row of registry.table<WeaponDefRow>('weapons').rows) {
    if (row === undefined || isChannelRow(row) || (row.launcher !== undefined) !== squad.equipment.ranged || !skills.has(row.skill)) continue;
    best.set(row.weaponClass, Math.max(best.get(row.weaponClass) ?? 0, levels[skills.index(row.skill)] ?? 0));
  }
  const wanted = squad.equipment.weaponClass;
  const ranked = [...best].filter(([cls]) => cls !== wanted).sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;
  if (first === undefined) return '';
  const against = wanted === 'any' ? second?.[1] ?? 0 : best.get(wanted) ?? 0;
  return first[1] - against >= OWN_WEAPON_LEVELS ? first[0] : '';
}

/**
 * Score a shield for claiming.
 */
export function scoreShield(
  registry: Registry,
  entities: EntityStore,
  itemId: EntityId,
): number {
  const item = entities.get(itemId, C.Item);
  if (!item) return -1;

  const itemsTable = registry.table<ItemDefRow>('items');
  const itemRow = itemsTable.byIndex(item.type);
  if (!itemRow) return -1;

  const armorTable = registry.table<ArmorDefRow>('armor');
  const aRow = armorTable.byId(itemRow.id);
  if (!aRow || aRow.armorSlot !== 'shield') return -1;
  const art = artClaim(registry, item);
  if (art === null) return -1;

  const materialsTable = registry.table<MaterialDefRow>('materials');
  const matRow = materialsTable.byIndex(item.material);
  let metalTier = 0;
  if (matRow && matRow.class === 'metal') {
    const metalsTable = registry.table<MetalDefRow>('metals');
    const metalRow = metalsTable.byId(matRow.id);
    metalTier = metalRow?.tier ?? 0;
  }
  const qualityMult = QUALITY_COMBAT_MULT[item.quality] ?? 1.0;

  return (metalTier + 1) * qualityMult + art;
}

/**
 * Score an armor piece for claiming.
 */
export function scoreArmorPiece(
  registry: Registry,
  entities: EntityStore,
  itemId: EntityId,
  slot: 'head' | 'body' | 'arms' | 'legs' | 'feet',
  preference: 'metal' | 'leather' | 'any',
): number {
  const item = entities.get(itemId, C.Item);
  if (!item) return -1;

  const itemsTable = registry.table<ItemDefRow>('items');
  const itemRow = itemsTable.byIndex(item.type);
  if (!itemRow) return -1;

  const armorTable = registry.table<ArmorDefRow>('armor');
  const aRow = armorTable.byId(itemRow.id);
  if (!aRow || aRow.armorSlot !== slot) return -1;
  const art = artClaim(registry, item);
  if (art === null) return -1;

  const materialsTable = registry.table<MaterialDefRow>('materials');
  const matRow = materialsTable.byIndex(item.material);
  const matClass = matRow?.class ?? '';

  if (preference === 'metal' && matClass !== 'metal') return -1;
  // 16 § Equipment: `leather` is the line with no metal, leather pieces and scale (plates sewn on leather).
  if (preference === 'leather' && matClass !== 'leather' && aRow.layer !== 'scale') return -1;

  let armorMult = 1.0;
  if (matRow && matRow.class === 'metal') {
    const metalsTable = registry.table<MetalDefRow>('metals');
    const metalRow = metalsTable.byId(matRow.id);
    armorMult = (metalRow?.armorMult ?? 1000) / 1000;
  }
  const qualityMult = QUALITY_COMBAT_MULT[item.quality] ?? 1.0;

  return aRow.armor * armorMult * qualityMult + (item.enchant !== undefined ? ENCHANT_CLAIM_BONUS : 0) + art;
}

/** An armor piece of the slot with a `rune` property, scored past the squad's armor preference; -1 for anything else. */
function runePieceScore(registry: Registry, entities: EntityStore, itemId: EntityId, slot: 'head' | 'body' | 'arms' | 'legs' | 'feet'): number {
  const item = entities.get(itemId, C.Item);
  const row = item === undefined ? undefined : registry.table<ArmorDefRow>('armor').byId(registry.table<ItemDefRow>('items').byIndex(item.type)?.id ?? '');
  if (row === undefined || row.rune === undefined) return -1;
  return scoreArmorPiece(registry, entities, itemId, slot, 'any');
}

/**
 * Drop an unequipped item at the barracks (or current position).
 */
export function dropItemAtBarracks(
  ctx: TickContext,
  itemId: EntityId,
  barracksZoneId: EntityId,
  soldierId: EntityId,
): void {
  const entities = ctx.world.entities;
  const item = entities.get(itemId, C.Item);
  if (!item) return;

  const items = ctx.world.services.items;
  if (items === null) return;
  items.setOwner(itemId, 0);

  let dropTile: TileIndex = -1;
  if (barracksZoneId !== 0 && ctx.readers.has('14')) {
    const zone = ctx.readers.of<BuildingsReader>('14').zone(barracksZoneId);
    if (zone && zone.tiles.length > 0) {
      dropTile = zone.tiles[0] ?? -1;
    }
  }
  if (dropTile < 0) {
    const pos = entities.get(soldierId, C.Position);
    if (pos) dropTile = ctx.world.map.index(pos.x, pos.y, pos.z);
  }

  if (dropTile >= 0) items.dropAt(itemId, dropTile);
  kitMoves += 1;
}

/**
 * Claim an item for a soldier.
 */
export function claimItemForSoldier(
  entities: EntityStore,
  itemId: EntityId,
  soldierId: EntityId,
  items?: ItemsApi | null,
): void {
  const item = entities.get(itemId, C.Item);
  if (item === undefined || items === undefined || items === null) return;
  // § Equipment: the claimer is the item's only wearer. A slot left naming a loose item (an older
  // save) gives it up.
  clearEquipmentNaming(entities, itemId);
  if (item.containerId !== 0) items.takeOut(itemId);
  items.attachToCarrier(itemId, soldierId);
  items.setOwner(itemId, soldierId);
  kitMoves += 1;
}

/** A squad's look at kit takes an item up; an artifact by its name, for the log (§ Bearing an artifact, Unasked). */
function claimKit(ctx: TickContext, itemId: EntityId, soldierId: EntityId): void {
  const item = ctx.world.entities.get(itemId, C.Item);
  const news = item?.art !== undefined && item.carriedBy !== soldierId;
  claimItemForSoldier(ctx.world.entities, itemId, soldierId, ctx.world.services.items);
  if (news) ctx.emit({ type: 'ArtifactTakenUp', itemId, dwarfId: soldierId, name: item.name ?? '' });
}

/** Whether the creature's `Equipment` weapon is a training weapon (16 § Training: wooden, 0 damage). */
export function holdsTrainingWeapon(entities: EntityStore, registry: Registry, id: EntityId): boolean {
  const weapon = entities.get(id, C.Equipment)?.weapon ?? 0;
  const item = weapon === 0 || !entities.alive(weapon) ? undefined : entities.get(weapon, C.Item);
  const row = item === undefined ? undefined : registry.table<ItemDefRow>('items').byIndex(item.type);
  return row !== undefined && registry.table<WeaponDefRow>('weapons').byId(row.id)?.training === true;
}

/**
 * Whether stock holds a free real weapon a squad member could take up in a fight (16 § Training):
 * a weapon type that is not a training weapon or a channel, a launcher for a ranged squad and not
 * for a melee one, with a free unit, and, for a pick or an axe, more of them than are kept for the workers (`toolNeed`).
 * Counted over the items of those types alone (not foreign, as a claim takes none), so that a
 * soldier with a wooden weapon and nothing better to take does not look over the fortress's kit
 * at every blow.
 */
export function realWeaponFree(ctx: TickContext, ranged: boolean): boolean {
  if (!ctx.readers.has('13')) return false;
  const items = ctx.registry.table<ItemDefRow>('items');
  const types: number[] = [];
  for (const row of ctx.registry.table<WeaponDefRow>('weapons').rows) {
    if (row === undefined || row.training === true || isChannelRow(row) || (row.launcher !== undefined) !== ranged) continue;
    if (!items.has(row.id)) continue;
    const { kept } = toolNeed(ctx.readers, ctx.registry, items.byId(row.id)?.category);
    if (kept > 0 && ctx.readers.of<ItemsReader>('13').available(row.id) <= kept) continue;
    types.push(items.index(row.id));
  }
  return types.length > 0 && ctx.readers.of<ItemsReader>('13').countAvailable({ types }) > 0;
}

/** The dwarves with the labor that a tool of this category is for; none for any other thing. */
function workersOfTool(ctx: TickContext, category: string | undefined): readonly EntityId[] {
  const labor = laborOfTool(category);
  return labor === null || !ctx.readers.has('11') ? [] : ctx.readers.of<JobsReader>('11').workersWithLabor(labor);
}

/**
 * The items a soldier's kit can name, in ascending id order: every item whose type is a weapon, an armor
 * piece or shield, a quiver, or the ammunition of a launcher. A pass over a squad's soldiers scores
 * these and never the stone, food and cloth around them, which hold nearly all of a fortress's items.
 */
export interface KitPool {
  readonly items: readonly EntityId[];
  /** Living items when the pool was made: a pass that creates or destroys one remakes the pool. */
  readonly total: number;
  /**
   * The pool less the items a merchant, the depot, a building or a forbid holds (`kitFree`), in the same order: no
   * claim or drop of a pass over the soldiers clears those flags, so `isAvailableItem` refuses each of them throughout.
   */
  free?: readonly EntityId[];
  /** What a pass takes from it, best first. */
  shelf?: KitShelf;
  /** Its items of a type (`kitOfType`): an item's type never changes. */
  readonly ofType?: Map<number, readonly EntityId[]>;
}

/** How many times kit was claimed or dropped (`KitShelf.neededTool`). Never saved, read by nothing else. */
let kitMoves = 0;

type ArmorSlot = (typeof ARMOR_SLOTS)[number];

/** `at`: its place in the pool, whose order decides between those alike. */
interface Ranked { readonly id: EntityId; readonly score: number; readonly at: number }
const bestFirst = (a: Ranked, b: Ranked): number => b.score - a.score || a.at - b.at;

/** The scores of the kit's makes, by the list they are of (`KitShelf.ranked`): the content alone decides them. */
const makeScores = new WeakMap<Registry, Map<string, Map<number, number>>>();

/** All that a score at a look at kit reads of an item but a channel or an artifact: type, material, quality, and whether it bears a stone. -1 for an artifact, which has a score of its own. */
function makeOf(item: Item): number {
  return item.art === undefined ? ((item.type * 4096 + item.material) * 16 + item.quality) * 2 + (item.enchant === undefined ? 0 : 1) : -1;
}

/** The items' places in the list, by their make. */
function makesOf(entities: EntityStore, ids: readonly EntityId[]): ReadonlyMap<number, readonly number[]> {
  const makes = new Map<number, number[]>();
  ids.forEach((id, at) => {
    const item = entities.get(id, C.Item);
    const make = item === undefined ? -1 : makeOf(item);
    const places = makes.get(make);
    if (places === undefined) makes.set(make, [at]);
    else places.push(at);
  });
  return makes;
}

/**
 * The slow ticks of 2026-12-27: a pool's items by each score that a look at kit asks for, highest first, those alike in
 * the pool's order. A pass over sixty soldiers scored each of some hundreds of pieces for each soldier and slot, at every
 * item made: 25 to 60 ms a time in a hall of Year 8. Each list is made when it is first asked for and read from its top.
 *
 * What can change it, and how it is noticed:
 * - which items there are: the shelf is its pool's, and a pool is made anew when an item came or went (`kitPool`);
 * - what a soldier may take (`isAvailableItem`): not kept, asked of each item as the list is read;
 * - an item's type, material, quality, stone and art, on which the scores stand: nothing in a pass changes them;
 * - how many picks and axes are kept for the workers, and how many lie free (`toolNeed`: the tools workers carry): within
 *   a pass only a claim or a drop changes that, and each adds to `kitMoves`; the jobs there are for them stand still;
 * - the tick: no pool outlives its pass, so nothing is kept to the next.
 */
class KitShelf {
  private readonly lists = new Map<string, readonly Ranked[]>();
  private readonly tools = new Map<string, ToolNeed & { readonly free: number }>();
  private readonly work = new Map<string, number>();
  private toolsAt = kitMoves;
  /** The places in the free pool of the items of each make. */
  private makes: ReadonlyMap<number, readonly number[]> | null = null;

  constructor(private readonly ctx: TickContext, private readonly pool: KitPool) {}

  /**
   * The items with a score of 0 or more. With `byMake` the score stands on the make alone (`makeOf`) and is asked for once
   * for each make there is: every new thing in the fortress has all squads look at the kit.
   */
  private ranked(key: string, score: (itemId: EntityId) => number, byMake = true): readonly Ranked[] {
    const known = this.lists.get(key);
    if (known !== undefined) return known;
    const { registry, world: { entities } } = this.ctx;
    let scores = makeScores.get(registry);
    if (scores === undefined) makeScores.set(registry, scores = new Map());
    let made = scores.get(key);
    if (made === undefined) scores.set(key, made = new Map());
    const free = kitFree(entities, this.pool);
    const list: Ranked[] = [];
    this.makes ??= makesOf(entities, free);
    for (const [make, places] of this.makes) {
      const each = make < 0 || !byMake;
      let sc = each ? undefined : made.get(make);
      for (const at of places) {
        const id = free[at] as EntityId;
        if (each || sc === undefined) sc = score(id);
        if (sc < 0 && !each) break;
        if (sc >= 0) list.push({ id, score: sc, at });
      }
      if (!each && sc !== undefined) made.set(make, sc);
    }
    list.sort(bestFirst);
    this.lists.set(key, list);
    return list;
  }

  weapons(preferredClass: string, ranged: boolean, drill: boolean, ownClass: string): readonly Ranked[] {
    return this.ranked(`weapon ${preferredClass} ${ranged} ${drill} ${ownClass}`, (id) => scoreWeapon(this.ctx.registry, this.ctx.world.entities, id, preferredClass, ranged, drill, ownClass));
  }

  channels(): readonly Ranked[] { return this.ranked('channel', (id) => channelScore(this.ctx, id), false); }

  shields(): readonly Ranked[] { return this.ranked('shield', (id) => scoreShield(this.ctx.registry, this.ctx.world.entities, id)); }

  armor(slot: ArmorSlot, preference: Squad['equipment']['armor']): readonly Ranked[] {
    return this.ranked(`armor ${slot} ${preference}`, (id) => scoreArmorPiece(this.ctx.registry, this.ctx.world.entities, id, slot, preference));
  }

  runePieces(slot: ArmorSlot): readonly Ranked[] {
    return this.ranked(`rune ${slot}`, (id) => runePieceScore(this.ctx.registry, this.ctx.world.entities, id, slot));
  }

  quivers(): readonly Ranked[] {
    const items = this.ctx.registry.table<ItemDefRow>('items');
    return this.ranked('quiver', (id) => {
      const row = items.byIndex(this.ctx.world.entities.get(id, C.Item)?.type ?? 0);
      return row?.id === 'quiver' || row?.category === 'container/quiver' ? 0 : -1;
    });
  }

  /**
   * § Equipment, Tools and soldiers: whether this pick or axe stays in store for the workers. `sidearm`: the asker holds a
   * real weapon and nobody asked it to take one of this kind, and then every worker without a tool comes first.
   */
  neededTool(itemId: EntityId, sidearm: boolean): boolean {
    const item = this.ctx.world.entities.get(itemId, C.Item);
    // An artifact is no job's tool but its bearer's (§ Bearing an artifact): no civilian waits for one.
    if (item === undefined || item.art !== undefined) return false;
    const category = this.ctx.registry.table<ItemDefRow>('items').byIndex(item.type)?.category;
    if (category === undefined || laborOfTool(category) === null) return false;
    if (this.toolsAt !== kitMoves) { this.tools.clear(); this.toolsAt = kitMoves; }
    let need = this.tools.get(category);
    if (need === undefined) {
      const { readers, registry, world: { entities } } = this.ctx;
      let work = this.work.get(category);
      if (work === undefined) this.work.set(category, work = toolWork(readers, category));
      const free = kitOfType(entities, this.pool, item.type).filter((id) => isAvailableItem(entities, id) && entities.get(id, C.Item)?.art === undefined).length;
      this.tools.set(category, need = { ...toolNeed(readers, registry, category, work), free });
    }
    return sidearm ? need.lacking > 0 : need.kept > 0 && need.free <= need.kept;
  }
}

/** The pool's items of one type, in its order. */
export function kitOfType(entities: Pick<EntityStore, 'get'>, pool: KitPool, type: number): readonly EntityId[] {
  let list = pool.ofType?.get(type);
  if (list === undefined) {
    list = pool.items.filter((id) => entities.get(id, C.Item)?.type === type);
    pool.ofType?.set(type, list);
  }
  return list;
}

/** Flags no claim or drop clears, any of which makes an item unavailable (`isAvailableItem`). */
const HELD_ELSEWHERE = ItemFlag.Forbidden | ItemFlag.Merchant | ItemFlag.AtDepot | ItemFlag.Installed;

/**
 * T-1161: the pool's items with none of `HELD_ELSEWHERE`, made once a pool. The loops that skip an item `isAvailableItem`
 * refuses read these instead of a caravan's hundreds of goods at each soldier and slot.
 */
function kitFree(entities: EntityStore, pool: KitPool): readonly EntityId[] {
  if (pool.free === undefined) {
    pool.free = pool.items.filter((id) => ((entities.get(id, C.Item)?.flags ?? 0) & HELD_ELSEWHERE) === 0);
  }
  return pool.free;
}

const kitTypeFlags = new WeakMap<Registry, readonly boolean[]>();
const kitTypeLists = new WeakMap<Registry, readonly number[]>();

/** The kit types' indices, ascending (`kitTypes`). */
function kitTypeList(registry: Registry): readonly number[] {
  const known = kitTypeLists.get(registry);
  if (known !== undefined) return known;
  const list: number[] = [];
  kitTypes(registry).forEach((on, index) => { if (on) list.push(index); });
  kitTypeLists.set(registry, list);
  return list;
}

/**
 * Per item type index: whether a soldier's kit can name an item of the type. A rune vial (tag
 * `rune_fuel`) is a caster's ammunition (25 § Vials); a draught (tag `draught`) is carried like one
 * (25 § Draughts).
 */
function kitTypes(registry: Registry): readonly boolean[] {
  const known = kitTypeFlags.get(registry);
  if (known !== undefined) return known;
  const weapons = registry.table<WeaponDefRow>('weapons');
  const armor = registry.table<ArmorDefRow>('armor');
  const ammo = new Set<string>();
  for (const row of weapons.rows) if (row?.launcher?.ammo) ammo.add(row.launcher.ammo);
  const flags: boolean[] = [];
  registry.table<ItemDefRow>('items').rows.forEach((row, index) => {
    flags[index] = row !== undefined &&
      (weapons.byId(row.id) !== undefined || armor.byId(row.id) !== undefined || row.id === 'quiver' ||
        row.category === 'container/quiver' || ammo.has(row.id) || row.tags?.includes(RUNE_FUEL) === true ||
        row.tags?.includes(DRAUGHT) === true);
  });
  kitTypeFlags.set(registry, flags);
  return flags;
}

/** The artifacts on the map that are not the hall's: a ruin's or a lost caravan's until a dwarf takes one up (13 § Artifacts), a foe's, a trader's. */
export function notHeld(readers: TickContext['readers']): ReadonlySet<EntityId> {
  const list = readers.has('13') ? readers.of<ItemsReader>('13').artifactList?.() ?? [] : [];
  return new Set(list.filter((r) => r.itemId !== 0 && r.held !== true).map((r) => r.itemId));
}

/** The kit pool of the items now alive; `previous` is kept while no item has been created or destroyed. */
export function kitPool(ctx: TickContext, previous?: KitPool): KitPool {
  const entities = ctx.world.entities;
  const total = entities.countOfKind('item');
  if (previous !== undefined && previous.total === total) return previous;
  // 13 keeps its items by type: the kit types' items in entity order, with no read of the stone, food and cloth.
  const types = kitTypeList(ctx.registry);
  // (13's index by type leaves out type 0.)
  if (ctx.readers.has('13') && types[0] !== 0) {
    const items = ctx.readers.of<ItemsReader>('13').ofTypes(types);
    // § Bearing an artifact, Unasked: one that is nobody's yet lies where it is until a dwarf fetches it.
    const away = notHeld(ctx.readers);
    return { items: away.size === 0 ? items : items.filter((id) => !away.has(id)), total, ofType: new Map() };
  }
  const flags = kitTypes(ctx.registry);
  const items: EntityId[] = [];
  for (const itemId of entities.with(C.Item)) {
    const item = entities.get(itemId, C.Item);
    if (item !== undefined && flags[item.type] === true) items.push(itemId);
  }
  return { items, total, ofType: new Map() };
}

/** Re-equip an individual soldier according to squad preferences; its squad then shares its ammunition. */
export function reequipSoldier(ctx: TickContext, squad: Squad, soldierId: EntityId): void {
  lookAtKit(ctx, squad, soldierId);
  shareAmmunition(ctx, squad);
}

/** One member's look at its gear, ammunition aside. */
function lookAtKit(
  ctx: TickContext,
  squad: Squad,
  soldierId: EntityId,
  pooled?: KitPool,
): void {
  const entities = ctx.world.entities;
  const registry = ctx.registry;
  // One who is away with a raid (27) has his kit with him, and nothing of the hall's gets to him there.
  if (!entities.alive(soldierId) || entities.has(soldierId, C.Away)) return;
  // The pool is remade when a claim or a drop of this soldier's kit has created or destroyed an item.
  let current = pooled;
  const pool = (): readonly EntityId[] => (current = kitPool(ctx, current)).items;
  /** The pool, best first. */
  const shelf = (): KitShelf => {
    current = kitPool(ctx, current);
    return (current.shelf ??= new KitShelf(ctx, current));
  };
  /** The best of a list this soldier may take, if it is better than what it has. */
  const better = (list: readonly Ranked[], than: number, may?: (itemId: EntityId) => boolean): Ranked | undefined => {
    for (const r of list) {
      if (r.score <= than) return undefined;
      if (isAvailableItem(entities, r.id) && (!alone || entities.get(r.id, C.Item)?.art === undefined) && (may === undefined || may(r.id))) return r;
    }
    return undefined;
  };

  let equip = entities.get(soldierId, C.Equipment);
  if (!equip) {
    equip = {
      weapon: 0,
      shield: 0,
      armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
      clothing: { body: 0, legs: 0, feet: 0, over: 0 },
      quiver: 0,
    };
    entities.add(soldierId, C.Equipment, equip);
  }

  // § Bearing an artifact: beside a borne one that suffers no other (`sole_artifact`), the look takes none and puts down what it took.
  const alone = bearsAlone(entities, registry, equip, soldierId);
  if (alone) putDownArtifacts(ctx, equip, squad.barracksZoneId, soldierId);
  // A borne weapon stays, and beside a borne shield or crutch only a one-handed one is taken.
  const keepsWeapon = borne(entities, equip.weapon, soldierId);
  const keepsShield = borne(entities, equip.shield, soldierId);
  const oneHandFree = (itemId: EntityId): boolean => !keepsShield || weaponHands(entities, registry, itemId) !== 2;
  const channelAllowed = (itemId: EntityId): boolean => oneHandFree(itemId) && !(alone && entities.get(itemId, C.Item)?.art !== undefined);
  const isRanged = squad.equipment.ranged && !keepsShield;
  const preferredWeaponClass = squad.equipment.weaponClass;
  const own = isRanged === squad.equipment.ranged ? ownWeaponClass(entities, registry, squad, soldierId) : '';
  const armorPreference = squad.equipment.armor;
  // 16 § Training: a training weapon is for drill; a soldier with a hostile in hand claims none.
  const drill = (entities.get(soldierId, C.Soldier)?.targetId ?? 0) === 0;

  // A soldier hurt before this look, in an older save, has gear its arms cannot hold.
  dropWhatArmsCannotHold(ctx, soldierId);

  // 1. Weapon selection. A runecaster first claims the strongest channel, whatever the squad
  // prefers (25 § Channels); holding one, it looks for no other weapon.
  const holdsChannel = keepsWeapon ? channelScore(ctx, equip.weapon) >= 0 : runecasterClaimsChannel(ctx, squad, soldierId, equip, shelf, channelAllowed);
  // A launcher with something to shoot comes before one without, whatever the squad prefers (T-1597).
  const supply = new Map<string, number>();
  const weaponScore = (itemId: EntityId): number => {
    const sc = scoreWeapon(registry, entities, itemId, preferredWeaponClass, isRanged, drill, own);
    const ammo = isRanged && sc >= 0 ? ammoOf(entities, registry, itemId) : undefined;
    if (ammo === undefined) return sc;
    let level = supply.get(ammo);
    if (level === undefined) supply.set(ammo, level = supplyOf(ctx, squad, soldierId, ammo, (current = kitPool(ctx, current))));
    return sc + level * SUPPLY_SCORE;
  };
  const currentWeaponScore = equip.weapon !== 0 && entities.alive(equip.weapon) ? weaponScore(equip.weapon) : -1;
  let bestWeaponId = equip.weapon;

  if (!holdsChannel && !keepsWeapon) {
    const kit = shelf();
    const list = kit.weapons(preferredWeaponClass, isRanged, drill, own);
    // § Tools and soldiers: who has a real weapon and was not asked for an axe leaves it to the workers.
    const real = equip.weapon !== 0 && entities.alive(equip.weapon) && !holdsTrainingWeapon(entities, registry, soldierId);
    const sidearm = (itemId: EntityId): boolean => {
      const cls = weaponClassOf(entities, registry, itemId);
      return real && cls !== preferredWeaponClass && cls !== own;
    };
    // An axe changed for a better one goes back to the store, which is no poorer for it.
    const swaps = (itemId: EntityId): boolean => real && !sidearm(itemId) && entities.get(itemId, C.Item)?.type === entities.get(equip.weapon, C.Item)?.type;
    const may = (itemId: EntityId): boolean => (swaps(itemId) || !kit.neededTool(itemId, sidearm(itemId)) || (own !== '' && sparesTool(ctx, own, itemId, soldierId))) && canWieldWeapon(ctx, soldierId, itemId) && oneHandFree(itemId);
    // Launchers are ranked by their supply first, which is each soldier's own.
    const order = isRanged ? list.filter((r) => isAvailableItem(entities, r.id)).map((r) => ({ ...r, score: weaponScore(r.id) })).sort(bestFirst) : list;
    const best = better(order, currentWeaponScore, may);
    if (best !== undefined) bestWeaponId = best.id;
  }

  const takeUp = (weapon: EntityId): void => {
    if (equip.weapon !== 0 && entities.alive(equip.weapon)) putDownWeapon(ctx, squad, soldierId, equip, ammoOf(entities, registry, weapon), pool);
    claimKit(ctx, weapon, soldierId);
    equip.weapon = weapon;
  };
  if (bestWeaponId !== equip.weapon && bestWeaponId !== 0) takeUp(bestWeaponId);

  // Who gets no launcher in a squad that shoots takes a real blade, the best there is, when more lie free than the other squads lack.
  if (isRanged && !holdsChannel && !keepsWeapon && !isLauncher(entities, registry, equip.weapon) && bladesToSpare(ctx, shelf())) {
    const blades: Pick<Squad, 'equipment'> = { equipment: { ...squad.equipment, weaponClass: 'any', ranged: false } };
    const best = ownWeaponClass(entities, registry, blades, soldierId);
    const kit = shelf();
    const held = equip.weapon !== 0 && entities.alive(equip.weapon) ? scoreWeapon(registry, entities, equip.weapon, 'any', false, false, best) : -1;
    const may = (itemId: EntityId): boolean => (!kit.neededTool(itemId, held > 0) || (best !== '' && sparesTool(ctx, best, itemId, soldierId))) && canWieldWeapon(ctx, soldierId, itemId) && oneHandFree(itemId);
    const blade = better(kit.weapons('any', false, false, best), held, may);
    if (blade !== undefined) takeUp(blade.id);
  }

  // 25 § Vials: a member holding a channel tops up to CASTER_VIALS rune vials.
  if (holdsChannel) claimVials(ctx, soldierId, pool);
  // 25 § Draughts: every member carries one of each draught the squad lists.
  if ((squad.equipment.draughts?.length ?? 0) > 0) claimDraughts(ctx, squad.equipment.draughts ?? [], soldierId, pool);

  // 2. Shield selection (two-handed/shield exclusion)
  const isTwoHanded = weaponHands(entities, registry, equip.weapon) === 2;

  if (isTwoHanded || !canWield(ctx, soldierId, 2)) {
    if (equip.shield !== 0 && entities.alive(equip.shield)) {
      dropItemAtBarracks(ctx, equip.shield, squad.barracksZoneId, soldierId);
      equip.shield = 0;
    }
  } else if (!keepsShield) {
    const currentShieldScore = equip.shield !== 0 && entities.alive(equip.shield)
      ? scoreShield(registry, entities, equip.shield)
      : -1;
    const bestShieldId = better(shelf().shields(), currentShieldScore)?.id ?? equip.shield;

    if (bestShieldId !== equip.shield && bestShieldId !== 0) {
      if (equip.shield !== 0 && entities.alive(equip.shield)) {
        dropItemAtBarracks(ctx, equip.shield, squad.barracksZoneId, soldierId);
      }
      claimKit(ctx, bestShieldId, soldierId);
      equip.shield = bestShieldId;
    }
  }

  // 3. Armor selection per slot
  const slots: readonly ('head' | 'body' | 'arms' | 'legs' | 'feet')[] = [
    'head',
    'body',
    'arms',
    'legs',
    'feet',
  ];

  for (const slot of slots) {
    const currentPieceId = equip.armor[slot];
    if (borne(entities, currentPieceId, soldierId)) continue;
    const held = currentPieceId !== 0 && entities.alive(currentPieceId);
    // 25 § Setting stones: a member holding a channel claims a piece with a `rune` property for the
    // slot first, past the squad's armor preference; with none held or free, the ordinary rule.
    const runeHeld = holdsChannel && held ? runePieceScore(registry, entities, currentPieceId, slot) : -1;
    const runeBestId = (holdsChannel ? better(shelf().runePieces(slot), runeHeld)?.id : undefined) ?? (runeHeld >= 0 ? currentPieceId : 0);
    const currentScore = held
      ? scoreArmorPiece(registry, entities, currentPieceId, slot, armorPreference)
      : -1;
    const bestPieceId = runeBestId !== 0 ? runeBestId : better(shelf().armor(slot, armorPreference), currentScore)?.id ?? currentPieceId;

    if (bestPieceId !== currentPieceId && bestPieceId !== 0) {
      if (currentPieceId !== 0 && entities.alive(currentPieceId)) {
        dropItemAtBarracks(ctx, currentPieceId, squad.barracksZoneId, soldierId);
      }
      claimKit(ctx, bestPieceId, soldierId);
      equip.armor[slot] = bestPieceId;
    }
  }

  // 4. A quiver for a ranged member, or for a borne launcher in any squad; the ammunition is the squad's to share out (`shareAmmunition`)
  if (isRanged || keepsWeapon) {
    // Quiver
    if ((equip.quiver === 0 || !entities.alive(equip.quiver)) && (isRanged || ammoOf(entities, registry, equip.weapon) !== undefined)) {
      const quiver = better(shelf().quivers(), -1);
      if (quiver !== undefined) {
        claimKit(ctx, quiver.id, soldierId);
        equip.quiver = quiver.id;
      }
    }
  }
}

/**
 * 25 § Vials: a channel holder carries `CASTER_VIALS` rune vials, claimed by the ammunition logic
 * from available stock in the kit pool's order; a larger stack is split so that only the missing
 * vials are taken.
 */
function claimVials(ctx: TickContext, soldierId: EntityId, pool: () => readonly EntityId[]): void {
  const entities = ctx.world.entities;
  const items = ctx.world.services.items;
  if (items === null) return;
  const table = ctx.registry.table<ItemDefRow>('items');
  const isVial = (type: number): boolean => table.byIndex(type)?.tags?.includes(RUNE_FUEL) === true;
  let carried = 0;
  for (const itemId of pool()) {
    const it = entities.get(itemId, C.Item);
    if (it !== undefined && it.carriedBy === soldierId && it.count > 0 && isVial(it.type)) carried += it.count;
  }
  let toClaim = CASTER_VIALS - carried;
  for (const itemId of toClaim > 0 ? pool().slice() : []) {
    if (toClaim <= 0) break;
    if (!isAvailableItem(entities, itemId)) continue;
    const it = entities.get(itemId, C.Item);
    if (it === undefined || it.count <= 0 || !isVial(it.type)) continue;
    const take = it.count > toClaim ? items.split(itemId, toClaim) : itemId;
    if (take === 0) continue;
    claimItemForSoldier(entities, take, soldierId, items);
    toClaim -= entities.get(take, C.Item)?.count ?? 0;
  }
}

/**
 * 25 § Draughts: one of each listed draught, claimed by the ammunition logic from available stock
 * in the kit pool's order; a larger stack is split so that only one is taken.
 */
function claimDraughts(ctx: TickContext, list: readonly string[], soldierId: EntityId, pool: () => readonly EntityId[]): void {
  const entities = ctx.world.entities;
  const items = ctx.world.services.items;
  if (items === null) return;
  const table = ctx.registry.table<ItemDefRow>('items');
  for (const draughtId of list) {
    if (!table.has(draughtId)) continue;
    const type = table.index(draughtId);
    const carried = pool().some((itemId) => {
      const it = entities.get(itemId, C.Item);
      return it !== undefined && it.carriedBy === soldierId && it.type === type && it.count > 0;
    });
    if (carried) continue;
    for (const itemId of pool().slice()) {
      if (!isAvailableItem(entities, itemId)) continue;
      const it = entities.get(itemId, C.Item);
      if (it === undefined || it.type !== type || it.count <= 0) continue;
      const take = it.count > 1 ? items.split(itemId, 1) : itemId;
      if (take === 0) continue;
      claimItemForSoldier(entities, take, soldierId, items);
      break;
    }
  }
}

/** A channel item's power, or -1 for anything else and for a channel that casts nothing. */
function channelScore(ctx: TickContext, itemId: EntityId): number {
  const item = ctx.world.entities.get(itemId, C.Item);
  const row = item && ctx.registry.table<ItemDefRow>('items').byIndex(item.type);
  const weapon = row ? ctx.registry.table<WeaponDefRow>('weapons').byId(row.id) : undefined;
  if (item === undefined || weapon === undefined || !isChannelRow(weapon)) return -1;
  // 25 § Channels: nor one set with a stone only the hall's foes may use (`spells.wielder`).
  const cs = spellOfItem(ctx.world.entities, ctx.registry, itemId);
  if (cs === undefined || cs.spell.wielder === 'hostile') return -1;
  // § Bearing an artifact: a borne channel is held whatever its quirk; the look takes none that has one.
  const art = item.art?.bearerId === undefined ? artClaim(ctx.registry, item) : 0;
  return art === null ? -1 : channelPower(ctx.registry, weapon, item.material, item.quality) + art;
}

/**
 * 25 § Channels: a member with `runecraft` 1 or more claims the available channel with the highest
 * power, whatever the squad prefers. Returns whether the member now holds a channel. A member with
 * no `runecraft` never claims one.
 */
function runecasterClaimsChannel(
  ctx: TickContext,
  squad: Squad,
  soldierId: EntityId,
  equip: { weapon: EntityId },
  shelf: () => KitShelf,
  allowed: (itemId: EntityId) => boolean,
): boolean {
  const entities = ctx.world.entities;
  const runecraft = ctx.registry.table('skills').index('runecraft');
  const level = runecraft < 0 ? 0 : entities.get(soldierId, C.Skills)?.level[runecraft] ?? 0;
  if (level < 1) return false;
  const held = equip.weapon !== 0 && entities.alive(equip.weapon) ? channelScore(ctx, equip.weapon) : -1;
  let best = equip.weapon;
  let bestScore = held;
  for (const r of shelf().channels()) {
    if (r.score <= bestScore) break;
    if (!isAvailableItem(entities, r.id) || !canWieldWeapon(ctx, soldierId, r.id) || !allowed(r.id)) continue;
    bestScore = r.score;
    best = r.id;
  }
  if (bestScore < 0) return false;
  if (best !== equip.weapon) {
    if (equip.weapon !== 0 && entities.alive(equip.weapon)) dropItemAtBarracks(ctx, equip.weapon, squad.barracksZoneId, soldierId);
    claimKit(ctx, best, soldierId);
    equip.weapon = best;
  }
  return true;
}

/** Whether an item is a launcher that shoots ammunition. */
function isLauncher(entities: EntityStore, registry: Registry, itemId: EntityId): boolean {
  return itemId !== 0 && entities.alive(itemId) && ammoOf(entities, registry, itemId) !== undefined;
}

/** A soldier's weapon goes back to stock, and with it what it shot, unless the next one (`ammo`) shoots the same. */
function putDownWeapon(ctx: TickContext, squad: Squad, soldierId: EntityId, equip: Equipment, ammo: string | undefined, pool: () => readonly EntityId[]): void {
  const { entities } = ctx.world;
  const old = ammoOf(entities, ctx.registry, equip.weapon);
  if (old !== undefined && old !== ammo) {
    const type = ctx.registry.table('items').index(old);
    for (const itemId of pool()) {
      const item = entities.get(itemId, C.Item);
      if (item?.type === type && item.carriedBy === soldierId && item.ownerId === soldierId) dropItemAtBarracks(ctx, itemId, squad.barracksZoneId, soldierId);
    }
  }
  dropItemAtBarracks(ctx, equip.weapon, squad.barracksZoneId, soldierId);
  equip.weapon = 0;
}

/** Whether a soldier of a squad that does not shoot has no real weapon in hand and could hold one. */
function lacksBlade(ctx: TickContext, id: EntityId): boolean {
  const { entities } = ctx.world;
  const weapon = entities.get(id, C.Equipment)?.weapon ?? 0;
  return entities.alive(id) && !entities.has(id, C.Away) && (weapon === 0 || !entities.alive(weapon) || holdsTrainingWeapon(entities, ctx.registry, id)) && canWield(ctx, id, 1);
}

/** § Equipment, who shoots: whether more real blades lie free than the soldiers of the squads that do not shoot lack. */
function bladesToSpare(ctx: TickContext, kit: KitShelf): boolean {
  const { entities } = ctx.world;
  let lacked = 0;
  for (const squadId of entities.with(C.Squad)) {
    const squad = entities.get(squadId, C.Squad);
    if (squad?.equipment.ranged === false) lacked += squad.members.filter((id) => lacksBlade(ctx, id)).length;
  }
  return kit.weapons('any', false, false, '').filter((r) => isAvailableItem(entities, r.id) && !kit.neededTool(r.id, false)).length > lacked;
}

/** § Equipment, who shoots: a shooter with a blade and no launcher puts it down for a member of this squad who has none; not with a foe in hand. */
function bladesFromShooters(ctx: TickContext, squad: Squad): void {
  const { entities } = ctx.world;
  if (squad.equipment.ranged) return;
  for (const id of squad.members) {
    if (!lacksBlade(ctx, id)) continue;
    for (const squadId of entities.with(C.Squad)) {
      const shooters = entities.get(squadId, C.Squad);
      const from = shooters?.equipment.ranged !== true ? undefined : shooters.members.find((m) => {
        const weapon = entities.get(m, C.Equipment)?.weapon ?? 0;
        return weapon !== 0 && scoreWeapon(ctx.registry, entities, weapon, 'any', false, false) >= 0 && !borne(entities, weapon, m) && (entities.get(m, C.Soldier)?.targetId ?? 0) === 0 &&
          entities.alive(m) && !entities.has(m, C.Away) && canWieldWeapon(ctx, id, weapon);
      });
      const equip = from === undefined ? undefined : entities.get(from, C.Equipment);
      if (shooters === undefined || from === undefined || equip === undefined) continue;
      putDownWeapon(ctx, shooters, from, equip, undefined, () => []);
      lookAtKit(ctx, squad, id);
      break;
    }
  }
}

/**
 * § Equipment, who shoots: the order in which a squad's members look at the kit. In one that shoots and has fewer launchers, held and
 * free, than members, the best shots look first, those alike in the squad's order; and one who holds a launcher that a better shot has
 * none of puts it down for him, unless either has a foe in hand.
 */
function kitOrder(ctx: TickContext, squad: Squad, pool: KitPool): readonly EntityId[] {
  const { registry, world: { entities } } = ctx;
  if (!squad.equipment.ranged || squad.members.length < 2) return squad.members;
  const weaponOfMember = (id: EntityId): EntityId => entities.get(id, C.Equipment)?.weapon ?? 0;
  const holders = squad.members.filter((id) => isLauncher(entities, registry, weaponOfMember(id)));
  const items = registry.table<ItemDefRow>('items');
  const free = registry.table<WeaponDefRow>('weapons').rows.flatMap((row) => (row?.launcher?.ammo === undefined || !items.has(row.id) ? [] : kitOfType(entities, pool, items.index(row.id))))
    .filter((id) => isAvailableItem(entities, id) && scoreWeapon(registry, entities, id, 'any', true) >= 0);
  if (holders.length + free.length >= squad.members.length || holders.length + free.length === 0) return squad.members;
  const skillOf = (launcher: EntityId): string => {
    const row = items.byIndex(entities.get(launcher, C.Item)?.type ?? 0);
    return (row === undefined ? undefined : registry.table<WeaponDefRow>('weapons').byId(row.id)?.skill) ?? '';
  };
  const skills = [...new Set([...holders.map(weaponOfMember), ...free].map(skillOf))];
  const shot = new Map(squad.members.map((id) => [id, Math.max(...skills.map((skill) => getSkill(entities, registry, id, skill)))]));
  const order = [...squad.members].sort((a, b) => (shot.get(b) ?? 0) - (shot.get(a) ?? 0));
  const stays = (id: EntityId): boolean => (entities.get(id, C.Soldier)?.targetId ?? 0) !== 0 || entities.has(id, C.Away) || !entities.alive(id);
  const wants = order.filter((id) => !holders.includes(id) && !stays(id) && canWield(ctx, id, 2) && !borne(entities, weaponOfMember(id), id) && channelScore(ctx, weaponOfMember(id)) < 0);
  for (const id of wants.slice(free.length)) {
    const skill = (holder: EntityId, who: EntityId): number => getSkill(entities, registry, who, skillOf(weaponOfMember(holder)));
    const from = holders.filter((h) => !stays(h) && isLauncher(entities, registry, weaponOfMember(h)) && !borne(entities, weaponOfMember(h), h) && skill(h, h) < skill(h, id))
      .sort((a, b) => skill(a, a) - skill(b, b))[0];
    const equip = from === undefined ? undefined : entities.get(from, C.Equipment);
    if (from !== undefined && equip !== undefined) putDownWeapon(ctx, squad, from, equip, undefined, () => pool.items);
  }
  return order;
}

/**
 * Re-equip all members of a squad.
 */
export function reequipSquad(ctx: TickContext, squadId: EntityId, pooled?: KitPool): void {
  const squad = ctx.world.entities.get(squadId, C.Squad);
  if (!squad) return;
  let pool = kitPool(ctx, pooled);
  for (const m of kitOrder(ctx, squad, pool)) {
    lookAtKit(ctx, squad, m, pool);
    pool = kitPool(ctx, pool);
  }
  bladesFromShooters(ctx, squad);
  shareAmmunition(ctx, squad, pool);
}

/**
 * Re-equip all squads in the fortress.
 */
export function reequipAllSquads(ctx: TickContext): void {
  let pool: KitPool | undefined;
  for (const squadId of ctx.world.entities.with(C.Squad)) {
    pool = kitPool(ctx, pool);
    reequipSquad(ctx, squadId, pool);
  }
}

/**
 * § Equipment, his own weapon: whether a master of the class may take the pick or the axe though a worker lacks one: another
 * lies free, or one of them has one, so that the work goes on.
 */
function sparesTool(ctx: TickContext, own: string, itemId: EntityId, soldierId: EntityId): boolean {
  const row = ctx.registry.table<ItemDefRow>('items').byIndex(ctx.world.entities.get(itemId, C.Item)?.type ?? 0);
  if (row === undefined || ctx.registry.table<WeaponDefRow>('weapons').byId(row.id)?.weaponClass !== own) return false;
  return ctx.readers.of<ItemsReader>('13').available(row.id) > 1 || workersOfTool(ctx, row.category).some((id) => id !== soldierId && holdsToolOf(ctx.readers, ctx.registry, id, row.category));
}

/** A weapon's class; '' for what is no weapon. */
function weaponClassOf(entities: EntityStore, registry: Registry, itemId: EntityId): string {
  const row = registry.table<ItemDefRow>('items').byIndex(entities.get(itemId, C.Item)?.type ?? 0);
  return row === undefined ? '' : registry.table<WeaponDefRow>('weapons').byId(row.id)?.weaponClass ?? '';
}

/** The hands a weapon takes; 0 for item 0 and for what is no weapon. */
function weaponHands(entities: EntityStore, registry: Registry, itemId: EntityId): number {
  const item = itemId === 0 ? undefined : entities.get(itemId, C.Item);
  const row = item === undefined ? undefined : registry.table<ItemDefRow>('items').byIndex(item.type);
  return row === undefined ? 0 : registry.table<WeaponDefRow>('weapons').byId(row.id)?.hands ?? 0;
}

/** What a dwarf that left its squad keeps of the kit for now: `all`, in danger; `worn`, its armor, a patient in its bed; `none`. */
export type KitKept = 'all' | 'worn' | 'none';

/**
 * § Equipment, the kit handed in (T-1515, T-1533): what a dwarf that leaves its squad now keeps for a while. All of it
 * while it holds a target or flees, as a patient not in its bed, and under an alert anywhere but behind the locks; its
 * armor as a patient in its bed; else nothing.
 */
export function kitKept(readers: ReaderSetLike, alert: Alert, id: EntityId, target: EntityId): KitKept {
  const { entities, map } = readers;
  const pos = entities.get(id, C.Position);
  if (target !== 0 || pos === undefined || entities.get(id, C.Brain)?.behavior === 'flee') return 'all';
  const at = map.index(pos.x, pos.y, pos.z);
  const patient = entities.get(id, C.Patient);
  if (patient !== undefined) {
    const bed = patient.bedId !== 0 && readers.has('14') ? readers.of<BuildingsReader>('14').get(patient.bedId) : undefined;
    return bed?.origin === at ? 'worn' : 'all';
  }
  return alert === 'calm' || behindLocks(readers, at) ? 'none' : 'all';
}

/**
 * § Equipment: whether a tile lies indoors behind the locks: it is not `outdoor` and in no hostile shooter's line of
 * fire, and the steps of a dwarf from it, through every door that is not locked, come to no `outdoor` tile and no
 * hostile that is not hidden or caged within `KIT_LOCKS_NODE_LIMIT` tiles. More tiles than that are not looked over: not shut.
 */
function behindLocks(readers: ReaderSetLike, from: TileIndex): boolean {
  const { entities, map } = readers;
  if (readers.has('19') && readers.of<{ underFire?(tile: TileIndex): boolean }>('19').underFire?.(from) === true) return false;
  const foes = new Set<TileIndex>();
  for (const foe of entities.with(C.Hostile)) {
    const p = entities.get(foe, C.Position);
    if (p !== undefined && entities.get(foe, C.Hostile)?.stealthed !== true && entities.get(foe, C.Hostile)?.quiet !== true && (entities.get(foe, C.Creature)?.cagedIn ?? 0) === 0) foes.add(map.index(p.x, p.y, p.z));
  }
  const steps = readers.pathing.searchEdges('walker', { faction: 'fortress' });
  const seen = new Set<TileIndex>([from]);
  const queue = [from];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const at = queue[cursor] as TileIndex;
    if (cursor >= KIT_LOCKS_NODE_LIMIT || map.isOutdoor(at) || foes.has(at)) return false;
    steps(at, (to) => {
      if (seen.has(to)) return;
      seen.add(to);
      queue.push(to);
    });
  }
  return true;
}

/**
 * § Equipment, the kit handed in: a dwarf that left its squad puts its weapon, shield, armor, quiver,
 * ammunition, vials and draughts down on its own tile, free stock again. It keeps its clothes, the tool
 * it works with, a pick or axe it wields when it has that tool's labor enabled, and an artifact it bears by order.
 * What `kitKept` says it keeps for now stays with it: true when that is nothing. `put`, when given, takes what was put down.
 */
export function handInKit(ctx: TickContext, id: EntityId, target: EntityId, put?: EntityId[]): boolean {
  const entities = ctx.world.entities;
  const items = ctx.world.services.items;
  const equip = entities.get(id, C.Equipment);
  const pos = entities.get(id, C.Position);
  if (equip === undefined || pos === undefined || items === null) return true;
  const keeps = kitKept(ctx.readers, ctx.world.fortress.alert, id, target);
  if (keeps === 'all') return false;
  const table = ctx.registry.table<ItemDefRow>('items');
  const tool = entities.get(id, C.Worker)?.toolId ?? 0;
  const worksWith = (itemId: EntityId): boolean => {
    // § Bearing an artifact: what it bears by order stays with it out of a squad as in one.
    if (itemId === tool || borne(entities, itemId, id)) return true;
    const labor = laborOfTool(table.byIndex(entities.get(itemId, C.Item)?.type ?? 0)?.category);
    return labor !== null && ctx.readers.has('11') && ctx.readers.of<JobsReader>('11').workersWithLabor(labor).includes(id);
  };
  const kit = new Set<EntityId>([equip.weapon, equip.shield, ...(keeps === 'worn' ? [] : Object.values(equip.armor)), equip.quiver]);
  const worn = keeps === 'worn' ? Object.values(equip.armor) : [];
  // Ammunition, vials and draughts are carried in no slot; a claim made them the soldier's own (a hauler's load is not).
  const types = kitTypes(ctx.registry);
  const clothes = Object.values(equip.clothing);
  for (const itemId of ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').carriedItems(id) : []) {
    const item = entities.get(itemId, C.Item);
    if (item !== undefined && item.ownerId === id && types[item.type] === true && !clothes.includes(itemId) && !worn.includes(itemId)) kit.add(itemId);
  }
  const tile = ctx.world.map.index(pos.x, pos.y, pos.z);
  for (const itemId of [...kit].sort((a, b) => a - b)) {
    if (itemId === 0 || !entities.alive(itemId) || worksWith(itemId)) continue;
    items.setOwner(itemId, 0);
    items.dropAt(itemId, tile);
    put?.push(itemId);
  }
  return keeps === 'none';
}

const slotTypeIds = new WeakMap<Registry, ReadonlySet<string>>();

/** The item types that some slot of an `Equipment` can name: kit, clothes, and tools (a crutch, an immigrant's pick). */
function slotTypes(registry: Registry): ReadonlySet<string> {
  let ids = slotTypeIds.get(registry);
  if (ids === undefined) {
    const kit = kitTypes(registry);
    ids = new Set(registry.table<ItemDefRow>('items').rows.flatMap((row, index) =>
      row !== undefined && (kit[index] === true || /^(clothing|tool)\//u.test(row.category)) ? [row.id] : []));
    slotTypeIds.set(registry, ids);
  }
  return ids;
}

/**
 * Item destruction clears references before another tick or a save can observe stale gear. Nobody is looked at for an
 * item that no slot can hold, nor for one that is not `named` ({@link itemsNamedByEquipment}): a caravan leaves with
 * hundreds of them in one tick.
 */
export function clearDestroyedEquipment(entities: EntityStore, registry: Registry, itemId: EntityId, typeId: string | undefined, named?: () => ReadonlySet<EntityId>): void {
  if ((typeId === undefined || slotTypes(registry).has(typeId)) && named?.().has(itemId) !== false) clearEquipmentNaming(entities, itemId);
}

/** Every item that a slot of some creature's equipment names. */
export function itemsNamedByEquipment(entities: EntityStore): ReadonlySet<EntityId> {
  const named = new Set<EntityId>();
  for (const id of entities.with(C.Equipment)) {
    const equip = entities.get(id, C.Equipment);
    if (equip === undefined) continue;
    for (const itemId of [equip.weapon, equip.shield, equip.quiver, ...Object.values(equip.armor), ...Object.values(equip.clothing)]) named.add(itemId);
  }
  return named;
}

/**
 * § Equipment, worn gear is carried by its wearer: on load, a slot an older save left naming an item
 * that lies on the ground, sits in a container or is carried by another creature is emptied.
 */
export function clearGearNotHeld(entities: EntityStore): void {
  for (const id of entities.with(C.Equipment)) {
    const equip = entities.get(id, C.Equipment);
    if (equip === undefined) continue;
    const gone = (itemId: EntityId): boolean => {
      const item = itemId === 0 ? undefined : entities.get(itemId, C.Item);
      return item !== undefined && (entities.has(itemId, C.Position) || item.containerId !== 0 || (item.carriedBy !== 0 && item.carriedBy !== id));
    };
    if (gone(equip.weapon)) equip.weapon = 0;
    if (gone(equip.shield)) equip.shield = 0;
    if (gone(equip.quiver)) equip.quiver = 0;
    for (const slot of ['head', 'body', 'arms', 'legs', 'feet'] as const) if (gone(equip.armor[slot])) equip.armor[slot] = 0;
    for (const slot of ['body', 'legs', 'feet', 'over'] as const) if (gone(equip.clothing[slot])) equip.clothing[slot] = 0;
  }
}

/** Clears every equipment slot, of every creature, that names the item. */
function clearEquipmentNaming(entities: EntityStore, itemId: EntityId): void {
  for (const id of entities.with(C.Equipment)) {
    const equip = entities.get(id, C.Equipment);
    if (equip === undefined) continue;
    if (equip.weapon === itemId) equip.weapon = 0;
    if (equip.shield === itemId) equip.shield = 0;
    if (equip.quiver === itemId) equip.quiver = 0;
    for (const slot of ['head', 'body', 'arms', 'legs', 'feet'] as const) {
      if (equip.armor[slot] === itemId) equip.armor[slot] = 0;
    }
    for (const slot of ['body', 'legs', 'feet', 'over'] as const) {
      if (equip.clothing[slot] === itemId) equip.clothing[slot] = 0;
    }
  }
}
