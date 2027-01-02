import { onRuleOf, type BuildingsReader, type RoomPlanView } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { TerrainReader } from '@systems/terrain';
import type { MoraleReader } from '@systems/morale';
import { PRIORITY_DEFAULT, TICKS_PER_DAY, TICKS_PER_HOUR, LEVELS_VISIBLE_BELOW, MIN_VIEW_COLS } from '@core/constants';
/**
 * The fortress screen: `ui-screens/fortress-screen.md`, `02-systems/24-ui-and-input.md`
 * § Fortress screen layout, § Input model, § Inspection, § Announcements and the log, and
 * `ui-keymap-and-screens.md` § Keymap (global, map, panel keys), § Fortress panels, § Mouse.
 *
 * The compositor draws the map viewport; this screen draws over the same buffer: the rectangle of
 * a tool in progress, the sidebar (title row with the panel's name and hotkey, then the panel),
 * the log strip and the two status rows. It turns keys and mouse gestures into UI actions and
 * commands; everything that touches the simulation goes through its {@link FortressHost}.
 */

import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { MapReader, ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EventType } from '@core/event-types';
import type { AnnouncementSpec, PanelSpec } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { Layout, Rect } from '@render/cellbuffer';
import type { MapMark } from '@render/map-marks';
import type { MapView } from '@render/map-view';
import { GlyphMapView } from '@render/map-view-glyph';
import { nearestBeast } from '../beast-hunt';
import { paintMapMarkCells } from '../map-marks-cells';
import { AnnouncementLog, combatOnly, creatureWords, missileWord, taleTold, type Announced, type LogLine } from '../announcements';
import { drinkNews, StockWatch } from '../drink-low';
import { deathPlaceOfBody, fetchKey, fetchSaid, leaveKey } from '../death-places';
import { beastsAbout, inDangerBelow, keepOutAnswer, keepOutKey } from '../keep-out';
import { barrowDialog, barrowNotice, barrowOrders, graveGoodDialog, sparingBarrows } from '../barrows';
import { creatureNameOf, hasOwnName } from '../creature-name';
import { FightWatch } from '../fight-watch';
import { HintEngine, type HintRow } from '../hints';
import { Persons } from '../persons';
import { momentTile } from '../great-moments';
import { DayWatch, quietEvening } from '../quiet-days';
import { CURSOR_SCROLL_MARGIN, GUI_PANEL_OVER_SHARE, GUI_PANEL_SCROLL_MIN_ROWS, LOOK_BACK_MAX, MAP_DRAG_PX, PANEL_REVEAL_MARGIN, SEAL_PART_TILES, SEAL_PREVIEW_TICKS, STATUS_HINT_SECONDS, TALE_LINE_ROWS, WHEEL_LIST_MS } from '../constants';
import { acceleratorOf, FORTRESS_PANEL_KEYS, keyLabel, PANEL_CONTEXTS, tokenSpec, type KeyContext, type Keymap, type KeySpec } from '../keymap';
import { bleedsOutStanding, squadToCall } from '../bleeds-out';
import { offeredKeys } from '../offered-keys';
import { cubeSize } from '@systems/terrain/blast';
import { BLAST_KNOCK_RADIUS, BURST_RUNE_LENGTH } from '@systems/terrain/constants';
import { type BatchReach, besideDeepWater, besideMagma, boxLevels, boxTiles, type DesignatePlan, DesignateTool, doorsAboutToOpen, drawDesignatePanel, fortressReach, letsIceIn, letsMagmaOut, letsWaterIn, priorityWithWord, rampTopped, rectTiles, stairOverAir, type TilePoint } from '../panels/designate';
import { workedOut } from '../known-ore';
import { marksOn, takeBack, trafficOn, UndoHistory } from '../undo';
import { ideaOf } from '../inspiration';
import { harvestOf } from '../panels/units-harvest';
import { midwinterOf } from '../panels/units-midwinter';
import { bayView } from '../bay-lines';
import { BuildTool, drawBuildPanel } from '../panels/build';
import { BuildingPanel, drawBuildingLines, drawBuildingPanel } from '../panels/building';
import { buildings, confirmThen, type PanelContext, type PlaygroundView } from '../panels/context';
import { cellIcon, panelIcon, rowMark } from '../panels/gfx';
import { drawJobsPanel, JobsPanel, type WaitingOrders } from '../panels/jobs';
import { drawLaborsPanel, LaborsPanel } from '../panels/labors';
import { drawStocksPanel, StocksPanel } from '../panels/stocks';
import { artifactCount } from '../panels/stocks-artifacts';
import { drawUnitsPanel, dwarvesOf, idleCount, UnitsPanel } from '../panels/units';
import { placeOf } from '../panels/units-all';
import { drawZonesPanel, removalConfirm, ZoneTool, zoneList } from '../panels/zones';
import { missingText, ROOM_ZONE, siteOf, sketchText, type RoomActions } from '../panels/rooms';
import type { RoomSite, RoomSketch } from '../room-plan';
import { countStep, drawOrdersPanel, drawWorkshopPanel, OrdersPanel, type PickerPreset } from '../panels/orders';
import { drawAnimalsPanel, AnimalsPanel } from '../panels/animals';
import { drawMoodPanel, moodTierName, MoodPanel } from '../panels/mood';
import { changePopulationCap, drawPopulationPanel, POPULATION_CAP_STEP } from '../panels/population';
import { drawMilitaryPanel, MilitaryPanel } from '../panels/military';
import { drawSortiesPanel, SortiesPanel } from '../panels/sorties';
import { drawThreatsPanel, offersOf, ThreatsPanel } from '../panels/threats';
import { callToAnswer } from '../aim-lines';
import { CivilizationsPanel, drawCivilizationsPanel } from '../panels/civilizations';
import { NOT_FOR_DEPOT } from '../depot-offers';
import { DepotPanel, depotGaps, drawDepotPanel } from '../panels/depot';
import { C, ItemFlag } from '@core/components';
import { CHARGE_POWDER, powderWayText, TRAP_POWDER } from '../powder-warning';
import { blockedTiles, cutBehind, mayPart, sealedBy, wayShutBy, type WayShut } from '../seal-check';
import { CutOffWatch } from '../cut-off';
import { rampsCut } from '../dig-ways';
import { WayHomeWatch } from '../way-home';
import { LeftOut } from '../left-out';
import { PostWatch } from '../post-cut-off';
import { ShutOutWatch } from '../shut-out';
import { openHallNews } from '../open-hall';
import { clickRung, creaturesAt, creatureShown, drawCreatureView, drawItemView, drawTileList, itemShown, itemSummary, itemTitle, looseItemsAt, LookScroll, tileContents, tileListRows, tileTitle, type LookTarget } from '../panels/look';
import { identityLine, isDwarf } from '../panels/look-dwarf';
import { lingererTile } from '../panels/look-lingerer';
import { creatureGone, deathKiller, drawGoneView, itemGone, type GoneState, type LookEnd, type LookFoot } from '../panels/look-gone';
import { standsInRooms } from '../panels/look-artifact';
import { BearerChoice, bearerFootText, drawBearerChoice, isArtifact } from '../panels/look-bearer';
import { isSlab, SlabNameChoice, slabState } from '../panels/slab';
import { drawPastureChoice, moveAllGrazers, PastureChoice, pastureFootText, pastureGrazer } from '../panels/look-pasture';
import type { ItemFilter, ItemsReader } from '@systems/items';
import { drawLogPanel, drawLogStrip, filterLines, LogView, matchLines, type LogFilter } from '../panels/log';
import { clickHit, type CellPointer, type CellWheel, type Screen } from '../screen';
import { stairColumn } from '../stair-column';
import { markHoverPicture, markStatusRow1, speedText, statusDate, statusFields, statusRight, statusRow1, statusFieldSpacing, statusPanelStrip, statusShort, type Speed } from '../status';
import { NotificationFeed } from '../graphical/feed';
import { RaidBanner, type BannerScene } from '../graphical/banner';
import { raidArrival, raidOnMap } from '../raid-lines';
import { Minimap, minimapLayout, type MinimapActions, type MinimapFrame } from '../graphical/minimap';
import { CellsSaved, fitPanel, panelFit, recordsAt, type PanelRecords } from '../graphical/panel-over';
import { drawStockBar, stockBarRect, stockEntries, underStockBar } from '../stock-bar';
import { drawCalendarPanel, weatherColor, weatherField, weatherGlyph, weatherOf } from '../panels/calendar';
import { drawOverlaysPanel, OVERLAY_ROWS, OverlayMenu } from '../panels/overlays';
import { drawHelpPanel, HelpPanel, type HelpTab, type LegendCells } from '../panels/help';
import { DebugPanel, drawDebugPanel, type DebugHost } from '../panels/debug';
import type { Strings } from '../strings';
import { rowText, type ScrollRegion, type Surface } from '../surface';
import { resetFortressState, type UiState } from '../ui-state';
import { treeLanding } from '../bridge-landing';
import { capsIn, captionButtons, captionHits, drawTooltip, editText, keyCells, label, labelRow, scrollKey, typedChar, wrapHang, type DrawnCap } from '../widgets';
import { blockedText, buildingName, commandFocus, dwarvesReach, lockedBetween, pluralName, rejectionText, speciesPlural, unreachableFrom, whimOrder, whimPlaceItem, whimPlaceTile, zoneName, zoneEditorMessage } from '../messages';
import { willUse } from '../will-use';

/** The panels the UI draws itself (24 § Panels: `designate` (03), `log`, `look`), by id and hotkey. */
const UI_PANEL_KEYS: readonly (readonly [id: string, hotkey: string])[] = [
  ['designate', 'd'],
  ['look', 'k'],
  ['log', 'a'],
  // 23 § Compositor step 8, `ui-screens/panels.md` § Overlays (f) (T-M3-08).
  ['overlays', 'f'],
  // `06` § Player-facing behavior: opened from the status bar date; no hotkey (D-103).
  ['calendar', ''],
  ['population', 'p'],
  ['civilizations', 'c'],
  // `ui-screens/panels.md` §§ Help, Debug; their keys are the global `?` and `F12` rows (T-M7-08).
  ['help', '?'],
  ['debug', 'F12'],
  // `fortress-screen.md` § Status row 2: the strip's `[≡] more` opens the list of every panel; no key.
  ['panels', ''],
];

/**
 * The list `[≡] more` opens (`fortress-screen.md` § Status row 2): every fortress panel, the strip's
 * in its order first, then the rest as § Fortress panels lists them, then Help.
 */
export const PANEL_LIST: readonly string[] = [
  'designate', 'build', 'zones', 'orders', 'military', 'labors', 'units', 'jobs', 'stocks', 'look',
  'animals', 'threats', 'sorties', 'civilizations', 'population', 'mood', 'log', 'overlays', 'calendar', 'help',
];

/** The panels the UI draws itself, each titled `ui.panel.<id>.title` from the game's strings. */
export function uiPanels(strings: Strings): PanelSpec[] {
  return UI_PANEL_KEYS.map(([id, hotkey]) => ({ id, title: strings.get(`ui.panel.${id}.title`), hotkey }));
}

/** A panel's default letter (§ Fortress panels): a caption names it, and shows the key the panel has now. */
function defaultHotkey(panel: PanelSpec): string {
  return FORTRESS_PANEL_KEYS.find((p) => p.id === panel.id)?.key ?? panel.hotkey;
}

/** The speeds `+` and `-` step through ("speed up (1× → 2× → 4×)"). */
const SPEEDS: readonly Speed[] = [1, 2, 4];

/** The space bar, as the platform spells it (or as a test writes it). */
function isSpace(press: KeyPress): boolean {
  return press.key === ' ' || press.key === 'Space';
}

/** The commands that give the dwarves work, after which a paused fortress shows `hint_paused` (24 § Hints). */
const PAUSED_HINT_COMMANDS: ReadonlySet<string> = new Set(['Designate', 'DesignateStairwell', 'DesignateHarvest', 'CreateZone', 'PlaceBuilding', 'AddWorkOrder']);

/** The panels a row of Look's tile list or a link opens, whose `Backspace` returns to Look (24 § Inspection). */
const BACK_TO_LOOK_PANELS: readonly string[] = ['building', 'workshop', 'depot', 'zones', 'units'];

/**
 * Drop the marks, click regions and tooltips recorded since `from` that start below `rect`: a panel
 * taller than the rows it has writes past them, and the status rows drawn next repaint those cells,
 * so nothing of it may show there (a key cap's plate over the status bar) or take a click there.
 */
function cutPast(s: Surface, rect: Rect, from: { readonly marks: number; readonly hits: number; readonly tooltips: number }): void {
  const end = rect.row + rect.rows;
  const keep = <T extends { readonly rect: Rect }>(list: T[], start: number): void => {
    const kept = list.slice(start).filter((item) => item.rect.row < end);
    list.splice(start, list.length - start, ...kept);
  };
  keep(s.marks, from.marks);
  keep(s.hits, from.hits);
  keep(s.tooltips, from.tooltips);
}

/** Milliseconds an alert flashes the strip ("the log strip flashes for one second"). */
export const ALERT_FLASH_MS = 1000;

/** Rows `PageUp`/`PageDown` scroll the help and debug lists by (`ui-keymap-and-screens.md` § Panels). */
export const HELP_PAGE_ROWS = 10;

/** Recorded in the saved `hintsShown` once Help has opened on its Start tab in this fortress. */
export const HELP_START = 'help_start';

/**
 * What Look shows (24 § Inspection): the tile list, of the cursor's tile while it is the view and of
 * `tile` in the back history, or one creature or one item held by its id, with its name and the last
 * tile the map showed it on; kept from when it was last seen, for when it is gone: the dim line under
 * the title (`sub`) and an item's carrier (`holder`). Presentation state, not saved.
 */
export type LookSelection =
  | { readonly kind: 'tile'; readonly tile: TileIndex | null }
  | { readonly kind: 'creature' | 'item'; readonly id: EntityId; name: string; last: TileIndex | null; sub?: string; holder?: EntityId };

export { followBox } from '@render/map-view-glyph';

/** The rects the boxes over the map lay out in ({@link FortressScreen}'s `boxesArea`). */
interface BoxesArea {
  readonly under: Rect;
  readonly left: Rect;
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.col === b.col && a.row === b.row && a.cols === b.cols && a.rows === b.rows;
}

/**
 * Look's view keys (24 § Inspection): centre and follow, Look's own only in a creature's or an item's
 * view, and pasture, only in a tame grazer's; in the tile list the letter keeps its other meaning.
 */
export function lookViewLetter(keymap: Keymap, press: KeyPress): boolean {
  const id = keymap.resolve('look_panel', press)?.id;
  return id === 'centre' || id === 'follow_view' || id === 'pasture' || id === 'bury';
}

export interface FortressSettings {
  /** 24: "`auto-pause on danger` setting is on (default on)". */
  autoPauseDanger: boolean;
  autoPauseAlert: boolean;
  hintsEnabled: boolean;
  edgeScrolling: boolean;
  combatLog: 'all' | 'hits only' | 'off';
  /** Where the wheel up over the map takes the view (Settings, T-673); absent, it goes down a level. */
  wheelUp?: 'down a level' | 'up a level';
  /** Graphics mode's minimap and level gauge (Settings' `Minimap`); absent, they show. */
  minimap?: boolean;
  /** Reduced motion: an alert does not flash the strip; its line's `!` marks it (24 § Accessibility and comfort). */
  reducedMotion?: boolean;
}

export interface FortressHost {
  readonly loadSheddingActive?: boolean;
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly ui: UiState;
  /** Help's Legend in glyphs: samples of the map's marks as the compositor draws them. */
  readonly legendCells?: LegendCells;
  /** The dwarves who came with the first wagon (02 § Arrival). Absent outside the app. */
  founders?(): readonly EntityId[];
  submit(command: Command): void;
  speed(): Speed;
  setSpeed(speed: Speed): void;
  pan(dx: number, dy: number): void;
  changeZ(dz: number): void;
  /** Graphics mode frames the map (23 § Graphical mode › Camera) unless `exact`. */
  centerOn(x: number, y: number, z: number, exact?: boolean): void;
  /** The raids panel is open: make the threads of the trial fights ready (27 § The reckoning). */
  readyTrials?(): void;
  /** `Home`: centre on the hearth, or the wagon. */
  home(): void;
  /** `Ctrl` + wheel / `Ctrl+↑↓`: one zoom level in (+1) or out (−1), keeping the ground under the pointer's canvas px `at` in graphics mode. */
  zoom(delta: number, at?: { x: number; y: number }): void;
  /** The map in the display mode (`render/map-view.ts`); absent, the glyph view over `ui` and the layout. */
  mapView?(): MapView;
  /** Canvas device px a cell: where the graphics map's px fall on the cell grid (the raiders' tags). */
  cellPx?(): number;
  /**
   * The interface's scale: a cell's size on screen (CSS px) over that of Interface size 1, 16 px
   * (24 § The minimap and the level gauge: above 1 the minimap keeps its size); absent, 1.
   */
  interfaceScale?(): number;
  /** Whether a page or a dialog lies over the fortress screen (the labor manager, a question); absent, none does. */
  covered?(): boolean;
  /** The layout of the last composed frame. */
  layout(): Layout;
  /** 03's precondition for designating a tile. */
  precondition(i: TileIndex, kind: Designation): boolean;
  /** The panels systems registered (`register.panel`). */
  registeredPanels(): readonly PanelSpec[];
  /** The announcement rows systems registered (`register.announcement`). */
  announcements(): readonly { type: EventType; spec: AnnouncementSpec }[];
  /** A wall clock in milliseconds, for the status hint and the flash (presentation only). */
  now(): number;
  /** A key that changes whenever a tick runs or a command is applied ({@link PanelContext.worldStamp}); absent, panels keep nothing. */
  worldStamp?(): string;
  /** `F5` quick save and `F9` quick load (24 § Input model), when the app offers saving (T-M2-11). */
  quickSave?(): void;
  quickLoad?(): void;
  /** The mute key: music on or off (24 § Music). */
  toggleMusic?(): void;
  gameMenu?(): void;
  /** `Ctrl+S`: the save menu (the game menu with Save chosen). */
  saveMenu?(): void;
  /** The debug panel's timings and its three actions (`ui-screens/panels.md` § Debug). */
  debug?: DebugHost;
  confirm?(id: string, params: Readonly<Record<string, unknown>>, answer: (yes: boolean) => void): void;
  /** Open the labor manager over the fortress, with these dwarves marked or the cursor on one (U-06). */
  laborManager?(open: { readonly marked?: readonly EntityId[]; readonly focus?: EntityId | undefined }): void;
  /** The send screen over the fortress, for a far place; absent while no party can go. */
  sendSortie?(place: string, scouts: boolean): void;
  /** Asks whether the party goes without who is missing (27 § The muster); the hall stands still behind the question. */
  openMuster?(): void;
  /** What the hall's site lacks. */
  siteLacks?(): readonly string[];
  /** The far map over the fortress, on a place; absent without a world map. */
  farMap?(place: string): void;
  /** Open the tale of a raid that is over. */
  openTale?(sortieId: number): void;
  /** The `text_input` dialog: a rename. The answer is the text, or null when cancelled (U-06). */
  prompt?(spec: { readonly title: string; readonly value: string; readonly maxLength: number }, answer: (text: string | null) => void): void;
  /** While a final save is open (view only), the line that says how the fortress ended; null while it plays. */
  viewOnlyLine?(): string | null;
  /** In a playground (24 § Playground): its materials; null or absent in a game. */
  playground?(): PlaygroundView | null;
  /** A playground's clock: an hour later, or the next season. Absent in a game. */
  playgroundTime?(step: 'hour' | 'season'): void;
}

/** 24 § Input model: the skip reason of a shrub a gather box leaves out because no dwarf can reach it. */
const OUT_OF_REACH = 'ui.status.skip.out_of_reach';

/**
 * T-1325: the level of the ground seen down an open tile: the first tile below it, within
 * `LEVELS_VISIBLE_BELOW`, that is not open air, when it is ground to stand on (a floor, a plant's or
 * a boulder's ground, a ramp or stairs) and not a block; null for any other tile or column, a
 * column with liquid in it among them.
 */
export function groundBelow(map: MapReader, tile: TileIndex): number | null {
  if (map.kindAt(tile) !== TileKind.Open || (map.flagsAt(tile) & TileFlag.Discovered) === 0 || map.fluidLevelAt(tile) > 0) return null;
  const { x, y, z } = map.unpack(tile);
  for (let k = z - 1; k >= Math.max(0, z - LEVELS_VISIBLE_BELOW); k -= 1) {
    const i = map.index(x, y, k);
    if ((map.flagsAt(i) & TileFlag.Discovered) === 0) return null;
    const kind = map.kindAt(i);
    if (kind === TileKind.Open) {
      if (map.fluidLevelAt(i) > 0) return null;
      continue;
    }
    return kind === TileKind.Wall || kind === TileKind.Fortification ? null : k;
  }
  return null;
}

/** What stands on soil and keeps a farm plot off it until it is felled. */
const TREE_KINDS: ReadonlySet<TileKind> = new Set([TileKind.Tree, TileKind.Sapling]);

/** The powder an order takes from stock, and how many units of it. */
interface PowderOrder { readonly filter: ItemFilter; readonly count: number }

/** The events that may have settled what waits for the player, or begun it: a zone, a building, a burial, a death, an order. */
const SETTLES_A_WANT: ReadonlySet<string> = new Set(['ZoneChanged', 'BuildingPlaced', 'BuildingCompleted', 'BuildingRemoved', 'Buried', 'CreatureDied', 'PatientAdmitted', 'PatientDischarged']);

export class FortressScreen implements Screen {
  /** What waits for the player as last asked, and in which hour; null: ask again (not saved). */
  private wantsNow: { hour: number; list: readonly LogLine[] } | null = null;
  readonly id = 'fortress' as const;
  readonly tool = new DesignateTool();
  /** What `Ctrl+Z` takes back, newest last ({@link UndoHistory}). */
  readonly history = new UndoHistory();
  /** `Ctrl+Z` came before the tick that places the last thing: it is taken back when that tick has run. */
  private undoDue = false;
  readonly build = new BuildTool();
  readonly zones = new ZoneTool();
  readonly stocks = new StocksPanel();
  readonly units = new UnitsPanel();
  readonly jobs = new JobsPanel();
  readonly labors = new LaborsPanel();
  readonly orders = new OrdersPanel();
  readonly animals = new AnimalsPanel();
  readonly mood = new MoodPanel();
  readonly military = new MilitaryPanel();
  readonly threats = new ThreatsPanel();
  readonly sorties = new SortiesPanel();
  readonly civilizations = new CivilizationsPanel();
  readonly depot = new DepotPanel();
  /** The building panel: a click on any building that is not a workshop or a depot (U-05). */
  readonly building = new BuildingPanel();
  workshopId = 0;
  /** The shift state of the click being handled (the labor grid's "shift-click: whole column"). */
  private clickShift = false;
  readonly log: AnnouncementLog;
  readonly hints: HintEngine;
  readonly settings: FortressSettings = { autoPauseDanger: true, autoPauseAlert: false, hintsEnabled: true, edgeScrolling: false, combatLog: 'hits only', wheelUp: 'down a level' };
  /** What Look shows: the tile list or a creature (24 § Inspection). */
  lookAt: LookSelection = { kind: 'tile', tile: null };
  /** The views Look's `Backspace` returns to, the newest last; a look opened from the map, a list or a log line starts it afresh. */
  readonly lookBack: LookSelection[] = [];
  /** How far Look's view is scrolled (24 § Inspection). */
  readonly lookView = new LookScroll();
  /** Follow (24 § Inspection, `[f]`): the view keeps the creature or the item Look shows inside the middle half of the map. */
  lookFollow = false;
  /** The tile a click on the map has just opened a panel on, for the frame that lays the panel out to move the view off it (24 § Panels). */
  private clickedOpen: TilePoint | null = null;
  /** A side panel was opened by a key since the last frame (24 § Panels): the frame keeps the map cursor in the map view. */
  private keyOpened = false;
  /** A press that was the click ladder's click: its tile, kept out from under the panel on the release unless the press dragged a selection. */
  private pressOpen: TilePoint | null = null;
  /** A tame grazer's pasture picker in its view (24 § Inspection, `[p]`). */
  readonly lookPasture = new PastureChoice();
  /** An artifact's view choosing who bears it (16 § Bearing an artifact). */
  readonly lookBearer = new BearerChoice();
  /** Whose name is cut in the blank slab whose view is open (14 § Burial, A name on a slab). */
  readonly lookSlabName = new SlabNameChoice();
  /** How the things Look shows or can go back to ended: a death with its cause and body, an item's destruction (24 § Inspection). */
  private readonly lookEnds = new Map<EntityId, LookEnd>();
  logFilter: LogFilter = 0;
  /** The log panel's selected entry and scroll, in entries. */
  readonly logView = new LogView();
  /** Graphics mode: the newest alert and danger lines as cards over the map (24 § Graphical interface). */
  readonly feed = new NotificationFeed(() => this.standing());
  /** Graphics mode: the alert moment, a raid's banner, the red edges and the raiders' tags (24 § Graphical interface). */
  readonly banner = new RaidBanner();
  /** Graphics mode: the minimap and the level gauge over the map's bottom right (24 § Graphical interface). */
  readonly minimap = new Minimap();
  /**
   * Whether Look was opened from the log by a go-to or `[v]` (T-679): the log then keeps its choice and
   * its filter for the way back (`a`, or `Backspace` with no view before), until another panel opens.
   */
  private lookFromLog = false;
  /**
   * Look's views kept by a building's or a zone's panel opened from Look (a row of the tile list, a
   * link), the one it came from last: `Backspace` there returns to it. Opening any panel ends it.
   */
  private panelBack: LookSelection[] | null = null;
  /**
   * The Workshop panel that opened Orders (`[n]`, a recipe, `[o]`, `[f]`), and the Look views it kept:
   * `Esc` from Orders goes back to it. Opening any other panel ends it.
   */
  private ordersBack: { readonly workshop: EntityId; readonly look: LookSelection[] | null } | null = null;
  /** The overlays panel (T-M3-08). */
  readonly overlayMenu = new OverlayMenu();
  /** The help and debug panels (T-M7-08). */
  readonly help: HelpPanel;
  readonly debugPanel = new DebugPanel();
  /**
   * The tile under the mouse, for the hover line and the graphical map's hover outline: worked out
   * from the pointer as it moves and again at each draw, so a camera that moves under a still pointer
   * moves it too; null off the map and over a box drawn on it ({@link hoverOf}).
   */
  hover: TileIndex | null = null;
  /** Whether the last look at the screen needed the keyboard cursor (a tool armed or a panel picking). */
  private cursorNeeded = false;
  /** Whether the cursor was on the map at the last look: a tool or a picking panel needed it, or the look panel showed it. */
  private cursorWasShown = false;
  /** Where the cursor was at the last look, to tell a cursor that has been placed since from one left over. */
  private cursorSeen: { x: number; y: number } | null = null;
  /** A danger line shown until any key dismisses it. */
  pinned: LogLine | null = null;
  /** The lines held on the strip or that the game has stopped for, until the next key or click: the letters they offer are the main screen's ({@link offeredBy}). */
  private offers: LogLine[] = [];
  /** The fight the deaths belong to: its first pauses, the later ones count the fallen (24 § Announcements and the log). */
  private readonly fights = new FightWatch();
  /** The stores under their marks, looked at once a game hour (24 § Announcements and the log, Drink runs low). */
  private readonly lowWatch = new StockWatch();
  /** The dwarves shut outside as a way in closes (24 § Announcements and the log, Shut outside). */
  private readonly shutOut = new ShutOutWatch();
  private readonly posts = new PostWatch();
  private readonly leftOut = new LeftOut();
  /** Those kept from the drink or the food by something built, shut or dug away (24 § Announcements and the log, Cut off). */
  private readonly cutOff = new CutOffWatch();
  /** Those in a part with no way home that nobody shut on purpose (24 § Announcements and the log, No way home). */
  private readonly wayHome = new WayHomeWatch();
  /** How many ramps the box being drawn leaves with no way up; looked at anew when the box changes, and each `SEAL_PREVIEW_TICKS`. */
  private rampPreview: { key: string; n: number } = { key: '', n: 0 };
  /** What the build tool's placement would shut in or out, for the status row; looked at anew when the placement changes, and each `SEAL_PREVIEW_TICKS`. */
  private sealPreview: { key: string; text: string } = { key: '', text: '' };
  /** The fire that the powder for a blast trap or a charge under the pointer would pass; kept as {@link sealPreview} is. */
  private powderPreview: { key: string; text: string } = { key: '', text: '' };
  /** The status row shows a {@link sealPreview} or a {@link powderPreview} in words now. */
  private sealShown = false;
  private flashUntil = 0;
  /** The refusals already told of the orders one key press gives, while it gives them; null between presses. */
  private refusedInPress: Set<string> | null = null;
  private message: { text: string; until: number; alert: boolean } | null = null;
  /** A refused station or patrol tile put its notice up; the pointer moving takes it down so the prompt returns. */
  private pickRefused = false;
  /** The scrollbar a held button is dragging, or null. */
  private scrollDrag: ScrollRegion | null = null;
  private noticeGhost: string | null = null;
  private dragging = false;
  /**
   * `ui-keymap-and-screens.md` § Mouse: "Left drag | with no tool: select a rectangle (then
   * `Delete`, forbid, dump, move to depot)". Presentation only, never saved (D-200).
   */
  selection: { a: TilePoint; b: TilePoint } | null = null;
  private selecting: TilePoint | null = null;
  /** A middle drag, or a left one with `Space` held (`left`), which pans the map. */
  private middle: { col: number; row: number; px?: number | undefined; py?: number | undefined; left?: boolean } | null = null;
  /**
   * `Space` pressed where it pauses and not yet released, when the platform reports its release:
   * the pause waits for the release, and a left press on the map meanwhile (`dragged`, a pan) cancels
   * it (24 § Input model, Mouse: `Space` + left drag pans).
   */
  private spacePause: { dragged: boolean } | null = null;
  /**
   * Graphics mode: a left press with no tool and no panel picking, which pans when it is dragged
   * (D-255) and is the click ladder's click when it is released where it was pressed.
   */
  private pressPan: { at: TilePoint; px: number; py: number; lastX: number; lastY: number; moved: boolean } | null = null;
  /**
   * Graphics mode: a `Shift` + left press with no tool, which selects when it is dragged; it is the
   * click ladder's click only when it is released having selected nothing, so no panel opens over the drag.
   */
  private pressSelect: TilePoint | null = null;
  /** When the wheel last turned a list (24 § Input model, Wheel). */
  private listWheel = -Infinity;
  /**
   * In a playground, the erase tool is armed (24 § Playground): a left press on the map starts a box
   * (`eraseFrom`, drawn as the selection) and its release erases what the box covers.
   */
  erasing = false;
  private eraseFrom: TilePoint | null = null;
  /** The glyph view of a host that gives none (the tests' hosts). */
  private glyphView: GlyphMapView | null = null;
  private lastSpeed: Speed = 1;
  /** Whether a tick has run since the fortress was entered (embarked or loaded); not saved. */
  private ranSinceEntered = false;
  /** The cells of the speed glyph on row 1: a right click there steps the speed. */
  private speedRegion: Rect | null = null;
  private last: Surface | null = null;
  /** Where the log strip was drawn on that frame. */
  private logRect: Rect | null = null;
  pointer: { col: number; row: number; px?: number | undefined; py?: number | undefined } | null = null;
  private registered = false;
  /**
   * Where the last frame drew the parts of the screen a tutorial step can highlight
   * (`ui-screens/menus-and-world.md` § Tutorial): `z`, `speed` and `menu` on status row 1,
   * `strip:<panel>` for an entry of the hotkey strip, `panel:<panel>` for an open panel's title row.
   */
  readonly landmarks = new Map<string, Rect>();

  constructor(
    private readonly host: FortressHost,
    private readonly keymap: Keymap,
    private readonly strings: Strings,
  ) {
    this.log = new AnnouncementLog(strings, host.registry, this.ui, () => host.debug?.seed() ?? '');
    this.hints = new HintEngine(host.registry, host.ui, this.log);
    this.persons = new Persons(host.registry, () => this.ui.persons, () => host.founders?.() ?? []);
    this.help = new HelpPanel(host.registry, keymap, strings, host.legendCells);
  }

  get ui(): UiState {
    return this.host.ui;
  }

  /** The columns of the map view's left that the tutorial's box covers: the banner and the cards stand beside it. */
  leftTaken = 0;

  /** What the T-M2-09 panels reach. */
  get ctx(): PanelContext {
    const host = this.host;
    return {
      readers: host.readers,
      registry: host.registry,
      strings: this.strings,
      submit: (c) => host.submit(c),
      focusOn: (t, exact) => {
        this.focusOn(t, exact);
        this.markTile(t);
      },
      look: (t) => {
        const map = host.readers.map;
        this.focusOn(t);
        this.look({ x: t % map.w, y: Math.floor(t / map.w) % map.h, z: Math.floor(t / (map.w * map.h)) });
      },
      openPanel: (id) => this.openPanel(id),
      placeWish: () => { this.placeWish(); },
      orderWish: () => { this.orderWish(); },
      inspect: (id) => this.inspectCreature(id),
      inspectItem: (id) => {
        const tile = host.readers.has('13') ? host.readers.of<ItemsReader>('13').tileOf(id) : -1;
        if (tile >= 0) this.focusOn(tile);
        this.showItem(id, 'fresh');
      },
      shiftClick: () => this.clickShift,
      notice: (text, alert) => this.notice(text, alert),
      clearNotice: () => this.clearNotice(),
      orderMore: (recipeId, quantity, material) => this.openOrder({ recipeId, quantity, material }),
      paused: () => host.speed() === 0,
      noPathClock: () => this.hints.noPathClock(),
      lastSaid: (line) => this.ui.voices.told[line]?.at(-1),
      ...(host.worldStamp === undefined ? {} : { worldStamp: () => host.worldStamp?.() ?? '' }),
      shiftLetters: this.keymap.shiftLetters(this.keyContexts()),
      ...(host.confirm === undefined ? {} : {
        confirm: (id: string, params: Readonly<Record<string, string | number>>, run: () => void): void => {
          host.confirm?.(id, params, (yes) => { if (yes) run(); });
        },
      }),
      ...(host.laborManager === undefined ? {} : { laborManager: (open) => host.laborManager?.(open) }),
      ...(host.sendSortie === undefined ? {} : { sendSortie: (place, scouts) => host.sendSortie?.(place, scouts) }),
      ...(host.openMuster === undefined ? {} : { openMuster: () => host.openMuster?.() }),
      ...(host.siteLacks === undefined ? {} : { siteLacks: () => host.siteLacks?.() ?? [] }),
      ...(host.farMap === undefined ? {} : { farMap: (place) => host.farMap?.(place) }),
      ...(host.openTale === undefined ? {} : { openTale: (sortieId) => host.openTale?.(sortieId) }),
      ...(host.prompt === undefined ? {} : { prompt: (spec, answer) => host.prompt?.(spec, answer) }),
      ...(this.playground === null ? {} : { playground: this.playground }),
      ownKey: (key, shift = false) => {
        this.syncCursor();
        this.ownPanelKey(this.ui.panel, { key, repeat: false, shift, ctrl: false, alt: false, meta: false });
        this.syncCursor();
      },
    };
  }

  /** Whether hints show: as the setting says, and never in a playground (24 § Playground). */
  private get hintsOn(): boolean {
    return this.settings.hintsEnabled && this.playground === null;
  }

  /** The running playground's view, or null in a game (24 § Playground). */
  private get playground(): PlaygroundView | null {
    return this.host.playground?.() ?? null;
  }

  /**
   * The letters that open panels now: the keymap's `fortress_panel` rows and any registered panel's
   * own letter. Inside a panel that has a key on one of them, the panel's key comes first (D-253).
   */
  panelLetters(): Set<string> {
    const out = this.keymap.panelLetters();
    // `panels()` gives a registered panel the key it is bound to now, or its own letter when unbound.
    for (const panel of this.panels()) if (/^[a-z]$/.test(panel.hotkey)) out.add(panel.hotkey);
    return out;
  }

  /**
   * The contexts of the keys the open panel's code reads as their defaults (`ui-keymap-and-screens.md`
   * § Keymap), the most specific first: the panel's own (a selected zone's inspector before the zone
   * types), the map selection's, then the list keys every panel shares.
   */
  keyContexts(): KeyContext[] {
    const out: KeyContext[] = [];
    const panel = this.ui.panel;
    // Zones shows its menu or a zone's settings in its place, never both: the kinds' letters are the menu's only (T-680).
    const own = panel === 'zones' && this.zones.inspects(this.host) ? 'zone_inspector'
      // The bedroom kind has its own settings in the menu's place (`rooms.ts`).
      : panel === 'zones' && this.zones.planning ? 'room_plan'
      // An idea's page stands in the place of the Units table, whose keys wait (10 § Inspiration).
      : panel === 'units' && this.units.openedIdea(this.host) !== undefined ? 'inspiration'
      : panel === 'units' && (this.units.openedFeast(this.host) !== null || this.units.openedHarvest(this.host) !== null) ? 'midwinter'
      : panel === null || panel === 'threats' ? undefined : PANEL_CONTEXTS[panel];
    if (own !== undefined) out.push(own);
    if (panel === 'threats') {
      // Threats has keys only while raiders shut in wait for an answer (18 § Party AI, Shut in), or a captain for a dwarf who can be sent (§ What an old hall is worth); else `s` is Stocks.
      if (offersOf({ readers: this.host.readers, registry: this.host.registry, strings: this.strings }).length > 0) out.push('raiders_offer');
      if (callToAnswer(this.strings, this.host.registry, this.host.readers) !== null) out.push('threats_panel');
    }
    if (this.selection !== null) out.push('selection');
    if (panel !== null) out.push('panel');
    return out;
  }

  /** The contexts a caption's keys are read in: the panel's, then the map, global and panel-letter keys. */
  private labelContexts(): KeyContext[] {
    return [...this.keyContexts(), 'map', 'global', 'fortress_panel'];
  }

  /**
   * `Space` marks a row where a list is a multi-select (the units table, the squad's add and
   * remove lists) instead of pausing: UI audit § 3 "`Space` to mark rows" (D-247).
   */
  private markKey(): boolean {
    if (!this.ui.sidebar) return false;
    if (this.ui.panel === 'units' && this.units.tab === 0 && !this.units.editing && this.units.choice === null && this.units.idea === null && this.units.page === null && this.units.ideas === null) {
      this.units.toggleMark(this.ctx);
      return true;
    }
    if (this.ui.panel === 'military') return this.military.toggleMark(this.ctx);
    return false;
  }

  /** The tool whose rectangle the map shows: the designate or the zone tool. */
  private rectTool(): { anchor: TilePoint | null; end: TilePoint | null } | null {
    if (this.tool.active) return this.tool;
    if (this.zones.active) return this.zones;
    return null;
  }

  /** Any map tool is active. */
  get toolActive(): boolean {
    return this.tool.active || this.build.active || this.zones.active;
  }

  /** Every panel: the UI's own and the registered ones, by hotkey. */
  panels(): PanelSpec[] {
    const out = uiPanels(this.strings);
    for (const p of this.host.registeredPanels()) if (!out.some((q) => q.id === p.id)) out.push(p);
    return out.map((panel) => {
      // A panel's title is `ui.panel.<id>.title` when the strings table has it
      // (`ui-screens/fortress-screen.md` § Strings), otherwise the registered one.
      const key = `ui.panel.${panel.id}.title`;
      const titled = this.strings.has(key) ? { ...panel, title: this.strings.get(key) } : panel;
      // Help and Debug are bound in the global context (`?`, `F12`), the rest in `fortress_panel`.
      const binding = this.keymap.bindings.find((entry) => entry.context === 'fortress_panel' && entry.id === panel.id)
        ?? this.keymap.bindings.find((entry) => entry.context === 'global' && entry.id === panel.id);
      return binding ? { ...titled, hotkey: keyLabel(binding.spec) } : titled;
    });
  }

  private ensureRegistered(): void {
    if (this.registered) return;
    this.log.register(this.host.announcements());
    this.registered = true;
  }

  /** What the hours of the last days showed, for the lines of the quiet weeks (24 § Announcements and the log); begun anew by a load. */
  private days = new DayWatch();

  /** What the hall tells of each of its dwarves (24 § Inspection), from these readers on. */
  readonly persons: Persons;

  // ---------- events ----------

  /**
   * The presentation subscriber of 24 § Events consumed: every event through the announcement
   * registry; `CommandRejected` "shows the reason in the status bar for two seconds".
   */
  onEvents(events: readonly GameEvent[]): void {
    this.ensureRegistered();
    const readers = this.host.readers;
    this.persons.attach(readers);
    // Who did what is known before it is told: a death's epitaph, the names of the Night of Names.
    const lastOfFirst = this.persons.onEvents(events, readers);
    const arrivals = new Map<string, { line: LogLine; count: number; plural: string }>();
    const merges = new Map<EntityId, EntityId>();
    const refused = this.refusedInPress ?? new Set<string>();
    for (const event of events) {
      if (SETTLES_A_WANT.has(event.type)) this.wantsNow = null;
      this.orders.onEvent(event);
      this.noteLookEnd(event);
      if (event.type === 'ItemMerged') merges.set(Number(event['id'] ?? 0), Number(event['into'] ?? 0));
      if (event.type === 'VeinFound') {
        const material = (event as unknown as { material?: string }).material;
        if (material !== undefined && this.host.registry.table<{ id: string; deepsilver?: boolean }>('minerals').byId(material)?.deepsilver === true) this.ui.deepFound = true;
      }
      if (event.type === 'CommandRejected') {
        // `command-catalog.md` § Rejection reasons, made specific where the command tells more
        // (D-U4); 24 § Announcements: the status row shows it and the log keeps it as an alert
        // with the command's focus.
        const e = event as unknown as { reason: string; command?: Command };
        if (e.command?.type === 'PlaceBuilding') this.build.clearPlacement();
        const reason = rejectionText(this.ctx, e.command, String(e.reason));
        // An order given to a group of jobs is one order: one line for each reason, however many it is refused for.
        const told = `${e.command?.type ?? ''}:${reason}`;
        if (refused.has(told)) continue;
        refused.add(told);
        const text = this.strings.get('ui.status.rejected', { reason });
        this.notice(text);
        this.log.append('alert', text, readers.calendar.tick, commandFocus(readers, e.command));
        this.flashUntil = this.host.now() + ALERT_FLASH_MS;
        continue;
      }
      // One line per dangerous species in a batch: "A wolf has come to the valley.", "3 wolves have come to the valley.".
      const species = event.type === 'AnimalSpawned' ? String(event['species']) : '';
      const group = species === '' ? undefined : arrivals.get(species);
      if (group !== undefined) {
        group.count += 1;
        group.line.text = this.strings.get('announce.dangerous_arrived_many', { count: group.count, species: group.plural });
        group.line.key = 'announce.dangerous_arrived_many';
        continue;
      }
      if (event.type === 'ZoneChanged' && event['change'] === 'created' && this.pendingZone !== null && event['zoneType'] === this.pendingZone.type &&
        !this.pendingZone.known.has(Number(event['zoneId']))) {
        // A drag made while time runs: its zone exists from this tick's command phase.
        this.zoneMade(Number(event['zoneId']));
      }
      // 13 § Rot, 15 § Registrations and 17 § Player-facing behavior: once a day, the alert before
      // food rots, the alert of the unburied dead and the hospital's (24 § Announcements and the log).
      if (event.type === 'PatientAdmitted') this.ui.patientSeen = true;
      if (event.type === 'CropHarvested') this.ui.cropHarvested = true;
      if (event.type === 'HourPassed') this.fights.hour(readers, readers.calendar.tick, this.log.lastBlow);
      if (event.type === 'HourPassed') for (const cavern of this.warned) if (!beastsAbout(readers, cavern)) this.warned.delete(cavern);
      // 16 § Combat log: a blow opens or refreshes the fortress's engagement line, whatever the
      // combat log setting, which chooses only the blows the Combat tab lists.
      const fight = this.log.engage(event, readers, readers.calendar.tick);
      const blows = event.type !== 'AttackResolved' || this.settings.combatLog === 'all' || (this.settings.combatLog === 'hits only' && event['outcome'] === 'hit');
      const lines = !blows ? []
        : event.type === 'DayPassed' ? [this.log.rotAlert(readers, readers.calendar.tick, this.ui.cropHarvested), this.log.foodOrderAlert(readers, readers.calendar.tick, this.ui), this.log.unburiedAlert(readers, readers.calendar.tick),
          this.log.hospitalAlert(readers, readers.calendar.tick, this.ui.patientSeen), this.log.woundedAlert(readers, readers.calendar.tick), this.log.alertStillUp(readers, readers.calendar.tick), this.log.wealthFellAlert(readers, readers.calendar.tick, this.ui), this.log.newcomersAlert(readers, readers.calendar.tick), this.log.placedWaitAlert(readers, this.ui.onceTold, readers.calendar.tick), this.log.bedsWaitAlert(readers, this.ui.onceTold, readers.calendar.tick), this.log.toolOutAlert(readers, this.ui.onceTold, readers.calendar.tick), ...this.log.herdAlerts(readers, readers.calendar.tick), ...this.log.hiveAlerts(readers, this.ui.onceTold, readers.calendar.tick), ...this.log.fishingAlerts(readers, readers.calendar.tick), this.log.herdWinterNote(readers, readers.calendar.tick), this.log.looseGoodsNote(readers, this.ui, readers.calendar.tick), this.log.namedWaitNote(readers, this.ui.onceTold, readers.calendar.tick), this.log.plotWaitNote(readers, this.ui.onceTold, readers.calendar.tick)]
        : event.type === 'HourPassed' ? [this.log.announce(event, readers, readers.calendar.tick, this.ui.onceTold), this.drinkLine(), this.log.careKeptAlert(readers, this.ui.onceTold, readers.calendar.tick), ...this.log.bleedsOutAlerts(readers, this.ui.onceTold, readers.calendar.tick)]
        : [this.log.announce(event, readers, readers.calendar.tick, this.ui.onceTold)];
      for (const done of fight === null ? lines : [fight]) {
        if (done === null) continue;
        // 03 § Caverns: a breach marks its tile on the map, and the threats panel says where it is.
        if ((event.type === 'CavernBreached' || event.type === 'CavernOpened') && typeof event['tile'] === 'number') {
          const cavern = Number(event['cavern']);
          const breaches: [number, number][] = [...this.ui.breaches.filter(([c]) => c !== cavern), [cavern, event['tile']]];
          this.ui.breaches = breaches.sort((a, b) => a[0] - b[0]);
          this.markTile(event['tile']);
        }
        if (event.type === 'CavernHallSeen' && typeof event['tile'] === 'number') this.markTile(event['tile']);
        this.greatMoment(event, done);
        if (event.type === 'AnimalSpawned' && done.severity === 'alert') {
          const row = this.host.registry.table<{ id: string; name: string; plural?: string }>('creatures').byId(species);
          arrivals.set(species, { line: done.line, count: 1, plural: row === undefined ? pluralName(species.replace(/_/g, ' ')) : speciesPlural(row) });
          // The first sighting pauses once per fortress, as a first raid does; later ones never do.
          if (!this.ui.wildlifeAlerted) {
            this.ui.wildlifeAlerted = true;
            if (this.settings.autoPauseDanger) {
              this.host.setSpeed(0);
              this.notice(this.keymap.relabel(this.strings.get('ui.status.beast_there'), this.labelContexts()));
            }
          }
        }
        // T-741: a standing alert folded into its line of the day before is no news: no flash, no pause.
        // T-1889: a fight that has stopped the game before, or that guards hold at their post, does what an alert does.
        if ((done.severity === 'alert' && done.folded !== true) || done.held === true) {
          this.flashUntil = this.host.now() + ALERT_FLASH_MS;
          if (this.settings.autoPauseAlert) this.stopFor(done.line);
        }
        // 24 § Announcements and the log: a later death of a fight that paused at its first is told, counted, without a pause.
        if (done.severity === 'danger' && event.type === 'CreatureDied' && this.laterFightDeath(event, done.line)) {
          this.flashUntil = this.host.now() + ALERT_FLASH_MS;
          continue;
        }
        if (done.severity === 'danger' && done.folded !== true && done.held !== true) {
          if (raidArrival(event as Readonly<Record<string, unknown>>)) this.banner.open(Number(event['partyId'] ?? 0), done.line);
          this.hold(done.line);
          // 24 § Announcements and the log, Starving: the day's line paused as an alert, and does no less in red.
          if (this.settings.autoPauseDanger || (event.type === 'Starving' && this.settings.autoPauseAlert)) this.host.setSpeed(0);
          if (done.focus !== undefined) this.focusLine(done.focus);
        }
      }
    }
    // 14 § Burial, The remembered: the last of those who came with the wagon has a line of their own, after that of the death.
    if (lastOfFirst !== null) this.log.append('note', this.strings.get('announce.last_of_first', { name: lastOfFirst }), readers.calendar.tick, undefined, undefined, 'announce.last_of_first');
    // T-1827: who sits there by now; and stone too good for what comes.
    this.log.followEvening(readers);
    // 03 § Discovery, The last of an ore.
    for (const out of workedOut(events, readers, this.host.registry)) this.log.append('note', this.strings.get('announce.vein_worked_out', { ore: out.ore }), readers.calendar.tick, out.tile, undefined, 'announce.vein_worked_out');
    if (events.some((event) => event.type === 'TradeCompleted')) this.log.fineStoneNote(readers, readers.calendar.tick);
    // The same section, Quiet weeks: once all else of the hour is told, and only if there was nothing of anybody.
    if (events.some((event) => event.type === 'HourPassed')) {
      const out = this.leftOut.hour(readers, dwarvesOf(this.ctx));
      if (out !== null) this.log.append('note', this.strings.get('ui.status.unreachable.left', { n: out.length }), readers.calendar.tick, out[0]);
      if (this.log.hallCanWorkAlert(readers, readers.calendar.tick) !== null) this.flashUntil = this.host.now() + ALERT_FLASH_MS;
      this.days.hour(readers);
      const said = quietEvening({ readers, registry: this.host.registry, strings: this.strings }, this.days, this.ui.quiet, this.log.lines, this.host.debug?.seed() ?? '');
      if (said !== null) this.log.quiet(said, readers);
    }
    // 24 § Announcements and the log, Shut outside: read once the batch is over, when the labels know of every lock.
    const shut = this.shutOut.check(events, readers);
    const line = shut === null ? null : this.log.shutOutAlert(readers, shut, readers.calendar.tick);
    // The same section, Cut off from the post: one line for an alarm (T-1888).
    const posts = this.posts.check(events, readers, () => this.log.postCutOffTold());
    const post = posts === null ? null : this.log.postCutOffAlert(readers, posts, readers.calendar.tick);
    // The same section, No way home: asked each game hour. Whom it names, Cut off leaves to it.
    const stuck = this.wayHome.check(events, readers, this.host.registry, (ids) => this.log.noWayHomeTold(ids, readers.calendar.tick));
    if (stuck !== null) this.log.noWayHomeNote(readers, stuck, readers.calendar.tick);
    // The same section, Cut off: asked each game hour, of what was built, shut or dug away since.
    const cut = this.cutOff.check(events, readers, new Set([...this.shutOut.told, ...this.wayHome.told]), (tiles) => this.log.cutOffTold(tiles));
    const cutSaid = cut === null ? null : this.log.cutOffAlert(readers, cut, readers.calendar.tick);
    // 18 § Player-facing behavior, The hall lies open: asked once as the Hearth alert is raised or a raid is announced under it,
    // as the first Lock on alert door is set, and as a dig opens a hall that could be shut.
    const open = openHallNews(events, readers, this.ui);
    const openSaid = open === null ? null : this.log.openHallAlert(readers, open.open, readers.calendar.tick, open.says, open.set);
    // The great moments: the hall's first bar and first forged piece flash and offer the way there, and never pause.
    if (this.log.firstMetalAlerts(events, readers, this.ui.onceTold, readers.calendar.tick).length > 0) this.flashUntil = this.host.now() + ALERT_FLASH_MS;
    // 10 § The Thane's whim: the piece the wish waits for is made, and only has to be placed.
    if (this.log.wishMadeAlerts(events, readers, readers.calendar.tick).length > 0) this.flashUntil = this.host.now() + ALERT_FLASH_MS;
    // 17 § Player-facing behavior, a bed too far off: a flash beside the wounded's own line, which pauses if the player will have it.
    if (this.log.farBedAlert(events, readers, this.ui.onceTold, readers.calendar.tick) !== null) this.flashUntil = this.host.now() + ALERT_FLASH_MS;
    if (line !== null || cut !== null || open !== null || (post !== null && post.folded !== true)) {
      this.flashUntil = this.host.now() + ALERT_FLASH_MS;
      if (this.settings.autoPauseAlert) this.stopFor(...[line, cutSaid, openSaid, post].flatMap((said) => (said === null ? [] : [said.line])));
    }
    // T-1732: a dwarf bleeding before a locked door is a danger line like any other; in a fight the first of an alert is, and the others go to the log (T-1889).
    if (events.some((event) => event.type === 'AlertChanged')) this.fights.alertChanged();
    if (line?.severity === 'danger' && this.fights.first('shut_out', readers, readers.calendar.tick, this.log.lastBlow)) {
      this.hold(line.line);
      if (this.settings.autoPauseDanger) this.host.setSpeed(0);
      if (line.focus !== undefined) this.focusLine(line.focus);
    }
    // T-684: a line naming a stack that merged names the stack it joined.
    if (merges.size > 0) this.log.followMerges(merges);
    this.hints.onEvents(events, readers, this.hintsOn);
    if (this.undoDue) this.undo();
  }

  /**
   * 24 § Announcements and the log, The great moments (T-1637): the first sight of a cavern or of the inside of a sealed vault pauses, holds its
   * line and takes the view there; the call to the midwinter feast slows the game to normal speed and takes the view to
   * the hall (T-1804: how it went is told hours later). Either pauses or slows while one of the auto-pause settings is on, and the view stays where it is
   * for a player in the middle of something ({@link occupied}).
   */
  private greatMoment(event: GameEvent, done: Announced): void {
    // 27 § The muster: a question to the player. With both pauses off nothing stops: the line says what comes of no answer.
    // 05 § Player-facing behavior: a fire that spreads takes the view there, once.
    if (event.type === 'FireSpread' && done.severity === 'alert' && done.focus !== undefined && !this.occupied()) this.focusLine(done.focus);
    if (event.type === 'SortieShort' && (this.settings.autoPauseDanger || this.settings.autoPauseAlert)) this.host.openMuster?.();
    // 27 § The tale: somebody died on a raid. The hall stops for it, with the tale a key away.
    const fell = event.type === 'SortieReturned' && done.line.tale !== undefined && Array.isArray(event['dead']) && event['dead'].length > 0;
    // T-1827: what goes on for an hour or an evening. The game stops once as it begins, and goes on at normal speed, with a key to go there.
    const evening = event.type === 'EmbersLifted' || event.type === 'HarvestCalled' || event.type === 'MidwinterCalled';
    // 17 § Player-facing behavior: a dwarf bleeds with nothing to bandage it, and only the player can find it something. Once a patient.
    const bleeds = event.type === 'NoDressing' && this.firstUndressed(Number(event['id'] ?? 0));
    // 18 § Player-facing behavior, Keep out (T-1838): a beast is about in a cavern where one of ours is, and two hours are a second at full speed.
    const below = event.type === 'MonsterSpawned' ? this.warnedBelow(event) : 0;
    if (below === 0 && event.type !== 'CavernBreached' && event.type !== 'VaultOpened' && event.type !== 'DeepsilverMined' && !evening && !bleeds && event.type !== 'RaidersOffer' && !fell) return;
    if (this.settings.autoPauseDanger || this.settings.autoPauseAlert) {
      // 18 § Party AI, Shut in: a question that only the player can answer, and a life hangs on it.
      if (evening && this.host.speed() > 1) this.host.setSpeed(1);
      this.hold(done.line);
      this.host.setSpeed(0);
      if (evening) done.line.text += this.strings.get('announce.watch_paused');
      if (below !== 0) done.line.text += this.strings.get('announce.keep_out.stopped');
    } else if (evening) done.line.text += this.strings.get('announce.watch');
    if (below !== 0) {
      const at = this.host.readers.entities.get(below, C.Position);
      if (at !== undefined && !this.occupied()) this.focusLine(this.host.readers.map.index(at.x, at.y, at.z));
      return;
    }
    if (done.focus === undefined || this.occupied()) return;
    // 03 § Sealed vaults: the middle of a tomb is its coffin, which no mark is to hide.
    if (event.type === 'VaultOpened') this.focusOn(done.focus);
    // 10 § The harvest evening: the view goes there, and the fire is mark enough.
    else if (event.type === 'HarvestCalled') this.focusOn(done.focus);
    else this.focusLine(done.focus);
  }

  /** The caverns whose beasts have stopped the clock for one of ours below; each until nothing is about there. */
  private readonly warned = new Set<number>();

  /** Whom of ours the first line of a danger in a cavern finds below; 0 when there is nobody, or the clock has stopped for it. */
  private warnedBelow(event: GameEvent): EntityId {
    const cavern = Number(event['cavern'] ?? 0);
    if (!['woke', 'came', 'way'].includes(String(event['how'])) || this.warned.has(cavern)) return 0;
    const below = inDangerBelow(this.host.readers, cavern);
    if (below !== 0) this.warned.add(cavern);
    return below;
  }

  /** Whose lack of a dressing has stopped the clock, by dwarf and admission. */
  private readonly undressed = new Set<string>();

  /** Whether this is the first `NoDressing` of a dwarf since it became a patient; false for an animal. */
  private firstUndressed(id: EntityId): boolean {
    const patient = this.host.readers.entities.get(id, C.Patient);
    if (patient === undefined) return false;
    const key = `${id}:${patient.admittedTick}`;
    if (this.undressed.has(key)) return false;
    this.undressed.add(key);
    return true;
  }

  /** The player is in the middle of something the view must not be taken from: a panel, a page or a tool open, a drag, a creature followed, or a fight. */
  private occupied(): boolean {
    if ((this.ui.panel !== null && this.ui.sidebar) || this.host.covered?.() === true) return true;
    if (this.toolActive || this.picking() || this.erasing || this.lookFollow || this.selection !== null) return true;
    if (this.dragging || this.selecting !== null || this.middle !== null || this.pressPan !== null || this.pressSelect !== null || this.scrollDrag !== null) return true;
    return this.inFight();
  }

  /** Whether raiders are on the map, or a fight is on. */
  inFight(): boolean {
    const readers = this.host.readers;
    return raidOnMap(readers) || this.fights.open(readers, readers.calendar.tick, this.log.lastBlow);
  }

  /** 24 § Announcements and the log, Drink runs low: the drink line when it is news this hour, else null. */
  private drinkLine(): Announced | null {
    const readers = this.host.readers;
    const { told, tell } = drinkNews(readers, this.lowWatch.low(readers), this.ui.drinkTold);
    this.ui.drinkTold = told;
    return tell === null ? null : this.log.drinkAlert(readers, tell, readers.calendar.tick);
  }

  /**
   * Whether a fortress dwarf's death is a later death of the open fight (`FightWatch`): its line then
   * counts the fallen since the first, which paused. The first death of a fight, and a death outside
   * one, return false and pause as every danger line does.
   */
  private laterFightDeath(event: GameEvent, line: LogLine): boolean {
    const readers = this.host.readers;
    const tick = readers.calendar.tick;
    const fight = this.log.fightOf(Number(event['id'] ?? 0), Number(event['killerId'] ?? 0), readers, tick);
    const death = this.fights.death(event['cause'], readers, tick, this.log.lastBlow, fight);
    if (death.kind !== 'later') return false;
    if (this.settings.autoPauseDanger) this.log.countFallen(line, 'announce.fallen_since_pause', death.fallen);
    else this.log.countFallen(line, 'announce.fallen_in_fight', death.fallen + 1);
    return true;
  }

  /**
   * A message on status row 2 for `STATUS_HINT_SECONDS`: a refusal, or why a gesture did nothing
   * (D-U4: "UI-layer no-ops get a status message"). Replaced at once by starting a drag, a new
   * ghost state or a new notice (T-243).
   */
  notice(text: string, alert = false): void {
    this.build.clearPlacementNotice();
    this.message = { text, until: this.host.now() + STATUS_HINT_SECONDS * 1000, alert };
    this.noticeGhost = this.build.active ? this.ghostKey() : null;
  }

  clearNotice(): void {
    this.build.clearPlacementNotice();
    this.message = null;
    this.noticeGhost = null;
  }

  /**
   * What the builder will clear from a footprint, and the trees felled before it (14 § Placement),
   * in the status bar's words; '' for nothing.
   */
  private clearsText(tiles: readonly TileIndex[], fells = 0): string {
    const first = tiles[0];
    const clears = first === undefined ? ''
      : tiles.length > 1 ? this.strings.get('ui.build.clears.many', { n: tiles.length })
        : this.strings.get(this.host.readers.map.kindAt(first) === TileKind.Sapling ? 'ui.build.clears.sapling' : 'ui.build.clears.shrub');
    if (fells === 0) return clears;
    const plural = fells === 1 ? 'one' : 'many';
    return clears === '' ? this.strings.get(`ui.build.fells.${plural}`, { n: fells }) : this.strings.get(`ui.build.clears_fells.${plural}`, { clears, n: fells });
  }

  private ghostKey(): string {
    if (!this.build.active) return '';
    const p = this.actionPoint();
    const row = this.build.current(this.ctx);
    if (row === undefined) return '';
    const ghost = this.build.ghost(this.ctx, p);
    const blocked = ghost === null ? 'null' : (blockedText(this.ctx, row.id, ghost) ?? 'ok');
    return `${row.id}:${p.x},${p.y},${p.z}:${blocked}`;
  }

  /** The status message while it shows, or null. */
  get currentNotice(): string | null {
    return this.message !== null && this.host.now() < this.message.until ? this.message.text : null;
  }

  /** 02 § Arrival: the first hint appears when the paused fortress screen opens. */
  showFirstHint(): void { if (!this.hints.tutorial()) this.hints.show('hint_dig', this.host.readers.calendar.tick, this.hintsOn); }

  /** 24 § Interfaces: future systems and content can add a hint through the UI registry. */
  registerHint(hint: HintRow): void { this.hints.hint(hint); }

  /** A tick ran: the fortress has run since it was entered. */
  noteTick(): void { this.ranSinceEntered = true; }

  /**
   * A command the player made (24 § Hints): the first designation, zone, building or work order made
   * while the fortress is paused and has not run since it was entered shows `hint_paused`, except
   * while the tutorial runs, whose own step teaches time.
   */
  noteCommand(command: Command, tutorial: boolean): void {
    if (command.type === 'Designate' && command.kind === 'dig') this.hints.known('hint_dig');
    if (tutorial || this.ranSinceEntered || this.host.speed() !== 0 || !PAUSED_HINT_COMMANDS.has(command.type)) return;
    this.hints.show('hint_paused', this.host.readers.calendar.tick, this.hintsOn);
  }

  /**
   * Status row 2 while a Build list is open and nothing is picked: what `Enter` does on the highlighted
   * row. A building is picked; a study under "Research" is ordered (12 § Studies), and one ordered
   * already has nothing for `Enter` to do.
   */
  private buildChooseLine(): string {
    const study = this.build.currentStudy(this.ctx);
    if (study === undefined) return this.strings.get('ui.status.build_choose');
    return this.strings.get(study.view.orderedAt === null ? 'ui.status.build_study' : 'ui.status.build_study_ordered');
  }

  /**
   * 24 § Hints: the first time Build › Workshops shows a fortress that studies with some workshop it
   * does not know (under "Research", or counted by its last line), `hint_study` says how one is worked out.
   */
  private noteStudyList(): void {
    if (this.ui.panel !== 'build' || this.build.category !== 'workshop' || this.ui.hintsShown.includes('hint_study')) return;
    const studies = this.build.studies(this.ctx);
    if (studies.listed.length + studies.more > 0) this.hints.show('hint_study', this.host.readers.calendar.tick, this.hintsOn);
  }

  /**
   * A new or loaded fortress keeps nothing of the one before it: the log and the orders panel's
   * finished and recent rows belong to the fortress they were made in (24 § Announcements and the log).
   */
  resetSession(): void {
    this.ranSinceEntered = false;
    this.log.reset();
    this.warned.clear();
    this.undressed.clear();
    this.leftOut.reset();
    // A danger line pinned in the fortress before is not a line of this one: it would show twice.
    this.pinned = null;
    this.fights.reset();
    this.days = new DayWatch();
    this.shutOut.reset();
    this.posts.reset();
    this.cutOff.reset();
    this.wayHome.reset();
    this.banner.reset();
    this.orders.reset();
    this.animals.reset();
    this.ui.mark = null;
    // Nor is its last message ("Saved …"): it would hide what the row says of this one.
    this.clearNotice();
    // T-1794: a priority set in the fortress before is not this one's.
    this.tool.priority = PRIORITY_DEFAULT;
    this.build.priority = PRIORITY_DEFAULT;
    this.zones.rooms.reset();
    this.stocks.reset();
    this.depot.opened();
    this.build.reset();
    this.wantsNow = null;
    this.selection = null;
    // The first dwarves of every fortress have the same ids: one marked in the last would stand marked in this one.
    this.units.marks.clear();
  }

  /** 24 § Input model (T-1794): `+` and `-` over an armed tool step its priority and not the speed, and the status row says so. */
  private stepPriority(tool: { priority: number; setPriority(n: number): void }, step: number): void {
    tool.setPriority(tool.priority + step);
    this.notice(this.strings.get('ui.status.tool_priority', { priority: priorityWithWord(this.strings, tool.priority) }));
  }

  /** 24 § State: a new fortress, or a load with no `ui` section, starts its own UI state afresh. */
  resetHints(): void {
    resetFortressState(this.ui);
  }

  /** The tiles of the current selection, or an empty list. */
  selectionTiles(): TileIndex[] {
    const sel = this.selection;
    return sel === null ? [] : rectTiles(this.host.readers.map, sel.a, sel.b);
  }

  /**
   * 24 § Playground: arm the erase tool (its key, or a click on its entry on the status row), closing
   * the panel and its tool; armed, the same puts it away. Nothing outside a playground.
   */
  toggleErase(): void {
    if (this.playground === null) return;
    if (this.erasing) { this.disarmErase(); return; }
    this.openPanel(null);
    this.selection = null;
    this.selecting = null;
    this.erasing = true;
  }

  private disarmErase(): void {
    if (!this.erasing) return;
    this.erasing = false;
    this.eraseFrom = null;
    this.selection = null;
  }

  /**
   * The keys a selection takes. `Delete` is the § Map row "with a selection: cancel designations /
   * remove zone / cancel building"; `f`, `d` and `t` are § Stocks' forbid, dump and move to depot.
   */
  private selectionKey(press: KeyPress): boolean {
    const tiles = this.selectionTiles();
    if (tiles.length === 0) return false;
    // `f` and `t` come before the panel letters; dump stays on `Shift` (D-253).
    const key = press.key === 'Delete' ? 'Delete' : acceleratorOf(press, this.keymap.shiftLetters(['selection']));
    if (key === 'Delete') {
      this.host.submit({ type: 'UndoDesignation', tiles });
      const buildings = this.host.readers.has('14') ? this.host.readers.of<import('@systems/buildings').BuildingsReader>('14') : null;
      if (buildings !== null) {
        const zones = new Set<number>();
        for (const tile of tiles) {
          const id = buildings.at(tile);
          const state = id === 0 ? undefined : buildings.get(id)?.state;
          if (state === 'planned' || state === 'constructing') this.host.submit({ type: 'CancelBuilding', buildingId: id });
          const zone = buildings.zoneAt(tile);
          if (zone !== 0) zones.add(zone);
        }
        for (const zone of Array.from(zones).sort((a, b) => a - b)) {
          if ((buildings.zone(zone)?.tiles ?? []).every((t) => tiles.includes(t))) this.removeZone(zone);
        }
      }
      this.selection = null;
      return true;
    }
    if (key === 'f') { this.host.submit({ type: 'ForbidItem', tiles, on: true }); return true; }
    if (key === 'd') {
      confirmThen(this.ctx, 'c_dump_selection', { n: tiles.length }, () => this.host.submit({ type: 'DumpItem', tiles, on: true }));
      return true;
    }
    if (key === 't') {
      const items = this.host.readers.has('13') ? this.host.readers.of<ItemsReader>('13') : null;
      // 13 § Artifacts: a rectangle passes over an artifact; only its own row in Stocks sends it to the depot.
      // It passes over what cannot go too, for which the whole order would be refused: a forbidden stone among fifty rings.
      const ids = items === null ? [] : tiles.flatMap((tile) => items.at(tile))
        .filter((id) => !isArtifact(this.host.readers.entities, id) && ((items.get(id)?.flags ?? ItemFlag.Merchant) & NOT_FOR_DEPOT) === 0);
      if (ids.length > 0) this.host.submit({ type: 'MoveToDepot', itemIds: ids });
      else this.notice(this.strings.get('ui.status.no_goods'));
      return true;
    }
    return false;
  }

  /** § Mouse: a double-clicked unit or job row centres the map on it. */
  private centerOnPanelRow(): void {
    const ctx = this.ctx;
    if (this.ui.panel === 'units') {
      // 24 § Inspection: a double click on a unit row inspects that unit, as `Enter` does.
      this.inspectCreature(this.units.selectedId(ctx));
      return;
    }
    if (this.ui.panel === 'jobs') {
      const job = this.jobs.selected(ctx);
      const tile = job === undefined ? null : this.jobs.tileOf(ctx, job);
      if (tile !== null) this.focusOn(tile);
    }
  }

  /** Inspect a creature (24 § Inspection): centre on it once and open its view. */
  inspectCreature(id: EntityId): void {
    const p = id === 0 ? undefined : this.host.readers.entities.get(id, C.Position);
    // 10 § The lingering: by day a lingerer's view opens over its haunt.
    const tile = p === undefined ? lingererTile(this.host.readers, id) : this.host.readers.map.index(p.x, p.y, p.z);
    if (tile < 0) {
      // In a cage it has no tile of its own: the view goes to the cage.
      const cage = placeOf(this.host.readers, id);
      if (cage < 0) return;
      this.focusOn(cage);
      this.look(this.host.readers.map.unpack(cage));
      return;
    }
    this.focusOn(tile);
    this.showCreature(id, 'fresh');
  }

  /** The creatures a log line can name: those with a name of their own (an unnamed one is called by its species). */
  private namedCreatures(): { id: EntityId; name: string }[] {
    const readers = this.host.readers;
    const out: { id: EntityId; name: string }[] = [];
    for (const id of readers.entities.with(C.Creature, C.Position)) {
      const c = readers.entities.get(id, C.Creature);
      if (c === undefined || !hasOwnName(this.host.registry, c)) continue;
      out.push({ id, name: c.name });
    }
    return out;
  }

  /** Centre the view on a tile (a danger's focus, a log line's, a job's): the view moves, so follow ends (24 § Inspection). */
  focusOn(tile: TileIndex, exact = false): void {
    this.lookFollow = false;
    this.centreTile(tile, exact);
  }

  /** Centre the view on a tile and go to its level. */
  private centreTile(tile: TileIndex, exact = false): void {
    const map = this.host.readers.map;
    const x = tile % map.w;
    const y = Math.floor(tile / map.w) % map.h;
    const z = Math.floor(tile / (map.w * map.h));
    if (exact) this.host.centerOn(x, y, z, true);
    else this.host.centerOn(x, y, z);
  }

  /** The place a panel's row under the pointer stands for, when the view is on its level (`Surface.place`); null otherwise. */
  pointedPlace(): { x: number; y: number } | null {
    const tile = this.pointer === null || this.last === null ? null : this.last.placeAt(this.pointer.col, this.pointer.row);
    if (tile === null) return null;
    const p = this.host.readers.map.unpack(tile);
    return p.z === this.ui.z ? { x: p.x, y: p.y } : null;
  }

  /** A log line's tile marked on the map: drawn as the cursor is, on its own level, until `Esc` or the cursor shows (24 § Announcements and the log). */
  markTile(tile: TileIndex): void {
    const map = this.host.readers.map;
    this.ui.mark = { x: tile % map.w, y: Math.floor(tile / map.w) % map.h, z: Math.floor(tile / (map.w * map.h)) };
  }

  /** The game stops itself for these lines. */
  private stopFor(...lines: readonly LogLine[]): void {
    this.host.setSpeed(0);
    this.offers.push(...lines);
  }

  /** The log's lines of those who bleed to death, with their words as they are now (17 § Player-facing behavior). */
  private standing(): ReadonlyMap<LogLine, string> {
    return bleedsOutStanding({ readers: this.host.readers, strings: this.strings }, this.ui.onceTold, this.log.lines);
  }

  /** `[m]` while a line says to call a squad back: Military is on that squad. */
  private toSquadToCall(): void {
    const squad = this.ui.panel === 'military' ? squadToCall({ readers: this.host.readers }, this.ui.onceTold) : 0;
    if (squad !== 0) this.military.selectSquad(this.ctx, squad);
  }

  /** A line holds the strip until the next key. */
  private hold(line: LogLine): void {
    this.pinned = line;
    this.offers.push(line);
  }

  /** The line that holds the strip, or that the game has stopped for, which offers this key as the main screen's; or undefined. */
  private offeredBy(press: KeyPress): LogLine | undefined {
    if (press.alt || press.meta || press.ctrl || press.shift) return undefined;
    return this.offers.find((line) => (line === this.pinned || this.host.speed() === 0) && offeredKeys(this.keymap.relabel(line.text, ['map', 'global', 'fortress_panel']), (spec) => this.panelOfKey(spec) !== null)
      .some((spec) => spec.key.length === 1 && !spec.ctrl && !spec.shift && spec.key === press.key));
  }

  /**
   * A letter that a line offers as the game stops for it does what it does on the main screen, whatever panel is open
   * (24 § Announcements and the log), as a click on its key cap does ({@link pressCap}): a panel's letter opens that panel,
   * or leaves it open; any other closes the open panel first. True when it is done; false leaves it to the main screen's keys.
   */
  private pressOffered(press: KeyPress, line: LogLine): boolean {
    const id = this.panelOfKey({ key: press.key, ctrl: false, shift: false });
    if (id !== null) {
      if (this.ui.panel !== id || !this.ui.sidebar) this.panelHotkey(press);
      else this.toSquadToCall();
      return true;
    }
    if (this.ui.panel !== null) this.openPanel(null);
    // The line of an evening offers the evening, though a tale's line still stands.
    return this.keymap.resolve('map', press)?.id === 'told_tale' && this.taleLine(line) === 0 && this.goToMoment();
  }

  /** The view goes to a log line's focus, which is marked. */
  focusLine(tile: TileIndex): void {
    this.focusOn(tile);
    this.markTile(tile);
  }

  /**
   * A log entry's go-to (T-679): the view centres on its place, on its level, marks it and opens the
   * tile list there, whoever has moved on from it since. An entry with no place says so. An entry of an
   * idea a dwarf still has opens the idea (10 § Inspiration).
   */
  goToLine(line: LogLine): void {
    if (this.openIdea(line)) return;
    if (line.focus === undefined) {
      this.notice(this.strings.get('ui.log.no_place'));
      return;
    }
    this.focusLine(line.focus);
    const p = this.host.readers.map.unpack(line.focus);
    this.leaveLog();
    this.look(p);
  }

  /** Whether a log line is the offer of a feast that may still be answered (10 § The midwinter feast). */
  private feastLine(line: LogLine): boolean {
    return (line.feast === true && midwinterOf(this.host.readers) !== null) || (line.harvest === true && harvestOf(this.host.readers) !== null);
  }

  /** Whether a log line is the offer of raiders shut in, and it stands (18 § Party AI, Shut in). */
  private raidersLine(line: LogLine): boolean {
    const readers = this.host.readers;
    const party = line.raiders === undefined ? undefined : readers.entities.get(line.raiders, C.Party);
    return party !== undefined && (bayView(this.strings, this.host.registry, readers, party)?.answers.length ?? 0) > 0;
  }

  /** The raid whose tale a log line opens (27 § The tale), while the hall still keeps it, or 0. */
  private taleLine(line: LogLine): number {
    return line.tale !== undefined && this.host.openTale !== undefined && taleTold(this.host.readers, line.tale) ? line.tale : 0;
  }

  /**
   * `[v]` on the main screen: the tale of the raid whose return is the newest told, for as long as its
   * line stands, one of the last `TALE_LINE_ROWS` or not a day old. False with none.
   */
  private openToldTale(): boolean {
    const told = this.log.lines.filter((l) => !combatOnly(l));
    const line = told.slice().reverse().find((l, k) => this.taleLine(l) !== 0 && (k < TALE_LINE_ROWS || this.host.readers.calendar.tick - l.tick < TICKS_PER_DAY));
    if (line === undefined) return false;
    this.pinned = null;
    this.host.openTale?.(this.taleLine(line));
    return true;
  }

  /** `[v]` on the main screen with no tale to open: the view goes to what the hall is at ({@link momentTile}). False with nothing of the kind. */
  private goToMoment(): boolean {
    const tile = momentTile(this.host.readers);
    if (tile === undefined) return false;
    this.pinned = null;
    this.lookFollow = false;
    this.focusOn(tile);
    return true;
  }

  /** Whether a log line is about an idea a dwarf still has. */
  private ideaLine(line: LogLine): boolean {
    return line.idea !== undefined && ideaOf(this.host.readers, line.idea) !== undefined;
  }

  private openIdea(line: LogLine): boolean {
    if (this.feastLine(line)) {
      this.openPanel('units');
      if (line.harvest === true) this.units.openHarvest();
      else this.units.openFeast();
      return true;
    }
    if (this.raidersLine(line)) {
      this.openPanel('threats');
      return true;
    }
    if (line.goods === true) {
      this.openPanel('zones');
      return true;
    }
    if (this.taleLine(line) !== 0) {
      this.host.openTale?.(this.taleLine(line));
      return true;
    }
    if (!this.ideaLine(line)) return false;
    this.showIdea(line.idea as number);
    return true;
  }

  /** The page of an idea in Units (10 § Inspiration). */
  private showIdea(ideaId: number): void {
    this.openPanel('units');
    this.units.openIdea(ideaId);
  }

  /** Look is about to open from the log panel: the log keeps its choice and filter for the way back. */
  private leaveLog(): void {
    if (this.ui.panel === 'log' && this.ui.sidebar) this.lookFromLog = true;
  }

  /** The creature or item a log entry names, while it still exists and the map would show it, with its name (T-679). */
  logSubject(line: LogLine): { id: EntityId; kind: 'creature' | 'item'; name: string } | null {
    const id = line.subject;
    if (id === undefined || id === 0) return null;
    const readers = this.host.readers;
    const creature = readers.entities.get(id, C.Creature);
    if (creature !== undefined) {
      if (!readers.entities.has(id, C.Lingering) && (!readers.entities.has(id, C.Position) || !creatureShown(readers, id))) return null;
      return { id, kind: 'creature', name: creatureWords(this.strings, this.host.registry, creature.name, creature.species) };
    }
    if (readers.entities.has(id, C.Item) && itemShown(readers, id)) return { id, kind: 'item', name: itemTitle(readers, this.host.registry, this.strings, id) };
    return null;
  }

  /** `[v]` in the log: the view of what the entry names, centred on it once; when it is gone, the status row says so. */
  viewLogSubject(line: LogLine): void {
    const subject = this.logSubject(line);
    if (subject === null) {
      this.notice(this.strings.get(line.subject === undefined ? 'ui.log.no_subject' : 'ui.log.gone'));
      return;
    }
    this.leaveLog();
    if (subject.kind === 'creature') {
      this.inspectCreature(subject.id);
      return;
    }
    const tile = this.host.readers.has('13') ? this.host.readers.of<ItemsReader>('13').tileOf(subject.id) : -1;
    if (tile >= 0) this.focusOn(tile);
    this.showItem(subject.id, 'fresh');
  }

  // ---------- drawing ----------

  draw(surface: Surface): void {
    // A caption names each key as the live keymap binds it (24 § Settings).
    const contexts = this.labelContexts();
    surface.keyNames = (text, only) => this.keymap.relabel(text, only ?? contexts);
    try {
      this.drawScreen(surface);
    } finally {
      surface.keyNames = null;
    }
  }

  /** The rects the boxes over the map (minimap, gauge, camera bar, banner, feed) were laid out in at the last draw. */
  private boxesDrawn: BoxesArea | null = null;
  /** Graphics mode: the rows the open panel took at its last drawing when it is laid over the map; null when it stands beside it. */
  private overRows: number | null = null;
  /**
   * Graphics mode: the open panel, cut to end above the corner boxes, draws into `rows` (the cap,
   * {@link panelCap}) while it shows the thing `key` names, or stands beside the map (`beside`) when
   * it drew past them; null when it draws into the map view's whole height. Measured again when the
   * panel closes, shows another thing or the cap changes.
   */
  private cut: { readonly key: string; readonly rows: number; readonly beside?: true } | null = null;
  /**
   * Graphics mode: where the open panel settled for the thing `key` names, laid over the map or
   * beside it. It keeps that place while it shows the same thing, whatever its rows do, so the map
   * never moves under an open panel (24 § Fortress screen layout).
   */
  private placed: { readonly key: string; readonly over: boolean } | null = null;
  /** The open panel's `[x]` close key's cells this frame, null when no panel draws one. */
  private closeCap: Rect | null = null;

  /** The marks the last draw put on the map, in the order they were painted. */
  private marks: readonly MapMark[] = [];

  /** What the screen draws on the map this frame, as data for the map painter of the mode (graphical-mode.md § `MapMark`). */
  mapMarks(): readonly MapMark[] {
    return this.marks;
  }

  private drawScreen(surface: Surface): void {
    this.ensureRegistered();
    this.noteStudyList();
    if (this.orders.oreWanted) {
      this.orders.oreWanted = false;
      this.hints.showOre(this.host.readers, this.hintsOn);
    }
    this.last = surface;
    this.landmarks.clear();
    // A turn, a zoom, a level or a centring moves the map under a still pointer: the hover is the tile under it now.
    if (this.pointer !== null) this.hover = this.hoverOf(this.pointer);
    this.syncCursor();
    const layout = this.host.layout();
    this.marks = [
      ...this.marksSelection(),
      ...this.marksSelectionBorder(),
      ...this.marksRooms(),
      ...this.marksRoomBorder(),
      ...this.marksDepotGaps(),
      ...this.marksGhost(),
      ...this.marksFuseZones(),
      ...this.marksBlastPreview(),
    ];
    const grid = this.host.readers.map;
    paintMapMarkCells({ surface, map: layout.map, camX: this.ui.camX, camY: this.ui.camY, z: this.ui.z, grid }, this.marks);
    this.closeCap = null;
    if (layout.sidebar !== null) this.drawSidebar(surface, layout.sidebar);
    else { this.cut = null; this.placed = null; }
    // Reduced motion: no flash; the alert line's own `!` and colour mark it (24 § Accessibility and comfort).
    const flash = this.host.now() < this.flashUntil && this.settings.reducedMotion !== true;
    this.logRect = layout.log;
    // Glyph mode has no cards: the strip keeps the line of who bleeds to death first.
    const standing = this.standing();
    const held = this.pinned ?? (surface.mode === 'graphics' ? null : standing.keys().next().value ?? null);
    const pinnedRows = drawLogStrip(surface, layout.log, this.log.lines, held, flash, this.strings, (line) => this.focusFeedLine(line), this.ctx, standing);
    // Under `MIN_VIEW_COLS` columns (the large-text grid) an open panel leaves the map view too narrow
    // for the boxes: the minimap, the gauge and the camera bar wait until it closes (24 › The minimap and the level gauge).
    const boxes = surface.mode === 'graphics' && !(layout.sidebar !== null && surface.cols < MIN_VIEW_COLS);
    // The stock bar across the map view's top row; the boxes over the map lay out under it.
    // A panel laid over the map has its `[x]` on the row under the bar's right end: the bar's `[s]` stands beside it.
    const besideCap = layout.over === true ? this.closeCap : null;
    drawStockBar(surface, layout.map, stockEntries(this.host.readers, this.host.registry, this.strings, this.lowWatch.low(this.host.readers)), this.strings, () => this.openPanel('stocks'), besideCap);
    const under = underStockBar(layout.map);
    const area = this.boxesArea(layout);
    this.minimap.draw(surface, area.under, boxes ? this.minimapFrame() : null);
    this.feed.draw(surface, this.banner.draw(surface, area.left, this.bannerScene(), under), this.banner.feedLines(this.log.lines), this.host.now(), this.strings, this.ctx);
    this.boxesDrawn = area;
    // A pinned danger line is dismissed by a click on it, as by the first key.
    if (pinnedRows !== null) surface.hit(pinnedRows, () => { this.pinned = null; });
    this.drawStatus(surface, layout.status);
    // A box for a cell of the open panel stands beside it, over the map under the stock bar (24 § Rules, Hover).
    drawTooltip(surface, this.pointer, layout.map.rows, layout.map.row + layout.map.rows, layout.sidebar === null ? null : { rect: layout.sidebar, top: under.row });
  }

  /** The world columns the map shows on the view's level. */
  private viewColumns(): { x0: number; y0: number; x1: number; y1: number } {
    return this.mapView().columns();
  }

  /** "While dragging: the rectangle is inverted on the map"; a zone rectangle shows valid tiles as ▒ on green and blocked tiles as x on red. */
  private marksSelection(): MapMark[] {
    const tool = this.rectTool();
    if (tool === null) return [];
    const a = tool.anchor;
    const b = tool.end ?? this.aimPoint();
    if (a === null || b === null) return [];
    // A designation box shows its slice on the current level; a zone rectangle lies on its first corner's.
    if (tool === this.zones ? a.z !== this.ui.z : this.ui.z < Math.min(a.z, b.z) || this.ui.z > Math.max(a.z, b.z)) return [];
    if (tool === this.zones) return this.zones.planning && !this.zones.rooms.floorOnly(this.roomSite(), a, b) ? [] : this.marksZoneRect(a, b);
    return [{ kind: 'box', a, b, style: 'drawing' }];
  }

  /** What the bedroom tool reads of the ground, with the rooms just ordered. */
  private roomSite(): RoomSite {
    return siteOf(this.ctx, (i) => this.host.precondition(i, Designation.Dig), this.zones.rooms.asked(this.ctx));
  }

  /** The room the box being drawn gives, or with no box the next one like the last. */
  private roomSketch(): RoomSketch | null {
    if (!this.zones.planning) return null;
    const a = this.zones.anchor;
    const site = this.roomSite();
    if (a === null) return this.zones.rooms.next(this.ctx, site);
    const b = this.zones.end ?? this.aimPoint();
    return b === null ? null : this.zones.rooms.sketch(site, a, { x: b.x, y: b.y, z: a.z });
  }

  /** Zones shows the furniture the planned rooms wait for, and the room about to be ordered (24 § Input model, A room in one box). */
  private marksRooms(): MapMark[] {
    if (this.ui.panel !== 'zones' || !this.ui.sidebar) return [];
    const map = this.host.readers.map;
    const table = this.host.registry.table<{ id: string; glyph?: string }>('buildings');
    const ghost = (building: string, tile: TileIndex, orientation: number): MapMark => {
      const glyph = table.byId(building)?.glyph;
      return { kind: 'ghost', at: map.unpack(tile), building, orientation, tiles: [{ tile, ok: true, fells: false }], ...(glyph === undefined ? {} : { glyph }) };
    };
    const here = (tile: TileIndex | undefined): boolean => tile !== undefined && map.unpack(tile).z === this.ui.z;
    const out: MapMark[] = [];
    for (const plan of buildings(this.ctx)?.roomPlans() ?? []) {
      if (!here(plan.tiles[0])) continue;
      for (const p of plan.pieces) if (p.buildingId === undefined) out.push(ghost(p.buildingType, p.origin, p.orientation));
      if (this.zones.planning && plan.id === this.zones.rooms.selected) out.push({ kind: 'tiles', tiles: plan.tiles, style: 'zone_ok' });
    }
    const sketch = this.roomSketch();
    if (sketch === null || sketch.rect.z !== this.ui.z) return out;
    const { door } = sketch;
    out.push({ kind: 'tiles', tiles: [...sketch.tiles, ...(door?.passage ?? [])], style: 'zone_ok' }, { kind: 'tiles', tiles: [...sketch.left, ...sketch.gaps], style: 'zone_bad' });
    for (const tile of sketch.beds) out.push(ghost(this.zones.rooms.bed(this.ctx), tile, 0));
    if (door !== null) out.push(ghost('door', door.tile, door.side === 'n' || door.side === 's' ? 0 : 1));
    return out;
  }

  /** 23 § Compositor step 10: "a selection rectangle inverts its border cells". */
  private marksSelectionBorder(): MapMark[] {
    const sel = this.selection;
    if (sel === null || sel.a.z !== this.ui.z) return [];
    return [{ kind: 'box', a: sel.a, b: sel.b, style: 'selection' }];
  }

  /** A selected room marks open border tiles with x on red in either palette. */
  private marksRoomBorder(): MapMark[] {
    if (this.ui.panel !== 'zones' || this.zones.active) return [];
    const open = buildings(this.ctx)?.roomDiagnostics(this.zones.selected)?.openBorder ?? [];
    return open.length === 0 ? [] : [{ kind: 'tiles', tiles: open, style: 'room' }];
  }

  /** The depot panel marks where caravans' ways to its depot break with x on the alert colour (`panels.md` § Depot). */
  private marksDepotGaps(): MapMark[] {
    if (this.ui.panel !== 'depot') return [];
    const tiles = depotGaps(this.ctx, this.depot.selectedDepot(this.ctx)).flatMap((gap) => [gap.tile, gap.depotSide]);
    return tiles.length === 0 ? [] : [{ kind: 'tiles', tiles, style: 'depot_gap' }];
  }

  /** Zone validity is a glyph as well as a background, in both palettes. The cursor's own cell keeps the cursor (23 § Compositor step 10). */
  private marksZoneRect(a: TilePoint, b: TilePoint): MapMark[] {
    const type = this.zones.resizing ? (this.ctx.readers.has('14') ? (this.ctx.readers.of<{ zone(id: number): { type: string } | undefined }>('14').zone(this.zones.selected)?.type ?? '') : '') : (this.zones.kind ?? '');
    const joins = this.zones.rectOk(this.ctx, type, a, b, this.zones.resizing ? this.zones.selected : 0);
    const ok: TileIndex[] = [];
    const bad: TileIndex[] = [];
    for (const i of rectTiles(this.host.readers.map, a, b)) (joins(i) ? ok : bad).push(i);
    return [{ kind: 'tiles', tiles: ok, style: 'zone_ok' }, { kind: 'tiles', tiles: bad, style: 'zone_bad' }];
  }

  /**
   * 03 § Blasting: a packed charge's fuse zone, as the blast tool's ring (`∙` on black in the ghost's
   * red), on the current level: every charge's while Designate is open, and one charge's while Look
   * lists its face. The face keeps the keg the map draws there, and a creature the map shows, or the
   * cursor, keeps its cell.
   */
  private marksFuseZones(): MapMark[] {
    const readers = this.host.readers;
    if (!readers.has('03') || !this.ui.sidebar) return [];
    const terrain = readers.of<TerrainReader>('03');
    const charges = terrain.charges();
    if (charges.length === 0) return [];
    let key = 0;
    if (this.ui.panel === 'look' && this.lookAt.kind === 'tile') {
      const tile = this.lookTile();
      key = charges.some((c) => c.tile === tile) ? (tile as TileIndex) + 1 : 0;
      if (key === 0) return [];
    } else if (this.ui.panel !== 'designate') {
      return [];
    }
    const faces = new Set(charges.map((c) => c.tile));
    const m = readers.map;
    const cols = this.viewColumns();
    const tiles: TileIndex[] = [];
    for (let y = cols.y0; y <= cols.y1; y += 1) {
      for (let x = cols.x0; x <= cols.x1; x += 1) {
        if (!m.inBounds(x, y, this.ui.z)) continue;
        const i = m.index(x, y, this.ui.z);
        const zone = terrain.fuseZoneAt(i);
        if (zone === 0 || (key !== 0 && zone !== key) || faces.has(i)) continue;
        if (readers.entities.at(i).some((id) => readers.entities.has(id, C.Creature) && creatureShown(readers, id))) continue;
        tiles.push(i);
      }
    }
    return tiles.length === 0 ? [] : [{ kind: 'tiles', tiles, style: 'fuse' }];
  }

  /**
   * 03 § Blasting: the blast tool shows the cube its kegs clear (▒ on the ghost's red), or a burst
   * rune's line, and the ring of its fuse zone (∙) on the current level, under the pointer before the click.
   */
  private marksBlastPreview(): MapMark[] {
    if (this.tool.kind !== 'blast' || this.tool.anchor !== null) return [];
    const p = this.aimPoint();
    if (p === null) return [];
    const m = this.host.readers.map;
    const rune = this.tool.charge === 'rune';
    let box: { x0: number; x1: number; y0: number; y1: number; height: number };
    if (rune) {
      const step = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[this.tool.facing];
      const far = BURST_RUNE_LENGTH - 1;
      const ex = p.x + (step[0] ?? 0) * far;
      const ey = p.y + (step[1] ?? 0) * far;
      box = { x0: Math.min(p.x, ex), x1: Math.max(p.x, ex), y0: Math.min(p.y, ey), y1: Math.max(p.y, ey), height: 1 };
    } else {
      const { width, height } = cubeSize(this.tool.strength());
      const half = (width - 1) >> 1;
      box = { x0: p.x - half, x1: p.x + half, y0: p.y - half, y1: p.y + half, height };
    }
    if (this.ui.z < p.z - BLAST_KNOCK_RADIUS || this.ui.z > p.z + box.height - 1 + BLAST_KNOCK_RADIUS) return [];
    const inCube = this.ui.z >= p.z && this.ui.z <= p.z + box.height - 1;
    const cube: TileIndex[] = [];
    const ring: TileIndex[] = [];
    for (let y = box.y0 - BLAST_KNOCK_RADIUS; y <= box.y1 + BLAST_KNOCK_RADIUS; y += 1) {
      for (let x = box.x0 - BLAST_KNOCK_RADIUS; x <= box.x1 + BLAST_KNOCK_RADIUS; x += 1) {
        if (!m.inBounds(x, y, this.ui.z)) continue;
        const i = m.index(x, y, this.ui.z);
        (inCube && x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1 ? cube : ring).push(i);
      }
    }
    const marks: MapMark[] = [];
    if (cube.length > 0) marks.push(rune ? { kind: 'line', tiles: cube, style: 'rune' } : { kind: 'tiles', tiles: cube, style: 'blast' });
    if (ring.length > 0) marks.push({ kind: 'tiles', tiles: ring, style: 'fuse' });
    return marks;
  }

  /** The build tool's footprint ghost under the pointer: "a building ghost uses green or red `bg` by validity" (23 step 10). */
  private marksGhost(): MapMark[] {
    if (!this.build.active) return [];
    const row = this.build.current(this.ctx);
    const m = this.host.readers.map;
    const from = this.build.anchor;
    if (from !== null) {
      // A drag of a 1×1 type: one ghost per tile of the rectangle, blocked tiles marked (D-U6).
      if (from.z !== this.ui.z) return [];
      const to = this.build.end ?? this.aimPoint() ?? from;
      const ok = new Set(this.build.plan(this.ctx, from, to).ok);
      return rectTiles(m, from, { x: to.x, y: to.y, z: from.z }).map((i) => ({
        kind: 'ghost', at: m.unpack(i), building: row?.id ?? '', orientation: this.build.orientation, tiles: [{ tile: i, ok: ok.has(i), fells: false }],
      }));
    }
    const p = this.aimPoint();
    if (p === null) return [];
    const ghost = this.build.ghost(this.ctx, p);
    if (ghost === null || row === undefined) return [];
    const origin = this.build.origin(this.ctx, p);
    const tiles = ghost.tiles.map((i) => {
      const bad = ghost.reason !== null && (ghost.bad.includes(i) || (ghost.bad.length === 0 && ghost.hinge?.tiles.includes(i) !== false));
      // 14 § Placement: a tree the placement fells first shows as a tree on the ghost.
      return { tile: i, ok: !bad, fells: ghost.fells.includes(i), ...(ghost.hinge?.tiles.includes(i) === true ? { hinge: ghost.hinge.side } : {}) };
    });
    return [{ kind: 'ghost', at: origin === null ? p : m.unpack(origin), building: row.id, orientation: this.build.orientation, tiles }];
  }

  private drawSidebar(surface: Surface, shown: Rect): void {
    const t = surface.theme;
    // Graphics mode, a panel laid over the map: it draws into the map view's whole height under the
    // stock bar, then keeps the rows it takes and gives the rest back to the map (24 § Fortress screen layout).
    // A panel cut to end above the corner boxes draws into the cap's rows, its last row kept blank for its frame's foot.
    const layout = this.host.layout();
    const over = layout.over === true;
    const showing = this.cutKey(surface);
    if (this.cut !== null && this.cut.key !== showing) this.cut = null;
    const cut = over && this.cut !== null && this.cut.beside !== true ? this.cut.rows : null;
    const full = { ...shown, rows: Math.max(shown.rows, layout.map.row + layout.map.rows - shown.row) };
    const rect = !over ? shown : cut !== null ? { ...shown, rows: cut } : full;
    // The map view's whole height under the panel, as the compositor left it: what a cut panel draws past its rows is given back too.
    this.persons.attach(this.host.readers);
    const under = over ? new CellsSaved(surface, full) : null;
    const records = recordsAt(surface);
    surface.fill(rect, t.black);
    const rule = surface.glyphs.index('│');
    for (let r = 0; r < rect.rows; r += 1) surface.put(rect.col, rect.row + r, rule, t.border, t.black);
    const panel = this.panels().find((p) => p.id === this.ui.panel) ?? (this.ui.panel === 'workshop' || this.ui.panel === 'depot' ? { id: this.ui.panel, title: this.strings.get(`ui.panel.${this.ui.panel}.title`), hotkey: '' }
        : this.ui.panel === 'building' ? { id: 'building', title: this.strings.get('ui.panel.building.title'), hotkey: '' } : undefined);
    if (panel === undefined) return;
    const inner = { col: rect.col + 1, row: rect.row, cols: rect.cols - 1, rows: rect.rows - (over ? 1 : 0) };
    this.landmarks.set(`panel:${panel.id}`, { col: inner.col, row: inner.row, cols: inner.cols, rows: 1 });
    // The title row ends with `[x]`, a button that closes the panel as `Esc` does with no tool armed.
    const key = this.strings.get('ui.panel.close');
    const title = this.panelTitle(panel.id, panel.title, surface);
    // 24 § Graphical interface › Marks: the sidebar is a panel, its frame on the rule, its title row the top edge.
    surface.mark({ kind: 'panel', rect, title });
    label(surface, inner.col + 1, inner.row, title, { fg: t.key, width: inner.cols - key.length - 2 });
    cellIcon(surface, inner.col, inner.row, panelIcon(panel.id));
    const closeAt = inner.col + inner.cols - key.length - 1;
    label(surface, closeAt, inner.row, key, { relabel: false });
    const closeCells = { col: closeAt, row: inner.row, cols: key.length, rows: 1 };
    this.closeCap = closeCells;
    surface.tooltip(closeCells, this.strings.get('ui.panel.close_tip'));
    surface.hit(closeCells, () => this.openPanel(null));
    // What a panel draws past the sidebar's last row is cut: the status rows repaint its words, so its marks and clicks go too.
    const drawn = { marks: surface.marks.length, hits: surface.hits.length, tooltips: surface.tooltips.length };
    let body = { col: inner.col, row: inner.row + 1, cols: inner.cols, rows: inner.rows - 1 };
    // A building's or a zone's panel opened from Look ends with `[Bksp] back`, a button (24 § Inspection).
    if (this.backToLook() && body.rows > 2) {
      body = { ...body, rows: body.rows - 1 };
      captionButtons(surface, body.col + 1, body.row + body.rows, this.strings.get('ui.look.panel_back'), [() => void this.returnToLook()], { width: body.cols - 2 });
    }
    const readers = this.host.readers;
    const ctx = this.ctx;
    if (panel.id === 'designate') drawDesignatePanel(surface, body, this.tool, this.strings, () => this.reprioritize(), () => this.undo(), () => this.clearTool(), (dz) => this.changeLevel(dz));
    else if (panel.id === 'build') drawBuildPanel(surface, body, this.build, ctx, { key: this.ordersCaptionKey(), run: () => void this.orderMissing() });
    else if (panel.id === 'zones') drawZonesPanel(surface, body, this.zones, ctx, () => this.removeZone(this.zones.selected), (id) => this.openListedZone(id), this.roomActions());
    else if (panel.id === 'stocks') drawStocksPanel(surface, body, this.stocks, ctx);
    else if (panel.id === 'units') drawUnitsPanel(surface, body, this.units, ctx);
    else if (panel.id === 'jobs') drawJobsPanel(surface, body, this.jobs, ctx, this.waitingOrders());
    else if (panel.id === 'labors') drawLaborsPanel(surface, body, this.labors, ctx);
    else if (panel.id === 'orders') drawOrdersPanel(surface, body, this.orders, ctx);
    else if (panel.id === 'workshop') drawWorkshopPanel(surface, body, this.workshopId, this.orders, ctx,
      (action, recipeId) => this.orders.workshopAction(ctx, this.workshopId, action, () => this.deconstruct(this.workshopId), recipeId));
    else if (panel.id === 'building') drawBuildingPanel(surface, body, this.building, ctx, (id) => this.deconstruct(id));
    else if (panel.id === 'animals') drawAnimalsPanel(surface, body, this.animals, ctx);
    else if (panel.id === 'mood') drawMoodPanel(surface, body, this.mood, ctx);
    else if (panel.id === 'population') drawPopulationPanel(surface, body, ctx);
    else if (panel.id === 'look') this.drawLook(surface, body);
    else if (panel.id === 'calendar') drawCalendarPanel(surface, body, ctx);
    else if (panel.id === 'overlays') drawOverlaysPanel(surface, body, this.overlayMenu, this.ui.overlays, this.strings);
    else if (panel.id === 'help') drawHelpPanel(surface, body, this.help, (spec) => void this.pressKey(spec));
    else if (panel.id === 'panels') this.drawPanelList(surface, body);
    else if (panel.id === 'debug' && this.host.debug !== undefined) drawDebugPanel(surface, body, this.debugPanel, ctx, this.host.debug);
    else if (panel.id === 'military') drawMilitaryPanel(surface, body, this.military, ctx, this.host);
    else if (panel.id === 'sorties') drawSortiesPanel(surface, body, this.sorties, ctx);
    else if (panel.id === 'threats') drawThreatsPanel(surface, body, this.threats, ctx, this.ui.deepFound, this.ui.breaches);
    else if (panel.id === 'civilizations') drawCivilizationsPanel(surface, body, this.civilizations, ctx, () => this.openTrade());
    else if (panel.id === 'depot') drawDepotPanel(surface, body, this.depot, ctx, () => this.moveGoods(), this.host.speed() === 0);
    else if (panel.id === 'log') drawLogPanel(surface, body, this.log.lines, this.logFilter, this.strings, readers.calendar.tick, (line, again) => {
      // A click centres on the entry's place; a click on the chosen entry goes there (T-679).
      if (again) this.goToLine(line);
      else if (line.focus !== undefined) this.focusLine(line.focus);
    }, this.logView, { names: this.namedCreatures(), open: (id) => this.inspectCreature(id), subject: (line) => this.logSubject(line)?.name ?? null, idea: (line) => this.ideaLine(line), feast: (line) => this.feastLine(line), raiders: (line) => this.raidersLine(line), tale: (line) => this.taleLine(line) !== 0, goTo: (line) => this.goToLine(line), view: (line) => this.viewLogSubject(line) }, ctx,
    (filter) => ctx.ownKey?.(String(filter + 1)));
    if (panel.id !== 'help') this.drawShiftNote(surface, body);
    // A cut panel that drew past the cap's rows cannot lay itself out in them.
    const end = rect.row + rect.rows;
    const past = cut !== null && under !== null && (under.changedFrom(end)
      || [surface.marks.slice(drawn.marks), surface.hits.slice(drawn.hits), surface.tooltips.slice(drawn.tooltips)].some((list) => list.some((r) => r.rect.row >= end)));
    cutPast(surface, rect, drawn);
    this.fitOver(surface, rect, records, under, cut !== null, showing, past);
  }

  /**
   * What a cut panel shows ({@link cut}): the panel, the thing it shows (the zone, the workshop, the
   * building, Look's subject) and the cap; another is measured again at the map view's whole height.
   */
  private cutKey(surface: Surface): string {
    const id = this.ui.panel ?? '';
    const thing = id === 'zones' ? this.zones.selected : id === 'workshop' ? this.workshopId : id === 'building' ? this.building.id : id === 'look' ? this.lookTitle('') : '';
    return `${id}|${thing}|${this.panelCap(surface) ?? ''}`;
  }

  /**
   * Whether the open panel lays itself out in fewer rows than it needs, its lists or its whole body
   * scrolling, so that it may be cut above the corner boxes (24 § Fortress screen layout). Those
   * that do not (fixed lines, or lists that stop at the panel's last row) stand beside the map
   * instead: Designate, Calendar, Civilizations, Overlays, Population and the panel list.
   */
  private scrollsWhenCut(): boolean {
    const id = this.ui.panel;
    return !(id === 'designate' || id === 'calendar' || id === 'civilizations' || id === 'overlays' || id === 'population' || id === 'panels');
  }

  /**
   * Graphics mode: the rows the open panel takes (`panelFit`), and whether it is laid over the map:
   * when they fit in `GUI_PANEL_OVER_SHARE` of the map view's rows under the stock bar. A panel
   * drawn over the map is cut to them, the map showing below it. One whose rows would reach the row
   * above the corner boxes is cut to the cap ({@link panelCap}) and, while it shows the same thing,
   * drawn into the cap's rows (`cut`), its lists scrolling as on a short window. A taller panel that
   * scrolls when cut ({@link scrollsWhenCut}: a workshop, a category's Build list) is cut so too
   * (T-1241), to the cap or, with no corner boxes, to the share, when those are at least
   * `GUI_PANEL_SCROLL_MIN_ROWS`, so the map does not move under it. One that draws past those rows
   * (`past`: it cannot lay itself out in them), or that does not scroll, stands beside the map
   * instead. Once it has settled for what it shows ({@link placed}) it keeps its place while it shows
   * the same thing: one laid over that grows past those rows is cut to them (a list scrolls; a panel
   * that cannot lay itself out there loses its last lines), and one beside the map that shrinks stays
   * beside it. The frame lays the sidebar out by {@link sidebarOver}, composing again when it has changed.
   */
  private fitOver(surface: Surface, rect: Rect, records: PanelRecords, under: CellsSaved | null, cut: boolean, key: string, past: boolean): void {
    if (surface.mode !== 'graphics') {
      this.overRows = null;
      this.cut = null;
      this.placed = null;
      return;
    }
    if (this.placed !== null && this.placed.key !== key) this.placed = null;
    const keptOver = this.placed?.over === true;
    const keptBeside = this.placed?.over === false;
    const settle = (over: boolean): void => { if (this.placed === null) this.placed = { key, over }; };
    const fit = panelFit(surface, rect, records, surface.theme.black);
    if (cut && past && this.cut !== null) {
      if (keptOver) {
        // Laid over while it shows the same thing: it keeps the cap's rows, its last lines cut.
        this.overRows = rect.rows;
        if (under !== null) fitPanel(surface, rect, records, { rows: rect.rows, foot: 0, footer: 0, footerAt: rect.row + rect.rows }, records.marks, under);
        return;
      }
      // It stands beside the map while it shows the same thing; this drawing is cut at the cap meanwhile.
      this.cut = { ...this.cut, beside: true };
      this.overRows = null;
      settle(false);
      if (under !== null) fitPanel(surface, rect, records, { rows: rect.rows, foot: 0, footer: 0, footerAt: rect.row + rect.rows }, records.marks, under);
      return;
    }
    if (this.cut?.beside === true && this.cut.key === key) {
      this.overRows = null;
      settle(false);
      return;
    }
    if (cut) {
      this.overRows = fit.rows;
      settle(true);
      if (under !== null) fitPanel(surface, rect, records, fit, records.marks, under);
      return;
    }
    const map = this.host.layout().map;
    // A workshop's lists, the boxes given way to them, may take the map view's whole height under the stock bar.
    const most = this.workshopLists() ? Math.max(0, map.rows - 1) : Math.floor(GUI_PANEL_OVER_SHARE * Math.max(0, map.rows - 1));
    const cap = this.panelCap(surface);
    // The rows a laid-over panel may take: down to two rows above the corner boxes, and no more than the share.
    const rows = cap === null ? most : Math.min(cap, most);
    const scrolls = this.scrollsWhenCut();
    // A taller panel whose lists scroll is cut to them too when they show enough of it (T-1241), so the map keeps its place.
    const tall = fit.rows > most && scrolls && rows >= GUI_PANEL_SCROLL_MIN_ROWS;
    // Laid over before, while it shows the same thing: cut to those rows rather than set beside the map.
    const cutOver = (): void => {
      this.overRows = rows;
      this.cut = { key, rows };
      // Drawn into those rows from the next composition on; this drawing is cut there meanwhile.
      if (under !== null) fitPanel(surface, rect, records, { rows, foot: 1, footer: 0, footerAt: rect.row + rect.rows }, records.marks, under);
    };
    if (keptBeside) {
      this.overRows = null;
      return;
    }
    if (fit.rows > rows && (tall || (fit.rows <= most && cap !== null))) {
      // One that does not scroll would lose its last lines there: it stands beside the map while it shows the same thing.
      if (!scrolls && !(keptOver && rows >= 2)) {
        this.cut = { key, rows, beside: true };
        this.overRows = null;
        settle(false);
        return;
      }
      // Its title row and its foot at the least; else it stands beside the map.
      if (rows < 2) {
        this.overRows = null;
        settle(false);
        return;
      }
      cutOver();
      return;
    }
    if (fit.rows > most && keptOver && rows >= 2) {
      cutOver();
      return;
    }
    this.overRows = fit.rows <= most ? fit.rows : null;
    settle(this.overRows !== null);
    if (under !== null && this.overRows !== null) fitPanel(surface, rect, records, fit, records.marks, under);
  }

  /**
   * Graphics mode: the rows of the open panel when it is laid over the map, as its last drawing
   * took them; null when it stands beside the map (a panel as tall as the view), in glyph mode and
   * with no panel shown.
   */
  sidebarOver(): number | null {
    return this.ui.panel !== null && this.ui.sidebar ? this.overRows : null;
  }

  /**
   * A panel that shows an `[S-x]` caption ends with a dim "S- is Shift" line when its last row is
   * free (24 § Rules); in glyph mode only, as graphics mode's caps draw the Shift sign for `S-`.
   */
  private drawShiftNote(surface: Surface, body: Rect): void {
    if (body.rows < 2 || surface.mode === 'graphics') return;
    const glyphs = surface.cells.glyph;
    const blank = (row: number): boolean => {
      for (let col = body.col; col < body.col + body.cols; col += 1) { const g = glyphs[row * surface.cols + col] as number; if (g !== 0 && g !== 32) return false; }
      return true;
    };
    const last = body.row + body.rows - 1;
    if (!blank(last)) return;
    for (let row = body.row; row < last; row += 1) {
      const text = rowText(surface.cells, surface.glyphs, row).slice(body.col, body.col + body.cols);
      if (text.includes('[S-')) {
        label(surface, body.col + 1, last, this.strings.get('ui.panel.shift_note'), { fg: surface.theme.dim, width: body.cols - 2, keys: false });
        return;
      }
    }
  }

  private drawStatus(surface: Surface, rect: Rect): void {
    if (rect.rows <= 0) return;
    const t = surface.theme;
    const readers = this.host.readers;
    const loadShedding = this.host.loadSheddingActive === true;
    // A view-only final save never runs: row 1 has no speed field, and row 2 says why (24 § The legend record).
    const viewOnly = this.viewOnlyLine() !== null;
    const row1 = statusRow1(readers, this.strings, this.ui.z, this.host.speed(), rect.cols, loadShedding, viewOnly);
    labelRow(surface, rect.col, rect.row, rect.cols, row1);
    // The date opens the calendar panel; the weather glyph takes its colour (T-M3-08).
    const speed = this.host.speed();
    const fields = statusFields(readers, this.strings, this.ui.z, speed, loadShedding, viewOnly, rect.cols);
    const speedField = viewOnly ? -1 : fields.length - 1;
    const fieldSpacing = statusFieldSpacing(fields, this.strings, rect.cols);
    const hearthUp = this.strings.get('ui.status.hearth_up');
    let fieldCol = rect.col + 1;
    for (const [k, field] of fields.entries()) {
      if (field.startsWith('+') || field.startsWith('!')) label(surface, fieldCol, rect.row, field, { fg: t.danger, width: rect.cols - (fieldCol - rect.col), keys: false });
      if (field === hearthUp) label(surface, fieldCol, rect.row, field, { fg: t.alert, width: rect.cols - (fieldCol - rect.col), keys: false });
      if (loadShedding && !viewOnly && field === fields[fields.length - 1]) label(surface, fieldCol, rect.row, field, { fg: surface.color('yellow'), width: rect.cols - (fieldCol - rect.col), keys: false });
      // A paused fortress says so in words, in the key colour, when the row has room (`║ paused`).
      if (k === speedField && speed === 0 && field !== speedText(0)) label(surface, fieldCol, rect.row, field, { fg: t.key, width: rect.cols - (fieldCol - rect.col), keys: false });
      fieldCol += Array.from(field).length + fieldSpacing;
    }
    const date = Array.from(fields[0] ?? '').length;
    const weather = weatherOf(readers);
    // A short row (fortress-screen.md § Status row 1) says its shortened words in tooltips; graphics mode's icons say the weather's and the spirit's.
    const short = statusShort(readers, this.strings, this.ui.z, speed, loadShedding, viewOnly, rect.cols);
    // Every field of row 1 is a button (T-270): the date and the weather open the Calendar, `☺` Units, `♥` Mood, `+n` Units with the wounded first, `!n` Threats, `$` Civilizations; the speed pauses or resumes, and a right click steps it.
    this.speedRegion = null;
    let hitCol = rect.col + 1;
    fields.forEach((field, k) => {
      const width = Array.from(field).length;
      const cells = { col: hitCol, row: rect.row, cols: width, rows: 1 };
      hitCol += width + fieldSpacing;
      if (k === (viewOnly ? fields.length - 1 : fields.length - 2)) this.landmarks.set('z', cells);
      if (short > 1 && k === 0) surface.tooltip(cells, statusDate(readers, this.strings));
      if (short > 0 && k === 1 && weather !== null && surface.mode !== 'graphics') surface.tooltip(cells, weatherField(readers, this.strings) ?? field);
      if (short > 2 && field === '♥' && surface.mode !== 'graphics') surface.tooltip(cells, moodTierName(this.strings, readers.of<MoraleReader>('15').hallSpiritTier()));
      if (k === 0 || (k === 1 && weather !== null)) surface.hit(cells, () => this.openPanel('calendar'));
      else if (k === speedField) {
        this.speedRegion = cells;
        this.landmarks.set('speed', cells);
        surface.tooltip(cells, speed === 0 ? this.strings.get('ui.status.speed_tip_paused') : this.strings.get('ui.status.speed_tip_running', { speed }));
        surface.hit(cells, () => this.togglePause());
      } else if (field.startsWith('☺')) surface.hit(cells, () => this.openPanel('units'));
      else if (field.startsWith('♥')) surface.hit(cells, () => this.openPanel('mood'));
      else if (field.startsWith('+')) {
        surface.tooltip(cells, this.strings.get('ui.status.wounded_tip', { n: field.slice(1) }));
        surface.hit(cells, () => { this.openPanel('units'); this.units.setTab(0); this.units.woundedFirst = true; });
      } else if (field.startsWith('!')) {
        surface.tooltip(cells, this.strings.get('ui.status.hostiles_tip', { n: field.slice(1) }));
        surface.hit(cells, () => this.openPanel('threats'));
      } else if (field === hearthUp) {
        surface.tooltip(cells, this.strings.get('ui.status.hearth_up_tip'));
        surface.hit(cells, () => this.openPanel('military'));
      } else if (field.startsWith('$')) surface.hit(cells, () => this.openPanel('civilizations'));
    });
    // `[Esc] menu` and `[?] help` at the right edge are buttons too.
    const left = ` ${fields.join(' '.repeat(fieldSpacing))}`;
    const right = statusRight(this.strings, Array.from(left).length, rect.cols);
    // The row is drawn with its keys as they are bound now, so the buttons are measured that way too.
    const shown = (text: string): number => Array.from(surface.keyNames?.(text) ?? text).length;
    const rightStart = rect.col + Math.max(Array.from(left).length + 1, rect.cols - shown(right.text));
    const menuCells = { col: rightStart, row: rect.row, cols: shown(right.menu), rows: 1 };
    this.landmarks.set('menu', menuCells);
    surface.hit(menuCells, () => this.host.gameMenu?.());
    surface.hit({ col: rightStart + shown(right.menu) + 2, row: rect.row, cols: shown(right.help), rows: 1 }, () => this.togglePanel('help'));

    if (weather !== null && fields.length > 1) {
      const at = rect.col + 1 + date + fieldSpacing;
      surface.put(at, rect.row, surface.glyphs.index(weatherGlyph(weather)), weatherColor(weather, t), t.black);
    }
    markStatusRow1(surface, rect, readers, this.strings, this.ui.z, speed, { ...this.viewColumns(), z: this.ui.z }, loadShedding, viewOnly);
    // A message too long for row 2 wraps onto row 3, the hover line giving way while it shows.
    let wrapped = false;
    const text2 = rect.rows > 1 ? this.statusRow2(rect.cols - 1) : '';
    // What the pointer is on may take both rows while row 2 has nothing but the panels' keys to show (a carving's line).
    const under = this.hover !== null && rect.rows > 2 && this.playground === null && text2 === this.keymap.relabel(statusPanelStrip(this.strings, rect.cols - 1), this.labelContexts()) ? this.hoverLine() : '';
    const spread = under.length + 1 > rect.cols && rect.cols > 2 ? wrapHang(under, rect.cols - 1, 0) : [];
    if (spread.length === 2) {
      wrapped = true;
      surface.tooltip({ col: rect.col, row: rect.row + 1, cols: rect.cols, rows: 2 }, under);
      spread.forEach((line, k) => labelRow(surface, rect.col, rect.row + 1 + k, rect.cols, ` ${line}`, { fg: t.text, relabel: false }));
      markHoverPicture(surface, rect.col, rect.row + 1, readers, this.host.registry, this.hoverTile());
    } else if (rect.rows > 1) {
      const full = ` ${text2}`;
      const chars = Array.from(full);
      // A notice that warns (a pasture that cannot feed its grazers) is drawn in the alert colour.
      const notice = this.currentNotice;
      const fg = this.sealShown || this.message?.alert === true && notice !== null && text2 === this.keymap.relabel(notice, this.labelContexts()) ? t.alert : t.text;
      const lines = chars.length > rect.cols && rect.cols > 2 ? wrapHang(text2, rect.cols - 1, 0) : [text2];
      if (lines.length === 2 && rect.rows > 2) {
        wrapped = true;
        lines.forEach((line, k) => {
          labelRow(surface, rect.col, rect.row + 1 + k, rect.cols, ` ${line}`, { fg, relabel: false });
          this.hitRowKeys(surface, rect.col, rect.row + 1 + k, ` ${line}`);
        });
        this.hitStrip(surface, rect, ` ${lines[0] as string}`);
      } else if (chars.length > rect.cols && rect.cols > 0) {
        surface.tooltip({ col: rect.col, row: rect.row + 1, cols: rect.cols, rows: 1 }, text2);
        const visible = `${chars.slice(0, rect.cols - 1).join('')}…`;
        labelRow(surface, rect.col, rect.row + 1, rect.cols, visible, { fg, relabel: false });
        this.hitRowKeys(surface, rect.col, rect.row + 1, visible);
        this.hitStrip(surface, rect, visible);
      } else {
        labelRow(surface, rect.col, rect.row + 1, rect.cols, full, { fg, relabel: false });
        this.hitRowKeys(surface, rect.col, rect.row + 1, full);
        this.hitStrip(surface, rect, full);
      }
    }
    if (rect.rows > 2 && !wrapped) {
      // The hover line: always the tile under the mouse (or the cursor), whatever row 2 shows.
      const hover = this.hoverLine();
      const full = ` ${hover}`;
      const chars = Array.from(full);
      const row = rect.row + 2;
      if (chars.length > rect.cols && rect.cols > 0) {
        surface.tooltip({ col: rect.col, row, cols: rect.cols, rows: 1 }, hover);
        labelRow(surface, rect.col, row, rect.cols, `${chars.slice(0, rect.cols - 1).join('')}…`, { fg: t.text, relabel: false });
      } else {
        labelRow(surface, rect.col, row, rect.cols, full, { fg: t.text, relabel: false });
      }
      if (hover !== '') markHoverPicture(surface, rect.col, row, readers, this.host.registry, this.hoverTile());
    }
  }

  /** What the raid's banner reads and what its buttons do: `[m] [3]`, a log line's go-to, the pause key. */
  private bannerScene(): BannerScene {
    const boxes = this.minimap.layout();
    return {
      readers: this.host.readers, registry: this.host.registry, strings: this.strings, view: this.mapView(), cellPx: this.host.cellPx?.() ?? 0, z: this.ui.z, paused: this.host.speed() === 0,
      avoid: boxes === null ? [] : [boxes.box, boxes.gauge, ...(boxes.camera === null ? [] : [boxes.camera.box])],
      // The banner draws only in graphics mode, where the feed's cards are drawn just after it.
      cards: (rest) => this.feed.cardRects('graphics', rest, this.banner.feedLines(this.log.lines), this.host.now(), this.strings, this.ctx),
      alarm: () => { this.openPanel('military'); this.military.setAlert(this.ctx, 'hearth', (cmd) => this.host.submit(cmd)); },
      goTo: (tile) => this.focusLine(tile),
      pause: () => this.togglePause(),
    };
  }

  /**
   * Whether the boxes over the map (the minimap, the level gauge and the camera bar) are drawn: with the
   * Minimap setting on, and not while a workshop's panel or Build's Workshops list is open, which take
   * the rows above them for their lists (24 § The minimap and the level gauge).
   */
  private boxesOn(): boolean {
    return this.settings.minimap !== false && !this.workshopLists();
  }

  /** A workshop's panel or Build's Workshops list is open: the boxes over the map give way to its lists. */
  private workshopLists(): boolean {
    return this.ui.sidebar && (this.ui.panel === 'workshop' || (this.ui.panel === 'build' && this.build.category === 'workshop'));
  }

  /** What the minimap shows this frame (graphics mode). */
  private minimapFrame(): MinimapFrame {
    const view = this.mapView();
    return { readers: this.host.readers, registry: this.host.registry, strings: this.strings, on: this.boxesOn(), scale: this.host.interfaceScale?.() ?? 1, z: this.ui.z, centre: view.centre(), columns: view.columns() };
  }

  /** What a press or a drag on the minimap and the level gauge does: the camera's moves of the keys. */
  private minimapActions(): MinimapActions {
    return {
      centreOn: (x, y) => this.minimapCentre(x, y),
      changeZ: (dz) => this.minimapLevel(dz),
      // The camera bar: what the turn keys and the zoom keys do (the zoom about the view's centre).
      turn: (delta) => this.mapView().turn(delta),
      zoom: (delta) => this.host.zoom(delta),
    };
  }

  /** A click on the minimap (graphics mode): the view centres on the tile exactly, not framed, so a drag follows the pointer. */
  private minimapCentre(x: number, y: number): void {
    this.lookFollow = false;
    this.host.centerOn(x, y, this.ui.z, true);
  }

  /** A click on the level gauge (graphics mode): a level up or down, as `>` and `<` step it. */
  private minimapLevel(dz: number): void {
    this.lookFollow = false;
    this.host.changeZ(dz);
  }

  /**
   * The danger key (`End`): the view goes to the raid of the banner showing, its party where it is
   * now, as `Go there` does; else to the wild beast hunting or attacking the fortress that is nearest
   * its quarry, where it is now; else to the place of the newest danger line that has one; marked
   * whichever it is. With none, the status row says so.
   */
  goToDanger(): void {
    const line = [...this.log.lines].reverse().find((l) => (l.severity === 'danger' || l.key?.startsWith('announce.dangerous_arrived') === true) && l.focus !== undefined);
    const tile = this.banner.target(this.host.readers) ?? nearestBeast(this.host.readers) ?? line?.focus ?? null;
    if (tile === null) this.notice(this.strings.get('ui.status.no_danger'));
    else this.focusLine(tile);
  }

  /** A click on a log card or on the strip: the view goes to its line's focus, as a log entry's does, and a line of an idea opens it. */
  private focusFeedLine(line: LogLine): void {
    this.openIdea(line);
    if (line.focus !== undefined) this.focusLine(line.focus);
  }

  /**
   * Each complete `[x] name` entry of the hotkey strip on row 2 does what its key does. The strip
   * names the panel letters' defaults; the row shows, and a click presses, the key each has now.
   */
  /**
   * Status row 2's keys are buttons (24 § Keyboard parity): each `[k] words` piece of the line as
   * shown (`[Esc] cancel` with a tool armed, `[r] rotate  [x] material` while placing a building)
   * presses its key as it is bound now, the key the line names. The strip's entries take their own
   * clicks after these.
   */
  private hitRowKeys(surface: Surface, col: number, row: number, shown: string): void {
    const runs = keyCells(surface, shown, { relabel: false }).map((cell) => {
      const spec = tokenSpec(cell.key);
      return spec === null ? null : () => void this.key({ key: spec.key, repeat: false, shift: spec.shift, ctrl: spec.ctrl, alt: false, meta: false });
    });
    captionHits(surface, col, row, shown, runs, { relabel: false });
  }

  /**
   * Graphics mode draws a key that words name as a key cap, and a press on a cap presses its key (24 § The status bar,
   * the log and notifications): on a line of the log strip or a card of the feed, whose keys are those of the main
   * screen whatever panel is open, and in a panel's words, where nothing else takes the click. Help's list of keys
   * only names them. False when the press is on no such cap.
   */
  private pressCap(p: CellPointer): boolean {
    const s = this.last;
    if (s === null) return false;
    const over = (r: Rect): boolean => p.col >= r.col && p.row >= r.row && p.col < r.col + r.cols && p.row < r.row + r.rows;
    if (!s.marks.some((m) => m.kind === 'keycap' && over(m.rect))) return false;
    const line = this.feed.cardAt(p.col, p.row) !== null || (this.logRect !== null && over(this.logRect));
    if (!line && (this.pointOfCell(p) !== null || s.hitAt(p.col, p.row) !== null || this.ui.panel === 'help')) return false;
    const card = line ? s.marks.filter((m) => m.kind === 'card' && over(m.rect)).pop()?.rect : undefined;
    // A panel's words wrap too (`([Esc]` and, a row lower, `then [o])`): the rows above the press are read with it.
    const side = this.host.layout().sidebar;
    const top = side === null ? p.row : Math.max(side.row, p.row - 2);
    const words = card ?? (line || side === null ? { col: 0, row: p.row, cols: s.cols, rows: 1 } : { col: side.col, row: top, cols: side.cols, rows: p.row - top + 1 });
    const specs = this.capKeys(capsIn(s, words), over, line);
    if (specs === null) return false;
    specs.forEach((spec, k) => {
      if (line && k === 0) {
        const id = this.panelOfKey(spec);
        if (id !== null) {
          if (this.ui.panel !== id || !this.ui.sidebar) this.pressPanel({ key: spec.key, repeat: false, shift: false, ctrl: false, alt: false, meta: false });
          else this.toSquadToCall();
          return;
        }
        // A letter of the main screen (`[v]` the tale) is not the open panel's.
        if (spec.key.length === 1 && this.ui.panel !== null) this.openPanel(null);
      }
      this.pressKey(spec);
    });
    return true;
  }

  /** The panel a key opens on the main screen as the keys are bound now, or null. */
  private panelOfKey(spec: KeySpec): string | null {
    if (spec.ctrl || spec.shift) return null;
    return FORTRESS_PANEL_KEYS.find((f) => (this.keymap.keyNow('fortress_panel', f.key)?.key ?? f.key) === spec.key)?.id ?? null;
  }

  /**
   * What a press on one of a sentence's caps presses. Keys to press in turn, `[m] [3]` and `[m] then [3]`, all of them
   * up to the one pressed. A key of a panel the words name before it (`In Jobs [j], [p] makes a job sooner`, `[m] [3]
   * sends the civilians to shelter, Active [v] …`) wants a choice made there first: the panel's own alone.
   */
  private capKeys(caps: readonly DrawnCap[], over: (r: Rect) => boolean, line: boolean): KeySpec[] | null {
    const at = caps.findIndex((cap) => over(cap.rect));
    if (at < 0) return null;
    const spec = (k: number): KeySpec | null => tokenSpec((caps[k] as DrawnCap).key);
    const before = (k: number): string => (caps[k] as DrawnCap).before;
    const opens = (k: number): boolean => { const own = spec(k); return own !== null && this.panelOfKey(own) !== null; };
    let from = at;
    while (from > 0 && /^ (then )?$/.test(before(from))) from -= 1;
    let to = at;
    if (from === at) {
      let first = at;
      while (first > 0 && /^(,|,? and|, then) $/.test(before(first))) first -= 1;
      if (line && first === at && !opens(at) && /^\w$/.test(spec(at)?.key ?? '') && !/[.!?] $/.test(before(at))) {
        while (first > 0 && !opens(first)) first -= 1;
      }
      if (first < at && opens(first)) from = to = first;
    }
    const keys = caps.slice(from, to + 1).map((cap) => tokenSpec(cap.key));
    return keys.some((key) => key === null) ? null : (keys as KeySpec[]);
  }

  private hitStrip(surface: Surface, rect: Rect, shown: string): void {
    const contexts = this.labelContexts();
    const entries = this.strings.get('ui.status.strip').split('  ');
    // A notice may name a panel too (`[o] orders one` beside a missing material), and its key is the key as it is.
    const strip = shown.startsWith(` ${this.keymap.relabel(entries[0] as string, contexts)}`);
    for (const written of entries) {
      const entry = this.keymap.relabel(written, contexts);
      const at = shown.indexOf(entry);
      const letter = /^\[(.)\]/.exec(written)?.[1];
      if (at < 0 || letter === undefined) continue;
      const spec = this.keymap.keyNow('fortress_panel', letter);
      const press = { key: spec?.key ?? letter, repeat: false, shift: spec?.shift ?? false, ctrl: spec?.ctrl ?? false, alt: false, meta: false };
      const cells = { col: rect.col + Array.from(shown.slice(0, at)).length, row: rect.row + 1, cols: Array.from(entry).length, rows: 1 };
      const panel = FORTRESS_PANEL_KEYS.find((p) => p.key === letter)?.id;
      if (panel !== undefined) this.landmarks.set(`strip:${panel}`, cells);
      surface.hit(cells, () => void (panel === undefined || !strip ? this.key(press) : this.pressPanel(press)));
    }
    // 24 § Playground: the erase tool's entry on the playground's line arms it, as its key does.
    if (this.playground !== null) {
      for (const id of ['ui.playground.erase_entry', 'ui.playground.erase_entry_short']) {
        const entry = this.keymap.relabel(this.strings.get(id), contexts);
        const at = shown.indexOf(entry);
        if (at < 0) continue;
        const cells = { col: rect.col + Array.from(shown.slice(0, at)).length, row: rect.row + 1, cols: Array.from(entry).length, rows: 1 };
        this.landmarks.set('strip:erase', cells);
        surface.hit(cells, () => this.toggleErase());
        break;
      }
    }
    // `[≡] more` at the strip's end opens the list of every panel; a panel the strip leaves out is
    // found there, so the tutorial lights it when it lights such a panel.
    const more = this.strings.get('ui.status.strip_more');
    const at = shown.lastIndexOf(more);
    if (at < 0) return;
    const cells = { col: rect.col + Array.from(shown.slice(0, at)).length, row: rect.row + 1, cols: Array.from(more).length, rows: 1 };
    this.landmarks.set('strip:panels', cells);
    for (const p of PANEL_LIST) if (!this.landmarks.has(`strip:${p}`)) this.landmarks.set(`strip:${p}`, cells);
    surface.tooltip(cells, this.strings.get('ui.status.strip_more_tip'));
    surface.hit(cells, () => this.togglePanel('panels'));
  }

  /** A level down or up (`<` `>`): the view stops following. */
  private changeLevel(dz: number): void {
    this.lookFollow = false;
    this.host.changeZ(dz);
  }

  /** A key as a button presses it: the key a binding has now, what the key does. */
  private pressKey(spec: KeySpec | null): boolean {
    if (spec === null) return false;
    return this.key({ key: spec.key, repeat: false, shift: spec.shift, ctrl: spec.ctrl, alt: false, meta: false });
  }

  /**
   * The panel list (`[≡] more`): a row a panel, `[k] Title` with the key it has now and in graphics
   * mode its icon; a click on a row does what its key does.
   */
  private drawPanelList(surface: Surface, rect: Rect): void {
    const all = this.panels();
    let row = rect.row + 1;
    for (const id of PANEL_LIST) {
      const panel = all.find((p) => p.id === id);
      if (panel === undefined) continue;
      if (row >= rect.row + rect.rows) break;
      const letter = id === 'help' ? '?' : FORTRESS_PANEL_KEYS.find((p) => p.id === id)?.key;
      if (letter === undefined) continue;
      const cells = { col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 };
      cellIcon(surface, rect.col + 1, row, panelIcon(id));
      label(surface, rect.col + 3, row, `[${letter}] ${panel.title}`, { width: rect.cols - 4 });
      rowMark(surface, cells, false);
      const spec = this.keymap.keyNow(id === 'help' ? 'global' : 'fortress_panel', letter);
      surface.hit(cells, () => void this.pressKey(spec));
      row += 1;
    }
  }

  /** The view-only line of a final save open on the screen, or null while the fortress plays. */
  private viewOnlyLine(): string | null {
    return this.host.viewOnlyLine?.() ?? null;
  }

  /** Pause, or resume at the last speed (the pause key and the speed glyph). */
  private togglePause(): void {
    const speed = this.host.speed();
    if (speed === 0) this.host.setSpeed(this.lastSpeed);
    else {
      this.lastSpeed = speed;
      this.host.setSpeed(0);
    }
  }

  /** A right click on the speed glyph: the next speed, 1x to 2x to 4x to 1x; paused stays paused. */
  private cycleSpeed(): void {
    const now = this.host.speed();
    const current = now === 0 ? this.lastSpeed : now;
    const next = SPEEDS[(SPEEDS.indexOf(current) + 1) % SPEEDS.length] as Speed;
    this.lastSpeed = next;
    if (now === 0) this.notice(this.strings.get('ui.status.paused_speed', { speed: next }));
    else this.host.setSpeed(next);
  }

  /** Designate's `[Del] clear`, by key or by click: the box that clears what is marked, as a tool of its own. */
  private clearTool(): void {
    this.tool.cancel();
    this.tool.clearing = true;
  }

  /**
   * Row 2: "the hotkey strip …; with a tool active it shows the tool name, the priority, the
   * rectangle size while dragging, and `[Esc] cancel`." A rejection reason takes the row for
   * `STATUS_HINT_SECONDS` or until replaced earlier by starting a drag, a new ghost state or a new
   * notice (T-243). The tile under the mouse is on row 3, the hover line ({@link hoverLine}).
   */
  statusRow2(cols = Infinity): string {
    // Each key the row names is the key its binding has now (24 § Settings).
    return this.keymap.relabel(this.statusText2(cols), this.labelContexts());
  }

  private statusText2(cols: number): string {
    const s = this.strings;
    this.sealShown = false;
    this.syncCursor();
    if (this.dragging || this.build.anchor !== null || this.zones.anchor !== null || this.tool.anchor !== null || this.selection !== null) {
      this.clearNotice();
    }
    if (this.build.active && this.build.anchor === null && !this.dragging) {
      const placed = this.build.placementAt(this.ctx, this.actionPoint());
      if (placed !== null) return placed;
    }
    // A ghost that differs from the one the notice was written over, or that appeared since a notice
    // written with no build tool (a zone's made line, then a workshop picked), is a new ghost state.
    if (this.build.active && this.message !== null && this.ghostKey() !== (this.noticeGhost ?? '')) {
      this.clearNotice();
    }
    const notice = this.currentNotice;
    if (notice !== null) return notice;
    const viewOnly = this.viewOnlyLine();
    if (viewOnly !== null) return viewOnly;
    if (this.pointer !== null && this.last !== null) {
      const tip = this.last.tooltipAt(this.pointer.col, this.pointer.row);
      if (tip !== null) return tip.text;
    }
    if (this.ui.panel === 'zones' && this.zones.stockpile.linkingFor !== 0) {
      return s.get('ui.stockpile.link_prompt', { name: zoneName(this.ctx, this.zones.stockpile.linkingFor) });
    }
    if (this.ui.panel === 'building' && this.building.linking) {
      return s.get('ui.status.link', { building: buildingName(this.ctx, this.building.id), kinds: s.get('ui.building.linkable') });
    }
    if (this.build.listing && !this.build.active && this.ui.panel === 'build') return this.buildChooseLine();
    if (this.picking() && this.ui.panel === 'military') {
      return s.get(this.military.settingKill ? 'ui.status.pick_kill' : this.military.settingFollow ? 'ui.status.pick_follow' : this.military.settingPatrol ? 'ui.status.pick_patrol' : 'ui.status.pick_station');
    }
    if (this.build.active) {
      const row = this.build.current(this.ctx);
      const name = row === undefined ? '' : row.name.charAt(0).toUpperCase() + row.name.slice(1);
      const p = this.actionPoint();
      const from = this.build.anchor;
      if (from !== null) {
        // D-U6: "the status bar shows the count" while dragging, and what the stock cannot supply.
        const to = this.build.end ?? p;
        const plan = this.build.plan(this.ctx, from, { x: to.x, y: to.y, z: from.z });
        const count = plan.blocked === 0 ? s.get('ui.status.build_drag', { tool: name, n: plan.ok.length })
          : s.get(plan.blocked === 1 ? 'ui.status.build_drag_blocked_one' : 'ui.status.build_drag_blocked', { tool: name, n: plan.ok.length, blocked: plan.blocked });
        const stock = this.stockText(plan.ok.length);
        const kindOf = (i: TileIndex): TileKind => this.host.readers.map.kindAt(i);
        const clears = this.clearsText(plan.ok.filter((i) => kindOf(i) === TileKind.Sapling || kindOf(i) === TileKind.Shrub),
          row?.category === 'construction' ? 0 : plan.ok.filter((i) => kindOf(i) === TileKind.Tree).length);
        const counted = [count, this.wouldSeal(plan.ok), clears].filter((part) => part !== '').join(' · ');
        return stock === '' ? counted : `${counted} · ${stock}`;
      }
      const ghost = this.build.ghost(this.ctx, p);
      const blocked = ghost === null || row === undefined ? null : blockedText(this.ctx, row.id, ghost);
      const stock = this.stockText(0);
      if (blocked !== null) return stock === '' ? s.get('ui.status.build_blocked', { tool: name, reason: blocked }) : s.get('ui.status.build_blocked_stock', { tool: name, reason: blocked, stock });
      // 14 § Placement: the placement shows what the builder will clear.
      const clears = ghost === null ? '' : this.clearsText(ghost.clears, ghost.fells.length);
      const powder = ghost === null ? '' : this.powderWay(this.trapPowder(), ghost.tiles[0]);
      // 14 § The pyre: the player is told before a fire is built beside what burns.
      const catches = ghost !== null && row?.id === 'pyre' && this.host.readers.of<import('@systems/buildings').BuildingsReader>('14').pyreCatches(ghost.tiles) ? s.get('ui.build.pyre_catches') : '';
      const tool = [name, ghost === null ? '' : this.wouldSeal(ghost.tiles), clears, powder, catches].filter((part) => part !== '').join(' · ');
      if (stock !== '') return s.get('ui.status.build_stock', { tool, stock });
      return s.get(this.build.multi(this.ctx) ? 'ui.status.build_many' : row?.category === 'workshop' ? 'ui.status.build_once' : 'ui.status.build', { tool });
    }
    if (this.zones.planning) return this.roomStatus();
    if (this.zones.selected !== 0 && this.ui.panel === 'zones' && this.zones.anchor === null && !this.zones.resizing) {
      return s.get('ui.zone.selected_status', { name: zoneName(this.ctx, this.zones.selected), n: this.host.readers.has('14') ? (this.host.readers.of<import('@systems/buildings').BuildingsReader>('14').zone(this.zones.selected)?.tiles.length ?? 0) : 0 });
    }
    if (this.zones.active) {
      const name = this.zones.resizing ? s.get('ui.zone.resize') : s.get(`ui.zone.type.${this.zones.kind ?? ''}`);
      const a = this.zones.anchor;
      const b = this.zones.end ?? this.aimPoint();
      if (a !== null && b !== null) {
        const w = Math.abs(a.x - b.x) + 1;
        const h = Math.abs(a.y - b.y) + 1;
        const type = this.zones.kind ?? '';
        const ok = rectTiles(this.host.readers.map, a, b).filter(this.zones.rectOk(this.ctx, type, a, b, this.zones.resizing ? this.zones.selected : 0)).length;
        // A first corner set by a click: the rectangle follows the cursor until the second (24 § Input model).
        return s.get(this.zones.end === null && !this.dragging ? 'ui.status.zone_corner' : 'ui.status.zone_drag', { tool: name, w, h, n: w * h, ok });
      }
      return this.zones.resizing ? s.get('ui.status.zone_resize', { name: zoneName(this.ctx, this.zones.selected) }) : s.get('ui.status.zone', { tool: name });
    }
    if (this.tool.active) {
      const name = this.tool.name(s);
      const a = this.tool.anchor;
      const b = this.tool.end ?? this.aimPoint();
      // The stairs tool's first corner: one more click there, or a level change for a shaft.
      if (this.tool.kind === 'stairs' && !this.tool.clearing && a !== null && (b === null || (b.x === a.x && b.y === a.y && b.z === a.z))) return s.get('ui.status.stairs_top', { z: a.z });
      if (a !== null && b !== null) {
        const w = Math.abs(a.x - b.x) + 1;
        const h = Math.abs(a.y - b.y) + 1;
        const d = boxLevels(a, b);
        // 11 § Concepts: the priority says which end of the scale it is at, "2 (urgent)".
        const priority = priorityWithWord(s, this.tool.priority);
        const size = d > 1 ? s.get('ui.status.drag_box', { tool: name, w, h, d, n: w * h * d, priority }) : s.get('ui.status.drag', { tool: name, w, h, n: w * h, priority });
        // A first corner set by a click marks nothing yet: the row says what is missing (24 § Input model).
        const text = this.tool.end !== null || this.dragging ? size
          : w * h * d === 1 ? s.get('ui.status.corner_one', { tool: name }) : s.get('ui.status.corner', { text: size });
        const box = this.boxBesideWater(text, a, b);
        const shaft = w * h === 1 ? this.stairsEndInAir(a, b) : '';
        return shaft === '' ? box : `${shaft} · ${box}`;
      }
      if (this.tool.kind === 'traffic') return s.get('ui.status.tool_mode', { tool: name, mode: s.get(`ui.tool.traffic.${this.tool.traffic}`) });
      const text = s.get('ui.status.tool', { tool: name, priority: priorityWithWord(s, this.tool.priority) });
      // 24 § Input model, The way down: what lies under the tile the stairs would start on.
      const from = this.tool.kind === 'stairs' && !this.tool.clearing ? this.aimPoint() : null;
      const column = from === null || !this.host.readers.map.inBounds(from.x, from.y, from.z) ? ''
        : [stairColumn(this.host.readers.map, this.host.registry, s, from.x, from.y, from.z), this.stairsEndInAir(from, from)].filter((part) => part !== '').join(' ');
      if (column !== '') return `${column} · ${text}`;
      // 24 § Input model, Powder past a fire: said of the tile under the pointer, where a charge can be laid.
      const p = this.tool.kind === 'blast' ? this.aimPoint() : null;
      const at = p === null ? undefined : this.chargeTile(p);
      const powder = this.powderWay(this.chargePowder(), at);
      return powder === '' ? text : `${powder} · ${text}`;
    }
    // 24 § Playground: the erase tool, armed or drawing its box.
    if (this.erasing) {
      const sel = this.selection;
      if (sel === null) return s.get('ui.playground.erase_armed');
      const w = Math.abs(sel.a.x - sel.b.x) + 1;
      const h = Math.abs(sel.a.y - sel.b.y) + 1;
      return s.get('ui.playground.erase_drag', { w, h, n: w * h });
    }
    // 24 § Inspection: what is followed, and how to stop.
    if (this.lookFollow && this.ui.panel === 'look' && this.ui.sidebar && this.lookAt.kind !== 'tile') return s.get('ui.status.following', { name: this.lookTitle('') });
    if (this.selection !== null) {
      const sel = this.selection;
      const w = Math.abs(sel.a.x - sel.b.x) + 1;
      const h = Math.abs(sel.a.y - sel.b.y) + 1;
      return s.get('ui.status.selection', { w, h, n: w * h });
    }
    // 24 § Playground: its line first, then as much of the strip as fits after it. The line gives
    // way before `[≡] more` does: its title goes, then its words shorten. In graphics mode, where a
    // left drag pans, it names the select key.
    if (this.playground !== null) {
      const select = this.mapView().mode === 'graphics';
      const keys = s.get(select ? 'ui.playground.keys_select' : 'ui.playground.keys');
      const short = s.get(select ? 'ui.playground.keys_select_short' : 'ui.playground.keys_short');
      const width = (text: string): number => Array.from(this.keymap.relabel(text, this.labelContexts())).length;
      const more = width(s.get('ui.status.strip_more'));
      const line = [s.get('ui.playground.status', { keys }), keys].find((l) => width(l) + 2 + more <= cols) ?? short;
      const rest = cols - width(line) - 2;
      const strip = rest > 0 ? statusPanelStrip(s, rest) : '';
      return strip === '' ? line : `${line}  ${strip}`;
    }
    return statusPanelStrip(s, cols);
  }

  /** 24 § Input model, The way down: where the shaft from one corner to the other would end over open air, said before the click; '' when it would not. */
  private stairsEndInAir(a: TilePoint, b: TilePoint): string {
    const map = this.host.readers.map;
    if (this.tool.kind !== 'stairs' || this.tool.clearing) return '';
    const over = stairOverAir(map, this.tool.plan({ map, precondition: (i, kind) => this.host.precondition(i, kind) }, a, b).commands);
    return over < 0 ? '' : this.strings.get('ui.status.stairs_here_over_air', { z: map.unpack(over).z - 1 });
  }

  /**
   * Status row 3, the hover line (24 § Fortress screen layout): the tile summary of the tile under the
   * mouse, or of the map cursor when the mouse is off the map, whatever tool or panel is active; ''
   * with neither.
   */
  hoverLine(): string {
    const tile = this.hoverTile();
    if (tile === null) return '';
    const summary = tileContents(this.host.readers, this.host.registry, this.strings, tile);
    const below = this.hoverBelow();
    if (below !== null) return this.strings.get('ui.status.levels_below', { summary, n: this.ui.z - below.z });
    const ground = groundBelow(this.host.readers.map, tile);
    if (ground === null || this.host.readers.map.buildingAt(tile) !== 0 || this.host.readers.entities.at(tile).length > 0) return summary;
    const map = this.host.readers.map;
    const z = map.unpack(tile).z;
    return this.keymap.relabel(this.strings.get('ui.status.ground_below', { summary, n: z - ground, z: ground }), this.labelContexts());
  }

  /**
   * T-1325: a box on the view's level all of whose tiles are open air over ground a level down (a
   * meadow below the ground in view) says where its ground is and how to go there, after its
   * refusal; '' for any other box.
   */
  /** T-1794: whether a box holds nothing but rock, as far as anybody has seen. */
  private undugBox(a: TilePoint, b: TilePoint): boolean {
    const map = this.host.readers.map;
    return rectTiles(map, a, b).every((t) => (map.flagsAt(t) & TileFlag.Discovered) === 0 || map.kindAt(t) === TileKind.Wall);
  }

  /** T-1794: the box tool's work of the level below, where the box on this one takes none: on a slope the trees stand lower. */
  private levelBelow(a: TilePoint, b: TilePoint): string {
    const { kind } = this.tool;
    if (this.tool.clearing || a.z !== b.z || a.z < 1 || (kind !== 'chop' && kind !== 'gather')) return '';
    const map = this.host.readers.map;
    const plan = this.tool.plan({ map, precondition: (i, k) => this.host.precondition(i, k) }, { ...a, z: a.z - 1 }, { ...b, z: b.z - 1 });
    return plan.designated === 0 ? '' : ` ${this.keymap.relabel(this.strings.get(`ui.status.${kind}_below`, { n: plan.designated, z: a.z - 1 }), this.labelContexts())}`;
  }

  private groundBelowBox(a: TilePoint, b: TilePoint, fishing = false): string {
    const map = this.host.readers.map;
    if (a.z !== b.z) return '';
    let water = false;
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y += 1) {
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x += 1) {
        // T-1786: over a cavern's lake the level below is its bed, and no bank.
        const below = map.inBounds(x, y, a.z - 1) ? map.index(x, y, a.z - 1) : -1;
        if (below >= 0 && map.fluidLevelAt(below) > 0 && (map.flagsAt(below) & TileFlag.Discovered) !== 0) { water = true; continue; }
        if (!map.inBounds(x, y, a.z) || groundBelow(map, map.index(x, y, a.z)) !== a.z - 1) return '';
      }
    }
    if (water) return fishing ? ` ${this.strings.get('ui.status.mark_the_bank')}` : '';
    return ` ${this.keymap.relabel(this.strings.get('ui.status.ground_below_box', { z: a.z - 1 }), this.labelContexts())}`;
  }

  /**
   * The tile the hover line describes: under the mouse, else under the map cursor. In graphics mode a
   * creature drawn on a level below, seen through the open tile under the mouse, is described on its
   * own tile (23 § Graphical mode › Picking).
   */
  private hoverTile(): TileIndex | null {
    const below = this.hoverBelow();
    if (below !== null) return this.tileOf(below);
    const p = this.hoverPoint();
    return (p === null ? null : this.tileOf(p)) ?? this.cursorTile();
  }

  /** The tile of the creature drawn below the open tile under the mouse, or null ({@link creatureBelow}). */
  private hoverBelow(): TilePoint | null {
    return this.hover === null ? null : this.creatureBelow(this.pointer, this.hoverPoint());
  }

  /**
   * The tile of a creature drawn on a level below the view, seen through `at`, the open tile of the
   * view's level under the pointer (no floor, block or liquid of its own), or null. Graphics mode: the
   * creature whose picture is under the pointer, when it stands below the view's level (23 § Graphical
   * mode › Picking). Glyph mode: the tile the cell's look-down shows, when a creature is drawn on it
   * (23 § Compositor, step 2, `open`).
   */
  private creatureBelow(p: { readonly px?: number | undefined; readonly py?: number | undefined } | null, at: TilePoint | null): TilePoint | null {
    if (p === null || at === null) return null;
    const map = this.host.readers.map;
    const tile = this.tileOf(at);
    if (tile === null || map.kindAt(tile) !== TileKind.Open || map.fluidLevelAt(tile) > 0) return null;
    const view = this.mapView();
    if (view.mode === 'graphics') {
      if (p.px === undefined || p.py === undefined) return null;
      const id = view.creatureAt(p.px, p.py);
      const pos = id === null ? undefined : this.host.readers.entities.get(id, C.Position);
      return pos === undefined || pos.z >= at.z ? null : { x: pos.x, y: pos.y, z: pos.z };
    }
    for (let k = 1; k <= LEVELS_VISIBLE_BELOW && at.z - k >= 0; k += 1) {
      const j = map.index(at.x, at.y, at.z - k);
      if (map.kindAt(j) === TileKind.Open && map.fluidLevelAt(j) === 0) continue;
      return creaturesAt(this.host.readers, j).length > 0 ? { x: at.x, y: at.y, z: at.z - k } : null;
    }
    return null;
  }

  // ---------- tiles and points ----------

  private tileOf(p: TilePoint): TileIndex | null {
    const map = this.host.readers.map;
    return map.inBounds(p.x, p.y, p.z) ? map.index(p.x, p.y, p.z) : null;
  }

  /** The map in the display mode: the fortress screen reaches the map only through it. */
  mapView(): MapView {
    const given = this.host.mapView?.();
    if (given !== undefined) return given;
    this.glyphView ??= new GlyphMapView({
      cam: this.ui,
      rect: () => this.host.layout().map,
      cellPx: () => 1,
      size: () => this.host.readers.map,
      coveredTop: () => (stockBarRect(this.host.layout().map) === null ? 0 : 1),
    });
    return this.glyphView;
  }

  /** The tile of the view's level under a pointer on the map rect: by its pixel when it has one (graphics picks the drawn surface), else by its cell. */
  private pointOfCell(p: { readonly col: number; readonly row: number; readonly px?: number | undefined; readonly py?: number | undefined }): TilePoint | null {
    const layout = this.host.layout();
    const rect = layout.map;
    if (p.col < rect.col || p.row < rect.row || p.col >= rect.col + rect.cols || p.row >= rect.row + rect.rows) return null;
    // The stock bar covers the map view's top row: a pointer on it is off the map, in either mode.
    if (stockBarRect(rect)?.row === p.row) return null;
    // A panel laid over the map (graphics mode) covers it: a pointer on the panel is off the map.
    const side = layout.over === true ? layout.sidebar : null;
    if (side !== null && p.col >= side.col && p.row >= side.row && p.col < side.col + side.cols && p.row < side.row + side.rows) return null;
    const view = this.mapView();
    const at = p.px !== undefined && p.py !== undefined ? view.tileAt(p.px, p.py) : view.tileAtCell(p.col, p.row);
    return at === null || this.tileOf(at) === null ? null : at;
  }

  /**
   * The zoom's anchor: the pointer's canvas px while it is over the map's own picture, for a zoom
   * that keeps the ground under it; undefined (the zoom keeps the view's centre) off the map rect and
   * over a box drawn on the map: the minimap, the level gauge, the camera bar, the raid banner or a
   * card of the feed (23 § Graphical mode › Camera).
   */
  private zoomAnchor(p: { readonly col: number; readonly row: number; readonly px?: number | undefined; readonly py?: number | undefined } | null): { x: number; y: number } | undefined {
    if (p === null || p.px === undefined || p.py === undefined) return undefined;
    const rect = this.host.layout().map;
    if (p.col < rect.col || p.row < rect.row || p.col >= rect.col + rect.cols || p.row >= rect.row + rect.rows) return undefined;
    return this.overMapBox(p.col, p.row) ? undefined : { x: p.px, y: p.py };
  }

  /**
   * The hover of a pointer: the tile under it, but none while it is on a box drawn over the
   * graphical map (the minimap, the gauge, the camera bar, the raid banner, a feed card), which
   * hides the map under it, as off the map (24 § The minimap and the level gauge). `at` is the
   * pointer's map point when the caller has it already.
   */
  private hoverOf(p: { readonly col: number; readonly row: number; readonly px?: number | undefined; readonly py?: number | undefined }, at?: TilePoint | null): TileIndex | null {
    if (this.mapView().mode === 'graphics' && this.overMapBox(p.col, p.row)) return null;
    const point = at === undefined ? this.pointOfCell(p) : at;
    return point === null ? null : this.tileOf(point);
  }

  /**
   * Whether a cell of the map rect lies on a box drawn over the map (graphics mode): the minimap,
   * the gauge, the camera bar, the raid banner, a feed card. The boxes are those of the map rect as
   * it is now: drawn last frame, or, when the rect has changed since (a panel opened or closed and
   * nothing is drawn yet), laid out again for it as the next draw will (24 § The minimap and the
   * level gauge).
   */
  private overMapBox(col: number, row: number): boolean {
    const within = (r: Rect): boolean => col >= r.col && row >= r.row && col < r.col + r.cols && row < r.row + r.rows;
    const layout = this.host.layout();
    const view = layout.map;
    const bar = stockBarRect(view);
    if (bar !== null && within(bar)) return true;
    // A panel laid over the map hides the map under it.
    if (layout.over === true && layout.sidebar !== null && within(layout.sidebar)) return true;
    const area = this.boxesArea(layout);
    const drawn = this.boxesDrawn;
    if (drawn === null || (sameRect(drawn.under, area.under) && sameRect(drawn.left, area.left))) {
      const l = this.minimap.layout();
      const boxes = l === null ? [] : [l.box, l.gauge, ...(l.camera === null ? [] : [l.camera.box])];
      if (boxes.some(within)) return true;
      return this.banner.covers(col, row) || this.feed.cardAt(col, row) !== null;
    }
    const surface = this.last;
    const world = this.host.readers.map;
    const shown = surface !== null && surface.mode === 'graphics' && this.boxesOn() && !(this.host.layout().sidebar !== null && surface.cols < MIN_VIEW_COLS);
    const l = shown ? minimapLayout(area.under, world.w, world.h, this.host.interfaceScale?.() ?? 1) : null;
    if (l !== null && [l.box, l.gauge, ...(l.camera === null ? [] : [l.camera.box])].some(within)) return true;
    const map = area.left;
    const banner = this.banner.rectOver(map);
    if (banner !== null && within(banner)) return true;
    const rest = banner === null ? map : { col: map.col, row: banner.row + banner.rows, cols: map.cols, rows: map.row + map.rows - banner.row - banner.rows };
    return this.feed.cardRects('graphics', rest, this.banner.feedLines(this.log.lines), this.host.now(), this.strings, this.ctx).some(within);
  }

  /**
   * Where the boxes over the map lay out (24 § Fortress screen layout): in the map view under the
   * stock bar (`under`). The minimap, the gauge and the camera bar keep its bottom right corner, a
   * panel laid over the map ending above them ({@link panelCap}); the raid banner, its tags and the
   * feed's cards keep to the part left of a laid-over panel and right of the tutorial's box (`left`).
   */
  private boxesArea(layout: Layout): BoxesArea {
    const under = underStockBar(layout.map);
    const side = layout.sidebar;
    const col = under.col + Math.min(this.leftTaken, under.cols);
    const end = layout.over !== true || side === null ? under.col + under.cols : side.col;
    return { under, left: { ...under, col, cols: Math.max(0, end - col) } };
  }

  /**
   * Graphics mode: the most rows a panel laid over the map may take, its title row and its frame's
   * foot included, so that it ends two rows above the highest of the corner boxes (the camera bar,
   * the gauge, the minimap), a row of map between (24 § Fortress screen layout); null when the
   * boxes are not drawn.
   */
  private panelCap(surface: Surface): number | null {
    if (surface.mode !== 'graphics' || !this.boxesOn() || surface.cols < MIN_VIEW_COLS) return null;
    const layout = this.host.layout();
    // The boxes of the map view laid over: its whole width under the stock bar.
    const under = underStockBar({ ...layout.map, cols: layout.cols });
    const world = this.host.readers.map;
    const l = minimapLayout(under, world.w, world.h, this.host.interfaceScale?.() ?? 1);
    if (l === null) return null;
    const top = Math.min(l.box.row, l.gauge.row, ...(l.camera === null ? [] : [l.camera.box.row]));
    return top - 1 - under.row;
  }

  /**
   * The map tile under a pointer for what follows it (the map cursor and a building's ghost, a
   * drag's end): none on a box drawn over the graphical map, as off the map, so they stay where the
   * pointer left it (24 § The minimap and the level gauge).
   */
  private mapPointOf(p: { readonly col: number; readonly row: number; readonly px?: number | undefined; readonly py?: number | undefined }): TilePoint | null {
    if (this.mapView().mode === 'graphics' && this.overMapBox(p.col, p.row)) return null;
    return this.pointOfCell(p);
  }

  /**
   * The tile a click gives a kill or follow order: the click ladder's ({@link clickPoint}), so a creature's
   * picture under the pointer is a click on its tile, on a level below the view too (23 § Graphical mode › Picking);
   * a station or a patrol point, a tile, keeps the view's level.
   */
  private orderPoint(p: { readonly px?: number | undefined; readonly py?: number | undefined }, at: TilePoint): TilePoint {
    return this.military.settingKill || this.military.settingFollow ? this.clickPoint(p, at) : at;
  }

  /**
   * The click ladder's tile: a creature's picture under the pixel is a click on its tile (23 § Graphical mode › Picking);
   * in glyph mode a creature the look-down of an open tile draws is a click on its tile ({@link creatureBelow}).
   */
  private clickPoint(p: { readonly px?: number | undefined; readonly py?: number | undefined }, at: TilePoint): TilePoint {
    if (this.mapView().mode !== 'graphics') return this.creatureBelow(p, at) ?? at;
    if (p.px === undefined || p.py === undefined) return at;
    const id = this.mapView().creatureAt(p.px, p.py);
    const pos = id === null ? undefined : this.host.readers.entities.get(id, C.Position);
    return pos === undefined ? at : { x: pos.x, y: pos.y, z: pos.z };
  }

  /** The tile under the mouse on the view's level, or null: the graphical map's hover outline (23 § Graphical mode › Cursor and marks). */
  hoverPoint(): TilePoint | null {
    if (this.hover === null) return null;
    const map = this.host.readers.map;
    return { x: this.hover % map.w, y: Math.floor(this.hover / map.w) % map.h, z: this.ui.z };
  }

  /** The creature Look shows, selected or followed, or null: the graphical map draws its silhouette (23 § Graphical mode › Draw order). */
  focusCreature(): EntityId | null {
    return this.ui.panel === 'look' && this.ui.sidebar && this.lookAt.kind === 'creature' ? this.lookAt.id : null;
  }

  private cursorTile(): TileIndex | null {
    const c = this.ui.cursor;
    return c === null ? null : this.tileOf({ x: c.x, y: c.y, z: this.ui.z });
  }

  /** "k: look cursor at the mouse (or map center)". */
  private centerPoint(): TilePoint {
    return this.mapView().centre();
  }

  /**
   * Whether the keyboard cursor is the point of the map: a tool is armed, a panel asks for a tile or a creature, or the
   * look panel is open. Otherwise the pointer is, and the arrows pan.
   */
  private cursorLive(): boolean {
    return this.ui.cursor !== null && (this.toolActive || this.picking() || (this.ui.panel === 'look' && this.ui.sidebar && this.lookAt.kind === 'tile'));
  }

  /** A panel is waiting for a tile or a creature of the map (a station, a patrol point, a kill order, a link, a zone). */
  private picking(): boolean {
    if (this.military.settingStation || this.military.settingPatrol || this.military.settingKill || this.military.settingFollow) return true;
    if (!this.ui.sidebar) return false;
    return (this.ui.panel === 'zones' && !this.zones.byClick) || (this.ui.panel === 'building' && this.building.linking);
  }

  /**
   * The cursor shows when a tool is armed or a panel picks; it starts at the pointer's tile, or the map centre, unless the
   * look panel was already showing it or something has just put it somewhere. A cursor left over from a closed look panel
   * is not shown and is not reused.
   */
  private syncCursor(): void {
    this.trackLook();
    const needed = this.toolActive || this.picking();
    const c = this.ui.cursor;
    const placed = c !== null && (this.cursorSeen === null || this.cursorSeen.x !== c.x || this.cursorSeen.y !== c.y);
    if (needed && !this.cursorNeeded && !this.cursorWasShown && !placed) {
      const at = this.hoverPoint() ?? this.centerPoint();
      this.ui.cursor = { x: at.x, y: at.y };
    }
    if (!needed && this.cursorNeeded && this.ui.panel !== 'look') this.ui.cursor = null;
    this.cursorNeeded = needed;
    this.cursorWasShown = this.ui.cursor !== null && (needed || (this.ui.panel === 'look' && this.ui.sidebar));
    this.cursorSeen = this.ui.cursor === null ? null : { x: this.ui.cursor.x, y: this.ui.cursor.y };
  }

  /** Move the cursor, clamped to the map, and scroll the camera to keep it `CURSOR_SCROLL_MARGIN` tiles inside the view. */
  /** The refused-tile line of a station or patrol pick goes when the pointer or the cursor moves, if the pick is still waiting. */
  private dropPickRefusal(): void {
    if (!this.pickRefused) return;
    this.pickRefused = false;
    if (this.picking()) this.clearNotice();
  }

  /** Move the cursor by a step of the arrows (turned onto the diamond's edges in graphics mode), clamped to the map, and scroll the view to keep it `CURSOR_SCROLL_MARGIN` tiles inside. */
  private moveCursor(dx: number, dy: number): void {
    this.dropPickRefusal();
    const map = this.host.readers.map;
    const view = this.mapView();
    const step = view.cursorStep(dx, dy);
    const at = this.actionPoint();
    const x = Math.max(0, Math.min(map.w - 1, at.x + step.dx));
    const y = Math.max(0, Math.min(map.h - 1, at.y + step.dy));
    this.ui.cursor = { x, y };
    const pan = view.marginPan({ x, y, z: this.ui.z }, CURSOR_SCROLL_MARGIN);
    if (pan.dx !== 0 || pan.dy !== 0) this.host.pan(pan.dx, pan.dy);
  }

  /** The map point the tools and the status row work at: the keyboard cursor when it is live, else the pointer. */
  private aimPoint(): TilePoint | null {
    const c = this.ui.cursor;
    if (c !== null && this.cursorLive()) return { x: c.x, y: c.y, z: this.ui.z };
    return this.hoverPoint();
  }

  /** The point a keyboard action works at: the aim, or the map centre. */
  private actionPoint(): TilePoint {
    return this.aimPoint() ?? this.centerPoint();
  }

  /** The tile Look shows: the cursor's in the tile list, the creature's or the item's own (or where it was last seen) in its view. */
  lookTile(): TileIndex | null {
    const at = this.lookAt;
    if (at.kind === 'tile') return this.cursorTile();
    if (at.kind === 'item') {
      const tile = itemShown(this.host.readers, at.id) ? this.host.readers.of<ItemsReader>('13').tileOf(at.id) : -1;
      return tile >= 0 ? tile : at.last;
    }
    const p = this.host.readers.entities.get(at.id, C.Position);
    return p !== undefined && creatureShown(this.host.readers, at.id) ? this.host.readers.map.index(p.x, p.y, p.z) : at.last;
  }

  // ---------- actions ----------

  /** The Jobs panel's "Orders waiting" rows and the way into Orders on one. */
  private waitingOrders(): WaitingOrders {
    return { wants: { list: this.wants(), go: (line) => { if (line.focus !== undefined) this.focusLine(line.focus); } }, list: () => this.orders.waiting(this.ctx), open: (index) => { this.openPanel('orders'); this.orders.showOrder(index); } };
  }

  /** What waits for the player now ({@link AnnouncementLog.wants}), asked again each game hour and at every event that may have settled one. */
  private wants(): readonly LogLine[] {
    const { tick } = this.host.readers.calendar;
    const hour = Math.floor(tick / TICKS_PER_HOUR);
    if (this.wantsNow === null || this.wantsNow.hour !== hour) this.wantsNow = { hour, list: this.log.wants(this.host.readers, tick, this.ui) };
    return this.wantsNow.list;
  }

  /** A panel hotkey: open it, or close it when it is the open one ("`?` help", "`F12` debug"). */
  private togglePanel(id: string): void {
    if (this.ui.panel === id && this.ui.sidebar) this.openPanel(null);
    else this.openPanel(id);
  }

  /** The log's filter text ends, and its list starts again at the newest entry. */
  private clearLogFilter(): void {
    if (this.logView.filter.value !== '') this.logView.reset();
    this.logView.filter.value = '';
  }

  /** A panel's filter ends with the panel (24 § Rules, text input). */
  private clearFilters(): void {
    this.units.filter = '';
    this.units.editing = false;
    this.jobs.filter.value = '';
    this.jobs.filter.focused = false;
    this.jobs.closed();
    this.stocks.filter.value = '';
    this.stocks.filter.focused = false;
    this.zones.filter.value = '';
    this.zones.filter.focused = false;
    this.logView.filter.focused = false;
    if (!this.lookFromLog) this.clearLogFilter();
    this.civilizations.closeEditor();
  }

  /** The Units filter field: it types every printable key, `Space` included, before any command key. */
  private unitsFilterKey(press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    if (press.key === 'Enter') this.units.editing = false;
    else if (press.key === 'Backspace') this.units.filter = Array.from(this.units.filter).slice(0, -1).join('');
    else {
      const ch = typedChar(press.key);
      if (ch === null) return false;
      this.units.filter += ch;
    }
    this.units.list.selected = 0;
    return true;
  }

  /** A panel's title, with the filter in use: `Units · filter: xxx (3 of 80)`. */
  private panelTitle(id: string, panelName: string, surface: Surface): string {
    if (id === 'look') return this.lookTitle(panelName);
    let title = panelName;
    const ctx = this.ctx;
    let filter = '';
    let counts: { shown: number; total: number } | null = null;
    if (id === 'units' && this.units.tab === 1) {
      // T-678, the All tab: "Units · all (134)", "Units · hostile (12)"; with a filter, its counts.
      const kind = this.strings.get(`ui.units.kinds.${this.units.kind ?? 'all'}`);
      const shown = this.units.rows(ctx).length;
      if (this.units.filter === '') return this.strings.get('ui.units.title_all', { title, kind, n: shown });
      title = this.strings.get('ui.units.title_all_only', { title, kind });
      filter = this.units.filter;
      counts = { shown, total: this.units.creatureRows(ctx, false).length };
    } else if (id === 'units') {
      const idle = idleCount(ctx);
      if (this.units.filter === '') {
        return this.units.idleOnly
          ? this.strings.get('ui.units.title_idle', { title, n: this.units.rows(ctx).length })
          : this.strings.get('ui.units.title_counts', { title, total: dwarvesOf(ctx).length, idle });
      }
      title = this.units.idleOnly ? this.strings.get('ui.units.title_idle_only', { title }) : title;
      filter = this.units.filter;
      counts = { shown: this.units.rows(ctx).length, total: dwarvesOf(ctx).length };
    } else if (id === 'jobs' && this.jobs.filter.value !== '') {
      filter = this.jobs.filter.value;
      const all = this.jobs.allJobs(ctx);
      counts = { shown: this.jobs.jobs(ctx, all).length, total: all.length };
    } else if (id === 'log' && this.logView.filter.value !== '') {
      filter = this.logView.filter.value;
      counts = { shown: matchLines(surface, this.log.lines, this.logFilter, filter, this.strings).length, total: filterLines(this.log.lines, this.logFilter).length };
    } else if (id === 'stocks' && this.stocks.filter.value !== '') filter = this.stocks.filter.value;
    else if (id === 'zones' && this.zones.filter.value !== '' && !this.zones.inspects(this.host)) {
      filter = this.zones.filter.value;
      counts = { shown: this.zones.list(ctx).length, total: zoneList(ctx).length };
    }
    else if (id === 'civilizations' && this.civilizations.choosingRequest && this.civilizations.filter.value !== '') {
      filter = this.civilizations.filter.value;
      counts = { shown: this.civilizations.candidates(ctx).length, total: this.civilizations.allCandidates(ctx).length };
    }
    if (filter === '') return title;
    return counts === null
      ? this.strings.get('ui.panel.filtered', { title, filter })
      : this.strings.get('ui.panel.filtered_counts', { title, filter, shown: counts.shown, total: counts.total });
  }

  openPanel(id: string | null): void {
    // A pick that waits for the map (a station, a patrol point, a kill or follow order) ends with the military panel.
    if (id !== 'military') this.military.cancel();
    if (id !== 'animals') this.animals.capEditor = null;
    if (id !== 'labors' || this.ui.panel !== 'labors' || !this.ui.sidebar) this.labors.rounds.clear();
    if (id !== 'designate') this.tool.cancel();
    if (id !== 'build') this.build.cancel();
    if (id !== 'zones') this.zones.cancel();
    // Zones opens on its menu (T-680): a zone's settings come from a click on it or from the menu's list.
    if (id === 'zones' && (this.ui.panel !== 'zones' || !this.ui.sidebar)) this.zones.menu();
    if (id === 'civilizations' && (this.ui.panel !== 'civilizations' || !this.ui.sidebar)) this.civilizations.open(this.ctx);
    if (id !== 'building') this.building.cancel();
    if (id !== 'workshop') this.orders.workerPick.open = false;
    // Any panel puts the playground's erase tool away.
    this.disarmErase();
    // Orders opened from a workshop goes back to it on `Esc`, with the way back to Look the workshop had.
    const back = this.ordersBack;
    if (id === 'orders' && this.ui.sidebar && this.ui.panel === 'workshop') this.ordersBack = { workshop: this.workshopId, look: this.panelBack };
    else if (id !== this.ui.panel || !this.ui.sidebar) this.ordersBack = null;
    this.panelBack = null;
    if (id === 'workshop' && this.ui.panel === 'orders' && back !== null) {
      this.workshopId = back.workshop;
      this.panelBack = back.look;
    }
    // Look opened from the log keeps the log as it was, to go back to (T-679).
    const backToLog = id === 'log' && this.lookFromLog && this.ui.panel === 'look';
    if (id !== this.ui.panel) this.clearFilters();
    if (this.lookFromLog && id !== 'look') {
      this.lookFromLog = false;
      // Not back to the log after all: its filter ends now, as it would have when Look opened.
      if (!backToLog) this.clearLogFilter();
    }
    // 24 § Inspection: another panel drops what Look shows, and its history.
    if (id !== 'look') {
      this.lookAt = { kind: 'tile', tile: null };
      this.lookBack.length = 0;
      this.lookEnds.clear();
      this.lookFollow = false;
      this.lookPasture.close();
      this.lookBearer.close();
      this.lookSlabName.close();
    }
    this.zones.byClick = false;
    // The log opens on its newest entry, unmarked: a choice holds while the panel stays open (24 § Announcements and the log).
    if (id === 'log' && !backToLog && (id !== this.ui.panel || !this.ui.sidebar)) this.logView.reset();
    // The depot's digits keep their kinds while it stands open.
    if (id === 'depot' && (id !== this.ui.panel || !this.ui.sidebar)) this.depot.opened();
    // Stocks opens on its first row, the food (24 § Rot is shown where the food is): its one-key actions never land on the row it was closed on.
    if (id === 'stocks' && (id !== this.ui.panel || !this.ui.sidebar)) this.stocks.openAtTop();
    // Units opens on the dwarves; what opens an idea goes on to its page (10 § Inspiration).
    if (id === 'units' && (id !== this.ui.panel || !this.ui.sidebar)) this.units.resetIdeas();
    // Help opens on the Start tab the first time in a fortress.
    if (id === 'help' && !this.ui.hintsShown.includes(HELP_START)) { this.help.setTab(2); this.ui.hintsShown.push(HELP_START); this.ui.hintsShown.sort(); }
    if (id === 'sorties') this.host.readyTrials?.();
    this.ui.panel = id;
    this.ui.sidebar = true;
  }

  /**
   * `RemoveZone` with the confirmation 24 § Confirmations asks for: "removing a zone with crops or
   * a stockpile with items" (`c_remove_zone_crops`, `c_remove_stockpile_items`), and for any other
   * zone `c_remove_zone` (D-U2: every destructive single-key action asks first).
   */
  removeZone(zoneId: number): void {
    if (zoneId === 0) return;
    const ask = removalConfirm(this.ctx, zoneId);
    const remove = (): void => {
      if (this.zones.selected === zoneId) this.zones.selected = 0;
      this.host.submit({ type: 'RemoveZone', zoneId });
    };
    if (ask === null) confirmThen(this.ctx, 'c_remove_zone', { zone: zoneName(this.ctx, zoneId) }, remove);
    else confirmThen(this.ctx, ask.id, { n: ask.n }, remove);
  }

  /**
   * `DeconstructBuilding` (14 § Player-facing behavior: the building panel offers deconstruct) with
   * 24 § Confirmations' `c_deconstruct_workshop` when the workshop still has orders, and
   * `c_deconstruct_building` for any other building (D-U2).
   */
  deconstruct(buildingId: number): void {
    if (buildingId === 0) return;
    const orders = this.host.readers.entities.get(buildingId, C.Workshop)?.orders.length ?? 0;
    const send = (): void => this.host.submit({ type: 'DeconstructBuilding', buildingId });
    if (orders === 0) confirmThen(this.ctx, 'c_deconstruct_building', { building: buildingName(this.ctx, buildingId) }, send);
    else confirmThen(this.ctx, 'c_deconstruct_workshop', { n: orders }, send);
  }

  /**
   * A building's own panel (14 § Player-facing behavior): the depot's, a workshop's ("workshops
   * delegate to 12"), or the building panel for anything else (U-05).
   */
  openBuilding(buildingId: number): void {
    if (buildingId === 0 || !this.host.readers.has('14')) return;
    const reader = this.host.readers.of<import('@systems/buildings').BuildingsReader>('14');
    if (reader.depots().includes(buildingId)) {
      this.depot.select(this.ctx, buildingId);
      this.openPanel('depot');
    } else if (this.host.readers.entities.has(buildingId, C.Workshop)) {
      this.workshopId = buildingId;
      // A workshop opened afresh lights no order (T-1169: the one Add order placed is lit until then).
      this.orders.added = null;
      this.openPanel('workshop');
    } else {
      this.openPanel('building');
      this.building.open(buildingId);
    }
  }

  /** The trade session's `[m]`: the goods to send to its depot. */
  moveGoodsTo(depotId: EntityId): void {
    this.depot.select(this.ctx, depotId);
    this.moveGoods();
  }

  /** Units' `[p]`: Build on the piece in stock that the Thane's wish waits for. False with none. */
  private placeWish(): boolean {
    const wish = this.host.readers.has('10') ? this.host.readers.of<DwarvesReader>('10').whim() : null;
    const waits = wish === null || wish.met ? null : whimPlaceItem(this.host.registry, wish.id, this.host.readers);
    if (waits === null) return false;
    this.openPanel('build');
    const picked = this.build.pickFor(this.ctx, waits.item, waits.material);
    // The view and its cursor go to the room it is wished for in (T-1805).
    const tile = wish === null ? -1 : whimPlaceTile(this.host.registry, wish.id, this.host.readers);
    if (picked && tile >= 0) this.focusOn(tile);
    return picked;
  }

  /**
   * Units' `[o]` (10 § The Thane's whim, The order): what the Thane's wish still lacks is ordered from
   * the best craftsman alone, first at its workshop, until each is as good as the wish asks. His labor
   * is switched on when it is off. False when there is nothing to order.
   */
  private orderWish(): boolean {
    const wish = this.host.readers.has('10') ? this.host.readers.of<DwarvesReader>('10').whim() : null;
    const order = wish === null || wish.met ? null : whimOrder(this.host.registry, wish.id, this.host.readers);
    if (order === null || order.pieces.length === 0) return false;
    if (!order.laborOn) this.host.submit({ type: 'SetLabor', dwarfId: order.dwarfId, labor: order.labor, on: true });
    // Commands are applied in turn: a second order at a workshop comes after the first.
    const last = new Map<EntityId, number>();
    for (const piece of order.pieces) {
      const at = last.get(piece.workshopId) ?? this.host.readers.entities.get(piece.workshopId, C.Workshop)?.orders.length ?? 0;
      last.set(piece.workshopId, at + 1);
      this.host.submit({ type: 'AddWorkOrder', workshopId: piece.workshopId, order: { recipeId: piece.recipeId, mode: 'once', remaining: 1, priority: PRIORITY_DEFAULT, materialFilter: null, forWish: { by: order.dwarfId, quality: order.quality } } });
      if (at > 0) this.host.submit({ type: 'ReorderWorkOrder', workshopId: piece.workshopId, index: at, from: at, to: 0 });
    }
    this.notice(this.strings.get('ui.units.whim_order_given', { dwarf: order.dwarf, quality: this.strings.get(`ui.item.quality.${order.quality}`) }));
    return true;
  }

  private moveGoods(): void {
    const id = this.depot.selectedDepot(this.ctx);
    if (!id) return;
    this.stocks.startDepot(id);
    this.openPanel('stocks');
  }

  /** `[t] trade`: open the session, or say why not (§4.2: no depot, no caravan yet). */
  private openTrade(): void {
    this.depot.trade(this.ctx, this.host.speed() === 0);
  }

  /** Look at a tile (`k`, a right click, a crowd): the tile list with the cursor on it, its history begun afresh. */
  look(p: TilePoint): void {
    this.openPanel('look');
    this.lookBack.length = 0;
    this.showTile(p.x, p.y);
  }

  /** The tile list at a tile of the current level; it follows the cursor from there. */
  private showTile(x: number, y: number): void {
    this.lookFollow = false;
    this.ui.cursor = { x, y };
    this.lookAt = { kind: 'tile', tile: null };
    this.lookView.key = '';
    this.openPanel('look');
  }

  /**
   * A creature's view (24 § Inspection). `from`: `fresh` begins the history afresh, `push` keeps the
   * view it was opened from for `Backspace`, `back` is `Backspace` returning to it.
   */
  private showCreature(id: EntityId, from: 'fresh' | 'push' | 'back'): void {
    if (!this.isShown('creature', id)) this.lookFollow = false;
    if (from === 'push') this.pushLook();
    const readers = this.host.readers;
    const p = readers.entities.get(id, C.Position);
    this.openPanel('look');
    if (from === 'fresh') this.lookBack.length = 0;
    this.lookAt = { kind: 'creature', id, name: creatureNameOf(readers, this.host.registry, id), last: p === undefined ? null : readers.map.index(p.x, p.y, p.z) };
    this.lookView.key = '';
    this.trackLook();
  }

  /**
   * An item's view (24 § Inspection): it holds the item, and its place is `items.tileOf`, through a
   * carrier or a container. `from` as for {@link showCreature}.
   */
  private showItem(id: EntityId, from: 'fresh' | 'push' | 'back'): void {
    if (!this.isShown('item', id)) this.lookFollow = false;
    if (from === 'push') this.pushLook();
    const readers = this.host.readers;
    const tile = readers.has('13') ? readers.of<ItemsReader>('13').tileOf(id) : -1;
    this.openPanel('look');
    if (from === 'fresh') this.lookBack.length = 0;
    this.lookAt = { kind: 'item', id, name: itemTitle(readers, this.host.registry, this.strings, id), last: tile >= 0 ? tile : null };
    this.lookView.key = '';
    this.trackLook();
  }

  /** Keep the view now shown for `Backspace`, at most `LOOK_BACK_MAX` of them. */
  private pushLook(): void {
    const at = this.lookAt;
    const entry: LookSelection = at.kind === 'tile' ? { kind: 'tile', tile: this.cursorTile() } : { ...at };
    if (entry.kind === 'tile' && entry.tile === null) return;
    this.lookBack.push(entry);
    while (this.lookBack.length > LOOK_BACK_MAX) this.lookBack.shift();
  }

  /** `Backspace`: the view before, if there is one. */
  private lookBackStep(): boolean {
    const prev = this.lookBack.pop();
    if (prev === undefined) return false;
    if (prev.kind !== 'tile') {
      if (prev.kind === 'creature') this.showCreature(prev.id, 'back');
      else this.showItem(prev.id, 'back');
      if (this.lookAt.kind !== 'tile') {
        this.lookAt.last = this.lookAt.last ?? prev.last;
        if (this.lookAt.name === '') this.lookAt.name = prev.name;
      }
      return true;
    }
    if (prev.tile === null) return true;
    this.showTileAt(prev.tile);
    return true;
  }

  /** The tile list at any tile: the view goes to its level first when it is on another. */
  private showTileAt(tile: TileIndex): void {
    const p = this.host.readers.map.unpack(tile);
    if (p.z !== this.ui.z) this.focusOn(tile);
    this.showTile(p.x, p.y);
  }

  /** `[h]` in a creature's or an item's view: the tile list of where it is now, or was last seen. */
  private lookHere(): boolean {
    const tile = this.lookAt.kind !== 'tile' ? this.lookTile() : null;
    if (tile === null) return false;
    this.pushLook();
    this.showTileAt(tile);
    return true;
  }

  /**
   * Open what a row of the tile list or a link in a view names: a creature's or an item's view (kept
   * for `Backspace`), a building's panel, a zone's inspector.
   */
  openTarget(target: LookTarget): void {
    switch (target.kind) {
      case 'creature':
        this.showCreature(target.id, 'push');
        return;
      case 'item':
        this.showItem(target.id, 'push');
        return;
      case 'building':
      case 'zone': {
        // The panel keeps Look's views for `Backspace`, the one it is opened from last.
        this.pushLook();
        const back = [...this.lookBack];
        if (target.kind === 'building') this.openBuilding(target.id);
        else this.openZone(target.id);
        if (this.ui.panel === 'look') this.lookBack.pop();
        else if (back.length > 0) this.panelBack = back;
        return;
      }
      case 'idea': {
        this.pushLook();
        const back = [...this.lookBack];
        this.showIdea(target.id);
        if (back.length > 0) this.panelBack = back;
        return;
      }
    }
  }

  /** Whether the open panel was opened from Look and `Backspace` returns there. */
  private backToLook(): boolean {
    return this.panelBack !== null && this.ui.sidebar && this.ui.panel !== null && BACK_TO_LOOK_PANELS.includes(this.ui.panel);
  }

  /** `Backspace` in a building's or a zone's panel opened from Look: Look's view it was opened from. */
  private returnToLook(): boolean {
    const back = this.panelBack;
    if (back === null || !this.backToLook()) return false;
    this.openPanel('look');
    this.lookBack.push(...back);
    return this.lookBackStep();
  }

  /** The things the tile list numbers now, in digit order: those the last draw numbered, or the list's first nine. */
  private lookTargets(): LookTarget[] {
    const tile = this.cursorTile();
    if (tile === null) return [];
    if (this.lookView.key.startsWith(`tile:${tile}:`)) return this.lookView.numbered;
    return this.firstTargets(tile);
  }

  /** The openable rows of a tile's list from its top, at most nine. */
  private firstTargets(tile: TileIndex): LookTarget[] {
    return tileListRows(this.host.readers, this.host.registry, this.strings, tile)
      .flatMap((row) => (row.target !== null ? [row.target] : []))
      .slice(0, 9);
  }

  /** A zone's inspector in Zones, opened by a click: the map's clicks stay the ladder's (24 § Inspection). */
  private openZone(zoneId: EntityId, clicked: TileIndex | null = null): void {
    this.openPanel('zones');
    this.zones.selectZone(zoneId);
    this.zones.byClick = true;
    this.zones.clicked = clicked;
  }

  /** A zone of the Zones menu's list: its settings, and the map goes to it (T-680). */
  private openListedZone(zoneId: EntityId): void {
    if (this.zones.kind !== null) this.zones.cancel();
    this.zones.selectZone(zoneId);
    const zone = buildings(this.ctx)?.zone(zoneId);
    const middle = zone?.tiles[Math.floor(zone.tiles.length / 2)];
    if (middle !== undefined) this.focusOn(middle);
  }

  /**
   * A left click with no tool and no panel picking (24 § Inspection, the click ladder): a trade depot,
   * whoever stands on it, else the creature the map shows there, else the loose item, else the tile
   * list for a crowd, else the building's panel, else the zone's inspector, else the bare tile. A second click on the tile whose one
   * creature or one item is open lists the tile.
   */
  private clickLook(at: TilePoint, onPress = false): void {
    const tile = this.tileOf(at);
    if (tile === null) return;
    this.clickLadder(at, tile);
    // A press may go on to drag a selection from its tile: the view waits for the release.
    if (onPress) this.pressOpen = at;
    else this.noteClickedOpen(at);
  }

  /** The click ladder's rungs for {@link clickLook}. */
  private clickLadder(at: TilePoint, tile: TileIndex): void {
    const rung = clickRung(this.host.readers, tile);
    const shown = this.ui.panel === 'look' && this.ui.sidebar ? this.lookAt : null;
    if ((rung.kind === 'creature' || rung.kind === 'item') && !(shown?.kind === rung.kind && shown.id === rung.id)) {
      if (rung.kind === 'creature') this.showCreature(rung.id, 'fresh');
      else this.showItem(rung.id, 'fresh');
      this.selecting = at;
      return;
    }
    // A second click on a door, a lever, a workshop: the tile list, with what lies on it.
    const again = rung.kind === 'building' && this.ui.sidebar
      && ((this.ui.panel === 'building' && this.building.id === rung.id) || (this.ui.panel === 'workshop' && this.workshopId === rung.id));
    if (rung.kind === 'building' && !(again && looseItemsAt(this.host.readers, tile).length > 0)) {
      // 14 § Player-facing behavior: "Clicking a building opens its panel"; a drag from it still selects.
      this.openBuilding(rung.id);
      if (this.ui.panel === 'building') {
        this.ui.cursor = { x: at.x, y: at.y };
        this.selecting = at;
        this.clearNotice();
      }
      return;
    }
    this.selecting = at;
    this.clearNotice();
    if (rung.kind === 'zone') this.openZone(rung.id, tile);
    else this.look(at);
  }

  /** Whether Look shows this creature or item now. */
  private isShown(kind: 'creature' | 'item', id: EntityId): boolean {
    return this.ui.panel === 'look' && this.ui.sidebar && this.lookAt.kind === kind && this.lookAt.id === id;
  }

  /** The ids Look shows or can go back to, and the stacks they merged into: whose deaths, destructions and merges are kept. */
  private watched(id: EntityId): boolean {
    const at = this.lookAt;
    if (at.kind !== 'tile' && at.id === id) return true;
    if (this.lookBack.some((b) => b.kind !== 'tile' && b.id === id)) return true;
    for (const end of this.lookEnds.values()) if (end.kind === 'merged' && end.into === id) return true;
    return false;
  }

  /** A death (its cause, killer and day, then its body), an item's destruction (its reason) or its merge (the stack it joined, T-684), for a thing Look watches. */
  private noteLookEnd(event: GameEvent): void {
    if (this.lookAt.kind === 'tile' && this.lookBack.length === 0) return;
    const id = Number(event['id'] ?? 0);
    if (event.type === 'CreatureDied' && this.watched(id)) {
      this.lookEnds.set(id, { kind: 'died', cause: String(event['cause'] ?? ''), killer: deathKiller(this.strings, this.host.registry, event), tick: this.host.readers.calendar.tick, corpse: 0, ...(typeof event['untreated'] === 'string' ? { untreated: event['untreated'] } : {}),
        ...(typeof event['mistake'] === 'string' ? { missile: missileWord(this.strings, this.host.registry, event['mistake']) } : {}) });
    } else if (event.type === 'LaidToRest' && this.watched(id)) {
      this.lookEnds.set(id, { kind: 'rested', wish: String(event['wish'] ?? '') });
    } else if (event.type === 'CorpseCreated') {
      const end = this.lookEnds.get(Number(event['creatureId'] ?? 0));
      if (end?.kind === 'died') end.corpse = id;
    } else if (event.type === 'ItemDestroyed' && this.watched(id)) this.lookEnds.set(id, { kind: 'destroyed', reason: String(event['reason'] ?? '') });
    else if (event.type === 'ItemMerged' && this.watched(id)) this.lookEnds.set(id, { kind: 'merged', into: Number(event['into'] ?? 0) });
  }

  /** How the creature or item Look shows is gone, or null while the map shows it (24 § Inspection). */
  private lookGone(): GoneState | null {
    const at = this.lookAt;
    if (at.kind === 'tile') return null;
    const readers = this.host.readers;
    return at.kind === 'creature'
      ? creatureGone(readers, at.id, creatureShown(readers, at.id), this.lookEnds.get(at.id))
      : itemGone(readers, at.id, itemShown(readers, at.id), this.lookEnds.get(at.id));
  }

  /**
   * The cursor sits on the creature or the item Look shows, and moves with it; the place it was last
   * seen is kept, with the facts a gone view gives. An item that merged into a stack (13's
   * `ItemMerged`) moves the view to that stack.
   */
  private trackLook(): void {
    const at = this.lookAt;
    if (at.kind === 'tile' || this.ui.panel !== 'look' || !this.ui.sidebar) return;
    const readers = this.host.readers;
    let tile = -1;
    if (at.kind === 'item') {
      tile = itemShown(readers, at.id) ? readers.of<ItemsReader>('13').tileOf(at.id) : -1;
      if (tile >= 0) {
        const rec = readers.of<ItemsReader>('13').get(at.id);
        at.name = itemTitle(readers, this.host.registry, this.strings, at.id) || at.name;
        at.sub = itemSummary(readers, this.strings, at.id);
        at.holder = rec !== undefined && rec.carriedBy !== 0 && readers.entities.has(rec.carriedBy, C.Creature) ? rec.carriedBy : 0;
      } else if (this.mergedInto()) return;
    } else {
      const p = readers.entities.get(at.id, C.Position);
      if (p !== undefined && creatureShown(readers, at.id)) {
        tile = readers.map.index(p.x, p.y, p.z);
        at.sub = isDwarf(readers, at.id) ? identityLine(readers, this.host.registry, this.strings, at.id) : this.speciesName(at.id);
      } else tile = lingererTile(readers, at.id);
    }
    if (tile < 0) return;
    at.last = tile;
    const p = readers.map.unpack(tile);
    this.ui.cursor = { x: p.x, y: p.y };
  }

  /** A creature's species, capitalised: the dim line of a creature that is no dwarf. */
  private speciesName(id: EntityId): string {
    const c = this.host.readers.entities.get(id, C.Creature);
    const name = c === undefined ? '' : this.host.registry.table<{ id: string; name: string }>('creatures').byIndex(c.species)?.name ?? '';
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  /**
   * An item that merged into another stack (13's `ItemMerged`, T-684): the stack it joined takes the
   * view, follow kept, through every merge heard since.
   */
  private mergedInto(): boolean {
    const at = this.lookAt;
    const readers = this.host.readers;
    if (at.kind !== 'item') return false;
    const end = this.lookEnds.get(at.id);
    if (end?.kind !== 'merged') return false;
    let into = end.into;
    for (let hops = 0; hops < 64; hops += 1) {
      const next = this.lookEnds.get(into);
      if (next?.kind !== 'merged') break;
      into = next.into;
    }
    this.lookAt = { kind: 'item', id: into, name: itemTitle(readers, this.host.registry, this.strings, into) || at.name, last: at.last };
    this.lookView.key = '';
    this.trackLook();
    return true;
  }

  /** `[c]` in a creature's or an item's view: centre the view on it, or on where it was last seen, and go to its level. */
  private lookCentre(): boolean {
    const tile = this.lookAt.kind !== 'tile' ? this.lookTile() : null;
    if (tile === null) return false;
    this.centreTile(tile, true);
    return true;
  }

  /** `[f]` in a creature's or an item's view: follow on (centred once) or off. A gone thing is not followed. */
  private lookFollowToggle(): boolean {
    if (this.lookAt.kind === 'tile') return false;
    if (this.lookFollow) {
      this.lookFollow = false;
      return true;
    }
    if (this.lookGone() !== null) return true;
    this.lookFollow = this.lookCentre();
    return true;
  }

  /**
   * Follow, before each frame is composed (24 § Inspection): the view moves only as far as it must to
   * keep the thing inside the middle half of the map view, and goes to its level when it changes.
   * Follow ends when Look no longer shows a creature or an item, or the thing is gone.
   */
  followView(): void {
    if (!this.lookFollow) return;
    this.trackLook();
    const at = this.lookAt;
    if (at.kind === 'tile' || this.ui.panel !== 'look' || !this.ui.sidebar || this.lookGone() !== null || at.last === null) {
      this.lookFollow = false;
      return;
    }
    this.mapView().follow(this.host.readers.map.unpack(at.last));
  }

  /** A click on the map at `at` has run: when a panel is open after it, the next frame keeps the tile out from under it. */
  private noteClickedOpen(at: TilePoint): void {
    this.clickedOpen = this.ui.panel !== null && this.ui.sidebar ? at : null;
  }

  /**
   * A panel opened by a click on the map (24 § Panels), once the frame has laid the panel out (the
   * view keeping its centre): a clicked tile under the panel, left of the map view, or within
   * `PANEL_REVEAL_MARGIN` tiles of either edge moves sideways to the middle of the map view, keeping
   * the level and the turn. Once, at the open; true when the
   * view moved, and the frame is composed again.
   */
  revealClicked(): boolean {
    const at = this.clickedOpen;
    this.clickedOpen = null;
    if (at === null || this.ui.panel === null || !this.ui.sidebar) return false;
    return this.mapView().reveal(at, PANEL_REVEAL_MARGIN);
  }

  /**
   * A panel opened by a key, once the frame has laid it out (the view keeping its centre): a map
   * cursor shown outside the map view, or within `CURSOR_SCROLL_MARGIN` tiles of its edges, moves the
   * view as the cursor's own scroll does (`MapView.marginPan`), once. True when the view was moved,
   * and the frame is composed again.
   */
  keepCursorInView(): boolean {
    const opened = this.keyOpened;
    this.keyOpened = false;
    const c = this.ui.cursor;
    if (!opened || c === null || this.ui.panel === null || !this.ui.sidebar) return false;
    const pan = this.mapView().marginPan({ x: c.x, y: c.y, z: this.ui.z }, CURSOR_SCROLL_MARGIN);
    if (pan.dx === 0 && pan.dy === 0) return false;
    this.host.pan(pan.dx, pan.dy);
    return true;
  }

  /**
   * `[p]` in a tame grazer's view (24 § Inspection): open its pasture picker, or close it. False in
   * any other view, where the letter keeps its other meaning.
   */
  private lookPastureToggle(): boolean {
    const at = this.lookAt;
    if (at.kind !== 'creature' || this.lookGone() !== null || !pastureGrazer(this.host.readers, at.id)) return false;
    if (this.lookPasture.showing(this.host.readers, at.id)) this.lookPasture.close();
    else this.lookPasture.open(this.ctx, at.id);
    return true;
  }

  /**
   * `BuryRemains` for the remains whose view is open (14 § Burial, Remains): order them buried, or withdraw the order.
   * Null for any other view, and while a dwarf carries them to their coffin.
   */
  private lookBurial(): Command | null {
    const itemId = this.lookRemains();
    const order = itemId === 0 ? null : this.host.readers.of<BuildingsReader>('14').remainsOrdered(itemId);
    if (itemId === 0 || order === 'begun') return null;
    return { type: 'BuryRemains', itemId, ...(order === null ? {} : { cancel: true }) };
  }

  /** The body of one of ours whose view is open while a beast is about where it lies (11 § Blocking and retry, *Where one of us fell*), or 0. */
  private lookBody(): EntityId {
    const at = this.lookAt;
    return at.kind === 'item' && this.lookGone() === null && deathPlaceOfBody(this.host.readers, at.id) !== undefined ? at.id : 0;
  }

  /** While the game is paused the log hears of an order at the next tick only: until then the status row says what is to become of the dead. */
  private saidOfDead(orders: readonly Command[]): void {
    const text = this.host.speed() === 0 ? fetchSaid({ readers: this.host.readers, registry: this.host.registry, strings: this.strings }, orders) : '';
    if (text !== '') this.notice(text);
  }

  /** The stranger's remains whose view is open, or 0. */
  private lookRemains(): EntityId {
    const at = this.lookAt;
    return at.kind === 'item' && this.lookGone() === null && this.host.readers.has('14') &&
      this.host.readers.of<BuildingsReader>('14').isRemains(at.id) ? at.id : 0;
  }

  /**
   * `ReturnGraveGood` for the barrow's good whose view is open (13 § Putting a grave good back): order it put
   * back, or withdraw the order. Null for any other view, and while a dwarf carries it back.
   */
  private lookReturn(): Command | null {
    const itemId = this.lookGraveGood();
    const order = itemId === 0 ? null : this.host.readers.of<ItemsReader>('13').returnOrdered(itemId);
    if (itemId === 0 || order === 'begun') return null;
    return { type: 'ReturnGraveGood', itemId, ...(order === null ? {} : { cancel: true }) };
  }

  /** The barrow's good whose view is open, when it can be ordered put back or is; or 0. */
  private lookGraveGood(): EntityId {
    const at = this.lookAt;
    if (at.kind !== 'item' || this.lookGone() !== null) return 0;
    const items = this.host.readers.of<ItemsReader>('13');
    return items.returnOrdered(at.id) !== null || items.returnable(at.id) ? at.id : 0;
  }

  /** The barrow's good whose view is open while it lies in its grave (13 § Putting a grave good back, T-1618), or 0. */
  private lookInGrave(): EntityId {
    const at = this.lookAt;
    return at.kind === 'item' && this.lookGone() === null && this.host.readers.has('13') && this.host.readers.of<ItemsReader>('13').inGrave(at.id) ? at.id : 0;
  }

  /** `[b]` on a good in its grave: let it be taken, which asks first, or forbid it again. */
  private lookAllowGood(itemId: EntityId): void {
    const forbidden = this.graveForbidden(itemId);
    const send = (): void => { this.host.submit({ type: 'ForbidItem', itemId, on: !forbidden }); };
    if (forbidden) confirmThen(this.ctx, 'c_grave_good', graveGoodDialog(this.host.readers, this.strings, this.host.registry, itemId), send);
    else send();
  }

  private graveForbidden(itemId: EntityId): boolean {
    return ((this.host.readers.of<ItemsReader>('13').get(itemId)?.flags ?? 0) & ItemFlag.Forbidden) !== 0;
  }

  /**
   * `[b]` in an artifact's view: open its bearer picker, or close it. False in any other view.
   */
  private lookBearerToggle(): boolean {
    const id = this.lookArtifact();
    if (id === 0) return false;
    if (this.lookBearer.showing(this.host.readers, id)) this.lookBearer.close();
    else this.lookBearer.open(this.ctx, id);
    return true;
  }

  /** The artifact whose view is open, or 0; none of furniture, which nobody bears. */
  private lookArtifact(): EntityId {
    const at = this.lookAt;
    return at.kind === 'item' && this.lookGone() === null && isArtifact(this.host.readers.entities, at.id) && standsInRooms(this.host.readers, at.id) === null ? at.id : 0;
  }

  /** The memorial slab whose view is open, when a name can be cut in it or an order for one withdrawn; or 0. */
  private lookSlab(): EntityId {
    const at = this.lookAt;
    return at.kind === 'item' && this.lookGone() === null && this.host.readers.has('14') && isSlab(this.ctx, at.id) && slabState(this.ctx, at.id, false).action !== null ? at.id : 0;
  }

  /**
   * `[b]` in the view of a stranger's remains or of a barrow's good (nothing once a dwarf has begun), of a blank
   * memorial slab, or of an artifact. False in any other view, where the letter keeps its other meaning.
   */
  private lookBury(): boolean {
    if (this.lookBearerToggle()) return true;
    const slab = this.lookSlab();
    if (slab !== 0) { this.lookSlabName.press(this.ctx, slab); return true; }
    const grave = this.lookInGrave();
    if (grave !== 0) { this.lookAllowGood(grave); return true; }
    const fetch = fetchKey(this.host.readers, this.lookBody());
    const cmd = this.lookBurial() ?? this.lookReturn() ?? fetch;
    if (cmd !== null) this.host.submit(cmd);
    if (cmd !== null && cmd === fetch) this.saidOfDead([fetch]);
    return cmd !== null || this.lookRemains() !== 0 || this.lookGraveGood() !== 0;
  }

  /** The keys at the foot of a creature's or an item's view, each a button; a tame grazer's adds its pasture, a stranger's remains their burial, a barrow's good the way back, an artifact its bearer. */
  private lookFoot(): LookFoot {
    const at = this.lookAt;
    const grazer = at.kind === 'creature' && pastureGrazer(this.host.readers, at.id);
    const burial = this.lookBurial();
    const back = this.lookReturn();
    const slab = this.lookSlab();
    const grave = this.lookInGrave();
    const fetch = fetchKey(this.host.readers, this.lookBody());
    return {
      following: this.lookFollow,
      centre: () => void this.lookCentre(),
      follow: () => void this.lookFollowToggle(),
      here: () => void this.lookHere(),
      back: () => void this.lookBackStep(),
      link: () => void this.lookView.cycle(1),
      ...(grazer ? { action: { text: pastureFootText(this.ctx, at.id), run: () => void this.lookPastureToggle() } } : {}),
      ...(burial === null ? {} : { action: { text: this.strings.get(burial['cancel'] === true ? 'ui.look.remains.withdraw' : 'ui.look.remains.bury'), run: () => void this.lookBury() } }),
      ...(fetch === null ? {} : { action: { text: this.strings.get(fetch['how'] === 'now' ? 'ui.look.dead.fetch' : 'ui.look.dead.fetch_not'), run: () => void this.lookBury() } }),
      ...(back === null ? {} : { action: { text: this.strings.get(back['cancel'] === true ? 'ui.look.return.withdraw' : 'ui.look.return.order'), run: () => void this.lookBury() } }),
      ...(grave === 0 ? {} : { action: { text: this.strings.get(this.graveForbidden(grave) ? 'ui.look.return.allow' : 'ui.look.return.keep'), run: () => void this.lookBury() } }),
      ...(slab === 0 ? {} : { action: { text: this.strings.get(`ui.slab.look.${slabState(this.ctx, slab, false).action}`), run: () => void this.lookBury() } }),
      ...(this.lookArtifact() === 0 ? {} : { action: { text: bearerFootText(this.ctx, at.kind === 'item' ? at.id : 0), run: () => void this.lookBearerToggle() } }),
    };
  }

  /** Look's title row: the tile list's "Tile (58, 93, z27)", the creature's name, or the item's. */
  private lookTitle(fallback: string): string {
    const at = this.lookAt;
    if (at.kind === 'creature') return this.host.readers.entities.has(at.id, C.Creature) ? creatureNameOf(this.host.readers, this.host.registry, at.id) : at.name;
    if (at.kind === 'item') return at.name;
    const tile = this.cursorTile();
    return tile === null ? fallback : tileTitle(this.host.readers, this.strings, tile);
  }

  /** Look's view: the creature's, the item's (or how it is gone), or the tile list of the cursor's tile. */
  private drawLook(surface: Surface, body: Rect): void {
    const at = this.lookAt;
    const readers = this.host.readers;
    const open = (t: LookTarget): void => this.openTarget(t);
    const gone = this.lookGone();
    if (at.kind !== 'tile' && gone !== null) {
      const key = `gone:${at.kind}:${at.id}`;
      const sink = this.lookView.sink(key, open);
      this.lookView.key = key;
      const facts = { name: this.lookTitle(''), sub: at.sub ?? '', holder: at.kind === 'item' ? at.holder ?? 0 : 0, last: at.last };
      drawGoneView(surface, body, readers, this.host.registry, this.strings, gone, facts, sink, this.lookFoot(), (id) => itemTitle(readers, this.host.registry, this.strings, id));
    } else if (at.kind === 'creature') {
      const submit = (cmds: readonly Command[]): void => { for (const c of cmds) this.host.submit(c); };
      const picker = this.lookPasture.showing(readers, at.id) ? (region: Rect): void => drawPastureChoice(surface, region, this.ctx, this.lookPasture, submit) : undefined;
      drawCreatureView(surface, body, readers, this.host.registry, this.strings, at.id, this.ui.z, this.lookView, at.last, open, this.lookFoot(), picker);
    }
    else if (at.kind === 'item') {
      const submit = (cmds: readonly Command[]): void => { for (const c of cmds) this.host.submit(c); };
      const picker = this.lookBearer.showing(readers, at.id) ? (region: Rect): void => drawBearerChoice(surface, region, this.ctx, this.lookBearer, submit)
        : this.lookSlabName.showing(this.ctx, at.id) ? (region: Rect): void => this.drawSlabNames(surface, region) : undefined;
      drawItemView(surface, body, readers, this.host.registry, this.strings, at.id, this.ui.z, this.lookView, at.last, open, this.lookFoot(), picker);
    }
    else drawTileList(surface, body, readers, this.host.registry, this.strings, this.cursorTile(), this.lookView, () => true, open);
  }

  /** Whose name is cut in the slab, in place of its view's fields: "Whose name?", then the dead who can be named. */
  private drawSlabNames(surface: Surface, region: Rect): void {
    drawBuildingLines(surface, region, [{ id: 'title', text: this.strings.get('ui.slab.prompt'), tone: 'value' }, ...this.lookSlabName.rows(this.ctx).map((row) => ({
      id: `name:${row.dwarfId}`, text: row.text, help: this.strings.get('ui.building.owner_help'), run: (): void => this.lookSlabName.choose(this.ctx, row.dwarfId) }))], this.lookSlabName.list);
  }

  /** The status row of the bedroom tool: what the box gives, or how to draw one. */
  private roomStatus(): string {
    const s = this.strings;
    const a = this.zones.anchor;
    const b = this.zones.end ?? this.aimPoint();
    if (a === null || b === null) return s.get('ui.status.room');
    const site = this.roomSite();
    const to = { x: b.x, y: b.y, z: a.z };
    const other = this.zones.end === null && !this.dragging ? ` · ${s.get('ui.status.room_corner')}` : '';
    if (this.zones.rooms.floorOnly(site, a, to)) {
      const tiles = rectTiles(this.host.readers.map, a, to);
      return s.get('ui.status.room_floor', { ok: tiles.filter((i) => site.floor(i)).length, n: tiles.length }) + other;
    }
    const sketch = this.zones.rooms.sketch(site, a, to);
    return (sketch === null ? s.get('ui.room.none') : sketchText(this.ctx, this.zones.rooms, sketch, site)) + other;
  }

  /** What the bedroom tool's rows and keys do. */
  private roomActions(): RoomActions {
    return {
      site: this.roomSite(), repeat: () => this.repeatRoom(), takeBack: () => void this.takeBackRoom(), order: () => void this.orderRoomPiece(),
      show: (plan) => this.showRoom(plan), back: () => this.zones.menu(),
    };
  }

  private showRoom(plan: RoomPlanView): void {
    this.zones.rooms.selected = plan.id;
    const middle = plan.tiles[Math.floor(plan.tiles.length / 2)];
    if (middle !== undefined) this.focusOn(middle);
  }

  /** `[r]`: another room like the last beside it, or beside the bedroom whose settings are open. */
  private repeatRoom(): void {
    const { rooms } = this.zones;
    if (this.zones.inspects(this.host)) {
      const zone = buildings(this.ctx)?.zone(this.zones.selected);
      if (zone?.type !== ROOM_ZONE) return;
      rooms.copy(this.ctx, zone);
      this.zones.menu();
      this.zones.choose('b');
    }
    if (rooms.pattern(this.ctx) === null) { this.notice(this.strings.get('ui.room.nothing_like')); return; }
    const sketch = rooms.next(this.ctx, this.roomSite());
    if (sketch === null) { this.notice(this.strings.get('ui.room.next_none')); return; }
    this.giveRoom(sketch);
    // A room out of sight is shown.
    const view = this.viewColumns();
    const { x0, y0, x1, y1, z } = sketch.rect;
    if (z !== this.ui.z || x0 < view.x0 || x1 > view.x1 || y0 < view.y0 || y1 > view.y1) this.focusOn(sketch.tiles[sketch.tiles.length >> 1] as TileIndex);
  }

  /** `[x]` and `Ctrl+Z`: the planned room asked for, else the chosen one, else the last one given, is taken back. */
  private takeBackRoom(planId?: TileIndex): boolean {
    const plan = this.zones.rooms.takeBack(this.ctx, planId);
    if (plan === null) { this.notice(this.strings.get('ui.room.nothing_back')); return false; }
    this.host.submit({ type: 'CancelRoomPlan', planId: plan.id });
    this.zones.rooms.takenBack(plan.id);
    this.history.dropRoom(plan.id);
    this.notice(this.strings.get(plan.waiting < plan.digs.length ? 'ui.room.back_cut' : 'ui.room.back', { n: plan.digs.length - plan.waiting }));
    return true;
  }

  /** `[o]`: the order picker, preset to the bed or the door that is short. */
  private orderRoomPiece(): boolean {
    const missing = this.zones.rooms.missing(this.ctx);
    if (missing.length === 0) return false;
    // T-1794: all the plans lack in one press, the doors with the beds.
    for (const { recipeId, quantity } of missing) {
      this.host.submit({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId, mode: 'once', remaining: quantity, threshold: 0, priority: PRIORITY_DEFAULT, materialFilter: null } });
    }
    this.notice(this.strings.get('ui.room.ordered', { list: missingText(this.ctx, missing) }));
    return true;
  }

  /** Give a sketched room: its digging, then its plan; the questions a dig asks come first (24 § Confirmations). */
  private giveRoom(sketch: RoomSketch): Command[] {
    const commands = this.zones.rooms.commands(this.ctx, sketch);
    const text = sketchText(this.ctx, this.zones.rooms, sketch, this.roomSite());
    this.zones.anchor = null;
    this.zones.end = null;
    const give = (): Command[] => {
      if (letsWaterIn(this.host.readers.map, commands) > 0) this.hints.show('hint_water', this.host.readers.calendar.tick, this.hintsOn);
      for (const c of commands) this.host.submit(c);
      this.zones.rooms.remember(this.ctx, sketch);
      this.history.add({ kind: 'room', planId: sketch.tiles[0] as TileIndex, tick: this.host.readers.calendar.tick });
      this.notice(this.strings.get('ui.room.given', { text }));
      return commands;
    };
    const { deepsilverConfirmed, barrowConfirmed } = this.host.readers.fortress.state;
    if (this.host.confirm !== undefined && !deepsilverConfirmed && this.strikesDeepsilver(commands)) {
      this.host.confirm('c_deepsilver', {}, (yes) => { if (yes) { this.host.submit({ type: 'ConfirmDeepsilver' }); give(); } });
      return [];
    }
    const { opens } = barrowOrders(this.host.readers, commands);
    if (this.host.confirm !== undefined && opens.size > 0 && barrowConfirmed !== true) {
      this.host.confirm('c_barrow', barrowDialog(this.host.readers, this.strings, opens.size), (yes) => { if (yes) { this.host.submit({ type: 'ConfirmBarrow' }); give(); } });
      return [];
    }
    return give();
  }

  /** Submit a finished zone rectangle. */
  commitZone(a: TilePoint, b: TilePoint): Command[] {
    const site = this.zones.planning ? this.roomSite() : null;
    if (site !== null && !this.zones.rooms.floorOnly(site, a, b)) {
      const sketch = this.zones.rooms.sketch(site, a, b);
      if (sketch !== null) return this.giveRoom(sketch);
    }
    const resized = this.zones.resizing ? this.host.readers.has('14') ? this.host.readers.of<import('@systems/buildings').BuildingsReader>('14').zone(this.zones.selected)?.type : undefined : undefined;
    const type = resized ?? this.zones.kind ?? '';
    const except = this.zones.resizing ? this.zones.selected : 0;
    const commands = this.zones.commands(this.ctx, a, b);
    if (commands.length === 0 && type !== '') {
      // §4.2: a rectangle where no tile qualifies says why: the tiles another zone holds, counted
      // per reason, or else the rule that failed; a farm plot also brings up `hint_farm` (Q12: the
      // zone tool never sends the rectangle that refusal needed).
      const s = this.strings;
      const out = this.zoneOutcome(type, a, b, 0, except);
      const rule = out.another > 0 ? out.reasons : s.has(`ui.zone.rule.${type}`) ? s.get(`ui.zone.rule.${type}`) : s.get('ui.zone.rule.default');
      const solid = out.another === 0 && type !== 'fishing' && this.undugBox(a, b);
      this.notice(solid ? this.keymap.relabel(s.get('ui.status.zone_undug', { tool: s.get(`ui.zone.type.${type}`) }), this.labelContexts())
        : s.get('ui.status.zone_none', { tool: s.get(`ui.zone.type.${type}`), n: rectTiles(this.host.readers.map, a, b).length, rule }) + this.groundBelowBox(a, b, type === 'fishing'));
      if (type === 'farm_plot') { this.hints.learned(this.host.readers); this.hints.show('hint_farm', this.host.readers.calendar.tick, this.hintsOn); }
    }
    const create = commands.length > 0 && type !== '' && commands[0]?.type === 'CreateZone';
    const reader = this.host.readers.has('14') ? this.host.readers.of<import('@systems/buildings').BuildingsReader>('14') : null;
    const known = new Set(reader?.zonesOfType(type) ?? []);
    const resizedZone = commands[0]?.type === 'ResizeZone' ? reader?.zone(Number(commands[0]['zoneId'])) : undefined;
    if (resizedZone !== undefined) this.history.add({ kind: 'resized', zoneId: resizedZone.id, tiles: resizedZone.tiles });
    if (create) this.pendingZone = { ...this.zoneOutcome(type, a, b, ((commands[0] as Command)['tiles'] as readonly number[]).length), known };
    for (const c of commands) this.host.submit(c);
    this.zones.anchor = null;
    this.zones.end = null;
    // 24 § Input model: a command sent while paused takes effect at once, so the zone it made is
    // there now; while time runs it appears in the next tick's command phase (`onEvents`).
    const made = create && this.pendingZone !== null ? (reader?.zonesOfType(type) ?? []).find((id) => !known.has(id)) : undefined;
    if (made !== undefined) this.zoneMade(made);
    return commands;
  }

  /** A zone made by a drag says so, names the tiles left out, is selected, and the tool idles. */
  private zoneMade(zoneId: EntityId): void {
    const made = this.pendingZone;
    if (made === null) return;
    this.pendingZone = null;
    this.history.add({ kind: 'zone', zoneId, held: removalConfirm(this.ctx, zoneId)?.n ?? 0 });
    const name = zoneName(this.ctx, zoneId);
    const text = made.left === 0 ? this.strings.get('ui.status.zone_made', { name, n: made.made }) : this.strings.get('ui.status.zone_made_left', { name, n: made.made, left: made.left, reasons: made.reasons });
    const plants = this.host.readers.has('07') ? this.host.readers.of<import('@systems/plants').PlantsReader>('07') : null;
    const noCrop = made.type === 'farm_plot' && plants !== null && !plants.plotSettings(zoneId).some((crop) => crop > 0);
    this.notice(noCrop ? this.strings.get('ui.status.plot_no_crop', { text }) : text);
    this.zones.selected = zoneId;
    this.zones.stockpile.reset();
    this.zones.rest();
  }

  /** What a finished zone drag left out of the rectangle, by reason (a trimmed zone says so). */
  private zoneOutcome(type: string, a: TilePoint, b: TilePoint, made: number, except: EntityId = 0): { type: string; made: number; left: number; another: number; reasons: string } {
    const buildings = this.host.readers.has('14') ? this.host.readers.of<import('@systems/buildings').BuildingsReader>('14') : null;
    const counts = { another: 0, other: 0, light: 0, trees: 0, shrubs: 0 };
    // 14 § Zones: a farm plot keeps one light, so a tile that qualifies in the other light is left out too.
    const light = this.zones.plotLight(this.ctx, type, a, b, except);
    for (const i of rectTiles(this.host.readers.map, a, b)) {
      if (this.zones.tileOk(this.ctx, type, i, except)) {
        if (light !== null && buildings?.cropLitAt(i) !== light) counts.light += 1;
        continue;
      }
      const holder = buildings?.zoneAt(i) ?? 0;
      if (holder !== 0 && holder !== except) counts.another += 1;
      else if (type === 'farm_plot' && TREE_KINDS.has(this.host.readers.map.kindAt(i))) counts.trees += 1;
      else if (type === 'farm_plot' && this.host.readers.map.kindAt(i) === TileKind.Shrub) counts.shrubs += 1;
      else counts.other += 1;
    }
    const s = this.strings;
    const other = type === 'farm_plot' ? 'soil' : type === 'fishing' ? 'water' : 'walkable';
    const parts = [counts.another > 0 ? s.get('ui.zone.left.another', { n: counts.another }) : '', counts.other > 0 ? s.get(`ui.zone.left.${other}`, { n: counts.other }) : '',
      counts.trees > 0 ? s.get('ui.zone.left.trees', { n: counts.trees }) : '',
      counts.shrubs > 0 ? s.get('ui.zone.left.shrubs', { n: counts.shrubs }) : '',
      counts.light > 0 ? s.get(`ui.zone.left.${light === true ? 'dark' : 'lit'}`, { n: counts.light }) : ''].filter((t) => t !== '');
    return { type, made, left: counts.another + counts.other + counts.light + counts.trees + counts.shrubs, another: counts.another, reasons: parts.join(', ') };
  }

  /** The zone a drag just asked for, and the zones of its type before it: its message and selection wait for the zone to exist. */
  private pendingZone: { type: string; made: number; left: number; reasons: string; known: ReadonlySet<EntityId> } | null = null;

  /**
   * 24 § Input model (T-1827): a placement that closes the only way to the hearth, a bed or the drink is asked about first
   * (`c_shuts_off`); `place` does it. True when it was asked.
   */
  private askedShut(tiles: readonly TileIndex[], place: () => void): boolean {
    const row = this.build.current(this.ctx);
    const blocked = row === undefined ? [] : blockedTiles(row, tiles);
    const behind = this.host.confirm === undefined || blocked.length === 0 ? null : cutBehind(this.host.readers, blocked);
    if (behind === null) return false;
    const s = this.strings;
    const beds = behind.beds === 0 ? '' : s.get('ui.build.ask.beds', { n: behind.beds });
    const drink = behind.drink ? s.get('ui.build.ask.drink') : '';
    const what = [
      behind.dwarves === 0 ? '' : s.get('ui.build.ask.hearth', { n: behind.dwarves }),
      beds === '' && drink === '' ? '' : s.get('ui.build.ask.behind', { what: beds !== '' && drink !== '' ? s.get('ui.build.ask.both', { beds, drink }) : beds + drink }),
    ].filter((part) => part !== '').join(' ');
    this.host.confirm?.('c_shuts_off', { tool: this.build.name(this.ctx), what }, (yes) => { if (yes) place(); });
    return true;
  }

  /** "Door placed" with what it will be made of, when that is known and none waits for its goods: "Door placed: pine". */
  private placedOf(text: string, commands: readonly Command[]): string {
    const material = willUse(this.ctx, this.build.current(this.ctx), commands);
    return material === '' ? text : this.strings.get('ui.status.build_placed_of', { text, material });
  }

  /** Place the build tool's building at a point ("Placing keeps the tool active until `Esc`"); null also while it asks first. */
  place(p: TilePoint, asked = false, once = false): Command | null {
    const ctx = this.ctx;
    const cmd = this.build.command(ctx, p);
    if (cmd !== null) {
      // One the simulation will take counts toward what the stock must supply (D-U6).
      const ghost = this.build.ghost(ctx, p);
      if (!asked && ghost?.reason === null && this.askedShut(ghost.tiles, () => { this.place(p, true, once); })) return null;
      const placed = ghost?.reason === null;
      if (ghost?.reason === null) {
        this.build.placed(ctx, 1);
        const stock = this.stockText(0);
        let text = this.placedOf(this.strings.get('ui.status.build_placed_one', { tool: this.build.name(ctx) }), stock === '' ? [cmd] : []);
        // 20 § Movement step 6: a depot placed where a caravan cannot come from its edge says so, in the log too.
        const depot = this.build.current(ctx)?.tags.includes('depot') === true;
        const who = depot ? unreachableFrom(ctx, ghost.tiles) : '';
        if (who !== '') {
          text = this.strings.get('ui.depot.placed_unreachable', { tool: this.build.name(ctx), who });
          this.log.append('alert', text, ctx.readers.calendar.tick, ghost.tiles[0]);
        }
        // And one no dwarf can reach, where nothing is built or traded until a way is made; its words lead the status row.
        if (depot && !dwarvesReach(ctx, ghost.tiles)) {
          const locked = lockedBetween(ctx, ghost.tiles[0] as TileIndex, ctx.readers.of<DwarvesReader>('10').list());
          text = this.strings.get(locked === null ? 'ui.depot.placed_no_dwarf' : 'ui.depot.placed_locked_out', { tool: this.build.name(ctx), why: locked ?? '' });
          this.log.append('alert', text, ctx.readers.calendar.tick, ghost.tiles[0]);
        }
        // 14 § Constructions, A span of floor: a floor over open space that ends at a tree says so; its words lead the status row.
        const landing = this.bridgeTree(ghost.tiles);
        if (landing !== null) text = landing;
        // 24 § Input model: a placement that will shut dwarves away from home says so, and does it all the same.
        const row = this.build.current(ctx);
        const sealed = row === undefined ? null : this.sealNotice(text, blockedTiles(row, ghost.tiles));
        if (sealed !== null) text = sealed;
        const powder = this.powderNotice(this.trapPowder(), ghost.tiles[0]);
        if (powder !== '') text = `${text} · ${powder}`;
        const owned = this.ownedBedText(ghost.tiles);
        if (owned !== '') text = `${text} · ${owned}`;
        if (stock !== '') text = `${text} · ${stock}`;
        this.notice(text, sealed !== null || powder !== '' || owned !== '');
        this.build.rememberPlacement(ghost.tiles, text);
        this.history.add({ kind: 'buildings', name: this.build.name(ctx), type: String(cmd['buildingType']), tiles: ghost.tiles.slice(0, 1), tick: ctx.readers.calendar.tick });
      }
      this.host.submit(cmd);
      if (placed && once) this.build.disarm();
    } else this.notice(this.strings.get('ui.status.off_map'));
    return cmd;
  }

  /**
   * 14 § Room behaviors, Bedroom: a bed set in a bedroom that has an owner is the owner's too, and nobody else
   * sleeps in it: "Bedroom #4 is Ymir Ravenstair's, with every bed in it. …"; '' for any other, and for the first one there.
   */
  private ownedBedText(tiles: readonly TileIndex[]): string {
    const { readers } = this.host;
    if (!readers.has('14') || this.build.current(this.ctx)?.tags.includes('sleep') !== true) return '';
    const buildings = readers.of<BuildingsReader>('14');
    const rows = this.host.registry.table<{ id: string; tags: readonly string[] }>('buildings');
    for (const tile of tiles) {
      for (const zoneId of buildings.zonesAt(tile)) {
        const dwarf = readers.entities.get(buildings.ownerOf(zoneId), C.Creature)?.name ?? '';
        const zone = buildings.zone(zoneId);
        const hasBed = zone?.type === 'bedroom' && zone.tiles.some((t) => rows.byIndex(buildings.get(buildings.at(t))?.type ?? -1)?.tags.includes('sleep') === true);
        if (dwarf !== '' && hasBed) return this.strings.get('ui.status.bed_owned', { zone: zoneName(this.ctx, zoneId), dwarf });
      }
    }
    return '';
  }

  /**
   * 14 § Constructions, A span of floor: when the build tool's floor is placed over open space (a
   * bridge) and the span ends at a grown tree, the words that say so ("The floor ends at a willow on
   * the far bank: fell it [d] [t] to cross."), also an alert in the log at the tree; else null.
   */
  private bridgeTree(tiles: readonly TileIndex[]): string | null {
    const ctx = this.ctx;
    const row = this.build.current(ctx);
    if (row === undefined || onRuleOf(row.id) !== 'floor_or_open_spanned') return null;
    const map = ctx.readers.map;
    const landing = treeLanding(ctx.registry, map, tiles.filter((t) => map.kindAt(t) === TileKind.Open));
    if (landing === null) return null;
    const text = this.strings.get('ui.build.bridge_tree', { tree: landing.name === '' ? this.strings.get('ui.kind.8') : landing.name });
    this.log.append('alert', text, ctx.readers.calendar.tick, landing.tree);
    return text;
  }

  /**
   * A finished drag of a type placed one per tile (D-U6, S9): one `PlaceBuilding` per valid tile of
   * the rectangle; the others are skipped and reported in one message naming the rule. A drag that
   * never left its tile is the single click.
   */
  placeMany(a: TilePoint, b: TilePoint, asked = false): Command[] {
    const ctx = this.ctx;
    const s = this.strings;
    this.build.anchor = null;
    this.build.end = null;
    const to = { x: b.x, y: b.y, z: a.z };
    if (a.x === to.x && a.y === to.y) {
      const one = this.place(a);
      return one === null ? [] : [one];
    }
    const plan = this.build.plan(ctx, a, to);
    if (!asked && this.askedShut(plan.ok, () => { this.placeMany(a, b, true); })) return [];
    const commands = plan.ok.map((tile) => this.build.commandAt(ctx, tile)).filter((c): c is Command => c !== null);
    this.build.placed(ctx, commands.length);
    const tool = this.build.name(ctx);
    const rule = plan.rules.slice(0, 2).join(', ');
    const n = commands.length;
    let text = plan.blocked === 0 ? this.placedOf(s.get('ui.status.build_placed', { tool, n }), commands)
      : n === 0 ? s.get('ui.status.build_none', { tool, blocked: plan.blocked, rule })
      : s.get(plan.blocked === 1 ? 'ui.status.build_skipped_one' : 'ui.status.build_skipped', { tool, n, blocked: plan.blocked, rule });
    const landing = this.bridgeTree(plan.ok);
    if (landing !== null) text = `${landing} · ${text}`;
    const row = this.build.current(ctx);
    const sealed = row === undefined || n === 0 ? null : this.sealNotice(text, blockedTiles(row, plan.ok));
    if (sealed !== null) text = sealed;
    const stock = this.stockText(0);
    const passes = n === 0 ? undefined : plan.ok.find((tile) => this.powderWay(this.trapPowder(), tile) !== '');
    const powder = this.powderNotice(this.trapPowder(), passes);
    if (powder !== '') text = `${text} · ${powder}`;
    const owned = this.ownedBedText(plan.ok);
    if (owned !== '') text = `${text} · ${owned}`;
    if (stock !== '') text = `${text} · ${stock}`;
    this.notice(text, sealed !== null || powder !== '' || owned !== '');
    this.build.rememberPlacement(plan.ok, text);
    if (n > 0) this.history.add({ kind: 'buildings', name: tool, type: String(commands[0]?.['buildingType']), tiles: plan.ok, tick: ctx.readers.calendar.tick });
    for (const c of commands) this.host.submit(c);
    return commands;
  }

  /**
   * 24 § Input model: the status row's words when the blocked tiles of a placement, once built, would
   * shut fortress dwarves away from the hall (the wagon with no hearth): "Coffin placed · seals 4
   * dwarves at (28,20,z28) from the hall", "Wall placed · shuts 3 dwarves out, at (52,40,z32)", also an
   * alert in the log at the first such dwarf; the rooms it shuts off follow. With no dwarf shut away, the rooms
   * (zones) alone: "Coffin placed · shuts off Tomb #1 at (30,20,z28)"; with no room either, the way out or the part
   * behind it, on the status row only. Null when it shuts none.
   */
  private sealNotice(text: string, blocked: readonly TileIndex[]): string | null {
    const readers = this.host.readers;
    const sealed = sealedBy(readers, blocked);
    if (sealed === null) {
      const way = wayShutBy(readers, blocked);
      const room = way?.rooms[0];
      if (way === null) return null;
      if (room === undefined) {
        const shuts = this.wayShutText(way);
        return shuts === '' ? null : `${text} · ${shuts}`;
      }
      const line = this.strings.get('ui.build.shuts_room', { text, room: this.roomsText(way), ...readers.map.unpack(room.tile) });
      this.log.append('alert', line, readers.calendar.tick, room.tile);
      return line;
    }
    let said = text;
    for (const [key, ids] of [['ui.build.seals', sealed.ids], ['ui.build.shuts_out', sealed.out]] as const) {
      const first = ids[0] === undefined ? undefined : readers.entities.get(ids[0], C.Position);
      if (first === undefined) continue;
      said = this.strings.get(key, { text: said, n: ids.length, x: first.x, y: first.y, z: first.z, home: this.strings.get(`ui.build.seals.${sealed.home}`) });
    }
    const at = readers.entities.get((sealed.ids[0] ?? sealed.out[0]) as EntityId, C.Position);
    if (at === undefined) return null;
    const way = wayShutBy(readers, blocked);
    if (way !== null && way.rooms.length > 0) said = `${said} · ${this.wayShutText(way)}`;
    this.log.append('alert', said, readers.calendar.tick, readers.map.index(at.x, at.y, at.z));
    return said;
  }

  /**
   * 24 § Input model: what the tiles the build tool would place now would shut in or out once built, for
   * the status row before the click: "seals 4 dwarves from the hall", "shuts 3 dwarves out", "shuts off Tomb #1", "shuts the way out of the hall"; '' for none.
   * A look round the tiles comes first (`mayPart`), so the pointer on open ground costs no search of the map.
   */
  private wouldSeal(tiles: readonly TileIndex[]): string {
    const readers = this.host.readers;
    const row = this.build.current(this.ctx);
    const blocked = row === undefined ? [] : blockedTiles(row, tiles);
    if (blocked.length === 0) return '';
    const key = `${row?.id ?? ''}:${blocked.length}:${blocked[0] ?? -1}:${blocked[blocked.length - 1] ?? -1}:${Math.floor(readers.calendar.tick / SEAL_PREVIEW_TICKS)}`;
    if (key !== this.sealPreview.key) {
      const sealed = mayPart(readers, blocked) ? sealedBy(readers, blocked) : null;
      const way = wayShutBy(readers, blocked);
      const parts = sealed === null ? (way === null ? [] : [this.wayShutText(way)]) : [
        ...(sealed.ids.length === 0 ? [] : [this.strings.get('ui.build.would_seal', { n: sealed.ids.length, home: this.strings.get(`ui.build.seals.${sealed.home}`) })]),
        ...(sealed.out.length === 0 ? [] : [this.strings.get('ui.build.would_shut_out', { n: sealed.out.length })]),
        // The dwarves walk out of a room before it is shut; the stores in it stay.
        ...(way === null || way.rooms.length === 0 ? [] : [this.wayShutText(way)]),
      ];
      this.sealPreview = { key, text: parts.join(' · ') };
    }
    if (this.sealPreview.text !== '') this.sealShown = true;
    return this.sealPreview.text;
  }

  /** "Tomb #1", "Tomb #1 and 2 more rooms": the rooms a placement shuts off. */
  private roomsText(way: WayShut): string {
    const first = way.rooms[0];
    const room = first === undefined ? '' : zoneName({ readers: this.host.readers, strings: this.strings }, first.zone);
    return way.rooms.length < 2 ? room : this.strings.get('ui.build.shuts_rooms_more', { room, n: way.rooms.length - 1 });
  }

  /** What a placement shuts off with no dwarf in it: the rooms, else the way out, else the part behind it, a nook left out; '' for none. */
  private wayShutText(way: WayShut): string {
    if (way.rooms.length > 0) return this.strings.get('ui.build.would_shut_room', { room: this.roomsText(way) });
    if (way.out) return this.strings.get('ui.build.would_shut_way_out');
    return way.tiles < SEAL_PART_TILES ? '' : this.strings.get('ui.build.would_shut_part', { n: way.tiles });
  }

  /** What the build tool's building is loaded with, when it is a blast trap: a keg or a cask. */
  private trapPowder(): PowderOrder | undefined {
    return this.build.current(this.ctx)?.tags.includes('trap:blast') === true ? { filter: TRAP_POWDER, count: 1 } : undefined;
  }

  /** What the blast tool's next charge is packed from, when it is powder. */
  private chargePowder(): PowderOrder | undefined {
    const filter = this.tool.kind === 'blast' ? CHARGE_POWDER[this.tool.charge] : undefined;
    return filter === undefined ? undefined : { filter, count: this.tool.kegs };
  }

  /** The tile under a point when a charge can be laid on it. */
  private chargeTile(p: TilePoint): TileIndex | undefined {
    const map = this.host.readers.map;
    if (!map.inBounds(p.x, p.y, p.z)) return undefined;
    const at = map.index(p.x, p.y, p.z);
    return this.host.precondition(at, Designation.Blast) ? at : undefined;
  }

  /**
   * 24 § Input model, Powder past a fire: "The powder will pass the forge at (31,40,z22). It may go
   * off." of a blast trap or a charge at the tile, in the alert colour; '' when the way passes none.
   */
  private powderWay(order: PowderOrder | undefined, site: TileIndex | undefined): string {
    if (order === undefined || site === undefined) return '';
    const readers = this.host.readers;
    const key = `${JSON.stringify(order)}:${site}:${Math.floor(readers.calendar.tick / SEAL_PREVIEW_TICKS)}`;
    if (key !== this.powderPreview.key) this.powderPreview = { key, text: powderWayText(readers, this.host.registry, this.strings, order.filter, order.count, site) };
    if (this.powderPreview.text !== '') this.sealShown = true;
    return this.powderPreview.text;
  }

  /** {@link powderWay} of an order now given, kept in the log as an alert at its place. */
  private powderNotice(order: PowderOrder | undefined, site: TileIndex | undefined): string {
    const text = this.powderWay(order, site);
    if (text !== '') this.log.append('alert', text, this.host.readers.calendar.tick, site);
    return text;
  }

  /** The key that opens Orders now. */
  private ordersKey(): string {
    return this.panels().find((p) => p.id === 'orders')?.hotkey ?? '';
  }

  /** The Orders key as the out-of-stock line writes it (`[o] order N`): its default, which a caption shows as the key it has now. */
  private ordersCaptionKey(): string {
    const orders = this.panels().find((p) => p.id === 'orders');
    return orders === undefined ? '' : defaultHotkey(orders);
  }

  /** "0 doors in stock: 5 will wait · [o] order 5" with `extra` more about to be placed, or '' (D-U6). */
  private stockText(extra: number): string {
    const offer = this.build.offer(this.ctx, extra);
    if (offer === null) return '';
    const text = this.build.offerText(this.ctx, offer, this.ordersCaptionKey());
    return text.action === '' ? text.stock : `${text.stock} · ${text.action}`;
  }

  /**
   * `[o] order N` of the out-of-stock line: the order picker, preset to the missing item and the
   * count that waits (D-U6). False when there is nothing to order or no workshop to order it at:
   * the key then opens Orders as it always does.
   */
  orderMissing(): boolean {
    const offer = this.build.offer(this.ctx);
    if (offer === null || offer.recipeId === null) return false;
    this.openOrder({ recipeId: offer.recipeId, quantity: offer.waiting });
    return true;
  }

  /** Orders, with Add order open on a recipe. */
  private openOrder(preset: PickerPreset): void {
    this.openPanel('orders');
    this.orders.workshopId = 0;
    this.orders.list.selected = 0;
    this.orders.openPicker(this.ctx, preset);
  }

  /** Whether an order digs deepsilver the player has seen: the first asks (24 § Confirmations). */
  private strikesDeepsilver(commands: readonly Command[]): boolean {
    const map = this.host.readers.map;
    return commands.some((cmd) => {
      if (cmd.type !== 'Designate') return false;
      const tiles = cmd['tiles'] as readonly TileIndex[] | undefined;
      if (!tiles) return false;
      return tiles.some((tile) => {
        if ((map.flagsAt(tile) & TileFlag.Discovered) === 0) return false;
        const mat = map.materialAt(tile);
        const matRow = this.host.registry.table<{ id: string }>('materials').byIndex(mat);
        if (!matRow) return false;
        const minRow = this.host.registry.table<{ id: string; deepsilver?: boolean }>('minerals').byId(matRow.id);
        return minRow?.deepsilver === true;
      });
    });
  }

  /** Submit a finished rectangle. */
  commit(a: TilePoint, b: TilePoint): Command[] {
    const map = this.host.readers.map;
    // A harvest rectangle holding no ripe crop sends nothing and says so.
    const plan = this.gatherInReach(this.tool.plan({ map, precondition: (i, k) => this.host.precondition(i, k) }, a, b));
    const commands = plan.commands
      .filter((cmd) => cmd.type !== 'DesignateHarvest' || this.anyRipe(cmd['tiles'] as readonly TileIndex[]));
    const hasUnconfirmedDeepsilver = !this.host.readers.fortress.state.deepsilverConfirmed && this.strikesDeepsilver(commands);
    // 24 § Designations: the first `ignite` box of a fortress asks first (`c_first_ignite`, default No).
    const firstIgnite = this.host.readers.fortress.state.igniteConfirmed !== true &&
      commands.some((cmd) => cmd.type === 'Designate' && cmd['kind'] === 'ignite');
    if (firstIgnite && this.host.confirm !== undefined) {
      this.host.confirm('c_first_ignite', {}, (yes) => {
        if (yes) {
          this.host.submit({ type: 'ConfirmIgnite' });
          this.sendMarks(commands);
        }
      });
      this.tool.anchor = null;
      this.tool.end = null;
      return [];
    }
    if (hasUnconfirmedDeepsilver && this.host.confirm !== undefined) {
      this.host.confirm('c_deepsilver', {}, (yes) => {
        if (yes) {
          this.host.submit({ type: 'ConfirmDeepsilver' });
          this.sendMarks(commands);
        }
      });
      this.tool.anchor = null;
      this.tool.end = null;
      return [];
    }
    // 24 § Confirmations: the first order that would open a barrow asks first (`c_barrow`, default No); No
    // leaves out the tiles that would. A later one says so on the status row.
    const { opens } = barrowOrders(this.host.readers, commands);
    if (opens.size > 0 && this.host.readers.fortress.state.barrowConfirmed !== true && this.host.confirm !== undefined) {
      this.host.confirm('c_barrow', barrowDialog(this.host.readers, this.strings, opens.size), (yes) => {
        const sent = yes ? commands : sparingBarrows(this.host.readers, commands);
        if (yes) this.host.submit({ type: 'ConfirmBarrow' });
        this.sendMarks(sent);
      });
      this.tool.anchor = null;
      this.tool.end = null;
      return [];
    }
    if (commands.length === 0) {
      this.notice(plan.already > 0 && plan.skipped.length === 0 ? this.strings.get('ui.status.stairs_already')
        : plan.skipped.some((r) => r.reason === OUT_OF_REACH) ? this.skippedText(plan) : this.emptyRectText(a, b) + (this.levelBelow(a, b) || this.groundBelowBox(a, b)));
    }
    let said: string | null = null;
    if (commands.length > 0 && !this.reachNotice(plan, commands, a, b)) {
      if (plan.skipped.length > 0) said = this.skippedText(plan);
      else if ((plan.reprioritized ?? 0) > 0) said = this.designatedText(plan);
      const wet = this.withCost(said ?? this.designatedText(plan), commands);
      if (wet !== null) said = wet;
      if (said !== null) this.notice(said);
    }
    // 24 § Input model: a stair that ends over open air has no way on down, and says so after the count.
    const overAir = this.tool.kind === 'stairs' && !this.tool.clearing ? stairOverAir(map, commands) : -1;
    if (overAir >= 0) {
      const text = this.strings.get('ui.status.stairs_over_air', { z: map.unpack(overAir).z - 1 });
      this.notice(said === null ? text : `${said} ${text}`);
      this.log.append('note', text, this.host.readers.calendar.tick, overAir);
    }
    if (opens.size > 0) this.notice(barrowNotice(this.strings));
    const laid = commands.find((c) => c.type === 'Designate' && c['kind'] === 'blast');
    const powder = laid === undefined ? '' : this.powderNotice(this.chargePowder(), (laid['tiles'] as readonly TileIndex[])[0]);
    if (powder !== '') this.notice(powder, true);
    // 24 § Hints: the first dig that lets water in says how far it runs.
    if (letsWaterIn(map, commands) > 0) this.hints.show('hint_water', this.host.readers.calendar.tick, this.hintsOn);
    this.tool.rememberBox(map, this.tool.name(this.strings), a, b, commands);
    this.sendMarks(commands);
    this.tool.anchor = null;
    this.tool.end = null;
    return commands;
  }

  /** Send a box's commands, and keep what `Ctrl+Z` takes back of them: its marks, the traffic there was, or the marks it clears. */
  private sendMarks(commands: readonly Command[]): void {
    const tilesOf = (types: readonly string[]): TileIndex[] => commands.filter((c) => types.includes(c.type)).flatMap((c) => c['tiles'] as TileIndex[]);
    const name = this.tool.name(this.strings);
    const { tick } = this.host.readers.calendar;
    const marked = tilesOf(['Designate', 'DesignateHarvest']);
    const cleared = marksOn(this.ctx, tilesOf(['UndoDesignation']));
    const traffic = tilesOf(['SetTraffic']);
    if (marked.length > 0) {
      const over = marksOn(this.ctx, marked);
      this.history.add({ kind: 'marks', name, tiles: marked, tick, ...(over.length > 0 ? { over } : {}) });
    }
    if (cleared.length > 0) this.history.add({ kind: 'cleared', marks: cleared });
    if (traffic.length > 0) this.history.add({ kind: 'traffic', name, were: trafficOn(this.ctx, traffic) });
    for (const c of commands) this.host.submit(c);
  }

  /**
   * `[S-p]` in Designate: `SetDesignationPriority` gives the tool's priority to the tiles of the
   * last batch that are still designated (U-05; UI audit § 5.4).
   */
  reprioritize(): Command | null {
    const cmd = this.tool.reprioritize(this.host.readers.map);
    if (cmd === null) {
      this.notice(this.strings.get('ui.status.nothing_to_prioritize'));
      return null;
    }
    this.host.submit(cmd);
    const box = this.tool.lastBox;
    const priority = priorityWithWord(this.strings, this.tool.priority);
    this.notice(box === null ? this.strings.get('ui.status.reprioritized', { n: (cmd['tiles'] as TileIndex[]).length, priority })
      : box.d > 1 ? this.strings.get('ui.status.reprioritized_box3', { tool: box.name, w: box.w, h: box.h, d: box.d, priority })
        : this.strings.get('ui.status.reprioritized_box', { tool: box.name, w: box.w, h: box.h, priority }));
    return cmd;
  }

  /** Whether any of the tiles holds a crop ready to harvest (07's `cropReady`: the last stage, run out). */
  private anyRipe(tiles: readonly TileIndex[]): boolean {
    if (!this.host.readers.has('07')) return true;
    const plants = this.host.readers.of<import('@systems/plants').PlantsReader>('07');
    return tiles.some((tile) => plants.cropReady(tile));
  }

  /**
   * 24 § Input model: the tiles of a batch no fortress dwarf can reach, by 22's walker labels and
   * 03's stand tiles, with every designation already made worked through with it. Null when there
   * is no `Designate` in it, no dwarf or no pathing to ask, and while the doors that the Calm alert opens
   * at the next tick are still shut: what lies behind them is out of reach for that moment only.
   */
  private batchReachOf(commands: readonly Command[]): BatchReach | null {
    if (doorsAboutToOpen(this.host.readers)) return null;
    return fortressReach(this.host.readers, dwarvesOf(this.ctx), commands);
  }

  /**
   * 24 § Input model: gathering opens no way to anything, so a gather box leaves out the shrubs no
   * dwarf can reach, counted among the skipped tiles as out of reach, rather than mark jobs that
   * would wait for ever (play-test 18: 446 gather jobs at "no path" all game).
   */
  private gatherInReach(plan: DesignatePlan): DesignatePlan {
    const gather = plan.commands.filter((c) => c.type === 'Designate' && c['kind'] === 'gather');
    if (gather.length === 0) return plan;
    const reach = this.batchReachOf(gather);
    if (reach === null || reach.unreachable.length === 0) return plan;
    const out = new Set(reach.unreachable);
    const commands = plan.commands.flatMap((c) => {
      if (!gather.includes(c)) return [c];
      const tiles = (c['tiles'] as readonly TileIndex[]).filter((t) => !out.has(t));
      return tiles.length === 0 ? [] : [{ ...c, tiles }];
    });
    const map = this.host.readers.map;
    const again = reach.unreachable.filter((t) => map.designationAt(t) !== Designation.None && map.designationPriorityAt(t) !== this.tool.priority).length;
    const skipped = [...plan.skipped, { reason: OUT_OF_REACH, n: out.size }].sort((x, y) => y.n - x.n);
    return { ...plan, commands, designated: plan.designated - out.size, skipped, reprioritized: Math.max(0, (plan.reprioritized ?? 0) - again) };
  }

  /**
   * 24 § Input model: a batch with tiles no fortress dwarf can reach, by 22's walker labels and 03's
   * stand tiles, says so on the status row, and in the log if it is still so a day later. False when
   * every tile can be reached (or there is no dwarf or no pathing to ask).
   */
  private reachNotice(plan: DesignatePlan, commands: readonly Command[], a: TilePoint, b: TilePoint): boolean {
    const readers = this.host.readers;
    const reach = this.batchReachOf(commands);
    // Behind a door about to open a tile may still be out of reach: the log asks again in a day, as of any.
    const unsure = reach === null && doorsAboutToOpen(readers) ? commands.flatMap((c) => (c.type === 'Designate' ? c['tiles'] as readonly TileIndex[] : [])) : [];
    this.leftOut.marked(unsure, readers.calendar.tick);
    if (reach === null) return false;
    const first = reach.unreachable[0];
    if (first === undefined) return false;
    const tool = this.tool.name(this.strings);
    const base = plan.skipped.length > 0 ? this.skippedText(plan) : this.designatedText(plan);
    const ramp = this.tool.kind === 'stairs' && rampTopped(readers.map, a, b, reach.unreachable);
    const reached = ramp
      ? this.strings.get('ui.status.unreachable.ramp_top', { tool, n: plan.designated })
      : reach.unreachable.length === reach.total
        ? this.strings.get('ui.status.unreachable.all', { text: base.replace(/\.$/, '') })
        : this.strings.get('ui.status.unreachable.some', { text: base.replace(/\.$/, ''), n: reach.unreachable.length });
    const text = this.withCost(reached, commands) ?? reached;
    this.notice(text);
    // The next box may open the way: the log says it when the plan has been left alone for a day. No box mends a ramp on top.
    if (ramp) this.log.append('note', text, readers.calendar.tick, first);
    else this.leftOut.marked(reach.unreachable, readers.calendar.tick);
    return true;
  }

  /** 24 § Input model, Beside deep water, Beside magma: the line with how many of the batch let deep water in, now or when its ice thaws, or magma out; null when none does. */
  private withWater(text: string, commands: readonly Command[]): string | null {
    const map = this.host.readers.map;
    let out = text;
    for (const [key, n] of [['ui.status.beside_water', letsWaterIn(map, commands)], ['ui.status.beside_ice', letsIceIn(map, commands)], ['ui.status.beside_magma', letsMagmaOut(map, commands)]] as const) {
      if (n > 0) out = this.strings.get(key, { text: out.replace(/\.$/, ''), n });
    }
    return out === text ? null : out;
  }

  /** {@link withWater}, and the ramps a batch leaves with no way up (No way up). */
  private withCost(text: string, commands: readonly Command[]): string | null {
    const wet = this.withWater(text, commands);
    const n = this.rampsCutBy(commands);
    return n === 0 ? wet : this.strings.get('ui.status.no_way_up', { text: (wet ?? text).replace(/\.$/, ''), n });
  }

  /** 24 § Input model, No way up: how many ramps lose the walls they lean on to a batch, with no other way up left. */
  private rampsCutBy(commands: readonly Command[]): number {
    const readers = this.host.readers;
    const stands = new Set((readers.has('10') ? readers.of<DwarvesReader>('10').list() : []).flatMap((id) => {
      const p = readers.entities.get(id, C.Position);
      return p === undefined ? [] : [readers.map.index(p.x, p.y, p.z)];
    }));
    return rampsCut(readers, commands, stands).length;
  }

  /** The line of a box still being drawn, with the ramps it leaves with no way up: planned only where a ramp lies in it or beside it. */
  private boxCutsRamps(text: string, a: TilePoint, b: TilePoint): string {
    const readers = this.host.readers;
    const { map } = readers;
    if (this.tool.clearing || this.tool.kind === null) return text;
    const key = [this.tool.kind, a.x, a.y, a.z, b.x, b.y, b.z, Math.floor(readers.calendar.tick / SEAL_PREVIEW_TICKS)].join();
    if (key !== this.rampPreview.key) {
      const wide = boxTiles(map, { x: Math.min(a.x, b.x) - 1, y: Math.min(a.y, b.y) - 1, z: Math.max(a.z, b.z) }, { x: Math.max(a.x, b.x) + 1, y: Math.max(a.y, b.y) + 1, z: Math.max(0, Math.min(a.z, b.z) - 1) });
      const n = wide.some((t) => map.kindAt(t) === TileKind.Ramp)
        ? this.rampsCutBy(this.tool.plan({ map, precondition: (i, k) => this.host.precondition(i, k) }, a, b).commands) : 0;
      this.rampPreview = { key, n };
    }
    return this.rampPreview.n === 0 ? text : this.strings.get('ui.status.no_way_up', { text: text.replace(/\.$/, ''), n: this.rampPreview.n });
  }

  /** The line of a box still being drawn, with what it would let in: planned only where deep water lies beside a tile of it. */
  private boxBesideWater(text: string, a: TilePoint, b: TilePoint): string {
    const map = this.host.readers.map;
    const { kind } = this.tool;
    // The stairs tool's box may dig any stair of its column.
    const digs = kind === 'stairs' ? 'stairs_updown' : kind;
    if (this.tool.clearing || !boxTiles(map, a, b).some((t) => besideDeepWater(map, t, kind === 'channel', kind === 'ramp') || besideDeepWater(map, t, kind === 'channel', kind === 'ramp', true) || besideMagma(map, t, digs))) return this.boxCutsRamps(text, a, b);
    return this.boxCutsRamps(this.withWater(text, this.tool.plan({ map, precondition: (i, k) => this.host.precondition(i, k) }, a, b).commands) ?? text, a, b);
  }

  /** 24 § Input model: a box that skipped tiles says how many, with the reasons counted per tile kind. */
  private skippedText(plan: DesignatePlan): string {
    const tool = this.boxName(plan);
    const reasons = plan.skipped.map((r) => this.strings.get('ui.status.skip_reason', { n: r.n, reason: this.strings.get(r.reason) })).join(', ');
    const skipped = plan.skipped.reduce((sum, r) => sum + r.n, 0);
    const again = plan.reprioritized ?? 0;
    return again > 0
      ? this.strings.get('ui.status.designated_skipped_again', { tool, n: plan.designated, again, skipped, reasons })
      : this.strings.get('ui.status.designated_skipped', { tool, n: plan.designated, skipped, reasons });
  }

  /** The tool's name over a finished box: a dig box of ramps levels them. */
  private boxName(plan: DesignatePlan): string {
    return plan.levels === undefined ? this.tool.name(this.strings) : this.strings.get('ui.tool.designate.dig.level');
  }

  /** 24 § Input model: a box's count, and how many designated tiles it gave the tool's priority ("4 re-prioritized"). */
  private designatedText(plan: DesignatePlan): string {
    const tool = this.boxName(plan);
    const again = plan.reprioritized ?? 0;
    return again > 0 ? this.strings.get('ui.status.designated_again', { tool, n: plan.designated, again }) : this.strings.get('ui.status.designated', { tool, n: plan.designated });
  }

  /** §4.2: why a designation rectangle sent nothing ("No tile here can be dug: …"). */
  private emptyRectText(a: TilePoint, b: TilePoint): string {
    // A building in a Remove box is taken down from its own panel.
    if (this.tool.kind === 'remove' && !this.tool.clearing && this.host.readers.has('14')) {
      const buildings = this.host.readers.of<BuildingsReader>('14');
      const { map } = this.host.readers;
      const id = boxTiles(map, a, b).filter((i) => (map.flagsAt(i) & TileFlag.Discovered) !== 0).map((i) => buildings.at(i)).find((at) => at !== 0);
      if (id !== undefined) return this.strings.get('ui.status.none.remove_building', { building: buildingName(this.ctx, id) });
    }
    const key = this.tool.clearing ? 'ui.status.none.clear' : `ui.status.none.${this.tool.kind ?? ''}`;
    return this.strings.has(key) ? this.strings.get(key) : this.strings.get('ui.status.none.any');
  }

  /** `Enter` with a tool: "start/end rectangle at the cursor". */
  private rectPoint(shift = false): void {
    const p = this.actionPoint();
    if (this.build.active) {
      // D-U6 by keyboard: `Shift+Enter` marks a corner, `Enter` at the other places one per tile.
      if (this.build.anchor !== null) this.placeMany(this.build.anchor, p);
      else if (shift && this.build.multi(this.ctx)) { this.build.anchor = p; this.clearNotice(); }
      else if (shift) this.notice(this.strings.get('ui.status.build_single', { tool: this.build.name(this.ctx) }));
      else this.place(p);
      return;
    }
    if (this.zones.active) {
      if (this.zones.anchor === null) { this.zones.anchor = p; this.clearNotice(); }
      else this.commitZone(this.zones.anchor, { x: p.x, y: p.y, z: this.zones.anchor.z });
      return;
    }
    if (this.tool.anchor === null) {
      this.tool.anchor = p;
      this.clearNotice();
      return;
    }
    // The second corner is on the current level: the box spans every level between (24 § Input model).
    this.commit(this.tool.anchor, p);
  }

  /** Whether nothing of a box on the map is on the screen: it lies on other levels, or wholly past one edge of the view. */
  private outOfView(box: { readonly a: TilePoint; readonly b: TilePoint }): boolean {
    if (this.ui.z < Math.min(box.a.z, box.b.z) || this.ui.z > Math.max(box.a.z, box.b.z)) return true;
    const [a, b] = [box.a, box.b].map((p) => this.mapView().marginPan({ x: p.x, y: p.y, z: this.ui.z }, 0)) as [{ dx: number; dy: number }, { dx: number; dy: number }];
    return a.dx * b.dx > 0 || a.dy * b.dy > 0;
  }

  /**
   * "`Esc` cancels the current tool, then closes the panel, then opens the game menu"; with `menu`
   * false (the `Esc` that dismisses a danger line) the last step is left out.
   */
  private cancel(menu = true): void {
    // The Esc chain of 24 § Input model, innermost first: a modal editor, then a rectangle in
    // progress, then the selection, then the tool, then the panel, then the game menu.
    // Only what the open panel shows is a step: one left open in a panel that is not on the screen is none.
    const shows = (id: string): boolean => this.ui.panel === id && this.ui.sidebar;
    const picking = this.military.settingStation || this.military.settingPatrol || this.military.settingKill || this.military.settingFollow;
    // A selection left on a level or a part of the map that is not on the screen goes with the step, and is none of its own.
    if (this.selection !== null && !this.erasing && this.outOfView(this.selection)) this.selection = null;
    // A panel hidden with `Tab` closes whole, and with nothing of it on the map the same press goes on to the game menu.
    if (this.ui.panel !== null && !this.ui.sidebar && !this.toolActive && !this.erasing && !picking && this.selection === null) {
      const marked = this.ui.cursor !== null;
      this.openPanel(null);
      this.ui.cursor = null;
      this.ui.mark = null;
      if (marked) return;
    }
    if (shows('orders')) {
      if (this.orders.materialOpen) { this.orders.materialOpen = false; return; }
      if (this.orders.picker.open) { this.orders.closePicker(this.ctx); return; }
      if (this.orders.workerPick.open) { this.orders.workerPick.open = false; return; }
    }
    if (shows('animals')) {
      if (this.animals.capEditor !== null) { this.animals.capEditor = null; return; }
      if (this.animals.name.focused) { this.animals.name.focused = false; return; }
      if (this.animals.trainChoice !== null) { this.animals.trainChoice = null; return; }
      if (this.animals.pastureChoice.animalId !== 0) { this.animals.pastureChoice.close(); return; }
      if (this.animals.ownerChoice.animalId !== 0) { this.animals.ownerChoice.close(); return; }
    }
    // The Civilizations requests editor closes alone; the panel stays open.
    if (shows('civilizations') && this.civilizations.choosingRequest) { this.civilizations.closeEditor(); return; }
    // The erase tool: its box first, then the tool.
    if (this.erasing) {
      if (this.eraseFrom !== null || this.selection !== null) { this.eraseFrom = null; this.selection = null; } else this.disarmErase();
      return;
    }
    if (this.ui.panel === 'look' && this.lookAt.kind === 'creature' && this.lookPasture.showing(this.host.readers, this.lookAt.id)) { this.lookPasture.close(); return; }
    if (this.ui.panel === 'look' && this.lookAt.kind === 'item' && this.lookBearer.showing(this.host.readers, this.lookAt.id)) { this.lookBearer.close(); return; }
    if (this.ui.panel === 'look' && this.lookAt.kind === 'item' && this.lookSlabName.showing(this.ctx, this.lookAt.id)) { this.lookSlabName.close(); return; }
    if (picking || (shows('military') && this.military.memberChoice)) { this.military.cancel(); return; }
    if (shows('zones')) {
      if (this.zones.farmMenus.some((m) => m.open)) { for (const m of this.zones.farmMenus) m.open = false; return; }
      if (this.zones.cancelEditor()) return;
    }
    if (shows('units')) {
      if (this.units.editing) {
        this.units.editing = false;
        return;
      }
      if (this.units.choice !== null) { this.units.choice = null; return; }
      if (this.units.leaveIdeas()) return;
    }
    // The Mood list back from one thought's holders to every dwarf.
    if (shows('mood') && this.mood.showAll(this.ctx)) return;
    if (shows('building') && this.building.cancel()) return;
    if (this.zones.anchor !== null) {
      this.zones.anchor = null;
      this.zones.end = null;
      return;
    }
    if (this.zones.chosen) {
      // A zone tool idle after a zone was made, or one being drawn, goes back to the menu; a resize keeps the zone's settings (T-680).
      if (this.zones.kind !== null) this.zones.menu();
      else this.zones.cancel();
      return;
    }
    if (this.build.anchor !== null) {
      this.build.anchor = null;
      this.build.end = null;
      this.dragging = false;
      return;
    }
    if (this.build.listing) {
      this.build.cancel();
      return;
    }
    if (this.tool.anchor !== null) {
      this.tool.anchor = null;
      this.tool.end = null;
      return;
    }
    if (this.tool.active) {
      this.tool.cancel();
      return;
    }
    if (this.selection !== null) {
      this.selection = null;
      return;
    }
    // A zone's settings go back to the menu, unless a click on the zone opened them (T-680).
    if (this.ui.panel === 'zones' && this.ui.sidebar && !this.zones.byClick && this.zones.inspects(this.host)) {
      this.zones.menu();
      return;
    }
      // Orders opened from a workshop goes back to its panel while the workshop stands.
      if (this.ui.panel === 'orders' && this.ui.sidebar && this.ordersBack !== null && this.host.readers.entities.has(this.ordersBack.workshop, C.Workshop)) {
        this.openPanel('workshop');
        return;
      }
      if (this.ui.panel !== null) {
        this.clearFilters();
        this.ui.panel = null;
        this.lookFollow = false;
        if (this.ui.cursor !== null) this.ui.cursor = null;
        this.ui.mark = null;
        return;
      }
      if (menu) this.host.gameMenu?.();
  }

  /**
   * `Ctrl+Z` (24 § Input model, Taking back): the last thing done with a map tool is taken back, as far as no work has begun
   * on it, and the status row names it. What is not on the map any more (cancelled or removed by hand) is passed over.
   */
  private undo(): void {
    const waited = this.undoDue;
    this.undoDue = false;
    const paused = this.host.speed() === 0;
    // With the bedroom tool the room chosen in its list comes first, as `[x]` takes it.
    if (this.ui.panel === 'zones' && this.zones.planning && this.zones.rooms.chosen(this.ctx) !== null) { this.takeBackRoom(); return; }
    if (this.pendingZone !== null && !paused && !waited) { this.undoDue = true; return; }
    for (let deed = this.history.pop(); deed !== null; deed = this.history.pop()) {
      if (deed.kind === 'room') {
        if (this.zones.rooms.takeBack(this.ctx, deed.planId) !== null) { this.takeBackRoom(deed.planId); return; }
        if (deed.tick === this.host.readers.calendar.tick && !paused) { this.history.add(deed); this.undoDue = true; return; }
        // Dug and furnished, it is a room like any other; refused or taken down since, it is passed over.
        if (buildings(this.ctx)?.zoneAt(deed.planId) === 0) continue;
        this.notice(this.strings.get('ui.undo.room_made'));
        return;
      }
      const done = takeBack(this.ctx, deed, paused, (i, k) => this.host.precondition(i, k));
      if (done === 'gone') continue;
      if (done === 'not_yet') { this.history.add(deed); this.undoDue = true; return; }
      const send = (): void => {
        for (const c of done.commands) this.host.submit(c);
        this.notice(done.text);
      };
      if (deed.kind === 'buildings' && done.buildings !== undefined) this.build.takenBack(this.ctx, deed.type, done.buildings);
      if (deed.kind !== 'zone') { send(); return; }
      const { zoneId, held } = deed;
      const remove = (): void => { if (this.zones.selected === zoneId) this.zones.selected = 0; send(); };
      // Crops planted in it or goods brought to it since: it is asked about as its removal is.
      const ask = removalConfirm(this.ctx, zoneId);
      if (ask === null || ask.n <= held) remove();
      else confirmThen(this.ctx, ask.id, { n: ask.n }, remove);
      return;
    }
    if (this.ui.panel === 'zones' && this.zones.planning && this.zones.rooms.takeBack(this.ctx) !== null) this.takeBackRoom();
    else this.notice(this.strings.get('ui.status.nothing_to_undo'));
  }

  /** Another world, or the fortress left: there is nothing of it to take back. */
  clearHistory(): void {
    this.history.clear();
    this.undoDue = false;
    this.tool.lastBox = null;
  }

  /** `+`/`-`: the next speed. While paused the game stays paused and the speed it resumes at changes (Q10). */
  private step(delta: number): void {
    const now = this.host.speed();
    const at = SPEEDS.indexOf(now === 0 ? this.lastSpeed : now);
    const next = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, at + delta))] as Speed;
    this.lastSpeed = next;
    if (now === 0) this.notice(this.strings.get('ui.status.paused_speed', { speed: next }));
    else this.host.setSpeed(next);
  }

  key(press: KeyPress): boolean {
    return this.pressing(() => this.keyPress(press));
  }

  /**
   * A click on a panel's name (the strip's entry, a line's key): the panel's letter as the main screen reads it. A key
   * is the open panel's own first, or its text field's (`m` in Orders keeps an order in stock, `d` in Animals sells them).
   */
  private pressPanel(press: KeyPress): void {
    this.pressing(() => {
      this.pinned = null;
      return this.panelHotkey(press);
    });
  }

  private pressing(run: () => boolean): boolean {
    this.syncCursor();
    const shown = this.ui.panel !== null && this.ui.sidebar;
    const cursor = this.ui.cursor;
    const handled = run();
    this.syncCursor();
    // A side panel this key opened with the map cursor already shown, and left where it was: the next
    // frame keeps it in the map view the panel leaves ({@link keepCursorInView}). A cursor the panel
    // brings starts at the pointer's tile or the view's centre.
    const c = this.ui.cursor;
    if (!shown && this.ui.panel !== null && this.ui.sidebar && cursor !== null && c !== null && c.x === cursor.x && c.y === cursor.y) this.keyOpened = true;
    return handled;
  }

  private keyPress(press: KeyPress): boolean {
    this.ensureRegistered();
    // A focused text or number field takes the keys as they are: typing is not rebindable (§ Fixed keys).
    if (this.ui.sidebar && this.ui.panel === 'animals' && this.animals.capKey(this.ctx, press)) return true;
    if (this.textFocused() && press.key === 'Space') press = { ...press, key: ' ' };
    if (this.ui.sidebar && this.ui.panel === 'units' && this.units.editing && this.unitsFilterKey(press)) return true;
    if (this.ui.sidebar && this.ui.panel === 'animals' && this.animals.name.focused && this.panelKey('animals', press)) return true;
    if (this.ui.sidebar && this.ui.panel === 'jobs' && this.jobs.filter.key(press)) { this.jobs.resetSelection(); return true; }
    if (this.ui.sidebar && this.ui.panel === 'stocks') {
      // A new filter starts the cursor at the top; leaving the field (`Enter`, `Esc`) keeps it where it is (T-1318).
      const was = this.stocks.filter.value;
      if (this.stocks.filter.key(press)) {
        if (this.stocks.filter.value !== was) { this.stocks.tree.selected = 0; this.stocks.tree.scroll = 0; }
        return true;
      }
    }
    if (this.ui.sidebar && this.ui.panel === 'civilizations' && this.civilizations.filter.focused && this.civilizations.filterKey(press)) return true;
    if (this.ui.sidebar && this.ui.panel === 'zones' && !this.zones.inspects(this.host)) {
      // Each change to the zone filter's text focuses the first zone it keeps: `Enter` leaves the field, a second opens it.
      const was = this.zones.filter.value;
      if (this.zones.filter.key(press)) {
        if (this.zones.filter.value !== was) this.zones.filtered(this.ctx);
        return true;
      }
    }
    if (this.ui.sidebar && this.ui.panel === 'log') {
      // Each change to the text selects the newest matching entry, unmarked (panels.md § Log).
      const before = this.logView.filter.value;
      if (this.logView.filter.key(press)) {
        if (this.logView.filter.value !== before) this.logView.reset();
        return true;
      }
    }
    if (this.ui.panel === 'stocks' && this.ui.sidebar && this.stocks.depotSelection && (press.key === 'Esc' || press.key === 'Escape')) {
      this.stocks.cancelDepot();
      this.openPanel('depot');
      return true;
    }
    // The panels' own keys are written as their defaults: a rebound key reads as the default it
    // replaced, and a default key moved away reads as nothing (`null`), so it reaches only the
    // global, panel-letter and map keys below.
    let own = this.keymap.translate(this.keyContexts(), press);
    if (own !== null && this.ui.panel === 'stocks' && this.ui.sidebar && this.stocks.depotSelection && (own.key === 'Space' || own.key === ' ')) {
      this.stocks.toggleDepot(this.ctx);
      return true;
    }
    // "the strip shows the line until dismissed by any key; the key then acts", but the pause key
    // only dismisses: a player who presses Space to read the line does not unpause by it. The
    // cancel key backs out as it always does, so `Esc` and then a letter still reaches any panel
    // (a Military panel left open would take `1` and `t` as its alert and mode keys), but it opens
    // no game menu (24 § Announcements and the log).
    // Graphics mode: `Esc` closes the raid's banner and backs out as after a danger line, with no game menu.
    if (this.cancelKey(press) && this.banner.close() && this.pinned === null) {
      this.cancel(false);
      return true;
    }
    const dismissed = this.pinned !== null;
    // A list whose letters jump keeps its letters, as a text field does.
    const typing = this.ui.sidebar && ((this.ui.panel === 'orders' && this.orders.picker.open) || (this.ui.panel === 'zones' && this.zones.takesLetters(this.ctx)));
    const offer = typing ? undefined : this.offeredBy(press);
    this.offers = [];
    if (dismissed) {
      this.pinned = null;
      if (this.pauseKey(press)) return true;
      if (this.cancelKey(press)) {
        this.cancel(false);
        return true;
      }
    }
    if (offer !== undefined) {
      if (this.pressOffered(press, offer)) return true;
      own = this.keymap.translate(this.keyContexts(), press);
    }
    // The order picker is a text field too: letters are its type-ahead filter, digits its quantity.
    if (this.ui.panel === 'orders' && this.ui.sidebar && this.orders.picker.open && !this.orders.materialOpen && this.orders.key(this.ctx, press)) return true;
    // An open list whose letters jump (a stockpile's Preset list) takes every letter before the panel
    // letters, `Shift` or not; `Esc`, `Enter` and the arrows reach it as before (24 § Input model).
    if (this.ui.sidebar && this.ui.panel === 'zones' && /^[a-zA-Z]$/.test(press.key) && !press.ctrl && !press.alt && !press.meta &&
      this.zones.takesLetters(this.ctx) && this.zones.editorKey(this.ctx, press)) return true;
    return this.keyOwn(press, own) || dismissed;
  }

  /** `Space`, or whatever key pauses: after a danger line it only dismisses it (24 § Announcements and the log). */
  private pauseKey(press: KeyPress): boolean {
    if (['Space', ' '].includes(press.key)) return true;
    return this.keymap.resolve('global', press)?.id === 'pause';
  }

  /** `Space` let go: a press that waited for it pauses, unless a left drag used it to pan. */
  keyUp(press: KeyPress): void {
    if (!isSpace(press)) return;
    const pending = this.spacePause;
    this.spacePause = null;
    if (pending !== null && !pending.dragged) this.togglePause();
  }

  /** `Esc`, or whatever key cancels. */
  private cancelKey(press: KeyPress): boolean {
    if (['Esc', 'Escape'].includes(press.key)) return true;
    return this.keymap.resolve('global', press)?.id === 'cancel';
  }

  /** The keys after the text fields: `press` as it was for the global, panel-letter and map keys, `own` for the panels'. */
  private keyOwn(press: KeyPress, own: KeyPress | null): boolean {
    if (own !== null && (own.key === ' ' || own.key === 'Space') && !own.ctrl && !own.alt && !own.meta && this.markKey()) return true;
    // The material list is modal: it takes every key it uses and leaves the rest (`Space`, `F5`) to the screen.
    if (own !== null && this.ui.panel === 'orders' && this.ui.sidebar && this.orders.materialOpen && this.orders.key(this.ctx, own)) return true;
    if (own !== null && !own.ctrl && !own.alt && !own.meta) {
      // U-07: settings widgets take Space, Tab and +/- before the global pause/speed/sidebar keys.
      if (this.ui.panel === 'zones' && this.ui.sidebar && ['Space', ' ', 'Tab', '+', '=', '-'].includes(own.key) && this.zones.editorKey(this.ctx, own)) return true;
      // `Tab` in the Zones menu moves through its list of zones, when there are any (T-680).
      if (this.ui.panel === 'zones' && this.ui.sidebar && own.key === 'Tab' && !this.zones.active && !this.zones.inspects(this.host) && this.zones.cycleList(this.ctx, own.shift ? -1 : 1)) return true;
      // `Tab` in the bedroom tool goes to the next planned room, `+` and `-` step its priority as the Designate tool's.
      if (this.ui.panel === 'zones' && this.ui.sidebar && this.zones.planning) {
        if (own.key === 'Tab') {
          const plan = this.zones.rooms.cycle(this.ctx, own.shift ? -1 : 1);
          if (plan !== null) { this.showRoom(plan); return true; }
        }
        if (own.key === '+' || own.key === '=' || own.key === '-') { this.stepPriority(this.zones.rooms, own.key === '-' ? -1 : 1); return true; }
      }
      // `Tab` in Jobs moves the cursor between the job list and the waiting orders, when there are any.
      if (this.ui.panel === 'jobs' && this.ui.sidebar && own.key === 'Tab' && !own.shift && this.jobs.toggleWaiting(this.waitingOrders())) return true;
      // `Tab` in a creature's or an item's view moves through the links in view, when there are any (24 § Inspection).
      if (this.ui.panel === 'look' && this.ui.sidebar && own.key === 'Tab' && this.lookAt.kind !== 'tile' && this.lookView.cycle(own.shift ? -1 : 1)) return true;
      // `+`/`-` change the selected order's count before they are the game-speed keys (Q2); the
      // military, civilizations and population panels keep their own `+` (and `-`).
      if (this.ui.panel === 'orders' && this.ui.sidebar && countStep(own) !== 0 && this.orders.selectedRow(this.ctx) !== undefined) return this.orders.key(this.ctx, own);
      if ((this.ui.panel === 'military' || this.ui.panel === 'civilizations') && this.ui.sidebar && own.key === '+') return this.panelKey(this.ui.panel, own);
      if (this.ui.panel === 'population' && this.ui.sidebar && (own.key === '+' || own.key === '-')) return this.panelKey(this.ui.panel, own);
      // The Designate tool's `Priority [-] n [+]`: the keys step its priority before they are the game-speed keys.
      if (this.tool.active && (own.key === '+' || own.key === '=' || own.key === '-')) {
        this.stepPriority(this.tool, own.key === '-' ? -1 : 1);
        return true;
      }
    }
    // Build's list shows its row's material and which way it faces before the building is picked: their keys work there as with the tool.
    if (this.ui.panel === 'build' && this.ui.sidebar && this.build.listing && !this.build.active && !this.textFocused()) {
      const row = this.build.current(this.ctx);
      const id = this.keymap.resolve('map', press)?.id;
      if (id === 'cycle_material' && row !== undefined) { this.build.cycleMaterial(this.ctx); return true; }
      if (id === 'rotate' && row?.footprint.rotatable === true) { this.build.rotate(this.ctx); return true; }
    }
    const global = this.keymap.resolve('global', press);
    if (global !== null) {
      switch (global.id) {
        case 'cancel':
          this.cancel();
          return true;
        case 'pause': {
          // A view-only fortress does not run: the pause key says why.
          const viewOnly = this.viewOnlyLine();
          if (viewOnly !== null) {
            this.notice(viewOnly);
            return true;
          }
          // `Space` may begin a pan (held through a left drag): it pauses when it is let go undragged.
          if (isSpace(press) && press.releases === true) {
            if (!press.repeat) this.spacePause = { dragged: false };
            return true;
          }
          this.togglePause();
          return true;
        }
        case 'speed_up':
          this.step(1);
          return true;
        case 'speed_down':
          this.step(-1);
          return true;
        case 'toggle_sidebar':
          this.ui.sidebar = !this.ui.sidebar;
          return true;
        case 'quick_save':
          this.host.quickSave?.();
          return true;
        case 'playground_hour':
        case 'playground_season':
          // 24 § Playground: the clock keys act only in a playground.
          if (this.playground === null || this.host.playgroundTime === undefined) return false;
          this.host.playgroundTime(global.id === 'playground_hour' ? 'hour' : 'season');
          return true;
        case 'quick_load':
          this.host.quickLoad?.();
          return true;
        case 'music':
          this.host.toggleMusic?.();
          return true;
        case 'save_menu':
          // 24 § Input model: "`Ctrl+S` save menu" (Q10).
          if (this.host.saveMenu !== undefined) this.host.saveMenu();
          else this.host.quickSave?.();
          return true;
        case 'help':
          this.togglePanel('help');
          return true;
        case 'calendar':
          this.togglePanel('calendar');
          return true;
        case 'debug':
          this.togglePanel('debug');
          return true;
        case 'undo': {
          this.undo();
          return true;
        }
        default:
          break;
      }
    }
    if (press.key === ' ') return this.keyPress({ ...press, key: 'Space' });

    // D-U6: with the build tool's out-of-stock line showing, the Orders key opens the picker preset.
    if (this.build.active && this.ui.sidebar && !press.ctrl && !press.alt && !press.meta && !press.shift && press.key === this.ordersKey() && this.orderMissing()) return true;
    // D-253: a letter the open panel (or the map selection) has a key on is that key, before the
    // panel letters; any other panel letter opens or closes its panel, and `Esc` then a letter
    // reaches any panel. The open panel's other keys come next, before the map's.
    if (this.ownLetter(press, own)) return true;
    // A building tool's turn (`[r]`) comes before the panel of its letter while the tool is armed.
    const turns = this.build.active && this.keymap.resolve('map', press)?.id === 'rotate';
    if (!turns && !this.textFocused() && this.panelHotkey(press)) return true;
    const panel = this.ui.panel;
    if (own !== null && this.ownPanelKey(panel, own)) return true;

    const map = this.keymap.resolve('map', press);
    if (map !== null) {
      switch (map.id) {
        case 'pan': {
          const step = map.shift ? 10 : 1;
          const d = { '←': [-1, 0], '→': [1, 0], '↑': [0, -1], '↓': [0, 1] }[map.arg as '←'] ?? [0, 0];
          // With the cursor live the arrows move it, and the camera follows; otherwise they pan.
          this.lookFollow = false;
          if (this.cursorLive()) this.moveCursor((d[0] as number) * step, (d[1] as number) * step);
          else this.host.pan((d[0] as number) * step, (d[1] as number) * step);
          return true;
        }
        case 'z_down':
          this.changeLevel(-1);
          return true;
        case 'z_up':
          this.changeLevel(1);
          return true;
        case 'home':
          this.lookFollow = false;
          this.host.home();
          return true;
        case 'go_danger':
          this.lookFollow = false;
          this.goToDanger();
          return true;
        case 'told_tale':
          if (this.openToldTale() || this.goToMoment()) return true;
          break;
        case 'keep_out': {
          const orders = keepOutKey(this.host.readers);
          for (const { cavern, on } of orders) this.ctx.submit({ type: 'KeepOutOfCavern', cavern, on });
          if (orders.length > 0) {
            // The log answers when the clock runs; a player who is paused at the notice sees it here.
            this.notice(orders.map((order) => keepOutAnswer(this.host.readers, this.host.registry, this.strings, order)).join(' '));
            return true;
          }
          break;
        }
        case 'zoom':
          this.host.zoom(Number(map.arg), this.zoomAnchor(this.pointer));
          return true;
        // The turn keys (23 § Graphical mode › Keyboard and mouse): a quarter turn keeping the centre; glyph mode does nothing.
        case 'turn_left':
        case 'turn_right':
          this.mapView().turn(map.id === 'turn_left' ? -1 : 1);
          return true;
        case 'look':
          if (!this.toolActive) {
            this.look(this.hoverPoint() ?? this.centerPoint());
            return true;
          }
          break;
        case 'rotate':
          if (this.build.active) {
            this.build.rotate(this.ctx);
            return true;
          }
          break;
        case 'cycle_material':
          if (this.build.active) {
            this.build.cycleMaterial(this.ctx);
            return true;
          }
          // 11 § Blocking and retry, *Where one of us fell*: the dead are left there for now, or no longer.
          if (!this.toolActive) {
            const orders = leaveKey(this.host.readers, this.ui.sidebar && this.ui.panel === 'look' ? this.lookBody() : 0);
            for (const order of orders) this.ctx.submit(order);
            this.saidOfDead(orders);
            if (orders.length > 0) return true;
          }
          break;
        case 'rect_point':
          if (this.picking() && !this.toolActive && this.pickAt(this.actionPoint(), true)) return true;
          if (this.toolActive) {
            this.rectPoint(map.shift === true);
            return true;
          }
          break;
        case 'priority':
          if (this.build.active) {
            this.build.priority = Math.max(1, Math.min(9, Number(map.arg)));
            return true;
          }
          if (this.tool.active) {
            this.tool.setPriority(Number(map.arg));
            return true;
          }
          if (this.zones.planning) {
            this.zones.rooms.setPriority(Number(map.arg));
            return true;
          }
          break;
        case 'playground_erase':
          // 24 § Playground: the erase tool's key; in a fortress it does nothing.
          if (this.playground === null) break;
          this.toggleErase();
          return true;
        case 'delete_selection':
          if (panel === 'designate') {
            this.clearTool();
            return true;
          }
          if (this.selection !== null && this.selectionKey({ key: 'Delete', repeat: false, shift: false, ctrl: false, alt: false, meta: false })) return true;
          break;
        default:
          break;
      }
    }

    // § Mouse: with a selection, `Delete`, forbid, dump and move to depot act on it (D-200); the
    // keys are the stocks panel's own accelerators and Esc gives the panel hotkeys back.
    if (own !== null && own.key !== 'Delete' && this.selection !== null && !own.ctrl && !own.alt && !own.meta && this.selectionKey(own)) return true;

    return false;
  }

  /**
   * A letter the open panel's contexts or the map selection bind (D-253): it goes to them and never
   * opens a panel, even when the key does nothing now. The sidebar hidden, the panel's letters are
   * the panel letters again.
   */
  private ownLetter(press: KeyPress, own: KeyPress | null): boolean {
    if (own === null || this.textFocused()) return false;
    // A map selection dragged over Look's view takes its own keys (`f` forbid) before Look's centre and follow.
    const contexts = this.keyContexts();
    const ordered = this.ui.panel === 'look' && this.selection !== null ? ['selection' as const, ...contexts.filter((c) => c !== 'selection')] : contexts;
    const claimed = ordered.find((context) => context !== 'panel' && this.keymap.claims([context], press) && !(context === 'look_panel' && !this.lookViewOwns(press)));
    if (claimed === undefined) return false;
    if (claimed === 'selection') {
      if (this.selection !== null) this.selectionKey(own);
      return true;
    }
    if (!this.ui.sidebar) return false;
    this.ownPanelKey(this.ui.panel, own);
    // The first time a panel's letter acts where it also opens a panel, a hint says how to switch.
    if (!press.shift && this.panelLetters().has(press.key.toLowerCase())) this.hints.show('hint_panel_letters', this.host.readers.calendar.tick, this.hintsOn);
    return true;
  }

  /**
   * Whether Look's binding of `press` acts in what Look shows (24 § Inspection): centre and follow in a
   * creature's or an item's view, pasture in a tame grazer's, bury in the view of a stranger's remains, put back in a barrow's good's and the bearer in an artifact's; its other keys always. Where one does not
   * act, its letter keeps its other meaning (a panel letter: `p` Population in a dwarf's view).
   */
  private lookViewOwns(press: KeyPress): boolean {
    if (!lookViewLetter(this.keymap, press)) return true;
    const id = this.keymap.resolve('look_panel', press)?.id;
    if (id === 'bury') return this.lookRemains() !== 0 || this.lookGraveGood() !== 0 || this.lookInGrave() !== 0 || this.lookSlab() !== 0 || this.lookArtifact() !== 0 || fetchKey(this.host.readers, this.lookBody()) !== null;
    if (id !== 'pasture') return this.lookAt.kind !== 'tile';
    return this.lookAt.kind === 'creature' && this.lookGone() === null && pastureGrazer(this.host.readers, this.lookAt.id);
  }

  /** The open panel's own keys, read as their defaults (`own`), after the panel letters and before the map's. */
  private ownPanelKey(panel: string | null, own: KeyPress): boolean {
    if (this.ui.sidebar && panel !== null && this.panelKey(panel, own)) return true;
    // A building's or a zone's panel opened from Look: `Backspace` returns to Look's view.
    if (own.key === 'Backspace' && !own.ctrl && !own.alt && !own.meta && this.returnToLook()) return true;
    if (panel === 'designate' && this.ui.sidebar) {
      const letter = acceleratorOf(own, this.keymap.shiftLetters(['designate_panel']));
      if (letter === 'p') {
        this.reprioritize();
        return true;
      }
      if (letter !== '' && this.tool.choose(letter)) return true;
    }
    if (panel === 'look' && this.ui.sidebar && !this.toolActive && !own.ctrl && !own.alt && !own.meta && this.lookKey(own)) return true;
    if (panel === 'log' && this.ui.sidebar && /^[1-3]$/.test(own.key) && !own.ctrl && !this.tool.active) {
      const n = Number(own.key) - 1;
      if (this.logFilter !== n) {
        this.logFilter = n as LogFilter;
        this.logView.reset();
      }
      return true;
    }
    return false;
  }

  /**
   * Look's own keys (24 § Inspection): in the tile list `1`–`9` open the numbered rows and `Enter`
   * the first row, what a click would open; in a creature's view `[h]` lists the tile it stands on;
   * `Backspace` returns to the view before.
   */
  private lookKey(own: KeyPress): boolean {
    if (own.key === 'Backspace') {
      if (this.lookBackStep()) return true;
      // The first view opened from the log goes back to the log, as it was (T-679).
      if (!this.lookFromLog) return false;
      this.openPanel('log');
      return true;
    }
    if (this.lookAt.kind !== 'tile') {
      // A view's names are links: `Tab` and `Shift+Tab` move through those in view (`keyOwn`), `Enter` opens the focused one.
      if (own.key === 'Enter') {
        const link = this.lookView.focused();
        if (link === undefined) return false;
        this.openTarget(link);
        return true;
      }
      const letter = acceleratorOf(own);
      if (letter === 'c') return this.lookCentre();
      if (letter === 'f') return this.lookFollowToggle();
      if (letter === 'p') return this.lookPastureToggle();
      if (letter === 'b' && this.lookBury()) return true;
      return letter === 'h' && this.lookHere();
    }
    const tile = this.cursorTile();
    if (tile === null) return false;
    if (own.key === 'Enter') {
      const first = this.firstTargets(tile)[0];
      if (first === undefined) return false;
      this.openTarget(first);
      return true;
    }
    if (!/^[1-9]$/.test(own.key)) return false;
    const target = this.lookTargets()[Number(own.key) - 1];
    if (target !== undefined) this.openTarget(target);
    return true;
  }

  /** A text field of the open panel has the keyboard: letters are text, not hotkeys. */
  private textFocused(): boolean {
    if (!this.ui.sidebar) return false;
    return (this.ui.panel === 'jobs' && this.jobs.filter.focused) || (this.ui.panel === 'stocks' && this.stocks.filter.focused) || (this.ui.panel === 'zones' && this.zones.filter.focused) || (this.ui.panel === 'log' && this.logView.filter.focused) || (this.ui.panel === 'civilizations' && this.civilizations.choosingRequest && this.civilizations.filter.focused) || (this.ui.panel === 'units' && this.units.editing) || (this.ui.panel === 'animals' && this.animals.name.focused);
  }

  /**
   * A panel hotkey (`ui-keymap-and-screens.md` § Fortress panels): open the panel, or close it
   * when it is the open one. A letter with `Shift` is never a panel hotkey.
   */
  private panelHotkey(press: KeyPress): boolean {
    if (press.alt || press.meta) return false;
    const letter = /^[a-zA-Z]$/.test(press.key);
    const binding = this.keymap.of('fortress_panel').find((b) => b.spec.key === press.key && b.spec.ctrl === press.ctrl &&
      (b.spec.shift === press.shift || (!letter && !b.spec.shift)));
    const panels = this.panels();
    const opened = (binding === undefined ? undefined : panels.find((p) => p.id === binding.id))
      ?? (!press.ctrl && !press.shift ? panels.find((p) => p.hotkey === press.key) : undefined);
    if (opened === undefined) return false;
    // `z` over a zone's settings goes back to the menu of kinds to make (T-680); over the menu it closes Zones.
    if (opened.id === 'zones' && this.ui.panel === 'zones' && this.ui.sidebar && this.zones.inspects(this.host)) {
      this.zones.menu();
      return true;
    }
    if (this.ui.panel === opened.id && this.ui.sidebar) {
      if (opened.id === 'look') this.ui.cursor = null;
      const wasArmed = (opened.id === 'designate' && this.tool.active)
        || (opened.id === 'build' && this.build.active)
        || (opened.id === 'zones' && this.zones.active);
      this.openPanel(null);
      if (wasArmed) {
        // The caption names the default letter; the status row shows the key it has now.
        this.notice(this.strings.get('ui.status.panel_closed', { panel: opened.title, key: defaultHotkey(opened) }));
      }
    } else if (opened.id === 'look') this.look(this.hoverPoint() ?? this.centerPoint());
    else {
      // `[l]` over the Units list opens Labors on the dwarf under the Units cursor, at its first column.
      const fromUnits = opened.id === 'labors' && this.ui.panel === 'units' && this.units.tab === 0 && this.ui.sidebar ? this.units.selectedId(this.ctx) : 0;
      this.openPanel(opened.id);
      this.toSquadToCall();
      if (opened.id === 'labors') {
        this.labors.firstColumn = 0;
        if (fromUnits !== 0) this.labors.selectedRow = Math.max(0, dwarvesOf(this.ctx).indexOf(fromUnits));
      }
      // `[o]` shows every order again after a workshop's own list.
      if (opened.id === 'orders') { this.orders.workshopId = 0; this.orders.list.selected = 0; this.orders.picker.open = false; this.orders.materialOpen = false; this.ordersBack = null; }
      // `[d] designate` (the status strip, `hint_dig`): the panel opens with Dig chosen (D-241); `d` again chooses Dig (D-253).
      if (opened.id === 'designate' && !this.tool.active) this.tool.choose('d');
    }
    return true;
  }

  /**
   * The keys of the open panel (24 § Panels: "arrows move the selection, `Enter` activates … letters
   * in `[brackets]` are accelerators"). An open list panel takes `↑`/`↓` (and the labor grid
   * `←`/`→`) before the map does (D-077).
   */
  private panelKey(panel: string, press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const ctx = this.ctx;
    const k = press.key;
    const up = k === 'ArrowUp' || k === '↑';
    const down = k === 'ArrowDown' || k === '↓';
    const left = k === 'ArrowLeft' || k === '←';
    const right = k === 'ArrowRight' || k === '→';
    // An accelerator: the bare letter, or with `Shift`; the few kept on `Shift` only with it (D-253).
    const letter = acceleratorOf(press, ctx.shiftLetters);
    const submit = (cmds: readonly Command[] | Command | null): boolean => {
      if (cmds === null) return true;
      // While paused each command is refused as it is given: the refusals of one press are told together (`onEvents`).
      this.refusedInPress = new Set();
      for (const c of Array.isArray(cmds) ? cmds : [cmds]) this.host.submit(c as Command);
      this.refusedInPress = null;
      return true;
    };
      switch (panel) {
        case 'population':
          if (k === '+' || k === '-') {
            changePopulationCap(ctx, k === '+' ? POPULATION_CAP_STEP : -POPULATION_CAP_STEP);
            return true;
          }
          return false;
      case 'look':
        // A tame grazer's pasture picker takes its arrows, `Enter` and `Backspace` first.
        if (this.lookAt.kind === 'creature' && this.lookPasture.showing(this.host.readers, this.lookAt.id) && !press.shift && this.lookPasture.key(ctx, press, submit)) return true;
        // An artifact's bearer picker does the same.
        if (this.lookAt.kind === 'item' && this.lookBearer.showing(this.host.readers, this.lookAt.id) && !press.shift && this.lookBearer.key(ctx, press, submit)) return true;
        // So does the choice of a slab's name.
        if (this.lookAt.kind === 'item' && this.lookSlabName.showing(ctx, this.lookAt.id) && !press.shift && this.lookSlabName.key(ctx, press)) return true;
        // 24 § Inspection: the view scrolls a page; the arrows stay the map's.
        if (k === 'PageUp' || k === 'PageDown') { this.lookView.page(k === 'PageUp' ? -1 : 1); return true; }
        return false;
      case 'help':
        if (k === '1' || k === '2' || k === '3' || k === '4') { this.help.setTab((Number(k) - 1) as HelpTab); return true; }
        if (!press.shift && (up || down)) { this.help.move(up ? -1 : 1); return true; }
        if (k === 'PageUp' || k === 'PageDown') { this.help.page(k === 'PageUp' ? -1 : 1); return true; }
        return false;
      case 'debug': {
        const debug = this.host.debug;
        if (!press.shift && (up || down)) { this.debugPanel.move(up ? -1 : 1); return true; }
        if (k === 'PageUp' || k === 'PageDown') { this.debugPanel.move(k === 'PageUp' ? -HELP_PAGE_ROWS : HELP_PAGE_ROWS); return true; }
        if (debug === undefined) return false;
        if (letter === 'd') { debug.dumpSave(); return true; }
        if (letter === 'r') { debug.replaySeasonLog(); return true; }
        if (letter === 'h') { debug.hashWorld(); return true; }
        return false;
      }
      case 'overlays':
        if (!press.shift && (up || down)) {
          this.overlayMenu.move(up ? -1 : 1);
          return true;
        }
        if (k === 'Enter') {
          OverlayMenu.toggle(this.ui.overlays, (OVERLAY_ROWS[this.overlayMenu.selected] as { id: string }).id);
          return true;
        }
        return false;
      case 'build':
        // A category's list: ↑↓ move the highlight, Enter picks it as the tool; once picked the arrows move the cursor.
        if (!press.shift && (up || down) && this.build.listing && !this.build.active) {
          this.build.move(up ? -1 : 1, ctx);
          return true;
        }
        if ((k === 'PageUp' || k === 'PageDown') && this.build.listing && !this.build.active) {
          this.build.move((k === 'PageUp' ? -1 : 1) * this.build.page, ctx);
          return true;
        }
        if (k === 'Enter' && !press.shift && this.build.listing && !this.build.active) return this.build.arm(ctx);
        if (k === 'Backspace' && this.build.active) return this.build.disarm();
        return letter !== '' && letter !== 'r' && letter !== 'x' && this.build.choose(letter);
        case 'zones':
          if (this.zones.stockpile.linkingFor !== 0 && k === 'Enter') {
            const tile = this.tileOf(this.actionPoint());
            if (tile !== null) this.zones.stockpile.pickSource(ctx, tile);
            return true;
          }
          if (k === 'Delete' && !this.zones.planning && (!this.zones.active || this.zones.resizing) && ctx.readers.has('14') && ctx.readers.of<BuildingsReader>('14').zone(this.zones.selected) !== undefined) {
            this.removeZone(this.zones.selected); return true;
          }
          if (this.zones.planning) {
            if (this.zones.rooms.key(ctx, press)) return true;
            if (letter === 'y') { this.zones.menu(); return true; }
            if (letter === 'r') { this.repeatRoom(); return true; }
            if (letter === 'x') { this.takeBackRoom(); return true; }
            if (letter === 'o') { if (!this.orderRoomPiece()) this.openPanel('orders'); return true; }
            return false;
          }
          if (this.zones.editorKey(ctx, press)) return true;
          if (this.zones.farmKey(ctx, press)) return true;
          if (this.zones.inspects(ctx)) {
            // A zone's settings scroll a page while some are out of view.
            if ((k === 'PageUp' || k === 'PageDown') && scrollKey(this.zones.settingsView, press)) return true;
            // While a resize waits for its box the zone's keys still stand there, and work as a click on them does.
            const drawing = this.zones.active && !this.zones.resizing;
            if (letter === 'x' && !drawing && ctx.readers.of<BuildingsReader>('14').zone(this.zones.selected)?.type !== 'stockpile') {
              this.removeZone(this.zones.selected);
              return true;
            }
            if (letter === 'r' && !drawing && ctx.readers.of<BuildingsReader>('14').zone(this.zones.selected)?.type === ROOM_ZONE) {
              this.repeatRoom();
              return true;
            }
            if (letter === 'e' && !this.zones.active) {
              this.zones.resizing = true;
              return true;
            }
            // T-1345: `[m]` on a pasture moves every tame grazer to it.
            if (letter === 'm' && !drawing && ctx.readers.of<BuildingsReader>('14').zone(this.zones.selected)?.type === 'pasture') {
              moveAllGrazers(ctx, this.zones.selected);
              return true;
            }
            return false;
          }
          // The menu (T-680): `Enter` opens the zone `Tab` chose, else the zone at the map cursor; a letter chooses a kind to make.
          if (k === '/' && !this.zones.active) { this.zones.filter.focused = true; return true; }
          if (k === 'Enter' && !this.zones.active) {
            const focused = this.zones.focused(ctx);
            if (focused !== 0) { this.openListedZone(focused); return true; }
            const tile = this.tileOf(this.actionPoint());
            if (tile === null || !this.zones.select(ctx, tile)) this.notice(zoneEditorMessage(ctx, 'no_zone'));
            return true;
          }
          return letter !== '' && this.zones.choose(letter);
      case 'stocks':
        if (!this.stocks.depotSelection && (k === '1' || k === '2') && artifactCount(ctx).any) { this.stocks.artifacts.setTab(k === '1' ? 0 : 1); return true; }
        if (!this.stocks.depotSelection && this.stocks.artifacts.shown(ctx)) {
          if (!press.shift && (up || down)) this.stocks.artifacts.move(up ? -1 : 1, ctx);
          else if (k === 'Enter') this.stocks.artifacts.look(ctx);
          else if (letter === 'c') this.stocks.artifacts.center(ctx);
          else return false;
          return true;
        }
        if (k === '/') { this.stocks.filter.focused = true; return true; }
        if (this.stocks.depotSelection) {
          if (!press.shift && (up || down)) { this.stocks.move(up ? -1 : 1, ctx); return true; }
          if (k === 'Enter' || k === 'Space' || k === ' ') { this.stocks.toggleDepot(ctx); return true; }
          if (letter === 't') { this.stocks.confirmDepot(ctx); return true; }
          return false;
        }
        if (!press.shift && (up || down)) {
          this.stocks.move(up ? -1 : 1, ctx);
          return true;
        }
        if (k === 'Enter') {
          this.stocks.expand(ctx);
          return true;
        }
        if (letter === 'f') { this.stocks.flag(ctx, 'ForbidItem'); return true; }
        if (letter === 'd') { this.stocks.flag(ctx, 'DumpItem'); return true; }
        if (letter === 'm') { this.stocks.flag(ctx, 'MeltItem'); return true; }
        if (letter === 't') { this.moveGoods(); return true; }
        return false;
      case 'civilizations':
        return this.civilizations.key(ctx, press, () => this.openTrade());
      case 'depot':
        if (!press.shift && (up || down)) { this.depot.move(up ? -1 : 1, ctx); return true; }
        if (letter === 'm') { this.moveGoods(); return true; }
        if (letter === 'r') { this.depot.remove(ctx); return true; }
        if (/^[1-9]$/.test(k)) { this.depot.send(ctx, Number(k) - 1); return true; }
        if (letter === 't') { this.openTrade(); return true; }
        return false;
      case 'units': {
        if (this.units.editing) return this.unitsFilterKey(press);
        // An idea opened from a dwarf's view in Look: back to that view.
        if (k === 'Backspace' && this.units.choice === null && this.returnToLook()) return true;
        // U-06: marks, titles, rename, squads, sleep hour, and the open chooser's keys.
        if (this.units.key(ctx, press)) return true;
        if (letter === 'p' && this.units.tab === 0 && this.placeWish()) return true;
        if (letter === 'o' && this.units.tab === 0 && this.orderWish()) return true;
        if (k === '/') {
          this.units.editing = true;
          return true;
        }
        if (!press.shift && (up || down)) {
          this.units.move(up ? -1 : 1, ctx);
          return true;
        }
        const id = this.units.selectedId(ctx);
        const at = id === 0 ? -1 : placeOf(this.host.readers, id);
        if (k === 'Enter' && at >= 0) {
          this.inspectCreature(id);
          return true;
        }
        if (letter === 'c' && at >= 0) {
          ctx.focusOn(at, true);
          return true;
        }
        return false;
      }
      case 'jobs': {
        if (k === '/') { this.jobs.filter.focused = true; return true; }
        if (letter === 'l') { this.jobs.cycleLabor(ctx); return true; }
        if (letter === 's') { this.jobs.cycleState(); return true; }
        if (letter === 'g') return this.jobs.goBeyond(ctx);
        if (this.jobs.focusWaiting) {
          if (!press.shift && (up || down)) { this.jobs.moveWaiting(up ? -1 : 1, this.waitingOrders()); return true; }
          if (k === 'Enter') return this.jobs.openWaiting(this.waitingOrders());
        }
        if (!press.shift && (up || down)) {
          this.jobs.move(up ? -1 : 1, ctx);
          return true;
        }
        if ((letter === 'p' || letter === 'x') && this.jobs.onFold(ctx)) {
          this.notice(this.strings.get(this.jobs.asideListed ? 'ui.jobs.aside_pick' : 'ui.jobs.aside_list'));
          return true;
        }
        if (letter === 'p') {
          const cmds = this.jobs.priority(ctx, press.shift);
          // 11 § Concepts: 1 is the most urgent; the steps stop at either end of the scale.
          if (cmds !== null && cmds.length === 0) this.notice(this.strings.get(press.shift ? 'ui.jobs.priority_last' : 'ui.jobs.priority_first'));
          return submit(cmds);
        }
        if (letter === 'x') return submit(this.jobs.cancel(ctx));
        if (letter === 'w' && !press.shift) {
          const beds = this.jobs.otherBeds(ctx);
          if (beds !== null) { this.notice(beds.done); return submit([beds.command]); }
          const cmds = this.jobs.useKept(ctx);
          if (cmds !== null) this.notice(this.strings.get(cmds[0]?.['on'] === true ? 'ui.orders.kept_taken' : 'ui.orders.kept_left'));
          return submit(cmds);
        }
        if (k === 'Enter' && this.jobs.toggleAside(ctx)) return true;
        const j = this.jobs.selected(ctx);
        if (k === 'Enter' && j !== undefined) {
          // A blocked batch opens to its rows (`panels.md` § Jobs); the view goes to its first job.
          this.jobs.openBatch(ctx);
          const t = this.jobs.tileOf(ctx, j);
          if (t !== null) this.focusOn(t);
          return true;
        }
        return false;
      }
      case 'orders':
        // `Delete` removes the selected order like `x`, unless a map selection is waiting for it.
        if (k === 'Delete' && this.selection === null && !this.orders.picker.open && !this.orders.materialOpen) { this.orders.remove(ctx); return true; }
        return this.orders.key(ctx, press);
      case 'workshop':
        return this.orders.workshopKey(ctx, this.workshopId, press, () => this.deconstruct(this.workshopId));
      case 'building':
        return this.building.key(ctx, press, (id) => this.deconstruct(id));
      case 'animals': {
        if (this.animals.capEditor !== null) return false;
        if (this.animals.name.focused) {
          if (k === 'Enter') return submit(this.animals.finishName());
          return editText(this.animals.name, press);
        }
        if (this.animals.trainChoice !== null) {
          if (up || down) {
            this.animals.trainChoice.selected = this.animals.trainChoice.selected === 0 ? 1 : 0;
            return true;
          }
          if (k === 'Enter') return submit(press.shift === true ? this.animals.finishTrainAll(ctx) : this.animals.finishTrain(ctx));
          if (k === 'Backspace' || k === 'Esc' || k === 'Escape') {
            this.animals.trainChoice = null;
            return true;
          }
          return false;
        }
        // `[p]`'s pasture picker takes its arrows, `Enter`, `Backspace` and `Esc` first (T-1345).
        if (this.animals.tab === 0 && this.animals.pastureKey(ctx, press, submit)) return true;
        if (this.animals.tab === 0 && this.animals.ownerChoice.key(ctx, press, submit)) return true;
        if (k === '1' || k === '2' || k === '3') { this.animals.trainChoice = null; this.animals.pastureChoice.close(); this.animals.ownerChoice.close(); this.animals.follow = 0; this.animals.tab = k === '1' ? 0 : k === '2' ? 1 : 2; this.animals.list.selected = 0; return true; }
        if (!press.shift && (up || down)) { this.animals.move(up ? -1 : 1, ctx); return true; }
        if (this.animals.tab === 0) {
          if (letter === 'p') { this.animals.startPasture(ctx); return true; }
          if (letter === 's') { this.animals.slaughterAsk(ctx); return true; }
          if (letter === 'c') { this.animals.startCap(ctx); return true; }
          if (letter === 'a') { this.animals.startOwner(ctx); return true; }
          if (letter === 'n') { this.animals.startName(ctx); return true; }
          if (letter === 't') { this.animals.startTrain(ctx); return true; }
          if (letter === 'd') { this.animals.sell(ctx); return true; }
        } else {
          if (letter === 'h' && this.animals.tab === 1) return submit(this.animals.hunt(ctx));
          // `panels.md` § Animals: `Enter` on a Wild row goes to its animal, on a Bestiary row to the nearest one in sight.
          if (k === 'Enter') { this.animals.goTo(ctx); return true; }
        }
        return false;
      }
      case 'log': {
        if (k === '/') { this.logView.filter.focused = true; return true; }
        // Entries, not rows: an entry wraps over as many rows as it needs.
        if (!press.shift && (up || down)) { this.logView.move(up ? -1 : 1); return true; }
        if (k === 'PageUp' || k === 'PageDown') { this.logView.page(k === 'PageUp' ? -1 : 1); return true; }
        // T-679: `Enter` goes to the entry's place, `[v]` opens what it names.
        if (k === 'Enter') {
          const line = this.logView.line;
          if (line !== null) this.goToLine(line);
          return true;
        }
        if (letter === 'v') {
          const line = this.logView.line;
          if (line !== null) this.viewLogSubject(line);
          return true;
        }
        return false;
      }
      case 'mood': {
        if (!press.shift && (up || down)) { this.mood.move(up ? -1 : 1, ctx); return true; }
        if (letter === 's') { this.mood.toggleSort(ctx); return true; }
        // `Enter` on a summary row lists who holds the thought; on a dwarf, inspects it.
        if (k === 'Enter') {
          const id = this.mood.enter(ctx);
          if (id !== 0) this.inspectCreature(id);
          return true;
        }
        if (k === 'Backspace') return this.mood.showAll(ctx);
        return false;
      }
      case 'labors':
        if (!press.shift && (up || down)) {
          this.labors.move(up ? -1 : 1, ctx);
          return true;
        }
        if (!press.shift && (left || right)) {
          this.labors.scroll(left ? -1 : 1);
          return true;
        }
        if (letter === 'a') return submit(this.labors.toggleRow(ctx));
        // U-06: the labor manager, with the cursor on the selected dwarf.
        if (k === 'Enter') {
          ctx.laborManager?.({ focus: this.labors.selected(ctx) });
          return true;
        }
        return false;
      case 'military':
        return this.military.key(ctx, press, this.host);
      case 'sorties':
        return this.sorties.key(ctx, press);
      case 'threats':
        return this.threats.key(ctx, press);
      default:
        return false;
    }
  }

  // ---------- mouse ----------

  /**
   * A click, or `Enter` at the cursor, where a panel is waiting for a tile or a creature: a station, a patrol point, a kill
   * or follow order, a stockpile link or a building link. Returns whether it took the gesture.
   */
  private pickAt(at: TilePoint, byKey: boolean): boolean {
    if (this.military.settingStation || this.military.settingPatrol || this.military.settingKill || this.military.settingFollow) {
      this.pickRefused = false;
      const tile = this.tileOf(at);
      if (tile === null) return true;
      if (this.military.settingStation || this.military.settingPatrol) {
        const ok = this.military.settingStation ? this.military.setStation(this.ctx, tile, this.host) : this.military.setPatrol(this.ctx, tile, this.host);
        if (!ok) {
          // A tile the squad cannot stand on: say so and keep the pick armed; the prompt returns when the pointer moves.
          this.notice(this.strings.get('ui.military.cannot_stand'));
          this.pickRefused = true;
          return true;
        }
      } else if (this.military.setOrderTarget(this.ctx, tile, this.host)) this.military.cancel();
      else this.notice(this.strings.get(byKey ? (this.military.settingKill ? 'ui.status.no_creature' : 'ui.status.no_dwarf') : (this.military.settingKill ? 'ui.status.click_creature' : 'ui.status.click_dwarf')));
      if (!this.military.settingKill && !this.military.settingFollow) this.military.cancel();
      return true;
    }
    if (this.ui.panel === 'zones' && this.ui.sidebar && this.zones.stockpile.linkingFor !== 0) {
      const tile = this.tileOf(at);
      if (tile !== null) this.zones.stockpile.pickSource(this.ctx, tile);
      return true;
    }
    if (this.ui.panel === 'building' && this.ui.sidebar && this.building.linking) {
      // U-05: the link target is picked on the map.
      const tile = this.tileOf(at);
      if (tile !== null) this.building.pickAt(this.ctx, tile);
      return true;
    }
    return false;
  }

  pointerDown(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row, px: p.px, py: p.py };
    this.offers = [];
    this.pressPan = null;
    this.pressOpen = null;
    this.pressSelect = null;
    // Graphics mode: a card of the feed over the map takes the press and goes to its line's focus.
    if (p.button === 0 && this.banner.click(p.col, p.row)) return;
    if (p.button === 0 && this.pressCap(p)) return;
    if (p.button === 0 && this.feed.click(p.col, p.row, (line) => this.focusFeedLine(line))) return;
    // Graphics mode: a press on the minimap or the level gauge is theirs; it centres or steps the level as the keys do.
    if (this.minimap.click(p, this.minimapActions())) return;
    const at = this.mapPointOf(p);
    if (at !== null && (this.toolActive || this.picking())) this.ui.cursor = { x: at.x, y: at.y };
    if (at === null) {
      const sr = this.speedRegion;
      if (p.button === 2 && sr !== null && p.row === sr.row && p.col >= sr.col && p.col < sr.col + sr.cols) {
        this.cycleSpeed();
        return;
      }
      this.clickShift = p.shift;
      clickHit(this.last, p);
      this.clickShift = false;
      // A press on a list's scrollbar starts a drag of that list (T-310).
      this.scrollDrag = p.button === 0 ? this.last?.scrollbarAt(p.col, p.row) ?? null : null;
      // § Mouse: "Double-click a unit or job row: center the map on it".
      if ((p.clicks ?? 1) >= 2) this.centerOnPanelRow();
      return;
    }
    // A middle press pans, and so does a left one with `Space` held, which then does not pause.
    if (p.button === 1 || (p.button === 0 && p.space === true)) {
      this.middle = { col: p.col, row: p.row, px: p.px, py: p.py, ...(p.button === 0 ? { left: true } : {}) };
      if (this.spacePause !== null && p.button === 0) this.spacePause.dragged = true;
      return;
    }
    if (p.button === 2) {
      // "Right click: cancels the current tool; with no tool, opens the inspection panel".
      if (this.erasing) this.disarmErase();
      else if (this.military.settingStation || this.military.settingPatrol || this.military.settingKill || this.military.settingFollow) this.military.cancel();
      else if (this.ui.panel === 'zones' && this.zones.stockpile.linkingFor !== 0) this.zones.stockpile.cancel();
      else if (this.ui.panel === 'building' && this.building.linking) this.building.cancel();
      else if (this.build.listing) this.build.cancel();
      else if (this.zones.chosen) this.zones.cancel();
      else if (this.tool.active) this.tool.cancel();
      else {
        this.look(at);
        this.noteClickedOpen(at);
      }
      return;
    }
    if (p.button !== 0) return;
    // 24 § Playground: with the erase tool armed a left press starts its box, in either display mode.
    if (this.erasing) {
      this.eraseFrom = at;
      this.selection = { a: at, b: at };
      return;
    }
    if (this.pickAt(this.orderPoint(p, at), false)) return;
    if (this.ui.panel === 'build' && this.build.listing && !this.build.active) {
      // A list is open and nothing is picked: the map places nothing.
      this.notice(this.buildChooseLine());
      return;
    }
    if (this.build.active) {
      if (this.build.anchor !== null) {
        // The corner was marked with `Shift+Enter`: the click is the other corner.
        this.placeMany(this.build.anchor, at);
      } else if (this.build.multi(this.ctx)) {
        // D-U6: a drag places one per valid tile; the click is a drag that stays on its tile.
        this.build.anchor = at;
        this.build.end = at;
        this.dragging = true;
        this.clearNotice();
      // 24 § Input model: a workshop is wanted once, so a click that placed one lets go of it, and a `Shift`+click keeps it.
      } else this.place(at, false, !p.shift && this.build.current(this.ctx)?.category === 'workshop');
      return;
    }
    if (this.zones.chosen) {
      // A zone is drawn as a dig box is: a drag, or two clicks (24 § Input model). The second click
      // sets the opposite corner and draws the zone.
      if (this.zones.anchor !== null) {
        this.commitZone(this.zones.anchor, { x: at.x, y: at.y, z: this.zones.anchor.z });
        return;
      }
      // An idle zone tool starts the next rectangle at a press on the map (`panels.md` § Zones).
      this.zones.wake();
      this.zones.anchor = at;
      this.zones.end = at;
      this.dragging = true;
      this.clearNotice();
      return;
    }
    if (this.ui.panel === 'zones' && this.ui.sidebar) {
      const tile = this.tileOf(at);
      if (tile !== null && !this.zones.byClick && this.zones.select(this.ctx, tile)) return;
    }
    // The second click sets the opposite corner and designates the box.
    if (this.tool.active && this.tool.anchor !== null) {
      this.commit(this.tool.anchor, at);
      return;
    }
    if (this.tool.active) {
      this.tool.anchor = at;
      this.tool.end = at;
      this.dragging = true;
      this.clearNotice();
      return;
    }
    // D-255: in graphics mode a left drag with no tool pans, and `Shift` + drag selects as in glyph
    // mode; the press is the click ladder's click when it is released where it was pressed.
    if (this.mapView().mode === 'graphics' && !p.shift && p.px !== undefined && p.py !== undefined) {
      this.pressPan = { at: this.clickPoint(p, at), px: p.px, py: p.py, lastX: p.px, lastY: p.py, moved: false };
      return;
    }
    // A `Shift` press there opens nothing yet: the drag selects, and a press released having selected
    // nothing is the click ladder's click (24 § Input model).
    if (this.mapView().mode === 'graphics' && p.shift) {
      this.selection = null;
      this.selecting = at;
      this.pressSelect = this.clickPoint(p, at);
      return;
    }
    this.selection = null;
    this.clickLook(this.clickPoint(p, at), true);
  }

  pointerMove(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row, px: p.px, py: p.py };
    // Graphics mode: a press held from the minimap's picture sweeps the view with the pointer.
    if (this.minimap.drag(p, this.minimapActions())) return;
    // While the button is held on a scrollbar the list follows the pointer's row and the map is left alone.
    if (this.scrollDrag !== null) { this.scrollDrag.set(p.row); return; }
    this.dropPickRefusal();
    const at = this.mapPointOf(p);
    this.hover = this.hoverOf(p, at);
    if (at !== null && (this.toolActive || this.picking())) this.ui.cursor = { x: at.x, y: at.y };
    if (at === null) this.build.clearPlacement();
    else this.build.placementAt(this.ctx, at);
    if (this.middle !== null) {
      // Middle drag pans: the map follows the pointer, and follow ends.
      this.lookFollow = false;
      const m = this.middle;
      const view = this.mapView();
      if (view.mode === 'graphics' && m.px !== undefined && m.py !== undefined && p.px !== undefined && p.py !== undefined) view.panPx(p.px - m.px, p.py - m.py);
      else this.host.pan(m.col - p.col, m.row - p.row);
      this.middle = { col: p.col, row: p.row, px: p.px, py: p.py, ...(m.left === true ? { left: true } : {}) };
      return;
    }
    const press = this.pressPan;
    if (press !== null && p.px !== undefined && p.py !== undefined) {
      // A graphics left drag with no tool: past `MAP_DRAG_PX` the ground under the pointer follows it.
      if (!press.moved && Math.abs(p.px - press.px) + Math.abs(p.py - press.py) >= MAP_DRAG_PX) press.moved = true;
      if (press.moved) {
        this.lookFollow = false;
        this.mapView().panPx(p.px - press.lastX, p.py - press.lastY);
        press.lastX = p.px;
        press.lastY = p.py;
      }
      return;
    }
    if (this.settings.edgeScrolling && at !== null && !this.dragging) {
      const map = underStockBar(this.host.layout().map);
      const dx = p.col === map.col ? -1 : p.col === map.col + map.cols - 1 ? 1 : 0;
      const dy = p.row === map.row ? -1 : p.row === map.row + map.rows - 1 ? 1 : 0;
      if (dx || dy) {
        this.lookFollow = false;
        this.host.pan(dx, dy);
      }
    }
    if (this.dragging && at !== null && this.build.anchor !== null) this.build.end = { x: at.x, y: at.y, z: this.build.anchor.z };
    else if (this.dragging && at !== null && this.zones.anchor !== null) this.zones.end = { x: at.x, y: at.y, z: this.zones.anchor.z };
    else if (this.dragging && at !== null && this.tool.anchor !== null) this.tool.end = { x: at.x, y: at.y, z: this.tool.anchor.z };
    else if (this.eraseFrom !== null && at !== null) this.selection = { a: this.eraseFrom, b: { x: at.x, y: at.y, z: this.eraseFrom.z } };
    else if (this.selecting !== null && at !== null && (at.x !== this.selecting.x || at.y !== this.selecting.y)) {
      this.selection = { a: this.selecting, b: { x: at.x, y: at.y, z: this.selecting.z } };
    }
  }

  pointerUp(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row, px: p.px, py: p.py };
    if (p.button === 0 && this.minimap.release()) return;
    if (this.scrollDrag !== null) { this.scrollDrag = null; return; }
    if (p.button === 1 || (p.button === 0 && this.middle?.left === true)) {
      this.middle = null;
      return;
    }
    // The erase tool's box is erased on the release, as `Delete` erases a selection; the tool stays armed.
    if (this.eraseFrom !== null && p.button === 0) {
      this.eraseFrom = null;
      if (this.selection !== null) this.selectionKey({ key: 'Delete', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
      this.selection = null;
      return;
    }
    const press = this.pressPan;
    if (press !== null && p.button === 0) {
      this.pressPan = null;
      if (!press.moved) {
        this.selection = null;
        this.clickLook(press.at);
      }
      this.selecting = null;
      return;
    }
    const select = this.pressSelect;
    if (select !== null && p.button === 0) {
      this.pressSelect = null;
      if (this.selection === null) this.clickLook(select);
      this.selecting = null;
      return;
    }
    const opened = this.pressOpen;
    this.pressOpen = null;
    if (opened !== null && this.selection === null) this.noteClickedOpen(opened);
    this.selecting = null;
    if (!this.dragging) return;
    this.dragging = false;
    if (this.build.anchor !== null) {
      const from = this.build.anchor;
      const up = this.mapPointOf(p);
      this.placeMany(from, up ?? this.build.end ?? from);
      return;
    }
    if (this.zones.anchor !== null) {
      const za = this.zones.anchor;
      const zat = this.mapPointOf(p);
      const zb = zat === null ? this.zones.end : { x: zat.x, y: zat.y, z: za.z };
      // A click that stays on its tile is the first corner: the rectangle follows the cursor until the
      // second click (a second click on the same tile makes a zone of that one tile).
      if (zb !== null && zb.x === za.x && zb.y === za.y) {
        this.zones.end = null;
        return;
      }
      if (zb !== null) this.commitZone(za, zb);
      return;
    }
    const a = this.tool.anchor;
    const at = this.mapPointOf(p);
    const b = at === null ? this.tool.end : { x: at.x, y: at.y, z: a?.z ?? this.ui.z };
    if (a === null || b === null) return;
    // A click that stays on its tile is the first corner: the box follows the cursor until the
    // second click. A drag to another tile is the box on this level at once.
    if (a.x === b.x && a.y === b.y) {
      this.tool.end = null;
      return;
    }
    this.commit(a, b);
  }

  wheel(w: CellWheel): void {
    if (w.ctrl) {
      this.host.zoom(w.dy < 0 ? 1 : -1, this.zoomAnchor(w));
      return;
    }
    if (w.shift) {
      this.lookFollow = false;
      this.host.pan(0, w.dy > 0 ? 1 : -1);
      return;
    }
    // Over the sidebar the wheel scrolls the list under the pointer, three rows a notch, and never changes the level.
    const now = this.host.now();
    const side = this.host.layout().sidebar;
    if (side !== null && this.ui.sidebar && w.col >= side.col && w.col < side.col + side.cols && w.row >= side.row && w.row < side.row + side.rows) {
      const panel = this.ui.panel;
      if (panel !== null) this.listWheel = now;
      // Look's arrows move the map cursor or pan: the wheel scrolls its view itself.
      if (panel === 'look') {
        this.lookView.move(w.dy > 0 ? 3 : -3);
        return;
      }
      // Military's squad lines and a zone's settings: over them while they scroll, the wheel scrolls them.
      if (panel === 'military' && this.military.wheelDetail(w.col, w.row, w.dy > 0 ? 3 : -3)) return;
      if (panel === 'zones' && this.zones.wheelSettings(w.col, w.row, w.dy > 0 ? 3 : -3)) return;
      if (panel === 'zones' && this.zones.wheelList(this.ctx, w.col, w.row, w.dy > 0 ? 3 : -3)) return;
      if (panel !== null) for (let k = 0; k < 3; k += 1) this.panelKey(panel, { key: w.dy > 0 ? 'ArrowDown' : 'ArrowUp', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
      return;
    }
    // The turn of the wheel that ran past a list's end is the list's still.
    if (now - this.listWheel < WHEEL_LIST_MS) { this.listWheel = now; return; }
    // The wheel over the map changes the level: up goes down a level by default, and the Wheel up goes
    // setting turns it round (T-673).
    this.lookFollow = false;
    const upGoesUp = this.settings.wheelUp === 'up a level';
    this.host.changeZ((w.dy < 0) === upGoesUp ? 1 : -1);
  }

  /** The tiles a rectangle between two points covers (for the tests and the status bar). */
  tilesBetween(a: TilePoint, b: TilePoint): TileIndex[] {
    return rectTiles(this.host.readers.map, a, b);
  }
}
