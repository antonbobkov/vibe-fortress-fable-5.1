/**
 * The creature inspector's dwarf sections (`ui-screens/fortress-screen.md` § Inspection panel; 10
 * § Registrations, `creature › dwarf`): the identity line, the needs as bars, the skill bars, what
 * the creature holds and wears, its relations and its titles. The look panel draws them in the
 * wireframe's order. In graphics mode {@link CreatureGraphics} adds the view's pictures: the
 * portrait, the bars, the mood gauge, the hint card and the gear icons (any creature's view).
 */

import { glyphOfCreature } from '@core/species-flags';
import { C } from '@core/components';
import { MOOD_MAX, NEED_MAX, SKILL_MAX_LEVEL } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { shieldOf } from '@systems/combat/melee';
import { CRITICAL, cumulativeXp, NEED_NAMES, WANT, xpToNext, type DwarvesReader, type NeedName } from '@systems/dwarves';
import { bodyPartNames } from '@systems/health';
import type { ItemsReader } from '@systems/items';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import type { BarTone, BodyPartHealth } from '../ui-marks';
import { creatureNameOf } from '../creature-name';
import { label } from '../widgets/label';
import { NEED_BAR_CELLS, SKILL_BAR_CELLS, TITLE_IDS } from '../constants';
import { bar, barCells } from '../widgets/bar';
import { gearName, heldWeapon, weaponRowOf } from './gear';
import { joinSpans, spansText, stringSpans, type LookTarget, type Span } from './look-links';
import { itemName, listText, wrapHang } from '../messages';
import { professionOf } from './units';
import { markPortrait } from '../graphical/portraits';

const FULL = '▓';
const EMPTY = '░';

function meter(filled: number, cells: number): string {
  return `${FULL.repeat(filled)}${EMPTY.repeat(cells - filled)}`;
}

/** Whether a creature is one of the fortress's dwarves (10's list). */
export function isDwarf(readers: ReaderSet, id: EntityId): boolean {
  return readers.has('10') && readers.of<DwarvesReader>('10').list().includes(id);
}

/**
 * "Miner · adult", "Peasant · child", the squad of a soldier, "Miner · adult · The Hearthguard", and
 * the titles of a title holder after it, "Miner · adult · Gate Guard · Thane" (10 § Titles).
 */
export function identityLine(readers: ReaderSet, registry: Registry, strings: Strings, id: EntityId): string {
  const profession = professionOf({ readers, registry, strings }, id);
  const age = strings.get(readers.of<DwarvesReader>('10').isChild(id) ? 'ui.look.dwarf.child' : 'ui.look.dwarf.adult');
  const squad = readers.has('16') ? readers.of<CombatReader>('16').squadOf(id) : undefined;
  const identity = squad === undefined
    ? strings.get('ui.look.dwarf.identity', { profession, age })
    : strings.get('ui.look.dwarf.identity_squad', { profession, age, squad: squad.name });
  const titles = titleNames(readers, strings, id);
  return titles === null ? identity : strings.get('ui.look.dwarf.identity_titled', { identity, titles });
}

/** One need as the inspector draws it, and how pressing it is: 0 below its want, 1 at it, 2 at its critical threshold. */
export interface NeedCell {
  readonly text: string;
  readonly level: 0 | 1 | 2;
  /** The need's value as written, 0 to `NEED_MAX`. */
  readonly value: number;
}

/** Cells a need takes: its name padded to the longest, a space, the bar, a space and three digits. */
export function needCellWidth(strings: Strings): number {
  return Math.max(...NEED_NAMES.map((n) => Array.from(strings.get(`ui.look.dwarf.need.${n}`)).length)) + NEED_BAR_CELLS + 5;
}

/** The seven needs in 10's order: "hunger  ▓▓░░  42" (0 is satisfied, `NEED_MAX` the worst). */
export function needCells(readers: ReaderSet, strings: Strings, id: EntityId): NeedCell[] {
  const dwarves = readers.of<DwarvesReader>('10');
  const pad = needCellWidth(strings) - NEED_BAR_CELLS - 5;
  return NEED_NAMES.map((need: NeedName) => {
    const value = Math.round(dwarves.need(id, need));
    const critical = CRITICAL[need];
    const level = critical !== undefined && value >= critical ? 2 : value >= WANT[need] ? 1 : 0;
    const name = strings.get(`ui.look.dwarf.need.${need}`).padEnd(pad);
    return { text: `${name} ${meter(barCells(value, NEED_MAX, NEED_BAR_CELLS), NEED_BAR_CELLS)} ${String(value).padStart(3)}`, level, value };
  });
}

/** The progress to a skill's next level as a bar: full at `SKILL_MAX_LEVEL`. */
export function skillBar(readers: ReaderSet, registry: Registry, id: EntityId, skillId: string): string {
  const { value, max } = skillProgress(readers, registry, id, skillId);
  return meter(barCells(value, max, SKILL_BAR_CELLS), SKILL_BAR_CELLS);
}

/** The experience a skill has toward its next level, of what that level takes; 1 of 1 at `SKILL_MAX_LEVEL`. */
export function skillProgress(readers: ReaderSet, registry: Registry, id: EntityId, skillId: string): { value: number; max: number } {
  const index = registry.table('skills').index(skillId);
  const skills = readers.entities.get(id, C.Skills);
  const level = index < 0 ? 0 : skills?.level[index] ?? 0;
  if (level >= SKILL_MAX_LEVEL) return { value: 1, max: 1 };
  const xp = index < 0 ? 0 : skills?.xp[index] ?? 0;
  return { value: xp - cumulativeXp(level), max: xpToNext(level) };
}

/** 10's seven attributes in the order of § Concepts. */
const ATTRIBUTES = ['str', 'agi', 'tou', 'end', 'wil', 'wit', 'cha'] as const;

/**
 * The attributes, as many to a row as fit `width`: "Str 61 Agi 48 Tou 55 End 50 Wil 47", "Wit 52
 * Cha 49" (10 § Attributes).
 */
export function attributeRows(readers: ReaderSet, strings: Strings, id: EntityId, width: number): string[] {
  const dwarves = readers.of<DwarvesReader>('10');
  const cells = ATTRIBUTES.map((attr) => strings.get('ui.look.dwarf.attribute', { name: strings.get(`ui.look.dwarf.attr.${attr}`), value: Math.round(dwarves.attribute(id, attr)) }));
  const rows: string[] = [];
  for (const cell of cells) {
    const last = rows[rows.length - 1];
    if (last !== undefined && Array.from(last).length + 1 + Array.from(cell).length <= width) rows[rows.length - 1] = `${last} ${cell}`;
    else rows.push(cell);
  }
  return rows;
}

/** "Personality Stoic, Gregarious, Brave": the dwarf's three traits by name (10 § Concepts); null without a `Personality`. */
export function personalityText(readers: ReaderSet, registry: Registry, strings: Strings, id: EntityId): string | null {
  const personality = readers.entities.get(id, C.Personality);
  if (personality === undefined) return null;
  const table = registry.table<{ id: string; name: string }>('personality');
  const names = personality.traits.map((trait) => table.byIndex(trait)?.name ?? '').filter((name) => name !== '');
  return names.length === 0 ? null : strings.get('ui.look.dwarf.personality', { traits: names.join(', ') });
}

/**
 * "Likes oak and great axes": the dwarf's likes (15 § Likes), a material by its name and an item type
 * by its plural; null with none (a dwarf of an older save).
 */
export function likesText(readers: ReaderSet, registry: Registry, strings: Strings, id: EntityId): string | null {
  const likes = readers.entities.get(id, C.Personality)?.likes ?? [];
  if (likes.length === 0 || !registry.hasTable('likes')) return null;
  const table = registry.table<{ id: string; material?: string; item?: string }>('likes');
  const materials = registry.table<{ id: string; name: string }>('materials');
  const names = likes.flatMap((index) => {
    const row = table.byIndex(index);
    if (row?.material !== undefined) return [materials.byId(row.material)?.name ?? row.material];
    if (row?.item !== undefined) return [itemName(registry, strings, row.item, 2)];
    return [];
  });
  return names.length === 0 ? null : strings.get('ui.look.dwarf.likes', { likes: listText(strings, names, 'and') });
}

/** "Productivity 85%": 10's `dwarves.productivity`, the mood, the wounds and tipsiness together. */
export function productivityText(readers: ReaderSet, strings: Strings, id: EntityId): string {
  return strings.get('ui.look.dwarf.productivity', { n: readers.of<DwarvesReader>('10').productivity(id) });
}

/**
 * The skills a creature that is not one of the fortress's dwarves has a use for, as Look lists them:
 * the fighting skills of its kit (16 § Equipment). The skill of each weapon it holds or carries (a
 * spare dagger, a hexer's wand: `runecraft`), `shield` with a shield, `armor_use` with armour, and
 * `dodge` with any of these. A creature with no weapon, shield or armour, a beast that fights with
 * its natural attacks, has none: 18 gives a raid's members a level in every combat skill, and a
 * rockgnaw wields no sword.
 */
export function kitSkills(readers: ReaderSet, registry: Registry, id: EntityId): Set<string> {
  const out = new Set<string>();
  const weapons = registry.table<{ id: string; skill: string }>('weapons');
  const types = registry.table<{ id: string }>('items');
  const weaponSkill = (item: EntityId): void => {
    const type = readers.entities.get(item, C.Item)?.type;
    const skill = type === undefined ? undefined : weapons.byId(types.byIndex(type)?.id ?? '')?.skill;
    if (skill !== undefined) out.add(skill);
  };
  const equip = readers.entities.get(id, C.Equipment);
  weaponSkill(heldWeapon(readers, registry, id));
  if (readers.has('13')) for (const item of readers.of<ItemsReader>('13').carriedItems(id)) weaponSkill(item);
  if (shieldOf(readers.entities, registry, id) !== 0) out.add('shield');
  if (equip !== undefined && Object.values(equip.armor).some((item) => item !== 0 && readers.entities.alive(item))) out.add('armor_use');
  if (out.size > 0) out.add('dodge');
  return out;
}

/**
 * What a creature holds (16 § Equipment): its weapon, the tool it works with, its shield, its armor
 * from head to feet, its quiver and the ammunition of its launcher. "Equipment iron spear, iron
 * helm"; "Equipment none" for a dwarf with nothing; null for another creature with nothing.
 */
export function equipmentText(readers: ReaderSet, registry: Registry, strings: Strings, id: EntityId, dwarf: boolean): string | null {
  const spans = equipmentSpans(readers, registry, strings, id, dwarf);
  return spans === null ? null : spansText(spans);
}

/** {@link equipmentText} with each item a link to its view (24 § Inspection). */
export function equipmentSpans(readers: ReaderSet, registry: Registry, strings: Strings, id: EntityId, dwarf: boolean): Span[] | null {
  const equip = readers.entities.get(id, C.Equipment);
  const held: EntityId[] = [];
  const add = (item: EntityId): void => {
    if (item !== 0 && readers.entities.alive(item) && !held.includes(item)) held.push(item);
  };
  add(heldWeapon(readers, registry, id));
  add(readers.entities.get(id, C.Worker)?.toolId ?? 0);
  if (equip !== undefined) {
    add(equip.shield);
    for (const slot of ['head', 'body', 'arms', 'legs', 'feet'] as const) add(equip.armor[slot]);
    add(equip.quiver);
    const ammo = equip.weapon === 0 ? undefined : weaponRowOf(readers, registry, equip.weapon)?.launcher?.ammo;
    if (ammo !== undefined && readers.has('13')) {
      const type = registry.table('items').index(ammo);
      for (const item of readers.of<ItemsReader>('13').carriedItems(id)) if (readers.entities.get(item, C.Item)?.type === type) add(item);
    }
  }
  if (held.length === 0) return dwarf ? [{ text: strings.get('ui.look.dwarf.equipment_none') }] : null;
  return stringSpans(strings, 'ui.look.dwarf.equipment', { list: itemLinks(readers, registry, strings, held) });
}

/** What a creature wears (10 § Clothing): "Wearing linen tunic, linen trousers, leather boots"; null for a creature with no clothing slots. */
export function wearingText(readers: ReaderSet, registry: Registry, strings: Strings, id: EntityId): string | null {
  const spans = wearingSpans(readers, registry, strings, id);
  return spans === null ? null : spansText(spans);
}

/** {@link wearingText} with each piece a link to its view. */
export function wearingSpans(readers: ReaderSet, registry: Registry, strings: Strings, id: EntityId): Span[] | null {
  const clothing = readers.entities.get(id, C.Equipment)?.clothing;
  if (clothing === undefined) return null;
  const worn = (['body', 'legs', 'feet', 'over'] as const).map((slot) => clothing[slot]).filter((item) => item !== 0 && readers.entities.alive(item));
  return worn.length === 0 ? [{ text: strings.get('ui.look.dwarf.wearing_none') }] : stringSpans(strings, 'ui.look.dwarf.wearing', { list: itemLinks(readers, registry, strings, worn) });
}

/** Items by name, each a link to its view, joined by commas. */
function itemLinks(readers: ReaderSet, registry: Registry, strings: Strings, items: readonly EntityId[]): Span[] {
  return joinSpans(items.map((item) => [{ text: gearName(readers, registry, strings, item), target: { kind: 'item', id: item }, gold: readers.entities.get(item, C.Item)?.art !== undefined }]), ', ');
}

/**
 * "Relations friends: Brynja Coldhammer, Dis Cragsong; 12 acquaintances; grudges: Orm Ashbrow"
 * (10 § Relationships), or "Relations none yet".
 */
export function relationsText(readers: ReaderSet, strings: Strings, id: EntityId): string {
  return spansText(relationsSpans(readers, strings, id));
}

/**
 * {@link relationsText} with each friend and grudge a link to that creature's view. The close friends
 * come closest first (T-1264); the acquaintances are the other living dwarves it has a closeness to,
 * counted, not named.
 */
export function relationsSpans(readers: ReaderSet, strings: Strings, id: EntityId): Span[] {
  const name = (other: EntityId): string => readers.entities.get(other, C.Creature)?.name ?? '';
  const known = (other: EntityId): boolean => readers.entities.alive(other) && name(other) !== '';
  const rel = readers.entities.get(id, C.Relationships);
  const closeness = new Map(rel?.talkCount ?? []);
  const friends = readers.of<DwarvesReader>('10').friends(id).filter(known)
    .sort((a, b) => (closeness.get(b) ?? 0) - (closeness.get(a) ?? 0) || a - b);
  const acquaintances = (rel?.talkCount ?? []).filter(([other, n]) => n > 0 && other !== id && !friends.includes(other) && known(other)).length;
  const grudges = (rel?.grudges ?? []).map((g) => g.id).filter((other) => name(other) !== '');
  const links = (ids: readonly EntityId[]): Span[] => joinSpans(ids.map((other) => [{ text: name(other), target: { kind: 'creature', id: other } }]), ', ');
  const parts: Span[][] = [];
  if (friends.length > 0) parts.push(stringSpans(strings, 'ui.look.dwarf.friends', { names: links(friends) }));
  if (acquaintances > 0) parts.push(stringSpans(strings, acquaintances === 1 ? 'ui.look.dwarf.acquaintances_one' : 'ui.look.dwarf.acquaintances', { n: acquaintances }));
  if (grudges.length > 0) parts.push(stringSpans(strings, 'ui.look.dwarf.grudges', { names: links(grudges) }));
  return parts.length === 0 ? [{ text: strings.get('ui.look.dwarf.relations_none') }] : stringSpans(strings, 'ui.look.dwarf.relations', { list: joinSpans(parts, '; ') });
}

/** "Thane, Warden": the titles a dwarf holds (10 § Titles), in the title table's order; null for one with none. */
export function titleNames(readers: ReaderSet, strings: Strings, id: EntityId): string | null {
  if (!readers.has('10')) return null;
  const held = readers.of<DwarvesReader>('10').titles(id).filter((title) => (TITLE_IDS as readonly string[]).includes(title));
  return held.length === 0 ? null : held.map((title) => strings.get(`ui.title.${title}`)).join(', ');
}

// ---------- the graphics-mode layout (24 § Graphical interface › Graphical layouts) ----------

/** The portrait's cells at the top left of a creature's view in graphics mode, columns by rows. */
export const PORTRAIT_COLS = 4;
export const PORTRAIT_ROWS = 2;

/** A skill's pips (graphics mode): the cells of the bar of its levels, and where it starts in its row. */
export const SKILL_PIP_COLS = 10;
export const SKILL_PIP_INDENT = 2;

/** The body outline's cells at the right of the Health section, at most; under `BODY_OUTLINE_MIN_COLS` there is none. */
export const BODY_OUTLINE_COLS = 4;
export const BODY_OUTLINE_MIN_COLS = 2;
/** The rows the body outline is drawn over at most (the Health section's first rows). */
export const BODY_OUTLINE_ROWS = 7;

/** The paper doll's slots, in its order: what a creature holds and what it wears where. */
export const DOLL_SLOTS = ['hand', 'shield', 'head', 'body', 'arms', 'legs', 'feet'] as const;
export type DollSlot = (typeof DOLL_SLOTS)[number];
/** A doll slot's cells at the least when two stand side by side in a row. */
const DOLL_SLOT_COLS = 16;

/** The body outline of a Health section (graphics mode): its columns, and the rows of the section it is told of. */
export interface BodyFigure {
  readonly cols: number;
  /** Row `k` of the section was drawn at screen row `row`. */
  row(k: number, row: number): void;
  /** Record the figure over the section's rows drawn, at the right of `col` + `width`. */
  done(col: number, width: number): void;
}

/** The part of look.ts's pen the graphical rows write through: a row when it is in view, and the width. */
export interface GraphicsPen {
  readonly cols: number;
  put(draw: (row: number) => void): void;
}

/** The first run of `▓░` cells in a line, as an offset and a width; null with none. */
export function meterRun(text: string): { at: number; cols: number } | null {
  const chars = Array.from(text);
  const at = chars.findIndex((ch) => ch === FULL || ch === EMPTY);
  if (at < 0) return null;
  let end = at;
  while (end < chars.length && (chars[end] === FULL || chars[end] === EMPTY)) end += 1;
  return { at, cols: end - at };
}

/**
 * A creature's view in graphics mode: the same rows, words and links as the glyph view, with its
 * pictures recorded as UI marks (24 § Graphical interface › Graphical layouts). The portrait sits
 * at the top left, its pinned lines beside it; a need, a skill's progress and a body part's health
 * are bars over their `▓░` cells; the mood has a gauge after its line; the "Helps:" under a thought
 * is a card; what the creature holds and wears is a strip of item icons over the Equipment line.
 * Each picture's fact is in its cells' words or in its tooltip. Look draws it only in graphics mode,
 * so the glyph view makes the calls it always made.
 */
export class CreatureGraphics {
  constructor(
    private readonly s: Surface,
    private readonly readers: ReaderSet,
    private readonly registry: Registry,
    private readonly id: EntityId,
    private readonly strings: Strings,
    /** What a click on a link does; a doll's icon opens its item as its name does. None: no clicks. */
    private readonly open?: (target: LookTarget) => void,
  ) {}

  /**
   * The portrait in the top left of `rect` (a `portrait` mark over `PORTRAIT_COLS × PORTRAIT_ROWS`
   * cells, the species' glyph in it until the busts are drawn there, its name in the tooltip); the
   * columns the pinned lines beside it move right by, 0 when the view is too small for one.
   */
  portrait(rect: Rect): number {
    const s = this.s;
    if (rect.rows < PORTRAIT_ROWS + 1 || rect.cols < 4 * PORTRAIT_COLS) return 0;
    const r: Rect = { col: rect.col + 1, row: rect.row, cols: PORTRAIT_COLS, rows: PORTRAIT_ROWS };
    const name = creatureNameOf(this.readers, this.registry, this.id);
    markPortrait(s, { readers: this.readers, registry: this.registry }, r, this.id);
    const species = this.registry.table<{ id: string; fg?: string }>('creatures').byIndex(this.readers.entities.get(this.id, C.Creature)?.species ?? -1);
    const glyph = glyphOfCreature(this.registry, this.readers.entities.get(this.id, C.Creature));
    s.text(r.col + 1, r.row, glyph, species?.fg === undefined ? s.theme.text : s.color(species.fg));
    if (name !== '') s.tooltip(r, name);
    return PORTRAIT_COLS + 1;
  }

  /** A need's cell at `col`: its `▓░` cells as a bar in the need's colour, its name and value in the tooltip. */
  need(col: number, row: number, cell: NeedCell): void {
    const run = meterRun(cell.text);
    if (run === null) return;
    this.s.mark({ kind: 'bar', rect: { col: col + run.at, row, cols: run.cols, rows: 1 }, value: cell.value, max: NEED_MAX, tone: 'need' });
    this.s.tooltip({ col, row, cols: Array.from(cell.text).length, rows: 1 }, words(cell.text));
  }

  /**
   * A line whose `▓░` cells are a bar (a skill's progress, a body part's health): the line as the
   * glyph view writes it, the bar over its meter, the line's words in the bar's tooltip.
   */
  barLine(pen: GraphicsPen, col: number, text: string, fg: Rgb, value: number, max: number, tone: BarTone, icon?: string): void {
    const s = this.s;
    pen.put((row) => {
      label(s, col, row, text, { fg, width: pen.cols });
      // A line's picture in its first cell, a blank of the glyph view's indent.
      if (icon !== undefined) s.mark({ kind: 'icon', rect: { col, row, cols: 1, rows: 1 }, sprite: icon });
      const run = meterRun(text);
      if (run === null || run.at + run.cols > pen.cols) return;
      const rect = { col: col + run.at, row, cols: run.cols, rows: 1 };
      s.mark({ kind: 'bar', rect, value, max, tone });
      s.tooltip(rect, words(text));
    });
  }

  /**
   * A skill over two rows: its line without its meter, its picture (`icon:skill/<id>`) in its indent;
   * under it a bar of `SKILL_MAX_LEVEL` pips, one lit for each level and the next lit as far as its
   * progress to that level goes, then what the skill makes. Both rows' tooltip is the line's words
   * and the progress in words.
   */
  skill(pen: GraphicsPen, col: number, text: string, skillId: string): void {
    const s = this.s;
    const level = this.readers.has('10') ? this.readers.of<DwarvesReader>('10').skill(this.id, skillId) : 0;
    const { value, max } = skillProgress(this.readers, this.registry, this.id, skillId);
    const chars = Array.from(text);
    const run = meterRun(text) ?? { at: chars.length, cols: 0 };
    const head = chars.slice(0, run.at).join('').trimEnd();
    const rest = chars.slice(run.at + run.cols).join('').trim();
    const share = level >= SKILL_MAX_LEVEL || max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
    const tip = level >= SKILL_MAX_LEVEL ? words(text) : `${words(text)} · ${this.strings.get('ui.look.skill.progress', { pct: Math.floor(share * 100), next: level + 1 })}`;
    pen.put((row) => {
      label(s, col, row, head, { fg: s.theme.text, width: pen.cols });
      s.mark({ kind: 'icon', rect: { col, row, cols: 1, rows: 1 }, sprite: `icon:skill/${skillId}` });
      s.tooltip({ col, row, cols: pen.cols, rows: 1 }, tip);
    });
    pen.put((row) => {
      const at = col + SKILL_PIP_INDENT;
      const cols = Math.min(SKILL_PIP_COLS, pen.cols - SKILL_PIP_INDENT);
      if (cols < 2) return;
      // The pips' cells are blank: the bar stands for them.
      s.mark({ kind: 'bar', rect: { col: at, row, cols, rows: 1 }, value: Math.min(SKILL_MAX_LEVEL, level + share), max: SKILL_MAX_LEVEL, tone: 'skill', pips: SKILL_MAX_LEVEL });
      if (rest !== '') label(s, at + cols + 1, row, rest, { fg: s.theme.text, width: pen.cols - SKILL_PIP_INDENT - cols - 1 });
      s.tooltip({ col, row, cols: pen.cols, rows: 1 }, tip);
    });
  }

  /** A body part's line, its hit points a bar: good from half, bad below. */
  part(pen: GraphicsPen, col: number, text: string, hp: number, maxHp: number): void {
    this.barLine(pen, col, text, this.s.theme.text, hp, maxHp, 2 * hp >= maxHp ? 'good' : 'bad');
  }

  /**
   * The mood line with a gauge after it to the row's end: the mood of `MOOD_MAX`, good from
   * Content, bad at Unhappy and below; the line keeps its words and number.
   */
  mood(pen: GraphicsPen, col: number, text: string, fg: Rgb, mood: number, tier: number): void {
    const s = this.s;
    const t = s.theme;
    pen.put((row) => {
      label(s, col, row, text, { fg, width: pen.cols });
      const at = Array.from(text).length + 1;
      const cols = pen.cols - at;
      if (cols < 3) return;
      const tone: BarTone = tier >= 3 ? 'good' : tier <= 1 ? 'bad' : 'value';
      bar(s, col + at, row, Math.max(0, Math.min(MOOD_MAX, mood)), MOOD_MAX, cols, tone === 'good' ? t.good : tone === 'bad' ? t.bad : t.value, tone);
    });
  }

  /**
   * The "Helps:" under a thought as a card: the glyph view's rows (`wrapped('    ', text)`), the
   * card under them from the indent to the row's end, recorded before their key caps.
   */
  hint(pen: GraphicsPen, col: number, text: string): void {
    const s = this.s;
    const indent = 2;
    let at = -1;
    let first = -1;
    let last = -1;
    for (const part of wrapHang(text, pen.cols - 4, 2)) {
      pen.put((row) => {
        if (at < 0) at = s.marks.length;
        if (first < 0) first = row;
        last = row;
        label(s, col, row, `    ${part}`, { fg: s.theme.text, width: pen.cols });
      });
    }
    // The card goes under the rows' key caps: into the marks where its first row began.
    if (at >= 0) s.marks.splice(at, 0, { kind: 'card', rect: { col: col + indent, row: first, cols: pen.cols - indent, rows: last - first + 1 }, tone: 'note' });
  }

  /**
   * The body outline beside the Health section: a figure of the creature's body plan with each part
   * toned by its hit points, at the right of the section's first rows (`BODY_OUTLINE_ROWS` at most),
   * as wide as the section's widest line (`lines`, those it writes unwrapped) leaves, up to
   * `BODY_OUTLINE_COLS`. The section's lines are drawn narrower by its columns and a blank. Null when
   * the creature has no body or the widest line leaves under `BODY_OUTLINE_MIN_COLS`.
   */
  bodyFigure(cols: number, lines: readonly string[]): BodyFigure | null {
    const s = this.s;
    const body = this.readers.entities.get(this.id, C.Body);
    if (body === undefined) return null;
    const widest = Math.max(0, ...lines.map((text) => Array.from(text).length));
    const figCols = Math.min(BODY_OUTLINE_COLS, cols - widest - 1);
    if (figCols < BODY_OUTLINE_MIN_COLS) return null;
    const creature = this.readers.entities.get(this.id, C.Creature);
    const plan = creature === undefined ? 'humanoid' : this.registry.table<{ id: string }>('bodyPlans').byIndex(creature.bodyPlan)?.id ?? 'humanoid';
    const names = bodyPartNames(this.readers.entities, this.registry, this.id);
    const parts: (BodyPartHealth | null)[] = names.map((name, k) => {
      const part = body.parts[k];
      return name === null || part === undefined ? null : { hp: part.hp, max: part.maxHp, destroyed: part.destroyed };
    });
    const tip = lines.map(words).join('; ');
    const rows: { k: number; row: number }[] = [];
    let total = 0;
    return {
      cols: figCols,
      row: (k, row) => {
        total = Math.max(total, k + 1);
        rows.push({ k, row });
      },
      done: (col, width) => {
        const of = Math.min(total, BODY_OUTLINE_ROWS);
        for (const { k, row } of rows) {
          if (k >= of) continue;
          const rect = { col: col + width - figCols, row, cols: figCols, rows: 1 };
          s.mark({ kind: 'body', rect, plan, parts, at: k, of });
          s.tooltip(rect, tip);
        }
      },
    };
  }

  /**
   * The paper doll over the Equipment line: what the creature holds and wears laid out by slot
   * (`DOLL_SLOTS`: hand, shield, head, body, arms, legs, feet), two slots to a row where the view is
   * wide enough. A slot is a socket for each item in it, a blank between, then its name: an item's
   * socket is its icon (its glyph in its material's colour on a plinth until the atlas has its
   * picture), with its name as the Equipment or Wearing line gives it in its tooltip, and a click on
   * it opens the item's view as its name's link does; an empty slot is one empty socket
   * (`icon:slot/<slot>`, the outline of what goes there) and its name dim. None for a creature that
   * holds and wears nothing.
   */
  gear(pen: GraphicsPen, col: number, spans: readonly Span[]): void {
    const s = this.s;
    const named = new Map<EntityId, string>();
    for (const span of spans) {
      const target = span.target;
      if (target?.kind === 'item' && !named.has(target.id)) named.set(target.id, span.text);
    }
    if (named.size === 0) return;
    const slots = dollSlots(this.readers, this.registry, this.id, [...named.keys()]);
    const labels = DOLL_SLOTS.map((slot) => this.strings.get(`ui.look.gear.${slot}`));
    const labelCols = Math.max(...labels.map((text) => Array.from(text).length));
    // A column's sockets: two cells for each item of its fullest slot (one at the least).
    const sockets = (slotsOf: readonly DollSlot[]): number => 2 * Math.max(1, ...slotsOf.map((slot) => slots[slot].length));
    const pair = [0, 1].map((n) => sockets(DOLL_SLOTS.filter((_, k) => k % 2 === n)));
    const perRow = pen.cols >= Math.max(2 * DOLL_SLOT_COLS, (pair[0] as number) + (pair[1] as number) + 2 * labelCols + 2) ? 2 : 1;
    const slotCols = perRow === 2 ? Math.floor((pen.cols + 1) / 2) : pen.cols;
    const socketCols = perRow === 2 ? pair : [sockets(DOLL_SLOTS)];
    const types = this.registry.table<{ id: string; glyph?: string }>('items');
    const materials = this.registry.table<{ id: string; color: string }>('materials');
    const open = this.open;
    for (let k = 0; k < DOLL_SLOTS.length; k += perRow) {
      pen.put((row) => DOLL_SLOTS.slice(k, k + perRow).forEach((slot, n) => {
        const at = col + n * slotCols;
        const items = slots[slot];
        const labelAt = at + (socketCols[n] as number);
        if (items.length === 0) s.mark({ kind: 'icon', rect: { col: at, row, cols: 1, rows: 1 }, sprite: `icon:slot/${slot}` });
        items.forEach((item, m) => {
          const c = at + 2 * m;
          const rec = this.readers.entities.get(item, C.Item);
          const type = rec === undefined ? undefined : types.byIndex(rec.type);
          const material = rec === undefined ? undefined : materials.byIndex(rec.material);
          const rect = { col: c, row, cols: 1, rows: 1 };
          s.mark({ kind: 'icon', rect, sprite: `item:${type?.id ?? 'generic'}` });
          s.text(c, row, Array.from(type?.glyph ?? '?')[0] ?? '?', material === undefined ? s.theme.text : s.color(material.color));
          s.tooltip(rect, named.get(item) ?? '');
          if (open !== undefined) s.hit(rect, () => open({ kind: 'item', id: item }));
        });
        label(s, labelAt, row, labels[k + n] as string, { fg: items.length === 0 ? s.theme.dim : s.theme.text, width: Math.max(0, at + slotCols - labelAt), keys: false });
      }));
    }
  }
}

/**
 * The paper doll's slots of `items` (those the Equipment and Wearing lines name), each slot's items
 * outermost first: the hand the weapon and the tool, then the quiver and its ammunition; the shield;
 * head, body, arms, legs and feet their armour, then their clothing (the cloak on the body). An item
 * held in no slot of these is in the hand.
 */
export function dollSlots(readers: ReaderSet, registry: Registry, id: EntityId, items: readonly EntityId[]): Record<DollSlot, EntityId[]> {
  const out: Record<DollSlot, EntityId[]> = { hand: [], shield: [], head: [], body: [], arms: [], legs: [], feet: [] };
  const left = new Set(items);
  const put = (slot: DollSlot, item: EntityId): void => {
    if (item === 0 || !left.has(item)) return;
    left.delete(item);
    out[slot].push(item);
  };
  const equip = readers.entities.get(id, C.Equipment);
  put('hand', heldWeapon(readers, registry, id));
  put('hand', readers.entities.get(id, C.Worker)?.toolId ?? 0);
  if (equip !== undefined) {
    put('shield', equip.shield);
    for (const slot of ['head', 'body', 'arms', 'legs', 'feet'] as const) put(slot, equip.armor[slot]);
    put('body', equip.clothing.body);
    put('body', equip.clothing.over);
    put('legs', equip.clothing.legs);
    put('feet', equip.clothing.feet);
    put('hand', equip.quiver);
  }
  for (const item of items) put('hand', item);
  return out;
}

/** A line's words without its meter cells: "hunger 18". */
function words(text: string): string {
  return text.replace(/[▓░]+/g, ' ').replace(/\s+/g, ' ').trim();
}
