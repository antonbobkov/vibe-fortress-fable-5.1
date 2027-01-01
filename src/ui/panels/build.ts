/**
 * The build tool and panel: `ui-screens/fortress-screen.md` § Build tool, `14` § Player-facing
 * behavior ("Build menu (hotkey `b`): categories → types; a footprint ghost follows the cursor,
 * green where valid, red where not, with the reason; material choice list showing available
 * counts; orientation with `r`. Placing several of the same type: the menu stays open"), and the
 * map keys `r` ("with a building tool: rotate") and `x` ("cycle material") of
 * `ui-keymap-and-screens.md`.
 *
 * The ghost is centred on the pointer; `PlaceBuilding` takes its north-west tile as the origin
 * (D-073, D-077). Its validity is 14's own check (`readers.of('14').ghost`).
 */

import { C, ItemFlag, type Item } from '@core/components';
import type { Command } from '@core/commands';
import { PRIORITY_DEFAULT } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { Rgb } from '@render/palette';
import type { Rect } from '@render/cellbuffer';
import { materialRank } from '@systems/buildings/any-material';
import { buildTicksOf, inputsOf, isLamp, LAMP_BUILDING, LAMP_MATERIAL, linksItem, mayBeOfBlocks, onRuleOf, type BuildGhost, type BuildingRow } from '@systems/buildings';
import type { StudyRow, StudyView, WorkshopsReader } from '@systems/workshops';
import { keptDressings } from '@systems/health/supplies';
import type { Registry } from '@core/registry';
import { workshopHasWork } from '@core/workshop-use';
import { BUILD_MAGMA_NAMED } from '../constants';
import { acceleratorLabel } from '../keymap';
import { leaveByName, leftByName } from '@systems/items';
import { alternativesName, unitsFor, blockedText, buildingName, cagedInStock, capitalize, finePiece, itemName, listText, sourceOf, waitingFor, withArticle, wrapHang, wrapText } from '../messages';
import { onlyTraded } from '../workshop-cost';
import { waitingBuilds } from '../will-use';
import { fullCages, type FullCage } from '../full-cages';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { CursorHold, drawnCols, label, separator, type ListState } from '../widgets';
import { buildings, items, whileWorldStands, type PanelContext } from './context';
import { rectTiles, type TilePoint } from './designate';
import { studyOrdered, trialText, wrappedList, type GroupRow } from './orders';
import { buildingIcon, drawIcon } from './building';
import { graphics, rowMark } from './gfx';
import { dwarvesOf } from './units';
import { sortByWords } from '../words-order';

/** Graphics mode: the side of a category's and a building's picture, in cells, its words past it (24 › Marks, Icon). */
const BUILD_PICTURE = 2;

/** The panel's categories, in the wireframe's order, with their accelerators. */
export const BUILD_CATEGORIES: readonly { readonly key: string; readonly id: BuildingRow['category'] }[] = [
  { key: 'c', id: 'construction' },
  { key: 'f', id: 'furniture' },
  { key: 'w', id: 'workshop' },
  { key: 'm', id: 'mechanism' },
  { key: 't', id: 'trap' },
  { key: 's', id: 'special' },
];

/**
 * The wagon is "placed at embark only": it is not in the menu. A workshop is listed only if a recipe
 * names it or a job is worked at it ({@link offered}), and the fortress knows it (12 § Studies): one it
 * has not worked out is offered under "Research" instead.
 */
function listed(row: BuildingRow, ctx: PanelContext): boolean {
  return offered(row, ctx) && (row.category !== 'workshop' || !ctx.readers.has('12') || ctx.readers.of<WorkshopsReader>('12').knowsWorkshop(row.id));
}

/** Not what is only ever placed by the game (the wagon, a troll's stones), and a workshop only if a recipe names it or a job is worked at it (`workshopHasWork`). */
function offered(row: BuildingRow, ctx: PanelContext): boolean {
  if (row.labor === 'none') return false;
  if (row.category !== 'workshop') return true;
  return ctx.readers.has('12') && workshopHasWork(ctx.registry, row.id, ctx.readers.of<WorkshopsReader>('12').recipesFor(row.id).length);
}

/** The inputs as the menu shows them, by content name with every alternative: "1 table+1 stone", "n blocks", "3 fiber, straw or reed". */
export function inputText(row: BuildingRow, registry: Registry, strings: Strings): string {
  if (row.inputs.length === 0) return '';
  if (row.tags.includes('cage')) return strings.get('ui.item.caged_creature', { n: 1 });
  return row.inputs.map((i) => {
    const n = i.count === 'tiles' ? 2 : i.count;
    const item = alternativesName(registry, i.match, n, strings);
    return i.count === 'tiles' ? strings.get('ui.build.input_tiles', { item }) : `${i.count} ${item}`;
  }).join('+');
}

/**
 * A row of the build list in `width` cells: the name first and whole where it fits, then the
 * inputs shortened to the room left, then the available count of the first input (D-U7, Q7).
 */
export function buildRowText(name: string, inputs: string, count: string, width: number): string {
  const cells = (text: string): string[] => Array.from(text);
  const nameCells = cells(name);
  let right = `${inputs}${count}`;
  const room = width - nameCells.length - 1;
  if (cells(right).length > room) {
    const keep = room - cells(count).length;
    right = keep >= 4 ? `${cells(inputs).slice(0, keep - 1).join('')}…${count}` : count.trim();
  }
  const rightCells = cells(right);
  const nameText = nameCells.slice(0, Math.max(1, width - rightCells.length - (rightCells.length > 0 ? 1 : 0))).join('');
  const gap = Math.max(rightCells.length > 0 ? 1 : 0, width - cells(nameText).length - rightCells.length);
  return `${nameText}${' '.repeat(gap)}${right}`;
}

/**
 * A row of the build list: one row laid out by {@link buildRowText} when the name, the inputs and the
 * count fit `width` cells; otherwise the whole text, to be wrapped under the name, each input kept
 * with its number and the count kept whole (no-break spaces). The space before the count is an
 * ordinary one, so a count that does not fit after the last input goes to a row of its own:
 * "1 mechanism+1 cage" / "(no mechanism)", never "(no mechanis" / "m)".
 */
export function buildRowLines(name: string, inputs: string, count: string, width: number): string {
  if (Array.from(`${name} ${inputs}${count}`).length <= width) return buildRowText(name, inputs, count, width);
  const kept = inputs.replace(/(^|\+)(\d+|n) /g, '$1$2\u00a0');
  return `${name} ${kept}${count.replace(/(?<=\S) /g, '\u00a0')}`;
}

/**
 * A row of the build list in graphics mode, two lines at least beside its two-cell picture: the name,
 * then under it the inputs and the count, kept whole as {@link buildRowLines} keeps them.
 */
export function buildRowCard(name: string, inputs: string, count: string, width: number): string[] {
  const kept = inputs.replace(/(^|\+)(\d+|n) /g, '$1$2\u00a0');
  const under = `${kept}${count.replace(/(?<=\S) /g, '\u00a0')}`.trimStart();
  const lines = [...wrapHang(name, width, 0), ...(under === '' ? [] : wrapHang(under, width, 0))];
  while (lines.length < BUILD_PICTURE) lines.push('');
  return lines;
}

/**
 * The cells of the two columns of a caption grid (the Build categories, the zone kinds): half each,
 * unless a caption of the first column needs more and the second still holds its own.
 */
export function twoColumnWidths(s: Surface, captions: readonly string[], width: number): readonly [number, number] {
  const half = Math.floor(width / 2);
  const need = (j: number): number => Math.max(0, ...captions.filter((_, k) => k % 2 === j).map((c) => drawnCols(s, c) + 1));
  const first = Math.max(half, Math.min(need(0), width - need(1)));
  return [first, width - first];
}

/** Whether two columns of captions (each with a blank after it) fit side by side in `width` cells. */
export function twoColumnsFit(s: Surface, captions: readonly string[], width: number): boolean {
  const need = (j: number): number => Math.max(0, ...captions.filter((_, k) => k % 2 === j).map((c) => drawnCols(s, c) + 1));
  return need(0) + need(1) <= width;
}

/**
 * A workshop the Build list offers to work out (12 § Studies, `fortress-screen.md` § Build tool): its
 * study, the built workshop its order goes to, and the trials the hall's best dwarf at the craft needs.
 */
export interface BuildStudy {
  readonly row: StudyRow;
  readonly view: StudyView;
  /** The first built workshop of the study's host type, or 0 when none stands. */
  readonly hostId: EntityId;
  readonly trials: number;
}

/** The material choice "blocks": a workshop of blocks in place of its logs (14 § Placement, Workshops of stone). */
export const OF_BLOCKS = -1;

/** The rows a magma workshop's line under its material wraps over at most. */
const MAGMA_NOTE_ROWS = 2;
/** The rows a building's own note may take under its material (`ui.build.note.<id>`: the fortification's cover rule), so that it is read whole. */
const BUILD_NOTE_ROWS = 8;

/** Whether a material choice is magma-safe (05: it melts above magma's heat); "any" and "blocks" name no material, so are not. */
export function magmaSafeChoice(registry: Registry, material: number): boolean {
  return material > 0 && registry.table<{ readonly id: string; readonly magmaSafe?: boolean }>('materials').byIndex(material)?.magmaSafe === true;
}

/** The least quality the material line names a piece for: fine (12 § Quality). */
const BUILD_BEST_QUALITY = 2;

export interface MaterialChoice {
  /** 0: any; {@link OF_BLOCKS}: of blocks. */
  readonly material: number;
  readonly count: number;
  /** Of "any": the materials in stock it leaves, taken only by name (12 § Scarce materials). */
  readonly but?: readonly number[];
  /** The finest item of them, of fine quality or better: the list tells them apart by material alone. */
  readonly best?: Item;
  /** 14 § Placement 2: one artifact, chosen by its name. */
  readonly piece?: Item & { readonly id: EntityId };
  /** 14 § Cages: a Cage is chosen by who sits in it, not by its material. */
  readonly caged?: FullCage;
}

/** What a drag would place: one building per valid tile, the rest skipped by rule (D-U6, S9). */
export interface DragPlan {
  readonly ok: TileIndex[];
  readonly blocked: number;
  /** The rules that blocked tiles, as the status bar says them, the most frequent first. */
  readonly rules: string[];
}

/** Buildings placed while the input was short: what `[o] order N` offers to make (D-U6). */
export interface StockOffer {
  /** The input as the build menu matches it ("door", "block|log"). */
  readonly match: string;
  /** The input is a caught animal in its cage (a built cage): no order makes one. */
  readonly caged?: boolean;
  /** Units of the input in stock now. */
  readonly have: number;
  /** Further units in stock that other builds wait for by name; absent: none. */
  readonly named?: number;
  /** Buildings that wait for it. */
  readonly waiting: number;
  /** The item a workshop order makes, or null when no recipe makes the input. */
  readonly itemId: string | null;
  /** A recipe for it at a workshop that is built, or null: then `workshops` says what to build. */
  readonly recipeId: string | null;
  /** The workshops that make it, as words: "a carpenter's workshop or a mason's workshop". */
  readonly workshops: string;
  /** For stone or blocks no workshop at hand can make: where the rock is ("dig down to rock: …"), else ''. */
  readonly advice?: string;
}

export class BuildTool {
  category: BuildingRow['category'] | null = null;
  /** A building is picked from the open list (`Enter` or a click); until then nothing is placed. */
  private armed = false;
  readonly list: ListState = { selected: 0, scroll: 0 };
  /** What `PageUp` and `PageDown` move by: the rows the list showed whole at its last drawing, less one. */
  page = 1;
  /** The cursor, and with it the armed building, stays on its row when a study worked out adds a workshop above it. */
  private readonly hold = new CursorHold<string>();
  orientation = 0;
  width = 1;
  height = 1;
  /** Index into {@link materials}; 0 is "any". */
  materialIndex = 0;
  /**
   * Whether this row's material choice has started: a magma workshop starts on the first magma-safe
   * material in stock (14 § Player-facing behavior), the first time its materials are read.
   */
  private materialStarted = false;
  /** The cage the choice stands on: the list of full cages changes under it as they are hauled, sold and built. */
  private cage: EntityId = 0;
  priority = PRIORITY_DEFAULT;
  /** A drag in progress for a type placed one per tile (D-U6): its corners. */
  anchor: TilePoint | null = null;
  end: TilePoint | null = null;
  /** Units of the first input that buildings placed with this tool wait for (D-U6). */
  private short: number | null = null;
  /** The input `short` and `tally` count units of: the scarcest when they began. */
  private shortMatch: string | null = null;
  /** Successful placement feedback, until the pointer leaves the placed footprint. */
  private placement: { tiles: ReadonlySet<TileIndex>; text: string | null } | null = null;

  clearPlacement(): void { this.placement = null; }

  clearPlacementNotice(): void { if (this.placement !== null) this.placement.text = null; }

  rememberPlacement(tiles: readonly TileIndex[], text: string): void {
    this.placement = tiles.length === 0 ? null : { tiles: new Set(tiles), text };
  }

  private placementContains(ctx: PanelContext, p: TilePoint): boolean {
    const map = ctx.readers.map;
    if (this.placement !== null && map.inBounds(p.x, p.y, p.z) && this.placement.tiles.has(map.index(p.x, p.y, p.z))) return true;
    this.clearPlacement();
    return false;
  }

  placementAt(ctx: PanelContext, p: TilePoint): string | null {
    return this.placementContains(ctx, p) ? this.placement?.text ?? null : null;
  }
  /** Units placed on this tick that the stock covers: the count does not know of them yet. */
  private tally: { tick: number; covered: number } | null = null;
  /** The units other builds waited for by name when this tool first placed on the tick. */
  private owed = 0;
  /** The choices of a type on a tick, and its free pieces of fine quality or better, the finest first. */
  private cache: { key: string; cheapest: number; /** Units of a material beyond those that builds wait for by name. */ spare: ReadonlyMap<number, number>; materials: MaterialChoice[]; fine: readonly { readonly id: EntityId; readonly material: number }[] } | null = null;
  /** The fine pieces that placements of this tick were given: no planned building names them yet. */
  private given: { tick: number; ids: Set<EntityId> } = { tick: -1, ids: new Set() };
  /** The studies the list offers, taken again on a new tick or when a study is ordered or done (a paused game's orders). */
  private studyCache: { key: string; list: { listed: BuildStudy[]; more: number; unbuilt: number } } | null = null;
  private readonly counts = { tick: -1, byRow: new Map<string, number>() };

  /** A category's list is open, with or without a building picked. */
  get listing(): boolean {
    return this.category !== null;
  }

  /** The tool is armed: a building of the open list is picked and the cursor places it. */
  get active(): boolean {
    return this.category !== null && this.armed;
  }

  /** Another game is on the screen: its clock may read the same, and its stock is another. */
  reset(): void {
    this.counts.tick = -1;
    this.cache = null;
    this.tally = null;
    this.given = { tick: -1, ids: new Set() };
  }

  cancel(): void {
    this.category = null;
    this.armed = false;
    this.resetRow();
  }

  /**
   * `Enter` or a click on a row of the list: the highlighted building becomes the tool. On a row under
   * "Research" (with `ctx`) the study is ordered at its host instead, and the list stays open.
   */
  arm(ctx?: PanelContext): boolean {
    if (this.category === null) return false;
    if (ctx !== undefined && this.currentStudy(ctx) !== undefined) {
      this.orderStudy(ctx);
      return true;
    }
    this.armed = true;
    this.resetRow();
    return true;
  }

  /** `Backspace`: back to the list with the tool dropped; the highlight stays. */
  disarm(): boolean {
    if (!this.armed) return false;
    this.armed = false;
    this.resetRow();
    return true;
  }

  /** Another type (or none): the drag, the stock offer and the type's settings start again. */
  resetRow(): void {
    this.clearPlacement();
    this.anchor = null;
    this.end = null;
    this.short = null;
    this.shortMatch = null;
    this.tally = null;
    this.orientation = 0;
    this.width = 1;
    this.height = 1;
    this.materialIndex = 0;
    this.materialStarted = false;
    this.cage = 0;
  }

  /** A category accelerator; returns whether it chose one. */
  choose(key: string): boolean {
    const c = BUILD_CATEGORIES.find((k) => k.key === key);
    if (c === undefined) return false;
    this.category = c.id;
    this.armed = false;
    this.hold.release();
    this.list.selected = 0;
    this.list.scroll = 0;
    this.resetRow();
    return true;
  }

  rows(ctx: PanelContext): readonly BuildingRow[] {
    if (this.category === null) return [];
    const rows = whileWorldStands(ctx, `build-rows:${this.category}`, () => this.rowsNow(ctx));
    if (this.category === 'workshop') this.hold.follow(this.list, [...rows.map((r) => r.id), ...this.studies(ctx).listed.map((study) => `study:${study.row.id}`)]);
    return rows;
  }

  private rowsNow(ctx: PanelContext): BuildingRow[] {
    const b = buildings(ctx);
    if (b === null) return [];
    // A to Z by name within the group (`fortress-screen.md` § Build tool), but Constructions, whose
    // content order starts with the floor and keeps the stairs together.
    const rows = b.types().filter((r) => r.category === this.category && listed(r, ctx));
    return this.category === 'construction' ? rows : sortByWords(rows, (r) => r.name);
  }

  current(ctx: PanelContext): BuildingRow | undefined {
    return this.rows(ctx)[this.list.selected];
  }

  /**
   * 12 § Studies, the Build list's "Research" (`fortress-screen.md` § Build tool): in the Workshops
   * list of a fortress that studies, each workshop not yet known whose study is ordered, or whose host
   * stands with a trial's stuff in stock, in the studies table's order; and how many others there are,
   * `unbuilt` of them at a host not built yet (the rest wait for a trial's stuff).
   */
  studies(ctx: PanelContext): { listed: BuildStudy[]; more: number; unbuilt: number } {
    const none = { listed: [], more: 0, unbuilt: 0 };
    const b = buildings(ctx);
    if (this.category !== 'workshop' || b === null || !ctx.readers.has('12')) return none;
    const reader = ctx.readers.of<WorkshopsReader>('12');
    if (!reader.studying() || !ctx.registry.hasTable('studies')) return none;
    const table = ctx.registry.table<StudyRow>('studies');
    const key = `${ctx.readers.calendar.tick}:${table.ids().map((id) => { const v = reader.study(id); return v === undefined ? '' : `${v.done ? 1 : 0}${v.orderedAt ?? '-'}`; }).join(',')}`;
    if (this.studyCache?.key === key) return this.studyCache.list;
    const types = b.types();
    const dwarves = dwarvesOf(ctx);
    const listed: BuildStudy[] = [];
    let more = 0;
    let unbuilt = 0;
    for (const id of table.ids()) {
      const row = table.byId(id) as StudyRow;
      const opens = row.workshop === undefined ? undefined : types.find((r) => r.id === row.workshop);
      const view = reader.study(id);
      if (opens === undefined || view === undefined || view.done || !offered(opens, ctx)) continue;
      // A workshop study is done at a starting workshop, which has no magma variant.
      const hosts = b.byType(row.at).filter((h) => b.get(h)?.state === 'built').sort((x, y) => x - y);
      // A trial's stuff is in stock when the host waits for none of it (it may wait for a worker or be suspended).
      const stocked = hosts.some((h) => waitingFor(ctx, reader.isRunnable(`study:${id}`, h).reason) === null);
      if (view.orderedAt === null && !stocked) { more += 1; if (hosts.length === 0) unbuilt += 1; continue; }
      const trials = dwarves.length === 0 ? reader.trialsLeft(id, 0) : Math.min(...dwarves.map((d) => reader.trialsLeft(id, d)));
      listed.push({ row, view, hostId: hosts[0] ?? 0, trials });
    }
    const list = { listed, more, unbuilt };
    this.studyCache = { key, list };
    return list;
  }

  /** The study of the highlighted row, when it is one under "Research". */
  currentStudy(ctx: PanelContext): BuildStudy | undefined {
    const n = this.rows(ctx).length;
    return this.list.selected < n ? undefined : this.studies(ctx).listed[this.list.selected - n];
  }

  /**
   * `Enter` on a study row (12 § Studies, Ordering): `AddWorkOrder { studyId }` at the first built
   * workshop of its host type, the shortcut for the order that workshop's panel places with `[t]`.
   */
  orderStudy(ctx: PanelContext): Command | null {
    const study = this.currentStudy(ctx);
    if (study === undefined) return null;
    const s = ctx.strings;
    if (study.view.orderedAt !== null) {
      const where = study.view.orderedAt === 0 ? s.get('ui.orders.group.global') : buildingName(ctx, study.view.orderedAt);
      ctx.notice?.(s.get('ui.study.already', { workshop: where }));
      return null;
    }
    if (study.hostId === 0) return null;
    const cmd: Command = { type: 'AddWorkOrder', workshopId: study.hostId, order: { studyId: study.row.id, priority: PRIORITY_DEFAULT } };
    ctx.submit(cmd);
    this.studyCache = null;
    ctx.notice?.(studyOrdered(ctx, study.row, buildingName(ctx, study.hostId)));
    return cmd;
  }

  move(delta: number, ctx: PanelContext): void {
    const n = this.rows(ctx).length + this.studies(ctx).listed.length;
    if (n === 0) return;
    this.list.selected = Math.max(0, Math.min(n - 1, this.list.selected + delta));
    this.resetRow();
  }

  /** `r`: rotate a rotatable type. */
  rotate(ctx: PanelContext): void {
    const row = this.current(ctx);
    if (row?.footprint.rotatable === true) this.orientation = (this.orientation + 1) % 4;
  }

  /** The drawbridge's variable dimensions as it lies on the map, each bounded by its content row: a bridge turned by [r] keeps its shape and swaps them. */
  cycleSize(ctx: PanelContext, across: 'width' | 'height'): void {
    const max = this.current(ctx)?.footprint.variable?.max;
    if (max === undefined) return;
    const side = this.orientation % 2 === 0 ? across : across === 'width' ? 'height' : 'width';
    this[side] = this[side] >= max ? 1 : this[side] + 1;
  }

  /** The size a variable type takes on the map, west to east and north to south, as it is turned now. */
  sizeOnMap(): { readonly width: number; readonly height: number } {
    return this.orientation % 2 === 0 ? { width: this.width, height: this.height } : { width: this.height, height: this.width };
  }

  /** `x`: the next material with available items (after "any"). */
  cycleMaterial(ctx: PanelContext): void {
    const choices = this.materials(ctx);
    this.materialIndex = choices.length === 0 ? 0 : (this.materialIndex + 1) % choices.length;
    this.cage = choices[this.materialIndex]?.caged?.cage ?? 0;
  }

  /** Whether the current type is to be placed of blocks in place of its logs (the material choice "blocks"). */
  ofBlocks(ctx: PanelContext, row: BuildingRow | undefined = this.current(ctx)): boolean {
    if (row === undefined || !mayBeOfBlocks(row) || row.id !== this.current(ctx)?.id) return false;
    return this.materials(ctx)[this.materialIndex]?.material === OF_BLOCKS;
  }

  /** The inputs a building of this type is placed with: the row's, or of blocks. */
  private inputsFor(ctx: PanelContext, row: BuildingRow): BuildingRow['inputs'] {
    return inputsOf(row, this.ofBlocks(ctx, row));
  }

  /** The first input's item types; `asPlaced` false: the row's own, whatever the material choice. */
  private inputTypes(ctx: PanelContext, row: BuildingRow, asPlaced = true): number[] {
    const b = buildings(ctx);
    const inputs = asPlaced ? this.inputsFor(ctx, row) : row.inputs;
    const first = row.id === 'magma_forge' ? inputs.find((input) => input.match === 'stone_block') : inputs[0];
    return b === null || first === undefined ? [] : b.inputTypes(first.match);
  }

  /** Units of the first input available now, every alternative counted. */
  available(ctx: PanelContext, row: BuildingRow): number {
    const inputs = this.inputsFor(ctx, row);
    const first = row.id === 'magma_forge' ? inputs.find((input) => input.match === 'stone_block') : inputs[0];
    return first === undefined ? 0 : this.stockOf(ctx, row, first.match);
  }

  /** Units of one input available now (13 `countAvailable`), every alternative counted; taken once a tick. */
  units(ctx: PanelContext, match: string): number {
    const tick = ctx.readers.calendar.tick;
    if (this.counts.tick !== tick) {
      this.counts.tick = tick;
      this.counts.byRow.clear();
    }
    const known = this.counts.byRow.get(match);
    if (known !== undefined) return known;
    const it = items(ctx);
    const types = buildings(ctx)?.inputTypes(match) ?? [];
    const n = it === null || types.length === 0 ? 0 : it.countAvailable(leaveByName(ctx.registry, it, { types }));
    this.counts.byRow.set(match, n);
    return n;
  }

  /** Units of `row`'s input available now; for a cage, the full cages, as it is placed with its creature (14 § Special buildings). */
  private stockOf(ctx: PanelContext, row: BuildingRow | undefined, match: string): number {
    return row?.tags.includes('cage') === true ? cagedInStock(ctx.readers) : this.units(ctx, match);
  }

  /** Of any material, the finished pieces that other builds wait for by name are not there for one placed now (14 § Placement 2): `n` without them. */
  private unowed(ctx: PanelContext, match: string, n: number): number {
    const row = this.current(ctx);
    if (row === undefined || !linksItem(row) || row.inputs[0]?.match !== match || row.tags.includes('cage') || ctx.playground !== undefined || this.material(ctx) !== 0) return n;
    // What this tool placed on this tick is counted already ({@link covered}).
    if (this.tally === null || this.tally.tick !== ctx.readers.calendar.tick) this.owed = Math.max(0, n - Array.from(this.cache?.spare.values() ?? []).reduce((sum, k) => sum + Math.max(0, k), 0));
    return Math.max(0, n - this.owed);
  }

  /**
   * The input the stock covers least: the fewest buildings' worth of it in stock, the first of
   * equals; undefined for a building with no counted input (none, or one per tile).
   */
  private scarceInput(ctx: PanelContext, row: BuildingRow): { match: string; count: number } | undefined {
    let best: { match: string; count: number } | undefined;
    let fewest = Infinity;
    for (const input of this.inputsFor(ctx, row)) {
      if (input.count === 'tiles' || input.count <= 0) continue;
      const n = Math.floor(this.stockOf(ctx, row, input.match) / input.count);
      if (n < fewest) {
        fewest = n;
        best = { match: input.match, count: input.count };
      }
    }
    return best;
  }

  /** 14 § Carry the hearth: why no building of this row can be placed anywhere now (a second hearth while the fire may not move), or null. */
  refusal(ctx: PanelContext, row: BuildingRow): string | null {
    return row.tags.includes('hearth') ? buildings(ctx)?.hearthRefusal() ?? null : null;
  }

  /**
   * The build list's figure (`fortress-screen.md` § Build tool): "no stone" for the first input
   * with none in stock, else how many of the building the stock allows, every input counted
   * ("3"); '' for a building with no inputs, and in a playground, which builds from nothing
   * (24 § Playground: no stock line shows).
   */
  countText(ctx: PanelContext, row: BuildingRow): string {
    const refused = this.refusal(ctx, row);
    if (refused !== null) return this.reasonText(ctx.strings, refused, '');
    if (ctx.playground !== undefined) return '';
    const inputs = this.inputsFor(ctx, row);
    if (inputs.length === 0) return '';
    let fewest = Infinity;
    for (const input of inputs) {
      const have = this.stockOf(ctx, row, input.match);
      if (have === 0 && row.tags.includes('cage')) return ctx.strings.get('ui.build.none_caught');
      if (have === 0) return ctx.strings.get('ui.build.count_none', { item: alternativesName(ctx.registry, input.match, 1, ctx.strings) });
      const per = input.count === 'tiles' ? 1 : Math.max(1, input.count);
      // 12 § Cloth kept for dressings: a build takes no kept cloth, so one with no other choice to hand waits.
      if (this.clothKeptFor(ctx, input.match, per)) return ctx.strings.get('ui.build.cloth_kept');
      fewest = Math.min(fewest, Math.floor(have / per));
    }
    return String(fewest);
  }

  /**
   * 12 § Cloth kept for dressings: whether an input that may be cloth would wait for the kept cloth:
   * its other alternatives (raw wool) are fewer than `per`, and the dressings to be had after it
   * (cloth and bandages) would be fewer than the fortress keeps.
   */
  clothKeptFor(ctx: PanelContext, match: string, per: number): boolean {
    const it = items(ctx);
    const table = ctx.registry.table<{ id: string; category?: string }>('items');
    const types = buildings(ctx)?.inputTypes(match) ?? [];
    const cloth = types.filter((type) => table.byIndex(type)?.category === 'textile/cloth');
    if (it === null || cloth.length === 0) return false;
    const others = types.filter((type) => !cloth.includes(type));
    if (others.length > 0 && it.countAvailable({ types: others }) >= per) return false;
    const kept = keptDressings(buildings(ctx));
    const had = it.countAvailable({ category: 'textile/cloth' }) + it.countAvailable({ category: 'medical/bandage' });
    return kept > 0 && had - per < kept;
  }

  /**
   * The row's name as the build list shows it: "Statue / lamp" for the type a lamp is placed as while
   * a statue of the lamp's material is to be had (14 § Special buildings), else the type's name.
   */
  rowName(ctx: PanelContext, row: BuildingRow): string {
    const name = capitalize(row.name);
    if (row.id !== LAMP_BUILDING) return name;
    const materials = ctx.registry.table<{ id: string }>('materials');
    const it = items(ctx);
    const types = this.inputTypes(ctx, row, false);
    if (it === null || types.length === 0 || !materials.has(LAMP_MATERIAL)) return name;
    const lamps = it.countAvailable({ types, materialId: materials.index(LAMP_MATERIAL) });
    return lamps > 0 ? ctx.strings.get('ui.build.lamp_row', { name }) : name;
  }

  /**
   * "Material: [x] any wood ▸ oak (9)": any, then each material of the first input's available items,
   * most first; then, for a workshop that may be built of blocks, "blocks" with the stone blocks available.
   * For a Cage: any, then who sits in the full ones ({@link fullCages}), the choice beginning on the first of them.
   */
  materials(ctx: PanelContext): MaterialChoice[] {
    const out = this.materialChoices(ctx);
    if (this.current(ctx)?.tags.includes('cage') === true && ctx.playground === undefined) {
      const at = this.materialStarted && this.cage === 0 ? 0 : out.findIndex((c) => c.caged !== undefined && c.caged.cage === this.cage);
      this.materialIndex = at >= 0 ? at : Math.min(1, out.length - 1);
      this.cage = out[this.materialIndex]?.caged?.cage ?? 0;
      this.materialStarted = true;
      return out;
    }
    if (!this.materialStarted) {
      this.materialStarted = true;
      // 14 § Player-facing behavior: a magma workshop's choice starts on a magma-safe material in stock.
      if (this.current(ctx)?.tags.includes('magma') === true && this.materialIndex === 0) {
        const at = out.findIndex((c) => (c.count > 0 || ctx.playground !== undefined) && magmaSafeChoice(ctx.registry, c.material));
        if (at > 0) this.materialIndex = at;
      }
    }
    return out;
  }

  private materialChoices(ctx: PanelContext): MaterialChoice[] {
    const row = this.current(ctx);
    const it = items(ctx);
    // 24 § Playground: every material the playground offers, none of them stock.
    if (ctx.playground !== undefined) return ctx.playground.materials.map((material) => ({ material, count: 0 }));
    if (row === undefined || it === null) return [{ material: 0, count: 0 }];
    if (row.tags.includes('cage')) {
      const full = fullCages(ctx.strings, ctx.registry, ctx.readers);
      return [{ material: 0, count: full.reduce((n, c) => n + c.count, 0) }, ...full.map((caged) => ({ material: 0, count: caged.count, caged }))];
    }
    // While paused, what was placed a moment ago counts too.
    const key = `${row.id}:${ctx.readers.calendar.tick}:${ctx.worldStamp?.() ?? ''}:${ctx.readers.entities.with(C.Building).length}`;
    if (this.cache?.key === key) return this.cache.materials;
    const types = new Set(this.inputTypes(ctx, row, false));
    const per = new Map<number, number>();
    const spare = new Map<number, number>();
    let total = 0;
    const best = new Map<number, Item>();
    const pieces: MaterialChoice[] = [];
    // The very pieces that planned furniture is to be built of are no longer to be had.
    const named = new Set<number>();
    let byMaterial = false;
    if (linksItem(row)) {
      for (const id of ctx.readers.entities.with(C.Building)) {
        const b = ctx.readers.entities.get(id, C.Building);
        const piece = b?.state === 'planned' || b?.state === 'constructing' ? b.settings['pieceId'] : undefined;
        if (typeof piece === 'number') named.add(piece);
        else if (b?.state === 'planned' && Number(b.settings['materialChoice'] ?? 0) > 0) byMaterial = true;
      }
    }
    const fine: { id: EntityId; material: number; quality: number }[] = [];
    // 14 § Placement 2, Any material: of any, the finest of the cheapest there is.
    let cheapest = Number.POSITIVE_INFINITY;
    const but = leftByName(ctx.registry, it, { types: [...types] });
    for (const id of ctx.readers.entities.with(C.Item)) {
      const rec = it.get(id as EntityId);
      if (rec === undefined || !types.has(rec.type)) continue;
      // A cage with a creature in it is a part of nothing but a Cage.
      if ((rec.occupantId ?? 0) !== 0) continue;
      if ((rec.flags & (ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Installed)) !== 0) continue;
      // An artifact is used only when it is picked by name (13 § Artifacts, What it is never).
      if (rec.art !== undefined) { pieces.push({ material: rec.material, count: 1, piece: { ...rec, id: id as EntityId } }); continue; }
      per.set(rec.material, (per.get(rec.material) ?? 0) + rec.count);
      if (!but.includes(rec.material)) total += rec.count;
      if (!named.has(id)) spare.set(rec.material, (spare.get(rec.material) ?? 0) + rec.count);
      if (rec.quality < BUILD_BEST_QUALITY || it.def(rec.type)?.quality !== true || named.has(id)) continue;
      fine.push({ id: id as EntityId, material: rec.material, quality: rec.quality });
      if (rec.quality > (best.get(rec.material)?.quality ?? -1)) best.set(rec.material, rec);
    }
    fine.sort((a, b) => b.quality - a.quality || a.id - b.id);
    // What other builds are to be made of by name is left to them, the very piece and the material alike.
    if (byMaterial) for (const w of waitingBuilds(ctx, buildings(ctx), [...types])) if (w.material !== undefined) spare.set(w.material, (spare.get(w.material) ?? 0) - 1);
    for (const [m, n] of spare) if (n > 0) cheapest = Math.min(cheapest, materialRank(ctx.registry, m));
    const first = fine.find((f) => materialRank(ctx.registry, f.material) === cheapest && (spare.get(f.material) ?? 0) > 0);
    const anyBest = first === undefined ? undefined : it.get(first.id);
    const finest = (m: number): { best?: Item } => { const found = m === 0 ? anyBest : best.get(m); return found === undefined ? {} : { best: found }; };
    const out: MaterialChoice[] = [{ material: 0, count: total, ...finest(0), ...(but.length > 0 ? { but } : {}) }];
    for (const m of Array.from(per.keys()).sort((a, b) => (per.get(b) as number) - (per.get(a) as number) || a - b)) {
      out.push({ material: m, count: per.get(m) as number, ...finest(m) });
    }
    if (mayBeOfBlocks(row)) {
      const b = buildings(ctx);
      const blocks = b === null ? [] : b.inputTypes('stone_block');
      out.push({ material: OF_BLOCKS, count: blocks.length === 0 ? 0 : it.countAvailable(leaveByName(ctx.registry, it, { types: blocks })) });
    }
    // The named ones first after "any": there are few, and they were made to be set up.
    if (linksItem(row)) out.splice(1, 0, ...pieces);
    this.cache = { key, cheapest, spare, materials: out, fine };
    return out;
  }

  material(ctx: PanelContext): number {
    return this.materials(ctx)[this.materialIndex]?.material ?? 0;
  }

  /** The material `PlaceBuilding` gets: the chosen one, or 0 for "any" and for blocks, which name none. */
  private placedMaterial(ctx: PanelContext): number {
    return Math.max(0, this.material(ctx));
  }

  /**
   * A magma workshop's line under its material (14 § Player-facing behavior): "magma-safe", or "not
   * magma-safe: [x] for slate or brick" naming those in stock, or "no magma-safe material in stock";
   * null for any other type.
   */
  magmaNote(ctx: PanelContext): { readonly text: string; readonly safe: boolean } | null {
    const row = this.current(ctx);
    if (row === undefined || !row.tags.includes('magma')) return null;
    const s = ctx.strings;
    const mats = this.materials(ctx);
    if (magmaSafeChoice(ctx.registry, this.material(ctx))) return { text: s.get('ui.build.magma_safe'), safe: true };
    const names = ctx.registry.table<{ readonly id: string; readonly name: string }>('materials');
    const safe = mats.filter((c) => (c.count > 0 || ctx.playground !== undefined) && magmaSafeChoice(ctx.registry, c.material))
      .map((c) => names.byIndex(c.material)?.name ?? '').filter((name) => name !== '');
    if (safe.length === 0) return { text: s.get('ui.build.magma_none'), safe: false };
    return { text: s.get('ui.build.magma_pick', { materials: listText(s, safe.slice(0, BUILD_MAGMA_NAMED), 'or') }), safe: false };
  }

  /** The command's `materialChoice`: a material index (0: any), or `'blocks'`. */
  private choice(ctx: PanelContext): number | 'blocks' {
    const m = this.material(ctx);
    return m === OF_BLOCKS ? 'blocks' : m;
  }

  /** The command's `pieceId`, for furniture chosen by its name. */
  private chosenPiece(ctx: PanelContext): { pieceId?: EntityId } {
    const piece = this.materials(ctx)[this.materialIndex]?.piece;
    return piece === undefined ? {} : { pieceId: piece.id };
  }

  /**
   * The very piece a placement is built of (`fortress-screen.md` § Build tool): the one chosen by its
   * name, else, of furniture, the finest free piece of the chosen material (of any: of the cheapest there are) while there is one of fine
   * quality or better. Each placement takes the next.
   */
  private takePiece(ctx: PanelContext): { pieceId?: EntityId } {
    const chosen = this.chosenPiece(ctx);
    const row = this.current(ctx);
    if (chosen.pieceId !== undefined || row === undefined || !linksItem(row) || ctx.playground !== undefined) return chosen;
    const tick = ctx.readers.calendar.tick;
    if (this.given.tick !== tick) this.given = { tick, ids: new Set() };
    const material = this.material(ctx);
    const next = this.cache?.fine.find((f) => (material === 0 ? materialRank(ctx.registry, f.material) === this.cache?.cheapest && (this.cache.spare.get(f.material) ?? 0) > 0 : f.material === material) && !this.given.ids.has(f.id));
    if (next === undefined) return {};
    this.given.ids.add(next.id);
    return { pieceId: next.id };
  }

  /** The tool on the building type that sets up an item, any material chosen: what a wish asks to be placed. False when none does. */
  pickFor(ctx: PanelContext, item: string, material = 0): boolean {
    const row = buildings(ctx)?.types().find((r) => linksItem(r) && r.inputs[0]?.match === item);
    if (row === undefined) return false;
    const letter = BUILD_CATEGORIES.find((c) => c.id === row.category)?.key;
    if (letter === undefined) return false;
    this.choose(letter);
    this.list.selected = this.rows(ctx).findIndex((r) => r.id === row.id);
    this.arm(ctx);
    this.materialIndex = Math.max(0, this.materials(ctx).findIndex((m) => m.material === material && m.piece === undefined));
    return true;
  }

  /** The command's `cageId`, for a Cage chosen by who sits in it; nothing else has one. */
  private chosenCage(ctx: PanelContext): { cageId?: EntityId } {
    const caged = this.materials(ctx)[this.materialIndex]?.caged;
    return caged === undefined ? {} : { cageId: caged.cage };
  }

  /** "Of logs: 2 logs, 200 ticks" or "Of blocks: 4 blocks, 300 ticks" for a workshop that may be built of blocks, else null. */
  builtOfText(ctx: PanelContext): string | null {
    const row = this.current(ctx);
    if (row === undefined || !mayBeOfBlocks(row)) return null;
    const blocks = this.ofBlocks(ctx, row);
    const inputs = inputText({ ...row, inputs: inputsOf(row, blocks) }, ctx.registry, ctx.strings);
    const ticks = buildTicksOf(row, blocks);
    return blocks ? ctx.strings.get('ui.build.of_blocks', { inputs, ticks }) : ctx.strings.get('ui.build.of_logs', { inputs, ticks });
  }

  /** The origin of the footprint centred on a point. */
  origin(ctx: PanelContext, p: TilePoint): TileIndex | null {
    const row = this.current(ctx);
    const map = ctx.readers.map;
    if (row === undefined) return null;
    const turned = row.footprint.rotatable && this.orientation % 2 === 1;
    const width = row.footprint.variable === undefined ? row.footprint.w : this.width;
    const height = row.footprint.variable === undefined ? row.footprint.h : this.height;
    const w = turned ? height : width;
    const h = turned ? width : height;
    const x = p.x - Math.floor(w / 2);
    const y = p.y - Math.floor(h / 2);
    return map.inBounds(x, y, p.z) ? map.index(x, y, p.z) : null;
  }

  /** The ghost at a point: the footprint, the failing tiles and the reason. */
  ghost(ctx: PanelContext, p: TilePoint): { tiles: TileIndex[]; bad: TileIndex[]; clears: TileIndex[]; fells: TileIndex[]; reason: string | null; rule: string; hinge?: BuildGhost['hinge'] } | null {
    if (this.placementContains(ctx, p)) return null;
    const row = this.current(ctx);
    const b = buildings(ctx);
    const origin = this.origin(ctx, p);
    if (row === undefined || b === null) return null;
    if (origin === null) return { tiles: [], bad: [], clears: [], fells: [], reason: 'out_of_bounds', rule: '' };
    return b.ghost(row.id, origin, this.orientation, row.footprint.variable === undefined ? undefined : this.width,
      row.footprint.variable === undefined ? undefined : this.height, undefined, this.placedMaterial(ctx));
  }

  /** The `PlaceBuilding` for a point, or null with nothing to place. */
  command(ctx: PanelContext, p: TilePoint): Command | null {
    const row = this.current(ctx);
    const origin = this.origin(ctx, p);
    if (row === undefined || origin === null) return null;
    return { type: 'PlaceBuilding', buildingType: row.id, origin, orientation: this.orientation, materialChoice: this.choice(ctx), priority: this.priority,
      ...this.chosenCage(ctx), ...this.takePiece(ctx), ...(row.footprint.variable === undefined ? {} : { width: this.width, height: this.height }) };
  }

  /**
   * Whether a drag places one per tile (D-U6: "for 1×1 buildings and constructions"). The hearth
   * and the well are single buildings of a fortress and keep the click, and so does a cage chosen by its creature.
   */
  multi(ctx: PanelContext): boolean {
    const row = this.current(ctx);
    if (row?.tags.includes('cage') === true && this.chosenCage(ctx).cageId !== undefined) return false;
    if (this.chosenPiece(ctx).pieceId !== undefined) return false;
    return row !== undefined && row.footprint.w === 1 && row.footprint.h === 1 && row.footprint.variable === undefined && row.category !== 'special';
  }

  /** The tiles of a drag: the valid ones, ascending, then a span's floors outward from their held end; why the others are skipped. */
  plan(ctx: PanelContext, a: TilePoint, b: TilePoint): DragPlan {
    const row = this.current(ctx);
    const reader = buildings(ctx);
    const ok: TileIndex[] = [];
    const rules = new Map<string, number>();
    let blocked = 0;
    if (row === undefined || reader === null) return { ok, blocked, rules: [] };
    const failed = new Map<TileIndex, string>();
    for (const tile of rectTiles(ctx.readers.map, a, b)) {
      const text = blockedText(ctx, row.id, reader.ghost(row.id, tile, this.orientation, undefined, undefined, undefined, this.placedMaterial(ctx)));
      if (text === null) ok.push(tile);
      else failed.set(tile, text);
    }
    // 14 § Constructions: a floor over open space beside one this drag plans first is held by it, so a
    // span grows out from its held end; the tiles are placed in that order, each after its holder.
    if (onRuleOf(row.id) === 'floor_or_open_spanned' && failed.size > 0) {
      const planned = new Set(ok);
      const w = ctx.readers.map.w;
      for (let k = 0; k < ok.length && failed.size > 0; k += 1) {
        const from = ok[k] as TileIndex;
        for (const next of [from - w, from + 1, from + w, from - 1]) {
          if (!failed.has(next) || blockedText(ctx, row.id, reader.ghost(row.id, next, this.orientation, undefined, undefined, planned, this.placedMaterial(ctx))) !== null) continue;
          failed.delete(next);
          planned.add(next);
          ok.push(next);
        }
      }
    }
    for (const text of failed.values()) {
      blocked += 1;
      rules.set(text, (rules.get(text) ?? 0) + 1);
    }
    return { ok, blocked, rules: Array.from(rules.keys()).sort((x, y) => (rules.get(y) as number) - (rules.get(x) as number) || (x < y ? -1 : 1)) };
  }

  /** The `PlaceBuilding` of one tile of a drag. */
  commandAt(ctx: PanelContext, origin: TileIndex): Command | null {
    const row = this.current(ctx);
    if (row === undefined) return null;
    return { type: 'PlaceBuilding', buildingType: row.id, origin, orientation: this.orientation, materialChoice: this.choice(ctx), priority: this.priority, ...this.takePiece(ctx) };
  }

  /**
   * The input the out-of-stock line counts: the one it began with, while placements of this type
   * go on; else the scarcest ({@link scarceInput}).
   */
  private offerInput(ctx: PanelContext, row: BuildingRow): { match: string; count: number } | undefined {
    if (this.shortMatch !== null) {
      const kept = this.inputsFor(ctx, row).find((input) => input.match === this.shortMatch);
      if (kept !== undefined && kept.count !== 'tiles') return { match: kept.match, count: kept.count };
    }
    return this.scarceInput(ctx, row);
  }

  /** Units placed on this tick that the stock covers. */
  private covered(ctx: PanelContext): number {
    return this.tally !== null && this.tally.tick === ctx.readers.calendar.tick ? this.tally.covered : 0;
  }

  /** Units of `input` the stock cannot give `n` more buildings of the current type. */
  private shortFor(ctx: PanelContext, input: { match: string; count: number }, n: number): number {
    if (input.count <= 0 || n <= 0) return 0;
    return Math.max(0, n * input.count - Math.max(0, this.unowed(ctx, input.match, this.stockOf(ctx, this.current(ctx), input.match)) - this.covered(ctx)));
  }

  /** Record `n` buildings of the current type as placed: those the stock cannot supply wait (D-U6). */
  placed(ctx: PanelContext, n: number): void {
    const row = this.current(ctx);
    if (row === undefined || n <= 0) return;
    const input = this.offerInput(ctx, row);
    if (input === undefined) return;
    if (input.match !== this.shortMatch) {
      // The first placement of the type: the tallies count units of its scarcest input from now on.
      this.shortMatch = input.match;
      this.short = null;
      this.tally = null;
    }
    const short = this.shortFor(ctx, input, n);
    this.tally = { tick: ctx.readers.calendar.tick, covered: this.covered(ctx) + n * input.count - short };
    if (short > 0) this.short = (this.short ?? 0) + short;
  }

  /**
   * The out-of-stock offer, with `extra` more buildings about to be placed (a drag in progress), or
   * null while the stock covers everything placed with this tool.
   */
  offer(ctx: PanelContext, extra = 0): StockOffer | null {
    // A playground builds from nothing (24 § Playground): no stock is short.
    if (ctx.playground !== undefined) return null;
    const row = this.current(ctx);
    const reader = buildings(ctx);
    if (row === undefined || reader === null) return null;
    const first = this.offerInput(ctx, row);
    if (first === undefined) return null;
    const per = first.count;
    const units = (first.match === this.shortMatch ? this.short ?? 0 : 0) + this.shortFor(ctx, first, extra);
    if (units <= 0) return null;
    // No workshop makes a caught animal: the advice is a trap.
    if (row.tags.includes('cage')) return { match: first.match, caged: true, have: this.stockOf(ctx, row, first.match), waiting: units, itemId: null, recipeId: null, workshops: '', advice: ctx.strings.get('ui.advice.caged_creature') };
    // The item an order makes: the first alternative of the input that some recipe produces.
    const items = ctx.registry.table<{ id: string }>('items');
    const recipes = ctx.registry.table<{ id: string; workshop: string; outputs: readonly { item: string }[] }>('recipes');
    const rows = recipes.ids().map((id) => recipes.byId(id)).filter((r): r is NonNullable<typeof r> => r !== undefined);
    const built = (type: string): boolean => reader.byType(type).some((id) => reader.get(id)?.state === 'built');
    let itemId: string | null = null;
    let recipeId: string | null = null;
    for (const part of first.match.split('|')) {
      for (const index of reader.inputTypes(part)) {
        const id = items.byIndex(index)?.id;
        const makers = id === undefined ? [] : rows.filter((r) => r.outputs.some((o) => o.item === id));
        if (id === undefined || makers.length === 0) continue;
        const ready = makers.find((r) => built(r.workshop));
        // The first alternative some recipe makes; one a built workshop makes is better still.
        if (itemId === null || (recipeId === null && ready !== undefined)) {
          itemId = id;
          recipeId = ready?.id ?? null;
        }
      }
    }
    // Where the item can come from: the workshops that make it and do not take it themselves; for
    // stone or blocks with none of those at hand, where the rock is (no recipe makes raw stone).
    const source = sourceOf(ctx, itemId !== null ? [itemId] : first.match.split('|'));
    const workshops = source.where || (source.count > 0 ? ctx.strings.get('ui.build.stock.a_workshop') : '');
    const stock = this.units(ctx, first.match);
    const have = this.unowed(ctx, first.match, stock);
    return { match: first.match, have, ...(stock > have ? { named: stock - have } : {}), waiting: Math.ceil(units / per), itemId, recipeId, workshops, advice: source.advice };
  }

  /** `n` buildings of a type were taken back: what they lacked waits for no order any more, and their tiles are free again. */
  takenBack(ctx: PanelContext, type: string, n: number): void {
    this.clearPlacement();
    const row = this.current(ctx);
    if (row?.id !== type) return;
    const input = this.offerInput(ctx, row);
    if (this.short !== null && input !== undefined) this.short = Math.max(0, this.short - n * input.count) || null;
    this.tally = null;
    this.given = { tick: -1, ids: new Set() };
  }

  /** The offer was taken (`[o] order N`): nothing placed so far waits for an order any more. */
  clearOffer(): void {
    this.short = null;
  }

  /** "0 doors in stock: 5 will wait", then "[o] order 5" or the workshop to build first; `key` is the Orders key. */
  offerText(ctx: PanelContext, offer: StockOffer, key: string): { stock: string; action: string } {
    const s = ctx.strings;
    const all = offer.have + (offer.named ?? 0);
    const stock = offer.caged === true ? s.get('ui.build.stock.caged', { have: offer.have, n: offer.waiting })
      : offer.named !== undefined ? s.get('ui.build.stock.short_named', { have: all, items: alternativesName(ctx.registry, offer.match, all, s), named: offer.named, n: offer.waiting })
      : s.get('ui.build.stock.short', { have: offer.have, items: alternativesName(ctx.registry, offer.match, offer.have, s), n: offer.waiting });
    if (offer.recipeId !== null) return { stock, action: s.get('ui.build.stock.order', { key, n: offer.waiting }) };
    if (offer.advice !== undefined && offer.advice !== '') return { stock, action: offer.advice };
    if (offer.itemId === null || offer.workshops === '') return { stock, action: '' };
    // An input with alternatives says which of them the workshop would make: "build a farmer's workshop to make fiber".
    if (offer.match.includes('|')) return { stock, action: s.get('ui.build.stock.needs_workshop_item', { workshop: offer.workshops, item: itemName(ctx.registry, s, offer.itemId) }) };
    return { stock, action: s.get('ui.build.stock.needs_workshop', { workshop: offer.workshops }) };
  }

  /** The building's name as the status bar says it ("Door"). */
  name(ctx: PanelContext): string {
    const row = this.current(ctx);
    if (row === undefined) return '';
    const lamp = row.id === LAMP_BUILDING && isLamp(row.id, ctx.registry.table<{ id: string }>('materials').byIndex(this.material(ctx))?.id);
    return lamp ? ctx.strings.get('ui.build.lamp') : capitalize(row.name);
  }

  /** The reason as the status bar says it ("needs a floor"). */
  reasonText(strings: Strings, reason: string, rule: string): string {
    if (reason === 'bad_placement' && strings.has(`ui.build.rule.${rule}`)) return strings.get(`ui.build.rule.${rule}`);
    return strings.has(`ui.build.reason.${reason}`) ? strings.get(`ui.build.reason.${reason}`) : reason.replace(/_/g, ' ');
  }
}

/** The panel body (the title row is the sidebar's). */
export function drawBuildPanel(s: Surface, rect: Rect, tool: BuildTool, ctx: PanelContext, order?: { readonly key: string; run(): void }): void {
  const t = s.theme;
  const strings = ctx.strings;
  let row = rect.row;
  const caption = (c: typeof BUILD_CATEGORIES[number]): string => `${acceleratorLabel(c.key, ctx.shiftLetters)} ${strings.get(`ui.build.category.${c.id}`)}`;
  // Graphics mode: each caption two cells past its column's start, its picture two cells square there, a line two rows;
  // two to a line when both captions fit beside their pictures, else one to a line, so no caption is cut.
  const gfx = graphics(s);
  const pic = gfx ? BUILD_PICTURE : 0;
  const lineRows = gfx ? BUILD_PICTURE : 1;
  const captions = BUILD_CATEGORIES.map(caption);
  const perLine = gfx && !twoColumnsFit(s, captions, rect.cols - 2 * pic) ? 1 : 2;
  const widths = perLine === 1 ? [rect.cols - pic, 0] as const : twoColumnWidths(s, captions, gfx ? rect.cols - 2 * pic : rect.cols - 2);
  for (let k = 0; k < BUILD_CATEGORIES.length; k += perLine) {
    for (let j = 0; j < perLine; j += 1) {
      const c = BUILD_CATEGORIES[k + j];
      if (c === undefined) continue;
      const col = gfx ? rect.col + pic + (j === 0 ? 0 : widths[0] + pic) : rect.col + 1 + (j === 0 ? 0 : widths[0]);
      const n = label(s, col, row, caption(c), { width: (j === 0 ? widths[0] : widths[1]) - 1 });
      if (tool.category === c.id) s.invert({ col, row, cols: n, rows: 1 });
      s.hit({ col: col - pic, row, cols: n + pic, rows: lineRows }, () => void tool.choose(c.key));
      // Graphics mode: the category's picture, its first building's, in the two cells before its caption.
      if (gfx) {
        const first = buildings(ctx)?.types().find((r) => r.category === c.id && listed(r, ctx));
        if (first !== undefined) drawIcon(s, col - pic, row, buildingIcon(ctx.registry, first.id), pic, lineRows);
      }
    }
    row += lineRows;
  }
  if (tool.category === null) {
    label(s, rect.col + 1, row + 1, strings.get('ui.build.pick_category'), { fg: t.dim, width: rect.cols - 2 });
    return;
  }
  separator(s, rect.col + 1, row, rect.cols - 2, strings.get(`ui.build.category.${tool.category}`));
  row += 1;
  const rows = tool.rows(ctx);
  const studies = tool.studies(ctx);
  const study = tool.currentStudy(ctx);
  // A building whose use has a rule the player must know says it, dim, under its material (`panels.md` § Build), whole: the list
  // gives up the rows it takes.
  // 14 § Carry the hearth: a second hearth is where the fire of the first will be carried.
  const chosen = tool.current(ctx);
  const second = chosen?.tags.includes('hearth') === true && tool.refusal(ctx, chosen) === null && (buildings(ctx)?.hearth() ?? 0) !== 0;
  const noteKey = chosen === undefined ? '' : second ? 'ui.build.note_second_hearth' : `ui.build.note.${chosen.id}`;
  const note = noteKey !== '' && strings.has(noteKey) ? wrapText(strings.get(noteKey), rect.cols - 2, BUILD_NOTE_ROWS) : [];
  // What is said under the material, line by line: the list gives up its rows for these too.
  const mats = tool.materials(ctx);
  const choice = mats[tool.materialIndex] ?? mats[0];
  const under: { readonly text: string; readonly fg: Rgb; readonly in: number; readonly press?: () => void }[] = [];
  if (study === undefined || tool.active) {
    // 19 § Caged creatures: it keeps what it wears, an artifact too.
    for (const artifact of choice?.caged?.artifacts ?? []) for (const text of wrapText(strings.get('ui.building.cage_artifact', { artifact }), rect.cols - 2, 2)) under.push({ text, fg: t.value, in: 0 });
    // The materials alone do not say which piece is the fine one (T-1598).
    if (choice?.best !== undefined) for (const text of wrapText(strings.get('ui.build.best', { thing: finePiece(ctx.registry, choice.best, strings) }), rect.cols - 2, 2)) under.push({ text, fg: t.dim, in: 0 });
    // A magma workshop says whether the material is magma-safe, and which in stock are.
    const magma = tool.magmaNote(ctx);
    // It wraps, its later rows under its first: "not magma-safe: [x] for slate," / "limestone or brick".
    if (magma !== null) for (const text of wrapText(magma.text, rect.cols - 4, MAGMA_NOTE_ROWS)) under.push({ text, fg: magma.safe ? t.value : t.alert, in: 2, press: () => tool.cycleMaterial(ctx) });
  }
  // D-U6: what the stock cannot supply takes the help rows, and more of the list's where it needs them.
  const offer = tool.offer(ctx);
  const lacks = offer === null ? null : tool.offerText(ctx, offer, order?.key ?? '');
  const lackLines = lacks === null ? [] : wrapText(lacks.stock, rect.cols - 2, 3);
  const doLines = lacks === null || lacks.action === '' ? [] : wrapText(lacks.action, rect.cols - 2, 4);
  const lacking = Math.max(0, lackLines.length + doLines.length - 2);
  const builtOf = tool.builtOfText(ctx);
  const builtLines = builtOf === null ? [] : wrapText(builtOf, rect.cols - 2, 2);
  const height = Math.max(1, rect.rows - (row - rect.row) - (chosen?.footprint.variable === undefined ? 4 : 5) - note.length - under.length - lacking - Math.max(0, builtLines.length - 1));
  // A row whose inputs do not fit beside its name wraps them under it, as the Workshop panel's recipes do.
  // Graphics mode: each row two lines at least, its name and under it its inputs, two cells in past its picture.
  const listCol = rect.col + (gfx ? BUILD_PICTURE : 1);
  const listCols = rect.cols - 1 - (listCol - rect.col);
  const rowParts = (r: BuildingRow): { name: string; inputs: string; count: string } => {
    const figure = tool.countText(ctx, r);
    return { name: tool.rowName(ctx, r), inputs: inputText(r, ctx.registry, ctx.strings), count: figure === '' ? '' : ` (${figure})` };
  };
  // What each drawn row is: a building, a study under "Research", or neither (a heading, the folded count).
  const kinds: ({ readonly building: BuildingRow } | { readonly study: BuildStudy } | null)[] = [];
  const grouped: GroupRow[] = rows.map((r): GroupRow => {
    kinds.push({ building: r });
    const fg = tool.refusal(ctx, r) === null ? {} : { fg: t.dim };
    return gfx ? { ...fg, lines: (width) => {
      const { name, inputs, count } = rowParts(r);
      return buildRowCard(name, inputs, count, width);
    } } : { ...fg, text: () => {
      const { name, inputs, count } = rowParts(r);
      return buildRowLines(name, inputs, count, rect.cols - 3);
    } };
  });
  // 12 § Studies: the workshops a trial could be made for now, then how many others there are.
  if (studies.listed.length > 0 || studies.more > 0) {
    kinds.push(null);
    grouped.push({ heading: strings.get('ui.build.to_work_out') });
    for (const listed of studies.listed) {
      kinds.push({ study: listed });
      // Graphics mode: a study row is a card with a blank line under it, so one study's three lines
      // do not run into the next's.
      grouped.push({ lines: (width) => (gfx ? [...buildStudyLines(ctx, tool, listed, width, 0), ''] : buildStudyLines(ctx, tool, listed, width, 2)) });
    }
    // The others: those whose host is not built yet, then those with no trial's stuff in stock.
    if (studies.unbuilt > 0) {
      kinds.push(null);
      grouped.push({ text: () => strings.get('ui.build.study_more', { n: studies.unbuilt }), fg: t.dim, inert: true });
    }
    if (studies.more > studies.unbuilt) {
      kinds.push(null);
      grouped.push({ text: () => strings.get('ui.build.study_more_stock', { n: studies.more - studies.unbuilt }), fg: t.dim, inert: true });
    }
  }
  // A click picks a building; on a study it chooses the row, and a click on the chosen study orders it.
  const choose = (index: number): void => {
    const again = index === tool.list.selected;
    tool.list.selected = index;
    if (index < rows.length || again) tool.arm(ctx);
  };
  let shown = 0;
  wrappedList(
    s,
    { col: listCol, row, cols: listCols, rows: height },
    grouped,
    tool.list,
    choose,
    // Counts the rows, and in graphics mode draws each building's picture two cells square before its row (one row where the list's
    // edge cuts it), the row and its picture on brass when chosen; a click on the picture picks the row.
    // A study has the picture of the workshop it opens.
    (k, cells, selected) => {
      shown += 1;
      if (!gfx) return;
      const kind = kinds[k];
      if (kind === null || kind === undefined) return;
      const card = { col: cells.col - BUILD_PICTURE, row: cells.row, cols: cells.cols + BUILD_PICTURE, rows: cells.rows };
      if ('study' in kind) {
        // The card stops above the study's blank line (the list's edge may have cut that line already).
        const lines = buildStudyLines(ctx, tool, kind.study, cells.cols, 0).length;
        const framed = { ...card, rows: Math.min(card.rows, lines) };
        if (selected) {
          rowMark(s, framed, true);
          // The list lit the whole row: its blank line goes back to the panel's ground.
          if (cells.rows > lines) s.fill({ col: cells.col, row: cells.row + lines, cols: cells.cols, rows: cells.rows - lines }, s.theme.black);
        } else s.mark({ kind: 'card', rect: framed, tone: 'trade' });
      } else rowMark(s, card, selected);
      const id = 'building' in kind ? kind.building.id : kind.study.row.workshop ?? kind.study.row.at;
      drawIcon(s, card.col, cells.row, buildingIcon(ctx.registry, id), BUILD_PICTURE, Math.min(BUILD_PICTURE, cells.rows));
      const index = 'building' in kind ? rows.indexOf(kind.building) : rows.length + studies.listed.indexOf(kind.study);
      s.hit({ col: card.col, row: cells.row, cols: BUILD_PICTURE, rows: cells.rows }, () => choose(index));
    },
  );
  tool.page = Math.max(1, shown - 1);
  row += height;
  // A study row has no material or footprint: its rows say what working it out takes, and how to order it.
  if (study !== undefined && !tool.active) {
    drawStudyHelp(s, { col: rect.col + 1, row, cols: rect.cols - 2, rows: rect.rows - (row - rect.row) }, tool, study, ctx);
    return;
  }
  const materialNamed = (m: number): string => ctx.registry.table<{ id: string; name: string }>('materials').byIndex(m)?.name ?? '';
  const matName = choice?.piece !== undefined ? choice.piece.name ?? ''
    : choice?.but !== undefined ? strings.get('ui.build.any_but', { material: listText(strings, choice.but.map(materialNamed), 'and') })
    : choice === undefined || choice.material === 0 ? strings.get('ui.build.any')
    : choice.material === OF_BLOCKS ? strings.get('ui.build.blocks') : materialNamed(choice.material);
  const byCreature = ctx.playground === undefined && tool.current(ctx)?.tags.includes('cage') === true;
  const materialLine = byCreature ? strings.get('ui.build.caged', { creature: choice?.caged?.name ?? matName, n: choice?.count ?? 0 })
    : strings.get(ctx.playground === undefined ? 'ui.build.material' : 'ui.build.material_free', { material: matName, n: choice?.count ?? 0 });
  // "any but deepsilver" leaves no room for the count, which the row above has.
  const materialFits = byCreature || materialLine.length <= rect.cols - 2 ? materialLine : strings.get('ui.build.material_alone', { material: matName });
  label(s, rect.col + 1, row, materialFits, { width: rect.cols - 2 });
  s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => tool.cycleMaterial(ctx));
  row += 1;
  for (const line of under) {
    label(s, rect.col + 1 + line.in, row, line.text, { fg: line.fg, width: rect.cols - 2 - line.in });
    if (line.press !== undefined) s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, line.press);
    row += 1;
  }
  const current = tool.current(ctx);
  for (const line of note) {
    label(s, rect.col + 1, row, line, { fg: t.dim, width: rect.cols - 2 });
    row += 1;
  }
  if (current?.footprint.variable !== undefined) {
    const size = tool.sizeOnMap();
    // Each number with its own word turns that one: "Size: 2 [width] × 1 [height]".
    const wide = strings.get('ui.build.size.width', { n: size.width });
    label(s, rect.col + 1, row, wide, { width: rect.cols - 2 });
    label(s, rect.col + 1 + wide.length, row, strings.get('ui.build.size.height', { n: size.height }), { width: rect.cols - 2 - wide.length });
    s.hit({ col: rect.col + 1, row, cols: wide.length, rows: 1 }, () => tool.cycleSize(ctx, 'width'));
    s.hit({ col: rect.col + 1 + wide.length, row, cols: rect.cols - 2 - wide.length, rows: 1 }, () => tool.cycleSize(ctx, 'height'));
    row += 1;
  }
  // A workshop that may be built of blocks shows how it is built where a rotatable type shows `[r] rotate` (24).
  const rotate = builtLines[0] ?? (current?.footprint.rotatable === true ? current.tags.includes('bridge')
    ? strings.get('ui.build.rotate_bridge', { side: strings.get(`ui.edge.${'wnes'[tool.orientation] ?? 'w'}`) }) : strings.get('ui.build.rotate', { n: tool.orientation }) : strings.get('ui.build.no_rotate'));
  label(s, rect.col + 1, row, rotate, { fg: builtOf !== null || current?.footprint.rotatable === true ? t.text : t.dim, width: rect.cols - 2 });
  if (builtOf === null && current?.footprint.rotatable === true) s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => tool.rotate(ctx));
  row += 1;
  for (const line of builtLines.slice(1)) label(s, rect.col + 1, row++, line, { fg: t.text, width: rect.cols - 2 });
  // The order is a button.
  if (offer !== null) {
    for (const line of lackLines) label(s, rect.col + 1, row++, line, { fg: t.alert, width: rect.cols - 2 });
    for (const line of doLines) {
      label(s, rect.col + 1, row, line, { fg: offer.recipeId !== null ? t.key : t.dim, width: rect.cols - 2 });
      if (offer.recipeId !== null && order !== undefined) s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => order.run());
      row += 1;
    }
    return;
  }
  // Nothing is picked yet: Enter picks the highlighted row; once picked, Enter places.
  if (!tool.active) {
    label(s, rect.col + 1, row, strings.get('ui.build.help_list1'), { fg: t.dim, width: rect.cols - 2 });
    label(s, rect.col + 1, row + 1, strings.get('ui.build.help_list2'), { fg: t.dim, width: rect.cols - 2 });
    return;
  }
  label(s, rect.col + 1, row, strings.get('ui.build.help1'), { fg: t.dim, width: rect.cols - 2 });
  label(s, rect.col + 1, row + 1, strings.get(tool.multi(ctx) ? 'ui.build.help2_drag' : 'ui.build.help2'), { fg: t.dim, width: rect.cols - 2 });
}

/**
 * A row under "Research" (12 § Studies): the workshop it opens, the workshop it is worked out at,
 * then the trials the hall's best dwarf at its craft would need, what each uses up and how much of the
 * first is in stock ("3 trials · 1 stone each (14)"), or its points while it is ordered. In glyph mode
 * the later lines stand `indent` cells in; in graphics mode they stand under the name, past the picture.
 */
export function buildStudyLines(ctx: PanelContext, tool: BuildTool, study: BuildStudy, width: number, indent: number): string[] {
  const s = ctx.strings;
  const names = ctx.registry.table<{ id: string; name: string }>('buildings');
  const name = capitalize(names.byId(study.row.workshop ?? '')?.name ?? study.row.name);
  const host = (names.byId(study.row.at)?.name ?? study.row.at.replace(/_/g, ' ')).toLowerCase();
  const first = study.row.trial[0];
  // 12 § Studies: a study is counted in points; the trials are the likeliest worker's, the stock the first input's.
  const stuff = trialText(ctx.registry, s, study.row.trial);
  const cost = study.view.orderedAt !== null
    ? s.get('ui.build.study_ordered', { points: study.view.points, size: study.view.size })
    : first === undefined || ctx.playground !== undefined
      ? s.get('ui.build.study_cost', { size: study.view.size, n: study.trials, stuff })
      : s.get('ui.build.study_cost_stock', { size: study.view.size, n: study.trials, stuff, have: (first.material ?? first.materials) === undefined ? tool.units(ctx, first.match) : unitsFor(ctx.readers, ctx.registry, first) });
  const pad = ' '.repeat(indent);
  const lines = [...wrapHang(name, width, indent), ...wrapHang(`${pad}${s.get('ui.build.study_at', { host })}`, width, indent),
    ...wrapHang(`${pad}${cost}`, width, indent)];
  // T-1662: what the workshop then wants and only a caravan brings, before the trials are paid for.
  const only = ctx.playground !== undefined ? null : onlyTraded(ctx, study.row.workshop ?? '');
  if (only !== null) lines.push(...wrapHang(`${pad}${s.get('ui.build.study_wants', { item: withArticle(s, alternativesName(ctx.registry, only.match, 1, s)) })}`, width, indent));
  return lines;
}

/**
 * Under the list, for a chosen study row: who makes its trials and where, and `[Enter] research`, or
 * where it is being researched already.
 */
function drawStudyHelp(s: Surface, rect: Rect, tool: BuildTool, study: BuildStudy, ctx: PanelContext): void {
  const t = s.theme;
  const strings = ctx.strings;
  const names = ctx.registry.table<{ id: string; name: string }>('buildings');
  const skill = ctx.registry.table<{ id: string; labor: string | null }>('skills').byId(study.row.skill[0] ?? '');
  const labor = (ctx.registry.table<{ id: string; name: string }>('labors').byId(skill?.labor ?? '')?.name ?? skill?.id ?? '').toLowerCase();
  const host = (names.byId(study.row.at)?.name ?? study.row.at.replace(/_/g, ' ')).toLowerCase();
  const help = wrapText(strings.get('ui.build.study_help', { labor, host }), rect.cols, Math.max(1, rect.rows - 1));
  help.forEach((line, k) => label(s, rect.col, rect.row + k, line, { fg: t.dim, width: rect.cols, keys: false }));
  const at = rect.row + help.length;
  if (study.view.orderedAt !== null) {
    const where = study.view.orderedAt === 0 ? strings.get('ui.orders.group.global') : buildingName(ctx, study.view.orderedAt);
    label(s, rect.col, at, strings.get('ui.build.study_being', { workshop: where }), { fg: t.dim, width: rect.cols, keys: false });
    return;
  }
  const n = label(s, rect.col, at, strings.get('ui.build.order_study'), { width: rect.cols });
  s.hit({ col: rect.col, row: at, cols: n, rows: 1 }, () => void tool.orderStudy(ctx));
}
