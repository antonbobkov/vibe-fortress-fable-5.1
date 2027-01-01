/**
 * The zones tool and panel: `ui-screens/panels.md` § Zones, `14` § Player-facing behavior ("Zones
 * menu (hotkey `z`): type → drag → confirm; the zone panel shows settings and, for rooms, the
 * quality breakdown"), `13` § Player-facing behavior (the stockpile filter editor "with the
 * category tree (checkboxes with tri-state for partial subtrees) …; Presets: Food, Drink, Seeds,
 * Stone, Ore and bars, Wood, Furniture, Weapons and armor, Cloth and leather, Crafts and gems,
 * Refuse, Corpses, Everything").
 *
 * A dragged rectangle submits `CreateZone` with the tiles that qualify and lie in no other zone, and
 * for a farm plot share the light of the tile nearest the drag's first corner (D-071: the command
 * refuses a rectangle whole). The panel shows one of two views (T-680): the
 * menu, the kinds of zone to make with their letters and the list of the fortress's zones; or a
 * zone's inspector, its settings, in place of the menu. With no type chosen, a click on a zoned
 * tile selects that zone. `e` makes the next rectangle resize the selected zone; `x` removes it.
 */

import type { Command } from '@core/commands';
import type { StockpileFilter } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { BuildingsReader, RoomDiagnostics, RoomGrowth, RoomScore, ZoneView } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import { meanQuality } from '@systems/workshops';
import { QUALITY_TIER_COUNT } from '@core/constants';
import { COFFINS_READY_SETTING } from '@systems/buildings/tombs';
import { ANCESTORS_MIN_DEAD, ANCESTORS_MIN_TIER, ENCLOSED_PERCENT } from '@systems/buildings/constants';
import { tierValue, type ThoughtDef } from '@systems/morale/thoughts';
import type { PlantsReader } from '@systems/plants';
import { SEASON_NAMES, yearOf } from '@core/calendar';
import type { PlantRow } from '@systems/plants';
import { plotWaits } from '../plot-wait';
import { sappersFrom, seasonsUntil, zoneInSoil } from '../soil-rooms';
import { shortSchedule } from './threats';
import { ripeningOutlook, seasonAllows, seasonGrowthOf, type SeasonGrowth } from '@systems/plants/growth';
import { FARM_PLOT, lightMatches } from '@systems/plants/plots';
import { ASH_SOIL } from '@systems/plants/facts';
import type { ItemsReader } from '@systems/items';
import { HOSPITAL_BEDS_PER } from '@systems/health/constants';
import { hospitalWants, noDressingToBeHad, zoneHolds } from '../hospital';
import { outsideTheDoors } from '../shelter-cloth';
import type { MagicReader } from '@systems/magic';
import { GLOWCAP_KEPT_SETTING } from '@systems/magic/reader';
import type { MaterialsReader } from '@systems/materials';
import { ASH_DURATION_DAYS, NEAR_SURFACE_DEPTH } from '@systems/materials/constants';
import { ATTUNE_SESSIONS_PER_DAY, GLOWCAP_KEPT_MAX, SANCTUM_APPRENTICES } from '@systems/magic/constants';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { CROP_DROWN_LEVEL, CROP_STAGE_MAX, FERTILIZER_YIELD_BONUS, SEED_EXTRA_PERMILLE } from '@systems/plants/constants';
import { button, dropdown, dropdownKey, type DropdownOption, type DropdownState } from '../widgets';
import type { KeyPress } from '@platform/input';
import type { AnimalsReader } from '@systems/animals';
import { C } from '@core/components';
import type { Surface } from '../surface';
import type { Strings } from '../strings';
import { CursorHold, cutText, drawnCols, keyCells, label, numberField, scrolledBody, scrolls, scrollView, separator, toggleNode, wrapLabel, type ScrollView, type TreeNode, type ListState } from '../widgets';
import { acceleratorLabel } from '../keymap';
import { seasonName } from './calendar';
import { accel, buildings, items, whileWorldStands, type PanelContext } from './context';
import { rectTiles, type TilePoint } from './designate';
import { buildingName, deadName, itemPlace, stockpileName, stockpilePreset, wrapText, zoneEditorMessage, zoneName as zoneTitle, zoneNumber, zonesByNumber } from '../messages';
import { breedingStoppedText, feedDetailText, feedsText, grassOutlook, grassOutlookText, overGrazed, pastureFeed, pasturesFeed } from '../pasture';
import { GLOWCAP_KEPT_STEP, PASTURE_BARE_WARN_DAYS, TOMB_NAMES } from '../constants';
import { fishingTrouble } from '../fishing';
import { otherBedsFor, type OtherBeds } from '../other-beds';
import type { ForagingReader } from '@systems/foraging';
import { FISH_BASE_PERMILLE, FISH_PER_SKILL, FISH_PER_TILE, MIN_FISHING_TILES } from '@systems/foraging/constants';
import type { Rgb } from '@render/palette';
import { drawBuildingLines, ownerPickLines, type BuildingLine } from './building';
import { cellIcon, rowMark } from './gfx';
import { deadWords } from '../persons';
import { carvingAt } from '../carvings';
import { dwarvesOf, nameOf, professionOf } from './units';
import { drawStockpileEditor, StockpileEditor, PRESET_ORDER } from './stockpile-editor';
import { moveAllFeed, moveAllGrazers } from './look-pasture';
import { drawPanelFilter, PanelFilter } from './filter';
import { drawRoomPanel, ROOM_ZONE, RoomTool, type RoomActions } from './rooms';

/** The zone type kept on `Shift` by default, so that `k` stays Look (`ui-keymap-and-screens.md` § Zones panel). */
const ZONE_TYPE_SHIFT: ReadonlySet<string> = new Set(['k']);

/** The panel's zone types with their accelerators, in the wireframe's order. */
export const ZONE_KINDS: readonly { readonly key: string; readonly id: string }[] = [
  { key: 's', id: 'stockpile' },
  { key: 'f', id: 'farm_plot' },
  { key: 'p', id: 'pasture' },
  { key: 'b', id: 'bedroom' },
  { key: 'd', id: 'dining_hall' },
  { key: 'h', id: 'hearth_hall' },
  { key: 'o', id: 'hospital' },
  { key: 'r', id: 'barracks' },
  { key: 'a', id: 'archery_range' },
  { key: 'm', id: 'meeting_area' },
  { key: 't', id: 'tomb' },
  { key: 'u', id: 'dump' },
  { key: 'i', id: 'fishing' },
  { key: 'g', id: 'gather' },
  { key: 'c', id: 'sanctum' },
  { key: 'k', id: 'compost' },
];

/** The presets in the order 13 lists them. */
export { PRESET_ORDER } from './stockpile-editor';

const MEETING_OVERLAPS = ['hearth_hall', 'dining_hall'];

/** Whether a tile may join a zone of the type: it qualifies, and no other zone holds it that may not share it. `except`: the zone itself. */
export function zoneTileFree(b: BuildingsReader, type: string, i: TileIndex, except: EntityId = 0): boolean {
  if (!b.zoneTileQualifies(type, i)) return false;
  const other = b.zoneAt(i);
  if (other === 0 || other === except) return true;
  const otherType = b.zone(other)?.type ?? '';
  return (type === 'meeting_area' && MEETING_OVERLAPS.includes(otherType)) || (otherType === 'meeting_area' && MEETING_OVERLAPS.includes(type));
}

/** A `[k]` accelerator inside a drawn action line, made clickable at its own cells as drawn. */
function accelerator(s: Surface, col: number, row: number, width: number, text: string, key: string, run: () => void): void {
  const cell = keyCells(s, text, { width }).find((c) => c.key === key);
  if (cell === undefined) return;
  s.hit({ col: col + cell.from, row, cols: cell.cols, rows: 1 }, run);
}

/**
 * 24 § Confirmations: removing "a zone with crops or a stockpile with items" asks first. The
 * confirmation a `RemoveZone` needs, with the `{n}` its text shows, or `null` when it needs none.
 */
export function removalConfirm(ctx: PanelContext, zoneId: EntityId): { id: string; n: number } | null {
  const zone = buildings(ctx)?.zone(zoneId);
  if (zone === undefined) return null;
  if (zone.type === 'farm_plot' && ctx.readers.has('07')) {
    const plants = ctx.readers.of<PlantsReader>('07');
    const crops = zone.tiles.filter((tile) => plants.cropAt(tile) !== 0).length;
    if (crops > 0) return { id: 'c_remove_zone_crops', n: crops };
  }
  if (zone.type === 'stockpile' && ctx.readers.has('13')) {
    const stock = items(ctx);
    const held = zone.tiles.reduce((n, tile) => n + (stock?.at(tile).length ?? 0), 0);
    if (held > 0) return { id: 'c_remove_stockpile_items', n: held };
  }
  return null;
}

export class ZoneTool {
  /** The chosen type, or null (then a click selects a zone). */
  kind: string | null = null;
  /** The zone the settings show. */
  selected: EntityId = 0;
  /**
   * Zones was opened by a click on a zone (24 § Inspection): the map's clicks stay the click
   * ladder's, and `Esc` closes the panel instead of going back to the menu.
   */
  byClick = false;
  /** The tile that click was on: the inspector says what is carved there (03 § Engravings); null when the zone was opened otherwise. */
  clicked: TileIndex | null = null;
  /** The menu's zone list: the row `Tab` has focused (-1: none), and the first row in view. */
  listFocus = -1;
  listScroll = 0;
  /** The menu's `/` filter: the list keeps the zones whose name holds its text (panels.md § Zones). */
  readonly filter = new PanelFilter();
  /** Where the menu's list was last drawn, and how many rows it shows (for the wheel). */
  listRect: Rect | null = null;
  /** `e`: the next rectangle resizes the selected zone. */
  resizing = false;
  /**
   * After a zone is made the tool stays chosen but idles (`panels.md` § Zones): the inspector takes
   * `Enter`, the arrows and the digits until the pointer is pressed on the map or the type key again.
   */
  idle = false;
  anchor: TilePoint | null = null;
  end: TilePoint | null = null;
  readonly stockpile = new StockpileEditor();
  readonly tree = this.stockpile.tree;
  /** The bedroom kind's own tool (`rooms.ts`): a room dug, furnished and zoned in one order. */
  readonly rooms = new RoomTool();
  ownerOpen = false;
  readonly ownerPick: ListState = { selected: 0, scroll: 0 };
  /** The picker's cursor stays on its dwarf as others come and go. */
  private readonly ownerHold = new CursorHold<string>();
  readonly farmMenus: DropdownState[] = Array.from({ length: 4 }, () => ({ open: false, highlighted: 0 }));
  /** The season row the farm plot inspector highlights; it starts on the current season for each plot. */
  farmSeason = 0;
  private farmFor: EntityId = 0;
  /**
   * A zone's settings other than a stockpile's (whose editor's lists scroll themselves) scroll as a
   * whole when they do not fit (a panel laid over the map ends above the corner boxes: 24 § Fortress
   * screen layout), back at their top for another zone. `PageUp` `PageDown` and the wheel over them scroll them.
   */
  readonly settingsView: ScrollView = scrollView();
  /** The zone whose settings {@link settingsView} scrolls, and where they were last drawn (for the wheel). */
  private settingsFor: EntityId = 0;
  settingsRect: Rect | null = null;

  /** The tool takes the map: a type is chosen and not idle, or a resize is armed. */
  get active(): boolean {
    return (this.kind !== null && !this.idle) || this.resizing;
  }

  /** The bedroom tool has the panel and the map: its settings stand in the menu's place. */
  get planning(): boolean {
    return this.kind === ROOM_ZONE && !this.idle && !this.resizing;
  }

  /** A type is chosen or a resize armed, idle or not: `Esc` and a right click drop it. */
  get chosen(): boolean {
    return this.kind !== null || this.resizing;
  }

  /**
   * The inspector shows, not the menu: a zone is selected and no new zone is being drawn (an idle
   * tool after a zone was made, or a resize, keeps the zone's settings).
   */
  inspects(env: Pick<PanelContext, 'readers'>): boolean {
    if (this.selected === 0 || (this.kind !== null && !this.idle) || !env.readers.has('14')) return false;
    return env.readers.of<BuildingsReader>('14').zone(this.selected) !== undefined;
  }

  /** The settings are drawn for `zone`: back at their top when it is another than last time. */
  settingsOf(zone: EntityId, rect: Rect | null): void {
    if (zone !== this.settingsFor) this.settingsView.scroll = 0;
    this.settingsFor = zone;
    this.settingsRect = rect;
  }

  /**
   * The wheel at a cell: over a zone's settings while some are out of view it scrolls them by
   * `lines` and is taken; elsewhere it is not.
   */
  wheelSettings(col: number, row: number, lines: number): boolean {
    const r = this.settingsRect;
    if (r === null || !scrolls(this.settingsView)) return false;
    if (col < r.col || col >= r.col + r.cols || row < r.row || row >= r.row + r.rows) return false;
    this.settingsView.scroll = Math.max(0, Math.min(this.settingsView.lines - this.settingsView.visible, this.settingsView.scroll + lines));
    return true;
  }

  /**
   * The wheel at a cell: over the menu's list while it is longer than its rows, it scrolls the list by `lines`
   * and is taken; a focus scrolled out of view is let go, as the list keeps a focus in view.
   */
  wheelList(ctx: PanelContext, col: number, row: number, lines: number): boolean {
    const r = this.listRect;
    if (r === null || this.inspects(ctx)) return false;
    if (col < r.col || col >= r.col + r.cols || row < r.row || row >= r.row + r.rows) return false;
    const n = this.list(ctx).length;
    this.listScroll = Math.max(0, Math.min(n - r.rows, this.listScroll + lines));
    if (this.listFocus >= 0 && (this.listFocus < this.listScroll || this.listFocus >= this.listScroll + r.rows)) this.listFocus = -1;
    return true;
  }

  /** The menu's list as it stands: every zone ({@link zoneList}), or the filter's. */
  list(ctx: PanelContext): EntityId[] {
    const all = zoneList(ctx);
    const text = this.filter.value.trim().toLowerCase();
    if (text === '') return all;
    return all.filter((id) => zoneListName(ctx, id).toLowerCase().includes(text) || sleepers(ctx, id).some((name) => name.toLowerCase().includes(text)));
  }

  /** The filter's text changed: the focus goes to the first zone it keeps, at the top of the list. */
  filtered(ctx: PanelContext): void {
    this.listScroll = 0;
    this.listFocus = this.list(ctx).length > 0 && this.filter.value !== '' ? 0 : -1;
  }

  /** Back to the menu (`[y]`, `Esc` from a zone's settings): no tool, no zone, the map's clicks pick zones again. */
  menu(): void {
    this.cancel();
    this.selected = 0;
    this.byClick = false;
    this.clicked = null;
    this.listFocus = -1;
  }

  /** `Tab` and `Shift+Tab` in the menu: the next or previous zone of the list; false when there is none, so `Tab` keeps its global meaning. */
  cycleList(ctx: PanelContext, step: number): boolean {
    const n = this.list(ctx).length;
    if (n === 0) { this.listFocus = -1; return false; }
    this.listFocus = this.listFocus < 0 ? (step > 0 ? 0 : n - 1) : (this.listFocus + step + n) % n;
    return true;
  }

  /** The zone the menu's focus is on, or 0. */
  focused(ctx: PanelContext): EntityId {
    return this.listFocus < 0 ? 0 : this.list(ctx)[this.listFocus] ?? 0;
  }

  /** A zone was made: the tool idles, unless the next rectangle is already being drawn. */
  rest(): void {
    if (this.kind !== null && this.anchor === null) this.idle = true;
  }

  /** A press on the map: an idle tool starts the next rectangle. */
  wake(): void {
    this.idle = false;
  }

  cancel(): void {
    this.kind = null;
    this.idle = false;
    this.resizing = false;
    this.anchor = null;
    this.end = null;
    this.ownerOpen = false;
    this.stockpile.reset();
    for (const menu of this.farmMenus) menu.open = false;
  }

  /** The open border tile `[g]` went to last, and of which room. */
  private gap = { zone: 0, at: 0 };

  /** Esc backs out of a chooser before cancelling the tool or panel. */
  cancelEditor(): boolean {
    if (this.ownerOpen) { this.ownerOpen = false; return true; }
    return this.stockpile.cancel();
  }

  startOwner(ctx: PanelContext): void {
    const b = buildings(ctx);
    if (b?.zone(this.selected)?.type === 'sanctum') {
      this.ownerOpen = true;
      this.ownerHold.release();
      this.ownerPick.selected = 0;
      this.ownerPick.scroll = 0;
      return;
    }
    if (b?.zone(this.selected)?.type !== 'bedroom') { ctx.notice?.(zoneEditorMessage(ctx, 'unavailable')); return; }
    if (b.roomDiagnostics(this.selected)?.missing.includes('bed')) { ctx.notice?.(zoneEditorMessage(ctx, 'no_bed')); return; }
    if (b.room(this.selected) === undefined) { ctx.notice?.(zoneEditorMessage(ctx, 'pending_room')); return; }
    this.ownerOpen = true;
    this.ownerHold.release();
    const owner = b.ownerOf(this.selected);
    this.ownerPick.selected = owner === 0 ? 0 : Math.max(0, dwarvesOf(ctx).indexOf(owner) + 1);
    this.ownerPick.scroll = 0;
  }

  /** The picker's lines, with its cursor on the dwarf it stood on. */
  ownerLines(ctx: PanelContext): BuildingLine[] {
    const lines = this.ownerChoices(ctx);
    this.ownerHold.follow(this.ownerPick, lines.filter((line) => line.run !== undefined).map((line) => line.id));
    return lines;
  }

  private ownerChoices(ctx: PanelContext): BuildingLine[] {
    const b = buildings(ctx);
    const zone = b?.zone(this.selected);
    if (b === null || zone === undefined) return [];
    const name = zoneName(ctx, zone);
    if (zone.type === 'sanctum') return this.apprenticeLines(ctx, name);
    return ownerPickLines(ctx, name, b.ownerOf(this.selected), (id) => {
      if (b.zone(this.selected) === undefined) { ctx.notice?.(zoneEditorMessage(ctx, 'unavailable')); return; }
      if (b.roomDiagnostics(this.selected)?.missing.includes('bed')) { ctx.notice?.(zoneEditorMessage(ctx, 'no_bed')); return; }
      ctx.submit({ type: 'AssignRoom', zoneId: this.selected, dwarfId: id });
      this.ownerOpen = false;
      ctx.notice?.(ctx.strings.get(id === 0 ? 'ui.building.owner_cleared' : 'ui.building.owner_set', { building: name, dwarf: nameOf(ctx, id) }));
    });
  }

  /**
   * The sanctum's apprentice picker: every adult dwarf, marked when an apprentice; `Enter` or a click
   * adds or removes one through `SetSanctumApprentices`, and the picker stays open.
   */
  private apprenticeLines(ctx: PanelContext, name: string): BuildingLine[] {
    if (!ctx.readers.has('25')) return [];
    const magic = ctx.readers.of<MagicReader>('25');
    const current = magic.apprentices(this.selected);
    const wits = (id: EntityId): number => ctx.readers.entities.get(id, C.Attributes)?.wit ?? 0;
    // 25 § The sanctum: Wits drives attunement, so the picker lists the wittiest first.
    const adults = dwarvesOf(ctx).filter((id) => !(ctx.readers.has('10') && ctx.readers.of<{ isChild(id: EntityId): boolean }>('10').isChild(id)))
      .sort((a, b) => wits(b) - wits(a) || a - b);
    const help = ctx.strings.get('ui.zone.apprentices_help', { n: SANCTUM_APPRENTICES });
    return [
      { id: 'title', text: ctx.strings.get('ui.zone.apprentices_title', { zone: name, n: current.length, max: SANCTUM_APPRENTICES }), tone: 'value' },
      ...adults.map((id) => ({
        id: `apprentice:${id}`,
        text: `${current.includes(id) ? '● ' : '○ '}${ctx.strings.get('ui.zone.apprentice_pick', { name: nameOf(ctx, id), profession: professionOf(ctx, id), wits: wits(id) })}`,
        help,
        run: (): void => {
          const now = magic.apprentices(this.selected);
          const next = now.includes(id) ? now.filter((d) => d !== id) : [...now, id];
          if (next.length > SANCTUM_APPRENTICES) { ctx.notice?.(ctx.strings.get('ui.zone.apprentices_full', { n: SANCTUM_APPRENTICES })); return; }
          ctx.submit({ type: 'SetSanctumApprentices', zoneId: this.selected, dwarfIds: next });
        },
      })),
    ];
  }

  /** The open zone's settings show a list whose letters jump (a stockpile's Preset list): it takes every letter. */
  takesLetters(ctx: PanelContext): boolean {
    if (this.active) return false;
    return buildings(ctx)?.zone(this.selected)?.type === 'stockpile' && this.stockpile.takesLetters();
  }

  /**
   * Whether a key is the map's, for a box is being drawn there. While a resize waits for its box the zone's settings still
   * stand in the panel: their letters work, and the arrows are the map cursor's.
   */
  private drawing(key: KeyPress): boolean {
    return this.active && !(this.resizing && /^[a-z]$/i.test(key.key));
  }

  /** Only presentation state changes until an existing setting command is submitted. */
  editorKey(ctx: PanelContext, key: KeyPress): boolean {
    if (this.drawing(key) || key.ctrl || key.alt || key.meta) return false;
    const zone = buildings(ctx)?.zone(this.selected);
    if (zone === undefined) return false;
    if (this.ownerOpen) {
      const rows = this.ownerLines(ctx).filter((line) => line.run !== undefined);
      const up = key.key === '↑' || key.key === 'ArrowUp';
      const down = key.key === '↓' || key.key === 'ArrowDown';
      if (up || down) { this.ownerPick.selected = Math.max(0, Math.min(rows.length - 1, this.ownerPick.selected + (up ? -1 : 1))); return true; }
      if (key.key === 'Enter') { rows[this.ownerPick.selected]?.run?.(); return true; }
      return false;
    }
    if (zone.type === 'stockpile' && this.stockpile.key(ctx, zone.id, key)) return true;
    if (accel(ctx, key) === 'g' && this.toOpenBorder(ctx)) return true;
    const beds = accel(ctx, key) === 'w' ? bedsInStead(ctx, zone) : null;
    if (beds !== null) { useBeds(ctx, beds); return true; }
    if ((zone.type === 'bedroom' || zone.type === 'sanctum') && accel(ctx, key) === 'o') { this.startOwner(ctx); return true; }
    // 14 § Burial, Coffins ready: `+` and `-` step a tomb's setting, as its [+] and [-] do.
    if (zone.type === 'tomb' && (key.key === '+' || key.key === '=' || key.key === '-')) {
      const wanted = buildings(ctx)?.tombCoffins(zone.id).wanted ?? 0;
      const value = Math.max(0, Math.min(zone.tiles.length, wanted + (key.key === '-' ? -1 : 1)));
      if (value !== wanted) ctx.submit({ type: 'SetZoneSetting', zoneId: zone.id, key: COFFINS_READY_SETTING, value });
      return true;
    }
    // 25 § The sanctum: `+` and `-` step what the apprentices leave.
    if (zone.type === 'sanctum' && (key.key === '+' || key.key === '=' || key.key === '-')) { stepGlowcapKept(ctx, zone.id, key.key === '-' ? -1 : 1); return true; }
    if (accel(ctx, key) === 'y') { this.menu(); return true; }
    return false;
  }

  /** `[g]`: the view goes to the next open border tile of the room, the first at first; false for a room with none. */
  toOpenBorder(ctx: PanelContext): boolean {
    const b = buildings(ctx);
    const open = b?.roomScore(this.selected)?.enclosed === false ? b.roomDiagnostics(this.selected)?.openBorder ?? [] : [];
    if (open.length === 0) return false;
    const at = this.gap.zone === this.selected ? (this.gap.at + 1) % open.length : 0;
    this.gap = { zone: this.selected, at };
    ctx.focusOn(open[at] as TileIndex);
    return true;
  }

  choose(key: string): boolean {
    const k = ZONE_KINDS.find((z) => z.key === key);
    if (k === undefined) return false;
    this.kind = k.id;
    this.idle = false;
    this.resizing = false;
    this.anchor = null;
    this.end = null;
    return true;
  }

  /** The highlighted season row of the selected farm plot: the current season when the plot is first shown. */
  farmRow(ctx: PanelContext): number {
    if (this.farmFor !== this.selected) {
      this.farmFor = this.selected;
      this.farmSeason = ctx.readers.calendar.season;
      for (const menu of this.farmMenus) menu.open = false;
    }
    return this.farmSeason;
  }

  /** The seeds of a crop in stock. */
  seedsOf(ctx: PanelContext, plant: PlantRow): number {
    if (!ctx.readers.has('13')) return 0;
    const stock = ctx.readers.of<ItemsReader>('13');
    return stock.countMatching({ type: ctx.registry.table<{ id: string }>('items').index('seed'), materialId: ctx.registry.table<{ id: string }>('materials').index(plant.id) });
  }

  /**
   * A season row's crop list (`panels.md` § Zones): `none`, then every crop the plot's light allows,
   * A to Z. A crop that cannot grow on the plot in that season is dim, with why after it in the bad
   * colour ({@link farmUnfit}) and no seed note; the rest say `(no seeds)` when none are in stock.
   */
  farmOptions(ctx: PanelContext, season: number = this.farmRow(ctx)): DropdownOption[] {
    const plants = ctx.readers.has('07') ? ctx.readers.of<PlantsReader>('07') : null;
    const kind = plants?.plotKind(this.selected);
    if (kind === undefined || kind === 'none' || kind === 'mixed') return [];
    const zone = buildings(ctx)?.zone(this.selected);
    const plot = zone === undefined ? null : farmPlotFacts(ctx, zone);
    // 07 § Player-facing behavior: a cave plot's list says first what its crops are.
    const header: DropdownOption[] = kind === 'surface' ? [] : [{ id: '', label: ctx.strings.get('ui.zone.farm_cave_header'), dim: true }];
    return [{ id: '0', label: ctx.strings.get('ui.zone.farm_none') }, ...header, ...this.underLamps(ctx, zone, kind), ...ctx.registry.table<PlantRow>('plants').rows
      .filter((p) => (p.kind === 'crop' || p.kind === 'cave_crop') && lightMatches(p, kind))
      .map((p): DropdownOption => {
        const why = plot === null ? null : farmUnfit(ctx, plot, p, season);
        if (why !== null) return { id: p.id, label: p.name, detail: why, dim: true, detailBad: true };
        // Under it, dim, its days to ripen sown in this season here and what it is for: "20 days · food".
        const note = ctx.strings.get('ui.zone.farm_crop_detail', { days: cropDays(p, season, plot?.covered === true || kind !== 'surface', seasonGrowthOf(ctx.readers)), use: cropUses(ctx.strings, p) });
        const label = this.seedsOf(ctx, p) === 0 ? ctx.strings.get('ui.zone.farm_no_seeds', { name: p.name }) : p.name;
        // A crop the season's midday heat stops is chosen as any other, with the warning after its name.
        const warm = plot === null ? null : farmWarm(ctx, plot, p, season);
        return { id: p.id, label, note, noteDim: true, ...(warm === null ? {} : { detail: warm, detailBad: true }) };
      })];
  }

  /**
   * A cave plot that could grow a crop of the lamps (glowcap) but for its dark tiles says so in that crop's place, and how many
   * of its tiles lie under a lamp: only on a plot a lamp reaches, or with such seeds in stock. It cannot be chosen.
   */
  private underLamps(ctx: PanelContext, zone: ZoneView | undefined, kind: string): DropdownOption[] {
    if (kind !== 'cave' || zone === undefined) return [];
    const under = tilesUnderLamps(ctx, zone);
    return ctx.registry.table<PlantRow>('plants').rows
      .filter((p) => p.light === 'glow' && p.kind === 'cave_crop' && (under > 0 || this.seedsOf(ctx, p) > 0))
      .map((p) => ({ id: '', label: p.name, detail: ctx.strings.get('ui.zone.farm_why_lamps', { n: under, m: zone.tiles.length }), dim: true, detailBad: true }));
  }

  /**
   * The farm plot inspector's keys (`panels.md` § Zones): `↑` `↓` move over the four season rows,
   * `Enter` opens the row's crop list (where `↑` `↓` `Enter` choose and `Esc` closes it), and
   * `Shift+A` gives the row's crop to every season in which it can grow.
   */
  farmKey(ctx: PanelContext, key: KeyPress): boolean {
    const zone = buildings(ctx)?.zone(this.selected);
    if (zone?.type !== 'farm_plot' || this.drawing(key)) return false;
    const season = this.farmRow(ctx);
    const menu = this.farmMenus[season] as DropdownState;
    if (menu.open) {
      const result = dropdownKey(menu, this.farmOptions(ctx, season), key);
      if (result === null) return false;
      if (result === '') return true;
      if (result !== 'handled') ctx.submit({ type: 'SetPlotCrop', zoneId: this.selected, season, speciesId: result === '0' ? 0 : result });
      return true;
    }
    if (key.ctrl || key.alt || key.meta) return false;
    const up = key.key === '↑' || key.key === 'ArrowUp';
    const down = key.key === '↓' || key.key === 'ArrowDown';
    if ((up || down) && !key.shift) { this.farmSeason = Math.max(0, Math.min(3, season + (up ? -1 : 1))); return true; }
    if (key.key === 'Enter' && !key.shift) {
      const options = this.farmOptions(ctx, season);
      const plant = this.cropOf(ctx, season);
      menu.open = true;
      menu.highlighted = Math.max(0, options.findIndex((o) => o.id === (plant?.id ?? '0')));
      return true;
    }
    if (accel(ctx, key) === 'a') { this.farmAllSeasons(ctx, season); return true; }
    if (accel(ctx, key) === 'w') { this.farmFertilize(ctx); return true; }
    return false;
  }

  /** `[w]`: `07` § Fertilizer, the plot's `fertilize` setting on or off (`SetZoneSetting`). */
  farmFertilize(ctx: PanelContext): void {
    const on = ctx.readers.has('07') && ctx.readers.of<PlantsReader>('07').plotFertilize(this.selected);
    ctx.submit({ type: 'SetZoneSetting', zoneId: this.selected, key: 'fertilize', value: !on });
  }

  /** The crop set for a season of the selected plot, if any. */
  private cropOf(ctx: PanelContext, season: number): PlantRow | undefined {
    const id = ctx.readers.of<PlantsReader>('07').plotSettings(this.selected)[season] ?? 0;
    return id === 0 ? undefined : ctx.registry.table<PlantRow>('plants').byIndex(id);
  }

  /** `Shift+A`: the crop of a season, for every season in which that crop can grow. */
  farmAllSeasons(ctx: PanelContext, season: number): void {
    const plant = this.cropOf(ctx, season);
    const zone = buildings(ctx)?.zone(this.selected);
    const covered = zone !== undefined && allSkylit(ctx.readers.map, zone.tiles);
    for (let target = 0; target < 4; target += 1) {
      if (target === season || (plant !== undefined && !seasonAllows(plant, plant.kind === 'cave_crop' || covered, target))) continue;
      ctx.submit({ type: 'SetPlotCrop', zoneId: this.selected, season: target, speciesId: plant === undefined ? 0 : plant.id });
    }
  }

  categories(): TreeNode[] {
    return this.stockpile.categories();
  }

  /** Whether a tile may join a new zone of the tool's type: it qualifies and no other zone holds it. */
  tileOk(ctx: PanelContext, type: string, i: TileIndex, except: EntityId = 0): boolean {
    const b = buildings(ctx);
    return b !== null && zoneTileFree(b, type, i, except);
  }

  /**
   * The crop light a farm plot drawn from `a` to `b` keeps (14 § Zones: a plot is all lit or all
   * dark): that of the tile that may join it nearest the drag's first corner `a` (fewest steps along
   * rows and columns, then the first in reading order). Null for any other kind, or when no tile may join.
   */
  plotLight(ctx: PanelContext, type: string, a: TilePoint, b: TilePoint, except: EntityId = 0): boolean | null {
    const bl = buildings(ctx);
    if (type !== FARM_PLOT || bl === null) return null;
    const map = ctx.readers.map;
    let best = -1;
    let bestSteps = Infinity;
    for (const i of rectTiles(map, a, b)) {
      const steps = Math.abs((i % map.w) - a.x) + Math.abs((Math.floor(i / map.w) % map.h) - a.y);
      if (steps >= bestSteps || !this.tileOk(ctx, type, i, except)) continue;
      best = i;
      bestSteps = steps;
    }
    return best < 0 ? null : bl.cropLitAt(best);
  }

  /** Which tiles of the rectangle `a`–`b` join the zone: those `tileOk` takes that, in a farm plot, share its light. */
  rectOk(ctx: PanelContext, type: string, a: TilePoint, b: TilePoint, except: EntityId = 0): (i: TileIndex) => boolean {
    const light = this.plotLight(ctx, type, a, b, except);
    const bl = buildings(ctx);
    return (i) => this.tileOk(ctx, type, i, except) && (light === null || bl?.cropLitAt(i) === light);
  }

  /** The command a finished rectangle submits (none when no tile qualifies). */
  commands(ctx: PanelContext, a: TilePoint, b: TilePoint): Command[] {
    const rect = rectTiles(ctx.readers.map, a, b);
    const bl = buildings(ctx);
    if (this.resizing) {
      const zone = bl?.zone(this.selected);
      if (zone === undefined) return [];
      const tiles = rect.filter(this.rectOk(ctx, zone.type, a, b, this.selected));
      this.resizing = false;
      return tiles.length === 0 ? [] : [{ type: 'ResizeZone', zoneId: this.selected, tiles }];
    }
    if (this.kind === null) return [];
    const type = this.kind;
    const tiles = rect.filter(this.rectOk(ctx, type, a, b));
    return tiles.length === 0 ? [] : [{ type: 'CreateZone', zoneType: type, tiles }];
  }

  /** With no type chosen, a click on a zoned tile selects that zone. */
  select(ctx: PanelContext, i: TileIndex): boolean {
    const id = buildings(ctx)?.zoneAt(i) ?? 0;
    if (id === 0) return false;
    this.selectZone(id);
    return true;
  }

  /** Show a zone's settings: its inspector starts afresh for another zone. */
  selectZone(id: EntityId): void {
    if (id !== this.selected) { this.ownerOpen = false; this.stockpile.reset(); }
    this.selected = id;
    this.listFocus = -1;
  }

  /** The stockpile's current filter (13's `Stockpile` component). */
  filterOf(ctx: PanelContext): StockpileFilter | null {
    return items(ctx)?.stockpile(this.selected)?.filter ?? null;
  }

  /** `p`: the next preset. */
  nextPreset(ctx: PanelContext): Command | null {
    const zone = buildings(ctx)?.zone(this.selected);
    if (zone?.type !== 'stockpile') return null;
    const current = this.presetOf(ctx);
    const at = current === null ? -1 : PRESET_ORDER.indexOf(current);
    const next = PRESET_ORDER[(at + 1) % PRESET_ORDER.length] as string;
    return { type: 'SetStockpileFilter', zoneId: this.selected, filter: next };
  }

  /** The preset the filter equals, or null ("custom"). */
  presetOf(ctx: PanelContext): string | null {
    const f = this.filterOf(ctx);
    if (f === null) return null;
    return stockpilePreset(f);
  }

  /** Toggle a category node of the selected stockpile's filter (tri-state semantics). */
  toggleCategory(ctx: PanelContext, node: string): Command | null {
    const f = this.filterOf(ctx);
    if (f === null) return null;
    const categories = toggleNode(this.categories(), f.categories, node);
    return { type: 'SetStockpileFilter', zoneId: this.selected, filter: { ...f, categories } };
  }
}

/** 13 § The compost heap: the items lying on a heap that will turn to compost. */
function compostWaiting(ctx: PanelContext, zone: ZoneView): number {
  if (!ctx.readers.has('13')) return 0;
  const items = ctx.readers.of<ItemsReader>('13');
  let n = 0;
  for (const tile of zone.tiles) {
    for (const id of items.at(tile)) {
      const cat = items.itemCategory(id);
      if (cat.startsWith('refuse/rotten') || cat.startsWith('farm/dung')) n += 1;
    }
  }
  return n;
}

/** "Farm plot #3": the zone's number among the zones of its type (14 § Names and numbers). */
function zoneName(ctx: PanelContext, zone: ZoneView): string {
  const b = buildings(ctx);
  const n = b === null ? 0 : zoneNumber(b, zone.id);
  return `${ctx.strings.get(`ui.zone.type.${zone.type}`)} #${n}`;
}

/** The fortress's zones as the menu lists them: by kind in the menu's order, each kind by its number. */
export function zoneList(ctx: PanelContext): EntityId[] {
  const b = buildings(ctx);
  return b === null ? [] : ZONE_KINDS.flatMap((kind) => zonesByNumber(b, b.zonesOfType(kind.id)));
}

/** A zone's name as the menu lists it, and as its filter matches it: "Hearth hall #1", a stockpile's preset name. */
export function zoneListName(ctx: PanelContext, id: EntityId): string {
  const env = { readers: ctx.readers, strings: ctx.strings };
  return buildings(ctx)?.zone(id)?.type === 'stockpile' ? stockpileName(env, id) : zoneTitle(env, id);
}

/** Whose bedroom a zone is, as the menu's filter matches it: the names of those who sleep there, and "Thane" for the Thane's. */
function sleepers(ctx: PanelContext, id: EntityId): string[] {
  const b = buildings(ctx);
  if (b?.zone(id)?.type !== 'bedroom') return [];
  const thane = ctx.readers.has('10') ? ctx.readers.of<DwarvesReader>('10').holder('thane') : 0;
  return dwarvesOf(ctx).filter((d) => b.bedroomOf(d) === id)
    .map((d) => `${ctx.readers.entities.get(d, C.Creature)?.name ?? ''}${d === thane ? ` ${ctx.strings.get('ui.title.thane')}` : ''}`);
}

/**
 * The menu (T-680): the kinds of zone to make, each with its letter, then the fortress's zones, a
 * row each with its size; a click on a row, or `Tab` to it and `Enter`, opens its settings.
 */
function drawZoneMenu(s: Surface, rect: Rect, tool: ZoneTool, ctx: PanelContext, onOpen: (id: EntityId) => void): void {
  const t = s.theme;
  const strings = ctx.strings;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const bottom = rect.row + rect.rows;
  let row = rect.row;
  const colW = Math.floor(width / 2);
  for (let k = 0; k < ZONE_KINDS.length; k += 2) {
    for (let j = 0; j < 2; j += 1) {
      const kind = ZONE_KINDS[k + j];
      if (kind === undefined) continue;
      const at = col + j * colW;
      const n = label(s, at, row, `${acceleratorLabel(kind.key, ZONE_TYPE_SHIFT)} ${strings.get(`ui.zone.short.${kind.id}`)}`, { width: colW - 1 });
      if (tool.kind === kind.id) s.invert({ col: at, row, cols: n, rows: 1 });
      s.hit({ col: at, row, cols: n, rows: 1 }, () => void tool.choose(kind.key));
      // Graphics mode: the zone type's picture in the blank cell before its caption.
      cellIcon(s, at - 1, row, `icon:zone/${kind.id}`);
    }
    row += 1;
  }
  const drawing = tool.kind !== null;
  label(s, col, row, strings.get(drawing ? 'ui.zone.help1' : 'ui.zone.menu_help1'), { fg: t.dim, width });
  label(s, col, row + 1, strings.get(drawing ? 'ui.zone.help2' : 'ui.zone.menu_help2'), { fg: t.dim, width });
  row += 2;
  tool.listRect = null;
  // The rooms ordered and not cut yet are no zones: the bedroom tool lists them.
  const planned = buildings(ctx)?.roomPlans().length ?? 0;
  if (planned > 0 && row < bottom) {
    label(s, col, row, strings.get('ui.room.menu', { n: planned }), { width });
    s.hit({ col, row: row++, cols: width, rows: 1 }, () => void tool.choose('b'));
  }
  if (row >= bottom) return;
  const all = zoneList(ctx).length;
  const list = tool.list(ctx);
  separator(s, col, row, width, strings.get('ui.zone.list', { n: all }));
  row += 1;
  if (all === 0) {
    if (row < bottom) label(s, col, row, strings.get('ui.zone.list_none'), { fg: t.dim, width });
    return;
  }
  // `/` filters the list by name (panels.md § Zones): "hearth" finds the hearth hall among seventy zones.
  if (row < bottom) drawPanelFilter(s, col, row, width, tool.filter, ctx);
  row += 1;
  if (list.length === 0) {
    if (row < bottom) label(s, col, row, strings.get('ui.zone.list_no_match'), { fg: t.dim, width });
    return;
  }
  // The last row says how to reach a zone by keyboard; the rows above it scroll to keep the focus in view.
  const rows = Math.max(1, bottom - row - 1);
  if (tool.listFocus >= list.length) tool.listFocus = list.length - 1;
  if (tool.listFocus >= 0) {
    if (tool.listFocus < tool.listScroll) tool.listScroll = tool.listFocus;
    if (tool.listFocus >= tool.listScroll + rows) tool.listScroll = tool.listFocus - rows + 1;
  }
  tool.listScroll = Math.max(0, Math.min(tool.listScroll, list.length - rows));
  tool.listRect = { col: rect.col, row, cols: rect.cols, rows };
  const b = buildings(ctx);
  for (let k = tool.listScroll; k < list.length && k < tool.listScroll + rows; k += 1) {
    const id = list[k] as EntityId;
    const zone = b?.zone(id);
    const size = strings.get('ui.zone.list_size', { n: zone?.tiles.length ?? 0 });
    const sizeCols = drawnCols(s, size);
    const name = zoneListName(ctx, id);
    label(s, col, row, name, { width: Math.max(1, width - sizeCols - 1) });
    label(s, col + width - sizeCols, row, size, { fg: t.dim, width: sizeCols });
    if (k === tool.listFocus) s.invert({ col, row, cols: width, rows: 1 });
    s.hit({ col, row, cols: width, rows: 1 }, () => onOpen(id));
    rowMark(s, { col, row, cols: width, rows: 1 }, k === tool.listFocus);
    if (zone !== undefined) cellIcon(s, col - 1, row, `icon:zone/${zone.type}`);
    row += 1;
  }
  if (row < bottom) label(s, col, bottom - 1, strings.get('ui.zone.list_keys'), { fg: t.dim, width });
}

/** The most rows a carving's sentence takes over a zone's settings. */
const CARVING_LINES = 4;

/**
 * The panel body (the title row is the sidebar's): the menu, or a selected zone's inspector in its
 * place (T-680). `onOpen` opens a zone of the menu's list; by default it selects the zone.
 */
export function drawZonesPanel(s: Surface, rect: Rect, tool: ZoneTool, ctx: PanelContext, onRemove?: () => void, onOpen?: (id: EntityId) => void, rooms?: RoomActions): void {
  const strings = ctx.strings;
  let row = rect.row;
  if (tool.planning && rooms !== undefined) { drawRoomPanel(s, rect, tool.rooms, ctx, rooms); return; }
  if (tool.ownerOpen) { drawBuildingLines(s, rect, tool.ownerLines(ctx), tool.ownerPick); return; }
  if (!tool.inspects(ctx)) { drawZoneMenu(s, rect, tool, ctx, onOpen ?? ((id) => tool.selectZone(id))); return; }
  const text = `${acceleratorLabel('y', ctx.shiftLetters)} ${strings.get('ui.zone.types_action')}`;
  label(s, rect.col + 1, row, text, { width: rect.cols - 2 });
  s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => tool.menu());
  row += 1;
  const b = buildings(ctx);
  const zone = b?.zone(tool.selected);
  if (b === null || zone === undefined) return;
  // The rule names the zone and its size: a name too long for it is cut, never the size.
  const size = strings.get('ui.zone.selected', { name: '', n: zone.tiles.length });
  separator(s, rect.col + 1, row, rect.cols - 2, strings.get('ui.zone.selected', { name: cutText(zoneName(ctx, zone), rect.cols - 7 - Array.from(size).length), n: zone.tiles.length }));
  cellIcon(s, rect.col, row, `icon:zone/${zone.type}`);
  row += 1;
  // 24 § Inspection, What a carving shows: the click that opened the zone was on it.
  const carved = tool.byClick && tool.clicked !== null && zone.tiles.includes(tool.clicked) ? carvingAt(ctx.readers, ctx.registry, strings, tool.clicked) : '';
  if (carved !== '') for (const line of wrapText(carved, rect.cols - 2, CARVING_LINES)) {
    label(s, rect.col + 1, row, line, { fg: s.theme.value, width: rect.cols - 2, keys: false });
    row += 1;
  }
  const bottom = rect.row + rect.rows - 1;
  // 18 § Siege breakers, A hall in soil: said of a room only where the peril brings sappers.
  const sappers = sappersFrom(ctx.readers);
  if (row < bottom && sappers !== null && whileWorldStands(ctx, `zone-in-soil:${zone.id}`, () => zoneInSoil(ctx.readers, ctx.registry, zone.tiles))) {
    row += wrapLabel(s, rect.col + 1, row, seasonsUntil(ctx.readers, sappers) > 0 ? strings.get('ui.zone.in_soil_from', { when: shortSchedule(strings, sappers) }) : strings.get('ui.zone.in_soil'), { width: rect.cols - 2, indent: 2, fg: s.theme.alert, maxRows: bottom - row });
  }
  if (zone.type === 'stockpile') {
    tool.settingsOf(0, null);
    drawStockpileEditor(s, { col: rect.col, row, cols: rect.cols, rows: bottom - row }, tool.stockpile, ctx, zone.id, zone.tiles.length);
    row = bottom;
  } else {
    // The settings take the rows down to the action row and scroll as a whole when they do not fit,
    // so the panel lays itself out in the rows it is given (24 § Fortress screen layout).
    const area = { col: rect.col, row, cols: rect.cols, rows: bottom - row };
    tool.settingsOf(zone.id, area.rows > 0 ? area : null);
    scrolledBody(s, area, tool.settingsView, (on, all) => drawZoneSettings(on, all, tool, ctx, zone, rooms));
    row += Math.max(0, Math.min(area.rows, tool.settingsView.lines));
  }
  if (row <= bottom) {
    const text = strings.get(zone.type === 'stockpile' ? 'ui.zone.stockpile_actions' : 'ui.zone.actions');
    label(s, rect.col + 1, bottom, text, { width: rect.cols - 2 });
    // Keyboard and mouse reach the same actions (24 § Input model): the accelerators are clickable.
    accelerator(s, rect.col + 1, bottom, rect.cols - 2, text, zone.type === 'stockpile' ? 'Del' : 'x', () => onRemove?.());
    accelerator(s, rect.col + 1, bottom, rect.cols - 2, text, 'e', () => { tool.resizing = true; });
  }
}

/**
 * A zone's settings other than a stockpile's, drawn from `rect`'s top (its first column the blank
 * cell for pictures); returns the row after the last.
 */
function drawZoneSettings(s: Surface, rect: Rect, tool: ZoneTool, ctx: PanelContext, zone: ZoneView, rooms?: RoomActions): number {
  const t = s.theme;
  const strings = ctx.strings;
  let row = rect.row;
  const bottom = rect.row + rect.rows - 1;
  if (zone.type === 'farm_plot') row = drawFarmSettings(s, { col: rect.col, row, cols: rect.cols, rows: bottom - row }, tool, ctx, zone);
  else if (zone.type === 'pasture') {
    // 08 § Pastures and feeding: the verdict first, so the sidebar never cuts it; then what it rests on.
    const feed = pastureFeed(ctx.readers, zone.id);
    if (feed !== null) {
      label(s, rect.col + 1, row, feedsText(strings, feed), { fg: overGrazed(feed) ? t.alert : t.value, width: rect.cols - 2 });
      row += 1;
      for (const line of wrapText(feedDetailText(strings, feed), rect.cols - 2, 2)) {
        if (row < bottom) label(s, rect.col + 1, row, line, { fg: t.dim, width: rect.cols - 2 });
        row += 1;
      }
      // How long its grass lasts at the grazers on it.
      const outlook = grassOutlook(ctx.readers, zone.id, feed);
      if (outlook !== null) {
        const fg = outlook.days === null ? t.good : outlook.days < PASTURE_BARE_WARN_DAYS ? t.alert : t.dim;
        for (const line of wrapText(grassOutlookText(strings, outlook), rect.cols - 2, 2)) {
          if (row < bottom) label(s, rect.col + 1, row, line, { fg, width: rect.cols - 2 });
          row += 1;
        }
      }
      // 08 § Pastures and feeding, *Resting*: grazed out, its grazers stay out until its grass is back to the mark;
      // with no hearth hall yet they go out only once starving (*Breaking out*).
      const rest = feed.grazers > 0 && ctx.readers.has('08') ? ctx.readers.of<AnimalsReader>('08').pastureRest(zone.id) : null;
      if (rest !== null && rest.resting) {
        const hall = ctx.readers.has('14') && ctx.readers.of<BuildingsReader>('14').hearthHallTiles().length > 0;
        for (const line of wrapText(strings.get(hall ? 'ui.zone.pasture.resting' : 'ui.zone.pasture.resting_no_hall', { mark: rest.mark }), rect.cols - 2, 3)) {
          if (row < bottom) label(s, rect.col + 1, row, line, { fg: t.value, width: rect.cols - 2 });
          row += 1;
        }
      }
      // 08 § Breeding: no grazer is conceived while the grazers fill every pasture; it says so here too.
      const stopped = breedingStoppedText(strings, pasturesFeed(ctx.readers));
      if (stopped !== null) {
        for (const line of wrapText(stopped, rect.cols - 2, 3)) {
          if (row < bottom) label(s, rect.col + 1, row, line, { fg: t.alert, width: rect.cols - 2 });
          row += 1;
        }
      }
      if (feed.animals === 0 && row < bottom) {
        label(s, rect.col + 1, row, strings.get('ui.zone.pasture.put_here'), { fg: t.dim, width: rect.cols - 2 });
        row += 1;
      }
      // `[m]`: every tame grazer here, with what the pasture would then feed (T-1345).
      const moved = moveAllFeed(ctx, zone.id);
      if (moved !== null && row < bottom) {
        button(s, rect.col + 1, row, acceleratorLabel('m', ctx.shiftLetters).slice(1, -1), strings.get('ui.zone.pasture.move_all'), () => moveAllGrazers(ctx, zone.id));
        row += 1;
        if (row < bottom) label(s, rect.col + 3, row, strings.get('ui.zone.pasture.move_all_then', { feeds: feedsText(strings, moved) }), { fg: overGrazed(moved) ? t.alert : t.dim, width: rect.cols - 4 });
        row += 1;
      }
    }
  } else if (zone.type === 'hospital') {
    row = drawHospitalSettings(s, { col: rect.col, row, cols: rect.cols, rows: bottom - row }, tool, ctx, zone);
  } else if (zone.type === 'tomb') {
    row = drawTombSettings(s, { col: rect.col, row, cols: rect.cols, rows: bottom - row }, tool, ctx, zone);
  } else if (zone.type === 'sanctum') {
    row = drawSanctumSettings(s, { col: rect.col, row, cols: rect.cols, rows: bottom - row }, tool, ctx, zone);
  } else if (zone.type === 'fishing') {
    row = drawFishingSettings(s, { col: rect.col, row, cols: rect.cols, rows: bottom - row }, ctx, zone);
  } else if (zone.type === 'compost') {
    // 13 § The compost heap: what lies on it waiting to turn.
    if (row <= bottom) label(s, rect.col + 1, row, strings.get('ui.zone.compost_turning', { n: compostWaiting(ctx, zone) }), { fg: t.value, width: rect.cols - 2 });
    row += 1;
  } else {
    row = drawRoomSettings(s, { col: rect.col, row, cols: rect.cols, rows: bottom - row }, tool, ctx, zone, rooms);
  }
  return row;
}

function drawFarmSettings(s: Surface, rect: Rect, tool: ZoneTool, ctx: PanelContext, zone: ZoneView): number {
  const plants = ctx.readers.has('07') ? ctx.readers.of<PlantsReader>('07') : null;
  if (plants === null) return rect.row;
  const settings = plants.plotSettings(zone.id);
  const highlighted = tool.farmRow(ctx);
  const t = s.theme;
  let row = rect.row;
  for (let season = 0; season < 4; season += 1) {
    if (row >= rect.row + rect.rows) break;
    // Each row's list marks the crops that cannot grow in its own season.
    const options = tool.farmOptions(ctx, season);
    const id = settings[season] ?? 0;
    const plant = id === 0 ? undefined : ctx.registry.table<PlantRow>('plants').byIndex(id);
    const here = season === highlighted;
    if (here) s.text(rect.col, row, '►', t.value);
    label(s, rect.col + 1, row, seasonName(ctx.strings, SEASON_NAMES[season] ?? ''), { width: 8, ...(here ? { fg: t.value } : {}) });
    const menu = tool.farmMenus[season] as DropdownState;
    const used = dropdown(s, rect.col + 9, row, 18, plant?.name ?? 'none', options, menu,
      (choice) => { if (choice === '') return; menu.open = false; ctx.submit({ type: 'SetPlotCrop', zoneId: zone.id, season, speciesId: choice === '0' ? 0 : choice }); },
      () => { for (const m of tool.farmMenus) m.open = false; menu.open = true; menu.highlighted = Math.max(0, options.findIndex((o) => o.id === (plant?.id ?? '0'))); tool.farmSeason = season; },
      Math.max(18, rect.cols - 10));
    if (plant !== undefined) {
      const seed = tool.seedsOf(ctx, plant);
      // The seeds in stock, after the crop and clear of its field: a count only, its meaning in the tooltip.
      const n = label(s, rect.col + 28, row, ctx.strings.get('ui.zone.farm_seeds', { n: seed }), { fg: seed === 0 ? t.bad : t.value, width: Math.max(1, rect.cols - 29) });
      s.tooltip({ col: rect.col + 28, row, cols: n, rows: 1 }, ctx.strings.get('ui.zone.farm_seeds_tip', { n: seed }));
    }
    row += used;
  }
  const cropIds = plants.crops().filter((id) => plants.cropInfo(id)?.plotZoneId === zone.id);
  // 07 § Growth: the last stage grows too; a crop is ripe once it is run out, as its picture and the harvest have it.
  const ready = cropIds.filter((id) => plants.cropReady(plants.cropInfo(id)?.tile ?? -1)).length;
  if (row < rect.row + rect.rows) {
    // `07` § Farm plots: a tile without a crop that cannot be sown is counted apart, with why.
    const cropTiles = new Set(cropIds.map((id) => plants.cropInfo(id)?.tile ?? -1));
    const blocked = { water: 0, built: 0, soil: 0, ash: 0 };
    // `07` § Ash: nothing but wyrmtongue is sown on a tile a fire left ash on.
    const sown = ctx.registry.table<PlantRow>('plants').byIndex(settings[ctx.readers.calendar.season] ?? 0);
    const waitsForAsh = sown !== undefined && sown.tags?.includes('ash') !== true;
    for (const tile of zone.tiles) {
      if (cropTiles.has(tile)) continue;
      const why = plants.unplantableReason(tile);
      if (why !== null) blocked[why] += 1;
      else if (waitsForAsh && (ctx.readers.map.flagsAt(tile) & TileFlag.Ash) !== 0) blocked.ash += 1;
    }
    const unplantable = blocked.water + blocked.built + blocked.soil + blocked.ash;
    const crops = ctx.strings.get('ui.zone.farm_crops', { growing: cropIds.length - ready, ripe: ready, empty: Math.max(0, zone.tiles.length - cropIds.length - unplantable) })
      + (blocked.water > 0 ? ctx.strings.get('ui.zone.farm_unplantable_water', { n: blocked.water, depth: CROP_DROWN_LEVEL }) : '')
      + (blocked.built > 0 ? ctx.strings.get('ui.zone.farm_unplantable_built', { n: blocked.built }) : '')
      + (blocked.soil > 0 ? ctx.strings.get('ui.zone.farm_unplantable_soil', { n: blocked.soil }) : '')
      + (blocked.ash > 0 ? ctx.strings.get('ui.zone.farm_unplantable_ash', { n: blocked.ash, days: ASH_DURATION_DAYS }) : '');
    row += wrapLabel(s, rect.col + 1, row, crops, { width: rect.cols - 2, indent: 2, maxRows: Math.max(1, rect.row + rect.rows - row) });
  } else row += 1;
  // A dark plot that lamps light only in part offers no glowcap: say what it takes (07 § Farm plots).
  const under = plants.plotKind(zone.id) === 'cave' ? tilesUnderLamps(ctx, zone) : 0;
  if (under > 0 && row < rect.row + rect.rows) row += wrapLabel(s, rect.col + 1, row, ctx.strings.get('ui.zone.farm_half_lit', { n: under, m: zone.tiles.length }), { width: rect.cols - 2, indent: 2, fg: t.alert, maxRows: Math.max(1, rect.row + rect.rows - row) });
  // An empty plot nobody sows says why (T-1790).
  const wait = plotWaits(ctx, zone.id)[0];
  if (wait !== undefined && row < rect.row + rect.rows) row += wrapLabel(s, rect.col + 1, row, ctx.strings.get('ui.zone.farm_waits', { n: wait.n, days: wait.days, why: wait.why }), { width: rect.cols - 2, indent: 2, fg: t.alert, maxRows: Math.max(1, rect.row + rect.rows - row) });
  // When the plot's main crop ripens: "10 barley growing, ripe about Summer 6".
  const ripen = ripenLine(ctx, plants, zone, cropIds);
  if (ripen !== null && row < rect.row + rect.rows) row += wrapLabel(s, rect.col + 1, row, ripen, { width: rect.cols - 2, indent: 2, fg: t.dim, maxRows: Math.max(1, rect.row + rect.rows - row) });
  // `07` § Fertilizer: the plot's setting and the fertilizer in stock; a click turns it on or off.
  if (row < rect.row + rect.rows) {
    const on = plants.plotFertilize(zone.id);
    const items = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
    const stock = items?.countMatching({ tag: 'fertilizer' }) ?? 0;
    // What no dwarf can walk to is counted apart (T-1790): bats foul a cavern nobody has opened.
    const near = stock === 0 ? 0 : items?.countReachable({ tag: 'fertilizer' }, zone.tiles[0] ?? -1) ?? 0;
    const beyond = Math.max(0, (items?.countAvailable({ tag: 'fertilizer' }) ?? 0) - near);
    const key = `ui.zone.farm_fertilize_${on ? 'on' : 'off'}${beyond > 0 ? '_beyond' : ''}`;
    const n = label(s, rect.col + 1, row, ctx.strings.get(key, beyond > 0 ? { n: near, beyond } : { n: stock }), { fg: on ? t.value : t.dim, width: rect.cols - 2 });
    s.hit({ col: rect.col + 1, row, cols: n, rows: 1 }, () => tool.farmFertilize(ctx));
  }
  row += 1;
  // What fertilizer does and costs (07 § Fertilizer).
  if (row < rect.row + rect.rows) row += wrapLabel(s, rect.col + 1, row, ctx.strings.get('ui.zone.farm_fertilize_does', { bonus: FERTILIZER_YIELD_BONUS }), { width: rect.cols - 2, indent: 2, fg: t.dim, maxRows: Math.max(1, rect.row + rect.rows - row) });
  // 07 § Seeds: where seeds come from.
  if (row < rect.row + rect.rows) row += wrapLabel(s, rect.col + 1, row, ctx.strings.get('ui.zone.farm_seed_sources', { percent: Math.round(SEED_EXTRA_PERMILLE / 10) }), { width: rect.cols - 2, indent: 2, fg: t.dim, maxRows: Math.max(1, rect.row + rect.rows - row) });
  row = drawFarmCold(s, { col: rect.col, row, cols: rect.cols, rows: rect.row + rect.rows - row }, ctx, zone, plants);
  row = drawFarmLate(s, { col: rect.col, row, cols: rect.cols, rows: rect.row + rect.rows - row }, ctx, zone, plants);
  for (const key of ['ui.zone.farm_keys1', 'ui.zone.farm_keys2', 'ui.zone.farm_keys3']) {
    if (row >= rect.row + rect.rows) break;
    const text = ctx.strings.get(key);
    label(s, rect.col + 1, row, text, { fg: t.dim, width: rect.cols - 2 });
    accelerator(s, rect.col + 1, row, rect.cols - 2, text, 'a', () => tool.farmAllSeasons(ctx, tool.farmRow(ctx)));
    accelerator(s, rect.col + 1, row, rect.cols - 2, text, 'w', () => tool.farmFertilize(ctx));
    row += 1;
  }
  return row;
}

/** How many of a plot's tiles lie under a glowstone lamp, or beside a caged glowing beast, as the plot's kind counts them (07 § Farm plots). */
function tilesUnderLamps(ctx: PanelContext, zone: ZoneView): number {
  const reader = buildings(ctx);
  return reader === null ? 0 : zone.tiles.filter((tile) => reader.lampCoveredAt(tile) || reader.beetleLitAt(tile)).length;
}

/**
 * A farm plot's temperature over a clear day of one season, °C (05's `seasonTempRangeAt`, so the
 * same at 4 am and at noon): its coldest tile at the coldest hour, its warmest tile at the warmest
 * hour, and the day's mean on its coolest tile (the middle of that tile's range: 06's day curve
 * averages zero).
 */
interface PlotSeasonTemps {
  readonly minC: number;
  readonly maxC: number;
  readonly meanC: number;
}

/** What the crop list's reasons read of a farm plot: its kind and light, its temperature over a day of each season, whether it is all ash. */
interface FarmPlotFacts {
  /** Every tile under a skylight: the plot keeps no seasons (07 § Under a skylight). */
  readonly covered: boolean;
  /** A surface plot not under glass: its crops must ripen before their seasons end. */
  readonly seasonal: boolean;
  /** Spring … winter ({@link PlotSeasonTemps}); empty with no temperature reader or no tile. */
  readonly temps: readonly PlotSeasonTemps[];
  /** Every tile is an ash tile (07 § Ash). */
  readonly allAsh: boolean;
}

function farmPlotFacts(ctx: PanelContext, zone: ZoneView): FarmPlotFacts {
  const map = ctx.readers.map;
  const covered = allSkylit(map, zone.tiles);
  const plants = ctx.readers.of<PlantsReader>('07');
  const seasonal = plants.plotKind(zone.id) === 'surface' && !covered;
  const temps: PlotSeasonTemps[] = [];
  if (ctx.readers.has('05') && zone.tiles.length > 0) {
    const materials = ctx.readers.of<MaterialsReader>('05');
    for (let season = 0; season < 4; season += 1) {
      let minC = Infinity;
      let maxC = -Infinity;
      let meanC = Infinity;
      for (const tile of zone.tiles) {
        const [low, high] = materials.seasonTempRangeAt(tile, season);
        minC = Math.min(minC, low);
        maxC = Math.max(maxC, high);
        meanC = Math.min(meanC, (low + high) / 2);
      }
      temps.push({ minC, maxC, meanC });
    }
  }
  const materials = ctx.registry.table<{ id: string }>('materials');
  const ashSoil = materials.has(ASH_SOIL) ? materials.index(ASH_SOIL) : -1;
  // 07 § Ash: an ash tile has the `ash` flag or is a floor of ash soil, as `SetPlotCrop` reads it.
  const ashTile = (tile: TileIndex): boolean => (map.flagsAt(tile) & TileFlag.Ash) !== 0 || (ashSoil > 0 && map.kindAt(tile) === TileKind.Floor && map.materialAt(tile) === ashSoil);
  const allAsh = zone.tiles.length > 0 && zone.tiles.every(ashTile);
  return { covered, seasonal, temps, allAsh };
}

/**
 * Why a crop cannot grow on a farm plot in a season, short, for its crop list (`panels.md` § Zones),
 * or null when it can. The first that applies, by the rules the plants system grows by: not in the
 * season (`seasonAllows`; a cave crop or a plot all under glass keeps no seasons); too cold (the
 * current season's row only: no tile of the plot comes up to the crop's minimum at any hour of a
 * clear day of the season, the test growth makes each hour; not the hour's reading); too hot (on
 * every row: the season's mean on the plot's coolest tile is over the crop's maximum, so it stands
 * still most of each day); it needs ash
 * (a crop tagged `ash` on a plot not all ash, which `SetPlotCrop` refuses); too late (a surface crop
 * that cannot ripen before its seasons end, `ripeningOutlook`, sown today in the current season and
 * on the first day in the others).
 */
export function farmUnfit(ctx: PanelContext, plot: FarmPlotFacts, plant: PlantRow, season: number): string | null {
  const strings = ctx.strings;
  const cave = plant.kind === 'cave_crop' || plot.covered;
  if (!seasonAllows(plant, cave, season)) return strings.get('ui.zone.farm_why_season', { season: seasonName(strings, SEASON_NAMES[season] ?? '').toLowerCase() });
  const calendar = ctx.readers.calendar;
  const now = season === calendar.season;
  const temps = plot.temps[season];
  if (now && temps !== undefined && temps.maxC < plant.minC) return strings.get('ui.zone.farm_why_cold');
  if (temps !== undefined && temps.meanC > plant.maxC) return strings.get('ui.zone.farm_why_hot');
  if (plant.tags?.includes('ash') === true && !plot.allAsh) return strings.get('ui.zone.farm_why_ash');
  if (plot.seasonal && plant.kind === 'crop' && !ripeningOutlook(plant, season, now ? calendar.dayOfSeason : 1, seasonGrowthOf(ctx.readers)).ripens) return strings.get('ui.zone.farm_why_late');
  return null;
}

/**
 * A crop that can grow on the plot in a season but not all day: the season's warmest hour on the
 * plot's warmest tile is over its maximum, though the day's mean is not, so it stands still at
 * midday and ripens later than its days say (`panels.md` § Zones, "hot at noon"); else null.
 */
export function farmWarm(ctx: PanelContext, plot: FarmPlotFacts, plant: PlantRow, season: number): string | null {
  const temps = plot.temps[season];
  return temps !== undefined && temps.maxC > plant.maxC ? ctx.strings.get('ui.zone.farm_why_warm') : null;
}

/** Whether there is soil to farm at the first depth that stays warm all year, under one of the tiles (05 § Temperature model). */
export function soilBelowFrost(ctx: PanelContext, tiles: readonly TileIndex[]): boolean {
  const map = ctx.readers.map;
  const materials = ctx.registry.table<{ id: string; class?: string }>('materials');
  return tiles.some((tile) => {
    const [x, y] = [tile % map.w, Math.floor(tile / map.w) % map.h];
    const z = map.columnSurfaceZ(x, y) - NEAR_SURFACE_DEPTH;
    if (z < 0) return false;
    const below = map.index(x, y, z);
    const kind = map.kindAt(below);
    return (kind === TileKind.Wall || kind === TileKind.Floor) && materials.byIndex(map.materialAt(below))?.class === 'soil';
  });
}

/**
 * `07` § Player-facing behavior: the tiles of the plot below the minimum temperature of the crop
 * standing on them, or of the current season's choice when a tile is empty, with the species that
 * has most of them; then, the same way, the tiles above the crop's maximum. Draws nothing when no
 * tile is too cold or too hot.
 */
function drawFarmCold(s: Surface, rect: Rect, ctx: PanelContext, zone: ZoneView, plants: PlantsReader): number {
  if (!ctx.readers.has('05')) return rect.row;
  const materials = ctx.readers.of<MaterialsReader>('05');
  const chosen = plants.plotSettings(zone.id)[ctx.readers.calendar.season] ?? 0;
  const cold = new Map<string, { row: PlantRow; n: number }>();
  const hot = new Map<string, { row: PlantRow; n: number }>();
  for (const tile of zone.tiles) {
    const crop = plants.cropAt(tile);
    const info = crop === 0 ? undefined : plants.cropInfo(crop);
    const plant = info === undefined ? (chosen === 0 ? undefined : plants.def(chosen)) : plants.def(info.species);
    if (plant === undefined) continue;
    const t = materials.temperatureAt(tile);
    const tally = t < plant.minC ? cold : t > plant.maxC ? hot : undefined;
    if (tally === undefined) continue;
    const entry = tally.get(plant.id);
    if (entry === undefined) tally.set(plant.id, { row: plant, n: 1 });
    else entry.n += 1;
  }
  const worstOf = (tally: Map<string, { row: PlantRow; n: number }>): { row: PlantRow; n: number } | undefined => {
    let worst: { row: PlantRow; n: number } | undefined;
    for (const entry of tally.values()) if (worst === undefined || entry.n > worst.n) worst = entry;
    return worst;
  };
  const t = s.theme;
  const lines: { line: string; fg: number }[] = [];
  const add = (text: string, help: string): void => {
    lines.push(...wrapText(text, rect.cols - 2, 2).map((line) => ({ line, fg: t.bad })), ...wrapText(help, rect.cols - 2, 4).map((line) => ({ line, fg: t.dim })));
  };
  const coldest = worstOf(cold);
  if (coldest !== undefined) {
    add(ctx.strings.get('ui.zone.farm_cold', { n: coldest.n, m: zone.tiles.length, min: coldest.row.minC, name: coldest.row.name }),
      ctx.strings.get(`ui.zone.farm_cold_help_${soilBelowFrost(ctx, zone.tiles) ? 'soil' : 'rock'}`, { depth: NEAR_SURFACE_DEPTH }));
  }
  const hottest = worstOf(hot);
  if (hottest !== undefined) {
    add(ctx.strings.get('ui.zone.farm_hot', { n: hottest.n, m: zone.tiles.length, max: hottest.row.maxC, name: hottest.row.name }),
      ctx.strings.get('ui.zone.farm_hot_help', { depth: NEAR_SURFACE_DEPTH }));
  }
  let row = rect.row;
  for (const { line, fg } of lines) {
    if (row >= rect.row + rect.rows) break;
    label(s, rect.col + 1, row, line, { fg, width: rect.cols - 2 });
    row += 1;
  }
  return row;
}

/**
 * `07` § Player-facing behavior (T-516): on a surface plot, a red note for each season whose crop
 * cannot ripen before its growing seasons end (`ripeningOutlook`, the reckoning the three-year
 * script sows by): the current season's crop sown today, and every other season's crop sown on that
 * season's first day, so a `Shift+A` that gives summer strawberries or autumn turnips says so.
 * Draws nothing when every chosen crop ripens.
 */
/** 07 § Under a skylight: every tile of the plot is skylit, so its crops keep no seasons. */
function allSkylit(map: { flagsAt(i: TileIndex): number }, tiles: readonly TileIndex[]): boolean {
  return tiles.length > 0 && tiles.every((t) => (map.flagsAt(t) & TileFlag.Skylit) !== 0);
}

function drawFarmLate(s: Surface, rect: Rect, ctx: PanelContext, zone: ZoneView, plants: PlantsReader): number {
  if (plants.plotKind(zone.id) !== 'surface') return rect.row;
  // 07 § Under a skylight: a plot all under glass keeps no seasons, so nothing is late.
  const map = ctx.readers.map;
  if (allSkylit(map, zone.tiles)) return rect.row;
  const settings = plants.plotSettings(zone.id);
  const calendar = ctx.readers.calendar;
  const growth = seasonGrowthOf(ctx.readers);
  const seasonNames = ['spring', 'summer', 'autumn', 'winter'];
  const order = [calendar.season, ...[0, 1, 2, 3].filter((season) => season !== calendar.season)];
  const texts: string[] = [];
  for (const season of order) {
    const id = settings[season] ?? 0;
    const plant = id === 0 ? undefined : plants.def(id);
    if (plant === undefined || plant.kind !== 'crop') continue;
    const now = season === calendar.season;
    const outlook = ripeningOutlook(plant, season, now ? calendar.dayOfSeason : 1, growth);
    if (outlook.ripens) continue;
    const params = { name: plant.name, need: outlook.needDays, left: outlook.leftDays, season: seasonNames[season] as string };
    if (!now) { texts.push(ctx.strings.get('ui.zone.farm_late_season', params)); continue; }
    // 07 § Farm plots: a crop too late to ripen is not sown; its seed waits for the next season it ripens in.
    const next = [1, 2, 3, 4].map((k) => (season + k) % 4).find((s2) => (settings[s2] ?? 0) === id && ripeningOutlook(plant, s2, 1, growth).ripens)
      ?? (plant.seasons ?? []).find((s2) => ripeningOutlook(plant, s2, 1, growth).ripens);
    const key = next === undefined ? 'ui.zone.farm_late_kept' : next > season ? 'ui.zone.farm_late_now' : 'ui.zone.farm_late';
    texts.push(ctx.strings.get(key, { ...params, season: next === undefined ? '' : seasonNames[next] as string }));
  }
  const t = s.theme;
  let row = rect.row;
  for (const line of texts.flatMap((text) => wrapText(text, rect.cols - 2, 4))) {
    if (row >= rect.row + rect.rows) break;
    label(s, rect.col + 1, row, line, { fg: t.bad, width: rect.cols - 2 });
    row += 1;
  }
  return row;
}

/** Current room facts, including furniture names and the same border as the room score. */
function drawRoomSettings(s: Surface, rect: Rect, tool: ZoneTool, ctx: PanelContext, zone: ZoneView, rooms?: RoomActions): number {
  const b = buildings(ctx);
  const score = b?.roomScore(zone.id);
  const diagnostics = b?.roomDiagnostics(zone.id);
  const growth = b?.roomGrowth(zone.id);
  if (score === undefined || diagnostics === undefined || growth === undefined) return rect.row;
  const strings = ctx.strings;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  let row = rect.row;
  const tiers = ctx.registry.table<{ id: string; tier: number }>('roomTiers');
  const tierId = tiers.ids().find((id) => tiers.byId(id)?.tier === score.tier) ?? '';
  label(s, col, row++, strings.get('ui.zone.room', { tier: strings.get(`ui.room_tier.${tierId}`), score: Math.floor(score.score) }), { width });
  const p = score.parts;
  // Each line gives a fact: one too long for the panel wraps under itself (a count kept with its word).
  const mult = ENCLOSED_PERCENT / 100;
  const parts = { tiles: Math.floor(p.tiles), walls: Math.floor(p.walls), furniture: Math.floor(p.furniture), size: p.size, mult };
  row += wrapLabel(s, col, row, strings.get(score.enclosed ? 'ui.zone.room_parts_enclosed' : 'ui.zone.room_parts', parts), { width, indent: 2, fg: s.theme.dim });
  row += wrapLabel(s, col, row, strings.get(!score.enclosed ? 'ui.zone.open' : diagnostics.view > 0 ? 'ui.zone.enclosed_view' : 'ui.zone.enclosed', { n: diagnostics.openBorder.length }), { width, indent: 2, fg: score.enclosed ? s.theme.good : s.theme.bad });
  if (!score.enclosed && diagnostics.corners.length > 0) {
    row += wrapLabel(s, col, row, strings.get(diagnostics.corners.length === 1 ? 'ui.zone.open_corner' : 'ui.zone.open_corners', { n: diagnostics.corners.length }), { width, indent: 2, fg: s.theme.bad });
  }
  if (!score.enclosed && diagnostics.openBorder.length > 0) {
    label(s, col, row, `${acceleratorLabel('g', ctx.shiftLetters)} ${strings.get('ui.zone.open_key')}`, { width });
    s.hit({ col, row: row++, cols: width, rows: 1 }, () => { tool.toOpenBorder(ctx); });
  }
  // 25 § The sanctum: a sanctum with no glowcap says what it lacks in place of "Requirements met" (`sanctumLines`).
  if (diagnostics.missing.length === 0 && !(zone.type === 'sanctum' && sanctumGlowcap(ctx) === 0)) label(s, col, row++, strings.get('ui.zone.requirements_met'), { width, fg: s.theme.good });
  else for (const missing of diagnostics.missing) row += wrapLabel(s, col, row, strings.get(`ui.zone.needs.${missing}`), { width, indent: 2, fg: s.theme.bad });
  // The way up shows once the room counts as its type: until then its needs come first.
  if (diagnostics.missing.length === 0) {
    for (const line of roomRaiseLines(ctx, score, diagnostics, growth)) {
      row += wrapLabel(s, col, row, line.text, { width, indent: 2, fg: line.tone === 'alert' ? s.theme.alert : s.theme.text });
    }
  }
  const beds = bedsInStead(ctx, zone);
  if (beds !== null) {
    row += wrapLabel(s, col, row, `${strings.get('ui.other_beds.waits')} ${beds.text}`, { width, indent: 2, fg: s.theme.alert });
    label(s, col, row, `${acceleratorLabel('w', ctx.shiftLetters)} ${beds.caption}`, { width });
    s.hit({ col, row: row++, cols: width, rows: 1 }, () => useBeds(ctx, beds));
  }
  if (zone.type === 'bedroom') {
    const ownerId = b?.ownerOf(zone.id) ?? 0;
    const owner = ownerId === 0 ? strings.get('ui.zone.nobody') : nameOf(ctx, ownerId);
    label(s, col, row++, strings.get('ui.zone.owner', { name: owner }), { width });
    const caption = `${acceleratorLabel('o', ctx.shiftLetters)} ${strings.get('ui.building.owner_caption')}`;
    label(s, col, row, caption, { width });
    s.hit({ col, row: row++, cols: width, rows: 1 }, () => tool.startOwner(ctx));
    // A room in one box: another like this one beside it.
    if (rooms !== undefined) {
      label(s, col, row, `${acceleratorLabel('r', ctx.shiftLetters)} ${strings.get('ui.room.like_this')}`, { width });
      s.hit({ col, row: row++, cols: width, rows: 1 }, rooms.repeat);
    }
  }
  return row;
}

/** A bed planned in the zone waits while beds of another kind lie in stock (14 § Zones, Another kind of bed); null for none. */
function bedsInStead(ctx: PanelContext, zone: ZoneView): OtherBeds | null {
  const b = buildings(ctx);
  return b === null ? null : zone.tiles.reduce<OtherBeds | null>((found, t) => found ?? (b.at(t) === 0 ? null : otherBedsFor(ctx, b.at(t))), null);
}

function useBeds(ctx: PanelContext, beds: OtherBeds): void {
  ctx.submit(beds.command);
  ctx.notice?.(beds.done);
}

/** What an engraving by the hall's hands is worth on the mean: over everybody the crafts labor may send, as a master and a novice are sent alike. */
function engravingMean(ctx: PanelContext): number {
  if (!ctx.readers.has('10') || !ctx.readers.has('11')) return meanQuality(0);
  const dwarves = ctx.readers.of<DwarvesReader>('10');
  const levels = ctx.readers.of<JobsReader>('11').workersWithLabor('crafts').map((id) => dwarves.skill(id, 'engraving'));
  return levels.length === 0 ? meanQuality(0) : levels.reduce((sum, level) => sum + meanQuality(level), 0) / levels.length;
}

/**
 * 14 § Rooms and quality, the inspector's way up: the next tier and what it still needs ("Grand at
 * 400: 104 to go", in the alert colour with "enclose it for ×1.5" while the border is open), then
 * the steps that raise the score, the best first ("Raises it: …") and the next after it ("Or: …").
 * A larger zone over floor that is there already comes before all, unless it brings less than half of
 * another step, since it costs a drag of the mouse; then what closes the gap to the next tier (digging it wider after the work on what stands), and what brings most. Gains are what the hall
 * may expect and count the enclosure multiplier; statues and furniture, which name no number, come
 * last. `short` (the Thane's line) gives the first step only and names no key of this panel.
 * A royal room has no next tier and no lines.
 */
export function roomRaiseLines(ctx: PanelContext, score: RoomScore, diagnostics: RoomDiagnostics, growth: RoomGrowth, short = false): { text: string; tone: 'text' | 'alert' }[] {
  const strings = ctx.strings;
  const tiers = ctx.registry.table<{ id: string; tier: number; score: number }>('roomTiers');
  const next = tiers.ids().map((id) => tiers.byId(id)).find((row) => row !== undefined && row.tier === score.tier + 1);
  if (next === undefined) return [];
  const mult = ENCLOSED_PERCENT / 100;
  const scale = score.enclosed ? mult : 1;
  const params = { tier: strings.get(`ui.room_tier.${next.id}`), score: next.score, n: Math.max(1, Math.ceil(next.score - score.score)), mult };
  const out: { text: string; tone: 'text' | 'alert' }[] = [];
  out.push(score.enclosed ? { text: strings.get('ui.zone.next_tier', params), tone: 'text' } : { text: strings.get('ui.zone.next_tier_open', params), tone: 'alert' });
  const d = diagnostics;
  const about = (gain: number): number => Math.max(1, Math.round(gain));
  const gap = next.score - score.score;
  const steps: { text: string; rank: number; gain: number }[] = [];
  // `first`: the step's place among those that close the gap to the next tier.
  const step = (key: string, n: number, gain: number, first: number): void => {
    if (n <= 0) return;
    const text = strings.get(key, { n, score: about(gain), key: acceleratorLabel('e', ctx.shiftLetters) });
    steps.push({ text, rank: gain >= gap ? first : 3, gain });
  };
  step('ui.zone.raise.engrave', d.plainSmoothed, (d.engraveMax / (QUALITY_TIER_COUNT - 1)) * engravingMean(ctx) * scale, 1);
  step('ui.zone.raise.smooth', d.rough, d.smoothGain * scale, 1);
  if (growth.gain > 0) {
    // One tile of a doorway is no answer to a wall that could be smoothed.
    const worth = steps.every((other) => growth.gain * 2 >= other.gain);
    step(short ? 'ui.zone.raise.larger_short' : 'ui.zone.raise.larger', growth.tiles, growth.gain, 0);
    if (worth) (steps[steps.length - 1] as { rank: number }).rank = 0;
  } else step('ui.zone.raise.dig', growth.tiles, growth.tiles * 2 * scale, 2); // a tile dug out counts 1 for its stone and 1 for the size
  steps.sort((a, b) => a.rank - b.rank || b.gain - a.gain);
  steps.push({ text: strings.get('ui.zone.raise.furniture'), rank: 4, gain: 0 });
  for (const [k, { text }] of steps.slice(0, short ? 1 : 2).entries()) out.push({ text: strings.get(k === 0 ? 'ui.zone.raise.first' : 'ui.zone.raise.or', { step: text }), tone: 'text' });
  return out;
}

/** "one session in 17": a per-mille chance in words. */
function oneIn(ctx: PanelContext, permille: number): string {
  return ctx.strings.get('ui.zone.one_in', { n: Math.max(1, Math.round(1000 / Math.max(1, permille))) });
}

/** The glowcap the apprentices can eat (13's available stock of `glowcap`). */
function sanctumGlowcap(ctx: PanelContext): number {
  return items(ctx)?.available('glowcap') ?? 0;
}

/** A glowcap crop stands on some plot (07): the sanctum's stock is being grown. */
function glowcapGrowing(ctx: PanelContext): boolean {
  if (!ctx.readers.has('07')) return false;
  const plants = ctx.readers.of<PlantsReader>('07');
  return plants.crops().some((id) => plants.cropInfo(id)?.species === 'glowcap');
}

export interface SanctumLine {
  readonly text: string;
  readonly tone: 'text' | 'dim' | 'value' | 'bad';
}

/**
 * 25's sanctum panel (`ui-screens/panels.md` § Zones): the glowcap in stock, the chance of a
 * mishap here, each apprentice's level, rune and sessions left today with its own chance, and the
 * last mishap. The room's tier and requirements come first, as in every room.
 */
export function sanctumLines(ctx: PanelContext, zone: ZoneView): SanctumLine[] {
  if (!ctx.readers.has('25')) return [];
  const magic = ctx.readers.of<MagicReader>('25');
  const strings = ctx.strings;
  const out: SanctumLine[] = [];
  const stock = sanctumGlowcap(ctx);
  const kept = magic.glowcapKept(zone.id);
  // No glowcap: where it comes from. Glowcap that no plot grows: how long it lasts.
  if (stock === 0) out.push({ text: strings.get('ui.zone.sanctum_no_glowcap'), tone: 'bad' });
  else if (stock <= kept) out.push({ text: strings.get('ui.zone.sanctum_glowcap_kept', { n: stock }), tone: 'bad' });
  else if (!glowcapGrowing(ctx)) out.push({ text: strings.get('ui.zone.sanctum_glowcap_lasts', { n: stock, sessions: stock - kept }), tone: 'text' });
  else out.push({ text: strings.get('ui.zone.sanctum_glowcap', { n: stock }), tone: 'text' });
  out.push({ text: strings.get('ui.zone.sanctum_chance', { chance: oneIn(ctx, magic.mishapPermille(zone.id, 0)) }), tone: 'dim' });
  const apprentices = magic.apprentices(zone.id);
  if (apprentices.length === 0) out.push({ text: strings.get('ui.zone.no_apprentices'), tone: 'dim' });
  const skill = ctx.registry.table('skills').index('runecraft');
  for (const id of apprentices) {
    const level = (ctx.readers.entities.get(id, C.Skills)?.level[skill] ?? 0) as number;
    const rune = magic.rune(id);
    out.push({ text: strings.get('ui.zone.apprentice', { name: nameOf(ctx, id), level, current: Math.floor((rune?.current ?? 0) / 1000), max: Math.floor((rune?.max ?? 0) / 1000) }), tone: 'value' });
    out.push({ text: strings.get('ui.zone.apprentice_sessions', { n: Math.max(0, ATTUNE_SESSIONS_PER_DAY - magic.sessionsToday(id)), chance: oneIn(ctx, magic.mishapPermille(zone.id, id)) }), tone: 'dim' });
  }
  const last = magic.lastMishap(zone.id);
  if (last === undefined) out.push({ text: strings.get('ui.zone.no_mishap'), tone: 'dim' });
  else {
    const days = Math.floor((ctx.readers.calendar.tick - last.tick) / TICKS_PER_DAY);
    const when = days === 0 ? strings.get('ui.zone.today') : strings.get('ui.zone.days_ago', { n: days });
    out.push({ text: strings.get('ui.zone.last_mishap', { kind: strings.get(`ui.zone.mishap.${last.kind}`), name: nameOf(ctx, last.dwarfId), when }), tone: 'text' });
  }
  return out;
}

/** One step of what a sanctum's apprentices leave in stock. */
function stepGlowcapKept(ctx: PanelContext, zoneId: EntityId, delta: number): void {
  const kept = ctx.readers.of<MagicReader>('25').glowcapKept(zoneId);
  const value = Math.max(0, Math.min(GLOWCAP_KEPT_MAX, kept + delta * GLOWCAP_KEPT_STEP));
  if (value !== kept) ctx.submit({ type: 'SetZoneSetting', zoneId, key: GLOWCAP_KEPT_SETTING, value });
}

function drawSanctumSettings(s: Surface, rect: Rect, tool: ZoneTool, ctx: PanelContext, zone: ZoneView): number {
  let row = drawRoomSettings(s, rect, tool, ctx, zone);
  const bottom = rect.row + rect.rows;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const tones = { text: s.theme.text, dim: s.theme.dim, value: s.theme.value, bad: s.theme.bad };
  if (row < bottom && ctx.readers.has('25')) {
    // "Leave [-] 20 [+] glowcap for the laboratory": the words stand on both sides of the field.
    const [before = '', after = ''] = ctx.strings.get('ui.zone.sanctum_keeps', { field: '|' }).split('|');
    let at = col + label(s, col, row, before, { width, keys: false });
    at += numberField(s, at, row, ctx.readers.of<MagicReader>('25').glowcapKept(zone.id), (delta) => stepGlowcapKept(ctx, zone.id, delta), { min: 0, max: GLOWCAP_KEPT_MAX });
    // What does not fit beside the field goes on under it.
    const room = col + width - at;
    const lines = wrapText(after.trim(), room - 1, 3);
    lines.forEach((line, k) => { if (row + k < bottom) label(s, k === 0 ? at + 1 : col + 2, row + k, line, { width: k === 0 ? room - 1 : width - 2, keys: false }); });
    row += Math.max(1, lines.length);
  }
  for (const line of sanctumLines(ctx, zone)) {
    if (row >= bottom) return row;
    // A line too long for the panel wraps under itself.
    row += wrapLabel(s, col, row, line.text, { width, indent: 2, fg: tones[line.tone], maxRows: bottom - row });
  }
  if (row < bottom) {
    const caption = `${acceleratorLabel('o', ctx.shiftLetters)} ${ctx.strings.get('ui.zone.apprentices_caption')}`;
    label(s, col, row, caption, { width });
    s.hit({ col, row: row++, cols: width, rows: 1 }, () => tool.startOwner(ctx));
  }
  return row;
}

/**
 * 14 § Burial, Coffins ready: the tomb's room facts, then its coffins ready against its setting with
 * `[-]`/`[+]`, why they stay short when the tomb is full (`full`, in the alert colour), the standing
 * coffin order 12 keeps for it, and what the setting does.
 */
export function tombLines(ctx: PanelContext, zone: ZoneView): { readonly ready: number; readonly wanted: number; readonly full: string | null; readonly lines: readonly string[] } {
  const b = buildings(ctx);
  const { ready, wanted } = b?.tombCoffins(zone.id) ?? { ready: 0, wanted: 0 };
  const lines: string[] = [];
  const env = { readers: ctx.readers, registry: ctx.registry, strings: ctx.strings };
  const full = ready < wanted && b?.tombFull(zone.id) === true ? ctx.strings.get('ui.zone.tomb.full') : null;
  for (const id of ctx.readers.entities.with(C.Workshop)) {
    for (const order of ctx.readers.entities.get(id, C.Workshop)?.orders ?? []) {
      if (order.forZoneId !== zone.id) continue;
      lines.push(ctx.strings.get('ui.zone.tomb.ordered', { n: order.remaining, workshop: buildingName(env, id) }));
    }
  }
  lines.push(ctx.strings.get(wanted === 0 ? 'ui.zone.tomb.coffins_off' : 'ui.zone.tomb.coffins_help', { zone: zoneTitle(env, zone.id) }));
  return { ready, wanted, full, lines };
}

/**
 * 14 § Burial, The remembered and Ancestors: how many of the hall's dead rest in the tomb, whether its
 * ancestors steady the hall or what they lack, what a burial in it is worth to the friends of the
 * dead, and who lies here, the latest first, up to `TOMB_NAMES` rows.
 */
export function tombDeadLines(ctx: PanelContext, zone: ZoneView): { readonly facts: readonly string[]; readonly who: readonly string[] } {
  const b = buildings(ctx);
  if (b === null) return { facts: [], who: [] };
  const s = ctx.strings;
  const facts: string[] = [];
  const thoughts = ctx.registry.table<ThoughtDef>('thoughts');
  const resting = b.restingIn(zone.id).slice().reverse();
  const tier = b.room(zone.id)?.tier ?? 0;
  const dead = b.deadIn(zone.id);
  const near = thoughts.byId('ancestors_near');
  const buried = thoughts.byId('buried_friend');
  if (resting.length > 0) facts.push(s.get('ui.zone.tomb.rest', { n: resting.length }));
  if (dead < ANCESTORS_MIN_DEAD) facts.push(s.get('ui.zone.tomb.ancestors_few', { n: dead, min: ANCESTORS_MIN_DEAD }));
  else if (tier < ANCESTORS_MIN_TIER) facts.push(s.get('ui.zone.tomb.ancestors_tier', { min: ANCESTORS_MIN_DEAD }));
  else if (near !== undefined) facts.push(s.get('ui.zone.tomb.ancestors', { n: tierValue(near, (b.ancestorTier() ?? tier) - ANCESTORS_MIN_TIER) }));
  if (buried !== undefined) facts.push(s.get('ui.zone.tomb.burial_worth', { n: tierValue(buried, tier + 1) }));
  const who = resting.slice(0, TOMB_NAMES).map((entry) => {
    const year = yearOf(entry.facts?.tick ?? entry.tick);
    const profession = deadWords(ctx, entry.dwarfId, entry.facts?.profession).craft;
    return profession === '' ? s.get('ui.zone.tomb.who_row_plain', { name: deadName(ctx, entry.name), year })
      : s.get('ui.zone.tomb.who_row', { name: deadName(ctx, entry.name), profession: profession.toLowerCase(), year });
  });
  if (resting.length > TOMB_NAMES) who.push(s.get('ui.zone.tomb.who_more', { n: resting.length - TOMB_NAMES }));
  return { facts, who };
}

function drawTombSettings(s: Surface, rect: Rect, tool: ZoneTool, ctx: PanelContext, zone: ZoneView): number {
  const t = s.theme;
  let row = drawRoomSettings(s, rect, tool, ctx, zone);
  const bottom = rect.row + rect.rows;
  if (row >= bottom) return row;
  const { ready, wanted, full, lines } = tombLines(ctx, zone);
  const text = ctx.strings.get('ui.zone.tomb.coffins_ready', { ready, wanted });
  const plusCol = rect.col + rect.cols - 1 - drawnCols(s, '[+]');
  const minusCol = plusCol - drawnCols(s, '[-]');
  label(s, rect.col + 1, row, text, { width: minusCol - rect.col - 1, fg: ready < wanted ? t.bad : t.value });
  const set = (value: number): void => {
    ctx.submit({ type: 'SetZoneSetting', zoneId: zone.id, key: COFFINS_READY_SETTING, value: Math.max(0, Math.min(zone.tiles.length, value)) });
  };
  const minus = label(s, minusCol, row, '[-]');
  s.hit({ col: minusCol, row, cols: minus, rows: 1 }, () => set(wanted - 1));
  const plus = label(s, plusCol, row, '[+]');
  s.hit({ col: plusCol, row, cols: plus, rows: 1 }, () => set(wanted + 1));
  row += 1;
  // A full tomb says why its coffins stay short, in the alert colour, before the dim lines.
  for (const line of full === null ? [] : wrapText(full, rect.cols - 2, 3)) {
    if (row >= bottom) break;
    label(s, rect.col + 1, row, line, { fg: t.bad, width: rect.cols - 2 });
    row += 1;
  }
  for (const line of lines.flatMap((l) => wrapText(l, rect.cols - 2, 2))) {
    if (row >= bottom) break;
    label(s, rect.col + 1, row, line, { fg: t.dim, width: rect.cols - 2 });
    row += 1;
  }
  const { facts, who } = tombDeadLines(ctx, zone);
  for (const line of facts) {
    if (row >= bottom) return row;
    row += wrapLabel(s, rect.col + 1, row, line, { width: rect.cols - 2, indent: 2, fg: t.text, maxRows: bottom - row });
  }
  if (who.length > 0 && row < bottom) separator(s, rect.col + 1, row++, rect.cols - 2, ctx.strings.get('ui.zone.tomb.who'));
  for (const line of who) {
    if (row >= bottom) break;
    label(s, rect.col + 1, row, line, { fg: t.text, width: rect.cols - 2, keys: false });
    row += 1;
  }
  return row;
}

/** The built beds (any `sleep` building) standing on a zone's tiles. */
function bedsIn(b: BuildingsReader, tiles: readonly TileIndex[]): number {
  const sleep = new Set(b.types().filter((row) => row.tags.includes('sleep')).map((row) => row.id));
  const ids = new Set(tiles.map((tile) => b.at(tile)).filter((id) => id !== 0));
  let n = 0;
  for (const id of ids) {
    const view = b.get(id);
    if (view !== undefined && view.state === 'built' && sleep.has(view.typeId)) n += 1;
  }
  return n;
}

/**
 * 17 § Player-facing behavior: the hospital's Beds line against the living dwarves, "Beds: 1 for 80
 * dwarves (aim for 1 in 10)", counting every hospital's beds when there are several; `short` while
 * the beds × `HOSPITAL_BEDS_PER` are fewer than the dwarves.
 */
export function hospitalBedsLine(ctx: PanelContext, zone: ZoneView): { readonly text: string; readonly short: boolean } {
  const b = buildings(ctx);
  if (b === null) return { text: '', short: false };
  const here = bedsIn(b, zone.tiles);
  const hospitals = b.zonesOfType('hospital');
  const all = hospitals.reduce((n, id) => n + (id === zone.id ? here : bedsIn(b, b.zone(id)?.tiles ?? [])), 0);
  const n = dwarvesOf(ctx).length;
  const params = { beds: here, all, n, per: HOSPITAL_BEDS_PER };
  const text = ctx.strings.get(hospitals.length > 1 ? 'ui.zone.hospital.beds_all' : 'ui.zone.hospital.beds', params);
  return { text, short: all * HOSPITAL_BEDS_PER < n };
}

/**
 * 17 § Player-facing behavior: every dwarf under care, wherever it lies, this hospital's own first:
 * "Kari Veinspark · in a bed in Bedroom #3 (14,17,z28) · stop_bleeding". Ascending id within each.
 */
export function hospitalPatientLines(ctx: PanelContext, zone: ZoneView): string[] {
  const s = ctx.strings;
  const entities = ctx.readers.entities;
  const env = { readers: ctx.readers, registry: ctx.registry, strings: s };
  const map = ctx.readers.map;
  const b = buildings(ctx);
  const patients = entities.with(C.Patient).filter((id) => entities.get(id, C.Creature)?.faction === 'fortress');
  const here = (id: EntityId): boolean => entities.get(id, C.Patient)?.hospitalZoneId === zone.id;
  const ordered = [...patients.filter(here), ...patients.filter((id) => !here(id))];
  return ordered.map((id) => {
    const p = entities.get(id, C.Patient);
    const name = entities.get(id, C.Creature)?.name ?? s.get('ui.zone.hospital.a_patient');
    const needs = p !== undefined && p.needs.length > 0 ? p.needs.map((need) => (s.has(`ui.look.care.job.${need}`) ? s.get(`ui.look.care.job.${need}`) : need.replaceAll('_', ' '))).join(', ') : s.get('ui.zone.hospital.resting');
    if (here(id)) return s.get('ui.zone.hospital.patient', { name, needs });
    const pos = entities.get(id, C.Position);
    const coords = pos === undefined ? { x: 0, y: 0, z: 0 } : { x: pos.x, y: pos.y, z: pos.z };
    const tile = pos === undefined ? -1 : map.index(pos.x, pos.y, pos.z);
    const place = itemPlace(env, tile);
    const inBed = p !== undefined && p.bedId !== 0 && b?.get(p.bedId)?.state === 'built';
    const where = s.get(inBed ? 'ui.zone.hospital.where.bed' : 'ui.zone.hospital.where.lying', { place, ...coords });
    return s.get('ui.zone.hospital.patient_at', { name, where, needs });
  });
}

/** 12 § Work orders, For the hospital: the orders the workshops keep for it; and, with bandages wanted, none to be had and none ordered, that cloth serves. */
export function hospitalOrderLines(ctx: PanelContext, zone: ZoneView): string[] {
  const env = { readers: ctx.readers, registry: ctx.registry, strings: ctx.strings };
  const recipes = ctx.registry.table<{ id: string; name: string; outputs: readonly { item: string }[] }>('recipes');
  const lines: string[] = [];
  let bandages = false;
  for (const id of ctx.readers.entities.with(C.Workshop)) {
    for (const order of ctx.readers.entities.get(id, C.Workshop)?.orders ?? []) {
      const recipe = recipes.byIndex(order.recipe);
      if (recipe?.outputs.some((o) => o.item === 'bandage') === true) bandages = true;
      if (order.forZoneId === zone.id && recipe !== undefined) lines.push(ctx.strings.get('ui.zone.hospital.ordered', { recipe: recipe.name.toLowerCase(), workshop: buildingName(env, id) }));
    }
  }
  const items = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
  if (!bandages && items !== null && (hospitalWants(ctx, zone.id)['bandages'] ?? 0) > 0 &&
    items.countAvailable({ category: 'medical/bandage' }) === 0 && items.countAvailable({ category: 'textile/cloth' }) > 0) lines.push(ctx.strings.get('ui.zone.hospital.cloth_serves'));
  return lines;
}

function drawHospitalSettings(s: Surface, rect: Rect, tool: ZoneTool, ctx: PanelContext, zone: ZoneView): number {
  const t = s.theme;
  const b = buildings(ctx);
  let row = rect.row;
  const bottom = rect.row + rect.rows;

  if (b !== null) {
    row = drawRoomSettings(s, rect, tool, ctx, zone);

    // The beds against the living dwarves, then the other furniture.
    const beds = hospitalBedsLine(ctx, zone);
    row += wrapLabel(s, rect.col + 1, row, beds.text, { width: rect.cols - 2, indent: 2, fg: beds.short ? t.alert : t.text, maxRows: Math.max(1, bottom - row) });
    const uniqueBuildingIds = Array.from(new Set(zone.tiles.map((tile) => b.at(tile)).filter((id) => id !== 0)));
    let traction = 0;
    let chests = 0;
    for (const bId of uniqueBuildingIds) {
      const bv = b.get(bId);
      if (!bv) continue;
      if (bv.typeId === 'traction_bench') traction += 1;
      else if (bv.typeId === 'chest') chests += 1;
    }
    if (row < bottom) {
      label(s, rect.col + 1, row, ctx.strings.get('ui.zone.hospital.furniture', { traction, chests }), { width: rect.cols - 2 });
      row += 1;
    }
  }

  // Wanted supplies
  const currentWants = hospitalWants(ctx, zone.id);
  // Each supply's setting key and item; its name is `ui.zone.hospital.supply.<key>`.
  const suppliesList: readonly { key: string; item: string }[] = [
    { key: 'cloth', item: 'cloth' },
    { key: 'bandages', item: 'bandage' },
    { key: 'thread', item: 'thread' },
    { key: 'splints', item: 'splint' },
    { key: 'crutches', item: 'crutch' },
    { key: 'brightleaf', item: 'brightleaf' },
    { key: 'buckets', item: 'bucket' },
    { key: 'honey', item: 'honey' },
    { key: 'soap', item: 'soap' },
    { key: 'salve', item: 'salve' },
  ];

  // 17: with no bandage or cloth to be had anywhere in the fortress, no bleeding wound can be bandaged.
  if (noDressingToBeHad(ctx)) {
    for (const line of wrapText(ctx.strings.get('ui.zone.hospital.no_dressing'), rect.cols - 2, 2)) {
      if (row >= bottom) break;
      label(s, rect.col + 1, row, line, { fg: t.alert, width: rect.cols - 2 });
      row += 1;
    }
  }

  // T-1819: why it should stand inside the shelter.
  if (outsideTheDoors(ctx.readers, zone.id, zone.tiles)) {
    for (const line of wrapText(ctx.strings.get('ui.zone.hospital.outside_doors'), rect.cols - 2, Infinity)) {
      if (row >= bottom) break;
      label(s, rect.col + 1, row, line, { fg: t.alert, width: rect.cols - 2 });
      row += 1;
    }
  }

  if (row < bottom) {
    label(s, rect.col + 1, row, ctx.strings.get('ui.zone.hospital.supplies'), { fg: t.key, width: rect.cols - 2 });
    row += 1;
  }

  for (const sup of suppliesList) {
    if (row >= bottom) break;
    const currentCount = zoneHolds(ctx, zone.tiles, sup.item);
    const wanted = currentWants[sup.key] ?? currentWants[sup.item] ?? 0;
    const lineText = ctx.strings.get('ui.zone.hospital.supply', { supply: ctx.strings.get(`ui.zone.hospital.supply.${sup.key}`), current: currentCount, wanted });
    // The two buttons end at the right edge and take the cells their names are drawn in.
    const plusCol = rect.col + rect.cols - 1 - drawnCols(s, '[+]');
    const minusCol = plusCol - drawnCols(s, '[-]');
    label(s, rect.col + 1, row, lineText, { width: minusCol - rect.col - 1 });
    // Minus button [-]
    const minusWidth = label(s, minusCol, row, '[-]');
    s.hit({ col: minusCol, row, cols: minusWidth, rows: 1 }, () => {
      const nextWants = { ...currentWants, [sup.key]: Math.max(0, wanted - 1) };
      ctx.submit({ type: 'SetHospitalSupplies', zoneId: zone.id, wants: nextWants });
    });
    // Plus button [+]
    const plusWidth = label(s, plusCol, row, '[+]');
    s.hit({ col: plusCol, row, cols: plusWidth, rows: 1 }, () => {
      const nextWants = { ...currentWants, [sup.key]: wanted + 1 };
      ctx.submit({ type: 'SetHospitalSupplies', zoneId: zone.id, wants: nextWants });
    });
    row += 1;
  }

  for (const line of hospitalOrderLines(ctx, zone)) {
    if (row >= bottom) break;
    row += wrapLabel(s, rect.col + 1, row, line, { width: rect.cols - 2, indent: 2, fg: t.dim, maxRows: Math.max(1, bottom - row) });
  }

  // Patients: every dwarf under care, wherever it lies, this hospital's first.
  if (row < bottom) {
    label(s, rect.col + 1, row, ctx.strings.get('ui.zone.hospital.patients'), { fg: t.key, width: rect.cols - 2 });
    row += 1;
    const lines = hospitalPatientLines(ctx, zone);
    if (lines.length === 0) {
      label(s, rect.col + 2, row, ctx.strings.get('ui.zone.hospital.no_patients'), { fg: t.dim, width: rect.cols - 3 });
      row += 1;
    } else {
      for (const line of lines) {
        if (row >= bottom) break;
        row += wrapLabel(s, rect.col + 2, row, line, { width: rect.cols - 3, indent: 2, maxRows: Math.max(1, bottom - row) });
      }
    }
  }

  return row;
}

/**
 * 09 § Player-facing behavior, the `zone › fishing` inspector section: the water it fishes (its kind,
 * size and fish), the catch a try, and what stops it: "No fishable water" when none of its tiles is a
 * bank, "No dwarf can reach it" while its `fish` job is blocked for want of a path (`fishingTrouble`).
 */
function drawFishingSettings(s: Surface, rect: Rect, ctx: PanelContext, zone: ZoneView): number {
  const t = s.theme;
  const strings = ctx.strings;
  let row = rect.row;
  const lines: { text: string; fg: Rgb }[] = [];
  const trouble = fishingTrouble(ctx.readers, zone.id);
  if (trouble === 'no_water') lines.push({ text: strings.get('ui.zone.fishing.no_water'), fg: t.alert });
  else {
    const foraging = ctx.readers.has('09') ? ctx.readers.of<ForagingReader>('09') : null;
    const bank = foraging === null ? undefined : zone.tiles.find((tile) => foraging.canFishAt(tile));
    const body = bank === undefined || foraging === null ? undefined : foraging.bankBody(bank);
    if (body !== undefined) {
      lines.push({ text: strings.get('ui.zone.fishing.body', { kind: strings.get(`ui.zone.fishing.kind.${body.kind}`), tiles: body.tileCount, fish: Math.floor(body.fishPool), cap: body.tileCount >= MIN_FISHING_TILES ? body.tileCount * FISH_PER_TILE : 0 }), fg: t.value });
      lines.push({ text: strings.get('ui.zone.fishing.catch', { base: Math.round(FISH_BASE_PERMILLE / 10), per: Math.round(FISH_PER_SKILL / 10) }), fg: t.dim });
    }
    if (trouble === 'no_path') lines.push({ text: strings.get('ui.zone.fishing.no_path'), fg: t.alert });
  }
  for (const { text, fg } of lines) {
    for (const line of wrapText(text, rect.cols - 2, 2)) {
      if (row < rect.row + rect.rows) label(s, rect.col + 1, row, line, { fg, width: rect.cols - 2 });
      row += 1;
    }
  }
  return row;
}

/**
 * 07 § Player-facing behavior: a crop's days to ripen sown in `season` (four stages of `stageDays`
 * at the season's growth percent, rounded down); a cave crop, or any crop under glass, at 100.
 */
export function cropDays(row: PlantRow, season: number, cave: boolean, growth: SeasonGrowth): number {
  const need = (CROP_STAGE_MAX + 1) * (row.stageDays ?? 0);
  const percent = cave || row.kind === 'cave_crop' ? 100 : growth(season);
  return percent <= 0 ? need : Math.floor((need * 100) / percent);
}

/** What a crop is for, as its list row says it: food (raw or cooked), drink (it brews), cloth (fiber), runes (glowcap). */
export function cropUses(strings: Strings, row: PlantRow): string {
  const r = row as PlantRow & { readonly edible?: boolean; readonly cookable?: boolean; readonly brew?: string };
  const uses: string[] = [];
  if (r.edible === true || r.cookable === true) uses.push(strings.get('ui.zone.farm_use.food'));
  if (r.brew !== undefined) uses.push(strings.get('ui.zone.farm_use.drink'));
  if (r.yieldItem === 'fiber') uses.push(strings.get('ui.zone.farm_use.cloth'));
  if (r.yieldItem === 'glowcap') uses.push(strings.get('ui.zone.farm_use.runes'));
  return uses.join(', ');
}

/**
 * 07 § Player-facing behavior: the plot's most-grown species among its unripe crops, their count,
 * and the day the middle one of them ripens, counted at the seasons' growth percents (a cave crop or a
 * plot under glass at 100, but nothing in a season whose nights are too cold for it where it stands); "the cold
 * holds them back" with no day while it does; "won't ripen before frost" when it does not within its seasons. Null
 * with nothing growing.
 */
function ripenLine(ctx: PanelContext, plants: PlantsReader, zone: ZoneView, cropIds: readonly EntityId[]): string | null {
  const main = plotRipening(ctx, plants, zone, cropIds);
  if (main === null) return null;
  const season = seasonName(ctx.strings, SEASON_NAMES[main.season] ?? '');
  if (main.held) return ctx.strings.get(main.days === null ? 'ui.zone.farm_held' : 'ui.zone.farm_held_until', { n: main.n, name: main.name, season: season.toLowerCase() });
  if (main.days === null) return ctx.strings.get('ui.zone.farm_ripe_never', { n: main.n, name: main.name });
  return ctx.strings.get('ui.zone.farm_ripe_about', { n: main.n, name: main.name, season, day: main.day });
}

/**
 * A plot's most-grown unripe species, how many of them, and the days until the middle one ripens with the date it falls on (`days`
 * null: not within its seasons). With `held` the cold stops the middle one for a part of each day of this season, so that no day
 * can be named (T-1850): `days` and the date are then those of the first season in which it grows again, null in none.
 */
export interface PlotRipening { readonly n: number; readonly name: string; readonly days: number | null; readonly season: number; readonly day: number; readonly held: boolean }

/** {@link ripenLine}'s reckoning, which the calendar reads too; null with nothing growing. */
export function plotRipening(ctx: PanelContext, plants: PlantsReader, zone: ZoneView, cropIds: readonly EntityId[]): PlotRipening | null {
  const { calendar, map } = ctx.readers;
  const materials = ctx.readers.has('05') ? ctx.readers.of<MaterialsReader>('05') : null;
  const skylit = allSkylit(map, zone.tiles);
  const growth = seasonGrowthOf(ctx.readers);
  type Crop = { readonly left: number; readonly tile: TileIndex };
  const bySpecies = new Map<string, { row: PlantRow; crops: Crop[] }>();
  for (const id of cropIds) {
    const info = plants.cropInfo(id);
    if (info === undefined || info.stage >= CROP_STAGE_MAX && info.percent >= 100) continue;
    const row = plants.def(info.species);
    if (row === undefined) continue;
    const entry = bySpecies.get(row.id) ?? { row, crops: [] };
    entry.crops.push({ left: (CROP_STAGE_MAX + 1 - info.stage - info.percent / 100) * (row.stageDays ?? 0), tile: info.tile });
    bySpecies.set(row.id, entry);
  }
  let main: { row: PlantRow; crops: Crop[] } | undefined;
  for (const entry of bySpecies.values()) if (main === undefined || entry.crops.length > main.crops.length) main = entry;
  if (main === undefined) return null;
  const { row, crops } = main;
  const cave = row.kind === 'cave_crop' || skylit;
  /** Whether a cave crop on the tile stands still for a part of a clear day of the season. */
  const cold = (tile: TileIndex, season: number): boolean => cave && materials !== null && materials.seasonTempRangeAt(tile, season)[0] < row.minC;
  const said = { n: crops.length, name: row.name };
  const outlook = (crop: Crop): PlotRipening => {
    let season = calendar.season;
    let day = calendar.dayOfSeason;
    const stops = [0, 1, 2, 3].map((k) => cold(crop.tile, k));
    const held = stops[season] === true && crop.left > 0;
    let grown = 0;
    for (let k = 0; k <= DAYS_PER_SEASON * 4; k += 1) {
      if (held ? stops[season] !== true : grown >= crop.left) return { ...said, days: k, season, day, held };
      const grows = cave ? stops[season] !== true : row.seasons === undefined || row.seasons.includes(season);
      // A surface crop out of its seasons in winter dies of frost (07 § Growth).
      if (!cave && season === 3 && !grows) break;
      grown += grows ? (cave ? 100 : growth(season)) / 100 : 0;
      day += 1;
      if (day > DAYS_PER_SEASON) { day = 1; season = (season + 1) % 4; }
    }
    return { ...said, days: null, season, day, held };
  };
  // The middle crop, by the days to it; those the cold holds come last.
  const last = (r: PlotRipening): number => (r.held ? 1e6 : 0) + (r.days ?? 1e5);
  const all = crops.map(outlook).sort((a, b) => last(a) - last(b));
  return all[Math.floor(all.length / 2)] ?? null;
}
