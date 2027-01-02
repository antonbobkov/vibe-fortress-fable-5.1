/**
 * `ui-screens/panels.md` §§ Orders, Add order, Workshop and `12` § Player-facing behavior.
 *
 * Work orders have a quantity (`docs/archive/ui-fixes/README.md` D-U5): adding an order opens the
 * picker (type-ahead filter, recipes grouped by output category with the recent ones first,
 * quantity, `once N` / `keep ≥ N`, material, and for a global order the workshop); in the list
 * `+`/`-` change the selected order's count, `[S-n]` adds, `[r]` repeats, and every order shows
 * its status. The recent recipes and the finished orders are presentation state: never saved.
 */
import { C, type WorkOrder, type Workshop } from '@core/components';
import { TileKind } from '@core/map3d';
import type { Command } from '@core/commands';
import { PRIORITY_DEFAULT, PRIORITY_MAX, PRIORITY_MIN, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { workshopHasWork } from '@core/workshop-use';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { KeyPress } from '@platform/input';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { CLOTH_KEPT, FOOD_KEPT, type RecipeRow, type StudyRow, type StudyView, type WorkshopsReader } from '@systems/workshops';
import type { JobsReader } from '@systems/jobs';
import { STANDING_ORDERS } from '@systems/jobs/constants';
import { STUDY_POINTS_BASE, STUDY_POINTS_PER_LEVEL } from '@systems/workshops/constants';
import type { PlantRow } from '@systems/plants';
import {
  ORDER_COUNT_BIG_STEP, ORDER_COUNT_MAX, ORDER_COUNT_MIN, ORDER_FINISHED_MAX, ORDER_KEEP_DEFAULT, ORDER_RECENT_MAX, GLOWCAP_PLOT_TILES } from '../constants';
import { inputStep } from '../input-step';
import { anyMaterialText, drinkOf, materialOptionText, orderMaterials, type MaterialOption } from '../order-materials';
import { jobLabor, jobWait } from '../job-wait';
import { buildCostText, onlyTraded, tradedText } from '../workshop-cost';
import { alternativesName, inputWords, trialInput, unitsFor, buildingName, capitalize, clothInStock, foodInStock, foodNeed, inputLack, itemName, lackItemName, jobBlockText, keepCounts, listText, lackHeld, lackText, materialKept, thingFirst, oreToFind, oreUnmarked, outOfReach, studyHostOf, waitingFor, withArticle, workshopBlockText, wrapHang, wrapText, zoneName } from '../messages';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import type { CardTone } from '../ui-marks';
import { asWritten, captionButtons, CursorHold, label, list, numberField, separator, textField, type CaptionRun, type ListState } from '../widgets';
import { shortDwarfName } from './military';
import { buildingIcon, creatureIcon, drawIcon, itemIcon, matchIcon, type IconCell } from './building';
import { accel, buildings, confirmThen, figure, whileWorldStands, type PanelContext } from './context';
import { SLAB_RECIPE, slabChoices, slabChoiceText } from './slab';
import { dwarvesOf, nameOf } from './units';
import { TITLE_IDS } from '../constants';
import { markPortrait } from '../graphical/portraits';
import { graphics, listIcons, rowMark } from './gfx';
import { sortByWords } from '../words-order';
import type { DwarvesReader } from '@systems/dwarves';
import { makerName, workedIdea } from '../inspiration';
import type { CombatReader } from '@systems/combat';

/** What tells the orders of a list from one another when others come and go: where, what and how, and which of the like. */
function orderKeys(entries: readonly OrderEntry[]): string[] {
  const seen = new Map<string, number>();
  return entries.map(({ workshopId, order }) => {
    const key = [workshopId, order.recipe, order.mode, order.materialFilter ?? '', order.targetType ?? '', order.memorialDwarfId ?? '', order.forZoneId ?? ''].join(':');
    const nth = seen.get(key) ?? 0;
    seen.set(key, nth + 1);
    return `${key}#${nth}`;
  });
}

export interface OrderEntry { workshopId: EntityId; index: number; order: WorkOrder }

/**
 * A study as the Workshop panel lists it under "Research" (12 § Studies): its row, its trial recipe,
 * its points, and whether a trial could run here now (`reason` as `isRunnable` gives it; `after` the
 * study that must be worked out first, when it is not).
 */
export interface WorkshopStudy {
  readonly row: StudyRow;
  readonly trial: RecipeRow;
  readonly view: StudyView;
  readonly runnable: boolean;
  readonly reason: string | null;
  readonly after: StudyRow | null;
}

/** A finished `once` order, kept as a `done` row so `[r]` can order it again. */
export interface FinishedOrder {
  workshopId: EntityId;
  recipeId: string;
  count: number;
  materialFilter: WorkOrder['materialFilter'];
  /** The dead dwarf the finished slab names (14 § Burial, A name on a slab). */
  memorialDwarfId?: EntityId;
}

export type OrderRow = { readonly kind: 'live'; readonly entry: OrderEntry } | { readonly kind: 'done'; readonly done: FinishedOrder };

/** What an order is doing now: `short` for its list row, `long` for the selected order's lines. */
export interface OrderStatus {
  readonly kind: 'in_progress' | 'queued' | 'done' | 'stocked' | 'waiting' | 'out_of_reach' | 'fuel' | 'no_workshop' | 'suspended' | 'no_magma' | 'no_worker' | 'other';
  readonly short: string;
  readonly long: string;
  /** It waits for the cloth kept for wounds alone (`[w]` lets it take it). */
  readonly clothKept?: true;
  /** The ore it waits for that is seen and not marked to be dug (`[Enter]` goes there). */
  readonly seen?: { readonly ore: string; readonly tile: TileIndex };
}

export type PickerField = 'recipe' | 'memorial' | 'quantity' | 'mode' | 'material' | 'where';

/** What the picker opens on (`[o] order N` of the build tool presets the item and the count, D-U6). */
export interface PickerPreset {
  /** The workshop the order is for; 0 or absent: a global order, with the workshop chosen in the picker. */
  readonly workshopId?: EntityId;
  readonly recipeId?: string;
  /** Select the first recipe that makes this item type. */
  readonly itemId?: string;
  readonly quantity?: number;
  /** The material filter's option id. */
  readonly material?: string;
}

/**
 * Whether the Add order filter finds a recipe of this name (`ui-keymap-and-screens.md` § Orders): its
 * letters run together ("brewdr" finds "Brew drink"), and a space in the filter matches a word break
 * only ("brew d", "ew dr", "easy m"); case, apostrophes and hyphens do not count.
 */
export function recipeFound(name: string, needle: string): boolean {
  if (needle === '') return true;
  const words = name.toLowerCase().replace(/[^a-z\s-]/g, '').replace(/[\s-]+/g, ' ').trim();
  return needle.includes(' ') ? ` ${words} `.includes(needle) : words.replace(/ /g, '').includes(needle);
}

/** Letters of a search in Add order before its note may call `hint_ore`: a first letter matches half the list. */
const ORE_HINT_LETTERS = 3;

/** Words a player types for what no recipe is named for (T-1643), and the outputs or inputs that they mean, by item category. */
const FILTER_MEANS: Readonly<Record<string, { readonly side: 'outputs' | 'inputs'; readonly under: string }>> = Object.freeze({
  beer: { side: 'outputs', under: 'drink' }, ale: { side: 'outputs', under: 'drink' }, food: { side: 'outputs', under: 'food/meal' },
  plant: { side: 'inputs', under: 'food/plant' }, plants: { side: 'inputs', under: 'food/plant' }, crop: { side: 'inputs', under: 'food/plant' }, crops: { side: 'inputs', under: 'food/plant' },
});

/** Whether the filter is a word for what this recipe makes or takes ("beer", "food", "plant"). */
function meansRecipe(ctx: PanelContext, recipe: RecipeRow, needle: string): boolean {
  const means = FILTER_MEANS[needle.trim()];
  if (means === undefined) return false;
  const table = ctx.registry.table<{ id: string; category?: string }>('items');
  const ids = means.side === 'outputs' ? recipe.outputs.map((o) => o.item) : recipe.inputs.flatMap((i) => i.match.split('|'));
  return ids.some((id) => { const c = table.byId(id)?.category ?? ''; return c === means.under || c.startsWith(`${means.under}/`); });
}

/** Whether the filter is the name of the one material this recipe makes its thing of: "deepfire" for "Distil spirits" (T-1740). */
function makesNamed(ctx: PanelContext, recipe: RecipeRow, needle: string): boolean {
  if (needle.trim().length < ORE_HINT_LETTERS) return false;
  const table = ctx.registry.table<{ id: string; name: string }>('materials');
  return recipe.outputs.some((o) => {
    const fixed = (o.material as { readonly fixed?: string } | undefined)?.fixed;
    return fixed !== undefined && recipeFound(table.byId(fixed)?.name ?? '', needle);
  });
}

/** Whether the filter begins a word of the name of a thing this recipe makes: "rune vial" for "Grind glowstone", as an order that waits names it (play-test 67); of a kind ("a craft"), of any thing it may turn out to be: "amulet" for "Stone crafts". */
function makesItem(ctx: PanelContext, recipe: RecipeRow, needle: string): boolean {
  const wanted = needle.trim();
  if (wanted.length < ORE_HINT_LETTERS) return false;
  const table = ctx.registry.table<{ id: string; name: string; tags?: readonly string[] }>('items');
  const named = (name: string): boolean => ` ${name.toLowerCase()}`.includes(` ${wanted}`);
  return recipe.outputs.some((o) => (table.has(o.item) ? named(table.byId(o.item)?.name ?? '') : table.where(`tag:${o.item}`, (row) => row.tags?.includes(o.item) === true).some((row) => named(row.name))));
}

/** The "Add order" picker's state (`ui-screens/panels.md` § Add order). */
export class OrderPicker {
  open = false;
  /** The type-ahead filter: lower-case letters, and single spaces that match a word break ({@link recipeFound}). */
  filter = '';
  /** `selected` counts recipes only; `scroll` counts drawn rows. */
  readonly list: ListState = { selected: 0, scroll: 0 };
  quantity = ORDER_COUNT_MIN;
  /** Digits are continuing the number just typed. */
  typing = false;
  /** The player typed a filter, moved the highlight or clicked a recipe, or the picker opened on a recipe: `Enter` may add it. */
  chosen = false;
  /** Rows of the recipe list as last drawn: what `PageUp` and `PageDown` move by. */
  height = 10;
  mode: WorkOrder['mode'] = 'once';
  /** The material filter's option id; `''` is any. */
  material = '';
  /** The recipe and material the picker opened on: that material is offered even where the recipe takes any. */
  asked: { readonly recipeId: string; readonly material: string } | null = null;
  /** A memorial slab's order: whose name is cut in it; 0: nobody's; null: not chosen (14 § Burial, A name on a slab). */
  memorial: EntityId | null = null;
  /** 0: any workshop of the recipe's type (a global order). */
  workshopId: EntityId = 0;
  /** Opened from a workshop: its recipes only, and the order is that workshop's. */
  fixed = false;
  /** Opened by the Workshop panel (`[n]`, a recipe): closed without ordering, it goes back there. */
  fromWorkshop = false;
  field: PickerField = 'recipe';
}

/** A row of Add order: a heading, a recipe or study to order, or a recipe not worked out yet, read only (12 § Studies). */
type PickerRow = RecipeGroupRow | { readonly unknown: RecipeRow; readonly study: StudyRow };

/** A row of a recipe list grouped by what it makes: a heading or a recipe. */
export type RecipeGroupRow = { readonly heading: string } | { readonly recipe: RecipeRow };

function clampCount(n: number): number {
  return Math.max(ORDER_COUNT_MIN, Math.min(ORDER_COUNT_MAX, n));
}

/**
 * What a `○` recipe lacks of the input its workshop waits for, as the recipe takes it: "no iron or
 * steel bar", "needs 5 iron or steel bars, 3 in stock", "4 glowstone rough gems at the depot"; null
 * when the reason names no input.
 */
function lackWords(ctx: PanelContext, reason: string | null, recipe?: RecipeRow): { readonly text: string; readonly held: boolean } | null {
  const lack = recipe === undefined ? null : inputLack(ctx, recipe, reason);
  if (lack !== null) return { text: lackText(ctx.strings, lack), held: lackHeld(lack) };
  const waiting = waitingFor(ctx, reason, recipe);
  return waiting === null ? null : { text: ctx.strings.get('ui.orders.lack.none', { item: waiting.item }), held: false };
}

/** A `○` recipe's missing input, from its workshop's waiting reason: "· no tallow", "· no fuel"; '' for any other reason. */
function missingNote(ctx: PanelContext, reason: string | null, recipe?: RecipeRow): string {
  if (reason === 'missing_input') return ctx.strings.get('ui.orders.pick.no_fuel');
  if (reason === CLOTH_KEPT) return ctx.strings.get('ui.orders.pick.cloth_kept');
  if (reason === FOOD_KEPT) return ctx.strings.get('ui.orders.pick.food_kept');
  const first = thingFirst(ctx, reason);
  if (first !== null) return ctx.strings.get('ui.orders.pick.thing_first', { recipe: first });
  const kept = materialKept(ctx, reason);
  if (kept !== null) return ctx.strings.get(kept.byName === true ? 'ui.orders.pick.material_by_name' : 'ui.orders.pick.material_kept', { material: kept.material, recipe: kept.recipe });
  const far = outOfReach(ctx, reason, recipe);
  if (far !== null) return ctx.strings.get('ui.orders.pick.out_of_reach', { item: far.item });
  const lack = lackWords(ctx, reason, recipe);
  return lack === null ? '' : ctx.strings.get('ui.orders.pick.no_input', { lack: lack.text });
}

/**
 * Add order's note for a `○` recipe whose workshop is built (`panels.md` § Add order): the input it
 * lacks and one step back. A recipe makes it: "· no tallow: render fat at a kitchen", with what that
 * recipe's own inputs lack and where they come from ("(needs fat from butchering)"); several recipes
 * make it: "· no thread: made at a loom"; none does: "· no fat (from butchering)". Nothing two steps away.
 */
export function chainNote(ctx: PanelContext, recipe: RecipeRow, reason: string | null): string {
  // Each row asks for its note when it is measured and again when it is drawn, and reading the recipes through for a maker is dear.
  return whileWorldStands(ctx, `chain-note:${recipe.id}:${reason ?? ''}`, () => chainNoteNow(ctx, recipe, reason));
}

function chainNoteNow(ctx: PanelContext, recipe: RecipeRow, reason: string | null): string {
  const s = ctx.strings;
  const waiting = waitingFor(ctx, reason, recipe);
  const lack = lackWords(ctx, reason, recipe);
  if (waiting === null || lack === null) return missingNote(ctx, reason, recipe);
  // Units that exist but cannot be used (at the depot, reserved) are the step: no maker is named.
  if (lack.held) return s.get('ui.orders.pick.no_input', { lack: lack.text });
  const of = { parts: waiting.match.split('|'), forRecipe: recipe.id };
  const any = inputStep(ctx, of);
  // Glass blocks are no mason's: a made input of one material names who makes it in that material.
  const material = recipe.inputs.find((input) => input.match === waiting.match)?.material;
  const step = any?.made === true && material !== undefined ? inputStep(ctx, { ...of, material }) : any;
  if (step === null) return s.get('ui.orders.pick.no_input', { lack: lack.text });
  return s.get(step.made ? 'ui.orders.pick.no_input_make' : 'ui.orders.pick.no_input_from', { lack: lack.text, step: step.text });
}

/**
 * The step back that every `○` recipe of one workshop's list shares (`panels.md` § Workshop): two or
 * more lacking the same input with the same {@link chainNote}, as a carpenter's with no log ("· no log
 * (from felling trees)"). Said once above the list, each row keeps its short "· no log". '' when the
 * notes differ, when fewer than two recipes lack anything, or when the note has no step back: null.
 */
function sharedNote(ctx: PanelContext, lacking: readonly { readonly recipe: RecipeRow; readonly reason: string | null }[]): { readonly note: string; readonly short: string } | null {
  const first = lacking[0];
  if (first === undefined || lacking.length < 2 || lacking.some((x) => x.reason !== first.reason)) return null;
  const note = chainNote(ctx, first.recipe, first.reason);
  const short = missingNote(ctx, first.reason, first.recipe);
  if (note === '' || note === short) return null;
  return lacking.every((x, k) => k === 0 || chainNote(ctx, x.recipe, x.reason) === note) ? { note, short } : null;
}

/** At most this many lines say what the selected order, or a workshop's first waiting one, waits for. */
const STATUS_ROWS = 5;

/** At most this many lines say a shared note; the last is cut at the list's width. */
const SHARED_NOTE_LINES = 3;

/** A shared note as the line above a list: "· no log (from felling trees)" → "No log (from felling trees)", wrapped. */
function sharedLines(shared: { readonly note: string } | null, width: number): string[] {
  return shared === null ? [] : wrapText(capitalize(shared.note.replace(/^·\s*/, '')), width, SHARED_NOTE_LINES);
}


/** `+`/`=` and `-`/`_` as a count step, ±10 with `Shift` (D-U5); 0 for any other key. */
export function countStep(press: KeyPress): number {
  const up = press.key === '+' || press.key === '=';
  const down = press.key === '-' || press.key === '_';
  if (!up && !down) return 0;
  const size = press.shift || press.key === '_' ? ORDER_COUNT_BIG_STEP : 1;
  return up ? size : -size;
}

/** A recipe that is not worked out yet, with the study that opens it and where: "Cage · opens with Animal keeping at the carpenter's workshop". */
function unknownText(ctx: PanelContext, row: { readonly unknown: RecipeRow; readonly study: StudyRow }): string {
  const workshop = (ctx.registry.table<{ id: string; name: string }>('buildings').byId(row.unknown.workshop)?.name ?? row.unknown.workshop.replace(/_/g, ' ')).toLowerCase();
  return ctx.strings.get('ui.orders.pick.unknown', { recipe: row.unknown.name, study: row.study.name, workshop });
}

export class OrdersPanel {
  readonly list: ListState = { selected: 0, scroll: 0 };
  /** The cursor stays on its order as others are done, made or moved. */
  private readonly hold = new CursorHold<unknown>();
  /** An order `Shift+↑↓` moved, whose new place the queue shows from the next tick on. */
  private moved: { readonly key: string; readonly until: number } | null = null;
  readonly picker = new OrderPicker();
  private readonly workshopLists = new Map<EntityId, ListState>();

  workshopList(id: EntityId): ListState {
    let state = this.workshopLists.get(id);
    if (state === undefined) { state = { selected: 0, scroll: 0 }; this.workshopLists.set(id, state); }
    return state;
  }
  readonly materials: ListState = { selected: 0, scroll: 0 };
  materialOpen = false;
  /** The orders the list showed at its last drawing: what `PageUp` and `PageDown` move by. */
  shown = 1;
  /**
   * Graphics mode: the standing orders are shown as their switches, or folded to one line under
   * the selected order's (`panels.md` § Orders). Presentation state, folded in a new game.
   */
  standingOpen = false;
  /** The workshop whose orders the list shows; 0: every order in the fortress. */
  workshopId: EntityId = 0;
  /** Recipe ids ordered through the picker, newest first. */
  recent: string[] = [];
  /** The Add order search has said that ore is needed (`hint_ore`). */
  oreWanted = false;
  /** Finished once orders, newest first. */
  finished: FinishedOrder[] = [];
  /**
   * The order Add order placed last (T-1169), by its workshop (0: a global order) and recipe: the
   * Workshop panel lights it in its Orders rows, and the Orders list selects it. Presentation state.
   */
  added: { readonly workshopId: EntityId; readonly recipeId: string } | null = null;
  /** The Orders list selects {@link added} once its order stands in the queue (a running game adds it at the next tick). */
  private selectAdded = false;
  /** What was asked for per workshop and recipe, oldest first, so a finished order repeats with its count. */
  private readonly placed = new Map<string, { count: number; materialFilter: WorkOrder['materialFilter'] }[]>();

  /** Remember an order this panel placed. */
  private ask(workshopId: EntityId, recipeId: string, count: number, materialFilter: WorkOrder['materialFilter']): void {
    const key = `${workshopId}:${recipeId}`;
    this.placed.set(key, [...(this.placed.get(key) ?? []), { count, materialFilter }]);
  }
  /** The count the newest order of a workshop and recipe was placed with, or 0. */
  private asked(workshopId: EntityId, recipeId: string): number {
    return this.placed.get(`${workshopId}:${recipeId}`)?.at(-1)?.count ?? 0;
  }

  /** The picker is open (the Esc chain closes it first). */
  get adding(): boolean { return this.picker.open; }

  reader(ctx: PanelContext): WorkshopsReader | null { return ctx.readers.has('12') ? ctx.readers.of<WorkshopsReader>('12') : null; }
  private buildings(ctx: PanelContext): BuildingsReader | null { return ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null; }

  entries(ctx: PanelContext, scope: EntityId = this.workshopId): OrderEntry[] {
    const reader = this.reader(ctx);
    if (reader === null) return [];
    const indices = new Map<EntityId, number>();
    return reader.allOrders().filter(({ workshopId }) => scope === 0 || workshopId === scope).map(({ workshopId, order }) => {
      const index = indices.get(workshopId) ?? 0;
      indices.set(workshopId, index + 1);
      return { workshopId, index, order };
    });
  }

  /** The list's rows: the live orders, then the finished ones. */
  rows(ctx: PanelContext): OrderRow[] {
    const done = this.finished.filter((f) => this.workshopId === 0 || f.workshopId === this.workshopId);
    const entries = this.entries(ctx);
    const keys = orderKeys(entries);
    if (this.moved !== null && (keys[this.list.selected] === this.moved.key || ctx.readers.calendar.tick > this.moved.until)) this.moved = null;
    if (this.moved !== null) this.hold.release();
    else this.hold.follow(this.list, [...keys, ...done]);
    return [...entries.map((entry): OrderRow => ({ kind: 'live', entry })), ...done.map((d): OrderRow => ({ kind: 'done', done: d }))];
  }
  selectedRow(ctx: PanelContext): OrderRow | undefined { return this.rows(ctx)[this.list.selected]; }

  /** Where {@link added} stands in a workshop's queue (0: the global orders): the newest order of its recipe there, or -1. */
  addedIndex(ctx: PanelContext, workshopId: EntityId): number {
    const added = this.added;
    const reader = this.reader(ctx);
    if (added === null || added.workshopId !== workshopId || reader === null) return -1;
    const queue = workshopId === 0 ? reader.globalOrders() : reader.ordersOf(workshopId);
    for (let k = queue.length - 1; k >= 0; k -= 1) if (reader.recipe((queue[k] as WorkOrder).recipe)?.id === added.recipeId) return k;
    return -1;
  }

  /** The list selects the order Add order placed, once it stands in the queue (T-1169, `panels.md` § Add order). */
  settleSelection(ctx: PanelContext): void {
    if (!this.selectAdded || this.added === null) return;
    const index = this.addedIndex(ctx, this.added.workshopId);
    if (index < 0) return;
    const at = this.rows(ctx).findIndex((row) => row.kind === 'live' && row.entry.workshopId === this.added?.workshopId && row.entry.index === index);
    if (at >= 0) this.list.selected = at;
    this.selectAdded = false;
  }

  /**
   * The live orders that have no job and why, as the Orders panel shows them (the Jobs panel's "Orders waiting"): the whole
   * fortress's, whichever workshop's list Orders last showed. `index` is the row {@link showOrder} takes, `key` the order's own.
   */
  waiting(ctx: PanelContext): { readonly index: number; readonly text: string; readonly key: string }[] {
    const out: { index: number; text: string; key: string }[] = [];
    const entries = this.entries(ctx, 0);
    const keys = orderKeys(entries);
    entries.forEach((entry, index) => {
      const row: OrderRow = { kind: 'live', entry };
      const kind = this.status(ctx, row).kind;
      if (kind === 'in_progress' || kind === 'queued' || kind === 'stocked' || kind === 'done') return;
      out.push({ index, text: this.rowText(ctx, row), key: keys[index] as string });
    });
    return out;
  }
  /** Every order of the fortress, the cursor on the row `index`. */
  showOrder(index: number): void {
    this.workshopId = 0;
    this.list.selected = index;
    this.hold.release();
  }
  /** The selected live order. */
  selected(ctx: PanelContext): OrderEntry | undefined {
    const row = this.selectedRow(ctx);
    return row?.kind === 'live' ? row.entry : undefined;
  }
  /** The recipe of the selected live order: the one its material list offers materials for. */
  selectedRecipe(ctx: PanelContext): RecipeRow | undefined {
    const entry = this.selected(ctx);
    return entry === undefined ? undefined : this.reader(ctx)?.recipe(entry.order.recipe);
  }

  move(delta: number, ctx: PanelContext): void {
    if (this.picker.open) {
      const count = this.pickerRecipes(ctx).length;
      this.picker.list.selected = Math.max(0, Math.min(Math.max(0, count - 1), this.picker.list.selected + delta));
      if (delta !== 0) this.picker.chosen = true;
      this.syncWhere(ctx);
      return;
    }
    this.selectAdded = false;
    this.list.selected = Math.max(0, Math.min(Math.max(0, this.rows(ctx).length - 1), this.list.selected + delta));
  }

  // ---------- the picker ----------

  /** Whether a building type does a workshop type's work: that type itself, or its magma variant (12 § Workshops). */
  private doesWorkOf(ctx: PanelContext, typeId: string, type: string): boolean {
    return typeId === type || ctx.registry.table<{ id: string; magmaVariantOf?: string }>('buildings').byId(typeId)?.magmaVariantOf === type;
  }

  /** The built workshops of a type, its magma variant's among them, by id. */
  workshopsOfType(ctx: PanelContext, type: string): EntityId[] {
    const b = this.buildings(ctx);
    if (b === null) return [];
    return whileWorldStands(ctx, `workshops:${type}`, () => (ctx.readers.entities.with(C.Workshop) as EntityId[]).filter((id) => this.doesWorkOf(ctx, b.get(id)?.typeId ?? '', type)).sort((x, y) => x - y));
  }

  /** The workshops of a type that are placed, built or not, its magma variant's among them; a ruin's wreck (14 § Wrecks) is none. */
  private placedOfType(ctx: PanelContext, type: string): EntityId[] {
    const b = this.buildings(ctx);
    if (b === null) return [];
    return b.types().filter((row) => this.doesWorkOf(ctx, row.id, type)).flatMap((row) => b.byType(row.id)).filter((id) => b.get(id)?.state !== 'ruined');
  }

  /**
   * The recipes the picker could offer: the workshop's own, or every recipe some workshop type runs;
   * `known` true those the fortress knows, false those it has not worked out (12 § Studies).
   */
  private candidates(ctx: PanelContext, known = true): RecipeRow[] {
    const reader = this.reader(ctx);
    if (reader === null) return [];
    const all = this.picker.fixed
      ? reader.recipesFor(this.buildings(ctx)?.get(this.picker.workshopId)?.typeId ?? '').slice()
      : ctx.registry.table<{ id: string }>('recipes').ids().map((id) => reader.recipe(id))
        .filter((r): r is RecipeRow => r !== undefined && reader.recipesFor(r.workshop).some((allowed) => allowed.id === r.id));
    return all.filter((r) => reader.knowsRecipe(r.id) === known);
  }

  /** The studies the picker offers (12 § Studies): those not done, of the workshop's type or of every type, as their trial recipes. */
  private studyCandidates(ctx: PanelContext): RecipeRow[] {
    const reader = this.reader(ctx);
    if (reader === null || !reader.studying() || !ctx.registry.hasTable('studies')) return [];
    const type = this.picker.fixed ? this.buildings(ctx)?.get(this.picker.workshopId)?.typeId ?? '' : null;
    const ids = type !== null ? reader.studiesAt(type) : ctx.registry.table<StudyRow>('studies').ids().filter((id) => reader.study(id)?.done === false);
    return ids.map((id) => reader.recipe(`study:${id}`)).filter((r): r is RecipeRow => r !== undefined);
  }

  /** A study's `after` study when it is not done yet, else null. */
  private studyAfter(ctx: PanelContext, recipe: RecipeRow): StudyRow | null {
    const row = this.studyOf(ctx, recipe.id);
    const reader = this.reader(ctx);
    if (row?.after === undefined || reader === null || reader.study(row.after)?.done !== false) return null;
    return ctx.registry.table<StudyRow>('studies').byId(row.after) ?? null;
  }

  /** A recipe's group: the top category of what it makes ("Furniture", "Food"). */
  private categoryOf(ctx: PanelContext, recipe: RecipeRow): string {
    const item = recipe.outputs[0]?.item;
    const category = item === undefined ? undefined : ctx.registry.table<{ id: string; category?: string }>('items').byId(item)?.category;
    const top = category?.split('/')[0];
    return top === undefined || top === '' ? ctx.strings.get('ui.orders.picker.other') : capitalize(top.replace(/_/g, ' '));
  }

  /**
   * The picker's rows: "Recent" first, then one group per output category, the filter applied; in a
   * fortress that studies, then its studies under "Research", and, while a filter is typed, the
   * recipes it matches that are not worked out yet, each naming the study that opens it (12 § Studies).
   */
  pickerRows(ctx: PanelContext): readonly PickerRow[] {
    const p = this.picker;
    return whileWorldStands(ctx, `picker-rows:${p.fixed ? 1 : 0}:${p.workshopId}:${this.recent.join()}:${p.filter}`, () => this.pickerRowsNow(ctx));
  }

  private pickerRowsNow(ctx: PanelContext): PickerRow[] {
    const needle = this.picker.filter;
    const match = (r: RecipeRow): boolean => recipeFound(r.name, needle) || meansRecipe(ctx, r, needle) || makesNamed(ctx, r, needle) || makesItem(ctx, r, needle);
    // Within a filter's matches: what a built workshop can make now, then what lacks an input, then what has no workshop;
    // of each, what begins with the typed letters first ("table": the table before the bone table).
    const ranked = (rows: RecipeRow[]): RecipeRow[] => (needle === '' ? rows
      : rows.map((r, k) => ({ r, k, rank: this.matchRank(ctx, r) })).sort((a, b) => a.rank - b.rank || a.k - b.k).map((x) => x.r));
    // Opened from a workshop, its locked recipes go toward the bottom, as the Workshop panel lists them.
    const can = this.picker.workshopId !== 0 ? (r: RecipeRow): boolean => this.makeable(ctx, r) : undefined;
    const out: PickerRow[] = this.groupRecipes(ctx, ranked(sortByWords(this.candidates(ctx).filter(match), (r) => r.name)), this.recent, can);
    // The heading's own word lists every study: "research" is the name of none.
    const heading = ctx.strings.get('ui.orders.picker.to_work_out');
    const allStudies = needle.length >= 3 && heading.toLowerCase().startsWith(needle);
    const studies = ranked(this.studyCandidates(ctx).filter((r) => allStudies || match(r)));
    if (studies.length > 0) out.push({ heading }, ...studies.map((recipe) => ({ recipe })));
    if (needle !== '' && this.reader(ctx)?.studying() === true) {
      const table = ctx.registry.hasTable('studies') ? ctx.registry.table<StudyRow>('studies') : null;
      const unknown = this.candidates(ctx, false).filter(match).flatMap((recipe) => {
        const study = table?.ids().map((id) => table.byId(id) as StudyRow).find((row) => row.recipes?.includes(recipe.id) === true);
        return study === undefined ? [] : [{ unknown: recipe, study }];
      });
      if (unknown.length > 0) out.push({ heading: ctx.strings.get('ui.orders.picker.not_worked_out') }, ...unknown);
    }
    return out;
  }

  /**
   * Shared category headings and ordering for the picker and finished workshop. With `can` (the Workshop
   * panel's: what this workshop can make now), the locked recipes go toward the bottom: the categories with
   * a recipe it can make come first, then the others, each in the categories' order; within a category
   * the recipes it can make come first, each part in the order given (A to Z by name, `panels.md` § Workshop).
   */
  groupRecipes(ctx: PanelContext, all: readonly RecipeRow[], recentIds: readonly string[] = [], can?: (recipe: RecipeRow) => boolean): RecipeGroupRow[] {
    const out: RecipeGroupRow[] = [];
    const recent = recentIds.map((id) => all.find((r) => r.id === id)).filter((r): r is RecipeRow => r !== undefined);
    if (recent.length > 0) {
      out.push({ heading: ctx.strings.get('ui.orders.picker.recent') });
      for (const recipe of recent) out.push({ recipe });
    }
    const groups = new Map<string, RecipeRow[]>();
    for (const recipe of all) {
      const category = this.categoryOf(ctx, recipe);
      const rows = groups.get(category) ?? [];
      rows.push(recipe);
      groups.set(category, rows);
    }
    let categories = Array.from(groups.keys()).sort();
    if (can !== undefined) {
      const open = (c: string): boolean => (groups.get(c) as RecipeRow[]).some(can);
      categories = [...categories.filter(open), ...categories.filter((c) => !open(c))];
      for (const c of categories) {
        const rows = groups.get(c) as RecipeRow[];
        groups.set(c, [...rows.filter(can), ...rows.filter((r) => !can(r))]);
      }
    }
    for (const category of categories) {
      out.push({ heading: category });
      for (const recipe of groups.get(category) as RecipeRow[]) out.push({ recipe });
    }
    return out;
  }

  /** The Workshop panel's recipe list: its recipes grouped by category, the locked ones (`○`) toward the bottom. */
  workshopGroups(ctx: PanelContext, id: EntityId): RecipeGroupRow[] {
    const reader = this.reader(ctx);
    // A to Z by name within each category (`panels.md` § Workshop).
    const recipes = sortByWords(this.workshopRecipes(ctx, id), (r) => r.name);
    if (reader === null) return this.groupRecipes(ctx, recipes);
    const runnable = new Map(recipes.map((recipe) => [recipe.id, reader.isRunnable(recipe.id, id).runnable]));
    return this.groupRecipes(ctx, recipes, [], (recipe) => runnable.get(recipe.id) === true);
  }
  pickerRecipes(ctx: PanelContext): RecipeRow[] {
    return this.pickerRows(ctx).flatMap((row) => ('recipe' in row ? [row.recipe] : []));
  }
  pickerRecipe(ctx: PanelContext): RecipeRow | undefined { return this.pickerRecipes(ctx)[this.picker.list.selected]; }

  /**
   * The highlight after the filter changes: the first listed recipe of the best rank, so that what a
   * workshop can make now is chosen before what lacks an input, and that before what has no workshop.
   */
  private bestMatch(ctx: PanelContext): number {
    const recipes = this.pickerRecipes(ctx);
    let best = 0;
    let bestRank = Number.POSITIVE_INFINITY;
    recipes.forEach((recipe, index) => {
      const rank = this.matchRank(ctx, recipe);
      if (rank < bestRank) { bestRank = rank; best = index; }
    });
    return best;
  }

  /** Whether a workshop can run a recipe now, and what it waits for if not: a list asks it several times a row. */
  private runs(ctx: PanelContext, reader: WorkshopsReader, recipe: RecipeRow, id: EntityId): { runnable: boolean; reason: string | null } {
    return whileWorldStands(ctx, `runs:${recipe.id}:${id}`, () => reader.isRunnable(recipe.id, id));
  }

  /** 0: a built workshop can make it now; 1: its workshop exists but lacks an input; 2: no such workshop is built. */
  rank(ctx: PanelContext, recipe: RecipeRow): number {
    // The order must not depend on the workshop chosen in the picker, or choosing one would move the recipe.
    const reader = this.reader(ctx);
    const where = this.picker.fixed ? [this.picker.workshopId] : this.workshopsOfType(ctx, recipe.workshop);
    if (reader !== null && where.some((id) => this.runs(ctx, reader, recipe, id).runnable)) return 0;
    return where.length > 0 ? 1 : 2;
  }

  /** {@link rank}, and within a rank the recipes whose names begin with what is typed first. */
  private matchRank(ctx: PanelContext, recipe: RecipeRow): number {
    return this.rank(ctx, recipe) * 2 + (recipe.name.toLowerCase().startsWith(this.picker.filter.trim()) ? 0 : 1);
  }

  /**
   * What the picker says after a recipe no workshop can run now (`panels.md` § Add order): with no
   * workshop of its type built, "· no kitchen", or "· kitchen not built yet" while one is placed;
   * with one built, the input it lacks, "· no tallow", or "· no fuel".
   */
  pickerNote(ctx: PanelContext, recipe: RecipeRow): string {
    const note = this.pickerWait(ctx, recipe);
    const food = this.foodNote(ctx, recipe);
    return food === '' ? note : note === '' ? food : `${note} ${food}`;
  }

  /**
   * A recipe that turns food into what is not food (12 § Food kept for eating: a brew, a draught)
   * says so in the picker (`panels.md` § Add order): "· takes plants you could eat (69 food, the hall
   * eats 49 a season)"; '' for any other recipe.
   */
  foodNote(ctx: PanelContext, recipe: RecipeRow): string {
    return whileWorldStands(ctx, `food-note:${recipe.id}`, () => this.foodNoteNow(ctx, recipe));
  }

  private foodNoteNow(ctx: PanelContext, recipe: RecipeRow): string {
    const reader = this.reader(ctx);
    const at = reader?.foodInputs(recipe.id)[0];
    const input = at === undefined ? undefined : recipe.inputs[at];
    if (input === undefined) return '';
    const [stock, need] = this.food(ctx);
    // A hall with no dwarves eats nothing: no note.
    if (need === 0) return '';
    return ctx.strings.get('ui.orders.pick.eats_food', { input: inputWords(ctx, input, 2), food: stock, need });
  }

  /** The food in stock and a season's eating (24 § Alerts' counts), read once however many recipes ask. */
  private food(ctx: PanelContext): readonly [stock: number, need: number] {
    return whileWorldStands(ctx, 'food', () => [foodInStock(ctx), foodNeed(ctx)] as const);
  }

  /** Whether the fortress has less than a season's eating (24 § Alerts' count): the picker's food note is then in the alert colour. */
  foodShort(ctx: PanelContext): boolean {
    const [stock, need] = this.food(ctx);
    return stock < need;
  }

  /** {@link pickerNote}'s wait: what keeps a recipe from running now. */
  pickerWait(ctx: PanelContext, recipe: RecipeRow): string {
    const s = ctx.strings;
    // A study (12 § Studies): ordered already, or waiting for another to be worked out first.
    const study = this.studyOf(ctx, recipe.id);
    if (study !== undefined && this.reader(ctx)?.study(study.id)?.orderedAt !== null) return s.get('ui.orders.pick.study_ordered');
    const after = this.studyAfter(ctx, recipe);
    if (after !== null) return s.get('ui.workshop.study_after', { study: after.name });
    const workshop = (ctx.registry.table<{ id: string; name: string }>('buildings').byId(recipe.workshop)?.name ?? recipe.workshop.replace(/_/g, ' ')).toLowerCase();
    const rank = this.rank(ctx, recipe);
    if (rank === 2) {
      const placed = this.placedOfType(ctx, recipe.workshop);
      return placed.length > 0 ? this.buildWait(ctx, placed, workshop) : s.get('ui.orders.pick.no_workshop', { workshop });
    }
    const reader = this.reader(ctx);
    if (rank === 0 || reader === null || this.makeable(ctx, recipe)) return '';
    const where = this.picker.fixed ? [this.picker.workshopId] : this.workshopsOfType(ctx, recipe.workshop);
    return chainNote(ctx, recipe, this.runs(ctx, reader, recipe, where[0] as EntityId).reason);
  }

  /** `hint_ore` (24 § Hints): whether a typed search has highlighted a recipe whose note says that ore is needed. */
  private oreAsked(ctx: PanelContext, recipe: RecipeRow | null | undefined): boolean {
    if (recipe === null || recipe === undefined || this.picker.filter.trim().length < ORE_HINT_LETTERS) return false;
    return new RegExp(`\\b${itemName(ctx.registry, ctx.strings, 'ore')}\\b`).test(this.pickerWait(ctx, recipe));
  }

  /** Kept at each drawing of the picker, for the screen to show the hint after it. */
  noteOre(ctx: PanelContext, recipe: RecipeRow | null | undefined): void {
    if (!this.oreWanted && this.oreAsked(ctx, recipe)) this.oreWanted = true;
  }

  /**
   * A placed workshop that is not built: "· kiln not built yet", or, when its build job has waited
   * more than a day unclaimed, how long and why ("· kiln not built: waiting 41 days for a builder"),
   * from {@link jobWait} for an open job and the block's reason for a blocked one. Of several placed,
   * the one waiting longest. One whose build waits for grown trees on its site to fall (14 § Placement)
   * has no job yet: when every placed one waits so, the note counts the trees of the nearest to being
   * built ("· carpenter's workshop not built: 2 trees to fell first"), as its panel does.
   */
  private buildWait(ctx: PanelContext, all: readonly EntityId[], workshop: string): string {
    const s = ctx.strings;
    const plain = s.get('ui.orders.pick.not_built', { workshop });
    const trees = (id: EntityId): number => (this.buildings(ctx)?.get(id)?.footprint ?? []).filter((t) => ctx.readers.map.kindAt(t) === TileKind.Tree).length;
    const counts = all.map(trees);
    if (counts.every((n) => n > 0)) {
      const n = Math.min(...counts);
      return s.get(n === 1 ? 'ui.orders.pick.build_wait.trees.one' : 'ui.orders.pick.build_wait.trees.many', { workshop, n });
    }
    const placed = all.filter((_, i) => counts[i] === 0);
    if (!ctx.readers.has('11')) return plain;
    const jobs = ctx.readers.of<JobsReader>('11');
    const waiting = placed.map((id) => jobs.byKey(`build:${id}`))
      .filter((job): job is NonNullable<typeof job> => job !== undefined && job.workerId === 0 && (job.state === 'open' || job.state === 'blocked'))
      .sort((a, b) => a.createdTick - b.createdTick || a.id - b.id);
    // Any placed one being built, or none waiting a day: no wait to tell.
    const job = waiting[0];
    if (job === undefined || waiting.length < placed.length) return plain;
    const age = ctx.readers.calendar.tick - job.createdTick;
    if (age <= TICKS_PER_DAY) return plain;
    const n = Math.floor(age / TICKS_PER_DAY);
    const days = s.get(n === 1 ? 'ui.orders.pick.days.one' : 'ui.orders.pick.days.many', { n });
    if (job.state === 'blocked') {
      return job.blockedReason === null ? plain : s.get('ui.orders.pick.build_wait.blocked', { workshop, days, why: jobBlockText(ctx, job).short });
    }
    const why = jobWait(ctx, job);
    if (why === null) return plain;
    const labor = ctx.registry.table<{ id: string; name: string }>('labors').byId(jobLabor(ctx, job))?.name.toLowerCase() ?? '';
    return s.get(`ui.orders.pick.build_wait.${why.reason}`, { workshop, days, labor });
  }

  /** Whether some workshop the order could go to can run the recipe now; a study's `after` worked out first. */
  makeable(ctx: PanelContext, recipe: RecipeRow): boolean {
    const reader = this.reader(ctx);
    if (reader === null || this.studyAfter(ctx, recipe) !== null) return false;
    const where = this.picker.workshopId !== 0 ? [this.picker.workshopId] : this.workshopsOfType(ctx, recipe.workshop);
    return where.some((id) => this.runs(ctx, reader, recipe, id).runnable);
  }

  /** Where the picked recipe's order can go: any workshop of its type (0), or one of them. */
  whereOptions(ctx: PanelContext): EntityId[] {
    if (this.picker.fixed) return [this.picker.workshopId];
    const recipe = this.pickerRecipe(ctx);
    return recipe === undefined ? [0] : [0, ...this.workshopsOfType(ctx, recipe.workshop)];
  }
  /** A workshop of another type cannot take the picked recipe: back to "any". */
  private syncWhere(ctx: PanelContext): void {
    if (!this.picker.fixed && !this.whereOptions(ctx).includes(this.picker.workshopId)) this.picker.workshopId = 0;
    const recipe = this.pickerRecipe(ctx);
    if (recipe === undefined || !this.materialOptions(ctx, recipe).some((option) => option.id === this.picker.material)) this.picker.material = '';
  }
  whereName(ctx: PanelContext, workshopId: EntityId, recipe: RecipeRow | undefined): string {
    if (workshopId !== 0) return buildingName(ctx, workshopId);
    const type = recipe === undefined ? undefined : ctx.registry.table<{ id: string; name: string }>('buildings').byId(recipe.workshop)?.name;
    return type === undefined ? ctx.strings.get('ui.orders.group.global') : ctx.strings.get('ui.orders.picker.any_workshop', { workshop: type });
  }

  /** Open the picker for a workshop's order, or (workshop 0) a global one. */
  openPicker(ctx: PanelContext, preset: PickerPreset = {}): void {
    const p = this.picker;
    p.open = true;
    p.filter = '';
    p.list.selected = 0;
    p.list.scroll = 0;
    p.quantity = clampCount(preset.quantity ?? ORDER_COUNT_MIN);
    p.typing = false;
    p.chosen = preset.recipeId !== undefined || preset.itemId !== undefined;
    p.mode = 'once';
    p.material = '';
    p.asked = preset.recipeId === undefined || (preset.material ?? '') === '' ? null : { recipeId: preset.recipeId, material: preset.material as string };
    p.memorial = null;
    p.workshopId = preset.workshopId ?? 0;
    p.fixed = p.workshopId !== 0;
    p.fromWorkshop = false;
    p.field = 'recipe';
    this.materialOpen = false;
    const recipes = this.pickerRecipes(ctx);
    // A preset recipe is selected in its own group, past the "Recent" copies.
    const from = this.recent.filter((id) => recipes.some((r) => r.id === id)).length;
    const wanted = (r: RecipeRow): boolean => (preset.recipeId !== undefined ? r.id === preset.recipeId : preset.itemId !== undefined && r.outputs.some((o) => o.item === preset.itemId));
    const at = recipes.findIndex((r, k) => k >= from && wanted(r));
    if (at >= 0) p.list.selected = at;
    else p.chosen = false;
    if (at >= 0 && preset.material !== undefined && this.materialOptions(ctx, recipes[at]).some((o) => o.id === preset.material)) p.material = preset.material;
  }

  /** Whether the picked recipe is the memorial slab's: its order names a dead dwarf (14 § Burial, A name on a slab). */
  pickerSlab(ctx: PanelContext): boolean { return this.pickerRecipe(ctx)?.id === SLAB_RECIPE; }

  /** Whose name the picked slab's order cuts: the choice made, else the only dead dwarf who can be named, else nobody (0) when none can; null while the player has several to choose from. */
  pickerMemorial(ctx: PanelContext): EntityId | null {
    const dead = slabChoices(ctx);
    const own = this.picker.memorial;
    if (own !== null && (own === 0 || dead.some((d) => d.id === own))) return own;
    return dead.length > 1 ? null : dead[0]?.id ?? 0;
  }

  /** The `For` field in words. */
  pickerMemorialText(ctx: PanelContext): string {
    const id = this.pickerMemorial(ctx);
    const dead = slabChoices(ctx);
    if (id === null) return ctx.strings.get('ui.orders.picker.slab_choose', { n: dead.length });
    const one = dead.find((d) => d.id === id);
    return one === undefined ? ctx.strings.get(dead.length === 0 ? 'ui.orders.picker.slab_none' : 'ui.orders.picker.slab_blank') : slabChoiceText(ctx, one);
  }

  /** The fields `Tab` steps through; a study has no quantity, mode or material, so only where it goes (12 § Studies). A slab has whose it is, and one with a name is one, made once. */
  private pickerFields(ctx: PanelContext): PickerField[] {
    const study = this.pickerRecipe(ctx)?.study !== undefined;
    const own: PickerField[] = study ? [] : this.pickerSlab(ctx) ? (this.pickerMemorial(ctx) === 0 ? ['memorial', 'quantity', 'mode', 'material'] : ['memorial', 'material']) : ['quantity', 'mode', 'material'];
    return this.picker.fixed ? ['recipe', ...own] : ['recipe', ...own, 'where'];
  }

  /** Change the focused field (`←`/`→`, or a click on it). */
  pickerAdjust(ctx: PanelContext, field: PickerField, delta: number): void {
    const p = this.picker;
    p.typing = false;
    // A study is ordered once, of nothing: only where it goes changes.
    const picked = this.pickerRecipe(ctx);
    if (field !== 'where' && field !== 'recipe' && picked?.study !== undefined) { ctx.notice?.(ctx.strings.get('ui.orders.study_fixed')); return; }
    if (field === 'quantity') p.quantity = clampCount(p.quantity + delta);
    else if (field === 'mode') p.mode = p.mode === 'once' ? 'maintain' : 'once';
    else if (field === 'memorial') {
      const options = [...slabChoices(ctx).map((d) => d.id), 0];
      const now = this.pickerMemorial(ctx);
      const at = now === null ? (delta > 0 ? -1 : 0) : options.indexOf(now);
      p.memorial = options[(at + delta + options.length) % options.length] ?? 0;
    } else if (field === 'material') {
      const recipe = this.pickerRecipe(ctx);
      const options = recipe === undefined ? [] : this.materialOptions(ctx, recipe);
      if (options.length === 0) return;
      const at = Math.max(0, options.findIndex((option) => option.id === p.material));
      p.material = (options[(at + delta + options.length) % options.length] as { id: string }).id;
    } else if (field === 'where') {
      const options = this.whereOptions(ctx);
      const at = Math.max(0, options.indexOf(p.workshopId));
      p.workshopId = options[(at + delta + options.length) % options.length] ?? 0;
    }
  }

  /** The picker's keys. Returns false for a key it leaves to the screen (`Space`, `F5`…). */
  pickerKey(ctx: PanelContext, press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const p = this.picker;
    const k = press.key;
    const digit = /^[0-9]$/.test(k);
    const typing = p.typing;
    p.typing = false;
    if (k === 'Esc' || k === 'Escape') { this.closePicker(ctx); return true; }
    if (k === 'Enter') { this.pickerAdd(ctx); return true; }
    if (k === 'Tab') {
      const fields = this.pickerFields(ctx);
      const at = fields.indexOf(p.field);
      p.field = fields[(at + (press.shift ? -1 : 1) + fields.length) % fields.length] as PickerField;
      return true;
    }
    if (k === 'ArrowUp' || k === '↑' || k === 'ArrowDown' || k === '↓') { this.move(k === 'ArrowUp' || k === '↑' ? -1 : 1, ctx); return true; }
    if (k === 'PageUp' || k === 'PageDown') { this.move(k === 'PageUp' ? -Math.max(1, p.height - 1) : Math.max(1, p.height - 1), ctx); return true; }
    if (k === 'ArrowLeft' || k === '←' || k === 'ArrowRight' || k === '→') {
      this.pickerAdjust(ctx, p.field, k === 'ArrowLeft' || k === '←' ? -1 : 1);
      return true;
    }
    if (k === 'Backspace') {
      p.filter = p.filter.slice(0, -1);
      p.chosen = true;
      p.list.selected = this.bestMatch(ctx);
      this.syncWhere(ctx);
      return true;
    }
    if (digit) {
      const n = typing ? p.quantity * 10 + Number(k) : Number(k);
      if (n >= ORDER_COUNT_MIN) { p.quantity = clampCount(n); p.typing = true; }
      return true;
    }
    const step = countStep(press);
    if (step !== 0) { p.quantity = clampCount(p.quantity + step); return true; }
    // A space is typed too, never the pause key: it matches a word break ("brew drink"), one at a time and not first.
    if (k === ' ' || k === 'Space') {
      if (p.filter === '' || p.filter.endsWith(' ')) return true;
      p.filter += ' ';
      p.chosen = true;
      p.list.selected = this.bestMatch(ctx);
      this.syncWhere(ctx);
      return true;
    }
    if (/^[a-zA-Z]$/.test(k)) {
      p.filter += k.toLowerCase();
      p.chosen = true;
      p.list.selected = this.bestMatch(ctx);
      this.syncWhere(ctx);
      return true;
    }
    return false;
  }

  /** `Esc` or `[Esc] back`: close the picker without ordering; one the Workshop panel opened goes back to that panel while the workshop stands. */
  closePicker(ctx: PanelContext): void {
    const p = this.picker;
    const back = p.open && p.fromWorkshop && ctx.readers.entities.has(p.workshopId, C.Workshop);
    p.open = false;
    p.fromWorkshop = false;
    if (back) ctx.openPanel('workshop');
  }

  /**
   * `Enter`: submit the picked order and close the picker (T-1169): one the Workshop panel opened goes
   * back to that panel while the workshop stands, its Orders rows lighting the new order; else the
   * Orders list selects it.
   */
  pickerAdd(ctx: PanelContext): Command | null {
    const p = this.picker;
    const recipe = this.pickerRecipe(ctx);
    if (recipe === undefined) {
      // One not worked out yet says what opens it, as its row does.
      const unknown = this.pickerRows(ctx).flatMap((row) => ('unknown' in row ? [row] : []));
      const locked = unknown.find((row) => row.unknown.name.toLowerCase().startsWith(p.filter.toLowerCase())) ?? unknown[0];
      ctx.notice?.(locked !== undefined ? unknownText(ctx, locked) : ctx.strings.get(p.filter === '' ? 'ui.orders.no_recipes' : 'ui.orders.no_recipe', { filter: p.filter }));
      return null;
    }
    if (!p.chosen) {
      ctx.notice?.(ctx.strings.get('ui.orders.choose_first'));
      return null;
    }
    if (recipe.study !== undefined) return this.pickerAddStudy(ctx, recipe);
    const memorial = this.pickerSlab(ctx) ? this.pickerMemorial(ctx) : 0;
    if (memorial === null) {
      p.field = 'memorial';
      ctx.notice?.(ctx.strings.get('ui.orders.slab_choose'));
      return null;
    }
    // A transform recipe's order is `once` only (12 § Work orders).
    const maintain = p.mode === 'maintain' && recipe.transform !== true && memorial === 0;
    const quantity = memorial === 0 ? p.quantity : 1;
    const materialFilter = p.material === '' ? null : p.material;
    const cmd: Command = { type: 'AddWorkOrder', workshopId: p.workshopId, order: {
      recipeId: recipe.id, mode: maintain ? 'maintain' : 'once', remaining: maintain ? 1 : quantity, threshold: maintain ? quantity : 0, priority: PRIORITY_DEFAULT, materialFilter,
      ...(memorial === 0 ? {} : { memorialDwarfId: memorial }),
    } };
    ctx.submit(cmd);
    this.recent = [recipe.id, ...this.recent.filter((id) => id !== recipe.id)].slice(0, ORDER_RECENT_MAX);
    if (!maintain && memorial === 0) this.ask(p.workshopId, recipe.id, quantity, materialFilter);
    const qty = ctx.strings.get(maintain ? 'ui.orders.qty.keep' : 'ui.orders.qty.once', { n: quantity });
    ctx.notice?.(this.addedText(ctx, memorial === 0 ? recipe : { ...recipe, name: this.forDead(ctx, recipe.name, memorial) }, qty, p.workshopId));
    const back = p.fromWorkshop && ctx.readers.entities.has(p.workshopId, C.Workshop);
    this.added = { workshopId: p.workshopId, recipeId: recipe.id };
    this.selectAdded = !back;
    p.open = false;
    p.fromWorkshop = false;
    if (back) ctx.openPanel('workshop');
    else this.settleSelection(ctx);
    return cmd;
  }

  /**
   * Add order's `Enter` on a study (12 § Studies, Ordering): `AddWorkOrder { studyId }` at the chosen
   * workshop, or for any of its type; one ordered already, or waiting for another study, says so.
   */
  private pickerAddStudy(ctx: PanelContext, recipe: RecipeRow): Command | null {
    const p = this.picker;
    const s = ctx.strings;
    const study = this.studyOf(ctx, recipe.id);
    const view = study === undefined ? undefined : this.reader(ctx)?.study(study.id);
    if (study === undefined || view === undefined) return null;
    if (view.orderedAt !== null) {
      ctx.notice?.(s.get('ui.study.already', { workshop: view.orderedAt === 0 ? s.get('ui.orders.group.global') : buildingName(ctx, view.orderedAt) }));
      return null;
    }
    const after = this.studyAfter(ctx, recipe);
    if (after !== null) { ctx.notice?.(s.get('ui.study.after', { study: after.name })); return null; }
    const cmd: Command = { type: 'AddWorkOrder', workshopId: p.workshopId, order: { studyId: study.id, priority: PRIORITY_DEFAULT } };
    ctx.submit(cmd);
    ctx.notice?.(studyOrdered(ctx, study, this.whereName(ctx, p.workshopId, recipe)));
    const back = p.fromWorkshop && ctx.readers.entities.has(p.workshopId, C.Workshop);
    this.added = { workshopId: p.workshopId, recipeId: recipe.id };
    this.selectAdded = !back;
    p.open = false;
    p.fromWorkshop = false;
    if (back) ctx.openPanel('workshop');
    else this.settleSelection(ctx);
    return cmd;
  }

  /** The status line after an order: it warns at once when nothing can make it yet. */
  private addedText(ctx: PanelContext, recipe: RecipeRow, qty: string, workshopId: EntityId): string {
    const s = ctx.strings;
    const reader = this.reader(ctx);
    const where = workshopId === 0 ? this.workshopsOfType(ctx, recipe.workshop) : [workshopId];
    if (where.length === 0) {
      const workshop = (ctx.registry.table<{ id: string; name: string }>('buildings').byId(recipe.workshop)?.name ?? recipe.workshop.replace(/_/g, ' ')).toLowerCase();
      // A workshop placed and not yet built is a plan, not a missing workshop.
      const planned = this.placedOfType(ctx, recipe.workshop).length > 0;
      if (planned) return s.get(ctx.paused?.() === false ? 'ui.orders.added_planned_running' : 'ui.orders.added_planned', { qty, recipe: recipe.name, workshop });
      const host = studyHostOf(ctx.registry, ctx.readers, recipe.workshop, s);
      if (host !== null) return s.get('ui.orders.added_unknown_workshop', { qty, recipe: recipe.name, workshop, host });
      return s.get('ui.orders.added_no_workshop', { qty, recipe: recipe.name, workshop });
    }
    if (reader !== null && !where.some((id) => reader.isRunnable(recipe.id, id).runnable)) {
      const reason = reader.isRunnable(recipe.id, where[0] as EntityId).reason;
      // What is short, as the recipe takes it: "Waiting: needs 5 iron or steel bars, 3 in stock."
      const lack = inputLack(ctx, recipe, reason);
      if (lack !== null && (lack.have > 0 || lackHeld(lack))) return s.get('ui.orders.added_lacking', { qty, recipe: recipe.name, lack: lackText(s, lack) });
      const waiting = waitingFor(ctx, reason, recipe);
      if (waiting !== null) return s.get('ui.orders.added_waiting', { qty, recipe: recipe.name, item: lack?.item ?? waiting.item, n: lack?.have ?? waiting.n });
    }
    return this.orderedText(ctx, qty, recipe, workshopId);
  }

  /** "Ordered: ×5 Shield · any carpenter's workshop · 1 log and 1 bar each": what one takes, when it takes more than one kind of thing. */
  private orderedText(ctx: PanelContext, qty: string, recipe: RecipeRow | undefined, workshopId: EntityId): string {
    const s = ctx.strings;
    const line = s.get('ui.orders.added', { qty, recipe: recipe?.name ?? '', where: this.whereName(ctx, workshopId, recipe) });
    if (recipe === undefined || recipe.inputs.length < 2) return line;
    const stuff = listText(s, recipe.inputs.map((input) => `${input.count} ${inputWords(ctx, input, input.count)}`), 'and');
    return s.get('ui.orders.added_takes', { line, stuff });
  }

  // ---------- the list ----------

  /** A finished order becomes a `done` row (`WorkOrderCompleted`). */
  onEvent(event: GameEvent): void {
    if (event.type !== 'WorkOrderCompleted') return;
    const e = event as unknown as { workshopId: EntityId; recipeId: string; memorialDwarfId?: EntityId };
    if (e.memorialDwarfId !== undefined) {
      this.finished = [{ workshopId: e.workshopId, recipeId: e.recipeId, count: ORDER_COUNT_MIN, materialFilter: null, memorialDwarfId: e.memorialDwarfId }, ...this.finished].slice(0, ORDER_FINISHED_MAX);
      return;
    }
    // The workshop's own order first; an order placed for "any workshop" finishes at one of them.
    const own = this.placed.get(`${e.workshopId}:${e.recipeId}`);
    const workshopId = (own === undefined || own.length === 0) && (this.placed.get(`0:${e.recipeId}`)?.length ?? 0) > 0 ? 0 : e.workshopId;
    const asked = this.placed.get(`${workshopId}:${e.recipeId}`)?.shift();
    this.finished = [{ workshopId, recipeId: e.recipeId, count: asked?.count ?? ORDER_COUNT_MIN, materialFilter: asked?.materialFilter ?? null }, ...this.finished].slice(0, ORDER_FINISHED_MAX);
  }

  private recipeName(ctx: PanelContext, recipe: string | number): string {
    return this.reader(ctx)?.recipe(recipe)?.name ?? '';
  }

  /** The study an order or a finished order makes trials for (12 § Studies), or undefined for a recipe's. */
  studyOf(ctx: PanelContext, recipe: string | number): StudyRow | undefined {
    const study = this.reader(ctx)?.recipe(recipe)?.study;
    return study === undefined || !ctx.registry.hasTable('studies') ? undefined : ctx.registry.table<StudyRow>('studies').byId(study);
  }

  /** A study's order has no count, mode, material or repeat: the key says so, and true. */
  private studyFixed(ctx: PanelContext, row: OrderRow | undefined): boolean {
    if (row === undefined || this.studyOf(ctx, row.kind === 'done' ? row.done.recipeId : row.entry.order.recipe) === undefined) return false;
    ctx.notice?.(ctx.strings.get('ui.orders.study_fixed'));
    return true;
  }

  /** The dead dwarf an order's slab names, or 0. */
  memorialOf(row: OrderRow | undefined): EntityId {
    return (row === undefined ? undefined : row.kind === 'done' ? row.done.memorialDwarfId : row.entry.order.memorialDwarfId) ?? 0;
  }

  /** "Memorial slab for Gloin Runepick". */
  forDead(ctx: PanelContext, recipe: string, dwarfId: EntityId): string {
    const name = buildings(ctx)?.deadName(dwarfId) ?? '';
    return name === '' ? recipe : ctx.strings.get('ui.orders.for_dead', { name });
  }

  /** A slab with a name is one, made once: the key says so, and true. */
  private slabFixed(ctx: PanelContext, row: OrderRow | undefined): boolean {
    if (row?.kind !== 'live' || this.memorialOf(row) === 0) return false;
    ctx.notice?.(ctx.strings.get('ui.orders.slab_fixed'));
    return true;
  }

  /** `+`/`-`: the selected order's count: `remaining`, or the threshold of a `keep ≥ N` order. */
  adjust(ctx: PanelContext, delta: number): void {
    const s = ctx.strings;
    const row = this.selectedRow(ctx);
    if (row === undefined) { ctx.notice?.(s.get('ui.orders.no_selection')); return; }
    if (this.studyFixed(ctx, row) || this.slabFixed(ctx, row)) return;
    if (row.kind === 'done') { ctx.notice?.(s.get('ui.orders.done_fixed')); return; }
    const order = row.entry.order;
    const maintain = order.mode === 'maintain';
    const now = maintain ? order.threshold : order.remaining;
    const next = clampCount(now + delta);
    if (next === now) { ctx.notice?.(s.get('ui.orders.count_limit', { min: ORDER_COUNT_MIN, max: ORDER_COUNT_MAX })); return; }
    ctx.submit({ type: 'EditWorkOrder', workshopId: row.entry.workshopId, index: row.entry.index, patch: maintain ? { threshold: next } : { remaining: next } });
    const recipe = this.reader(ctx)?.recipe(order.recipe);
    // The line of the order as it was a moment ago would still say ×1.
    ctx.notice?.(this.orderedText(ctx, s.get(maintain ? 'ui.orders.qty.keep' : 'ui.orders.qty.once', { n: next }), recipe, row.entry.workshopId));
    const recipeId = recipe?.id;
    const asks = recipeId === undefined ? undefined : this.placed.get(`${row.entry.workshopId}:${recipeId}`);
    if (!maintain && asks !== undefined && asks.length > 0) asks[asks.length - 1] = { count: next, materialFilter: order.materialFilter };
  }

  /** `[r]`: order the selected order again, or the last finished one. */
  repeat(ctx: PanelContext): Command | null {
    const s = ctx.strings;
    const reader = this.reader(ctx);
    const row = this.selectedRow(ctx) ?? (this.finished[0] === undefined ? undefined : { kind: 'done' as const, done: this.finished[0] });
    if (row === undefined || reader === null) { ctx.notice?.(s.get('ui.orders.nothing_to_repeat')); return null; }
    if (this.studyFixed(ctx, row)) return null;
    // Another slab is another name's: Add order asks whose, where one can be named (14 § Burial, A name on a slab).
    if (reader.recipe(row.kind === 'done' ? row.done.recipeId : row.entry.order.recipe)?.id === SLAB_RECIPE && (this.memorialOf(row) !== 0 || slabChoices(ctx).length > 0)) {
      this.openPicker(ctx, { workshopId: this.workshopId, recipeId: SLAB_RECIPE });
      return null;
    }
    let cmd: Command;
    let qty: string;
    let recipe: RecipeRow | undefined;
    let workshopId: EntityId;
    if (row.kind === 'done') {
      recipe = reader.recipe(row.done.recipeId);
      workshopId = row.done.workshopId;
      cmd = { type: 'AddWorkOrder', workshopId, order: { recipeId: row.done.recipeId, mode: 'once', remaining: row.done.count, threshold: 0, priority: PRIORITY_DEFAULT, materialFilter: row.done.materialFilter } };
      qty = s.get('ui.orders.qty.once', { n: row.done.count });
      this.finished = this.finished.filter((f) => f !== row.done);
      this.ask(workshopId, row.done.recipeId, row.done.count, row.done.materialFilter);
    } else {
      const order = row.entry.order;
      recipe = reader.recipe(order.recipe);
      workshopId = row.entry.workshopId;
      const maintain = order.mode === 'maintain';
      const count = maintain ? 1 : Math.max(order.remaining, this.asked(workshopId, recipe?.id ?? ''));
      if (!maintain && recipe !== undefined) this.ask(workshopId, recipe.id, count, order.materialFilter);
      cmd = { type: 'AddWorkOrder', workshopId, order: { recipeId: recipe?.id ?? '', mode: order.mode, remaining: count, threshold: order.threshold, priority: order.priority, materialFilter: order.materialFilter } };
      qty = maintain ? s.get('ui.orders.qty.keep', { n: order.threshold }) : s.get('ui.orders.qty.once', { n: count });
    }
    ctx.submit(cmd);
    ctx.notice?.(this.orderedText(ctx, qty, recipe, workshopId));
    return cmd;
  }

  /** `[x]`: remove the selected order, after asking (D-U2); a `done` row is just cleared. */
  remove(ctx: PanelContext): void {
    const row = this.selectedRow(ctx);
    if (row === undefined) { ctx.notice?.(ctx.strings.get('ui.orders.no_selection')); return; }
    if (row.kind === 'done') {
      this.finished = this.finished.filter((f) => f !== row.done);
      return;
    }
    const entry = row.entry;
    // The game runs behind the dialog: the answer removes the order that was asked about, found again by
    // what it is, and not whatever stands at its old position by then.
    confirmThen(ctx, 'c_remove_order', { recipe: this.recipeName(ctx, entry.order.recipe) }, () => {
      const index = this.queuedIndex(ctx, entry);
      if (index === null) ctx.notice?.(ctx.strings.get('ui.orders.vanished'));
      else {
        ctx.submit({ type: 'RemoveWorkOrder', workshopId: entry.workshopId, index });
        this.forget(ctx, entry.workshopId, entry.order, index);
      }
    });
  }

  /**
   * A removed `once` order is forgotten: its placed count goes, so that the next order of the same
   * recipe that finishes is not written with the count the removed one was placed with. The counts
   * are kept oldest first, as the orders of one recipe stand in the queue.
   */
  private forget(ctx: PanelContext, workshopId: EntityId, order: WorkOrder, index: number): void {
    if (order.mode !== 'once') return;
    const reader = this.reader(ctx);
    const recipeId = reader?.recipe(order.recipe)?.id;
    if (reader === null || recipeId === undefined) return;
    const asks = this.placed.get(`${workshopId}:${recipeId}`);
    if (asks === undefined || asks.length === 0) return;
    const queue = workshopId === 0 ? reader.globalOrders() : reader.ordersOf(workshopId);
    const before = queue.slice(0, index).filter((b) => b.recipe === order.recipe && b.mode === 'once').length;
    asks.splice(Math.min(before, asks.length - 1), 1);
  }

  /** Forget everything this panel remembers of a fortress: a new or loaded fortress starts with none. */
  reset(): void {
    this.finished = [];
    this.recent = [];
    this.placed.clear();
    this.workshopId = 0;
    this.picker.open = false;
    this.added = null;
    this.selectAdded = false;
  }

  /**
   * Where the order of `entry` stands in its queue now: its serial for a global order, else the nearest
   * order of the same recipe, mode, threshold, priority, material and memorial; null when it is gone.
   * The count is not compared, because it falls while the order runs.
   */
  private queuedIndex(ctx: PanelContext, entry: OrderEntry): number | null {
    const reader = this.reader(ctx);
    if (reader === null) return null;
    const queue = entry.workshopId === 0 ? reader.globalOrders() : reader.ordersOf(entry.workshopId);
    const a = entry.order;
    const same = (b: WorkOrder): boolean => a.serial !== undefined ? b.serial === a.serial :
      a.recipe === b.recipe && a.mode === b.mode && a.threshold === b.threshold && a.priority === b.priority &&
      a.materialFilter === b.materialFilter && a.memorialDwarfId === b.memorialDwarfId;
    let best: number | null = null;
    queue.forEach((b, index) => {
      if (same(b) && (best === null || Math.abs(index - entry.index) < Math.abs(best - entry.index))) best = index;
    });
    return best;
  }

  /** `Shift+↑↓`: move the selected order within its workshop's queue. */
  reorder(ctx: PanelContext, delta: number): Command | null {
    const entry = this.selected(ctx);
    if (entry === undefined) { ctx.notice?.(ctx.strings.get('ui.orders.no_selection')); return null; }
    const count = entry.workshopId === 0 ? this.reader(ctx)?.globalOrders().length ?? 0 : this.reader(ctx)?.ordersOf(entry.workshopId).length ?? 0;
    const to = entry.index + delta;
    if (to < 0 || to >= count) { ctx.notice?.(ctx.strings.get(delta < 0 ? 'ui.orders.first' : 'ui.orders.last')); return null; }
    this.moved = { key: orderKeys(this.entries(ctx))[this.list.selected] ?? '', until: ctx.readers.calendar.tick + 1 };
    this.list.selected += delta;
    const cmd: Command = { type: 'ReorderWorkOrder', workshopId: entry.workshopId, from: entry.index, to };
    ctx.submit(cmd);
    return cmd;
  }

  patch(ctx: PanelContext, patch: Record<string, unknown>): Command | null {
    const entry = this.selected(ctx);
    if (entry === undefined) { ctx.notice?.(ctx.strings.get('ui.orders.no_selection')); return null; }
    const cmd: Command = { type: 'EditWorkOrder', workshopId: entry.workshopId, index: entry.index, patch };
    ctx.submit(cmd);
    return cmd;
  }
  toggleMode(ctx: PanelContext): void {
    const order = this.selected(ctx)?.order;
    if (order === undefined) { ctx.notice?.(ctx.strings.get('ui.orders.no_selection')); return; }
    if (this.studyFixed(ctx, this.selectedRow(ctx)) || this.slabFixed(ctx, this.selectedRow(ctx))) return;
    // A transform recipe makes nothing to keep in stock: its order is `once` only (12 § Work orders).
    if (this.reader(ctx)?.recipe(order.recipe)?.transform === true) { ctx.notice?.(ctx.strings.get('ui.orders.once_only')); return; }
    this.patch(ctx, order.mode === 'once' ? { mode: 'maintain', threshold: Math.max(ORDER_COUNT_MIN, order.threshold || ORDER_KEEP_DEFAULT) } : { mode: 'once', threshold: 0 });
  }
  /** The target types a transform recipe's order can name: '' (any), then input 0's alternatives. */
  targetOptions(recipe: RecipeRow | undefined): string[] {
    if (recipe?.transform !== true) return [];
    return ['', ...(recipe.inputs[0]?.match.split('|') ?? [])];
  }
  /** A target type as the panel names it: "any" or the item's name. */
  targetName(ctx: PanelContext, target: number | undefined): string {
    if (target === undefined) return ctx.strings.get('ui.orders.any_target');
    return ctx.registry.table<{ id: string; name: string }>('items').byIndex(target)?.name ?? ctx.strings.get('ui.orders.any_target');
  }
  /** Step the selected transform order's target type to the next of input 0's alternatives, then back to any. */
  nextTarget(ctx: PanelContext): void {
    const order = this.selected(ctx)?.order;
    if (order === undefined) { ctx.notice?.(ctx.strings.get('ui.orders.no_selection')); return; }
    const options = this.targetOptions(this.reader(ctx)?.recipe(order.recipe));
    if (options.length === 0) return;
    const items = ctx.registry.table('items');
    const current = order.targetType === undefined ? '' : items.byIndex(order.targetType) === undefined ? '' : items.idOf(order.targetType);
    const next = options[(options.indexOf(current) + 1) % options.length] ?? '';
    this.patch(ctx, { targetType: next === '' ? null : next });
  }
  nextPriority(ctx: PanelContext): void {
    const order = this.selected(ctx)?.order;
    if (order === undefined) { ctx.notice?.(ctx.strings.get('ui.orders.no_selection')); return; }
    this.patch(ctx, { priority: order.priority <= PRIORITY_MIN ? PRIORITY_MAX : order.priority - 1 });
  }

  /** `[w]`: the selected order takes the cloth kept for wounds, or leaves it again (12 § Cloth kept for dressings, Let go); false when it waits for no kept cloth. */
  toggleKept(ctx: PanelContext): boolean {
    const row = this.selectedRow(ctx);
    if (row === undefined || this.keptLine(ctx, row) === '') return false;
    const on = this.selected(ctx)?.order.takesKept !== true;
    this.patch(ctx, { takesKept: on });
    ctx.notice?.(ctx.strings.get(on ? 'ui.orders.kept_taken' : 'ui.orders.kept_left'));
    return true;
  }

  /** The way out of an order that waits for the cloth kept for wounds, or that it takes it: a caption of `[w]`; '' for any other order. */
  keptLine(ctx: PanelContext, row: OrderRow): string {
    if (row.kind !== 'live') return '';
    if (row.entry.order.takesKept === true) return ctx.strings.get('ui.orders.kept_on');
    // The status is worked out once a tick: a frame counts no stock again.
    return this.status(ctx, row).clothKept === true ? ctx.strings.get('ui.orders.kept_off') : '';
  }

  /** Go to the ore the selected order waits for, seen and not marked to be dug; false for any other order. */
  showOre(ctx: PanelContext): boolean {
    const row = this.selectedRow(ctx);
    const seen = row === undefined ? undefined : this.status(ctx, row).seen;
    if (seen === undefined) return false;
    ctx.focusOn(seen.tile);
    return true;
  }

  /**
   * The order list's keys (the picker and the material list first). `+`/`-` reach here only
   * through the screen, which sends them before the game-speed keys while a row is selected (Q2).
   */
  key(ctx: PanelContext, press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    if (this.materialOpen) { if (this.materialShowing(ctx)) this.materialKey(ctx, press); return true; }
    if (this.picker.open) return this.pickerKey(ctx, press);
    const k = press.key;
    const up = k === 'ArrowUp' || k === '↑';
    const down = k === 'ArrowDown' || k === '↓';
    if (up || down) {
      if (press.shift) this.reorder(ctx, up ? -1 : 1);
      else this.move(up ? -1 : 1, ctx);
      return true;
    }
    // A page of the list less one order, so the last order in view stays in view.
    if (k === 'PageUp' || k === 'PageDown') {
      const page = Math.max(1, this.shown - 1);
      this.move(k === 'PageUp' ? -page : page, ctx);
      return true;
    }
    const step = countStep(press);
    if (step !== 0) { this.adjust(ctx, step); return true; }
    const letter = accel(ctx, press);
    if (letter === 'n') { this.openPicker(ctx, { workshopId: this.workshopId }); return true; }
    if (letter === 'r') { this.repeat(ctx); return true; }
    if (letter === 'x') { this.remove(ctx); return true; }
    if (letter === 'm') { this.toggleMode(ctx); return true; }
    if (letter === 'p') { this.nextPriority(ctx); return true; }
    if (letter === 'f') { this.openMaterials(ctx); return true; }
    if (letter === 'w') return this.toggleKept(ctx);
    if (k === 'Enter') return this.showOre(ctx);
    return false;
  }

  // ---------- the workshop panel ----------

  /** The workshop's worker picker (`[w]`, `panels.md` § Workshop): open on one workshop, with its selected row. */
  readonly workerPick = { open: false, workshopId: 0 as EntityId, selected: 0, scroll: 0 };
  /** The cursor stays on its dwarf as others die, or learn, or are given other labors. */
  private readonly workerHold = new CursorHold<EntityId>();

  /** The open picker's rows, its cursor on the dwarf it was put on. */
  pickRows(ctx: PanelContext, id: EntityId): ReturnType<OrdersPanel['workerRows']> {
    const rows = this.workerRows(ctx, id);
    this.workerHold.follow(this.workerPick, rows.map((row) => row.dwarfId));
    return rows;
  }

  /**
   * The worker picker's rows (`panels.md` § Workshop): "Anyone" first, then every dwarf with a labor
   * the workshop's recipes use, the best at the workshop's skills first (a dwarf's level is its best
   * among them; equals keep the Units order), each with that skill and where else it is busy: its
   * squad and its titles. "Frode Brightward · Crafting 8 · Thane".
   */
  workerRows(ctx: PanelContext, id: EntityId): { dwarfId: EntityId; level: number; text: string }[] {
    const building = this.buildings(ctx)?.get(id);
    const reader = this.reader(ctx);
    const anyone = { dwarfId: 0, level: 0, text: ctx.strings.get('ui.workshop.pick.anyone') };
    if (building === undefined || reader === null || !ctx.readers.has('10')) return [anyone];
    const jobs = ctx.readers.of<JobsReader>('11');
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    const skills = ctx.registry.table<{ id: string; name: string; labor: string | null }>('skills');
    const used = Array.from(new Set(reader.recipesFor(building.typeId).map((recipe) => recipe.skill)));
    const labors = used.map((skill) => skills.byId(skill)?.labor).filter((labor): labor is string => typeof labor === 'string');
    const squads = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : null;
    const rows = dwarvesOf(ctx).filter((dwarf) => labors.some((labor) => jobs.laborEnabled(dwarf, labor))).map((dwarf, order) => {
      let skill = used[0] ?? '';
      let level = -1;
      for (const sid of used) {
        const here = dwarves.skill(dwarf, sid);
        if (here > level) { level = here; skill = sid; }
      }
      const busy = [squads?.squadOf(dwarf)?.name ?? '', ...dwarves.titles(dwarf).filter((title) => (TITLE_IDS as readonly string[]).includes(title)).map((title) => ctx.strings.get(`ui.title.${title}`))]
        .filter((part) => part !== '');
      const text = ctx.strings.get('ui.workshop.pick.row', { name: nameOf(ctx, dwarf), skill: skills.byId(skill)?.name ?? skill, level: Math.max(0, level) });
      return { dwarfId: dwarf, level, order, text: busy.length === 0 ? text : ctx.strings.get('ui.workshop.pick.busy', { text, busy: busy.join(', ') }) };
    }).sort((a, b) => b.level - a.level || a.order - b.order);
    return [anyone, ...rows.map(({ dwarfId, level, text }) => ({ dwarfId, level, text }))];
  }

  /** The worker of a workshop with none set: "any", and who its work is offered to first (11 § Assignment, *A bench keeps its hand*): "any, Frode first". */
  anyWorker(ctx: PanelContext, id: EntityId): string {
    const [, best] = this.workerRows(ctx, id);
    return best === undefined || best.level < 1 ? ctx.strings.get('ui.workshop.any_worker') : ctx.strings.get('ui.workshop.any_hand', { name: shortDwarfName(nameOf(ctx, best.dwarfId)) });
  }

  /** Opens the worker picker on a workshop, at its assigned worker's row. */
  openWorkerPick(ctx: PanelContext, id: EntityId): void {
    const assigned = ctx.readers.entities.get(id, C.Workshop)?.assignedWorker ?? 0;
    const rows = this.workerRows(ctx, id);
    this.workerPick.open = true;
    this.workerPick.workshopId = id;
    this.workerHold.release();
    this.workerPick.selected = Math.max(0, rows.findIndex((row) => row.dwarfId === assigned));
  }

  /** The picker's choice: a different worker is set (which cancels the current job, 12 § Operation); the picker closes. */
  chooseWorker(ctx: PanelContext, id: EntityId, index: number): void {
    const row = this.workerRows(ctx, id)[index];
    this.workerPick.open = false;
    if (row === undefined) return;
    const assigned = ctx.readers.entities.get(id, C.Workshop)?.assignedWorker ?? 0;
    if (row.dwarfId !== assigned) ctx.submit({ type: 'SetWorkshopWorker', workshopId: id, dwarfId: row.dwarfId });
  }

  /** The workshop panel's actions, by key or by click; `takeApart` is the screen's confirmed deconstruct. */
  workshopAction(ctx: PanelContext, id: EntityId, action: WorkshopAction, takeApart: () => void, recipeId?: string): void {
    const ws = ctx.readers.entities.get(id, C.Workshop) as Workshop | undefined;
    if (ws === undefined) return;
    if (action === 'new') {
      this.workshopId = id;
      this.hold.release();
      this.list.selected = 0;
      this.openPicker(ctx, recipeId === undefined ? { workshopId: id } : { workshopId: id, recipeId });
      this.picker.fromWorkshop = true;
      ctx.openPanel('orders');
    } else if (action === 'orders') {
      this.workshopId = id;
      this.hold.release();
      this.list.selected = 0;
      // The order its rows light (T-1169) is the one the list selects.
      this.selectAdded = this.added?.workshopId === id;
      this.settleSelection(ctx);
      this.picker.open = false;
      ctx.openPanel('orders');
    } else if (action === 'material') {
      if (ws.orders.length === 0) { ctx.notice?.(ctx.strings.get('ui.orders.none_here')); return; }
      this.workshopId = id;
      this.hold.release();
      this.list.selected = 0;
      this.selectAdded = false;
      this.picker.open = false;
      this.openMaterials(ctx);
      ctx.openPanel('orders');
    } else if (action === 'worker') {
      this.openWorkerPick(ctx, id);
    } else if (action === 'study') {
      this.orderStudy(ctx, id);
    } else if (action === 'suspend') {
      if (ws.suspended) ctx.submit({ type: 'SuspendWorkshop', workshopId: id, on: false });
      else confirmThen(ctx, 'c_suspend_workshop', { workshop: buildingName(ctx, id) }, () => ctx.submit({ type: 'SuspendWorkshop', workshopId: id, on: true }));
    } else takeApart();
  }

  /** The recipes the Workshop panel lists: its workshop type's, those the fortress knows (12 § Studies). */
  workshopRecipes(ctx: PanelContext, id: EntityId): RecipeRow[] {
    const reader = this.reader(ctx);
    const type = this.buildings(ctx)?.get(id)?.typeId;
    if (reader === null || type === undefined) return [];
    return reader.recipesFor(type).filter((recipe) => reader.knowsRecipe(recipe.id));
  }

  /**
   * The studies the Workshop panel lists under "Research" (12 § Studies, `panels.md` § Workshop): those
   * done at its type and not done yet, those a trial could run for here now first, each part in table order.
   */
  workshopStudies(ctx: PanelContext, id: EntityId): WorkshopStudy[] {
    const reader = this.reader(ctx);
    const type = this.buildings(ctx)?.get(id)?.typeId;
    if (reader === null || type === undefined || !reader.studying() || !ctx.registry.hasTable('studies')) return [];
    const table = ctx.registry.table<StudyRow>('studies');
    const out: WorkshopStudy[] = [];
    for (const studyId of reader.studiesAt(type)) {
      const row = table.byId(studyId);
      const trial = reader.recipe(`study:${studyId}`);
      const view = reader.study(studyId);
      if (row === undefined || trial === undefined || view === undefined) continue;
      const after = row.after === undefined || reader.study(row.after)?.done !== false ? null : table.byId(row.after) ?? null;
      const r = reader.isRunnable(trial.id, id);
      out.push({ row, trial, view, runnable: r.runnable && after === null, reason: r.reason, after });
    }
    return [...out.filter((x) => x.runnable), ...out.filter((x) => !x.runnable)];
  }

  /** The Workshop panel's selected study, when its cursor is under "Research". */
  selectedStudy(ctx: PanelContext, id: EntityId): WorkshopStudy | undefined {
    const recipes = this.workshopRecipes(ctx, id).length;
    const selected = this.workshopList(id).selected;
    return selected < recipes ? undefined : this.workshopStudies(ctx, id)[selected - recipes];
  }

  /**
   * `[t]` (and `Enter` or a second click on a study row): `AddWorkOrder { studyId }` at this workshop, the
   * order then lit in its Orders rows. A study already ordered, or one whose `after` study is not done,
   * says so instead. `[t]` with the cursor off "Research" moves it to the first study that can start
   * (or the first one), which the list then scrolls into view; a second `[t]` orders it.
   */
  orderStudy(ctx: PanelContext, id: EntityId, study: WorkshopStudy | undefined = this.selectedStudy(ctx, id)): Command | null {
    const s = ctx.strings;
    if (study === undefined) {
      const studies = this.workshopStudies(ctx, id);
      const open = (x: WorkshopStudy): boolean => x.view.orderedAt === null && x.after === null;
      const first = studies.find((x) => open(x) && x.runnable) ?? studies.find(open) ?? studies[0];
      if (first === undefined) { ctx.notice?.(s.get('ui.workshop.no_studies')); return null; }
      this.workshopList(id).selected = this.workshopRecipes(ctx, id).length + studies.indexOf(first);
      if (open(first)) ctx.notice?.(s.get('ui.workshop.study_again', { study: studyName(ctx, first.row) }));
      else this.orderStudy(ctx, id, first);
      return null;
    }
    if (study.view.orderedAt !== null) {
      const where = study.view.orderedAt === 0 ? s.get('ui.orders.group.global') : buildingName(ctx, study.view.orderedAt);
      ctx.notice?.(s.get('ui.study.already', { workshop: where }));
      return null;
    }
    if (study.after !== null) { ctx.notice?.(s.get('ui.study.after', { study: study.after.name })); return null; }
    const cmd: Command = { type: 'AddWorkOrder', workshopId: id, order: { studyId: study.row.id, priority: PRIORITY_DEFAULT } };
    ctx.submit(cmd);
    this.added = { workshopId: id, recipeId: study.trial.id };
    ctx.notice?.(studyOrdered(ctx, study.row, buildingName(ctx, id)));
    return cmd;
  }

  /** The workshop panel's keys. */
  workshopKey(ctx: PanelContext, id: EntityId, press: KeyPress, takeApart: () => void): boolean {
    const building = this.buildings(ctx)?.get(id);
    const recipes = this.workshopGroups(ctx, id).flatMap((row) => 'recipe' in row ? [row.recipe] : []);
    const studies = this.workshopStudies(ctx, id);
    const rows = [...recipes, ...studies];
    const state = this.workshopList(id);
    // The input layer spells the arrows `↑` `↓` (`platform/input.ts`); a test may send the DOM names.
    const up = press.key === '↑' || press.key === 'ArrowUp';
    if (this.workerPick.open && this.workerPick.workshopId === id) {
      const count = this.pickRows(ctx, id).length;
      if (up || press.key === '↓' || press.key === 'ArrowDown') {
        this.workerPick.selected = Math.max(0, Math.min(count - 1, this.workerPick.selected + (up ? -1 : 1)));
        return true;
      }
      if (press.key === 'Enter') { this.chooseWorker(ctx, id, this.workerPick.selected); return true; }
      if (press.key === 'Escape' || press.key === 'Esc') { this.workerPick.open = false; return true; }
      return true;
    }
    if ((up || press.key === '↓' || press.key === 'ArrowDown') && !press.shift) {
      state.selected = Math.max(0, Math.min(rows.length - 1, state.selected + (up ? -1 : 1)));
      return true;
    }
    if (press.key === 'Enter') {
      const recipe = recipes[state.selected];
      if (recipe !== undefined) this.workshopAction(ctx, id, 'new', takeApart, recipe.id);
      else this.orderStudy(ctx, id, studies[state.selected - recipes.length]);
      return true;
    }
    const letter = accel(ctx, press);
    const action = WORKSHOP_KEYS[letter];
    if (action === undefined) return false;
    // `[t]` is a key of a fortress that studies only.
    if (action === 'study' && this.reader(ctx)?.studying() !== true) return false;
    // With no recipes there is only the one action.
    if (building !== undefined && !workshopHasWork(ctx.registry, building.typeId, this.reader(ctx)?.recipesFor(building.typeId).length ?? 0) && action !== 'deconstruct') return true;
    this.workshopAction(ctx, id, action, takeApart);
    return true;
  }

  // ---------- the material filter ----------

  /** The materials an order of a recipe can be limited to (`panels.md` § Orders, {@link orderMaterials}); while the material list is open, the list as it was opened, so no row moves under the mouse. */
  materialOptions(ctx: PanelContext, recipe?: RecipeRow): MaterialOption[] {
    if (recipe === undefined) {
      if (this.materialOpen && this.materialListed !== null) return this.materialListed;
      const entry = this.selected(ctx);
      recipe = entry === undefined ? undefined : this.reader(ctx)?.recipe(entry.order.recipe);
    }
    if (recipe === undefined) return [];
    return orderMaterials(ctx, recipe, this.picker.asked?.recipeId === recipe.id ? this.picker.asked.material : undefined);
  }
  private materialListed: MaterialOption[] | null = null;
  /** The order the material list is open for. */
  private materialFor = '';
  /** Whether the material list is open and for the order under the cursor: when that one is done and gone, the list closes, for the next is not the one meant. */
  materialShowing(ctx: PanelContext): boolean {
    if (this.materialOpen && (this.selected(ctx) === undefined || orderKeys(this.entries(ctx))[this.list.selected] !== this.materialFor)) {
      this.materialOpen = false;
      ctx.notice?.(ctx.strings.get('ui.orders.material_order_gone'));
    }
    return this.materialOpen;
  }
  /** A material filter as the panel names it. */
  materialName(ctx: PanelContext, filter: WorkOrder['materialFilter'] | string): string {
    if (filter === null || filter === '') return ctx.strings.get('ui.orders.any_material');
    const materials = ctx.registry.table<{ id: string; name: string }>('materials');
    if (typeof filter === 'number') return materials.byIndex(filter)?.name ?? ctx.strings.get('ui.orders.any_material');
    return materials.byId(filter)?.name ?? ctx.strings.get('ui.orders.material_class', { class: filter });
  }
  /** The selected order's material in words: its filter, or any but what is scarce here and left (12 § Scarce materials). */
  orderMaterialText(ctx: PanelContext, order: WorkOrder): string {
    const any = order.materialFilter === null || order.materialFilter === '';
    const made = this.reader(ctx)?.recipe(order.recipe);
    // A brew's crop says what comes of it.
    const first = made?.outputs[0]?.material;
    const crop = ctx.registry.table<{ id: string }>('materials').byIndex(typeof order.materialFilter === 'number' ? order.materialFilter : -1)?.id ?? order.materialFilter;
    const drink = !any && first !== undefined && 'plantDrink' in first ? drinkOf(ctx.registry, String(crop)) : undefined;
    if (drink !== undefined) return ctx.strings.get('ui.orders.material_drink', { material: this.materialName(ctx, order.materialFilter), drink });
    const recipe = any ? made : undefined;
    return recipe === undefined || recipe.transform === true ? this.materialName(ctx, order.materialFilter) : anyMaterialText(ctx.strings, orderMaterials(ctx, recipe));
  }
  /** The picker's material in words, with what the store holds of it: "lanternwood (12)"; with none chosen, as the order will read. */
  pickerMaterialText(ctx: PanelContext, recipe: RecipeRow | undefined): string {
    const id = this.picker.material;
    if (id === '' && recipe !== undefined && recipe.transform !== true) return anyMaterialText(ctx.strings, this.materialOptions(ctx, recipe));
    const option = id === '' || recipe === undefined ? undefined : this.materialOptions(ctx, recipe).find((o) => o.id === id);
    return option === undefined ? this.materialName(ctx, id) : materialOptionText(ctx.strings, option);
  }
  /**
   * `panels.md` § Orders, Who makes it: of a thing with a quality, in a material that costs as much as steel or more, the
   * skill of those who may make it and the best of them ("Made by anyone, Masonry 0 to 6. …"); null with nobody to make it.
   */
  pickerMaker(ctx: PanelContext, recipe: RecipeRow | undefined): string | null {
    if (recipe === undefined || recipe.quality !== true || recipe.study !== undefined || !ctx.readers.has('10') || !ctx.readers.has('11')) return null;
    const value = (id: string): number => ctx.registry.table<{ id: string; value: number }>('materials').byId(id)?.value ?? 0;
    if (value(this.picker.material) < value(DEAR_AS)) return null;
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    const skill = ctx.registry.table<{ id: string; name: string; labor: string | null }>('skills').byId(recipe.skill);
    const labor = skill?.labor;
    if (skill === undefined || typeof labor !== 'string') return null;
    const set = ctx.readers.entities.get(this.picker.workshopId, C.Workshop)?.assignedWorker ?? 0;
    const one = (id: EntityId): string => ctx.strings.get('ui.orders.picker.maker_one', { name: nameOf(ctx, id), skill: skill.name, level: dwarves.skill(id, recipe.skill) });
    if (set !== 0) return one(set);
    const makers = dwarvesOf(ctx).filter((id) => ctx.readers.of<JobsReader>('11').laborEnabled(id, labor)).map((id) => ({ id, level: dwarves.skill(id, recipe.skill) }));
    const best = makers.reduce<{ id: EntityId; level: number } | null>((a, b) => (a === null || b.level > a.level ? b : a), null);
    const low = Math.min(...makers.map((maker) => maker.level));
    if (best === null) return null;
    if (makers.length === 1) return one(best.id);
    if (best.level === low) return ctx.strings.get('ui.orders.picker.maker_alike', { skill: skill.name, level: low });
    return ctx.strings.get('ui.orders.picker.maker', { skill: skill.name, low, high: best.level, name: nameOf(ctx, best.id) });
  }
  openMaterials(ctx: PanelContext): void {
    if (this.selected(ctx) === undefined) { ctx.notice?.(ctx.strings.get('ui.orders.no_selection')); return; }
    if (this.studyFixed(ctx, this.selectedRow(ctx))) return;
    const options = this.materialOptions(ctx);
    if (options.length === 0) return;
    const current = this.selected(ctx)?.order.materialFilter;
    const selected = typeof current === 'number' ? ctx.registry.table('materials').byIndex(current)?.id : current;
    this.materials.selected = Math.max(0, options.findIndex((option) => option.id === (selected ?? '')));
    this.materialListed = options;
    this.materialFor = orderKeys(this.entries(ctx))[this.list.selected] ?? '';
    this.materialOpen = true;
  }
  materialKey(ctx: PanelContext, key: KeyPress): void {
    const options = this.materialOptions(ctx);
    if (key.key === 'Escape' || key.key === 'Esc') { this.materialOpen = false; return; }
    if (key.key === 'ArrowUp' || key.key === '↑') { this.materials.selected = Math.max(0, this.materials.selected - 1); return; }
    if (key.key === 'ArrowDown' || key.key === '↓') { this.materials.selected = Math.min(options.length - 1, this.materials.selected + 1); return; }
    if (key.key !== 'Enter') return;
    this.chooseMaterial(ctx, this.materials.selected);
  }
  chooseMaterial(ctx: PanelContext, index: number): void {
    if (!this.materialShowing(ctx)) return;
    const option = this.materialOptions(ctx)[index];
    this.materialOpen = false;
    if (option !== undefined) this.patch(ctx, { materialFilter: option.id === '' ? null : option.id });
  }

  // ---------- status ----------

  /**
   * Each order's status as last worked out, while the world's stamp holds ({@link PanelContext.worldStamp}):
   * a frame asks for an order's status for its row, its colour, its card and the Jobs panel's waiting
   * rows, and each asking counted the stock again (T-1258).
   */
  private statusMemo: { readonly readers: PanelContext['readers']; readonly stamp: string; readonly byOrder: Map<string, OrderStatus> } | null = null;

  /** What an order is doing now (D-U5: "waiting for stone (0)", "no carpenter's workshop", "in progress", "done"). */
  status(ctx: PanelContext, row: OrderRow): OrderStatus {
    const stamp = ctx.worldStamp?.();
    if (stamp === undefined || row.kind === 'done') return this.statusNow(ctx, row);
    if (this.statusMemo?.readers !== ctx.readers || this.statusMemo.stamp !== stamp) this.statusMemo = { readers: ctx.readers, stamp, byOrder: new Map() };
    const { workshopId, index, order } = row.entry;
    const key = `${workshopId}:${index}:${order.recipe}:${order.mode}:${order.remaining}:${order.threshold}:${order.materialFilter ?? ''}`;
    let status = this.statusMemo.byOrder.get(key);
    if (status === undefined) {
      status = this.statusNow(ctx, row);
      this.statusMemo.byOrder.set(key, status);
    }
    return status;
  }

  private statusNow(ctx: PanelContext, row: OrderRow): OrderStatus {
    const s = ctx.strings;
    const reader = this.reader(ctx);
    const plain = (kind: OrderStatus['kind'], long?: string): OrderStatus => ({ kind, short: s.get(`ui.orders.status.${kind}`), long: long ?? s.get(`ui.orders.long.${kind}`) });
    if (row.kind === 'done') return plain('done');
    const { workshopId, index, order } = row.entry;
    const recipe = reader?.recipe(order.recipe);
    if (reader === null || recipe === undefined) return plain('other');
    const jobs = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
    const workshops = workshopId === 0 ? this.workshopsOfType(ctx, recipe.workshop) : [workshopId];
    if (workshops.length === 0) {
      const workshop = ctx.registry.table<{ id: string; name: string }>('buildings').byId(recipe.workshop)?.name ?? recipe.workshop.replace(/_/g, ' ');
      const host = studyHostOf(ctx.registry, ctx.readers, recipe.workshop, s);
      return { kind: 'no_workshop', short: s.get('ui.orders.status.no_workshop', { workshop }), long: host === null ? s.get('ui.orders.long.no_workshop', { workshop }) : s.get('ui.orders.long.unknown_workshop', { workshop, host }) };
    }
    const atWork = workshopId === 0
      ? jobs?.byKey(`craft:global:${order.serial ?? index}`)
      : ((): ReturnType<JobsReader['get']> => {
        const ws = ctx.readers.entities.get(workshopId, C.Workshop);
        const job = ws === undefined || ws.currentJobId === 0 ? undefined : jobs?.get(ws.currentJobId);
        return job !== undefined && job.data['orderIndex'] === index && job.data['globalOrder'] !== true ? job : undefined;
      })();
    // Nobody is at work on a job that is set aside: it says what Jobs says of it.
    if (atWork?.state === 'blocked' && (atWork.blockedReason === 'kept_out' || atWork.blockedReason === 'death_place')) return { kind: 'waiting', ...jobBlockText(ctx, atWork) };
    if (atWork !== undefined) return plain('in_progress');
    if (order.mode === 'maintain') {
      const n = reader.orderStock(order);
      // 12 § Work orders: at its level it still runs while another order waits on its output for want of one material.
      if (n >= order.threshold && reader.oneMaterialWait(order) === 0) {
        // 12 § Work orders: a container is counted while it holds nothing; the line says how many there are in all.
        const output = recipe.outputs[0]?.item ?? '';
        const table = ctx.registry.table<{ id: string; containerClass?: string }>('items');
        if (table.byId(output)?.containerClass !== undefined && ctx.readers.has('13')) {
          const all = ctx.readers.of<ItemsReader>('13').countAvailable({ type: table.index(output) });
          return { kind: 'stocked', short: s.get('ui.orders.status.stocked_empty', { n: figure(n), all: figure(all) }), long: s.get('ui.orders.long.stocked_empty', { n: figure(n), all: figure(all), threshold: figure(order.threshold) }) };
        }
        return { kind: 'stocked', short: s.get('ui.orders.status.stocked', { n: figure(n) }), long: s.get('ui.orders.long.stocked', { n: figure(n), threshold: figure(order.threshold) }) };
      }
    }
    // 10 § Inspiration: every bench it could go to is given to an idea until the work there is done.
    const ideas = workshops.map((id) => workedIdea(ctx, id));
    const idea = ideas[0];
    if (idea !== undefined && ideas.every((i) => i !== undefined)) {
      const dwarf = makerName(ctx.readers, s, idea.dwarfId);
      return { kind: 'waiting', short: s.get('ui.orders.status.idea', { name: idea.design.name }), long: s.get('ui.orders.long.idea', { dwarf, name: idea.design.name }) };
    }
    let reason: string | null = null;
    for (const id of workshops) {
      const why = reader.isRunnable(recipe.id, id, order).reason;
      if (why === null) return this.behind(ctx, reader, row.entry, workshops) ?? plain('queued');
      reason ??= why;
    }
    const long = workshopBlockText(ctx, reason, recipe, order);
    const far = outOfReach(ctx, reason, recipe);
    if (far !== null) return { kind: 'out_of_reach', short: s.get('ui.orders.status.out_of_reach', { item: far.item }), long };
    if (reason === CLOTH_KEPT) return { kind: 'waiting', short: s.get('ui.orders.status.cloth_kept', { n: figure(clothInStock(ctx)) }), long, clothKept: true };
    if (reason === FOOD_KEPT) return { kind: 'waiting', short: s.get('ui.orders.status.food_kept', { n: figure(foodInStock(ctx)) }), long };
    const first = thingFirst(ctx, reason);
    if (first !== null) return { kind: 'waiting', short: s.get('ui.orders.status.thing_first', { recipe: first }), long };
    const kept = materialKept(ctx, reason);
    if (kept !== null) return { kind: 'waiting', short: s.get(kept.byName === true ? 'ui.orders.status.material_by_name' : 'ui.orders.status.material_kept', { material: kept.material, recipe: kept.recipe }), long };
    // What is short, by the order's own material filter: "needs 5 iron or steel bars, 3 in stock".
    const lack = inputLack(ctx, recipe, reason, order);
    if (lack !== null && (lack.have > 0 || lackHeld(lack))) return { kind: 'waiting', short: lackText(s, lack), long };
    const ore = oreToFind(ctx, reason, recipe);
    if (ore !== null) return { kind: 'waiting', short: s.get('ui.orders.status.ore_unknown', { ore }), long };
    const seen = oreUnmarked(ctx, reason, recipe);
    if (seen !== null) return { kind: 'waiting', short: s.get('ui.orders.status.ore_seen', { ore: seen.ore, z: seen.z }), long, seen };
    const waiting = waitingFor(ctx, reason, recipe);
    if (waiting !== null) return { kind: 'waiting', short: s.get('ui.orders.status.waiting', { item: lack === null ? waiting.item : lackItemName(ctx, lack), n: figure(lack?.have ?? waiting.n) }), long };
    if (reason === 'missing_input') return plain('fuel', long);
    if (reason === 'workshop_suspended') return plain('suspended', long);
    if (reason === 'no_magma') return plain('no_magma', long);
    if (reason === 'no_worker') return plain('no_worker', long);
    return plain('other', long);
  }

  /**
   * 12 § Work orders, Turns: an order that could run and has waited a day for others says which one it
   * waits behind, and what would bring it forward; null before that, or when a workshop is free for it.
   */
  private behind(ctx: PanelContext, reader: WorkshopsReader, entry: OrderEntry, workshops: readonly EntityId[]): OrderStatus | null {
    const s = ctx.strings;
    const global = entry.workshopId === 0;
    const found = workshops.map((id) => reader.waitsBehind(id, entry.index, global));
    const first = found[0];
    if (first === undefined || first === null || found.includes(null)) return null;
    const days = Math.floor((ctx.readers.calendar.tick - first.since) / TICKS_PER_DAY);
    if (days < 1) return null;
    const { order } = first;
    const recipe = this.recipeName(ctx, order.recipe);
    const keep = order.mode === 'maintain';
    const text = s.get(keep ? 'ui.orders.long.behind_keep' : 'ui.orders.long.behind', {
      ahead: `${s.get(keep ? 'ui.orders.qty.keep' : 'ui.orders.qty.once', { n: keep ? order.threshold : order.remaining })} ${recipe}`,
      days: s.get(days === 1 ? 'ui.orders.pick.days.one' : 'ui.orders.pick.days.many', { n: days }),
    });
    // Moving it up does not bring a standing order before a `once` one as urgent, and a global order only passes global ones.
    // A global `once` order can pass a standing order of the workshop, never a `once` one.
    const long = order.priority < entry.order.priority ? s.get('ui.orders.long.behind_sooner', { text })
      : first.global !== global ? (global && !(keep && entry.order.mode === 'once') ? s.get('ui.orders.long.behind_own', { text }) : text)
      : entry.order.mode === 'maintain' && !keep && order.priority <= entry.order.priority ? s.get('ui.orders.long.behind_once', { text })
        : s.get('ui.orders.long.behind_move', { text });
    return { kind: 'queued', short: s.get('ui.orders.status.behind', { recipe }), long };
  }

  /** An order's amount as its row shows it: `×5`, or `≥10` for a `keep ≥ N` order. */
  quantityText(ctx: PanelContext, row: OrderRow): string {
    if (row.kind === 'done') return ctx.strings.get('ui.orders.qty.once', { n: row.done.count });
    const order = row.entry.order;
    return order.mode === 'maintain' ? ctx.strings.get('ui.orders.qty.keep', { n: order.threshold }) : ctx.strings.get('ui.orders.qty.once', { n: order.remaining });
  }
  /** One order as a list row: "×5 Door · waiting for log (0)"; a study's "Study: Kiln 20/60 · in progress". */
  rowText(ctx: PanelContext, row: OrderRow): string {
    const study = this.studyOf(ctx, row.kind === 'done' ? row.done.recipeId : row.entry.order.recipe);
    if (study !== undefined) {
      if (row.kind === 'done') return ctx.strings.get('ui.orders.study_done', { study: study.name });
      const view = this.reader(ctx)?.study(study.id);
      return ctx.strings.get('ui.orders.study_row', { study: study.name, points: view?.points ?? 0, size: study.size, status: this.status(ctx, row).short });
    }
    const name = this.recipeName(ctx, row.kind === 'done' ? row.done.recipeId : row.entry.order.recipe);
    // 12 § Work orders, Coffins for a tomb: a tomb's standing coffin order names its tomb.
    const zoneId = row.kind === 'done' ? undefined : row.entry.order.forZoneId;
    // 12 § Work orders, For the Thane's wish: whose it is, and how good it must be.
    const wish = row.kind === 'done' ? undefined : row.entry.order.forWish;
    if (wish !== undefined) return ctx.strings.get('ui.orders.row', { qty: this.quantityText(ctx, row), status: this.status(ctx, row).short, recipe: ctx.strings.get('ui.orders.for_wish', { recipe: name,
      dwarf: makerName(ctx.readers, ctx.strings, wish.by), quality: ctx.strings.get(`ui.item.quality.${wish.quality}`) }) });
    const recipe = zoneId === undefined ? this.forDead(ctx, name, this.memorialOf(row)) : ctx.strings.get('ui.orders.for_zone', { recipe: name, zone: zoneName(ctx, zoneId) });
    return ctx.strings.get('ui.orders.row', { qty: this.quantityText(ctx, row), recipe, status: this.status(ctx, row).short });
  }
}

export type WorkshopAction = 'new' | 'orders' | 'material' | 'worker' | 'suspend' | 'deconstruct' | 'study';

/** The workshop panel's accelerators; suspend stays on `Shift` (`[S-s]`, D-253). */
const WORKSHOP_KEYS: Readonly<Record<string, WorkshopAction>> = Object.freeze({
  n: 'new', o: 'orders', f: 'material', w: 'worker', s: 'suspend', x: 'deconstruct', t: 'study',
});

/** A study as the panels name it: "the craftsdwarf's workshop" for a workshop's, its own name ("Fittings") for recipes'. */
export function studyName(ctx: Pick<PanelContext, 'registry' | 'strings'>, row: StudyRow): string {
  if (row.workshop === undefined) return row.name;
  const name = ctx.registry.table<{ id: string; name: string }>('buildings').byId(row.workshop)?.name ?? row.name;
  return ctx.strings.get('ui.study.the', { name: name.toLowerCase() });
}

// ---------- drawing ----------

export interface GroupRow {
  readonly heading?: string;
  readonly text?: () => string;
  /** The row's lines at a width, in place of its text wrapped with a hanging indent (a recipe card). */
  readonly lines?: (width: number) => string[];
  readonly fg?: Rgb;
  /** A line that is read and never chosen (a folded count, a recipe not worked out): no highlight, no click. */
  readonly inert?: boolean;
}

/**
 * A list with group headings whose rows wrap at the list's width rather than cutting (the Orders
 * list, the notes of Add order and of the Workshop panel's recipes): a row's later lines hang under
 * its first. `state.selected` counts the rows that are not headings, and the selected row and the
 * heading over it stay in view. `state.scroll` is the first row drawn; a row's text is asked for only
 * when it is drawn or the scroll needs its height. Returns whether the list drew its scrollbar.
 */
export function wrappedList(s: Surface, rect: Rect, rows: readonly GroupRow[], state: ListState, onSelect: (index: number) => void,
  /** Called for each row drawn that is not a heading, with its cells and whether it is the selected row, after its text. */
  decorate?: (k: number, cells: Rect, selected: boolean) => void): boolean {
  const items: number[] = [];
  rows.forEach((row, k) => { if (row.heading === undefined && row.inert !== true) items.push(k); });
  state.selected = Math.max(0, Math.min(items.length - 1, state.selected));
  const at = items[state.selected] ?? 0;
  const memo = new Map<string, string[]>();
  const linesOf = (k: number, width: number): string[] => {
    const row = rows[k];
    if (row === undefined || row.heading !== undefined) return [''];
    const key = `${k}:${width}`;
    let lines = memo.get(key);
    if (lines === undefined) { lines = row.lines?.(width) ?? wrapHang(row.text?.() ?? '', width, 2); memo.set(key, lines); }
    return lines;
  };
  // Every row's lines are counted only when the rows are few; a long list has its scrollbar anyway.
  let total = 0;
  if (rows.length <= rect.rows) for (let k = 0; k < rows.length; k += 1) total += linesOf(k, rect.cols).length;
  const scrollbar = rows.length > rect.rows || total > rect.rows;
  const width = scrollbar ? rect.cols - 1 : rect.cols;
  const span = (from: number, to: number): number => { let n = 0; for (let k = from; k <= to; k += 1) n += linesOf(k, width).length; return n; };
  // The selected row and the heading over it stay in view; the list never ends above the window's foot.
  if (at - 1 < state.scroll) state.scroll = Math.max(0, at - 1);
  while (state.scroll < at && span(state.scroll, at) > rect.rows) state.scroll += 1;
  state.scroll = Math.max(0, Math.min(Math.max(0, rows.length - 1), state.scroll));
  let below = 0;
  for (let k = state.scroll; k < rows.length && below < rect.rows; k += 1) below += linesOf(k, width).length;
  while (state.scroll > 0 && below < rect.rows) {
    const more = linesOf(state.scroll - 1, width).length;
    if (below + more > rect.rows) break;
    state.scroll -= 1; below += more;
  }
  let y = rect.row;
  let k = state.scroll;
  for (; y < rect.row + rect.rows; k += 1) {
    const row = rows[k];
    if (row === undefined) { s.fill({ col: rect.col, row: y, cols: width, rows: 1 }, s.theme.black); y += 1; continue; }
    if (row.heading !== undefined) { s.fill({ col: rect.col, row: y, cols: width, rows: 1 }, s.theme.black); separator(s, rect.col, y, width, row.heading); y += 1; continue; }
    const lines = linesOf(k, width).slice(0, rect.row + rect.rows - y);
    const cells = { col: rect.col, row: y, cols: width, rows: lines.length };
    s.fill(cells, s.theme.black);
    lines.forEach((line, n) => label(s, rect.col, y + n, line, { width, keys: false, ...(row.fg === undefined ? {} : { fg: row.fg }) }));
    y += lines.length;
    if (row.inert === true) continue;
    if (k === at && items.length > 0) s.invert(cells);
    decorate?.(k, cells, k === at && items.length > 0);
    const index = items.indexOf(k);
    s.hit(cells, () => onSelect(index));
  }
  if (!scrollbar) return false;
  const shown = Math.max(1, k - state.scroll);
  const thumbRow = Math.floor((state.scroll * (rect.rows - 1)) / Math.max(1, rows.length - shown));
  for (let r = 0; r < rect.rows; r += 1) {
    s.put(rect.col + rect.cols - 1, rect.row + r, s.glyphs.index(r === Math.min(rect.rows - 1, thumbRow) ? '█' : '│'), s.theme.border, s.theme.black);
  }
  // Graphics mode: the track is a scrollbar's groove and thumb.
  if (graphics(s)) s.mark({ kind: 'scrollbar', rect: { col: rect.col + rect.cols - 1, row: rect.row, cols: 1, rows: rect.rows }, at: state.scroll, of: Math.max(rows.length, state.scroll + rect.rows) });
  s.scrollbar({ col: rect.col + rect.cols - 1, row: rect.row, cols: 1, rows: rect.rows }, (row) => {
    const at = Math.max(0, Math.min(rect.rows - 1, row - rect.row));
    const target = Math.round((at * (rows.length - 1)) / Math.max(1, rect.rows - 1));
    const index = items.findIndex((k) => k >= target);
    state.selected = index < 0 ? items.length - 1 : index;
  });
  return true;
}

/** A row of `[k] action` captions, each clickable at its own cells. */
function actionRow(s: Surface, col: number, row: number, width: number, parts: readonly { readonly text: string; readonly run?: Exclude<CaptionRun, null>; readonly fg?: Rgb }[], gap = 2): void {
  let c = col;
  for (const part of parts) {
    const room = width - (c - col);
    if (room <= 0) break;
    const n = label(s, c, row, part.text, { width: room, ...(part.fg === undefined ? {} : { fg: part.fg }) });
    if (typeof part.run === 'function') s.hit({ col: c, row, cols: n, rows: 1 }, part.run);
    else if (part.run !== undefined) arrowHits(s, c, row, part.text, n, part.run);
    c += n + gap;
  }
}

/** The clicks of `[S-↑↓] move`: up to the end of its `↑` the first, the rest the second. */
function arrowHits(s: Surface, col: number, row: number, text: string, cols: number, run: readonly [() => void, () => void]): void {
  const up = Math.min(cols, Array.from(text).indexOf('↑') + 1);
  if (up > 0) s.hit({ col, row, cols: up, rows: 1 }, run[0]);
  if (cols > up) s.hit({ col: col + up, row, cols: cols - up, rows: 1 }, run[1]);
}

function statusColor(s: Surface, kind: OrderStatus['kind']): Rgb {
  if (kind === 'in_progress') return s.theme.good;
  if (kind === 'queued') return s.theme.text;
  if (kind === 'done' || kind === 'stocked') return s.theme.dim;
  return s.theme.alert;
}

/** `ui-screens/panels.md` § Add order. */
function drawPicker(s: Surface, rect: Rect, panel: OrdersPanel, ctx: PanelContext): void {
  // "Add order" is a text field: its keys, and so its captions, are not rebound.
  asWritten(s, () => drawPickerFields(s, rect, panel, ctx));
}

function drawPickerFields(s: Surface, rect: Rect, panel: OrdersPanel, ctx: PanelContext): void {
  const t = s.theme;
  const strings = ctx.strings;
  const p = panel.picker;
  const width = rect.cols - 2;
  const col = rect.col + 1;
  const gfx = graphics(s);
  // Graphics mode: a workshop's own order has the workshop's picture before the title, as its panel has before its name.
  const shop = gfx && p.fixed && ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14').get(p.workshopId) : undefined;
  if (shop !== undefined) drawIcon(s, col, rect.row, buildingIcon(ctx.registry, shop.typeId));
  const titleAt = shop === undefined ? 0 : ICON_COLS;
  label(s, col + titleAt, rect.row, strings.get('ui.orders.picker.title'), { fg: t.key, width: width - titleAt });
  const find = strings.get('ui.orders.picker.find');
  label(s, col, rect.row + 1, find, { width });
  textField(s, col + find.length + 1, rect.row + 1, Math.max(1, width - find.length - 5), { value: p.filter, focused: p.field === 'recipe', maxLength: width }, () => { p.field = 'recipe'; });
  // The workshop is shown for a workshop's own order too, where it cannot change.
  // A slab's order asks whose it is; one with a name is one, made once, so it has no quantity or mode.
  const slab = panel.pickerSlab(ctx);
  const named = slab && panel.pickerMemorial(ctx) !== 0;
  const fields: PickerField[] = [...(slab ? ['memorial' as const] : []), ...(named ? [] : ['quantity' as const, 'mode' as const]), 'material', 'where'];
  // A value too long for its row ("any craftsdwarf's workshop") wraps under itself, the list giving up the rows.
  const recipe = panel.pickerRecipe(ctx);
  const valueCols = Math.max(1, width - 11);
  const values = new Map(fields.filter((field) => field !== 'quantity').map((field) => [field, wrapHang(field === 'mode' ? strings.get(`ui.orders.picker.mode.${p.mode}`, { n: p.quantity })
    : field === 'material' ? panel.pickerMaterialText(ctx, recipe) : field === 'memorial' ? panel.pickerMemorialText(ctx)
      : panel.whereName(ctx, p.workshopId, recipe), valueCols, 0)] as const));
  const maker = panel.pickerMaker(ctx, recipe);
  const makerLines = maker === null ? [] : wrapText(maker, width - 2, 3);
  const bottom = makerLines.length + fields.length + 2 + [...values.values()].reduce((n, lines) => n + lines.length - 1, 0);
  const rows = panel.pickerRows(ctx);
  panel.noteOre(ctx, recipe);
  // Opened from a workshop, what every `○` recipe listed lacks alike is said once above the list, as the
  // Workshop panel says it; the list from every workshop mixes their inputs and keeps each row's note.
  const reader = panel.reader(ctx);
  const shared = !p.fixed || reader === null ? null : sharedNote(ctx, Array.from(new Set(rows.flatMap((row) => ('recipe' in row ? [row.recipe] : []))))
    .flatMap((recipe) => {
      const r = reader.isRunnable(recipe.id, p.workshopId);
      return r.runnable ? [] : [{ recipe, reason: r.reason }];
    }));
  const said = sharedLines(shared, width);
  said.forEach((line, n) => label(s, col, rect.row + 2 + n, line, { fg: t.dim, width, keys: false }));
  const top = rect.row + 2 + said.length;
  const height = Math.max(1, rect.rows - 2 - said.length - bottom);
  // A page is the recipes a screen shows: in graphics mode each is a card three lines tall at least.
  p.height = gfx ? Math.max(1, Math.floor(height / CARD_LINES)) : height;
  // Two workshop types can make a thing of the same name ("Door"): such rows say which one.
  const seen = new Map<string, string>();
  const twins = new Set<string>();
  for (const row of rows) {
    if (!('recipe' in row)) continue;
    const other = seen.get(row.recipe.name);
    if (other !== undefined && other !== row.recipe.id) twins.add(row.recipe.name);
    seen.set(row.recipe.name, row.recipe.id);
  }
  const workshopOf = (recipe: RecipeRow): string => ctx.registry.table<{ id: string; name: string }>('buildings').byId(recipe.workshop)?.name ?? recipe.workshop.replace(/_/g, ' ');
  if (rows.every((row) => 'heading' in row)) {
    label(s, col, rect.row + 2, p.filter === '' ? strings.get('ui.orders.no_recipes') : strings.get('ui.orders.no_recipe', { filter: p.filter }), { fg: t.dim, width, keys: false });
  } else {
    // Graphics mode: each recipe a card as the Workshop panel draws it, its output's and inputs' pictures (`recipeCard`).
    const cards = new Map<number, (width: number) => RecipeCard>();
    wrappedList(s, { col, row: top, cols: width, rows: height }, rows.map((row, k): GroupRow => {
      if ('heading' in row) return { heading: row.heading };
      // A recipe not worked out yet is read, never chosen: it names the study that opens it and where.
      if ('unknown' in row) {
        return { text: () => unknownText(ctx, row), fg: t.dim, inert: true };
      }
      const recipe = row.recipe;
      // A twin whose note is its missing workshop ("· no forge") is named by that note alone.
      const named = `${oreGives(ctx, row.recipe)}${twins.has(recipe.name) && panel.rank(ctx, recipe) !== 2 ? ` · ${workshopOf(recipe)}` : ''}`;
      const dot = (): string => (panel.makeable(ctx, recipe) ? '●' : '○');
      const text = (): string => {
        const full = panel.pickerNote(ctx, recipe);
        const note = shared !== null && full === shared.note ? shared.short : full;
        return `${dot()} ${named}${note === '' ? '' : ` ${note}`}`;
      };
      const fg = panel.rank(ctx, recipe) === 2 ? { fg: t.dim } : panel.foodNote(ctx, recipe) !== '' && panel.foodShort(ctx) ? { fg: t.alert } : {};
      if (!gfx) return { text, ...fg };
      const memo = new Map<number, RecipeCard>();
      const card = (cols: number): RecipeCard => {
        let found = memo.get(cols);
        if (found === undefined) {
          const full = panel.pickerNote(ctx, recipe);
          const study = panel.studyOf(ctx, recipe.id);
          found = recipeCard(ctx, recipe, panel.makeable(ctx, recipe), text(), `${dot()} ${named}${full === '' ? '' : ` ${full}`}`, cols, study === undefined ? undefined : studyIcon(ctx, study));
          memo.set(cols, found);
        }
        return found;
      };
      cards.set(k, card);
      return { text, lines: (cols) => card(cols).lines, ...fg };
    }), p.list, (index) => {
      // A click selects; a click on the selected recipe adds it. The one lit as the picker opens is not chosen yet (T-1794).
      if (index === p.list.selected && p.chosen) panel.pickerAdd(ctx);
      else { p.list.selected = index; p.typing = false; p.chosen = true; panel.move(0, ctx); }
    }, gfx ? (k, cells, selected) => { const card = cards.get(k); if (card !== undefined) drawRecipeCard(s, cells, card(cells.cols), selected); } : undefined);
  }
  let row = top + height;
  separator(s, col, row, width); row += 1;
  // Graphics mode: the focused field is a brass row in place of its `▶`.
  const caption = (field: PickerField, name: string, rows = 1): number => {
    rowMark(s, { col, row, cols: width, rows }, p.field === field);
    return label(s, col, row, `${p.field === field && !gfx ? '▶' : ' '} ${name.padEnd(9)}`, { width, fg: p.field === field ? t.value : t.text });
  };
  // A study is ordered once, of its trials (12 § Studies): its quantity, mode and material give way to one
  // dim note in their rows, so the list keeps its height as the choice moves between a recipe and a study.
  const study = recipe?.study !== undefined;
  if (study) {
    const note = wrapText(strings.get('ui.orders.picker.study'), width - 2, 3);
    note.forEach((line, k) => label(s, col + 2, row + k, line, { fg: t.dim, width: width - 2, keys: false }));
    row += 3;
  }
  for (const field of fields) {
    if (row >= rect.row + rect.rows - 1) break;
    if (study && field !== 'where') continue;
    if (field === 'quantity') {
      const n = caption(field, p.mode === 'maintain' ? strings.get('ui.orders.picker.keep') : strings.get('ui.orders.picker.quantity'));
      numberField(s, col + n, row, p.quantity, (delta) => { p.field = 'quantity'; panel.pickerAdjust(ctx, 'quantity', delta); }, { min: ORDER_COUNT_MIN, max: ORDER_COUNT_MAX, width: 3 });
    } else {
      const name = field === 'mode' ? strings.get('ui.orders.picker.mode') : field === 'material' ? strings.get('ui.orders.picker.material') : field === 'memorial' ? strings.get('ui.orders.picker.memorial') : strings.get('ui.orders.picker.where');
      const lines = (values.get(field) ?? ['']).slice(0, Math.max(1, rect.row + rect.rows - 1 - row));
      const n = caption(field, name, lines.length);
      const locked = field === 'where' && p.fixed;
      // Graphics mode: a value is a plate a click steps, as a closed dropdown is; a fixed one is greyed.
      if (gfx) s.mark({ kind: 'button', rect: { col: col + n - 1, row, cols: Math.min(width - n + 1, Math.max(...lines.map((line) => Array.from(line).length)) + 2), rows: lines.length }, state: locked ? 'disabled' : 'normal' });
      lines.forEach((line, k) => label(s, col + n, row + k, line, { fg: locked ? t.dim : field === 'memorial' && panel.pickerMemorial(ctx) === null ? t.alert : t.value, width: width - n, keys: false }));
      if (!locked) s.hit({ col, row, cols: width, rows: lines.length }, () => { p.field = field; panel.pickerAdjust(ctx, field, 1); });
      row += lines.length - 1;
    }
    row += 1;
  }
  for (const line of makerLines) {
    if (row >= rect.row + rect.rows - 1) break;
    label(s, col + 2, row, line, { fg: t.text, width: width - 2, keys: false });
    row += 1;
  }
  actionRow(s, col, rect.row + rect.rows - 1, width, [
    { text: strings.get('ui.orders.picker.add'), run: () => void panel.pickerAdd(ctx) },
    { text: strings.get('ui.orders.picker.field'), run: () => void panel.pickerKey(ctx, { key: 'Tab', repeat: false, shift: false, ctrl: false, alt: false, meta: false }) },
    { text: strings.get('ui.orders.picker.back'), run: () => panel.closePicker(ctx) },
  ], 1);
}

export function drawOrdersPanel(s: Surface, rect: Rect, panel: OrdersPanel, ctx: PanelContext): void {
  const reader = panel.reader(ctx);
  if (reader === null) return;
  const t = s.theme;
  const strings = ctx.strings;
  const width = rect.cols - 2;
  const col = rect.col + 1;
  const gfx = graphics(s);
  if (panel.picker.open) { drawPicker(s, rect, panel, ctx); return; }
  if (panel.materialShowing(ctx)) {
    // Graphics mode: the order's picture before the title, and each option's before its row: what the
    // order makes, in that material's colour (a class, or any, in its greys).
    const recipe = gfx ? panel.selectedRecipe(ctx) : undefined;
    const titleAt = recipe === undefined ? 0 : ICON_COLS;
    if (recipe !== undefined) drawIcon(s, col, rect.row, recipeIcon(ctx, recipe));
    label(s, col + titleAt, rect.row, strings.get('ui.orders.material_title'), { fg: t.key, width: width - titleAt });
    const options = panel.materialOptions(ctx);
    const listRect = { col, row: rect.row + 1, cols: width, rows: Math.max(1, rect.rows - 3) };
    list(s, listRect, options.map((option) => materialOptionText(strings, option)), panel.materials, (i) => panel.chooseMaterial(ctx, i));
    if (recipe !== undefined) listIcons(s, rect.col, listRect.row, listRect.rows, panel.materials.scroll, options.length, (i) => materialOptionIcon(ctx, recipe, options[i]?.id ?? ''));
    // The footer's pieces are buttons: each does what its key does.
    const press = (key: string) => (): void => panel.materialKey(ctx, { key, repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    captionButtons(s, col, rect.row + rect.rows - 1, strings.get('ui.orders.material_help'), [press('Enter'), press('Esc')], { width });
    return;
  }
  // One workshop's list is headed by its name; the whole fortress's by each workshop in turn.
  actionRow(s, col, rect.row, width, [
    { text: strings.get('ui.orders.new'), run: () => panel.openPicker(ctx, { workshopId: panel.workshopId }) },
    ...(panel.workshopId === 0 ? [{ text: strings.get('ui.orders.scope.all'), fg: t.dim }] : []),
  ]);
  panel.settleSelection(ctx);
  const rows = panel.rows(ctx);
  // The list, a rule, the selected order's six lines, then the standing orders under their rule. In
  // graphics mode the panel's last row is its frame's bottom edge, so the standing orders end a row above it,
  // and they are folded to their rule's line until it is clicked.
  const foot = gfx ? 1 : 0;
  const standingRows = gfx && !panel.standingOpen ? 0 : STANDING_ORDERS.length;
  // T-1662: a workshop's study goes on to say what the workshop itself takes: its lines past the first come off the list.
  const about = studyAbout(ctx, panel, width);
  // What the selected order waits for is said in full, its rows past the second off the list too.
  const chosenRow = rows.length === 0 ? undefined : panel.selectedRow(ctx);
  const saying = chosenRow === undefined ? [] : wrapText(panel.status(ctx, chosenRow).long, width, STATUS_ROWS);
  const height = Math.max(3, rect.rows - 1 - 7 - 1 - standingRows - foot - Math.max(0, about.length - 1) - Math.max(0, saying.length - 2));
  if (rows.length === 0) {
    const top = panel.workshopId === 0 ? rect.row + 1 : rect.row + 2;
    if (panel.workshopId !== 0) separator(s, col, rect.row + 1, width, buildingName(ctx, panel.workshopId));
    label(s, col, top, strings.get(panel.workshopId === 0 ? 'ui.orders.empty1' : 'ui.orders.none_here'), { fg: t.dim, width });
    if (panel.workshopId === 0) label(s, col, top + 1, strings.get('ui.orders.empty2'), { fg: t.dim, width });
  } else {
    const grouped: GroupRow[] = [];
    const cards = new Map<number, (width: number) => RecipeCard>();
    /** The order of each grouped row (none for a heading). */
    const orderOf: (OrderRow | undefined)[] = [];
    let group = '';
    for (const row of rows) {
      const heading = row.kind === 'done' ? strings.get('ui.orders.group.finished')
        : row.entry.workshopId === 0 ? strings.get('ui.orders.group.global') : buildingName(ctx, row.entry.workshopId);
      if (heading !== group) { grouped.push({ heading }); orderOf.push(undefined); }
      group = heading;
      const text = (): string => keepCounts(panel.rowText(ctx, row));
      const fg = statusColor(s, panel.status(ctx, row).kind);
      const recipe = gfx ? reader.recipe(row.kind === 'live' ? row.entry.order.recipe : row.done.recipeId) : undefined;
      if (recipe === undefined) grouped.push({ text, fg });
      else {
        // Graphics mode: each order a card one row tall, its output's picture before its words, a row
        // too long wrapped under itself (`orderLine`).
        const memo = new Map<number, RecipeCard>();
        const card = (cols: number): RecipeCard => {
          let found = memo.get(cols);
          if (found === undefined) { found = orderLine(ctx, panel, row, recipe, cols); memo.set(cols, found); }
          return found;
        };
        cards.set(grouped.length, card);
        grouped.push({ text, lines: (cols) => card(cols).lines, fg });
      }
      orderOf.push(row);
    }
    // A row too long for the panel ("×1 Brew drink · waiting for plant (0)") wraps its status under itself, in either mode.
    let shown = 0;
    wrappedList(s, { col, row: rect.row + 1, cols: width, rows: height }, grouped, panel.list, (i) => { panel.list.selected = i; },
      (k, cells, selected) => {
        shown += 1;
        if (!gfx) return;
        const card = cards.get(k);
        const order = orderOf[k];
        if (card === undefined || order === undefined) { rowMark(s, cells, selected); return; }
        drawRecipeCard(s, cells, card(cells.cols), selected, orderTone(panel.status(ctx, order).kind));
      });
    panel.shown = Math.max(1, shown);
  }
  let row = rect.row + 1 + height;
  const end = rect.row + rect.rows - foot;
  separator(s, col, row, width); row += 1;
  const selected = panel.selectedRow(ctx);
  if (selected !== undefined && row + 6 <= end) {
    const status = panel.status(ctx, selected);
    saying.forEach((line, k) => label(s, col, row + k, line, { fg: statusColor(s, status.kind), width }));
    row += Math.max(0, saying.length - 2);
    // 12 § Cloth kept for dressings, Let go: the way out has a row of its own.
    const kept = panel.keptLine(ctx, selected);
    if (kept !== '' && row + 7 <= end) {
      captionButtons(s, col, row + 2, kept, [() => void panel.toggleKept(ctx)], { width });
      row += 1;
    }
    if (status.seen !== undefined && row + 7 <= end) {
      captionButtons(s, col, row + 2, strings.get('ui.orders.ore_show', { ore: status.seen.ore }), [() => void panel.showOre(ctx)], { width });
      row += 1;
    }
    const study = selected.kind === 'live' ? panel.studyOf(ctx, selected.entry.order.recipe) : undefined;
    if (study !== undefined && selected.kind === 'live') {
      // A study's order (12 § Studies): its points and its trial, then its priority, removal and place.
      const order = selected.entry.order;
      about.forEach((line, k) => label(s, col, row + 2 + k, line, { fg: t.dim, width }));
      row += about.length - 1;
      actionRow(s, col, row + 3, width, [{ text: strings.get(order.priority === PRIORITY_MAX ? 'ui.orders.priority_last' : 'ui.orders.priority', { n: order.priority }), run: () => panel.nextPriority(ctx) }]);
      actionRow(s, col, row + 5, width, [
        { text: strings.get('ui.orders.actions.remove'), run: () => panel.remove(ctx) },
        { text: strings.get('ui.orders.actions.move'), run: [() => void panel.reorder(ctx, -1), () => void panel.reorder(ctx, 1)] },
      ], 1);
    } else if (selected.kind === 'live') {
      const order = selected.entry.order;
      const maintain = order.mode === 'maintain';
      const dead = panel.memorialOf(selected);
      const name = strings.get(maintain ? 'ui.orders.keep' : 'ui.orders.count');
      if (dead === 0) {
        const n = label(s, col, row + 2, `${name} `, { width });
        const used = numberField(s, col + n, row + 2, maintain ? order.threshold : order.remaining, (delta) => panel.adjust(ctx, delta), { min: ORDER_COUNT_MIN, max: ORDER_COUNT_MAX, id: `order:${String(orderKeys(panel.entries(ctx))[panel.list.selected])}` });
        // `[+/-]` is a button too: its `+` adds one and the rest takes one, ten with a shift-click, as the keys with `Shift`.
        const step = (sign: number) => (): void => panel.adjust(ctx, sign * (ctx.shiftClick() ? ORDER_COUNT_BIG_STEP : 1));
        const help = strings.get('ui.orders.count_help');
        const beside = width - n - used - 1;
        // A count of three figures leaves room for less: its own `[-]` and `[+]` stand there already.
        if (Array.from(help).length <= beside) captionButtons(s, col + n + used + 1, row + 2, help, [[step(1), step(-1)]], { fg: t.dim, width: beside });
        else label(s, col + n + used + 1, row + 2, strings.get('ui.orders.count_help_short'), { fg: t.dim, width: beside });
      } else label(s, col, row + 2, strings.get('ui.orders.slab_for', { name: buildings(ctx)?.deadName(dead) ?? '' }), { width, keys: false });
      const mode = strings.get('ui.orders.mode_action', { mode: strings.get(`ui.orders.mode.${order.mode}`) });
      const priority = strings.get(order.priority === PRIORITY_MAX ? 'ui.orders.priority_last' : 'ui.orders.priority', { n: order.priority });
      // Beside "keep in stock" a narrow panel has no room to say which end is first.
      const room = dead === 0 ? width - mode.length - 2 : width;
      actionRow(s, col, row + 3, width, [
        ...(dead === 0 ? [{ text: mode, run: () => panel.toggleMode(ctx) }] : []),
        { text: room >= priority.length ? priority : strings.get('ui.orders.priority_short', { n: order.priority }), run: () => panel.nextPriority(ctx) },
      ]);
      const transform = reader.recipe(order.recipe)?.transform === true;
      actionRow(s, col, row + 4, width, [
        { text: strings.get('ui.orders.material', { material: panel.orderMaterialText(ctx, order) }), run: () => panel.openMaterials(ctx) },
        // A transform recipe offers its target type too (12 § Work orders).
        ...(transform ? [{ text: strings.get('ui.orders.target', { target: panel.targetName(ctx, order.targetType) }), run: () => panel.nextTarget(ctx) }] : []),
      ]);
      actionRow(s, col, row + 5, width, [
        { text: strings.get('ui.orders.actions.remove'), run: () => panel.remove(ctx) },
        { text: strings.get('ui.orders.actions.repeat'), run: () => void panel.repeat(ctx) },
        { text: strings.get('ui.orders.actions.move'), run: [() => void panel.reorder(ctx, -1), () => void panel.reorder(ctx, 1)] },
      ], 1);
    } else {
      actionRow(s, col, row + 2, width, [
        { text: strings.get('ui.orders.actions.repeat'), run: () => void panel.repeat(ctx) },
        { text: strings.get('ui.orders.actions.clear'), run: () => panel.remove(ctx) },
      ]);
    }
  } else if (selected === undefined && panel.finished[0] !== undefined && row < end) {
    actionRow(s, col, row, width, [{ text: strings.get('ui.orders.actions.repeat'), run: () => void panel.repeat(ctx) }]);
  }
  row += 6;
  if (row >= end) return;
  const standing = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
  if (gfx) {
    // Graphics mode: the rule is a button that shows or folds the switches; folded, it says how many are off.
    const off = STANDING_ORDERS.filter((name) => standing?.standingOrder(name) !== true).length;
    const caption = panel.standingOpen ? strings.get('ui.orders.standing_shown')
      : off === 0 ? strings.get('ui.orders.standing_all_on') : strings.get('ui.orders.standing_some_off', { n: off });
    separator(s, col, row, width, caption);
    const cells = { col, row, cols: width, rows: 1 };
    s.hit(cells, () => { panel.standingOpen = !panel.standingOpen; });
    s.tooltip(cells, strings.get(panel.standingOpen ? 'ui.orders.standing_fold_tip' : 'ui.orders.standing_show_tip'));
    row += 1;
    if (!panel.standingOpen) return;
  } else {
    separator(s, col, row, width, strings.get('ui.orders.standing')); row += 1;
  }
  for (const name of STANDING_ORDERS) {
    if (row >= end) break;
    const on = standing?.standingOrder(name) === true;
    const caption = standingCaption(name);
    // Graphics mode: the box is a slide switch two cells wide (not a key cap), its state in its tooltip.
    label(s, col, row, `[${on ? '■' : '□'}] ${caption}`, graphics(s) ? { width, keys: false } : { width });
    if (graphics(s)) {
      const box = { col, row, cols: 3, rows: 1 };
      s.mark({ kind: 'toggle', rect: box, on, look: 'switch' });
      s.tooltip(box, strings.get(on ? 'ui.orders.standing_on' : 'ui.orders.standing_off', { order: caption }));
    }
    s.hit({ col, row, cols: width, rows: 1 }, () => ctx.submit({ type: 'SetStandingOrder', name, on: !standing?.standingOrder(name) }));
    row += 1;
  }
}

/**
 * Why a workshop is idle, with the input named (`12` § Operation 3: "waiting for <input>"; D-U4).
 * The saved `lastBlockedReason` folds every missing input into `missing_input` (an empty container into `no_empty_container`, an input out of reach into `out_of_reach`); the reader's
 * `isRunnable` of the orders in turn says which one.
 */
export function workshopWaiting(reader: WorkshopsReader, id: EntityId, workshop: Workshop): string | null {
  return workshopWaitingOrder(reader, id, workshop).reason;
}

/** {@link workshopWaiting}, with the order whose input it names and that order's recipe, when it names one. */
export function workshopWaitingOrder(reader: WorkshopsReader, id: EntityId, workshop: Workshop): { reason: string | null; order?: WorkOrder; recipe?: RecipeRow } {
  const last = workshop.lastBlockedReason;
  if (last === null) return { reason: null };
  if (last !== 'missing_input' && last !== 'no_empty_container' && last !== 'out_of_reach') return { reason: last };
  for (const order of workshop.orders) {
    const recipe = reader.recipe(order.recipe);
    const why = recipe === undefined ? null : reader.isRunnable(recipe.id, id, order).reason;
    if (why !== null && why !== 'complete' && why !== 'stocked' && recipe !== undefined) return { reason: why, order, recipe };
  }
  return { reason: 'inputs' };
}

/** The rows the workshop panel keeps under its recipe list: the rule, three orders, three action rows, two block lines. */
const WORKSHOP_FOOT_ROWS = 9;
const WORKSHOP_ORDER_ROWS = 3;

/**
 * `ui-screens/panels.md` § Workshop. `act` runs an action by click (the keys go through
 * {@link OrdersPanel.workshopKey}); without it the captions are drawn but not clickable.
 */
export function drawWorkshopPanel(s: Surface, rect: Rect, id: EntityId, panel: OrdersPanel, ctx: PanelContext, act?: (action: WorkshopAction, recipeId?: string) => void): void {
  const reader = panel.reader(ctx);
  const building = ctx.readers.of<BuildingsReader>('14').get(id);
  const workshop = ctx.readers.entities.get(id, C.Workshop) as Workshop | undefined;
  if (reader === null || building === undefined || workshop === undefined) return;
  const t = s.theme;
  const strings = ctx.strings;
  const col = rect.col + 1; const width = rect.cols - 2;
  const run = (action: WorkshopAction, recipeId?: string): (() => void) | undefined => (act === undefined ? undefined : () => act(action, recipeId));
  const part = (text: string, action: WorkshopAction): { text: string; run?: () => void } => {
    const click = run(action);
    return click === undefined ? { text } : { text, run: click };
  };
  // A workshop that no recipe names (an old save's magma kiln) has nothing to offer but to be taken apart.
  if (!workshopHasWork(ctx.registry, building.typeId, reader.recipesFor(building.typeId).length)) {
    label(s, col, rect.row, buildingName(ctx, id), { fg: t.key, width });
    label(s, col, rect.row + 1, strings.get('ui.workshop.no_recipes'), { fg: t.dim, width, keys: false });
    actionRow(s, col, rect.row + 3, width, [part(strings.get('ui.workshop.deconstruct'), 'deconstruct')]);
    return;
  }
  const graphics = s.mode === 'graphics';
  // Graphics mode (24 § Graphical interface › Graphical layouts): the workshop's picture before its name.
  if (graphics) {
    drawIcon(s, col, rect.row, buildingIcon(ctx.registry, building.typeId));
    label(s, col + ICON_COLS, rect.row, buildingName(ctx, id), { fg: t.key, width: width - ICON_COLS });
  } else label(s, col, rect.row, buildingName(ctx, id), { fg: t.key, width });
  // `[w]`: the worker picker stands in for the rest of the panel until a row is chosen or Esc.
  if (panel.workerPick.open && panel.workerPick.workshopId === id && graphics) {
    label(s, col, rect.row + 1, strings.get('ui.workshop.pick.title'), { fg: t.dim, width, keys: false });
    drawWorkerPortraits(s, { col, row: rect.row + 3, cols: width, rows: Math.max(1, rect.rows - 4) }, id, workshop, panel, ctx);
    return;
  }
  if (panel.workerPick.open && panel.workerPick.workshopId === id) {
    label(s, col, rect.row + 1, strings.get('ui.workshop.pick.title'), { fg: t.dim, width, keys: false });
    const rows = panel.pickRows(ctx, id);
    const selected = panel.workerPick.selected;
    const listRect = { col, row: rect.row + 3, cols: width, rows: Math.max(1, rect.rows - 4) };
    // Each row the dwarf's short name, then its skill and level and where else it is busy, wrapped
    // under itself four cells in: the level is what the picker is for, and is never cut.
    const lines = rows.map((row) => wrapHang(workerRowText(row.text), width - 4, 0));
    let r = listRect.row;
    for (let index = pickerScroll(lines.map((l) => l.length), selected, listRect.rows); index < rows.length; index += 1) {
      const row = rows[index] as { dwarfId: EntityId; text: string };
      const parts = lines[index] as string[];
      if (r + parts.length > listRect.row + listRect.rows) break;
      const assigned = row.dwarfId === workshop.assignedWorker;
      const fg = index === selected ? t.key : t.text;
      parts.forEach((part, k) => label(s, col, r + k, k === 0 ? `${index === selected ? '▸ ' : '  '}${assigned ? '● ' : '○ '}${part}` : `    ${part}`, { fg, width, keys: false }));
      s.hit({ col, row: r, cols: width, rows: parts.length }, () => panel.chooseWorker(ctx, id, index));
      r += parts.length;
    }
    return;
  }
  const worker = workshop.assignedWorker === 0 ? panel.anyWorker(ctx, id) : ctx.readers.entities.get(workshop.assignedWorker, C.Creature)?.name ?? '?';
  label(s, col, rect.row + 1, strings.get('ui.workshop.worker', { name: worker }), { width });
  // 10 § Inspiration: a bench a maker has for its idea says whose and what.
  const idea = workedIdea(ctx, id);
  const state = [workshop.suspended ? strings.get('ui.workshop.suspended') : '', reader.isMagmaPowered(id) ? strings.get('ui.workshop.magma') : '', idea === undefined ? '' : strings.get('ui.workshop.inspired', { dwarf: makerName(ctx.readers, strings, idea.dwarfId), name: idea.design.name })].filter((x) => x !== '').join(' · ');
  const recipes = panel.workshopRecipes(ctx, id);
  const studies = panel.workshopStudies(ctx, id);
  // 12 § Studies: a fortress that studies keeps rows under the orders for the chosen study and `[t]`.
  const studying = reader.studying();
  const runnable = new Map(recipes.map((recipe) => [recipe.id, reader.isRunnable(recipe.id, id)]));
  // What every `○` recipe lacks alike is said once, on the state row when it is free, and each row keeps "· no log".
  const shared = sharedNote(ctx, recipes.flatMap((recipe) => {
    const r = runnable.get(recipe.id);
    return r === undefined || r.runnable ? [] : [{ recipe, reason: r.reason }];
  }));
  const said = sharedLines(shared, width);
  const top = rect.row + 2 + (state === '' ? 0 : 1);
  label(s, col, rect.row + 2, state, { fg: workshop.suspended ? t.alert : idea !== undefined ? s.color('artifact_gold') : t.dim, width, keys: false });
  said.forEach((line, n) => label(s, col, top + n, line, { fg: t.dim, width, keys: false }));
  const rule = Math.max(rect.row + 3, top + said.length);
  separator(s, col, rule, width, strings.get('ui.workshop.recipes'));
  // The chosen study: what it opens, what a trial costs and how many its likely worker still needs. A long one takes its rows off the list.
  const chosen = studying ? panel.selectedStudy(ctx, id) : undefined;
  const about = chosen === undefined ? [] : wrapText(studyExplain(ctx, chosen), width, WORKSHOP_STUDY_EXPLAIN_MAX);
  const aboutRows = Math.max(WORKSHOP_STUDY_EXPLAIN, about.length);
  // Under it, the row of `[t]`.
  // What the first waiting order waits for, in full: its rows past the second come off the list too.
  const waiting = workshopWaitingOrder(reader, id, workshop);
  const why = wrapText(workshopBlockText(ctx, waiting.reason, waiting.recipe, waiting.order), width, STATUS_ROWS);
  const foot = rect.row + rect.rows - WORKSHOP_FOOT_ROWS - (studying ? aboutRows + 1 : 0) - Math.max(0, why.length - 2);
  const grouped = panel.workshopGroups(ctx, id);
  const ordered = grouped.flatMap((row) => 'recipe' in row ? [row.recipe] : []);
  const stateList = panel.workshopList(id);
  const recipeRect = { col, row: rule + 1, cols: width, rows: Math.max(1, foot - rule - 1) };
  // A `○` recipe says what this workshop lacks for it one step back, as Add order does, and wraps.
  // Graphics mode: each recipe a card with its output's and inputs' pictures (`recipeCard`).
  const cards = new Map<number, (width: number) => RecipeCard>();
  const scrollbar = wrappedList(s, recipeRect, grouped.map((row, k): GroupRow => {
    if ('heading' in row) return row;
    const recipe = row.recipe;
    const r = runnable.get(recipe.id) ?? reader.isRunnable(recipe.id, id);
    const can = r.runnable;
    const text = (): string => {
      const note = can ? '' : shared !== null ? shared.short : chainNote(ctx, recipe, r.reason);
      return `${can ? '●' : '○'} ${oreGives(ctx, recipe)}${note === '' ? '' : ` ${note}`}`;
    };
    if (!graphics) return { text, fg: can ? t.good : t.dim };
    const memo = new Map<number, RecipeCard>();
    const card = (cols: number): RecipeCard => {
      let found = memo.get(cols);
      if (found === undefined) {
        const full = can ? '' : chainNote(ctx, recipe, r.reason);
        found = recipeCard(ctx, recipe, can, text(), `${can ? '●' : '○'} ${oreGives(ctx, recipe)}${full === '' ? '' : ` ${full}`}`, cols);
        memo.set(cols, found);
      }
      return found;
    };
    cards.set(k, card);
    return { text, lines: (cols) => card(cols).lines, fg: can ? t.good : t.dim };
  }).concat(studyGroupRows(s, ctx, studies, grouped.length, cards)), stateList, (index) => {
    const again = index === stateList.selected;
    stateList.selected = index;
    const recipe = ordered[index];
    if (recipe !== undefined) run('new', recipe.id)?.();
    // A study row is chosen by a click, and ordered by a click on it chosen.
    else if (again && act !== undefined) act('study');
  }, graphics ? (k, cells, selected) => { const card = cards.get(k); if (card !== undefined) drawRecipeCard(s, cells, card(cells.cols), selected); } : undefined);
  // Clicking the scrollbar browses later recipes without opening an order.
  if (scrollbar) for (let r = 0; r < recipeRect.rows; r += 1) {
    s.hit({ col: col + width - 1, row: recipeRect.row + r, cols: 1, rows: 1 }, () => {
      const at = Math.round(r * (grouped.length - 1) / Math.max(1, recipeRect.rows - 1));
      const recipe = grouped.slice(at).find((row) => 'recipe' in row);
      if (recipe !== undefined && 'recipe' in recipe) stateList.selected = ordered.indexOf(recipe.recipe);
    });
  }
  const orderRows = reader.ordersOf(id);
  separator(s, col, foot, width, strings.get('ui.workshop.orders', { n: orderRows.length }));
  // The orders in their rows, each wrapped under itself. When they do not all fit, the last row says
  // how many are not shown and that `[o]` shows them, and the orders before it fill the rows above.
  const orderLines = orderRows.map((order, k) => {
    const row: OrderRow = { kind: 'live', entry: { workshopId: id, index: k, order } };
    return { row, lines: wrapHang(keepCounts(panel.rowText(ctx, row)), width, 2) };
  });
  const allFit = orderLines.reduce((n, o) => n + o.lines.length, 0) <= WORKSHOP_ORDER_ROWS;
  const room = allFit ? WORKSHOP_ORDER_ROWS : WORKSHOP_ORDER_ROWS - 1;
  // After Add order (T-1169) the order it placed is lit; when they do not all fit, the rows show the
  // newest orders under "+N more", so the new one is in view.
  const lit = panel.addedIndex(ctx, id);
  const newest = lit >= 0 && !allFit;
  const shown: typeof orderLines = [];
  let used = 0;
  for (let k = 0; k < orderLines.length; k += 1) {
    const o = orderLines[newest ? orderLines.length - 1 - k : k] as (typeof orderLines)[number];
    if (used + o.lines.length > room) break;
    if (newest) shown.unshift(o); else shown.push(o);
    used += o.lines.length;
  }
  const hidden = orderLines.length - shown.length;
  const more = newest ? foot + 1 : foot + WORKSHOP_ORDER_ROWS;
  let orderAt = newest && hidden > 0 ? foot + 2 : foot + 1;
  for (const { row, lines } of shown) {
    lines.forEach((line, n) => label(s, col, orderAt + n, line, { fg: statusColor(s, panel.status(ctx, row).kind), width, keys: false }));
    const cells = { col, row: orderAt, cols: width, rows: lines.length };
    if (row.kind === 'live' && row.entry.index === lit) { s.invert(cells); rowMark(s, cells, true); }
    const click = run('orders');
    if (click !== undefined) s.hit(cells, click);
    orderAt += lines.length;
  }
  if (hidden > 0) {
    label(s, col, more, strings.get('ui.workshop.more_orders', { n: hidden }), { fg: t.dim, width });
    const click = run('orders');
    if (click !== undefined) s.hit({ col, row: more, cols: width, rows: 1 }, click);
  }
  let actions = foot + 1 + WORKSHOP_ORDER_ROWS;
  if (studying) {
    about.forEach((line, k) => label(s, col, actions + k, line, { fg: t.dim, width }));
    actions += aboutRows;
    actionRow(s, col, actions, width, [part(strings.get('ui.workshop.new'), 'new'), part(strings.get('ui.workshop.its_orders'), 'orders')]);
    // `[t]` only where something is left to work out.
    actionRow(s, col, actions + 1, width, [...(studies.length === 0 ? [] : [part(strings.get('ui.workshop.study'), 'study')]), part(strings.get('ui.workshop.worker_action'), 'worker')]);
    actionRow(s, col, actions + 2, width, [part(strings.get('ui.workshop.material'), 'material')]);
    actions += 1;
  } else {
    actionRow(s, col, actions, width, [part(strings.get('ui.workshop.new'), 'new'), part(strings.get('ui.workshop.its_orders'), 'orders')]);
    actionRow(s, col, actions + 1, width, [part(strings.get('ui.workshop.material'), 'material'), part(strings.get('ui.workshop.worker_action'), 'worker')]);
  }
  actionRow(s, col, actions + 2, width, [part(strings.get(workshop.suspended ? 'ui.workshop.resume' : 'ui.workshop.suspend'), 'suspend'), part(strings.get('ui.workshop.deconstruct'), 'deconstruct')]);
  why.forEach((line, k) => label(s, col, actions + 3 + k, line, { fg: t.alert, width, keys: false }));
}

/** The rows kept under a workshop's orders for what the chosen study says. */
const WORKSHOP_STUDY_EXPLAIN = 4;
/** The most it may take. */
const WORKSHOP_STUDY_EXPLAIN_MAX = 9;

/**
 * The Workshop panel's "Research" (12 § Studies, `panels.md` § Workshop): a heading, then each study
 * as a recipe is listed, `●` when a trial could run now, its points out of its size once begun and its
 * size before; `○` with the first thing missing, as a recipe row names it, or the study to work out
 * first. In graphics mode each is a card, with the picture of what it opens and its trial's inputs.
 * `cards` takes each card by its row's index, the rows counted from `from`.
 */
function studyGroupRows(s: Surface, ctx: PanelContext, studies: readonly WorkshopStudy[], from: number, cards: Map<number, (width: number) => RecipeCard>): GroupRow[] {
  if (studies.length === 0) return [];
  const t = ctx.strings;
  const out: GroupRow[] = [{ heading: t.get('ui.workshop.to_work_out') }];
  studies.forEach((study, k) => {
    const note = study.runnable ? '' : study.after !== null ? t.get('ui.workshop.study_after', { study: study.after.name }) : missingNote(ctx, study.reason, study.trial);
    const figure = study.view.points > 0 ? t.get('ui.workshop.study_points', { points: study.view.points, size: study.view.size }) : t.get('ui.workshop.study_size', { size: study.view.size });
    const left = `${study.runnable ? '●' : '○'} ${study.row.name}`;
    const fg = study.runnable ? s.theme.good : s.theme.dim;
    if (!graphics(s)) {
      out.push({ lines: (width) => wrapHang(note !== '' ? `${left} ${note}` : besideRight(left, figure, width), width, 2), fg });
      return;
    }
    const memo = new Map<number, RecipeCard>();
    const card = (cols: number): RecipeCard => {
      let found = memo.get(cols);
      if (found === undefined) {
        const head = note === '' ? `${left} · ${figure}` : `${left} ${note}`;
        found = recipeCard(ctx, study.trial, study.runnable, head, head, cols, studyIcon(ctx, study.row));
        memo.set(cols, found);
      }
      return found;
    };
    cards.set(from + 1 + k, card);
    out.push({ lines: (cols) => card(cols).lines, fg });
  });
  return out;
}

/** `left` and `right` on one row of `width` cells, `right` one cell short of its end (clear of a scrollbar), when both fit; else one after the other. */
function besideRight(left: string, right: string, width: number): string {
  const gap = width - 1 - Array.from(left).length - Array.from(right).length;
  return gap >= 1 ? `${left}${' '.repeat(gap)}${right}` : `${left} ${right}`;
}

/** A trial's inputs as the Build list and the panels say them: "1 stone", "1 bar+1 rough gem". */
export function trialText(registry: Registry, strings: Strings, trial: StudyRow['trial']): string {
  return trial.map((input) => `${input.count} ${inputWords({ registry, strings }, input, input.count, alternativesName(registry, input.match, input.count, strings))}`).join('+');
}

/**
 * What the Workshop panel says of its chosen study: what it opens ("Lets the hall build a craftsdwarf's
 * workshop.", "Opens hatch, cabinet, chest."), what a trial uses and adds by the dwarf likely to make it
 * (the best at the study's craft of those with its labor) and how many more that dwarf would need; or
 * that no dwarf has the labor; and where it is ordered, or the study to work out first.
 */
export function studyExplain(ctx: PanelContext, study: WorkshopStudy): string {
  const s = ctx.strings;
  const names = ctx.registry.table<{ id: string; name: string }>('buildings');
  const recipes = ctx.registry.table<{ id: string; name: string }>('recipes');
  const opens = study.row.workshop !== undefined
    ? s.get('ui.study.opens_workshop', { workshop: withArticle(s, (names.byId(study.row.workshop)?.name ?? study.row.name).toLowerCase()) })
    : s.get('ui.study.opens_recipes', { recipes: (study.row.recipes ?? []).map((r) => (recipes.byId(r)?.name ?? r).toLowerCase()).join(', ') });
  const stuff = trialText(ctx.registry, s, study.row.trial.map((input) => trialInput(ctx.readers, ctx.registry, input)));
  const worker = studyWorker(ctx, study.row);
  const reader = ctx.readers.of<WorkshopsReader>('12');
  const cost = worker === null
    ? s.get('ui.study.explain_nobody', { stuff, labor: studyLabor(ctx, study.row) })
    : s.get('ui.study.explain', { stuff, points: worker.points, dwarf: nameOf(ctx, worker.id), n: reader.trialsLeft(study.row.id, worker.id) });
  const takes = study.view.orderedAt === null ? studyTakes(ctx, study.row) : '';
  const where = study.view.orderedAt === null ? '' : ` ${s.get('ui.study.ordered_at', {
    workshop: study.view.orderedAt === 0 ? s.get('ui.orders.group.global') : buildingName(ctx, study.view.orderedAt), points: study.view.points, size: study.view.size })}`;
  const after = study.after === null ? '' : ` ${s.get('ui.study.after', { study: study.after.name })}`;
  const built = study.row.workshop === undefined ? '' : ` ${buildCostText(ctx, study.row.workshop)}`;
  return `${opens} ${cost}${takes}${built}${after}${where}`;
}

/** What the chosen order of a study says of it, wrapped: its trial, and for a workshop's study what the workshop is built of; none for any other order. */
function studyAbout(ctx: PanelContext, panel: OrdersPanel, width: number): string[] {
  const selected = panel.selectedRow(ctx);
  const study = selected?.kind === 'live' ? panel.studyOf(ctx, selected.entry.order.recipe) : undefined;
  if (study === undefined) return [];
  const built = study.workshop === undefined ? '' : ` ${buildCostText(ctx, study.workshop)}`;
  return wrapText(`${ctx.strings.get('ui.orders.study_line', { stuff: trialText(ctx.registry, ctx.strings, study.trial.map((input) => trialInput(ctx.readers, ctx.registry, input))) })}${built}`, width, WORKSHOP_STUDY_EXPLAIN_MAX);
}

/** `panels.md` § Orders, Who makes it: what costs as much as this or more is worth a good hand. */
const DEAR_AS = 'steel';
const RUNE_VIAL = 'rune_vial';

/** The glowcap that many rune vials are distilled of, and the harvests of a plot of `GLOWCAP_PLOT_TILES` that is, by the crop's middling yield. */
function glowcapFor(ctx: PanelContext, vials: number): { glowcap: number; harvests: number; tiles: number } | null {
  const distill = ctx.registry.table<RecipeRow>('recipes').byId('distill_rune');
  const crop = ctx.registry.table<PlantRow>('plants').byId('glowcap')?.yield;
  const takes = distill?.inputs[0]?.count;
  const makes = distill?.outputs[0]?.count;
  if (crop === undefined || takes === undefined || makes === undefined) return null;
  const glowcap = Math.ceil(vials / makes) * takes;
  return { glowcap, harvests: Math.max(1, Math.round(glowcap / (GLOWCAP_PLOT_TILES * (crop[0] + crop[1]) / 2))), tiles: GLOWCAP_PLOT_TILES };
}

/** T-1677: what the whole study takes of its trial's first good, and what is in stock (" Takes about 10 bars; 5 in stock."). */
function studyTakes(ctx: PanelContext, row: StudyRow): string {
  const first = row.trial[0];
  if (first === undefined || ctx.playground !== undefined) return '';
  const worker = studyWorker(ctx, row);
  const need = first.count * ctx.readers.of<WorkshopsReader>('12').trialsLeft(row.id, worker?.id ?? 0);
  const have = unitsFor(ctx.readers, ctx.registry, first);
  if (need === 0) return '';
  const grown = first.match === RUNE_VIAL ? glowcapFor(ctx, need) : null;
  return ` ${ctx.strings.get(grown === null ? 'ui.study.takes' : 'ui.study.takes_glowcap', { ...grown, need: `${need} ${inputWords(ctx, first, need, alternativesName(ctx.registry, first.match, need, ctx.strings))}`, have })}`;
}

/** The status row as a study is ordered; for a workshop that wants what only a caravan brings, that too (T-1662). */
export function studyOrdered(ctx: PanelContext, row: StudyRow, where: string): string {
  const said = `${ctx.strings.get('ui.study.ordered', { study: studyName(ctx, row), where })}${studyTakes(ctx, row)}`;
  const only = row.workshop === undefined ? null : onlyTraded(ctx, row.workshop);
  return only === null ? said : `${said} ${ctx.strings.get('ui.study.wants', { item: withArticle(ctx.strings, alternativesName(ctx.registry, only.match, 1, ctx.strings)) })} ${tradedText(ctx, only)}`;
}

/** The labor of a study's first craft, lower case ("crafts"). */
function studyLabor(ctx: PanelContext, row: StudyRow): string {
  const skill = ctx.registry.table<{ id: string; labor: string | null }>('skills').byId(row.skill[0] ?? '');
  return (ctx.registry.table<{ id: string; name: string }>('labors').byId(skill?.labor ?? '')?.name ?? skill?.id ?? '').toLowerCase();
}

/**
 * The dwarf likely to make a study's trials: of the fortress's dwarves with the labor of one of its
 * crafts, the best at them (the first listed of equals), with the points a trial of theirs adds.
 */
function studyWorker(ctx: PanelContext, row: StudyRow): { id: EntityId; points: number } | null {
  if (!ctx.readers.has('10') || !ctx.readers.has('11')) return null;
  const jobs = ctx.readers.of<JobsReader>('11');
  const dwarves = ctx.readers.of<DwarvesReader>('10');
  const skills = ctx.registry.table<{ id: string; labor: string | null }>('skills');
  let best: { id: EntityId; level: number } | null = null;
  for (const id of dwarvesOf(ctx)) {
    if (!row.skill.some((sk) => { const labor = skills.byId(sk)?.labor; return typeof labor === 'string' && jobs.laborEnabled(id, labor); })) continue;
    const level = Math.max(...row.skill.map((sk) => dwarves.skill(id, sk)));
    if (best === null || level > best.level) best = { id, level };
  }
  return best === null ? null : { id: best.id, points: STUDY_POINTS_BASE + STUDY_POINTS_PER_LEVEL * best.level };
}

/** A study's picture: the workshop it opens, else the first thing its recipes make. */
export function studyIcon(ctx: Pick<PanelContext, 'registry'>, row: StudyRow): IconCell {
  if (row.workshop !== undefined) return buildingIcon(ctx.registry, row.workshop);
  const recipes = ctx.registry.table<{ id: string; outputs: readonly { item: string }[] }>('recipes');
  const item = (row.recipes ?? []).map((id) => recipes.byId(id)?.outputs[0]?.item).find((x): x is string => x !== undefined);
  return (item === undefined ? null : itemIcon(ctx.registry, item)) ?? buildingIcon(ctx.registry, row.at);
}

// ---------- graphics mode (24 § Graphical interface › Graphical layouts) ----------

/** Cells a picture takes before the words it stands beside: the icon and a blank. */
const ICON_COLS = 2;
/** The side of a card's output picture, in cells (24 › Marks, Icon: two cells square where the card has two lines). */
const CARD_PICTURE = 2;
/** The lines a card takes at least: its words, then its inputs' pictures two cells tall. */
const CARD_LINES = 1 + CARD_PICTURE;
/** Where a card's words start: past its picture and a blank. */
const CARD_TEXT = CARD_PICTURE + 1;
/** Where a card's later lines start: under its name, past the picture and the `●`. */
const CARD_HANG = CARD_TEXT + 2;
/** The lock over a `○` recipe's dot: the interface's icon, its dot the glyph it falls back to. */
const LOCK_ICON = 'icon:ui/lock';

/** A recipe as a card: its lines at a width, and where its pictures stand in them. */
export interface RecipeCard {
  readonly lines: string[];
  /** Each picture: the line and the cell within it, and its side in cells (one when not given). */
  readonly icons: readonly { readonly line: number; readonly at: number; readonly icon: IconCell; readonly cells?: number }[];
  readonly makeable: boolean;
  /** The glyph row's words with the recipe's whole note, then its inputs by name. */
  readonly tooltip: string;
}

/** A recipe input as its card shows it: what {@link matchIcon} pictures. */
type CardInput = RecipeRow['inputs'][number];

/**
 * The palette colour of the material a recipe input names (`plant_food` of hops, `ore` of halite;
 * of several, the first), or null when it names none, a class or a property ("any wood", fuel).
 */
export function inputColour(registry: Registry, input: CardInput): string | null {
  const id = input.material ?? input.materials?.[0];
  if (id === undefined) return null;
  const material = registry.table<{ id: string; color?: string }>('materials').byId(id);
  if (material !== undefined) return material.color ?? null;
  // A crop named as an input before its harvest made it a material: the plant's own colour.
  return registry.hasTable('plants') ? registry.table<{ id: string; fg?: string }>('plants').byId(id)?.fg ?? null : null;
}

/** An input's picture: {@link matchIcon}'s, in its named material's colour; else its own, the value colour's greys for "any wood". */
export function inputIcon(registry: Registry, input: CardInput): IconCell {
  const icon = matchIcon(registry, input.match);
  const colour = inputColour(registry, input);
  return colour === null ? icon : { ...icon, fg: colour };
}

/** 12 § Player-facing behavior (T-1664): a recipe that smelts an ore says what it gives, "Smelt galena: lead, and now and then silver"; any other is its name. */
export function oreGives(ctx: PanelContext, recipe: RecipeRow): string {
  if (!recipe.inputs.some((input) => input.match === 'ore') || recipe.outputs.length === 0) return recipe.name;
  const materials = ctx.registry.table<{ id: string; name: string }>('materials');
  const metals = recipe.outputs.map((output) => {
    const id = (output.material as { readonly fixed?: string } | undefined)?.fixed ?? '';
    const metal = (materials.has(id) ? materials.byId(id)?.name ?? id : id).toLowerCase();
    return output.permille === undefined ? metal : ctx.strings.get('ui.recipe.now_and_then', { metal });
  }).filter((metal) => metal !== '');
  return metals.length === 0 ? recipe.name : ctx.strings.get('ui.recipe.ore_gives', { recipe: recipe.name, metals: metals.join(', ') });
}

/**
 * The Workshop panel's recipe as a card in graphics mode, three lines at least: the output's picture
 * two cells square at its left, the glyph row's words (`● Barrel`, `○ Bed · no log`) beside it, and
 * under them, on two lines of their own, each input's picture two cells square with its count past
 * one on the picture's first line.
 */
export function recipeCard(ctx: PanelContext, recipe: RecipeRow, makeable: boolean, text: string, full: string, width: number, picture?: IconCell): RecipeCard {
  const output = recipe.outputs[0]?.item;
  const outIcon = picture ?? (output === undefined ? null : itemIcon(ctx.registry, output)) ?? matchIcon(ctx.registry, recipe.inputs[0]?.match ?? output ?? '');
  const head = `${' '.repeat(CARD_TEXT)}${text}`;
  // The inputs as `<picture><count>` groups one blank apart; the pictures' cells are blanks in the text.
  const groups = recipe.inputs.map((input) => ({ icon: inputIcon(ctx.registry, input), count: input.count > 1 ? String(input.count) : '' }));
  const tail = groups.map((g) => `${' '.repeat(CARD_PICTURE)}${g.count}`).join(' ');
  const icons: { line: number; at: number; icon: IconCell; cells?: number }[] = [{ line: 0, at: 0, icon: outIcon, cells: CARD_PICTURE }];
  const lines = wrapHang(head, width, CARD_HANG);
  if (groups.length > 0) {
    const tailLine = lines.length;
    lines.push(`${' '.repeat(CARD_HANG)}${tail}`);
    // The pictures' lower halves.
    for (let k = 1; k < CARD_PICTURE; k += 1) lines.push('');
    let at = CARD_HANG;
    for (const g of groups) {
      icons.push({ line: tailLine, at, icon: g.icon, cells: CARD_PICTURE });
      at += CARD_PICTURE + Array.from(g.count).length + 1;
    }
  }
  while (lines.length < CARD_PICTURE) lines.push('');
  const inputs = recipe.inputs.map((input) => `${input.count} ${inputWords(ctx, input, input.count)}`).join(', ');
  return { lines, icons, makeable, tooltip: inputs === '' ? full : `${full} · ${inputs}` };
}

/**
 * A card's graphics over its drawn cells: the card (brass when selected), the lock and the pictures. An
 * order's card (`tone` given) is edged in its status's tone and has no lock.
 */
function drawRecipeCard(s: Surface, cells: Rect, card: RecipeCard, selected: boolean, tone?: CardTone): void {
  if (selected) s.mark({ kind: 'row', rect: cells, selected: true, marked: false });
  else s.mark({ kind: 'card', rect: cells, tone: tone ?? (card.makeable ? 'trade' : 'note') });
  if (!card.makeable && tone === undefined) s.mark({ kind: 'icon', rect: { col: cells.col + CARD_TEXT, row: cells.row, cols: 1, rows: 1 }, sprite: LOCK_ICON });
  for (const icon of card.icons) {
    const side = icon.cells ?? 1;
    // A picture the list's edge cuts keeps the rows it has.
    if (icon.line < cells.rows) drawIcon(s, cells.col + icon.at, cells.row + icon.line, icon.icon, side, Math.min(side, cells.rows - icon.line));
  }
  s.tooltip(cells, card.tooltip);
}

/**
 * An order of the Orders list as a card in graphics mode (T-1169, `panels.md` § Orders): its recipe's
 * card ({@link recipeCard}) with the order's row for its words, "≥10 Barrel · stocked (12)", and that
 * row with its inputs by name for its tooltip. `makeable`: the order is queued or in progress.
 */
export function orderCard(ctx: PanelContext, panel: OrdersPanel, row: OrderRow, recipe: RecipeRow, width: number): RecipeCard {
  const kind = panel.status(ctx, row).kind;
  const text = panel.rowText(ctx, row);
  // A study's order has the picture of what the study opens.
  const study = panel.studyOf(ctx, recipe.id);
  return recipeCard(ctx, recipe, kind === 'in_progress' || kind === 'queued', keepCounts(text), text, width, study === undefined ? undefined : studyIcon(ctx, study));
}

/**
 * An order of the Orders list in graphics mode (`panels.md` § Orders): a card one row tall, its
 * output's picture in its first cell and its row's words two cells in, "≥10 Barrel · stocked (12)";
 * a row too long wraps under itself as in glyph mode, so its card is two rows tall. Its inputs by
 * name are in its tooltip.
 */
export function orderLine(ctx: PanelContext, panel: OrdersPanel, row: OrderRow, recipe: RecipeRow, width: number): RecipeCard {
  const card = orderCard(ctx, panel, row, recipe, width);
  const picture = card.icons[0];
  const text = keepCounts(panel.rowText(ctx, row));
  const pad = ' '.repeat(ICON_COLS);
  return {
    // A row is a fact (its status and count): one too long wraps under itself, so its card is two rows tall.
    lines: wrapHang(text, width - ICON_COLS, 2).map((line) => `${pad}${line}`),
    icons: picture === undefined ? [] : [{ line: 0, at: 0, icon: picture.icon }],
    makeable: card.makeable,
    tooltip: card.tooltip,
  };
}

/** A standing order's name as its switch reads it: `autoCollectProducts` → "Collect Products". */
function standingCaption(name: string): string {
  return name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^auto /, '');
}

/** An order card's edge: brass while it is queued or in progress, grey stocked or done, red while it waits. */
export function orderTone(kind: OrderStatus['kind']): CardTone {
  if (kind === 'in_progress' || kind === 'queued') return 'trade';
  if (kind === 'stocked' || kind === 'done') return 'note';
  return 'danger';
}

/**
 * The worker picker in graphics mode: each row two lines tall, the dwarf's portrait at its left, the
 * glyph row's words beside it (`● Urist` above, `Carpentry 3 · busy` below), the chosen row brass and
 * the assigned one marked. Anyone has no portrait.
 */
function drawWorkerPortraits(s: Surface, rect: Rect, id: EntityId, workshop: Workshop, panel: OrdersPanel, ctx: PanelContext): void {
  const t = s.theme;
  const rows = panel.pickRows(ctx, id);
  const selected = panel.workerPick.selected;
  // The words under the name wrap under themselves, so a row is two lines tall or more.
  const under = rows.map((row) => wrapHang(row.text.split(' · ').slice(1).join(' · '), rect.cols - 5, 0));
  const heights = under.map((u) => Math.max(2, 1 + u.length));
  let top = rect.row;
  for (let index = pickerScroll(heights, selected, rect.rows); index < rows.length; index += 1) {
    const row = rows[index] as { dwarfId: EntityId; text: string };
    const per = heights[index] as number;
    if (top + per > rect.row + rect.rows) break;
    const cells = { col: rect.col, row: top, cols: rect.cols, rows: per };
    const assigned = row.dwarfId === workshop.assignedWorker;
    s.mark({ kind: 'row', rect: cells, selected: index === selected, marked: assigned });
    const creature = row.dwarfId === 0 ? undefined : ctx.readers.entities.get(row.dwarfId, C.Creature);
    if (creature !== undefined) {
      markPortrait(s, ctx, { col: rect.col, row: top, cols: 2, rows: 2 }, row.dwarfId);
      const icon = creatureIcon(ctx.registry, creature.species);
      if (icon !== null) s.put(rect.col, top, s.glyphs.index(icon.glyph), s.color(icon.fg), t.black);
    }
    const [name = ''] = row.text.split(' · ');
    const from = rect.col + 3;
    label(s, from, top, `${assigned ? '● ' : '○ '}${name}`, { fg: index === selected ? t.key : t.text, width: rect.cols - 3, keys: false });
    (under[index] ?? []).forEach((part, k) => label(s, from + 2, top + 1 + k, part, { fg: t.dim, width: rect.cols - 5, keys: false }));
    s.hit(cells, () => panel.chooseWorker(ctx, id, index));
    top += per;
  }
}

/** A worker picker row in glyph mode: the dwarf's short name ("Ulfhild G."), then its skill and where else it is busy. */
function workerRowText(text: string): string {
  const [name = '', ...rest] = text.split(' · ');
  return rest.length === 0 ? name : [shortDwarfName(name), ...rest].join(' · ');
}

/** The first row a list of rows of these heights shows so the selected row is in view in `rows` lines. */
function pickerScroll(heights: readonly number[], selected: number, rows: number): number {
  let first = Math.max(0, Math.min(selected, heights.length - 1));
  let used = heights[first] ?? 1;
  while (first > 0 && used + (heights[first - 1] ?? 1) <= rows) { first -= 1; used += heights[first] ?? 1; }
  return first;
}

/**
 * A material filter option's picture in graphics mode: the recipe's picture in the material's colour
 * (a brew's plant's), or in its own colours for any material and a class.
 */
export function materialOptionIcon(ctx: Pick<PanelContext, 'registry'>, recipe: Pick<RecipeRow, 'outputs' | 'workshop'>, option: string): IconCell {
  const icon = recipeIcon(ctx, recipe);
  if (option === '') return icon;
  const material = ctx.registry.table<{ id: string; color?: string }>('materials').byId(option);
  const plant = material === undefined && ctx.registry.hasTable('plants') ? ctx.registry.table<{ id: string; fg?: string }>('plants').byId(option) : undefined;
  const colour = material?.color ?? plant?.fg;
  return colour === undefined ? icon : { ...icon, fg: colour };
}

/** A recipe's picture in graphics mode: its first output's item, else its workshop. */
export function recipeIcon(ctx: Pick<PanelContext, 'registry'>, recipe: Pick<RecipeRow, 'outputs' | 'workshop'>): IconCell {
  const item = recipe.outputs[0]?.item;
  return (item === undefined ? null : itemIcon(ctx.registry, item)) ?? buildingIcon(ctx.registry, recipe.workshop);
}
