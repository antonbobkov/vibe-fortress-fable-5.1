/**
 * The row types of `03-content/artifacts.md`, the item classes its rows name, and the loader's
 * checks on them. What a row does is a list of effects, read by kind and never by the row's id.
 */

import type { ValidationIssue } from './schema';

export const ITEM_CLASSES = ['melee', 'edged', 'two_handed', 'training', 'launcher', 'armor', 'helm', 'body', 'limbs', 'metal_armor',
  'shield', 'worn', 'pick', 'axe', 'crutch', 'wand', 'staff', 'circlet', 'robe', 'any', 'furniture', 'statue', 'seating'] as const;
export type ItemClass = (typeof ITEM_CLASSES)[number];

/** How an artifact came to be (`13` § Artifacts). */
export const ARTIFACT_ROADS = ['vault', 'trader', 'captain', 'inspired'] as const;
export type ArtifactRoad = (typeof ARTIFACT_ROADS)[number];

/** Every effect kind a trait or a quirk may name; `25` § Enchantments in combat says where each is read. */
export const ARTIFACT_EFFECT_KINDS = ['damage_percent', 'vs_kind_percent', 'size_delta', 'bleed_dealt_percent', 'bleed_taken_percent',
  'armor', 'block_missile', 'morale_kill_percent', 'train_xp_percent', 'need_percent', 'range', 'tool_percent', 'crutch_speed', 'rune_max',
  'spell_cost', 'power_percent', 'cast_mishap', 'thought_block', 'part_weight', 'aura', 'value_per_kill_percent', 'rune_free', 'dig_reveal',
  'fell_bonus_logs', 'spell_reach_percent', 'melee_as', 'hidden_alert', 'light', 'pierce_through', 'stand_on', 'dig_bonus_drop',
  'cast_on_blood', 'second_stone', 'sole_artifact', 'first_touch_wound', 'bearer_thought', 'thought_percent', 'no_trade', 'min_skill',
  'lightning_weight', 'room_value_percent', 'admired_days', 'user_thought'] as const;
export type ArtifactEffectKind = (typeof ARTIFACT_EFFECT_KINDS)[number];

/** One effect of a trait or a quirk: its kind, its number, and the settings that kind reads. */
export interface ArtifactEffect {
  readonly kind: ArtifactEffectKind;
  readonly value: number;
  /** `part_weight`: the tag of the parts it weighs. */
  readonly part?: string;
  /** `aura`: what it gives. */
  readonly effect?: string;
  /** `aura`: tiles. */
  readonly radius?: number;
  /** `need_percent`: the need. */
  readonly need?: string;
  /** `value_per_kill_percent`: the most it adds. */
  readonly cap?: number;
  /** `dig_reveal`: the tile classes shown. */
  readonly classes?: readonly string[];
  /** `dig_bonus_drop`: what drops; `melee_as`: the weapon it strikes as. */
  readonly item?: string;
  /** `thought_block`, `thought_percent`, `bearer_thought`, `user_thought`: the thoughts. */
  readonly thoughts?: readonly string[];
}

/** What an inspired design asks for beside its stuff (`10` § Inspiration). */
export interface ArtifactHeart { readonly item: string; readonly material?: string; readonly count: number }

export interface ItemTraitDef {
  readonly id: string;
  readonly name: string;
  readonly points: number;
  readonly on: readonly ItemClass[];
  readonly effects: readonly ArtifactEffect[];
  /** The sentence the item view prints; `{kind}` is the killer kind's phrase. */
  readonly line: string;
  /** An item carries one row of a group. */
  readonly group?: string;
  /** It costs its bearer something, so it is borne only by order. */
  readonly price?: true;
  readonly roads: readonly ArtifactRoad[];
  readonly heart?: ArtifactHeart;
  /** The quirk it never stands beside. */
  readonly apart?: string;
  /** 0: listed and not built. */
  readonly wave: number;
}

export interface KillerKindDef {
  readonly id: string;
  /** The trait's name is this and "-killer". */
  readonly stem: string;
  readonly points: number;
  /** A creature is of the kind when it passes every test named. */
  readonly test: { readonly species?: readonly string[]; readonly faction?: string; readonly minSize?: number };
  readonly phrase: string;
  readonly roads: readonly ArtifactRoad[];
  readonly heart?: ArtifactHeart;
  readonly wave: number;
}

export interface ItemQuirkDef {
  readonly id: string;
  readonly name: string;
  /** Negative: given back to the budget. */
  readonly points: number;
  readonly on: readonly ItemClass[];
  /** Fits only an item of metal. */
  readonly metal?: true;
  readonly effects: readonly ArtifactEffect[];
  readonly line: string;
  readonly roads: readonly ArtifactRoad[];
  readonly wave: number;
}

/** What a source hands the generator (§ Sources). A type or a material listed n times is n times as likely. */
export interface ArtifactSourceDef {
  readonly id: string;
  readonly road: ArtifactRoad;
  readonly budget: number;
  /** One more draw of 0 … this on top of the budget. */
  readonly roll?: number;
  readonly quirkPermille?: number;
  /** Quality tiers, one draw. */
  readonly quality: readonly number[];
  readonly types: readonly string[];
  /** Material ids, and the word `lesser`: one more draw among {@link lesser}. */
  readonly materials: readonly string[];
  readonly lesser?: readonly string[];
}

/** The word of a materials list that stands for one more draw among the source's lesser metals. */
export const LESSER = 'lesser';

// ---------- the item classes ----------

export interface ClassItemRow { readonly id: string; readonly category: string; readonly materials: string | readonly string[] }
export interface ClassWeaponRow {
  readonly id: string; readonly weaponClass: string; readonly damageType: string | null; readonly damage: number; readonly hands: number;
  readonly bars: number; readonly training?: boolean; readonly launcher?: { readonly ammo?: string };
}
export interface ClassArmorRow {
  readonly id: string; readonly armorSlot: string; readonly layer: string; readonly armor: number;
  readonly rune?: { readonly regenPercent?: number };
}

const OWN_CLASS: ReadonlySet<string> = new Set(['pick', 'axe', 'crutch', 'wand', 'staff', 'circlet']);

/** The classes an item type is in (§ Item classes), each a test on its rows; empty for one that cannot be an artifact. */
export function itemClassesOf(item: ClassItemRow, weapon: ClassWeaponRow | undefined, armor: ClassArmorRow | undefined): ReadonlySet<ItemClass> {
  const out = new Set<ItemClass>();
  if (weapon !== undefined) {
    if (weapon.training === true) out.add('training');
    else if (weapon.launcher !== undefined) {
      if (weapon.launcher.ammo !== undefined) out.add('launcher');
    } else if (weapon.damage > 0 && weapon.bars > 0 && weapon.weaponClass !== 'pick') {
      out.add('melee');
      if (weapon.damageType === 'edge' || weapon.damageType === 'pierce') out.add('edged');
      if (weapon.hands === 2) out.add('two_handed');
    }
  }
  if (armor !== undefined) {
    if (armor.armorSlot === 'shield') out.add('shield');
    else if (armor.rune?.regenPercent !== undefined) out.add('robe').add('worn');
    else if (armor.rune === undefined && armor.armor > 0) {
      out.add('armor').add('worn');
      if (armor.armorSlot === 'head') out.add('helm');
      if (armor.armorSlot === 'body') out.add('body');
      if (armor.armorSlot === 'arms' || armor.armorSlot === 'legs') out.add('limbs');
      if (armor.layer === 'mail' || armor.layer === 'plate') out.add('metal_armor');
    }
  } else if (item.category.startsWith('clothing/')) out.add('worn');
  if (OWN_CLASS.has(item.id)) out.add(item.id as ItemClass);
  if (out.size > 0) out.add('any');
  // Furniture that stands in a room and is borne by nobody: no `any`, whose rows speak of a bearer.
  if (item.id === 'statue') out.add('furniture').add('statue');
  if (item.id === 'table' || item.id === 'chair') out.add('furniture').add('seating');
  return out;
}

/** Whether an artifact of the type may be made of a material of this class: the row's own classes, and cloth for clothing of any material. */
export function takesMaterialClass(item: ClassItemRow, materialClass: string): boolean {
  if (item.materials === 'any') return materialClass === 'cloth';
  return item.materials.includes(materialClass);
}

// ---------- the loader's checks ----------

/** The checks on the artifact tables beyond their fields: costs, groups, and that every source can draw something of each type it names. */
export function artifactIssues(data: Readonly<Record<string, unknown>>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const traits = (data['itemTraits'] ?? []) as ItemTraitDef[];
  const kinds = (data['killerKinds'] ?? []) as KillerKindDef[];
  const quirks = (data['itemQuirks'] ?? []) as ItemQuirkDef[];
  const sources = (data['artifactSources'] ?? []) as ArtifactSourceDef[];
  const add = (table: string, row: string, field: string, message: string): void => { issues.push({ table, row, field, message }); };
  for (const [table, rows] of [['itemTraits', traits], ['itemQuirks', quirks]] as const) for (const row of rows) {
    if (new Set(row.effects.map((e) => e.kind)).size < row.effects.length) add(table, row.id, 'effects', 'two effects of one kind');
    if (row.wave === 0 && row.roads.length > 0) add(table, row.id, 'roads', 'a row of wave 0 is on no road');
  }
  for (const row of [...traits, ...kinds]) if (row.points < 1 || row.points > 4) add('stem' in row ? 'killerKinds' : 'itemTraits', row.id, 'points', 'a trait costs 1 to 4');
  for (const row of quirks) if (row.points > -1 || row.points < -2) add('itemQuirks', row.id, 'points', 'a quirk gives back 1 or 2');
  if (traits.filter((t) => t.effects.some((e) => e.kind === 'vs_kind_percent')).length !== 1) add('itemTraits', '-', 'effects', 'one row, and only one, is the killer (vs_kind_percent)');
  for (const row of kinds) if (Object.keys(row.test).length === 0) add('killerKinds', row.id, 'test', 'a kind names a test');

  const itemRows = (data['items'] ?? []) as ClassItemRow[];
  const items = new Map(itemRows.map((r) => [r.id, r]));
  const weapons = new Map(((data['weapons'] ?? []) as ClassWeaponRow[]).map((r) => [r.id, r]));
  const armor = new Map(((data['armor'] ?? []) as ClassArmorRow[]).map((r) => [r.id, r]));
  const classes = new Map(((data['materials'] ?? []) as { id: string; class: string }[]).map((r) => [r.id, r.class]));
  const held = new Set<string>();
  for (const item of itemRows) for (const c of itemClassesOf(item, weapons.get(item.id), armor.get(item.id))) held.add(c);
  for (const c of ITEM_CLASSES) if (!held.has(c)) add('itemTraits', '-', 'on', `no item type is in the class "${c}"`);
  const seen = new Set<string>();
  for (const s of sources) {
    if (seen.has(s.id)) add('artifactSources', s.id, 'id', 'duplicate id');
    seen.add(s.id);
    if (s.materials.includes(LESSER) && (s.lesser ?? []).length === 0) add('artifactSources', s.id, 'lesser', 'no lesser metals');
    const materials = [...s.materials.filter((m) => m !== LESSER), ...(s.lesser ?? [])];
    for (const m of materials) if (!classes.has(m)) add('artifactSources', s.id, 'materials', `"${m}" is not an id in materials`);
    for (const type of new Set(s.types)) {
      const item = items.get(type);
      if (item === undefined) { add('artifactSources', s.id, 'types', `"${type}" is not an id in items`); continue; }
      const on = itemClassesOf(item, weapons.get(type), armor.get(type));
      if (!traits.some((t) => t.roads.includes(s.road) && t.on.some((c) => on.has(c)))) add('artifactSources', s.id, 'types', `no trait of the road "${s.road}" fits "${type}"`);
      if (!materials.some((m) => takesMaterialClass(item, classes.get(m) ?? ''))) add('artifactSources', s.id, 'materials', `none is a material of "${type}"`);
    }
  }
  return issues;
}
