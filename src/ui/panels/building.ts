/**
 * The building panel (U-05; UI audit M4, § 5.4): `02-systems/14-buildings-and-rooms.md`
 * § Player-facing behavior ("Clicking a building opens its panel: state, mode toggles, links, owner,
 * deconstruct"), `19-defense-and-traps.md` § Player-facing behavior (trap mode, plate trigger, links)
 * and `ui-screens/panels.md` § Building.
 *
 * The panel is a list of lines. A line with an action can be reached three ways: the cursor and
 * `Enter`, a click, and (where it shows one) its accelerator. Choosing a link target and choosing an
 * owner replace the list until `Enter` or `Esc`. Every action is one existing command.
 */

import { C } from '@core/components';
import type { ItemsReader } from '@systems/items';
import { TileKind } from '@core/map3d';
import type { Command } from '@core/commands';
import type { Registry } from '@core/registry';
import { PRIORITY_DEFAULT, PRIORITY_MAX, PRIORITY_MIN } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import { categoryPaths, SpriteKeyTable, type SpriteKey } from '@render/sprites/keys';
import type { AnimalsReader } from '@systems/animals';
import { HIVE_CAPACITY, HIVE_DAYS, HIVE_FLOWERS_MIN, HIVE_FLOWER_RADIUS } from '@systems/animals/constants';
import { isLamp, type BuildingView, type StandView } from '@systems/buildings';
import { STAND_CANDLES } from '@systems/buildings/constants';
import type { CombatReader } from '@systems/combat';
import type { DefenseReader } from '@systems/defense';
import { CATEGORY_TREE } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { HAUL_WAIT_DAYS } from '@systems/jobs/constants';
import { LINKABLE_TAGS, PLATE_LEVEL_MAX, PLATE_SIZE_MAX, PLATE_SIZE_STEP } from '../constants';
import { creatureName, hasOwnName } from '../creature-name';
import { epitaphAt } from '../epitaph';
import { goodsWaiting, goodsWaitText, type GoodsWaitReason } from '../goods-wait';
import { stocksCategory, stocksTopCategory, treeCategory } from '../stock-category';
import { acceleratorLabel } from '../keymap';
import { buildingName, capitalize, jobBlockText, listText, matchName, materialItemName, ownName, whereMade, withArticle, wrapHang, wrapText, zoneName } from '../messages';
import { otherBedsFor } from '../other-beds';
import { carriedArtifacts } from '../raid-lines';
import type { Surface } from '../surface';
import { CursorHold, label, type ListState } from '../widgets';
import { accel, buildings, confirmThen, items, type PanelContext } from './context';
import { nameSlab, slabNameRows, slabState } from './slab';
import { dwarvesOf, nameOf } from './units';
import { cagedCreatures } from './units-all';

/** The door and hatch modes in the order the panel lists them (14 § Doors and hatches). */
const DOOR_MODE_ROWS: readonly string[] = ['open', 'locked', 'no_pets', 'lock_on_alert'];
const HATCH_MODE_ROWS: readonly string[] = ['open', 'locked', 'lock_on_alert'];
const TRAP_MODE_ROWS: readonly string[] = ['enemies', 'all'];

/** The plate triggers the panel lists (14 § Mechanisms: `creatures (minSize, includeFortress) | water ≥ n | magma ≥ n`). */
const PLATE_ROWS: readonly { readonly id: string; readonly kind: 'creatures' | 'water' | 'magma'; readonly includeFortress?: boolean }[] = [
  { id: 'enemies', kind: 'creatures', includeFortress: false },
  { id: 'anyone', kind: 'creatures', includeFortress: true },
  { id: 'water', kind: 'water' },
  { id: 'magma', kind: 'magma' },
];

type Tone = 'text' | 'dim' | 'value' | 'key' | 'alert' | 'good';

/** One line of the panel. A line with `run` takes the cursor, `Enter` and a click. */
export interface BuildingLine {
  /** A stable name for the line (`mode:locked`, `link`, `target:12`), for the tests. */
  readonly id: string;
  readonly text: string;
  readonly tone?: Tone;
  /** The accelerator letter the line shows. */
  readonly key?: string;
  /** What the status of the cursor's line explains, drawn under the list. */
  readonly help?: string;
  /** The place the line stands for, marked on the map while the pointer is on the line. */
  readonly tile?: TileIndex;
  run?(): void;
  /** Cells of the line that act on their own (the priority digits). */
  readonly cells?: readonly { readonly from: number; readonly cols: number; run(): void }[];
  /** A list of `, `-separated entries (`splint ×4`): when it wraps, it breaks between entries, never inside one. */
  readonly entries?: boolean;
  /** The picture graphics mode draws before the line (an item, a category, the building, a creature). */
  readonly icon?: IconCell;
  /**
   * The line starts with a check box (`[x]` or `[ ]`), on as given: graphics mode draws it as a
   * slide switch over its three cells, never a key cap (24 § Graphical interface › Marks, Toggle).
   */
  readonly toggle?: boolean;
}

// ---------- icons (24 § Graphical interface › Graphical layouts) ----------

/**
 * A picture of the atlas in one cell: its sprite key, and the glyph and palette colour the cell holds,
 * which glyph mode never shows and the graphical painter draws when the atlas has no art for the key.
 */
export interface IconCell {
  readonly sprite: SpriteKey;
  readonly glyph: string;
  /** A palette row id. */
  readonly fg: string;
}

/** The colour of a picture with no colour of its own: a value's. */
const ICON_FG = 'text_value';

const keyTables = new WeakMap<Registry, SpriteKeyTable>();

/** The content rows' keys and fallback glyphs, read once per registry. */
function keyTable(registry: Registry): SpriteKeyTable {
  let table = keyTables.get(registry);
  if (table === undefined) {
    table = new SpriteKeyTable(registry);
    keyTables.set(registry, table);
  }
  return table;
}

/** A material's palette colour, or null. */
function materialColour(registry: Registry, material: number | undefined): string | null {
  if (material === undefined) return null;
  return registry.table<{ id: string; color?: string }>('materials').byIndex(material)?.color ?? null;
}

/** An item type's picture (`item:<id>`), coloured by its own colour, else the material's. */
export function itemIcon(registry: Registry, id: string, material?: number): IconCell | null {
  const row = keyTable(registry).row(`item:${id}`);
  if (row === undefined) return null;
  return { sprite: `item:${id}`, glyph: row.glyph, fg: row.fg ?? materialColour(registry, material) ?? ICON_FG };
}

/** The pictures of a registry's categories and matches already looked up: a list asks for each again every frame, and each look reads the items table through. */
const foundIcons = new WeakMap<Registry, Map<string, IconCell>>();

function iconOnce(registry: Registry, key: string, find: () => IconCell): IconCell {
  let found = foundIcons.get(registry);
  if (found === undefined) foundIcons.set(registry, found = new Map());
  let icon = found.get(key);
  if (icon === undefined) found.set(key, icon = find());
  return icon;
}

/** A stock category's picture (`item-cat:<path>`), falling back to the glyph of the first item filed under it. */
export function categoryIcon(registry: Registry, path: string): IconCell {
  return iconOnce(registry, `category:${path}`, () => findCategoryIcon(registry, path));
}

function findCategoryIcon(registry: Registry, path: string): IconCell {
  const items = registry.table<{ id: string; category: string; glyph: string }>('items');
  const first = items.ids().map((id) => items.byId(id)).find((row) => row !== undefined && (row.category === path || row.category.startsWith(`${path}/`)));
  const own = first === undefined ? null : itemIcon(registry, first.id);
  return { sprite: `item-cat:${path}`, glyph: own?.glyph ?? '*', fg: own?.fg ?? ICON_FG };
}

/**
 * The picture of a recipe input or a building want (`log`, `fiber|straw|reed`, `fuel`): its first
 * alternative's item, else the category it names, else the category it ends ("fuel": `bar/…`).
 */
export function matchIcon(registry: Registry, match: string): IconCell {
  return iconOnce(registry, `match:${match}`, () => findMatchIcon(registry, match));
}

function findMatchIcon(registry: Registry, match: string): IconCell {
  const part = match.split('|')[0] ?? '';
  const own = itemIcon(registry, part);
  if (own !== null) return own;
  const items = registry.table<{ id: string; category: string }>('items');
  const categories = items.ids().map((id) => items.byId(id)?.category ?? '');
  if (categories.some((c) => c === part || c.startsWith(`${part}/`))) return categoryIcon(registry, part);
  const ending = categories.find((c) => categoryPaths(c).some((p) => p.endsWith(`/${part}`)));
  return ending === undefined ? { sprite: 'item:generic', glyph: '*', fg: ICON_FG } : categoryIcon(registry, categoryPaths(ending).find((p) => p.endsWith(`/${part}`)) as string);
}

/** A building type's picture (`building:<id>`). */
export function buildingIcon(registry: Registry, typeId: string): IconCell {
  const row = keyTable(registry).row(`building:${typeId}`);
  return { sprite: `building:${typeId}`, glyph: row?.glyph ?? '?', fg: row?.fg ?? ICON_FG };
}

/** A creature's species picture (`creature:<id>`) by its row index. */
export function creatureIcon(registry: Registry, species: number): IconCell | null {
  const id = registry.table<{ id: string }>('creatures').byIndex(species)?.id;
  const row = id === undefined ? undefined : keyTable(registry).row(`creature:${id}`);
  return id === undefined || row === undefined ? null : { sprite: `creature:${id}`, glyph: row.glyph, fg: row.fg ?? ICON_FG };
}

/**
 * Draw a picture in one cell, or `cols` × `rows` cells: its fallback glyph in its colour in the first,
 * and an `icon` mark over the cells.
 */
export function drawIcon(s: Surface, col: number, row: number, icon: IconCell, cols = 1, rows = cols): void {
  s.mark({ kind: 'icon', rect: { col, row, cols, rows }, sprite: icon.sprite });
  s.put(col, row, s.glyphs.index(icon.glyph), s.color(icon.fg), s.theme.black);
}

/** Shared bedroom/coffin owner picker: the same names, marks and strings in Zones. */
export function ownerPickLines(ctx: PanelContext, name: string, owner: EntityId, assign: (id: EntityId) => void): BuildingLine[] {
  const mark = (id: EntityId): string => id === owner ? '● ' : '○ ';
  return [
    { id: 'title', text: ctx.strings.get('ui.building.owner_title', { building: name }), tone: 'value' },
    { id: 'owner:0', text: `${mark(0)}${ctx.strings.get('ui.building.nobody')}`, run: () => assign(0), help: ctx.strings.get('ui.building.owner_help') },
    ...dwarvesOf(ctx).map((id) => ({ id: `owner:${id}`, text: `${mark(id)}${nameOf(ctx, id)}`, run: () => assign(id), help: ctx.strings.get('ui.building.owner_help') })),
  ];
}

interface Trigger {
  readonly kind: 'creatures' | 'water' | 'magma';
  readonly minSize: number;
  readonly includeFortress: boolean;
  readonly level: number;
}

export class BuildingPanel {
  /** The building the panel shows. */
  id: EntityId = 0;
  /** `link`: choosing a link target; `owner`: choosing an owner; `name`: choosing whose name is cut in a slab. */
  mode: 'main' | 'link' | 'owner' | 'name' = 'main';
  readonly list: ListState = { selected: 0, scroll: 0 };
  /** The cursor of the target and owner choosers. */
  readonly pick: ListState = { selected: 0, scroll: 0 };
  /** Each cursor stays on its row as others come and go: a dwarf dies, a line of the building's appears. */
  private readonly holds = { main: new CursorHold<string>(), pick: new CursorHold<string>() };

  open(id: EntityId): void {
    this.id = id;
    this.mode = 'main';
    this.holds.main.release();
    this.holds.pick.release();
    this.list.selected = 0;
    this.list.scroll = 0;
    this.pick.selected = 0;
    this.pick.scroll = 0;
  }

  get linking(): boolean {
    return this.mode === 'link';
  }

  get choosing(): boolean {
    return this.mode === 'owner' || this.mode === 'name';
  }

  /** `Esc`: leave a chooser. Returns whether one was open. */
  cancel(): boolean {
    if (this.mode === 'main') return false;
    this.mode = 'main';
    return true;
  }

  private view(ctx: PanelContext): BuildingView | undefined {
    return buildings(ctx)?.get(this.id);
  }

  /** The function tags of a building (`buildings-and-furniture.md`). */
  tags(ctx: PanelContext, id: EntityId = this.id): readonly string[] {
    const reader = buildings(ctx);
    const view = reader?.get(id);
    if (reader === null || view === undefined) return [];
    return reader.types().find((row) => row.id === view.typeId)?.tags ?? [];
  }

  private name(ctx: PanelContext, id: EntityId = this.id): string {
    return buildingName(ctx, id);
  }

  private say(ctx: PanelContext, key: string, params: Readonly<Record<string, string | number>> = {}): void {
    ctx.notice?.(ctx.strings.get(key, params));
  }

  /** The words of the linkable kinds, for the messages ("a door, hatch, floodgate, …"). */
  private linkableWords(ctx: PanelContext): string {
    return ctx.strings.get('ui.building.linkable');
  }

  // ---------- doors, hatches, traps ----------

  /** `SetDoorMode` / `SetHatchMode` / `SetTrapMode` for the panel's building. */
  setMode(ctx: PanelContext, mode: string): Command | null {
    const view = this.view(ctx);
    const tags = this.tags(ctx);
    if (view === undefined) return null;
    if (view.state !== 'built') { this.say(ctx, 'ui.building.not_built', { building: this.name(ctx) }); return null; }
    let cmd: Command | null = null;
    let current = view.mode;
    if (tags.includes('door')) cmd = { type: 'SetDoorMode', buildingId: this.id, mode };
    else if (tags.includes('hatch')) cmd = { type: 'SetHatchMode', buildingId: this.id, mode };
    else if (tags.some((tag) => tag.startsWith('trap:'))) {
      cmd = { type: 'SetTrapMode', trapId: this.id, mode };
      current = this.trapMode(ctx) ?? '';
    }
    if (cmd === null) { this.say(ctx, 'ui.building.no_modes', { building: this.name(ctx) }); return null; }
    const word = ctx.strings.get(`ui.building.mode.${mode}`);
    if (current === mode) { this.say(ctx, 'ui.building.mode_already', { building: this.name(ctx), mode: word }); return null; }
    ctx.submit(cmd);
    this.say(ctx, 'ui.building.mode_set', { building: this.name(ctx), mode: word });
    return cmd;
  }

  private defense(ctx: PanelContext): DefenseReader | null {
    return ctx.readers.has('19') ? ctx.readers.of<DefenseReader>('19') : null;
  }

  private trapMode(ctx: PanelContext): string | null {
    return this.defense(ctx)?.trapMode(this.id) ?? null;
  }

  // ---------- levers and plates ----------

  /** `PullLever`. */
  pull(ctx: PanelContext): Command | null {
    const view = this.view(ctx);
    if (view === undefined || !this.tags(ctx).includes('lever')) return null;
    if (view.state !== 'built') { this.say(ctx, 'ui.building.not_built', { building: this.name(ctx) }); return null; }
    const cmd: Command = { type: 'PullLever', leverId: this.id };
    ctx.submit(cmd);
    this.say(ctx, view.linkedIds.length === 0 ? 'ui.building.pull_unlinked' : 'ui.building.pull', { building: this.name(ctx) });
    return cmd;
  }

  /** The buildings this lever or plate could be linked to now, ascending. */
  candidates(ctx: PanelContext): EntityId[] {
    const reader = buildings(ctx);
    const view = this.view(ctx);
    if (reader === null || view === undefined) return [];
    const out = new Set<EntityId>();
    for (const tag of LINKABLE_TAGS) for (const id of reader.byTag(tag)) {
      if (id !== this.id && !view.linkedIds.includes(id) && reader.get(id)?.state === 'built') out.add(id);
    }
    return Array.from(out).sort((a, b) => a - b);
  }

  /** `[i] link`: start choosing the target, on the map or in the list. */
  startLink(ctx: PanelContext): boolean {
    const view = this.view(ctx);
    const tags = this.tags(ctx);
    if (view === undefined || !(tags.includes('lever') || tags.includes('plate'))) return false;
    if (view.state !== 'built') { this.say(ctx, 'ui.building.not_built', { building: this.name(ctx) }); return false; }
    if (this.candidates(ctx).length === 0) { this.say(ctx, 'ui.building.link_none', { kinds: this.linkableWords(ctx) }); return false; }
    this.mode = 'link';
    this.holds.pick.release();
    this.pick.selected = 0;
    this.pick.scroll = 0;
    return true;
  }

  /** `LinkMechanism` to a target, or the reason it cannot be one. */
  linkTo(ctx: PanelContext, targetId: EntityId): Command | null {
    const reader = buildings(ctx);
    const view = this.view(ctx);
    const target = reader?.get(targetId);
    if (reader === null || view === undefined) return null;
    const source = this.name(ctx);
    if (target === undefined) { this.say(ctx, 'ui.building.link_nothing', { kinds: this.linkableWords(ctx) }); return null; }
    const name = this.name(ctx, targetId);
    if (targetId === this.id) { this.say(ctx, 'ui.building.link_self', { building: source }); return null; }
    if (!this.tags(ctx, targetId).some((tag) => LINKABLE_TAGS.includes(tag))) { this.say(ctx, 'ui.building.link_bad', { target: name, kinds: this.linkableWords(ctx) }); return null; }
    if (target.state !== 'built') { this.say(ctx, 'ui.building.not_built', { building: name }); return null; }
    if (view.linkedIds.includes(targetId)) { this.say(ctx, 'ui.building.link_already', { building: source, target: name }); return null; }
    const cmd: Command = { type: 'LinkMechanism', sourceId: this.id, targetId };
    ctx.submit(cmd);
    this.mode = 'main';
    // "mechanism available (blocks otherwise)": say so now, with where a mechanism comes from.
    const it = items(ctx);
    const types = reader.inputTypes('mechanism');
    const have = it === null || types.length === 0 ? 0 : it.countAvailable({ types });
    if (have > 0) this.say(ctx, 'ui.building.link_sent', { building: source, target: name });
    else this.say(ctx, 'ui.building.link_waits', { building: source, target: name, where: whereMade(ctx.registry, ['mechanism'], ctx.strings, ctx.readers) || ctx.strings.get('ui.build.stock.a_workshop') });
    return cmd;
  }

  /** A click on the map while choosing a link target. */
  pickAt(ctx: PanelContext, tile: TileIndex): Command | null {
    const id = buildings(ctx)?.at(tile) ?? 0;
    if (id === 0) { this.say(ctx, 'ui.building.link_nothing', { kinds: this.linkableWords(ctx) }); return null; }
    return this.linkTo(ctx, id);
  }

  /** `UnlinkMechanism` for a linked target. */
  unlink(ctx: PanelContext, targetId: EntityId): Command | null {
    const view = this.view(ctx);
    if (view === undefined) return null;
    if (view.linkedIds.length === 0) { this.say(ctx, 'ui.building.unlink_none', { building: this.name(ctx) }); return null; }
    if (!view.linkedIds.includes(targetId)) { this.say(ctx, 'ui.building.unlink_choose'); return null; }
    const cmd: Command = { type: 'UnlinkMechanism', sourceId: this.id, targetId };
    ctx.submit(cmd);
    this.say(ctx, 'ui.building.unlinked', { building: this.name(ctx), target: this.name(ctx, targetId) });
    return cmd;
  }

  /** The plate's trigger as stored, with the defaults 19 applies to a plate that has none. */
  trigger(ctx: PanelContext): Trigger {
    const raw = this.view(ctx)?.settings['triggerOn'] as Partial<Trigger> | undefined;
    const kind = raw?.kind === 'water' || raw?.kind === 'magma' ? raw.kind : 'creatures';
    return { kind, minSize: typeof raw?.minSize === 'number' ? raw.minSize : 0, includeFortress: raw?.includeFortress === true, level: typeof raw?.level === 'number' ? raw.level : 1 };
  }

  /** The row of {@link PLATE_ROWS} the plate's trigger is. */
  triggerRow(ctx: PanelContext): string {
    const t = this.trigger(ctx);
    return t.kind === 'creatures' ? (t.includeFortress ? 'anyone' : 'enemies') : t.kind;
  }

  private sendTrigger(ctx: PanelContext, t: Trigger): Command | null {
    if (!this.tags(ctx).includes('plate')) return null;
    const trigger = t.kind === 'creatures' ? { kind: t.kind, minSize: t.minSize, includeFortress: t.includeFortress } : { kind: t.kind, level: t.level };
    const cmd: Command = { type: 'SetPlateTrigger', plateId: this.id, trigger };
    ctx.submit(cmd);
    return cmd;
  }

  /** `SetPlateTrigger` to one of the panel's rows, keeping the size or depth. */
  setTrigger(ctx: PanelContext, row: string): Command | null {
    const spec = PLATE_ROWS.find((r) => r.id === row);
    if (spec === undefined) return null;
    if (row === this.triggerRow(ctx)) { this.say(ctx, 'ui.building.trigger_already'); return null; }
    const now = this.trigger(ctx);
    const cmd = this.sendTrigger(ctx, { ...now, kind: spec.kind, includeFortress: spec.includeFortress === true });
    if (cmd !== null) this.say(ctx, 'ui.building.trigger_set', { building: this.name(ctx), trigger: ctx.strings.get(`ui.building.trigger.${row}`) });
    return cmd;
  }

  /** `←` `→`: the smallest size (creatures) or the depth (water, magma) the plate answers to. */
  stepTrigger(ctx: PanelContext, delta: number): Command | null {
    const now = this.trigger(ctx);
    if (now.kind === 'creatures') {
      const minSize = Math.max(0, Math.min(PLATE_SIZE_MAX, now.minSize + delta * PLATE_SIZE_STEP));
      if (minSize === now.minSize) { this.say(ctx, 'ui.building.trigger_limit'); return null; }
      return this.sendTrigger(ctx, { ...now, minSize });
    }
    const level = Math.max(1, Math.min(PLATE_LEVEL_MAX, now.level + delta));
    if (level === now.level) { this.say(ctx, 'ui.building.trigger_limit'); return null; }
    return this.sendTrigger(ctx, { ...now, level });
  }

  // ---------- cages ----------

  /** The creature in the cage, or 0. */
  occupant(ctx: PanelContext): EntityId {
    const id = buildings(ctx)?.cageOccupant(this.id) ?? 0;
    return id !== 0 && ctx.readers.entities.has(id, C.Creature) ? id : 0;
  }

  private creatureName(ctx: PanelContext, id: EntityId): string {
    const creature = ctx.readers.entities.get(id, C.Creature);
    if (creature === undefined) return '';
    // An animal is named after its species until the player names it: "a wolf".
    const species = ctx.registry.table<{ id: string; name: string }>('creatures').byIndex(creature.species);
    if (hasOwnName(ctx.registry, creature)) return creature.name;
    return species === undefined ? '' : withArticle(ctx.strings, species.name);
  }

  /** The string key of what a caged creature does in a built cage, or '' (14 § Cages). */
  private cageWork(ctx: PanelContext, occupant: EntityId): string {
    const creature = occupant === 0 ? undefined : ctx.readers.entities.get(occupant, C.Creature);
    if (creature === undefined) return '';
    const row = ctx.registry.table<{ id: string; flags?: { glows?: boolean } }>('creatures').byIndex(creature.species);
    if (row?.flags?.glows === true) return 'ui.building.cage_glows';
    if (row?.id === 'giant_cave_spider') return 'ui.building.cage_webs';
    return '';
  }

  /** `ReleaseCage`, after `c_release_cage`. */
  release(ctx: PanelContext): void {
    const occupant = this.occupant(ctx);
    if (occupant === 0) { this.say(ctx, 'ui.building.cage_empty', { building: this.name(ctx) }); return; }
    const id = this.id;
    confirmThen(ctx, 'c_release_cage', { creature: this.creatureName(ctx, occupant), cage: this.name(ctx) }, () => ctx.submit({ type: 'ReleaseCage', cageBuildingId: id }));
  }

  /** Whether a trainer could tame what the cage holds (08 § Taming): an animal of a species that can be, and no summon. */
  tameable(ctx: PanelContext): boolean {
    const occupant = this.occupant(ctx);
    const creature = occupant === 0 ? undefined : ctx.readers.entities.get(occupant, C.Creature);
    if (creature === undefined || ctx.readers.entities.has(occupant, C.Summoned)) return false;
    const row = ctx.registry.table<{ id: string; tameable?: boolean; flags?: { tameable?: boolean } }>('creatures').byIndex(creature.species);
    return row?.tameable === true || row?.flags?.tameable === true;
  }

  /** `TameCaged`. */
  tame(ctx: PanelContext): Command | null {
    const occupant = this.occupant(ctx);
    if (occupant === 0) { this.say(ctx, 'ui.building.cage_empty', { building: this.name(ctx) }); return null; }
    if (!this.tameable(ctx)) { this.say(ctx, 'ui.building.tame_never', { creature: capitalize(this.creatureName(ctx, occupant)) }); return null; }
    const cmd: Command = { type: 'TameCaged', cageId: this.id };
    ctx.submit(cmd);
    this.say(ctx, 'ui.building.tame_sent', { creature: this.creatureName(ctx, occupant) });
    return cmd;
  }

  // ---------- owners ----------

  /** The bedroom zone a bed stands in, or 0. */
  bedroom(ctx: PanelContext): EntityId {
    const reader = buildings(ctx);
    const view = this.view(ctx);
    if (reader === null || view === undefined) return 0;
    return reader.zonesAt(view.origin).find((zone) => reader.zone(zone)?.type === 'bedroom') ?? 0;
  }

  /** The owner of the bed's bedroom or of the coffin, or 0. */
  owner(ctx: PanelContext): EntityId {
    const tags = this.tags(ctx);
    if (tags.includes('coffin')) return this.view(ctx)?.ownerId ?? 0;
    const zone = this.bedroom(ctx);
    return zone === 0 ? 0 : buildings(ctx)?.ownerOf(zone) ?? 0;
  }

  private coffinTaken(ctx: PanelContext): boolean {
    return ((this.view(ctx)?.settings['occupantId'] as number | undefined) ?? 0) !== 0;
  }

  /** `[w] owner`: open the list of dwarves, or say why there is no owner to choose. */
  startOwner(ctx: PanelContext): boolean {
    const view = this.view(ctx);
    const tags = this.tags(ctx);
    if (view === undefined || !(tags.includes('sleep') || tags.includes('coffin'))) return false;
    if (view.state !== 'built') { this.say(ctx, 'ui.building.not_built', { building: this.name(ctx) }); return false; }
    if (tags.includes('coffin') && this.coffinTaken(ctx)) { this.say(ctx, 'ui.building.coffin_taken', { building: this.name(ctx) }); return false; }
    if (tags.includes('sleep') && this.bedroom(ctx) === 0) { this.say(ctx, 'ui.building.no_bedroom', { building: this.name(ctx) }); return false; }
    this.mode = 'owner';
    this.holds.pick.release();
    const owner = this.owner(ctx);
    this.pick.selected = owner === 0 ? 0 : Math.max(0, dwarvesOf(ctx).indexOf(owner) + 1);
    this.pick.scroll = 0;
    return true;
  }

  /** `AssignRoom` (a bed's bedroom) or `AssignCoffin`; dwarf 0 is nobody. */
  assign(ctx: PanelContext, dwarfId: EntityId): Command | null {
    const tags = this.tags(ctx);
    let cmd: Command;
    if (tags.includes('coffin')) {
      if (this.coffinTaken(ctx)) { this.say(ctx, 'ui.building.coffin_taken', { building: this.name(ctx) }); return null; }
      cmd = { type: 'AssignCoffin', coffinId: this.id, dwarfId };
    } else if (tags.includes('sleep')) {
      const zoneId = this.bedroom(ctx);
      if (zoneId === 0) { this.say(ctx, 'ui.building.no_bedroom', { building: this.name(ctx) }); return null; }
      cmd = { type: 'AssignRoom', zoneId, dwarfId };
    } else return null;
    ctx.submit(cmd);
    this.mode = 'main';
    if (dwarfId === 0) this.say(ctx, 'ui.building.owner_cleared', { building: this.name(ctx) });
    else this.say(ctx, 'ui.building.owner_set', { building: this.name(ctx), dwarf: nameOf(ctx, dwarfId) });
    return cmd;
  }

  // ---------- what a building holds (14 § Building wants, § Beds) ----------

  /** A held item as the panel names it: a featherbed's pieces after their feathers ("feather pillow"), the rest after their cloth. */
  private heldName(ctx: PanelContext, itemId: EntityId): string {
    const it = items(ctx)?.get(itemId);
    if (it === undefined) return '';
    const types = ctx.registry.table<{ id: string; name: string; plural?: string }>('items');
    const materials = ctx.registry.table<{ id: string; name: string }>('materials');
    const type = types.byIndex(it.type);
    if (type === undefined) return '';
    const stuffing = it.stuffing === undefined ? undefined : materials.byIndex(it.stuffing);
    const material = stuffing?.id === 'feather' ? stuffing.name : (materials.byIndex(it.material)?.name ?? '');
    return materialItemName(material, type);
  }

  /** "Brakka Ashfang", or "a goblin" for one without a name of its own. */
  private creatureCalled(ctx: PanelContext, id: EntityId): string {
    const c = ctx.readers.entities.get(id, C.Creature);
    const name = creatureName(ctx.registry, c);
    return hasOwnName(ctx.registry, c) ? name : withArticle(ctx.strings, name);
  }

  /** A held item's picture, in its material's colour; null for no item. */
  private heldIcon(ctx: PanelContext, itemId: EntityId): IconCell | null {
    const it = itemId === 0 ? undefined : items(ctx)?.get(itemId);
    const id = it === undefined ? undefined : ctx.registry.table<{ id: string }>('items').byIndex(it.type)?.id;
    return it === undefined || id === undefined ? null : itemIcon(ctx.registry, id, it.material);
  }

  /** `[h] take out`: `ReleaseHeld`, every held item to the building's tile. */
  takeOut(ctx: PanelContext): Command | null {
    const reader = buildings(ctx);
    if (reader === null || reader.held(this.id).length === 0) { this.say(ctx, 'ui.building.take_out_none', { building: this.name(ctx) }); return null; }
    const cmd: Command = { type: 'ReleaseHeld', buildingId: this.id };
    ctx.submit(cmd);
    this.say(ctx, 'ui.building.taken_out', { building: this.name(ctx) });
    return cmd;
  }

  /** The lines of a building with wants or a bed: what it holds and wants, a bed's rest, `[h] take out`. */
  private heldLines(ctx: PanelContext, key: (letter: string, caption: string) => string): BuildingLine[] {
    const reader = buildings(ctx);
    if (reader === null) return [];
    const s = ctx.strings;
    const out: BuildingLine[] = [];
    const tags = this.tags(ctx);
    const wants = reader.wants(this.id);
    const heldIds = reader.held(this.id);
    const held = heldIds.map((id) => this.heldName(ctx, id)).filter((n) => n !== '');
    const firstHeld = this.heldIcon(ctx, heldIds[0] ?? 0);
    const firstWant = wants.find((w) => w.held < w.count);
    const wantIcon = firstWant === undefined ? {} : { icon: matchIcon(ctx.registry, firstWant.match) };
    const heldIcon = firstHeld === null ? {} : { icon: firstHeld };
    const missing = wants.filter((w) => w.held < w.count).map((w) => {
      const n = w.count - w.held;
      return n === 1 ? matchName(ctx.registry, w.match, 1, ctx.strings) : `${n} ${matchName(ctx.registry, w.match, n, ctx.strings)}`;
    });
    const stand = reader.standCandles(this.id);
    if (tags.includes('rack')) out.push(...this.rackLines(ctx));
    else if (tags.includes('pyre')) out.push(...this.pyreLines(ctx));
    else if (stand !== undefined) out.push(...this.standLines(ctx, stand, wants.flatMap((w) => w.match.split('|'))));
    else if (tags.includes('sleep')) {
      if (wants.length > 0) {
        const made = reader.restPercent(this.id) > (reader.types().find((row) => row.id === this.view(ctx)?.typeId)?.rest ?? 100);
        out.push({ id: 'made_up', text: made ? s.get('ui.building.made_up', { items: held.join(', ') }) : s.get('ui.building.not_made_up'), tone: made ? 'good' : 'dim', ...heldIcon });
        if (missing.length > 0) out.push({ id: 'wants', text: s.get('ui.building.wants', { items: missing.join(', ') }), tone: 'dim', ...wantIcon });
      }
      out.push({ id: 'rest', text: s.get('ui.building.rests', { n: reader.restPercent(this.id) }), tone: 'dim', help: s.get('ui.building.rest_help') });
    } else if (wants.length > 0) {
      out.push({ id: 'holds', text: held.length === 0 ? s.get('ui.building.holds_none') : s.get('ui.building.holds', { items: held.join(', ') }), tone: held.length === 0 ? 'dim' : 'value', ...heldIcon });
      if (missing.length > 0) out.push({ id: 'wants', text: s.get('ui.building.wants', { items: missing.join(', ') }), tone: 'dim', ...wantIcon });
    }
    if (held.length > 0) out.push({ id: 'take_out', text: key('h', s.get('ui.building.take_out')), key: 'h', run: () => void this.takeOut(ctx), help: s.get('ui.building.take_out_help') });
    return out;
  }

  /** 24 § Building panel: a pyre says what lies on it, the wood it has and needs, when it is lit, and what beside it will catch. */
  private pyreLines(ctx: PanelContext): BuildingLine[] {
    const pyre = buildings(ctx)?.pyre(this.id);
    if (pyre === undefined) return [];
    const s = ctx.strings;
    const out: BuildingLine[] = [];
    if (pyre.look === 'burning') return [{ id: 'pyre', text: s.get('ui.building.pyre_burning', { n: pyre.bodies }), tone: 'value' }];
    if (pyre.look === 'burnt') out.push({ id: 'pyre', text: s.get('ui.building.pyre_burnt', { n: pyre.bodies }), tone: 'value' });
    if (pyre.look !== 'laid') out.push({ id: 'pyre:empty', text: s.get('ui.building.pyre_empty'), tone: 'dim' });
    else {
      out.push({ id: 'pyre', text: s.get('ui.building.pyre_bodies', { n: pyre.bodies, room: pyre.room }), tone: 'value' });
      out.push({ id: 'pyre:wood', text: s.get('ui.building.pyre_fuel', { n: pyre.fuel, need: pyre.fuelNeeded }), tone: 'value' });
      out.push({ id: 'pyre:when', text: s.get(pyre.fuel < pyre.fuelNeeded ? 'ui.building.pyre_needs' : pyre.wet ? 'ui.building.pyre_wet' : pyre.match ? 'ui.building.pyre_ready' : 'ui.building.pyre_match'), tone: 'dim' });
    }
    // Its bodies come by ordinary hauls (11 § Assignment): those nobody has taken yet.
    const coming = (ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11').list('open') : []).filter((j) => j.data['holder'] === this.id && ctx.readers.entities.has(j.target.ref, C.Corpse)).length;
    if (coming > 0) out.push({ id: 'pyre:coming', text: s.get('ui.building.pyre_coming', { n: coming, days: HAUL_WAIT_DAYS }), tone: 'dim' });
    if (pyre.catches) out.push({ id: 'pyre:catches', text: s.get('ui.building.pyre_catches'), tone: 'alert' });
    return out;
  }

  /**
   * 24 § Building panel: a drying rack lists each held item with its days left, then its drying
   * checklist: one line a row, `Enter` turns it on or off (`SetRackDrying`).
   */
  private rackLines(ctx: PanelContext): BuildingLine[] {
    const reader = buildings(ctx);
    if (reader === null) return [];
    const s = ctx.strings;
    const out: BuildingLine[] = [];
    const items = reader.rackItems(this.id);
    if (items.length === 0) out.push({ id: 'rack:none', text: s.get('ui.building.rack_none'), tone: 'dim' });
    for (const it of items) {
      const name = this.heldName(ctx, it.itemId);
      const text = it.row === '' ? s.get('ui.building.rack_with', { item: name })
        : it.left > 0 ? s.get('ui.building.rack_item', { item: name, n: it.left }) : s.get('ui.building.rack_dry', { item: name });
      const icon = this.heldIcon(ctx, it.itemId);
      out.push({ id: `rack:item:${it.itemId}`, text, tone: 'value', ...(icon === null ? {} : { icon }) });
    }
    out.push({ id: 'rack:dries', text: s.get('ui.building.rack_dries'), tone: 'dim', help: s.get('ui.building.rack_help') });
    const on = reader.rackDrying(this.id);
    const types = ctx.registry.table<{ id: string; name: string }>('items');
    for (const row of reader.rackRows(this.id)) {
      const enabled = on.includes(row.id);
      const output = types.byId(row.output.item)?.name ?? row.output.item;
      const input = types.byId(row.input)?.name ?? row.input;
      const caption = s.get(row.with === undefined ? 'ui.building.rack_row' : 'ui.building.rack_row_with',
        { output, input: row.material === undefined ? input : `${row.material} ${input}`, n: row.days, with: types.byId(row.with?.item ?? '')?.name ?? '' });
      const icon = itemIcon(ctx.registry, row.output.item);
      out.push({ id: `rack:row:${row.id}`, text: `${enabled ? '[x]' : '[ ]'} ${caption}`, tone: enabled ? 'value' : 'dim', toggle: enabled,
        run: () => void this.toggleDrying(ctx, row.id), help: s.get('ui.building.rack_help'), ...(icon === null ? {} : { icon }) });
    }
    return out;
  }

  /** `SetRackDrying`: the rack takes the row, or no longer does. */
  toggleDrying(ctx: PanelContext, rowId: string): Command | null {
    const reader = buildings(ctx);
    if (reader === null) return null;
    const on = reader.rackDrying(this.id);
    const rows = on.includes(rowId) ? on.filter((r) => r !== rowId) : [...on, rowId];
    const cmd: Command = { type: 'SetRackDrying', buildingId: this.id, rows };
    ctx.submit(cmd);
    return cmd;
  }

  // ---------- planned buildings ----------

  /** `SetBuildingPriority`. */
  setPriority(ctx: PanelContext, priority: number): Command | null {
    const view = this.view(ctx);
    if (view === undefined) return null;
    if (view.state !== 'planned') { this.say(ctx, 'ui.building.priority_planned'); return null; }
    const p = Math.max(PRIORITY_MIN, Math.min(PRIORITY_MAX, priority));
    const cmd: Command = { type: 'SetBuildingPriority', buildingId: this.id, priority: p };
    ctx.submit(cmd);
    this.say(ctx, 'ui.building.priority_set', { building: this.name(ctx), n: p });
    return cmd;
  }

  /**
   * Why a planned building waits ("waiting: 1 door — order at a carpenter's workshop"), or ''. Its
   * build is not offered while trees stand on its site (14 § Placement): it says how many, and that
   * no dwarf can reach them when every one's felling is blocked with no path.
   */
  waiting(ctx: PanelContext): string {
    const view = this.view(ctx);
    if (view !== undefined && view.state !== 'built' && view.state !== 'ruined') {
      const trees = view.footprint.filter((t) => ctx.readers.map.kindAt(t) === TileKind.Tree);
      if (trees.length > 0) {
        // When every felling it waits on is blocked for want of a path, that is the step to fix, not the trees.
        const jobs = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
        const noPath = jobs !== null && trees.every((t) => {
          const job = jobs.byKey(`chop:${t}`);
          return job?.state === 'blocked' && job.blockedReason === 'unreachable';
        });
        const one = trees.length === 1;
        const key = noPath ? (one ? 'ui.building.waits_trees.no_path.one' : 'ui.building.waits_trees.no_path.many') : one ? 'ui.building.waits_trees.one' : 'ui.building.waits_trees.many';
        return ctx.strings.get(key, { n: trees.length });
      }
    }
    if (!ctx.readers.has('11')) return '';
    const job = ctx.readers.of<JobsReader>('11').byKey(`build:${this.id}`);
    if (job === undefined || job.state !== 'blocked' || job.blockedReason === null) return '';
    return capitalize(jobBlockText(ctx, job).long);
  }

  // ---------- the lines ----------

  /** The panel's lines for its state now. `takeApart` is the screen's confirmed deconstruct. */
  lines(ctx: PanelContext, takeApart?: (id: EntityId) => void): BuildingLine[] {
    const reader = buildings(ctx);
    const view = this.view(ctx);
    const s = ctx.strings;
    if (reader === null || view === undefined) return [{ id: 'gone', text: s.get('ui.building.gone'), tone: 'dim' }];
    const letters = ctx.shiftLetters;
    const key = (letter: string, caption: string): string => `${acceleratorLabel(letter, letters)} ${caption}`;
    const out: BuildingLine[] = [];
    const name = this.name(ctx);
    if (this.mode === 'link') {
      out.push({ id: 'title', text: s.get('ui.building.link_title', { building: name }), tone: 'value' });
      for (const id of this.candidates(ctx)) {
        const state = reader.mechanismState(id);
        const target = state === '' ? this.name(ctx, id) : s.get('ui.building.target', { target: this.name(ctx, id), state: s.get(`ui.building.state.${state}`) });
        const tile = reader.get(id)?.origin;
        out.push({ id: `candidate:${id}`, text: tile === undefined ? target : s.get('ui.building.candidate', { target, z: ctx.readers.map.unpack(tile).z }), run: () => void this.linkTo(ctx, id), help: s.get('ui.building.link_help'), ...(tile === undefined ? {} : { tile }) });
      }
      return out;
    }
    if (this.mode === 'owner') {
      return ownerPickLines(ctx, name, this.owner(ctx), (id) => void this.assign(ctx, id));
    }
    if (this.mode === 'name') {
      const rows = slabNameRows(ctx);
      if (rows.length > 0 && slabState(ctx, view.itemId, true).action === 'name') {
        return [{ id: 'title', text: s.get('ui.slab.prompt'), tone: 'value' }, ...rows.map((row): BuildingLine => ({ id: `name:${row.dwarfId}`, text: row.text, help: s.get('ui.building.owner_help'),
          run: () => { this.mode = 'main'; nameSlab(ctx, view.itemId, row.dwarfId); } }))];
      }
      this.mode = 'main';
    }
    const tags = this.tags(ctx);
    const material = ctx.registry.table<{ id: string; name: string }>('materials').byIndex(view.material)?.name ?? '';
    const doomed = view.settings['deconstruct'] === true;
    const state = s.get(doomed ? 'ui.building.state.doomed' : view.settings['cold'] !== undefined ? 'ui.building.state.cold' : `ui.building.state.${view.state}`);
    // A floodgate and a drawbridge have no list of modes: whether it is open, or up, stands after what it is.
    const gate = (tags.includes('floodgate') || tags.includes('bridge')) && view.state === 'built' ? s.get(`ui.building.state.${reader.mechanismState(this.id)}`) : '';
    out.push({ id: 'title', text: name, tone: 'value', icon: buildingIcon(ctx.registry, view.typeId) });
    out.push({ id: 'state', text: [capitalize(material), state, gate].filter((part) => part !== '').join(' · '), tone: view.state === 'built' && !doomed ? 'text' : 'alert' });
    if (view.state === 'ruined') {
      // 14 § Carry the hearth: the old hearth after the fire has gone, or the new one before it has come.
      const cold = view.settings['cold'];
      if (cold === 'waits' || cold === 'left') out.push({ id: 'cold', text: s.get(`ui.building.hearth.${cold}`), tone: 'dim' });
      // 14 § Wrecks: a ruin's wreck does nothing; taken apart, it gives back what it still holds.
      else out.push({ id: 'wreck', text: s.get('ui.building.wreck', { returns: this.wreckReturns(ctx, view) }), tone: 'dim', help: s.get('ui.building.wreck_help') });
      out.push({ id: 'look', text: s.get('ui.building.look'), run: () => ctx.look(view.origin), help: s.get('ui.building.look_help') });
      if (takeApart !== undefined && !doomed) out.push({ id: 'take_apart', text: key('x', s.get('ui.building.take_apart')), key: 'x', run: () => takeApart(this.id), help: s.get('ui.building.take_apart_help') });
      return out;
    }
    if (view.state !== 'built') {
      const waiting = this.waiting(ctx);
      if (waiting !== '') out.push({ id: 'waiting', text: waiting, tone: 'alert' });
      const beds = otherBedsFor(ctx, this.id);
      if (beds !== null) out.push({ id: 'other_bed', text: key('w', beds.caption), key: 'w', run: () => { ctx.submit(beds.command); ctx.notice?.(beds.done); } });
      if (view.state === 'planned') {
        const priority = (view.settings['priority'] as number | undefined) ?? PRIORITY_DEFAULT;
        const head = s.get('ui.building.priority', { n: priority });
        const cells = [];
        for (let p = PRIORITY_MIN; p <= PRIORITY_MAX; p += 1) cells.push({ from: Array.from(head).length + 1 + (p - PRIORITY_MIN) * 2, cols: 2, run: () => void this.setPriority(ctx, p) });
        const digits = cells.map((_, k) => String(PRIORITY_MIN + k)).join(' ');
        out.push({ id: 'priority', text: `${head} ${digits}`, cells, help: s.get('ui.building.priority_help') });
      }
      out.push({ id: 'cancel', text: key('x', s.get('ui.building.cancel')), key: 'x', run: () => ctx.submit({ type: 'CancelBuilding', buildingId: this.id }) });
      return out;
    }
    // Doors, hatches and traps: the mode as a list, the current one marked.
    const trap = tags.some((tag) => tag.startsWith('trap:'));
    const modes = tags.includes('door') ? DOOR_MODE_ROWS : tags.includes('hatch') ? HATCH_MODE_ROWS : trap ? TRAP_MODE_ROWS : [];
    if (modes.length > 0) {
      const current = trap ? this.trapMode(ctx) ?? 'enemies' : view.mode;
      if (trap) {
        const status = this.defense(ctx)?.trapState(this.id) ?? null;
        if (status !== null) out.push({ id: 'trap', text: s.get('ui.building.trap_state', { state: s.get(`ui.building.state.${status}`) }), tone: status === 'armed' ? 'good' : 'alert' });
        // What it strikes with, and who sits in the cage it has sprung until that is carried off.
        const arms = (this.defense(ctx)?.trapArms(this.id) ?? []).map((id) => this.heldName(ctx, id)).filter((n) => n !== '');
        if (arms.length > 0) out.push({ id: 'trap_arms', text: s.get('ui.building.trap_arms', { items: arms.join(', ') }), tone: 'value' });
        const caught = tags.includes('trap:cage') ? (cagedCreatures(ctx.readers).find((c) => c.tile === view.origin)?.id ?? 0) : 0;
        if (caught !== 0) out.push({ id: 'caught', text: s.get('ui.building.trap_caught', { who: this.creatureCalled(ctx, caught) }), tone: 'value', run: () => ctx.inspect?.(caught) });
        // 19 § Trap kinds: spikes and a charge wait for their link, and do nothing under a foot.
        if (view.linkedIds.length === 0 && (tags.includes('trap:spike') || tags.includes('trap:blast'))) out.push({ id: 'trap_unlinked', text: s.get('ui.building.trap_unlinked'), tone: 'alert' });
        // 19 § Trap targeting: a ruin's old trap is no one's until a mode is set, and springs on anyone.
        if (current === 'anyone') out.push({ id: 'old_trap', text: s.get('ui.building.old_trap'), tone: 'alert', help: s.get('ui.building.old_trap_help') });
      } else if (tags.includes('door') && current === 'locked' && reader.doorOpen(this.id)) {
        out.push({ id: 'lock_wait', text: s.get('ui.building.lock_waiting'), tone: 'dim' });
      } else if (current === 'lock_on_alert') {
        // Under a Hearth alert and open yet, it waits for the dwarves outside (19 § Hearth alert retreat), and whoever else comes walks in.
        const waits = reader.mechanismState(this.id) !== 'locked' && ctx.readers.has('16') && ctx.readers.of<CombatReader>('16').alert() === 'hearth';
        out.push({ id: 'alert', text: s.get(view.settings['carryIn'] === true ? 'ui.building.alert_carry_in' : waits ? 'ui.building.alert_waiting' : reader.mechanismState(this.id) === 'locked' ? (view.settings['gaveUp'] === true ? 'ui.building.alert_gave_up' : 'ui.building.alert_locked') : 'ui.building.alert_open'), tone: waits ? 'alert' : 'dim' });
      }
      // 14 § Doors and hatches, breaking: what its material does in a siege.
      if (tags.includes('door')) {
        const cls = ctx.registry.table<{ id: string; class?: string }>('materials').byIndex(view.material)?.class ?? '';
        out.push({ id: 'ram', text: s.get(`ui.building.ram.${cls === 'wood' || cls === 'bone' ? 'wood' : cls === 'metal' ? 'metal' : 'stone'}`), tone: 'dim' });
      }
      out.push({ id: 'modes', text: s.get('ui.building.modes'), tone: 'key' });
      for (const mode of modes) {
        out.push({ id: `mode:${mode}`, text: `${mode === current ? '●' : '○'} ${s.get(`ui.building.mode.${mode}`)}`, run: () => void this.setMode(ctx, mode), help: s.get(`ui.building.mode_help.${tags.includes('hatch') && mode === 'open' ? 'hatch_open' : mode}`) });
      }
    }
    // 04 § Player-facing behavior: a door holds no water, and how long an open gate makes a field and not a lake.
    if (tags.includes('door')) out.push({ id: 'door_water', text: s.get('ui.building.door_water'), tone: 'dim' });
    if (tags.includes('floodgate')) out.push({ id: 'gate_water', text: s.get('ui.building.gate_water'), tone: 'dim' });
    if (tags.includes('lever')) {
      out.push({ id: 'lever', text: s.get('ui.building.lever_state', { state: s.get(`ui.building.state.${view.toggled ? 'on' : 'off'}`) }) });
      out.push({ id: 'pull', text: key('y', s.get('ui.building.pull_caption')), key: 'y', run: () => void this.pull(ctx), help: s.get('ui.building.pull_help') });
    }
    if (tags.includes('plate')) {
      const t = this.trigger(ctx);
      const row = this.triggerRow(ctx);
      const active = this.defense(ctx)?.plateActive(this.id) === true;
      out.push({ id: 'plate', text: s.get(active ? 'ui.building.plate_down' : 'ui.building.plate_up'), tone: active ? 'alert' : 'text' });
      out.push({ id: 'triggers', text: s.get('ui.building.triggers'), tone: 'key' });
      for (const spec of PLATE_ROWS) {
        out.push({ id: `trigger:${spec.id}`, text: `${spec.id === row ? '●' : '○'} ${s.get(`ui.building.trigger.${spec.id}`)}`, run: () => void this.setTrigger(ctx, spec.id), help: s.get('ui.building.trigger_help') });
      }
      out.push({
        id: 'amount',
        text: t.kind === 'creatures' ? s.get('ui.building.trigger_size', { n: t.minSize }) : s.get('ui.building.trigger_level', { n: t.level, max: PLATE_LEVEL_MAX }),
        help: s.get('ui.building.trigger_help'),
        cells: [{ from: 0, cols: 1, run: () => void this.stepTrigger(ctx, -1) }, { from: 2, cols: 1, run: () => void this.stepTrigger(ctx, 1) }],
      });
    }
    if (tags.includes('lever') || tags.includes('plate')) {
      out.push({ id: 'links', text: s.get('ui.building.links', { n: view.linkedIds.length }), tone: 'key' });
      for (const target of view.linkedIds) {
        const origin = reader.get(target)?.origin;
        const mech = reader.mechanismState(target);
        out.push({
          id: `target:${target}`,
          text: `→ ${mech === '' ? this.name(ctx, target) : s.get('ui.building.target', { target: this.name(ctx, target), state: s.get(`ui.building.state.${mech}`) })}`,
          run: () => { if (origin !== undefined) ctx.focusOn(origin); },
          help: s.get('ui.building.target_help'),
          ...(origin === undefined ? {} : { tile: origin }),
        });
      }
      const does = tags.includes('plate') ? this.plateDoes(ctx, view.linkedIds) : '';
      if (does !== '') out.push({ id: 'does', text: does });
      for (const pending of this.pendingLinks(ctx)) out.push({ id: `pending:${pending.target}`, text: `… ${this.name(ctx, pending.target)}: ${pending.text}`, tone: 'dim' });
      out.push({ id: 'link', text: key('i', s.get('ui.building.link_caption')), key: 'i', run: () => void this.startLink(ctx), help: s.get('ui.building.link_caption_help', { kinds: this.linkableWords(ctx) }) });
      if (view.linkedIds.length > 0) out.push({ id: 'unlink', text: key('r', s.get('ui.building.unlink_caption')), key: 'r', run: () => void this.unlink(ctx, this.cursorTarget(ctx)), help: s.get('ui.building.unlink_help') });
    } else if (view.linkedIds.length > 0) {
      // A target: what works it.
      out.push({ id: 'links', text: s.get('ui.building.linked_from'), tone: 'key' });
      for (const source of view.linkedIds) {
        const origin = reader.get(source)?.origin;
        out.push({ id: `source:${source}`, text: `← ${this.name(ctx, source)}`, run: () => { if (origin !== undefined) ctx.focusOn(origin); }, help: s.get('ui.building.target_help'), ...(origin === undefined ? {} : { tile: origin }) });
      }
    }
    if (tags.includes('cage')) {
      const occupant = this.occupant(ctx);
      const species = occupant === 0 ? undefined : ctx.readers.entities.get(occupant, C.Creature)?.species;
      const pictured = species === undefined ? null : creatureIcon(ctx.registry, species);
      out.push({ id: 'cage', text: occupant === 0 ? s.get('ui.building.cage_holds_none') : s.get('ui.building.cage_holds', { creature: this.creatureName(ctx, occupant) }), tone: occupant === 0 ? 'dim' : 'value',
        ...(pictured === null ? {} : { icon: pictured }) });
      // 19 § Caged creatures: it keeps what it wears, an artifact too.
      if (occupant !== 0) for (const a of carriedArtifacts(s, ctx.registry, ctx.readers, occupant)) out.push({ id: `cage_artifact:${a.itemId}`, text: s.get('ui.building.cage_artifact', { artifact: a.artifact }), tone: 'dim' });
      // 14 § Cages: what a built cage's occupant does there (the beetle jar, the spider ranch).
      const doing = view.state === 'built' ? this.cageWork(ctx, occupant) : '';
      if (doing !== '') out.push({ id: 'cage_work', text: s.get(doing), tone: 'dim' });
      out.push({ id: 'release', text: key('r', s.get('ui.building.release_caption')), key: 'r', run: () => this.release(ctx), help: s.get('ui.building.release_help') });
      if (this.tameable(ctx)) out.push({ id: 'tame', text: key('g', s.get('ui.building.tame_caption')), key: 'g', run: () => void this.tame(ctx), help: s.get('ui.building.tame_help') });
    }
    if (tags.includes('sleep') || tags.includes('coffin')) {
      const coffin = tags.includes('coffin');
      const owner = this.owner(ctx);
      const zone = coffin ? 0 : this.bedroom(ctx);
      let text: string;
      const stranger = coffin ? buildings(ctx)?.strangerIn(this.id) ?? null : null;
      if (stranger !== null) text = stranger.name === undefined ? s.get('ui.building.coffin_stranger_nameless') : s.get('ui.building.coffin_stranger', { name: stranger.name });
      else if (coffin && this.coffinTaken(ctx)) text = s.get('ui.building.coffin_holds');
      else if (!coffin && zone === 0) text = s.get('ui.building.owner_no_bedroom');
      else if (owner === 0) text = s.get(coffin ? 'ui.building.coffin_anyone' : 'ui.building.owner_none', { zone: zoneName(ctx, zone) });
      else text = s.get(coffin ? 'ui.building.coffin_for' : 'ui.building.owner_is', { dwarf: nameOf(ctx, owner), zone: zoneName(ctx, zone) });
      out.push({ id: 'owner', text, tone: owner === 0 ? 'dim' : 'value' });
      if (!coffin || !this.coffinTaken(ctx)) out.push({ id: 'choose', text: key('w', s.get(coffin ? 'ui.building.coffin_caption' : 'ui.building.owner_caption')), key: 'w', run: () => void this.startOwner(ctx), help: s.get(coffin ? 'ui.building.coffin_help' : 'ui.building.owner_caption_help') });
    }
    if (tags.includes('coffin') || tags.includes('memorial')) {
      const said = epitaphAt(ctx.readers, ctx.registry, s, this.id);
      if (said !== '') out.push({ id: 'epitaph', text: said });
      else if (tags.includes('memorial')) out.push(...this.slabLines(ctx, view.itemId, key));
    }
    // 13 § Artifacts, Furniture: whose likeness a named piece is, and what it does.
    const art = ctx.readers.entities.get(view.itemId, C.Item)?.art;
    const parts = art === undefined ? null : ctx.readers.of<ItemsReader>('13').artifactParts(view.itemId);
    if (art?.of !== undefined) out.push({ id: 'likeness', text: s.get('ui.look.artifact.likeness', { of: art.of }) });
    for (const part of parts === null ? [] : [...parts.traits, ...(parts.quirk === undefined ? [] : [parts.quirk])]) out.push({ id: `trait:${part.name}`, text: `${part.name}: ${part.line}` });
    // 14 § Special buildings: a built statue of glowstone is a lamp, and says what it lights.
    if (isLamp(view.typeId, ctx.registry.table<{ id: string }>('materials').byIndex(view.material)?.id)) out.push({ id: 'lamp', text: s.get('ui.building.lamp'), tone: 'good' });
    if (tags.includes('hive')) out.push(...this.hiveLines(ctx, view));
    out.push(...this.heldLines(ctx, key));
    if (tags.includes('container')) out.push(...this.containerLines(ctx, view, key));
    out.push({ id: 'look', text: s.get('ui.building.look'), run: () => ctx.look(view.origin), help: s.get('ui.building.look_help') });
    // 14 § Carry the hearth: the fire is not taken apart while dwarves live; what moves it is said instead.
    if (tags.includes('hearth') && ctx.readers.has('10') && ctx.readers.of<{ population(): number }>('10').population() > 0) {
      const why = buildings(ctx)?.hearthRefusal() ?? null;
      out.push({ id: 'home', text: s.get('ui.building.hearth.home'), tone: 'dim' });
      out.push({ id: 'carry', text: s.get(`ui.building.hearth.${why === null ? 'may_move' : why}`), tone: 'dim' });
    } else if (takeApart !== undefined && !doomed) out.push({ id: 'take_apart', text: key('x', s.get('ui.building.take_apart')), key: 'x', run: () => takeApart(this.id), help: s.get('ui.building.take_apart_help') });
    return out;
  }

  /** 24 § Building panel: a slab that remembers nobody says whose name it bears, or that it has none, and `[w]` has one cut (14 § Burial, A name on a slab). */
  private slabLines(ctx: PanelContext, itemId: EntityId, key: (letter: string, caption: string) => string): BuildingLine[] {
    const s = ctx.strings;
    const { text, alert, action } = slabState(ctx, itemId, true);
    const out: BuildingLine[] = [{ id: 'slab', text, tone: alert ? 'alert' : 'text' }];
    if (action !== null) out.push({ id: 'slab_name', key: 'w', text: key('w', s.get(`ui.slab.${action}_caption`)), help: s.get(`ui.slab.${action}_help`), run: () => this.startName(ctx, itemId) });
    return out;
  }

  /** `[w]` on a slab: the one dead dwarf who can be named is named at once, several are asked for, and an order is withdrawn. */
  private startName(ctx: PanelContext, itemId: EntityId): void {
    const rows = slabNameRows(ctx);
    if (slabState(ctx, itemId, true).action === 'withdraw') nameSlab(ctx, itemId, 0);
    else if (rows.length === 1) nameSlab(ctx, itemId, rows[0]?.dwarfId ?? 0);
    else if (rows.length > 1) {
      this.mode = 'name';
      this.holds.pick.release();
      this.pick.selected = 0;
      this.pick.scroll = 0;
    }
  }

  /** What a wreck gives back when it is taken apart (14 § Wrecks): "stone block ×1, log ×1", or "nothing". */
  private wreckReturns(ctx: PanelContext, view: BuildingView): string {
    const s = ctx.strings;
    const counts = new Map<string, number>();
    for (const unit of (view.settings['inputs'] as { type: string }[] | undefined) ?? []) counts.set(unit.type, (counts.get(unit.type) ?? 0) + 1);
    if (counts.size === 0) return s.get('ui.building.wreck_nothing');
    const items = ctx.registry.table<{ id: string; name: string }>('items');
    return [...counts].map(([type, n]) => s.get('ui.building.contents_type', { name: items.byId(type)?.name ?? type, n })).join(', ');
  }

  /**
   * 24 § Building panel: what a `container` building (the wagon, a chest) holds, with what lies in
   * the barrels and bags it holds: units by item type, one line per top category of the stocks tree
   * in its order; then `[v] see the items`, Look at the `Items` tab on the tile where they lie.
   */
  private containerLines(ctx: PanelContext, view: BuildingView, key: (letter: string, caption: string) => string): BuildingLine[] {
    const it = items(ctx);
    if (it === null) return [];
    const s = ctx.strings;
    const held = new Set<EntityId>();
    const walk = (holder: EntityId): void => {
      for (const id of it.inContainer(holder)) {
        if (held.has(id)) continue;
        held.add(id);
        walk(id);
      }
    };
    walk(this.id);
    if (view.itemId !== 0) walk(view.itemId);
    const groups = new Map<string, Map<number, number>>();
    // A thing with a name of its own is listed by it, after its category's types ("the skull of Hrolf Notchbrow").
    const named = new Map<string, string[]>();
    for (const id of held) {
      const rec = it.get(id);
      if (rec === undefined) continue;
      const top = stocksTopCategory(it.itemCategory(id));
      const types = groups.get(top) ?? new Map<number, number>();
      groups.set(top, types);
      const own = ownName(ctx, id, this.heldName(ctx, id));
      if (own === null) types.set(rec.type, (types.get(rec.type) ?? 0) + rec.count);
      else named.set(top, [...(named.get(top) ?? []), own]);
    }
    if (groups.size === 0) return [{ id: 'contents', text: s.get('ui.building.contents_none'), tone: 'dim' }];
    const rank = (category: string): number => {
      const k = CATEGORY_TREE.findIndex((node) => stocksCategory(node) === category);
      return k < 0 ? CATEGORY_TREE.length : k;
    };
    const out: BuildingLine[] = [{ id: 'contents', text: s.get('ui.building.contents'), tone: 'key' }];
    for (const top of [...groups.keys()].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))) {
      const types = [...(groups.get(top) ?? new Map<number, number>())].sort((a, b) => a[0] - b[0]);
      const own = named.get(top) ?? [];
      const n = types.reduce((sum, [, count]) => sum + count, 0) + own.length;
      const only = types.length === 1 && own.length === 0 && it.def(types[0]?.[0] ?? -1)?.name === top;
      const list = [...types.map(([type, count]) => s.get('ui.building.contents_type', { name: it.def(type)?.name ?? '', n: count })), ...own].join(', ');
      out.push({ id: `contents:${top}`, text: only ? s.get('ui.building.contents_one', { category: top, n }) : s.get('ui.building.contents_row', { category: top, n, types: list }), entries: true,
        icon: categoryIcon(ctx.registry, treeCategory(top)) });
    }
    // Why goods still wait in it (T-681).
    const wait = goodsWaiting(ctx.readers, this.id, view.itemId);
    if (wait !== null) {
      const urgent = ['no_stockpile', 'full', 'no_hauler', 'unreachable'].some((r) => (wait.counts.get(r as GoodsWaitReason) ?? 0) > 0);
      out.push({ id: 'wait', text: goodsWaitText(s, wait, false, ctx.readers), tone: urgent ? 'alert' : 'dim', help: s.get('ui.building.wait_help') });
    }
    const where = it.tileOf([...held][0] ?? 0);
    const tile = where >= 0 ? where : view.origin;
    out.push({ id: 'see_items', text: key('v', s.get('ui.building.see_items')), key: 'v', run: () => ctx.look(tile), help: s.get('ui.building.see_items_help') });
    return out;
  }

  /** 24 § Building panel: a candle stand's candles and the days its burning one has left (14 § Candle stands and lanterns). */
  private standLines(ctx: PanelContext, stand: StandView, wanted: readonly string[]): BuildingLine[] {
    const s = ctx.strings;
    const material = ctx.registry.table<{ id: string; name: string }>('materials').byId(stand.burning)?.name ?? stand.burning;
    // A dark stand says where its candles come from: the workshops whose recipes make what it wants.
    const where = whereMade(ctx.registry, wanted, s, ctx.readers);
    const dark = where === '' ? s.get('ui.building.stand_dark') : s.get('ui.building.stand_dark_where', { where });
    return [
      { id: 'stand:candles', text: s.get('ui.building.stand_candles', { n: stand.candles, max: STAND_CANDLES }), tone: stand.candles > 0 ? 'value' : 'dim', help: s.get('ui.building.stand_help'),
        ...(wanted[0] === undefined ? {} : { icon: matchIcon(ctx.registry, wanted[0]) }) },
      stand.burning === ''
        ? { id: 'stand:burning', text: dark, tone: 'alert', help: s.get('ui.building.stand_help') }
        : { id: 'stand:burning', text: s.get('ui.building.stand_burning', { material, n: stand.daysLeft }), tone: 'dim', help: s.get('ui.building.stand_help') },
    ];
  }

  /** 24 § Building panel: a hive's combs, its flowers in reach and what the season does (08 § Hives). */
  private hiveLines(ctx: PanelContext, view: BuildingView): BuildingLine[] {
    if (view.state !== 'built' || !ctx.readers.has('08')) return [];
    const animals = ctx.readers.of<AnimalsReader>('08');
    const s = ctx.strings;
    const flowers = animals.hiveFlowers(this.id);
    const combs = animals.hiveCombs(this.id);
    const short = flowers < HIVE_FLOWERS_MIN;
    const winter = ctx.readers.calendar.season === 3;
    const comb = matchIcon(ctx.registry, 'honeycomb');
    return [
      { id: 'hive:combs', text: s.get('ui.building.hive_combs', { n: combs, max: HIVE_CAPACITY }), tone: combs > 0 ? 'value' : 'dim', icon: comb },
      short
        ? { id: 'hive:flowers', text: s.get('ui.building.hive_short', { n: flowers, min: HIVE_FLOWERS_MIN, r: HIVE_FLOWER_RADIUS }), tone: 'alert', help: s.get('ui.building.hive_help') }
        : { id: 'hive:flowers', text: s.get('ui.building.hive_flowers', { n: flowers, r: HIVE_FLOWER_RADIUS }), tone: 'dim', help: s.get('ui.building.hive_help') },
      { id: 'hive:season', text: s.get(winter ? 'ui.building.hive_winter' : 'ui.building.hive_season', { days: HIVE_DAYS }), tone: 'dim' },
    ];
  }

  /** The links a mechanic has still to make from this lever or plate. */
  private pendingLinks(ctx: PanelContext): { target: EntityId; text: string }[] {
    if (!ctx.readers.has('11')) return [];
    const prefix = `link_mechanism:${this.id}:`;
    const seen = new Set<EntityId>();
    const out: { target: EntityId; text: string }[] = [];
    for (const job of ctx.readers.of<JobsReader>('11').list()) {
      if (!job.key.startsWith(prefix)) continue;
      const target = Number(job.key.slice(prefix.length).split(':')[0]);
      if (!Number.isFinite(target) || seen.has(target)) continue;
      seen.add(target);
      // Nobody has taken it up yet, and there is no mechanism to take.
      const none = job.inputs.length > 0 && (job.state === 'open' || job.blockedReason === 'missing_input') && ctx.readers.has('13') && ctx.readers.of<ItemsReader>('13').available('mechanism') === 0;
      out.push({ target, text: none ? ctx.strings.get('ui.building.link_needs') : job.state === 'blocked' && job.blockedReason !== null ? jobBlockText(ctx, job).short : ctx.strings.get('ui.building.link_pending') });
    }
    return out;
  }

  /** What a plate does to what is linked to it, pressed and let go (14 § Mechanisms and links): "Pressed: opens. Let go: shuts."; '' with no link. */
  private plateDoes(ctx: PanelContext, linked: readonly EntityId[]): string {
    const s = ctx.strings;
    const kinds = [['door', ['door', 'hatch']], ['floodgate', ['floodgate']], ['bridge', ['bridge']], ['spike', ['trap:spike']], ['cage', ['cage']], ['blast', ['trap:blast']]] as const;
    const has = kinds.filter(([, tags]) => linked.some((id) => this.tags(ctx, id).some((tag) => (tags as readonly string[]).includes(tag)))).map(([kind]) => kind);
    if (has.length === 0) return '';
    const on = listText(s, has.map((kind) => s.get(`ui.building.plate_on.${kind}`)), 'and');
    const off = has.filter((kind) => s.has(`ui.building.plate_off.${kind}`)).map((kind) => s.get(`ui.building.plate_off.${kind}`));
    return off.length === 0 ? s.get('ui.building.plate_does_once', { on }) : s.get('ui.building.plate_does', { on, off: listText(s, off, 'and') });
  }

  /** The linked target `[r] unlink` means: the cursor's, or the only one. */
  private cursorTarget(ctx: PanelContext): EntityId {
    const view = this.view(ctx);
    const line = this.selectable(this.lines(ctx))[this.list.selected];
    if (line !== undefined && line.id.startsWith('target:')) return Number(line.id.slice('target:'.length));
    return view !== undefined && view.linkedIds.length === 1 ? (view.linkedIds[0] as EntityId) : 0;
  }

  private selectable(lines: readonly BuildingLine[]): BuildingLine[] {
    return lines.filter((line) => line.run !== undefined);
  }

  private cursor(): ListState {
    return this.mode === 'main' ? this.list : this.pick;
  }

  /** The rows of `lines` that can be chosen, with the cursor on the one it stood on. */
  settle(lines: readonly BuildingLine[]): BuildingLine[] {
    const rows = this.selectable(lines);
    this.holds[this.mode === 'main' ? 'main' : 'pick'].follow(this.cursor(), rows.map((line) => line.id));
    return rows;
  }

  /** The line a test or a key means, by its id. Returns whether it ran. */
  activate(ctx: PanelContext, id: string, takeApart?: (id: EntityId) => void): boolean {
    const line = this.lines(ctx, takeApart).find((l) => l.id === id);
    if (line?.run === undefined) return false;
    line.run();
    return true;
  }

  /** The panel's keys: `↑` `↓` `Enter`, the accelerators, `1`–`9` (priority), `←` `→` (a plate's size or depth). */
  key(ctx: PanelContext, press: KeyPress, takeApart?: (id: EntityId) => void): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const k = press.key;
    const lines = this.lines(ctx, takeApart);
    const rows = this.settle(lines);
    const cursor = this.cursor();
    cursor.selected = Math.max(0, Math.min(rows.length - 1, cursor.selected));
    const up = k === 'ArrowUp' || k === '↑';
    const down = k === 'ArrowDown' || k === '↓';
    if (!press.shift && (up || down)) {
      if (rows.length === 0) return true;
      cursor.selected = Math.max(0, Math.min(rows.length - 1, cursor.selected + (up ? -1 : 1)));
      // Choosing a target: the map follows the cursor, so the player sees which door it is.
      const line = rows[cursor.selected];
      if (this.mode === 'link' && line !== undefined) {
        const origin = buildings(ctx)?.get(Number(line.id.slice('candidate:'.length)))?.origin;
        if (origin !== undefined) ctx.focusOn(origin);
      }
      return true;
    }
    if (k === 'Enter') {
      rows[cursor.selected]?.run?.();
      return true;
    }
    if (this.mode !== 'main') return false;
    const view = this.view(ctx);
    if (view?.state === 'planned' && /^[1-9]$/.test(k)) {
      this.setPriority(ctx, Number(k));
      return true;
    }
    const left = k === 'ArrowLeft' || k === '←';
    const right = k === 'ArrowRight' || k === '→';
    if (!press.shift && (left || right) && view?.state === 'built' && this.tags(ctx).includes('plate')) {
      this.stepTrigger(ctx, left ? -1 : 1);
      return true;
    }
    const letter = accel(ctx, press);
    if (letter === '') return false;
    // A coffin that holds a body does not offer the key, and says why to a player who presses it.
    if (letter === 'w' && view?.state === 'built' && this.tags(ctx).includes('coffin') && this.coffinTaken(ctx)) return this.startOwner(ctx) || true;
    // Nor does a cage offer to tame what cannot be tamed.
    if (letter === 'g' && this.tags(ctx).includes('cage') && this.occupant(ctx) !== 0 && !this.tameable(ctx)) return this.tame(ctx) === null;
    const line = lines.find((l) => l.key === letter && l.run !== undefined);
    if (line === undefined) return false;
    line.run?.();
    return true;
  }
}

/** Rows kept under the list for the cursor line's explanation. */
const HELP_ROWS = 3;

/** Rows a line without an action may wrap to: all it needs (the list scrolls). */
const WRAP_ROWS = Infinity;

/** The panel body (the title row is the sidebar's). */
export function drawBuildingPanel(s: Surface, rect: Rect, panel: BuildingPanel, ctx: PanelContext, takeApart?: (id: EntityId) => void): void {
  const lines = panel.lines(ctx, takeApart);
  panel.settle(lines);
  drawBuildingLines(s, rect, lines, panel.mode === 'main' ? panel.list : panel.pick);
}

/** Cells a line's picture takes in graphics mode: the icon and a blank. */
const ICON_COLS = 2;

/**
 * Shared list rendering for building and room owner choices. In graphics mode (24 § Graphical
 * interface › Graphical layouts) a line with a picture draws it in its first cell and its words two
 * cells in, and each line with an action is a row (the cursor's selected); glyph mode is unchanged.
 */
export function drawBuildingLines(s: Surface, rect: Rect, lines: readonly BuildingLine[], cursor: ListState): void {
  const t = s.theme;
  const tones: Record<Tone, typeof t.text> = { text: t.text, dim: t.dim, value: t.value, key: t.key, alert: t.alert, good: t.good };
  const graphics = s.mode === 'graphics';
  const rows = lines.filter((line) => line.run !== undefined);
  cursor.selected = Math.max(0, Math.min(Math.max(0, rows.length - 1), cursor.selected));
  const chosen = rows[cursor.selected];
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const height = Math.max(1, rect.rows - HELP_ROWS - 1);
  /** Where a line's words start: after its picture in graphics mode. */
  const indent = (line: BuildingLine): number => (graphics && line.icon !== undefined && line.cells === undefined ? ICON_COLS : 0);
  // A line that says something (no action) wraps, and so does a check box's, under its words; any other action keeps to one row.
  const shown: { line: BuildingLine; text: string; first: boolean }[] = [];
  for (const line of lines) {
    // An entry of a list keeps its words together (no-break spaces), so the line breaks between entries.
    const text = line.entries === true ? line.text.split(', ').map((entry) => entry.replace(/ /g, '\u00a0')).join(', ') : line.text;
    const parts = line.toggle !== undefined ? wrapHang(text, width - indent(line), 4) : line.run === undefined && line.cells === undefined ? wrapText(text, width - indent(line), WRAP_ROWS) : [line.text];
    parts.forEach((text, k) => shown.push({ line, text, first: k === 0 }));
  }
  const at = chosen === undefined ? 0 : shown.findIndex((entry) => entry.line === chosen);
  // Keep the cursor's line in view.
  if (at < cursor.scroll) cursor.scroll = at;
  if (at >= cursor.scroll + height) cursor.scroll = at - height + 1;
  cursor.scroll = Math.max(0, Math.min(Math.max(0, shown.length - height), cursor.scroll));
  for (let r = 0; r < height; r += 1) {
    const entry = shown[cursor.scroll + r];
    if (entry === undefined) break;
    const line = entry.line;
    const row = rect.row + r;
    const from = col + indent(line);
    if (graphics && line.run !== undefined) s.mark({ kind: 'row', rect: { col, row, cols: width, rows: 1 }, selected: line === chosen, marked: false });
    // Graphics mode: a check box's brackets are its switch, not a key.
    const box = graphics && entry.first && line.toggle !== undefined;
    const n = label(s, from, row, entry.text, { fg: tones[line.tone ?? 'text'], width: width - (from - col), ...(box ? { keys: false } : {}) });
    if (box) s.mark({ kind: 'toggle', rect: { col: from, row, cols: 3, rows: 1 }, on: line.toggle === true, look: 'switch' });
    if (line.run !== undefined) {
      const index = rows.indexOf(line);
      if (line === chosen) s.invert({ col: from, row, cols: Math.max(n, 1), rows: 1 });
      const run = line.run.bind(line);
      s.hit({ col, row, cols: width, rows: 1 }, () => { cursor.selected = index; run(); });
      if (line.tile !== undefined) s.place({ col, row, cols: width, rows: 1 }, line.tile);
    }
    if (from !== col && entry.first && line.icon !== undefined) drawIcon(s, col, row, line.icon);
    for (const cell of line.cells ?? []) s.hit({ col: col + cell.from, row, cols: cell.cols, rows: 1 }, () => cell.run());
  }
  const help = chosen?.help ?? lines.find((line) => line.help !== undefined && line.run === undefined)?.help;
  if (help === undefined) return;
  const top = rect.row + rect.rows - HELP_ROWS;
  wrapText(help, width, HELP_ROWS).forEach((text, k) => label(s, col, top + k, text, { fg: t.dim, width }));
}
