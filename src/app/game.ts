/**
 * The game: the screen stack, the view state and the wiring of host, compositor and renderer.
 *
 * Implements `01-architecture/simulation-core.md` § Startup sequence and § The frame loop (through
 * `sim-host.ts`), `02-systems/23-rendering.md` § Viewport and camera (clamping, "Changing `z`
 * keeps `camX, camY`") and the screen stack of `02-systems/24-ui-and-input.md` § Concepts ("a
 * full-window mode on a stack"). The screens outside the fortress are `ui/screens/*`; the app
 * gives them what only it may touch (world generation, the host, the save store) through their
 * host interfaces, because `ui/` may not import `app/`.
 *
 * The fortress's map keys are 24 § Input model: "arrow keys pan by one cell, `Shift` + arrows by
 * ten; `<` and `>` (also `,` and `.`) z-level down and up".
 */

import type { ItemsReader } from '@systems/items';
import type { BuildingsReader } from '@systems/buildings';
import { CanvasSurface, domCanvasFactory, type CanvasFactory, type CanvasLike } from '@platform/canvas';
import { isMac } from '@platform/browser';
import { InputSource, swallowedByDefault, type EventTargetLike, type KeyPress, type PointerAction, type WheelAction } from '@platform/input';
import { prefersReducedMotion } from '@platform/motion';
import {
  FrameLoop,
  browserFrameScheduler,
  browserHidden,
  browserNow,
  type FrameScheduler,
} from '@platform/realtime';
import { contentAhead, contentRegistry } from '@content/loader';
import { formatDate, SEASON_NAMES, seasonOf } from '@core/calendar';
import { CELL_PX_ZOOM_1, FORTRESS_NAME_MAX_CHARS, LOCAL_MAP_Z, WORLD_SIZE_STANDARD, ZOOM_LEVELS } from '@core/constants';
import { Compositor, type ViewState } from '@render/compositor';
import { GlyphAtlas, glyphChars } from '@render/atlas';
import { Palette } from '@render/palette';
import { Renderer } from '@render/renderer';
import type { MapMark } from '@render/map-marks';
import type { DisplayMode, MapView, TilePoint } from '@render/map-view';
import type { ReaderSet } from '@core/readers';
import { clampCam, GlyphMapView } from '@render/map-view-glyph';
import type { IsoMapPainter } from '@render/iso/painter';
import type { AtlasStats, SpriteAtlas } from '@render/sprites/atlas';
import type { IsoMapView } from '@render/iso/map-view-iso';
import { type GraphicalUiPainter, SHIFT_SIGN } from '@ui/graphical/painter';
import { graphicsKit, loadGraphics, type GraphicsKit } from '@app/graphics-slot';
import { inSlices, type Pace, seen } from '@app/slices';
import { PartError, siteRelease, troubleNow, type Trouble } from '@app/parts';
import { ReleaseWatch } from '@app/release';
import type { Front } from '@app/front';
import { FIGHT_REST_MS, FightRunner } from '@app/fight-runner';
import { SortieTrials } from '@app/sortie-record';
import { TaleFightShow } from '@app/tale-fight';
import { TaleMap } from '@app/tale-map';
import { TrialRunner } from '@app/trial-runner';
import { autoZoom, CellBuffer, computeLayout, computeViewport, fitPx, graphicsAutoZoom, leastCanvasPx, type Rect } from '@render/cellbuffer';
import { WorldMapCompositor } from '@render/world-map';
import { FrameDriver, InProcessHost, type NewGameSpec, type Speed } from '@app/sim-host';
import {
  SaveManager,
  autoSaveId,
  writeInto,
  readSaveHeader,
  exportFileName,
  manualSaveId,
  slugify,
  newestManualId,
  newestPlayable,
  errorWords,
  isDamage,
  NEWER_KEY,
  finalSaveId,
  WordedError,
  type Proof,
  type SaveEnd,
  type SaveEntry,
  type SaveHeader,
  type SaveKind,
  type SaveThumbnail,
} from '@app/save-manager';
import { SaveGuard } from '@app/save-guard';
import { autoSaveSlot, snapshotSlot, SNAPSHOTS_KEPT, type Hall } from '@app/save-keeping';
import { SaveProver } from '@app/save-proof';
import { validateImport, type LoadedGame } from '@app/game-save';
import { browserFiles, type FileBridge } from '@platform/files';
import { bytesToBase64 } from '@core/serialize';
import { SIM_TICKS_PER_SECOND, STATUS_ROWS } from '@core/constants';
import { ART_FRAME_MS, ART_HIDDEN_FRAME_MS, BUNDLED_FONT_FAMILY, FLUID_ANIM_MS, LOG_ROWS } from '@render/constants';
import { STUDIES_AT_EMBARK } from '@systems/workshops/constants';
import { ConfirmScreen } from '@ui/screens/confirm';
import { LoadScreen, newestFirst, type SaveListing } from '@ui/screens/load';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { LaborManagerScreen, type LaborManagerOpen } from '@ui/screens/labor_manager';
import { FarMapScreen } from '@ui/screens/far_map';
import { TaleScreen } from '@ui/screens/tale';
import { musterAsked, MusterScreen } from '@ui/screens/muster';
import { SendSortieScreen } from '@ui/screens/send_sortie';
import { stockBarRect, underStockBar } from '@ui/stock-bar';
import { TextInputScreen, type TextInputSpec } from '@ui/screens/text_input';
import { SettingsScreen } from '@ui/screens/settings';
import { LegendScreen } from '@ui/screens/legend';
import { GameMenuScreen } from '@ui/screens/game_menu';
import { killerWords, type LogLine } from '@ui/announcements';
import { composeLegend, LegendStore, type EndReason } from '@app/legend';
import { composeRuin } from '@app/ruins';
import { surveyRoosts } from '@systems/terrain/generate/roost-survey';
import { ruinsOf, withRuin } from '@systems/terrain/generate/ruins';
import type { LegendReader } from '@systems/legend';
import { launchDisplay, SettingsStore } from '@app/settings-store';
import { LoadoutStore } from '@app/loadout-store';
import { Music, NO_PLACE, type MusicPlace, type MusicScene } from '@ui/music';
import { Sounds, type SoundView } from '@ui/sounds';
import { Ambience, placeOfView, type AmbiencePlace } from '@ui/ambience';
import { HeldButton } from '@ui/hold';
import { CALM_FRAME_MS, HOLD_SLACK_COLS, MUSIC_DEEP_LEVELS, MUSIC_REVERB_S, MUSIC_SUSPEND_DELAY_S, TUTORIAL_CHECK_MS, TUTORIAL_WORLD_SEED } from '@ui/constants';
import { readTutorialFacts, Tutorial, tutorialRegion, type TutorialStep } from '@ui/tutorial';
import { AudioGate, browserAudioContext, type MixOut, type WebAudioSynth } from '@platform/audio';
import type { CombatReader } from '@systems/combat';
import type { ThreatsReader } from '@systems/threats';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '@ui/settings';
import type { TradeReader } from '@systems/trade';
import { createStorage, DATABASE, StorageQuotaError, StoreKeeper, type StorageAdapter } from '@platform/storage';
import type { Command } from '@core/commands';
import { EventListeners, type EventListener, type Unsubscribe } from '@core/events';
import type { Registry } from '@core/registry';
import { localMapSpec, type EmbarkHistory } from '@systems/embark';
import { siteSignature } from '@systems/embark/signatures';
import type { SortieOrder, SortiesReader, TaleFight } from '@systems/sorties';
import { generate, worldGeneratedEvent, worldReader, type WorldMap, type WorldgenReader, type WorldgenStage } from '@systems/worldgen';
import { Keymap, type KeymapRow } from '@ui/keymap';
import { Strings } from '@ui/strings';
import { GlyphMap, Surface, themeOf, type Theme } from '@ui/surface';
import type { CellPointer, Screen, ScreenId } from '@ui/screen';
import type { UiPointer } from '@ui/ui-marks';
import { MainMenuScreen } from '@ui/screens/main_menu';
import { PlaygroundMenuScreen } from '@ui/screens/playground';
import { PLAYGROUND_TERRAINS, isPlaygroundTerrain, playgroundOfQuery, type PlaygroundTerrain } from '@app/playground';
import { IntroScreen, hallFilm } from '@ui/screens/intro';
import { deepFilm } from '@ui/screens/intro_deep';
import type { DeepIntroDef, IntroDef } from '@content/schema';
import { WorldGenScreen } from '@ui/screens/world_gen';
import { hasPictures, WorldMapScreen, type ScreenPictures } from '@ui/screens/world_map';
import { EmbarkScreen } from '@ui/screens/embark';
import type { HeadlessEmbark } from '@app/headless';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, fromSaved, shownCursor, toSaved, type SavedUiState, type UiState } from '@ui/ui-state';
import { TerrainFacts, precondition } from '@systems/terrain';
import { jsonSection, type SaveSection } from '@app/save-manager';

export type { ScreenId } from '@ui/screen';
export type { UiState } from '@ui/ui-state';

export interface GameOptions {
  readonly canvas: CanvasLike;
  readonly seed: string;
  readonly registry?: Registry;
  readonly createCanvas: CanvasFactory;
  readonly devicePixelRatio?: number;
  readonly colorblind?: boolean;
  /** Canvas size in CSS pixels; the app passes the window size. */
  readonly width: number;
  readonly height: number;
  /** Where saves are listed from (the main menu's `Continue`); none in the unit tests. */
  readonly saves?: SaveManager;
  /** Tries each save once it is written (`persistence.md` § A save is proved); none in the unit tests: no save is tried. */
  readonly prover?: Pick<SaveProver, 'prove'>;
  /** The store is gone when the page closes: this browser has none that stays. */
  readonly fleeting?: boolean;
  /** Whether the browser may delete the saves (`persistence.md` § How long a browser keeps the saves); none in the unit tests. */
  readonly keeper?: Pick<StoreKeeper, 'mayForget'>;
  /** A fresh random seed for the world generation screen. */
  readonly randomSeed?: () => string;
  /** The export download and import picker (`platform/files.ts`); none in the unit tests. */
  readonly files?: FileBridge;
  readonly settingsStore?: SettingsStore;
  /** Whether the site has a newer release than this page (`troubleNow`), asked when a save does not open; not known without it. */
  readonly siteNow?: () => Promise<Trouble>;
  /** The release the site has now (`siteRelease`), asked seldom while a hall is open; never without it. */
  readonly siteRelease?: () => Promise<number | null>;
  /** The saved embark loadouts (`02` § Loadouts); a store without storage when none is given. */
  readonly loadouts?: LoadoutStore;
  readonly legends?: LegendStore;
  /** Where the music's pieces start and its silences come from; `Math.random` by default. */
  readonly musicRandom?: () => number;
  /** Draw as with Reduced motion whatever the setting says: the test build (e2e and screenshots, 23 § Animation). */
  readonly reducedMotion?: boolean;
  /** The system's reduced-motion preference, the default of the Reduced motion setting; `prefers-reduced-motion` by default. */
  readonly systemReducedMotion?: () => boolean;
  /**
   * Offer the tutorial on the first `New world` (`ui-screens/menus-and-world.md` § Main menu): the
   * app does; a test build only with `?tutorial=offer`, and the unit tests when they ask.
   */
  readonly offerTutorial?: boolean;
  /**
   * Whether a new game on a generated site studies (12 § Studies): `STUDIES_AT_EMBARK` by default;
   * a test build sets it with `?studies=on` or `?studies=off`. The embark screen says what the party
   * brings while it does.
   */
  readonly studies?: boolean;
}

/** `persistence.md` § What is saved: "thumbnail (a 48×27 cell ASCII snapshot of the surface)". */
export const THUMBNAIL_COLS = 48;
export const THUMBNAIL_ROWS = 27;

/** The z-level the fortress screen opens on: the `flat-test` surface. */
const START_Z = 32;

/** The built-in fortress screen of the stack (its keys and drawing live on {@link Game}). */
const FORTRESS = 'fortress' as const;

/** A save being taken, and what its writing (`done`, which gives the line for it) or its not loading (`undo`) means for the running hall's last save. */
interface SavedMoment {
  done(): string;
  undo(): void;
}

/** Where a player reports a fault. */
const REPORT_URL = 'github.com/antonbobkov/vibe-fortress-fable-5.1/issues';

/** Log lines about the page and not the hall: neither its save nor its legend keeps them. */
const PAGE_LINES: ReadonlySet<string> = new Set(['ui.part.newer_out', 'ui.part.save_first', 'ui.load.failed', 'ui.load.import_failed', 'ui.save.bad', 'ui.save.fleeting', 'ui.save.quota', 'ui.save.failed']);

/** Settings the game keeps for itself, not switched by the player: changing them makes no sound (26 § Interface sounds). */
const UNHEARD_SETTINGS: ReadonlySet<string> = new Set(['introSeen', 'tutorialOffered', 'embarkPreset', 'interfaceSizeReset']);

/** The panels that show one thing the save does not name (24 § State): a load closes them. */
const SUBJECT_PANELS: readonly string[] = ['look', 'workshop', 'building', 'depot'];

type StackEntry = Screen | typeof FORTRESS;

let seedCounter = 0;

/** The default random seed: a word and a number, as the wireframe shows (`coldmere-4471`). */
function defaultRandomSeed(): string {
  seedCounter += 1;
  const n = Math.floor(Math.random() * 10000);
  return `deep-${n}-${seedCounter}`;
}

export class Game {
  readonly host = new InProcessHost();
  readonly seed: string;
  readonly registry: Registry;
  readonly palette: Palette;
  /** Rebuilt when the zoom changes the cell size. */
  atlas: GlyphAtlas;
  readonly compositor: Compositor;
  readonly worldMapCompositor: WorldMapCompositor;
  renderer: Renderer;
  readonly surface: CanvasSurface;
  readonly driver: FrameDriver;
  readonly keymap: Keymap;
  /** A test build draws as with Reduced motion (23 § Animation). */
  private readonly forceReducedMotion: boolean;
  /** The default of the Reduced motion setting: the system's own (24 § Accessibility and comfort). */
  private readonly systemReducedMotion: boolean;
  readonly strings: Strings;
  readonly glyphs: GlyphMap;
  theme: Theme;
  /** Until {@link loadSettings} the game draws glyphs: graphics mode's code is not loaded yet. */
  readonly userSettings: UserSettings = { ...DEFAULT_USER_SETTINGS, display: 'glyphs' };
  private readonly settingsStore: SettingsStore | null;
  readonly loadouts: LoadoutStore;
  private readonly legends: LegendStore | null;
  readonly ui: UiState = defaultUiState(START_Z);
  /**
   * Glyph mode: whether the sidebar was open in the last fortress frame (null after a load or a new
   * fortress, whose camera is taken as it is), and the camera its last opening or shutting left
   * (`x`, `y`) with where it stood before (`wasX`, `wasY`): a sidebar shut and opened again over a
   * camera nothing else has moved goes back to exactly where it was. Presentation only.
   */
  private sidebarWas: boolean | null = null;
  private sidebarCamera: { x: number; y: number; wasX: number; wasY: number } | null = null;
  /**
   * Glyph mode: the centre a resize kept (`x`, `y`) and the camera it left (`camX`, `camY`). A
   * window wider than the map clamps the camera off that centre; while nothing else moves the
   * camera, the next resize centres on it again. Presentation only.
   */
  private resizeCentre: { x: number; y: number; camX: number; camY: number } | null = null;
  /**
   * A game was loaded and the fortress has not been composed since: the compositor's last layout is
   * none (a new page) or another screen's, so the map rect is the one the fortress frame will have.
   */
  private layoutPending = false;
  /** The fortress screen's tools, panels, log and status bar (T-M1-14). */
  readonly fortress: FortressScreen;
  /** The music (24 § Music): it follows the events always, and plays once {@link boot} gives it an output. */
  readonly music: Music;
  /** The sound effects (24 § Sound effects): they play once {@link boot} gives them an output. */
  readonly sounds: Sounds;
  /** The tale on the screen and the map its fight is heard on. */
  private taleHeard: { readonly screen: Screen; readonly readers: () => ReaderSet; readonly map: () => MapView } | null = null;
  /** 26 § Ambience: the bed of the place in view. */
  readonly ambience: Ambience;
  /** The audio output for the mix (26 § The mix), once the app gave one. */
  private audioOut: (() => (MixOut & { readonly now: number }) | null) | null = null;
  /** Whether the game was paused at the last frame, for the switch's sound; null before a fortress's first frame. */
  private lastPaused: boolean | null = null;
  /**
   * What paints the map rect in graphics mode (23 § Graphical mode); null in glyph mode, where the
   * compositor's cells are the map. Presentation only: switching it touches no world state.
   */
  private mapPainter: IsoMapPainter | null = null;
  /** The graphics kit's load, under way or done (`graphics-slot.ts`); null until graphics mode is first wanted. */
  private graphicsLoad: Promise<void> | null = null;
  /** The art, each picture drawn once and kept: over a switch to glyphs and back, and a change of the palette. */
  private sprites: SpriteAtlas | null = null;
  /** The drawing of the pictures nobody has asked for yet ({@link drawArtAhead}); null before the art has come and once all are drawn. */
  private artAhead: Generator<void> | null = null;
  /** Graphics mode's code did not come: why, and the words for it on the main menu. */
  private graphicsTrouble: { readonly why: Trouble; readonly text: string } | null = null;
  /** The map of each mode as the fortress screen sees it (graphical-mode.md § `MapView`); the graphics one only in graphics mode. */
  private readonly glyphView: GlyphMapView = new GlyphMapView({
    cam: this.ui,
    rect: () => ({ ...this.compositor.layout.map, cols: this.mapCols(), rows: this.mapRows() }),
    cellPx: () => this.atlas.cellPx,
    size: () => (this.host.started ? this.host.readers.map : null),
    zoomCells: (delta) => this.zoomBy(delta),
    coveredTop: () => (stockBarRect(this.compositor.layout.map) === null ? 0 : 1),
  });
  private isoView: IsoMapView | null = null;
  /** Whether the browser's frame loop draws every frame ({@link drawOnFrames}), and whether an input owes it a frame. */
  private framesDraw = false;
  private drawOwed = false;
  /** The `[-]` or `[+]` the left button rests on ({@link stepHeld}). */
  private held: HeldButton | null = null;
  private drawnAt = 0;
  /**
   * What draws the cells in graphics mode: the same cells and marks as stone, iron and brass (24 §
   * Graphical interface); null in glyph mode, where the renderer draws them.
   */
  private uiPainter: GraphicalUiPainter | null = null;
  /** The pointer's cell and whether its primary button is held (24 › Marks: lit on hover, sunk when pressed); null off the canvas. */
  private uiPointer: UiPointer | null = null;
  private readonly createCanvas: CanvasFactory;
  private unsubscribe: (() => void) | null = null;
  /** The world of the embark screen, before the game exists. */
  private pendingWorld: WorldMap | null = null;

  private readonly stack: StackEntry[] = [FORTRESS];
  private cols = 0;
  private rows = 0;
  private cssScale = 1;
  private cells: CellBuffer | null = null;
  private screenBuffer: CellBuffer | null = null;
  private lastSurface: Surface | null = null;
  private readonly saves: SaveManager | null;
  private readonly guard: SaveGuard | null;
  private readonly prover: GameOptions['prover'];
  private trying: Promise<void> = Promise.resolve();
  /** It has been told that a save does not load; told anew once one has loaded. */
  private badTold = false;
  /** It is yet to be told that the browser keeps no saves. */
  private fleeting: boolean;
  /** The moment of the last save that was not kept and was given as a file: a season's two saves are one file. */
  private filed: { readonly game: object; readonly tick: number } | null = null;
  private readonly keeper: GameOptions['keeper'];
  private readonly siteNow: (() => Promise<Trouble>) | null;
  private readonly releases: ReleaseWatch;
  private readonly files: FileBridge | null;
  /** The season an autosave is owed for, taken after the tick that announced it (D-083). */
  private autosaveDue: { year: number; season: number } | null = null;
  /** A fortress death is checked once after its event tick, when removals are complete. */
  private lastDwarfDeath: { name: string; cause: string; killer: string } | null = null;
  private finished = false;
  /** How the fortress shown view-only ended (24 § The legend record); null while one plays. */
  private finalEnd: SaveEnd | null = null;
  private menuSpeed: Speed = 0;
  /** The last answer of {@link siteLacks}. */
  private lacksOf: { readonly world: object; readonly regionId: number; readonly lacks: readonly string[] } | null = null;
  /** The Load screen's list, refreshed from the headers after every change. */
  private listing: SaveListing[] = [];
  /** The last save written or loaded, for the tests and the e2e hook. */
  lastSaveId: string | null = null;
  /** The line the last save wrote to the log, for the game menu to show; read once. */
  private lastSavedLine: string | null = null;
  /** The world tick of the last save of the running fortress (24 § Game menu's unsaved check). */
  lastSaveTick: number | null = null;
  /** The host's applied-command count at the last save; not saved (T-118). */
  private lastSaveCommands = 0;
  /** Why the save that `Continue` would open did not open, said under the main menu; null when none failed there. */
  private menuFault: string | null = null;
  private pending: Promise<void> = Promise.resolve();
  private readonly randomSeed: () => string;
  private newest: string | null = null;
  /** The Legends' fortresses on the regions of one world, for the world map's ruins (T-672). */
  private ruins: { seed: string | null; byRegion: Map<number, { fortress: string; cause: string }[]> } = { seed: null, byRegion: new Map() };
  /** A message drawn over a blank screen while the app works synchronously. */
  private busy: string | null = null;
  /** The open trade session's screen was hidden with `Esc`; `[t]` (`TradeOpen`) shows it again (20 § The session). */
  private tradeHidden = false;
  /** The open session's screen, kept while it is hidden so its marks stay (T-1316); dropped when the session ends. */
  private tradeScreen: TradeSessionScreen | null = null;
  /** The running tutorial (`ui-screens/menus-and-world.md` § Tutorial); presentation only, never saved. */
  private tutorial: Tutorial | null = null;
  /** The tutorial's fortress is being made: it opens without the hint the tutorial gives. */
  private tutorialStarts = false;
  /** The wall-clock time of the tutorial's last check, and whether a key or click has come since. */
  private tutorialCheckedAt = -Infinity;
  private tutorialInput = false;
  /** Manual and quick saves written in this session, for the tutorial's `saved` check. */
  private manualSaves = 0;
  private readonly offerTutorial: boolean;
  /** A new game on a generated site studies (12 § Studies): {@link GameOptions.studies}. */
  private readonly studies: boolean;

  constructor(options: GameOptions) {
    this.forceReducedMotion = options.reducedMotion === true;
    // With no stored settings, Reduced motion is the system's; a stored setting wins (loadSettings).
    this.systemReducedMotion = (options.systemReducedMotion ?? prefersReducedMotion)();
    this.userSettings.reducedMotion = this.systemReducedMotion;
    this.offerTutorial = options.offerTutorial === true;
    this.studies = options.studies ?? STUDIES_AT_EMBARK;
    this.userSettings.colorblind = options.colorblind === true;
    this.seed = options.seed;
    this.registry = options.registry ?? contentRegistry();
    this.palette = new Palette(this.registry, { colorblind: options.colorblind === true });
    this.surface = new CanvasSurface(options.canvas, {
      ...(options.devicePixelRatio === undefined
        ? {}
        : { devicePixelRatio: options.devicePixelRatio }),
    });
    const widthPx = fitPx(options.width, options.devicePixelRatio ?? 1);
    const heightPx = fitPx(options.height, options.devicePixelRatio ?? 1);
    const fit = computeViewport(widthPx, heightPx, this.requestedZoom(widthPx, heightPx), this.display === 'graphics');
    this.ui.zoom = fit.zoom;
    this.atlas = new GlyphAtlas({
      cellPx: fit.cellPx,
      chars: glyphChars(this.registry),
      createCanvas: options.createCanvas,
      fontFamily: BUNDLED_FONT_FAMILY,
    });
    this.compositor = new Compositor({ registry: this.registry, palette: this.palette });
    this.worldMapCompositor = new WorldMapCompositor(this.registry, this.palette);
    this.renderer = new Renderer({ surface: this.surface, atlas: this.atlas, palette: this.palette });
    this.driver = new FrameDriver({ host: this.host, render: () => this.drawFrame() });
    this.keymap = Keymap.fromRows(this.registry.derived<readonly KeymapRow[]>('keymap'));
    this.strings = new Strings(this.registry);
    this.glyphs = GlyphMap.of(this.registry);
    this.theme = themeOf(this.palette);
    this.saves = options.saves ?? null;
    this.guard = this.saves === null ? null : new SaveGuard(this.saves, options.prover ?? null);
    this.prover = options.prover;
    this.fleeting = options.fleeting === true;
    this.keeper = options.keeper;
    this.siteNow = options.siteNow ?? null;
    this.releases = new ReleaseWatch(this.saves?.release ?? null, options.siteRelease ?? (() => Promise.resolve(null)));
    this.settingsStore = options.settingsStore ?? null;
    this.loadouts = options.loadouts ?? new LoadoutStore(null);
    this.legends = options.legends ?? null;
    this.files = options.files ?? null;
    this.host.afterTick = () => { this.fortress.noteTick(); this.takeAutosave(); this.checkHallEnd(); };
    this.randomSeed = options.randomSeed ?? defaultRandomSeed;
    this.createCanvas = options.createCanvas;
    this.fortress = new FortressScreen(this.fortressHost(), this.keymap, this.strings);
    this.fortress.hints.tutorial = () => this.tutorialStarts || this.tutorial !== null;
    this.fortress.hints.lesson = () => this.tutorialStarts || this.tutorial?.done === false;
    this.fortress.settings.reducedMotion = this.userSettings.reducedMotion || this.forceReducedMotion;
    this.music = new Music(this.registry, options.musicRandom ?? Math.random);
    this.sounds = new Sounds(this.registry, options.musicRandom ?? Math.random);
    this.ambience = new Ambience(this.registry, options.musicRandom ?? Math.random);
    this.resize(options.width, options.height, options.devicePixelRatio ?? 1);
  }

  /** What the fortress screen may touch: the host, the camera, 03's precondition. */
  private fortressHost(): FortressHost {
    const host = this.host;
    let facts: TerrainFacts | null = null;
    return {
      get readers() {
        return host.readers;
      },
      registry: this.registry,
      ui: this.ui,
      submit: (command) => {
        if (command.type === 'TradeOpen') this.tradeHidden = false;
        this.host.submit(command);
        this.markPaused(command);
        this.fortress.noteCommand(command, this.tutorial !== null);
      },
      speed: () => this.host.speed(),
      get loadSheddingActive() { return host.loadSheddingActive; },
      setSpeed: (speed) => this.host.setSpeed(speed),
      pan: (dx, dy) => void this.pan(dx, dy),
      changeZ: (dz) => void this.changeZ(dz),
      centerOn: (x, y, z, exact) => {
        this.centerOn(x, y, z, exact);
        this.render();
      },
      home: () => this.home(),
      zoom: (delta, at) => this.zoomBy(delta, at),
      readyTrials: () => this.readyTrials(),
      mapView: () => this.mapView,
      cellPx: () => this.atlas.cellPx,
      // A cell's CSS px over Interface size 1's: the device px a cell, over the device px a CSS px.
      interfaceScale: () => (this.atlas.cellPx * this.cssScale) / (CELL_PX_ZOOM_1 * this.surface.pixelRatio),
      covered: () => this.top() !== FORTRESS,
      layout: () => this.compositor.layout,
      founders: () => this.host.headless.arrival?.dwarves ?? [],
      legendCells: (samples) => this.compositor.legendCells(samples),
      precondition: (i, kind) => {
        facts ??= new TerrainFacts(this.registry);
        return precondition(this.host.headless.map, i, kind, facts);
      },
      registeredPanels: () => this.host.world.registrations.panels,
      announcements: () => this.host.world.registrations.announcements,
      now: () => Date.now(),
      // A tick or a command: what the panels key their kept counts on (T-1258).
      worldStamp: () => (this.host.started ? `${this.host.readers.calendar.tick}:${this.host.commandCount}` : ''),
      quickSave: () => void this.quickSave(),
      quickLoad: () => void this.quickLoad(),
      toggleMusic: () => this.toggleMusic(),
      gameMenu: () => this.openGameMenu(),
      saveMenu: () => this.openGameMenu('save'),
      debug: {
        stats: () => this.host.stats(),
        seed: () => (this.host.started ? this.host.world.seed : ''),
        dumpSave: () => void this.dumpSave(),
        replaySeasonLog: () => this.exportSeasonLog(),
        hashWorld: () => this.noteWorldHash(),
      },
      confirm: (id, params, answer) => this.confirm(id, params as Readonly<Record<string, string | number>>, answer),
      laborManager: (open) => this.openLaborManager(open),
      farMap: (place) => this.openFarMap(place),
      openTale: (sortieId) => this.openTale(sortieId),
      sendSortie: (place, scouts) => this.openSendSortie(place, scouts),
      ...(this.host.viewOnly ? {} : { openMuster: () => this.openMuster() }),
      siteLacks: () => this.siteLacks(),
      prompt: (spec, answer) => this.prompt(spec, answer),
      viewOnlyLine: () => this.viewOnlyLine(),
      // 24 § Playground: its materials and its clock keys.
      playground: () => (this.host.playground === null ? null : { materials: this.host.playground.materials }),
      playgroundTime: (step) => {
        this.host.playground?.advance(step);
        this.render();
      },
    };
  }

  /**
   * `ui-screens/panels.md` § Debug `dump save`: the running game's container, offered as a file
   * without storing it as a save.
   */
  private async dumpSave(): Promise<void> {
    const files = this.files;
    if (files === null || !this.host.started) return;
    const blob = await this.host.save({ kind: 'manual', ...this.savedBeside() });
    const calendar = this.host.readers.calendar;
    files.download(exportFileName(this.host.world.fortress.name, calendar.year, calendar.season, calendar.dayOfSeason), blob);
  }

  /**
   * § Debug `replay season log`; `tooling.md` § Debug and replay: "A season's command log can be
   * exported from the debug panel and replayed headless".
   */
  private exportSeasonLog(): void {
    const files = this.files;
    if (files === null || !this.host.started) return;
    const log = this.host.world.commandLog.serialize();
    const bytes = new TextEncoder().encode(JSON.stringify(log));
    files.download(`${slugify(this.host.world.fortress.name)}-season-log.json`, bytes);
    this.note('note', this.strings.get('ui.debug.log_exported', { n: log.length }));
  }

  /** § Debug `hash world`: the world hash of `simulation-core.md` § Determinism, in the log. */
  private noteWorldHash(): void {
    if (!this.host.started) return;
    this.note('note', this.strings.get('ui.debug.hash', { hash: this.host.headless.hash() }));
    this.render();
  }

  /** Subscribe the fortress screen to the running world's events (24 § Events consumed). */
  private subscribe(): void {
    this.unsubscribe?.();
    this.lastDwarfDeath = null;
    this.finished = false;
    this.music.reset(this.tenseState());
    this.sounds.reset();
    this.lastPaused = null;
    this.unsubscribe = this.host.onEvents((events) => {
      this.fortress.onEvents(events);
      this.music.onEvents(events);
      this.sounds.onEvents(events);
      this.compositor.onEvents(events, Math.floor(Date.now() / FLUID_ANIM_MS));
      this.mapPainter?.onEvents(events);
      // `persistence.md` § Autosave: "On every `SeasonChanged`, the app saves". The world is in the
      // middle of its tick here, so the save waits for the tick to end (D-083).
      for (const e of events) {
        if (e.type === 'SeasonChanged') this.autosaveDue = { year: e['year'] as number, season: e['season'] as number };
        // A hound that dies with the last dwarf has no last words.
        if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && (typeof e['species'] !== 'number' || e['species'] === this.registry.table('creatures').index('dwarf'))) {
          // The legend's last words name the killer as the death's line does (24 § The legend record).
          const killer = Number(e['killerId'] ?? 0) === 0 ? '' : killerWords(this.strings, this.registry,
            typeof e['killerName'] === 'string' ? e['killerName'] : undefined, typeof e['killerSpecies'] === 'number' ? e['killerSpecies'] : undefined);
          this.lastDwarfDeath = { name: String(e['name'] ?? this.strings.get('ui.legend.unknown_dwarf')), cause: String(e['cause'] ?? 'wounds'), killer };
        }
      }
    });
  }

  // ---------- music (24 § Music) ----------

  /** The danger the music follows, as the world has it now: the hearth alert and the sieges on the map. */
  private tenseState(): { hearth: boolean; sieges: number[] } {
    const readers = this.host.readers;
    const hearth = readers.has('16') && readers.of<CombatReader>('16').alert() === 'hearth';
    const threats = readers.has('18') ? readers.of<ThreatsReader>('18') : null;
    const sieges = threats === null ? [] : threats.activeParties().filter((id) => threats.party(id)?.purpose === 'siege');
    return { hearth, sieges: [...sieges] };
  }

  /** The intro, the screens before a fortress, or a fortress and the screens over it. */
  get musicScene(): MusicScene {
    if (this.top() instanceof IntroScreen) return 'intro';
    return this.stack[0] === FORTRESS && this.host.started ? 'fortress' : 'menu';
  }

  /**
   * The fortress's place for the music: whether the view is deep under the mountain (its level
   * `MUSIC_DEEP_LEVELS` or more below the ground of its centre's column) and whether it is winter.
   */
  private musicPlace(): MusicPlace {
    if (this.musicScene !== 'fortress') return NO_PLACE;
    const readers = this.host.readers;
    const centre = this.fortress.mapView().centre();
    const ground = readers.map.columnSurfaceZ(centre.x, centre.y);
    return { deep: ground >= 0 && ground - centre.z >= MUSIC_DEEP_LEVELS, winter: readers.calendar.season === 3 };
  }

  /**
   * The settings as the parts of audio hear them (26 § The mix): Mute all, or a master volume of 0,
   * turns the music, the sounds and the ambience off without changing their own settings.
   */
  get heardSettings(): UserSettings {
    const settings = this.userSettings;
    const live = !settings.mute && settings.masterVolume > 0;
    return live ? settings : { ...settings, music: false, sounds: false, ambience: false };
  }

  /**
   * Give every part of audio its output: the audio gate's synthesizer (24 § Music, 26 § The mix).
   * The tests may attach the parts one by one instead.
   */
  attachAudio(output: () => WebAudioSynth | null): void {
    this.audioOut = output;
    this.music.attach(output);
    this.sounds.attach(output);
    this.ambience.attach(output);
  }

  /** Once a frame: the master volume, and the switch's sound when the game is paused or resumed (26 § The mix, § Interface sounds). */
  updateMix(): void {
    const synth = this.audioOut?.() ?? null;
    if (synth !== null) {
      const settings = this.userSettings;
      const share = settings.mute ? 0 : Math.max(0, Math.min(100, settings.masterVolume)) / 100;
      synth.setMasterVolume(share * share);
    }
    const paused = this.host.started && this.stack[0] === FORTRESS ? this.host.speed() === 0 : null;
    if (paused !== null && this.lastPaused !== null && paused !== this.lastPaused) this.uiSound('toggle');
    this.lastPaused = paused;
  }

  /** An interface sound (26 § Interface sounds): nothing without an output, off or muted. */
  uiSound(name: 'click' | 'toggle' | 'quill'): void {
    this.sounds.ui(name, this.heardSettings);
  }

  /** Once a frame: the music chooses and plays (nothing without an audio output). */
  updateMusic(): void {
    this.music.update(this.musicScene, this.heardSettings, this.music.attached ? this.musicPlace() : NO_PLACE);
  }

  /** The place of the fortress view for the ambience (26 § Ambience), or null when no fortress runs. */
  private ambiencePlace(): AmbiencePlace | null {
    // The hall is silent while a tale's fight is watched (§ Moments), its bed too.
    if (this.musicScene !== 'fortress' || (this.taleHeard !== null && this.top() === this.taleHeard.screen)) return null;
    const { centre, box, across } = this.heardFrom(this.fortress.mapView());
    return placeOfView(this.host.readers, centre, box, across);
  }

  /** Once a frame: the ambience follows the place in view (nothing without an audio output). */
  updateAmbience(): void {
    this.ambience.update(() => this.ambiencePlace(), this.heardSettings);
  }

  /**
   * What the sound effects hear from (24 § Sound effects): the fortress map's view while the fortress
   * screen shows it, or null.
   */
  private soundView(): { readers: ReaderSet; view: SoundView | null; speed: number; moments?: boolean } | null {
    if (this.musicScene !== 'fortress') return null;
    const top = this.top();
    // The fight of a tale is heard where its picture is (27 § The tale); the hall's own moments are not its to ring.
    if (top instanceof TaleScreen && this.taleHeard?.screen === top) return { readers: this.taleHeard.readers(), view: this.heardFrom(this.taleHeard.map()), speed: 1, moments: false };
    // A screen over the map: only the moments play (26 § Moments).
    if (this.top() !== FORTRESS) return { readers: this.host.readers, view: null, speed: this.host.speed() };
    return { readers: this.host.readers, view: this.heardFrom(this.fortress.mapView()), speed: this.host.speed() };
  }

  /** Where a map in view is heard from. */
  private heardFrom(map: MapView): SoundView {
    const centre = map.centre();
    const box = map.columns();
    // How far to the side a tile is drawn, against the farthest corner of the columns in view.
    const middle = map.screenOf(centre);
    let half = 0;
    if (middle !== null) {
      for (const [x, y] of [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]] as const) {
        const corner = map.screenOf({ x, y, z: centre.z });
        if (corner !== null) half = Math.max(half, Math.abs(corner.x - middle.x));
      }
    }
    const across = middle === null || half <= 0 ? undefined : (p: TilePoint): number | null => {
      const at = map.screenOf({ x: p.x, y: p.y, z: centre.z });
      return at === null ? null : (at.x - middle.x) / half;
    };
    return across === undefined ? { centre, box } : { centre, box, across };
  }

  /** Once a frame: the sound effects of what happened in view (nothing without an audio output). */
  updateSounds(): void {
    this.sounds.update(() => this.soundView(), this.heardSettings);
  }

  /** The display mode the game draws in now (23 § Graphical mode). */
  get display(): DisplayMode {
    return this.mapPainter?.mode ?? 'glyphs';
  }

  /** The display key: glyphs or graphics, saved with the settings (24 § Graphical interface). */
  toggleDisplay(): void {
    const next: DisplayMode = this.userSettings.display === 'graphics' ? 'glyphs' : 'graphics';
    // The switch first: the notice's seconds start once the new mode can draw it, however long the switch took.
    this.applySettings({ ...this.userSettings, display: next });
    this.persistSettings();
    this.uiSound('toggle');
    this.displayNotice(next);
    this.render();
  }

  /** The fortress status row's "Display: …" notice, its seconds from now. */
  private displayNotice(mode: DisplayMode): void {
    if (this.top() === FORTRESS && this.host.started) this.fortress.notice(this.strings.get(mode === 'graphics' ? 'ui.display.graphics' : 'ui.display.glyphs'));
  }

  /** The mute key (26 § The mix): every sound off or on, saved with the settings. */
  toggleMute(): void {
    const mute = !this.userSettings.mute;
    if (this.top() === FORTRESS && this.host.started) this.fortress.notice(this.strings.get(mute ? 'ui.mute.on' : 'ui.mute.off'));
    this.changeSettings({ mute });
  }

  /** The music key: music on or off, saved with the settings. */
  toggleMusic(): void {
    const on = !this.userSettings.music;
    if (this.top() === FORTRESS && this.host.started) this.fortress.notice(this.strings.get(on ? 'ui.music.on' : 'ui.music.off'));
    this.changeSettings({ music: on });
  }

  // ---------- saving and loading (T-M2-11) ----------

  /** Resolves when saving and loading operations the app started are complete. */
  settled(): Promise<void> {
    return this.pending;
  }

  /** Resolves when the saves written so far have been tried too. */
  async proved(): Promise<void> {
    await this.pending;
    await this.trying;
  }

  private isQuotaError(error: unknown): boolean {
    if (error instanceof StorageQuotaError) return true;
    if (error instanceof Error) {
      return error.name === 'StorageQuotaError' || error.name === 'QuotaExceededError' || /quota/i.test(error.message);
    }
    return false;
  }

  /** A save was not kept: said in the player's words. Where it was made, as `blob`, or the store is full, the hall is given as a file. */
  private notKept(error: unknown, blob?: Uint8Array): void {
    const files = this.files;
    const game = this.host.started ? this.host.headless : null;
    if (game !== null && blob !== undefined) {
      const { tick } = readSaveHeader(blob).calendar;
      if (this.filed?.game === game && this.filed.tick === tick && readSaveHeader(blob).kind !== 'manual') return;
      this.filed = { game, tick };
    }
    const filed = files !== null && game !== null && (blob !== undefined || this.isQuotaError(error));
    const why = this.isQuotaError(error) ? this.strings.get('ui.save.quota') : this.strings.get('ui.save.failed', { reason: error instanceof Error ? error.message : String(error) });
    this.note('danger', filed ? `${why.replace(/\.?$/, '.')} ${this.strings.get('ui.save.filed')}` : why, this.isQuotaError(error) ? 'ui.save.quota' : 'ui.save.failed');
    if (!filed) return;
    if (blob === undefined) {
      void this.dumpSave();
      return;
    }
    const { fortress, calendar } = readSaveHeader(blob);
    files.download(exportFileName(fortress, calendar.year, calendar.season, calendar.day), blob);
  }

  private track(work: Promise<void>): Promise<void> {
    const next = this.pending
      .then(() => work)
      .catch((error: unknown) => {
        this.notKept(error);
      });
    this.pending = next;
    return next;
  }

  /**
   * Preferences are separate from saves so a page reload keeps keys and accessibility choices. A
   * player with nothing stored (a new player) gets the default display, graphics; a stored display,
   * either mode, is kept. `display` starts the launch in that mode whatever the store says (a test
   * build's), and is not saved until a setting changes.
   */
  async loadSettings(display?: DisplayMode): Promise<void> {
    const stored = (await this.settingsStore?.load()) ?? null;
    if (stored !== null) this.keymap.loadOverrides(stored.keymapOverrides);
    const preferences = stored?.preferences ?? { ...this.userSettings, display: DEFAULT_USER_SETTINGS.display };
    const settings = display === undefined ? preferences : { ...preferences, display };
    this.applySettings(settings);
  }

  private persistSettings(): void {
    const store = this.settingsStore;
    if (!store) return;
    const preferences = { ...this.userSettings };
    const overrides = this.keymap.overrides();
    this.pending = this.pending.then(() => store.save(preferences, overrides)).catch((error: unknown) => {
      this.notKept(error);
    });
  }

  private applySettings(settings: UserSettings): void {
    const zoomBefore = this.userSettings.zoom;
    Object.assign(this.userSettings, settings);
    this.fortress.settings.autoPauseDanger = settings.autoPauseDanger;
    this.fortress.settings.autoPauseAlert = settings.autoPauseAlert;
    this.fortress.settings.hintsEnabled = settings.hints;
    this.fortress.settings.edgeScrolling = settings.edgeScrolling;
    this.fortress.settings.combatLog = settings.combatLog;
    this.fortress.settings.wheelUp = settings.wheelUp;
    this.fortress.settings.minimap = settings.minimap;
    this.fortress.settings.reducedMotion = settings.reducedMotion || this.forceReducedMotion;
    const recolour = this.palette.colorblind !== settings.colorblind;
    this.palette.setColorblind(settings.colorblind);
    this.theme = themeOf(this.palette);
    // The graphical map keeps what it drew and the colours it drew with: a new painter draws the
    // next frame in the palette as it is now (23 § Palette), keeping the camera, its turn and zoom.
    if (recolour) this.sprites?.recolour();
    const kit = recolour && this.mapPainter !== null ? graphicsKit() : null;
    if (kit !== null) this.makePainters(kit);
    // The next frame draws in the mode; the camera, the level, the open panel and the tool stay.
    if (settings.display !== this.display) this.switchDisplay(settings.display);
    if (zoomBefore !== settings.zoom) this.resize(this.surface.cssWidth, this.surface.cssHeight);
  }

  /**
   * Draw in `mode` from the next frame. Graphics mode's code is loaded on its first use
   * (`graphics-slot.ts`): until it has loaded the game goes on drawing glyphs, and once it has, the
   * switch is made if graphics mode is still the setting.
   */
  private switchDisplay(mode: DisplayMode): void {
    const kit = mode === 'graphics' ? graphicsKit() : null;
    if (mode === 'graphics' && kit === null) {
      void this.loadGraphicsKit();
      return;
    }
    // The switch keeps the centre and the level: the glyph camera holds them for both views.
    this.isoView?.writeBack();
    const centre = this.host.started ? this.mapView.centre() : null;
    try {
      this.makeDisplay(kit);
    } catch (error) {
      // Graphics cannot start here (no canvas to draw the art on, the art failed): glyphs stay.
      this.makeDisplay(null);
      this.userSettings.display = 'glyphs';
      this.note('danger', this.strings.get('ui.display.failed', { reason: error instanceof Error ? error.message : String(error) }));
      return;
    }
    // `Auto` picks the cell size by the mode (23 § Canvas and cells): the grid fits again, and a
    // new grid keeps the centre.
    const cell = this.atlas.cellPx;
    this.resize(this.surface.cssWidth, this.surface.cssHeight);
    if (centre !== null && this.atlas.cellPx !== cell) {
      const map = this.mapGrid();
      this.ui.camX = centre.x - Math.floor(map.cols / 2);
      this.ui.camY = centre.y - Math.floor(map.rows / 2);
    }
    // The graphics camera writes the glyph one back unclamped: glyph mode clamps it at once.
    if (this.isoView === null && this.host.started) this.glyphView.clamp();
  }

  /** The painters and the view of a display mode: graphics with the kit, glyphs without. */
  private makeDisplay(kit: GraphicsKit | null): void {
    if (kit === null) {
      this.isoView = null;
      this.mapPainter = null;
      this.uiPainter = null;
      return;
    }
    this.isoView = this.newIsoView(kit);
    this.makePainters(kit);
  }

  /** The graphical map's painter and the interface's, over the graphics camera. */
  private makePainters(kit: GraphicsKit): void {
    const camera = (): ReturnType<IsoMapView['camera']> => this.isoView?.camera() ?? null;
    const mapPainter = new kit.IsoMapPainter({ ctx: this.surface.ctx, palette: this.palette, registry: this.registry, masks: () => this.atlas.glyphMasks(), createCanvas: this.createCanvas, cellPx: () => this.atlas.cellPx, camera, art: kit.art, ...(this.sprites === null ? {} : { atlas: () => this.sprites as SpriteAtlas }) });
    if (this.sprites === null) {
      const sprites = mapPainter.spriteAtlas();
      // The interface's sign drawn and put on a page's canvas now, before the first frame in graphics: where no canvas can be made, glyphs stay whole.
      sprites.pageOf(sprites.frame(sprites.resolve(SHIFT_SIGN), 'idle', 0, 0));
      this.sprites = sprites;
      this.artAhead = sprites.ahead();
    }
    this.mapPainter = mapPainter;
    // The interface's icons come from the map painter's sprite atlas, not a second one.
    this.uiPainter = new kit.GraphicalUiPainter(this.surface.ctx, this.palette, this.glyphs, this.createCanvas, (): SpriteAtlas => mapPainter.spriteAtlas());
  }

  /**
   * A frame of the loop is over, and began at `began`: pictures that nobody has asked for yet are drawn until it has taken
   * `ART_FRAME_MS`, so that few are left to draw when they are wanted. A frame that took longer draws none.
   */
  drawArtAhead(began: number, hidden: boolean): void {
    const until = began + (hidden ? ART_HIDDEN_FRAME_MS : ART_FRAME_MS);
    while (this.artAhead !== null && this.mapPainter !== null && performance.now() < until) if (this.artAhead.next().done === true) this.artAhead = null;
  }

  /** Load graphics mode's code once; when it arrives, switch to graphics mode if that is still the setting, and draw. */
  private loadGraphicsKit(): Promise<void> {
    this.graphicsLoad ??= loadGraphics().then(
      () => {
        this.graphicsTrouble = null;
        if (this.userSettings.display !== 'graphics' || this.display === 'graphics') return;
        this.switchDisplay('graphics');
        // The display key's notice shows while the code loads; the switch, however long it took, puts it up again.
        if (this.mapPainter !== null) this.displayNotice('graphics');
        this.render();
      },
      (error: unknown) => {
        // Nothing loaded: glyphs stay, and the next switch tries again.
        this.graphicsLoad = null;
        this.userSettings.display = 'glyphs';
        const why = error instanceof PartError ? error.trouble : 'broken';
        const text = this.strings.get(`ui.part.graphics.${why}`);
        this.graphicsTrouble = { why, text };
        this.note('danger', text);
        // A line of its own: the strip cuts a long one short, and this is the half that matters.
        if (why !== 'offline' && this.host.started) this.note('danger', this.strings.get('ui.part.save_first'), 'ui.part.save_first');
        this.render();
      },
    );
    return this.graphicsLoad;
  }

  /** Resolves when the display mode the settings name is the one the game draws in (graphics mode's code loaded). */
  async displayReady(): Promise<void> {
    if (this.userSettings.display === 'graphics' && this.display !== 'graphics') await this.loadGraphicsKit();
  }

  /** The graphics `MapView`: the iso camera over the map rect, writing the glyph camera back as it moves. */
  private newIsoView(kit: GraphicsKit): IsoMapView {
    return new kit.IsoMapView({
      glyph: this.ui,
      map: () => (this.host.started ? this.host.readers.map : null),
      rect: () => {
        const r = this.mapGrid();
        const cell = this.atlas.cellPx;
        return { x: r.col * cell, y: r.row * cell, w: r.cols * cell, h: r.rows * cell };
      },
      cells: () => {
        const r = this.glyphGrid();
        return { cols: r.cols, rows: r.rows };
      },
      autoWidth: () => this.cols * this.atlas.cellPx,
      zoomPref: () => this.userSettings.graphicsZoom,
      setZoomPref: (zoom) => {
        this.userSettings.graphicsZoom = zoom;
        this.persistSettings();
      },
      creatureBoxes: () => this.mapPainter?.creatureBoxes() ?? [],
      occluded: () => this.minimapPx(),
      panel: () => {
        const l = this.compositor.layout;
        const side = l.over === true ? l.sidebar : null;
        const cell = this.atlas.cellPx;
        return side === null ? null : { x: side.col * cell, y: side.row * cell, w: side.cols * cell, h: side.rows * cell };
      },
      held: () => this.uiPointer?.down === true,
      keepWidth: () => {
        const open = computeLayout(this.cols, this.rows, true).map.cols;
        return this.mapGrid().cols > open ? open * this.atlas.cellPx : null;
      },
      grid: () => ({ cols: this.cols, rows: this.rows, cellPx: this.atlas.cellPx }),
    });
  }

  /** The minimap's, the level gauge's and the camera bar's boxes of the last frame as one rect, device px; null when they are not drawn. */
  private minimapPx(): { x: number; y: number; w: number; h: number } | null {
    const l = this.fortress.minimap.layout();
    if (l === null) return null;
    const cell = this.atlas.cellPx;
    const boxes = l.camera === null ? [l.box, l.gauge] : [l.box, l.gauge, l.camera.box];
    const col0 = Math.min(...boxes.map((b) => b.col));
    const row0 = Math.min(...boxes.map((b) => b.row));
    const col1 = Math.max(...boxes.map((b) => b.col + b.cols));
    const row1 = Math.max(...boxes.map((b) => b.row + b.rows));
    return { x: col0 * cell, y: row0 * cell, w: (col1 - col0) * cell, h: (row1 - row0) * cell };
  }

  /** The map as the fortress screen sees it in the display mode now. */
  get mapView(): MapView {
    return this.isoView ?? this.glyphView;
  }

  /** The display mode a launch starts in, not saved (a test build's `?display=`). */
  startDisplay(mode: DisplayMode): void {
    this.applySettings({ ...this.userSettings, display: mode });
  }

  changeSettings(patch: Partial<UserSettings>): void {
    this.applySettings({ ...this.userSettings, ...patch });
    this.persistSettings();
    // 26 § Interface sounds: a preference switched or stepped (not the remembered facts).
    if (Object.keys(patch).some((key) => !UNHEARD_SETTINGS.has(key))) this.uiSound('toggle');
    this.render();
  }

  resetSettings(): void {
    this.keymap.reset();
    // Whether the intro has played, or the tutorial been offered, is not a preference, nor is the last
    // embark's preset: a reset keeps them.
    const { introSeen, tutorialOffered, embarkPreset } = this.userSettings;
    this.applySettings({ ...DEFAULT_USER_SETTINGS, reducedMotion: this.systemReducedMotion, introSeen, tutorialOffered, embarkPreset });
    this.persistSettings();
    this.render();
  }

  openSettings(): void {
    this.pushScreen(new SettingsScreen({
      keymap: this.keymap,
      strings: this.strings,
      settings: () => this.userSettings,
      zoomView: () => {
        const dpr = this.surface.pixelRatio;
        const requested = this.requestedZoom(fitPx(this.surface.cssWidth, dpr), fitPx(this.surface.cssHeight, dpr));
        // The note says the window the setting needs, in the window's own (CSS) pixels.
        const least = leastCanvasPx(requested, this.display === 'graphics');
        return { requested, shown: this.ui.zoom, needs: { width: Math.ceil(least.width / dpr), height: Math.ceil(least.height / dpr) } };
      },
      change: (patch) => this.changeSettings(patch),
      bindingsChanged: () => this.persistSettings(),
      resetDefaults: () => this.resetSettings(),
      back: () => { this.popScreen(); this.render(); },
    }));
    this.render();
  }

  /** Open the Esc menu after the fortress has dismissed its current tool and panel. */
  openGameMenu(selected = 'resume'): void {
    if (!this.host.started || this.top() !== FORTRESS) return;
    this.menuSpeed = this.host.speed();
    this.host.setSpeed(0);
    const menu: GameMenuScreen = new GameMenuScreen({
      fortressName: () => (this.host.started ? this.host.world.fortress.name : ''),
      resume: () => {
        this.popScreen();
        this.host.setSpeed(this.menuSpeed);
        this.render();
      },
      save: () => {
        this.lastSavedLine = null;
        void this.quickSave().then(() => {
          const text = this.lastSavedLine;
          this.lastSavedLine = null;
          if (text !== null) { menu.flash(text); this.render(); }
        });
      },
      load: () => void this.openLoad(),
      settings: () => this.openSettings(),
      rename: () => this.renameFortress(),
      retire: () => this.retireFortress(),
      abandon: () => this.abandonFortress(),
      canAbandon: () => this.host.worldMap !== null,
      mainMenu: () => this.leaveToMainMenu(),
      // A panel letter closes the menu and acts on the fortress, as it would have without the menu.
      panelLetter: (key) => {
        if (this.keymap.resolve('fortress_panel', key) === null) return false;
        this.popScreen();
        this.host.setSpeed(this.menuSpeed);
        this.handleKey(key);
        return true;
      },
      // So do the pause and speed keys: `Space` runs a fortress that was paused when the menu opened.
      timeKey: (key) => {
        const id = this.keymap.resolve('global', key)?.id;
        if (id !== 'pause' && id !== 'speed_up' && id !== 'speed_down') return false;
        this.popScreen();
        this.host.setSpeed(this.menuSpeed);
        this.handleKey(key);
        return true;
      },
      // A playground is not saved, renamed, retired or abandoned (24 § Playground).
      viewOnly: () => this.host.viewOnly || this.host.playground !== null,
      now: () => Date.now(),
    }, this.strings);
    if (menu.items().some((item) => item.id === selected && item.enabled !== false)) menu.selected = selected;
    this.pushScreen(menu);
    this.render();
  }

  private renameFortress(): void {
    const current = this.host.started ? this.host.world.fortress.name : '';
    this.prompt(
      {
        title: this.strings.get('ui.menu.rename_title', { fortress: current }),
        value: current,
        maxLength: FORTRESS_NAME_MAX_CHARS,
      },
      (name) => {
        if (name !== null) {
          this.host.submit({ type: 'RenameFortress', name });
        }
      },
    );
  }

  /**
   * 24 § Game menu: `Main menu` "(confirm if unsaved changes since the last save)". `{time}` is the
   * date of the last save, or of the embark when the fortress has never been saved (D-200).
   */
  private leaveToMainMenu(): void {
    if (!this.losesPlay()) {
      void this.showMainMenu();
      return;
    }
    this.confirm('c_main_menu', { time: formatDate(this.savedAtTick()) }, (yes) => {
      if (yes) void this.showMainMenu();
    });
  }

  /** Whether leaving the fortress being played loses play that no save holds: the playground keeps none. */
  private losesPlay(): boolean {
    return this.stack[0] === FORTRESS && this.host.playground === null && this.unsavedSince();
  }

  /** The tick the running fortress was last saved at, or its embark tick. */
  private savedAtTick(): number {
    if (this.lastSaveTick !== null) return this.lastSaveTick;
    return this.host.started ? this.host.readers.fortress.state.embarkTick : 0;
  }

  /** A new game: no save of it stands, whatever was saved in the game before. */
  private neverSaved(): void {
    this.lastSaveTick = null;
    this.lastSaveCommands = 0;
    this.badTold = false;
  }

  /**
   * Ticks have run, or commands have been applied, since the last save (or since the embark, when
   * there is none). A command given while paused takes effect without the calendar advancing, so
   * ticks alone would miss it (T-118).
   */
  unsavedSince(): boolean {
    if (!this.host.started) return false;
    if (this.host.commandCount !== this.lastSaveCommands) return true;
    return this.host.readers.calendar.tick > this.savedAtTick();
  }

  private note(severity: 'note' | 'alert' | 'danger', text: string, key?: string): void {
    if (!this.host.started) return;
    this.fortress.log.append(severity, text, this.host.readers.calendar.tick, undefined, undefined, key);
  }

  /** Called after every tick: the autosave and rolling snapshot a `SeasonChanged` asked for. */
  private takeAutosave(): void {
    const due = this.autosaveDue;
    this.autosaveDue = null;
    if (due === null || this.saves === null || this.host.playground !== null) return;
    const saves = this.saves;
    const auto = this.userSettings.autosave;
    const own = autoSaveId(due.year, due.season);
    // Both are of one moment: the hall is written out once for the two.
    const blobs = this.host.saveAll(this.savedBeside(), auto ? ['snapshot', 'auto'] : ['snapshot']);
    const places = [(): Promise<string> => snapshotSlot(saves), ...(auto ? [(): Promise<string> => autoSaveSlot(saves, own)] : [])];
    void this.written(blobs, places, this.savedNow());
  }

  /**
   * Stores saves of one moment, each in its place (an id, or what finds a free one), and has them tried (`persistence.md` § A save is proved):
   * the older ones roll away after that. Resolves when they are stored.
   */
  private written(blobs: readonly Promise<Uint8Array>[], places: readonly (Promise<string> | (() => Promise<string>))[], moment: SavedMoment): Promise<void> {
    const saves = this.saves as SaveManager;
    const hall: Hall = { seed: this.host.world.seed, fortress: this.host.world.fortress.name };
    const keep = this.userSettings.snapshotsKept ?? SNAPSHOTS_KEPT;
    return this.track(
      (async (): Promise<void> => {
        const ids: string[] = [];
        let manual = false;
        for (const [k, made] of blobs.entries()) {
          const blob = await made;
          manual = readSaveHeader(blob).kind === 'manual';
          try {
            const place = places[k] as Promise<string> | (() => Promise<string>);
            if (typeof place === 'function') ids.push(await writeInto(saves, place, blob));
            else {
              const id = await place;
              await saves.write(id, blob);
              ids.push(id);
            }
          } catch (error) {
            this.notKept(error, blob);
          }
        }
        if (ids.length === 0) return;
        if (manual) {
          this.manualSaves += 1;
          this.tutorialInput = true;
        }
        this.lastSaveId = ids[ids.length - 1] as string;
        this.lastSavedLine = moment.done();
        if (this.fleeting) this.note('danger', this.strings.get('ui.save.fleeting'), 'ui.save.fleeting');
        this.fleeting = false;
        const tried = (this.guard as SaveGuard).after(ids, hall, keep).then(async ({ bad, last }) => {
          if (bad) this.badSave(moment, last, manual);
          else this.badTold = false;
          await this.refreshListing();
        });
        // Trying a save takes seconds, and nobody waits for it; without a prover it is the rolling alone. Where either fails, all saves stay.
        if (this.prover !== undefined) this.trying = tried.catch(() => undefined);
        else await tried;
        await this.refreshListing();
      })(),
    );
  }

  /** A save of this hall does not load: what the player can do about it, in one line, once until a save loads again. */
  private badSave(moment: SavedMoment, last: SaveEntry | null, manual: boolean): void {
    moment.undo();
    if (manual) this.fortress.notice(this.strings.get('ui.save.bad_row'), true);
    if (this.badTold) return;
    this.badTold = true;
    const good = last === null ? this.strings.get('ui.save.bad_none') : this.strings.get('ui.save.bad_last', { save: formatDate(last.header.calendar.tick) });
    this.note('danger', `${this.strings.get('ui.save.bad_row')} ${good} ${this.strings.get('ui.save.bad_report', { url: REPORT_URL })}`, 'ui.save.bad');
  }

  /** The hall falls silent only after the final death has been applied and removed. */
  private checkHallEnd(): void {
    const death = this.lastDwarfDeath;
    this.lastDwarfDeath = null;
    if (death === null || this.finished || !this.host.started) return;
    const population = this.host.readers.of<{ population(): number }>('10').population();
    if (population === 0) void this.finishFortress({ kind: 'all_dead', lastName: death.name, lastCause: death.cause, lastKiller: death.killer });
  }

  /** `RetireFortress`: the c_retire confirmation defaults to No. */
  retireFortress(): void {
    if (!this.host.started || this.finished) return;
    this.confirm('c_retire', { fortress: this.host.world.fortress.name }, (yes) => {
      if (yes) void this.finishFortress({ kind: 'retired' });
    });
  }

  /**
   * `Abandon fortress` (T-672): the c_abandon confirmation defaults to No. Yes ends the fortress as
   * retiring does, and goes back to the world map of the same world, on the abandoned site.
   */
  abandonFortress(): void {
    if (!this.host.started || this.finished || this.host.worldMap === null) return;
    this.confirm('c_abandon', { fortress: this.host.world.fortress.name }, (yes) => {
      if (yes) void this.finishFortress({ kind: 'abandoned' });
    });
  }

  /**
   * While a final save is open (view only), the status bar's line that says so: "Emberstair fell on
   * Day 24 of Autumn, Year 1. View only: [Esc] menu."; null while the fortress plays.
   */
  viewOnlyLine(): string | null {
    if (!this.host.started || !this.host.viewOnly) return null;
    return this.strings.get(`ui.final_view.${this.finalEnd ?? 'fell'}`, {
      fortress: this.host.world.fortress.name,
      date: formatDate(this.host.readers.calendar.tick),
    });
  }

  /**
   * The end of a fortress: its legend record and final save, then the legend screen (`Enter` a new
   * embark on the same world, `Esc` the main menu), or for an abandoned fortress the world map.
   */
  private async finishFortress(reason: EndReason): Promise<void> {
    if (this.finished || !this.host.started) return;
    this.finished = true;
    this.host.setSpeed(0);
    const journal = this.host.readers.of<LegendReader>('24');
    const world = this.host.worldMap;
    const regionId = this.host.world.fortress.regionId;
    const record = composeLegend(this.host.headless, world, this.registry, journal, this.hallLines(), reason);
    this.finalEnd = endOf(reason);
    // The state is taken now; the free id is known once the stores are read.
    const id = this.freeFinalId(record.name);
    void this.saveAs('final', id, this.finalEnd);
    const { legends } = this;
    if (legends !== null) void this.track(id.then((free) => legends.write({ ...record, id: free })));
    this.host.setViewOnly(true);
    // 02 § Ruins (T-686): the world the next embark finds keeps this fortress's ruin on its site.
    const ruined = world === null ? null : this.ruinedWorld(world);
    if (reason.kind === 'abandoned' && ruined !== null) {
      await this.settled();
      await this.reembark(ruined, regionId);
      return;
    }
    this.resetTo(new LegendScreen([record], {
      strings: this.strings,
      registry: this.registry,
      back: () => void this.showMainMenu(),
      ...(ruined === null ? {} : { embarkAgain: () => void this.reembark(ruined, regionId) }),
    }, record.id));
    this.render();
    await this.settled();
  }

  /** The id an ended hall's record and save share: of its name, numbered when an earlier hall of that name, or this one ended before, has it. */
  private async freeFinalId(name: string): Promise<string> {
    const taken = new Set([...(await this.legends?.list() ?? []).map((record) => record.id), ...(await this.saves?.list() ?? []).map((save) => save.id)]);
    const own = finalSaveId(name);
    let id = own;
    for (let n = 2; taken.has(id); n += 1) id = `${own}-${n}`;
    return id;
  }

  /** The world with the running fortress's ruin on its site; the world as it was off a world's site. */
  private ruinedWorld(world: WorldMap): WorldMap {
    const ruin = composeRuin(this.host.headless, world, this.registry);
    return ruin === null ? world : withRuin(world, ruin);
  }

  /** Read the Legends' records of one world into {@link ruins}, by region. */
  private async loadRuins(seed: string): Promise<void> {
    const records = await this.legends?.list() ?? [];
    const byRegion = new Map<number, { fortress: string; cause: string }[]>();
    for (const record of records) {
      if (record.seed !== seed || record.regionId === undefined) continue;
      const list = byRegion.get(record.regionId) ?? [];
      list.push({ fortress: record.name, cause: record.cause });
      byRegion.set(record.regionId, list);
    }
    this.ruins = { seed, byRegion };
  }

  /**
   * The fortresses that have ended on a world, for the next embark's party and name (02 § Party
   * generation): its ruins, or the Legends' records of it when they are more (a world generated
   * again from its seed, or a fortress played on from an earlier save), and all of their names.
   */
  private embarkHistory(world: WorldMap): EmbarkHistory {
    const ruins = world.ruins ?? [];
    const legends = this.ruins.seed === world.seed ? [...this.ruins.byRegion.values()].flat() : [];
    return {
      ended: Math.max(ruins.length, legends.length),
      names: [...ruins.map((ruin) => ruin.fortress), ...legends.map((record) => record.fortress)],
    };
  }

  /** The world map of a finished fortress's world, on its site, with the main menu behind it (T-672). */
  private async reembark(world: WorldMap, regionId: number): Promise<void> {
    await this.loadRuins(world.seed);
    this.resetTo(this.mainMenu());
    this.openWorldMap(world);
    const top = this.top();
    if (top instanceof WorldMapScreen) top.focus(regionId);
    this.render();
  }

  async openLegends(): Promise<void> {
    const records = await this.legends?.list() ?? [];
    if (this.top() instanceof LegendScreen) return;
    this.pushScreen(new LegendScreen(records, { strings: this.strings, registry: this.registry, back: () => { this.popScreen(); this.render(); } }));
    this.render();
  }

  /** The header's play time: the simulated time since the embark, at 1× (D-083). */
  private playTimeSeconds(): number {
    const world = this.host.world;
    return Math.max(0, world.calendar.tick - world.fortress.embarkTick) / SIM_TICKS_PER_SECOND;
  }

  /** The header thumbnail: 48×27 map cells of the surface around the wagon (or the map centre). */
  thumbnail(): SaveThumbnail {
    const readers = this.host.readers;
    const map = readers.map;
    const arrival = this.host.headless.arrival;
    const cx = arrival === null ? Math.floor(map.w / 2) : arrival.wagon.x;
    const cy = arrival === null ? Math.floor(map.h / 2) : arrival.wagon.y;
    const z = arrival === null ? START_Z : arrival.wagon.z;
    const view: ViewState = {
      camX: Math.max(0, Math.min(Math.max(0, map.w - THUMBNAIL_COLS), cx - Math.floor(THUMBNAIL_COLS / 2))),
      camY: Math.max(0, Math.min(Math.max(0, map.h - THUMBNAIL_ROWS), cy - Math.floor(THUMBNAIL_ROWS / 2))),
      z,
      sidebarOpen: false,
      cursor: null,
    };
    const cells = this.compositor.compose(readers, view, THUMBNAIL_COLS, THUMBNAIL_ROWS + LOG_ROWS + STATUS_ROWS);
    const bytes = new Uint8Array(THUMBNAIL_COLS * THUMBNAIL_ROWS * 10);
    const out = new DataView(bytes.buffer);
    let at = 0;
    for (let r = 0; r < THUMBNAIL_ROWS; r += 1) {
      for (let c = 0; c < THUMBNAIL_COLS; c += 1) {
        const i = r * cells.cols + c;
        out.setUint16(at, cells.glyph[i] as number, true);
        out.setInt32(at + 2, cells.fg[i] as number, true);
        out.setInt32(at + 6, cells.bg[i] as number, true);
        at += 10;
      }
    }
    return { cols: THUMBNAIL_COLS, rows: THUMBNAIL_ROWS, cells: bytesToBase64(bytes) };
  }

  /** What a save has besides the game: the screen's own section, the time played, the picture and the page's release. */
  private savedBeside(): { ui: SaveSection; playTimeSeconds: number; thumbnail: SaveThumbnail; release?: number } {
    const release = this.saves?.release ?? null;
    return { ui: this.uiSection(), playTimeSeconds: this.playTimeSeconds(), thumbnail: this.thumbnail(), ...(release === null ? {} : { release }) };
  }

  /**
   * Save the running game under `id`. Its sections are taken between ticks; compression, storage and the trying of it follow.
   */
  saveAs(kind: SaveKind, id: string | Promise<string>, end?: SaveEnd): Promise<void> {
    const saves = this.saves;
    // 24 § Playground: a playground is never saved; the save keys say so.
    if (this.host.started && this.host.playground !== null) {
      this.lastSavedLine = this.strings.get('ui.playground.not_saved');
      this.note('note', this.lastSavedLine);
      this.fortress.notice(this.lastSavedLine);
      return Promise.resolve();
    }
    if (saves === null || !this.host.started) return Promise.resolve();
    // An ended fortress is looked at, not played: a manual save of it would be one that plays on.
    const ended = this.viewOnlyLine();
    if (ended !== null && kind === 'manual') {
      this.fortress.notice(ended);
      return Promise.resolve();
    }
    const blob = this.host.save({ kind, ...this.savedBeside(), ...(end === undefined ? {} : { end }) });
    return this.written([blob], [Promise.resolve(id)], this.savedNow());
  }

  /**
   * The moment a save is taken, for when it is written: it is then the running fortress's last save, and the status row says
   * so (T-1793: it is no news for the log), unless another game has begun meanwhile.
   */
  private savedNow(): SavedMoment {
    const game = this.host.headless;
    const tick = this.host.readers.calendar.tick;
    const commands = this.host.commandCount;
    const line = this.strings.get('ui.save.saved', { fortress: this.host.world.fortress.name, date: formatDate(tick) });
    let before = { tick: this.lastSaveTick, commands: this.lastSaveCommands };
    return {
      done: () => {
        if (this.host.headless === game) {
          before = { tick: this.lastSaveTick, commands: this.lastSaveCommands };
          this.lastSaveTick = tick;
          this.lastSaveCommands = commands;
          this.fortress.notice(line);
        }
        return line;
      },
      undo: () => {
        if (this.host.headless !== game || this.lastSaveTick !== tick || this.lastSaveCommands !== commands) return;
        this.lastSaveTick = before.tick;
        this.lastSaveCommands = before.commands;
      },
    };
  }

  /** `F5` quick save: a manual save (`manual-<unixMs>`). */
  quickSave(): Promise<void> {
    return this.saveAs('manual', manualSaveId(Date.now()));
  }

  /** `F9` quick load, "with confirmation" (`c_quickload`): the newest manual save (D-083). */
  quickLoad(): Promise<void> {
    return this.track(
      (async (): Promise<void> => {
        const id = this.saves === null ? null : await newestManualId(this.saves);
        if (id === null) {
          this.note('note', this.strings.get('ui.save.no_quick'));
          this.fortress.notice(this.strings.get('ui.save.no_quick'));
          this.render();
          return;
        }
        if (this.top() instanceof ConfirmScreen) return;
        this.confirm('c_quickload', {}, (yes) => {
          if (yes) void this.loadSave(id);
        });
      })(),
    );
  }

  /** Push a confirmation dialog; the answer pops it. */
  confirm(id: string, params: Readonly<Record<string, string | number>>, answer: (yes: boolean) => void): void {
    const dialog = new ConfirmScreen(this.registry, this.strings, id, params, (yes) => {
      if (this.top() === dialog) this.popScreen();
      answer(yes);
      this.render();
    });
    this.pushScreen(dialog);
    this.render();
  }

  /** Push the `text_input` dialog; the answer (null when cancelled) pops it. */
  prompt(spec: TextInputSpec, answer: (text: string | null) => void): void {
    const dialog = new TextInputScreen(spec, this.strings, (text) => {
      if (this.top() === dialog) this.popScreen();
      answer(text);
      this.render();
    });
    this.pushScreen(dialog);
    this.render();
  }

  /**
   * The labor manager over the fortress (`ui-screens/panels.md` § Labor manager, U-06). The
   * simulation keeps its speed under it; its commands apply at the next command phase.
   */
  openLaborManager(open: LaborManagerOpen = {}): void {
    if (!this.host.started || this.top() !== FORTRESS) return;
    const screen = new LaborManagerScreen({
      readers: this.host.readers,
      registry: this.registry,
      strings: this.strings,
      submit: (command) => this.host.submit(command),
      back: () => {
        if (this.top() === screen) this.popScreen();
        this.render();
      },
    }, open);
    this.pushScreen(screen);
    this.render();
  }

  /** The far map over the fortress, on a place (`ui-screens/menus-and-world.md` § Far places); the simulation keeps its speed under it. */
  openFarMap(place = ''): void {
    const world = this.host.started ? this.host.worldMap : null;
    if (world === null || this.top() !== FORTRESS) return;
    const screen = new FarMapScreen({
      world,
      hall: this.host.world.fortress.regionId,
      readers: this.host.readers,
      registry: this.registry,
      strings: this.strings,
      palette: this.palette,
      compositor: this.worldMapCompositor,
      ...(this.host.viewOnly ? {} : { send: (key: string, scouts: boolean) => this.openSendSortie(key, scouts) }),
      back: () => {
        if (this.top() === screen) this.popScreen();
        this.render();
      },
    }, place);
    this.pushScreen(screen);
    this.render();
  }

  /** The threads of every screen's trial fights: made ready with the raids panel, gone when nobody has asked for a while. */
  private readonly trialFights = new FightRunner({ restMs: FIGHT_REST_MS });

  /** The raids panel is open and a raid could be sent: a send screen may follow. */
  private readyTrials(): void {
    if (this.host.viewOnly || !this.host.readers.has('27')) return;
    const sorties = this.host.readers.of<SortiesReader>('27');
    const place = sorties.seen().find((p) => p.empty === undefined && p.known !== 'rumoured');
    const squad = sorties.choices().squads.find((q) => q.goes.length > 0);
    if (sorties.current() !== undefined || place === undefined || squad === undefined) return;
    const trials = new SortieTrials(this.host.headless);
    const order: SortieOrder = { place: place.key, way: 'storm', squads: [squad.id], members: [], hands: [], beasts: [], first: [], turnBack: 'third', confirmed: [] };
    const input = trials.record(order);
    this.trialFights.ready(input === null ? null : { input, patch: trials.patch(order, 1) });
  }

  /**
   * The send screen for a far place, over the fortress or the far map (`ui-screens/menus-and-world.md` §
   * Sending a raid). The hall stands still behind it: the trial fights are of the party as it is now.
   */
  openSendSortie(place: string, scouts: boolean): void {
    if (!this.host.started || this.host.viewOnly || (this.top() !== FORTRESS && !(this.top() instanceof FarMapScreen))) return;
    if (!this.host.readers.has('27') || this.host.readers.of<SortiesReader>('27').seenPlace(place) === undefined) return;
    const speed = this.host.speed();
    this.host.setSpeed(0);
    const reckoner = new TrialRunner(new SortieTrials(this.host.headless), this.trialFights, { shared: true });
    const unhook = reckoner.onChange(() => this.render());
    const close = (): void => {
      if (this.top() !== screen) return;
      unhook();
      reckoner.close();
      this.popScreen();
      this.host.setSpeed(speed);
    };
    const screen: SendSortieScreen = new SendSortieScreen({
      readers: this.host.readers,
      registry: this.registry,
      strings: this.strings,
      reckoner,
      siteLacks: () => this.siteLacks(),
      submit: (command) => this.host.submit(command),
      confirm: (id, params, answer) => this.confirm(id, params, answer),
      back: () => {
        close();
        this.render();
      },
      sent: () => {
        close();
        if (this.top() instanceof FarMapScreen) this.popScreen();
        this.render();
      },
    }, place, scouts);
    this.pushScreen(screen);
    this.render();
  }

  /** A muster's question waits until the page over the fortress is closed. */
  private musterLater = false;
  /** The hall's speed as that question came. */
  private musterSpeed: Speed = 0;

  /**
   * Somebody has not come to the muster (`ui-screens/menus-and-world.md` § Somebody is missing): the question over the
   * fortress. The hall stands still behind it and goes on at its old speed once it is answered; put off, it stays still.
   */
  openMuster(): void {
    const late = this.musterLater;
    this.musterLater = false;
    if (!this.host.started || this.host.viewOnly) return;
    const sortie = musterAsked(this.host.readers);
    if (sortie?.muster === undefined) return;
    const speed = late ? this.musterSpeed : this.host.speed();
    this.host.setSpeed(0);
    if (this.top() !== FORTRESS) {
      this.musterLater = true;
      this.musterSpeed = speed;
      return;
    }
    const { here } = sortie.muster;
    const reckoner = new TrialRunner(new SortieTrials(this.host.headless, sortie.members.filter((id) => here.includes(id))), this.trialFights, { shared: true });
    const unhook = reckoner.onChange(() => this.render());
    const screen: MusterScreen = new MusterScreen({
      readers: this.host.readers,
      registry: this.registry,
      strings: this.strings,
      reckoner,
      submit: (command) => this.host.submit(command),
      back: (answered) => {
        if (this.top() !== screen) return;
        unhook();
        reckoner.close();
        this.popScreen();
        if (answered) this.host.setSpeed(speed);
        this.render();
      },
    });
    this.pushScreen(screen);
    this.render();
  }

  /**
   * The tale of a raid over the fortress, and its fight fought again (`ui-screens/menus-and-world.md` § A tale).
   * The hall stands still behind it; the fight has a world, a camera and painters of its own, and its events go to them alone.
   */
  openTale(sortieId: number): void {
    if (!this.host.started || this.top() !== FORTRESS || !this.host.readers.has('27')) return;
    const sorties = this.host.readers.of<SortiesReader>('27');
    if (sorties.sent().find((s) => s.id === sortieId)?.tale === undefined) return;
    const speed = this.host.speed();
    this.host.setSpeed(0);
    const close = (): void => {
      if (this.top() !== screen) return;
      show?.close();
      this.taleHeard = null;
      this.sounds.reset();
      this.popScreen();
      this.host.setSpeed(speed);
    };
    const region = sorties.place(sorties.sent().find((s) => s.id === sortieId)?.order.place ?? '')?.region;
    const { show, picture } = this.taleFight(sorties.taleFight(sortieId), region === undefined ? undefined : this.host.worldMap?.regions[region]?.biome);
    const screen: TaleScreen = new TaleScreen({
      readers: this.host.readers,
      registry: this.registry,
      strings: this.strings,
      show,
      picture,
      reducedMotion: () => this.userSettings.reducedMotion || this.forceReducedMotion,
      ...(this.host.viewOnly ? {} : { keep: (on: boolean) => { this.host.submit({ type: 'KeepTale', sortieId, on }); } }),
      back: () => {
        close();
        this.render();
      },
      wrote: () => this.uiSound('quill'),
      other: (id) => {
        close();
        this.openTale(id);
      },
    }, sortieId);
    if (show !== null && picture !== null) this.taleHeard = { screen, readers: () => show.picture, map: () => picture.place };
    else this.uiSound('quill');
    this.sounds.reset();
    this.pushScreen(screen);
    this.render();
  }

  /** The fight of a tale and the map it is seen on; none for a tale without one, or of a record this version cannot make a map of. */
  private taleFight(fight: TaleFight | undefined, biome?: string): { readonly show: TaleFightShow | null; readonly picture: TaleMap | null } {
    if (fight === undefined) return { show: null, picture: null };
    const onto: { map: TaleMap | null } = { map: null };
    let show: TaleFightShow;
    try {
      show = new TaleFightShow(fight, { registry: this.registry, strings: this.strings, changed: () => this.render(), events: (events) => {
        onto.map?.onEvents(events);
        this.sounds.onEvents(events);
      }, ...(biome === undefined ? {} : { biome }) });
    } catch {
      return { show: null, picture: null };
    }
    onto.map = new TaleMap({
      registry: this.registry,
      palette: this.palette,
      ctx: this.surface.ctx,
      createCanvas: this.createCanvas,
      masks: () => this.atlas.glyphMasks(),
      cellPx: () => this.atlas.cellPx,
      kit: () => (this.mapPainter === null ? null : graphicsKit()),
      atlas: () => (this.mapPainter as IsoMapPainter).spriteAtlas(),
      readers: () => show.picture,
      reducedMotion: () => this.userSettings.reducedMotion || this.forceReducedMotion,
    });
    return { show, picture: onto.map };
  }

  /** What the hall's site lacks (02 § What a site has and lacks); worked out once a fortress. */
  private siteLacks(): readonly string[] {
    const world = this.host.started ? this.host.worldMap : null;
    if (world === null) return [];
    const regionId = this.host.world.fortress.regionId;
    if (this.lacksOf?.world !== world || this.lacksOf.regionId !== regionId) {
      this.lacksOf = { world, regionId, lacks: siteSignature(localMapSpec(world, regionId, this.registry), this.registry).lacks };
    }
    return this.lacksOf.lacks;
  }

  /** Load a stored save and switch to its fortress, paused (`save-format.md` § Load procedure step 6). */
  loadSave(id: string): Promise<void> {
    const saves = this.saves;
    if (saves === null) return Promise.resolve();
    return this.track(
      (async (): Promise<void> => {
        /** The save, where it was read whole and did not load. */
        let read: Uint8Array | null = null;
        try {
          const blob = await saves.read(id);
          if (blob === undefined) {
            // §4.2: a listed save whose data is gone says so.
            this.loadFault('alert', this.strings.get('ui.load.unreadable_save'));
            return;
          }
          saves.checkRelease(blob);
          await this.working(this.strings.get('ui.busy.load'));
          let loaded: LoadedGame;
          try {
            loaded = await this.host.load(blob);
          } catch (error) {
            read = blob;
            throw error;
          }
          this.busy = null;
          this.enterLoaded(loaded);
          if (this.listing.find((s) => s.id === id)?.proof !== 'good') await saves.mark(id, blob, 'good');
          this.lastSaveId = id;
          this.lastSaveTick = this.host.readers.calendar.tick;
          this.lastSaveCommands = 0;
          this.badTold = false;
        } catch (error) {
          // `persistence.md` § Failure handling: the save's fault in the player's words (`ui.load.error.*`).
          const { newer, reason } = await this.saveFault(error);
          this.busy = null;
          const at = this.listing.findIndex((s) => s.id === id);
          const row = this.listing[at];
          // A save of a newer version is whole, and so is one the store did not give: the row stays as it is.
          if (row !== undefined && !newer && error instanceof WordedError) this.listing[at] = { ...row, unreadable: reason };
          const failed = this.strings.get('ui.load.failed', { reason });
          if (newer || !isDamage(error)) this.loadFault('danger', failed);
          else {
            if (read !== null) await saves.mark(id, read, 'bad');
            const other = this.otherSave(row);
            this.loadFault('danger', `${failed}. ${other}`, `${failed}\n${other} ${this.strings.get('ui.load.report', { url: REPORT_URL })}`);
          }
          // The page is to be loaded again, and there is a hall in it.
          if (newer && this.host.started && !this.host.viewOnly) this.note('danger', this.strings.get('ui.part.save_first'), 'ui.part.save_first');
        }
      })(),
    );
  }

  /**
   * Why a save did not open, in the player's words. A page opened before an update does not know all that a newer version
   * saves, and such a save may look damaged to it: where the site has a newer release, that is the reason given.
   */
  private async saveFault(error: unknown): Promise<{ readonly newer: boolean; readonly reason: string }> {
    const newer = (error instanceof WordedError && error.key === NEWER_KEY) || (isDamage(error) && (await this.siteNow?.()) === 'newer');
    return { newer, reason: newer ? this.strings.get(NEWER_KEY) : errorWords(this.strings, error) };
  }

  /** In place of a damaged save: the one of the same hall to open, the last that is known to load before one nobody has tried. */
  private otherSave(damaged: SaveListing | undefined): string {
    const others = this.listing.filter((s) => damaged !== undefined && s.id !== damaged.id && s.kind !== 'final' && s.unreadable === undefined
      && s.proof !== 'bad' && s.fortress === damaged.fortress && s.seed === damaged.seed).sort(newestFirst);
    const other = others.find((s) => s.proof === 'good') ?? others[0];
    return other === undefined ? this.strings.get('ui.load.no_other') : this.strings.get('ui.load.other', { save: formatDate(other.tick) });
  }

  /** Say why a save did not open: in the fortress's log, and on the Load screen (`there`, where it says more) or the main menu when one stands there. */
  private loadFault(severity: 'alert' | 'danger', text: string, there = text): void {
    this.note(severity, text, 'ui.load.failed');
    const top = this.top();
    if (top instanceof LoadScreen) top.setMessage(there);
    else if (top instanceof MainMenuScreen) this.menuFault = text;
    this.render();
  }

  /** The loaded game on screen: its `ui` section restored, the log tail back, paused. */
  enterLoaded(loaded: LoadedGame): void {
    this.fortress.clearHistory();
    this.sidebarWas = null;
    this.sidebarCamera = null;
    this.layoutPending = true;
    this.subscribe();
    this.finished = loaded.header.kind === 'final';
    this.finalEnd = loaded.header.kind === 'final' ? finalEndOf(loaded.header) : null;
    this.autosaveDue = null;
    // A trading session's screen reads the game it was opened in.
    this.tradeHidden = false;
    this.tradeScreen = null;
    this.fortress.resetSession();
    if (loaded.ui !== null) {
      this.fortress.log.lines.push(...fromSaved(this.ui, loaded.ui as SavedUiState));
      // The saved zoom is the one that was in effect; the window fits again from the setting.
      this.resize(this.surface.cssWidth, this.surface.cssHeight);
    } else this.fortress.resetHints();
    // Look shows a tile, a creature or an item, and the Workshop, Building and Depot panels one
    // building, that the save does not hold: a load opens without them, on the centre the save was
    // made on (the map view is wider with the sidebar shut).
    let centre: { x: number; y: number; z: number } | null = null;
    if (this.ui.panel !== null && SUBJECT_PANELS.includes(this.ui.panel)) {
      const open = computeLayout(this.cols, this.rows, true).map;
      centre = { x: this.ui.camX + Math.floor(open.cols / 2), y: this.ui.camY + Math.floor(open.rows / 2), z: this.ui.z };
      this.fortress.openPanel(null);
    }
    this.resetTo(FORTRESS);
    this.host.setSpeed(0);
    this.clampCamera();
    this.render();
    if (centre !== null) {
      // The save's own centre, not framed (23 § Graphical mode › Camera: a load is not framed).
      this.mapView.centreOn(centre, true);
      this.render();
    }
  }

  /** The Load screen's rows, from the headers only (`persistence.md` § Storage). */
  private async refreshListing(): Promise<void> {
    if (this.saves === null) return;
    const rows = await this.saves.list();
    this.listing = rows.map((row): SaveListing => listingOf(row.id, row.header, row.writtenAt, row.proof));
    // The main menu may lie under the Load screen: its Continue names the save that is there now.
    this.newest = this.newestLineOf(rows);
    if (this.top() instanceof LoadScreen) this.render();
  }

  /** `Load` (main menu, 24 § Screens outside the fortress). */
  async openLoad(): Promise<void> {
    await this.refreshListing();
    const forgets = (await this.keeper?.mayForget()) === true;
    // Asked for twice before it stood (a double click): it opens once.
    if (this.top() instanceof LoadScreen) return;
    const screen = new LoadScreen(
      {
        saves: () => this.listing,
        forgets: () => forgets,
        load: (id) => this.loadFromList(id),
        remove: (id) => {
          const row = this.listing.find((s) => s.id === id);
          this.confirm('c_delete_save', { save: row === undefined ? id : `${row.fortress} (${id})` }, (yes) => {
            const saves = this.saves;
            if (!yes || saves === null) return;
            void this.track(saves.delete(id).then(() => this.refreshListing()));
          });
        },
        exportSave: (id) => void this.exportSave(id),
        importSave: () => void this.importSave(),
        back: () => {
          this.popScreen();
          this.render();
        },
      },
      this.keymap,
      this.strings,
    );
    this.pushScreen(screen);
    this.render();
  }

  /**
   * The Load screen's `Load`. 24 § Confirmations: where unsaved play would be lost any save asks so (`c_load`);
   * where none would, a snapshot alone asks (`c_load_snapshot`, "The current game continues to exist as its own
   * saves"); `{season}` is the season the snapshot was taken in.
   */
  private loadFromList(id: string): void {
    const row = this.listing.find((s) => s.id === id);
    const go = (yes: boolean): void => { if (yes) void this.loadSave(id); };
    if (this.losesPlay()) this.confirm('c_load', { time: formatDate(this.savedAtTick()) }, go);
    else if (row?.kind === 'snapshot') this.confirm('c_load_snapshot', { season: SEASON_NAMES[seasonOf(row.tick)] as string }, go);
    else go(true);
  }

  /** `persistence.md` § Export and import: the container, unchanged, as `<slug>-y<year>-<season>.deepholm`. */
  async exportSave(id: string): Promise<void> {
    if (this.saves === null || this.files === null) return;
    const blob = await this.saves.read(id);
    // The header the store lists: a container of a newer version is not opened.
    const header = (await this.saves.list()).find((s) => s.id === id)?.header;
    if (blob === undefined || header === undefined) return;
    this.files.download(exportFileName(header.fortress, header.calendar.year, header.calendar.season, header.calendar.day), blob);
  }

  /** Import: pick a file, then {@link importBlob}. */
  async importSave(): Promise<void> {
    if (this.saves === null || this.files === null) return;
    const blob = await this.files.pick('.deepholm');
    if (blob === null) return;
    try {
      const id = await this.importBlob(blob);
      // The save just imported is the one to open: the Load screen's cursor moves to it.
      const top = this.top();
      if (top instanceof LoadScreen) {
        top.selected = id;
        top.setMessage(null);
        this.render();
      }
    } catch (error) {
      const message = (await this.saveFault(error)).reason;
      this.note('alert', this.strings.get('ui.load.import_failed', { reason: message }), 'ui.load.import_failed');
      if (this.top() instanceof LoadScreen) {
        (this.top() as LoadScreen).setMessage(this.strings.get('ui.load.import_failed', { reason: message }));
        this.render();
      }
    }
  }

  /** "Import reads a file, validates magic and version, checks the content hash … and stores it as a manual save." */
  async importBlob(blob: Uint8Array): Promise<string> {
    const saves = this.saves;
    if (saves === null) throw new WordedError('no save store', 'ui.load.error.no_store');
    saves.checkRelease(blob);
    await validateImport(blob, this.registry);
    const id = manualSaveId(Date.now());
    await saves.write(id, blob);
    await this.refreshListing();
    // Its row says so if it does not load.
    if (this.prover !== undefined) this.trying = this.prover.prove([id]).then(() => this.refreshListing()).catch(() => undefined);
    return id;
  }

  /** `Continue`: loads the save written last that is not a final one (an ended fortress's view-only save). */
  async continueNewest(): Promise<void> {
    if (this.saves === null) return;
    const newest = newestPlayable(await this.saves.list());
    if (newest === null) return;
    await this.loadSave(newest.id);
  }

  /** `Home`: center on the built hearth, falling back to the arrival wagon. */
  home(): void {
    if (!this.host.started) return;
    const buildings = this.host.readers.of<BuildingsReader>('14');
    const hearth = buildings.get(buildings.hearth());
    if (hearth?.state === 'built') {
      const map = this.host.headless.map;
      this.centerOn(map.xOf(hearth.origin), map.yOf(hearth.origin), map.zOf(hearth.origin));
      this.render();
      return;
    }
    const arrival = this.host.headless.arrival;
    if (arrival === null) this.centerOnMap();
    else this.centerOn(arrival.wagon.x, arrival.wagon.y, arrival.wagon.z);
    this.render();
  }

  /**
   * One zoom level in or out: in glyph mode a cell size of `ZOOM_LEVELS`, the grid refitting to the
   * canvas; in graphics mode a level of `ISO_ZOOM_LEVELS`, keeping the ground under the canvas px `pointer`.
   */
  zoomBy(delta: number, pointer?: { x: number; y: number }): void {
    if (this.isoView !== null && this.top() === FORTRESS && this.host.started) {
      this.isoView.zoom(delta < 0 ? -1 : 1, pointer);
      this.redraw();
      return;
    }
    const requested = this.userSettings.zoom;
    const from = requested === 'auto' ? this.ui.zoom : requested;
    const at = ZOOM_LEVELS.indexOf(from as (typeof ZOOM_LEVELS)[number]);
    const next = ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, (at < 0 ? 1 : at) + delta))] as number;
    if (next === from && requested !== 'auto') return;
    if (next === this.ui.zoom && requested === 'auto') return;
    this.userSettings.zoom = next;
    this.persistSettings();
    this.resize(this.surface.cssWidth, this.surface.cssHeight);
    this.render();
  }

  /** The screen on top of the stack. */
  get screen(): ScreenId {
    const top = this.top();
    return top === FORTRESS ? 'fortress' : top.id;
  }

  /** The UI screen object on top, or `null` for the fortress. */
  get topScreen(): Screen | null {
    const top = this.top();
    return top === FORTRESS ? null : top;
  }

  private readonly appEvents = new EventListeners();

  /** Events before a fortress exists, notably 01's completed world generation. */
  onAppEvents(listener: EventListener): Unsubscribe {
    return this.appEvents.add(listener);
  }

  private top(): StackEntry {
    return this.stack[this.stack.length - 1] as StackEntry;
  }

  pushScreen(screen: Screen | 'fortress'): void {
    this.stack.push(screen);
  }

  popScreen(): void {
    if (this.stack.length > 1) this.stack.pop();
    // A question that came while another page lay over the fortress is asked now.
    if (this.musterLater && this.top() === FORTRESS) this.openMuster();
  }

  /** Replace the whole stack with one screen. */
  resetTo(screen: Screen | 'fortress'): void {
    if (screen !== FORTRESS) this.fortress.clearHistory();
    // Leaving the fortress, a load or a new game ends the tutorial (§ Tutorial, The end).
    this.tutorial = null;
    this.stack.length = 0;
    this.stack.push(screen);
  }

  /** `simulation-core.md` § Startup sequence steps 3 to 5 for the `flat-test` world. */
  async start(spec: { seed?: string; embark?: NewGameSpec['embark'] } = {}): Promise<void> {
    await this.host.newGame({ seed: spec.seed ?? this.seed, ...(spec.embark === undefined ? {} : { embark: spec.embark }) });
    this.neverSaved();
    this.fortress.clearHistory();
    this.fortress.resetSession();
    this.fortress.resetHints();
    this.subscribe();
    this.sidebarWas = null;
    this.sidebarCamera = null;
    this.resetTo(FORTRESS);
    this.centerOnMap();
    if (this.host.headless.arrival !== null) this.fortress.showFirstHint();
    this.render();
  }

  /** The `ui` save section (`save-format.md` § Sections; `system-state.md` § UiState). */
  uiSection(): SaveSection {
    return jsonSection('ui', toSaved(this.ui, this.hallLines()));
  }

  /** The log's lines without the page's own. */
  private hallLines(): LogLine[] {
    return this.fortress.log.lines.filter((line) => !PAGE_LINES.has(line.key ?? ''));
  }

  // ---------- the screens outside the fortress (T-M1-12) ----------

  /** The first screen of a normal start (24 § Screens outside the fortress). */
  /** `from`: the front's menu, taken over as it stands: its row, and its line of the newest save, read a moment ago. */
  async showMainMenu(from?: Pick<Front, 'newestLine'> & { readonly menu: { readonly selected: string } }): Promise<void> {
    this.newest = from === undefined ? await this.newestSaveSummary() : from.newestLine;
    this.menuFault = null;
    const menu = this.mainMenu();
    if (from !== undefined) menu.selected = from.menu.selected;
    this.resetTo(menu);
    this.render();
  }

  /** Go on from the front (`front.ts`), at its menu: its keys and where the pointer is, then what was chosen there. */
  goOnFrom(front: Pick<Front, 'keys' | 'pointerAt' | 'chosen'>): void {
    if (front.pointerAt !== null) this.pointerMove(front.pointerAt);
    for (const key of front.keys) this.handleKey(key);
    const top = this.top();
    if (front.chosen !== null && top instanceof MainMenuScreen) top.choose(front.chosen);
  }

  /**
   * Whether the intro plays at this launch (`ui-screens/menus-and-world.md` § Intro): the setting
   * `always`, or `first time` before it has played at a launch. Playing it at launch is saved.
   */
  introAtLaunch(): boolean {
    const settings = this.userSettings;
    const play = settings.intro === 'always' || (settings.intro === 'first time' && !settings.introSeen);
    if (play && !settings.introSeen) {
      settings.introSeen = true;
      this.persistSettings();
    }
    return play;
  }

  /** The intro of the chosen style, over nothing; when it ends or is skipped, the main menu. */
  openIntro(): void {
    const film = this.userSettings.introStyle === 'deep'
      ? deepFilm(this.registry.derived<DeepIntroDef>('deepIntro'), this.strings)
      : hallFilm(this.registry.derived<IntroDef>('intro'), this.strings);
    // Reduced motion shows the title still (24 § Accessibility and comfort); the intro follows the
    // setting alone, not the test build's forced drawing, so a test build's `?intro=on` plays it.
    this.resetTo(new IntroScreen({ now: () => Date.now(), done: () => void this.showMainMenu(), still: () => this.userSettings.reducedMotion }, film));
    this.render();
  }

  private async newestSaveSummary(): Promise<string | null> {
    if (this.saves === null) return null;
    try {
      return this.newestLineOf(await this.saves.list());
    } catch {
      return null;
    }
  }

  private newestLineOf(rows: Awaited<ReturnType<SaveManager['list']>>): string | null {
    const newest = newestPlayable(rows);
    return newest === null ? null : this.strings.get('ui.menu.continue_sub', { fortress: newest.header.fortress, year: newest.header.calendar.year });
  }

  mainMenu(): MainMenuScreen {
    return new MainMenuScreen(
      {
        newestSave: () => this.newest,
        newWorld: () => this.newWorld(),
        continueGame: () => void this.continueNewest(),
          available: (entry) => (entry === 'load' && this.saves !== null) || (entry === 'legends' && this.legends !== null) || entry === 'settings' || entry === 'intro',
          open: (entry) => {
            if (entry === 'load') void this.openLoad();
            if (entry === 'legends') void this.openLegends();
            if (entry === 'settings') this.openSettings();
            if (entry === 'intro') this.openIntro();
            if (entry === 'tutorial') void this.startTutorial();
            if (entry === 'playground') this.openPlayground();
            if (entry === 'reload') (globalThis as { location?: { reload(): void } }).location?.reload();
        },
        notice: () => {
          const text = this.graphicsTrouble?.text ?? this.menuFault;
          return text === null ? null : { text, bad: true };
        },
        // At the menu nothing is lost by it. Without a line the page would be gone, so then the display key is the way on.
        reloads: () => this.graphicsTrouble !== null && this.graphicsTrouble.why !== 'offline',
      },
      this.keymap,
      this.strings,
    );
  }

  /**
   * `New world`: world generation, after the tutorial has been offered once (`c_tutorial`, default
   * Yes) when this app offers it (`ui-screens/menus-and-world.md` § Main menu).
   */
  newWorld(): void {
    if (!this.offerTutorial || this.userSettings.tutorialOffered) {
      this.openWorldGen();
      return;
    }
    this.tutorialKnown();
    this.confirm('c_tutorial', {}, (yes) => {
      if (yes) void this.startTutorial();
      else this.openWorldGen();
    });
  }

  /** The player has heard of the tutorial, asked or by the menu: New world asks no more (T-1791). */
  private tutorialKnown(): void {
    if (this.userSettings.tutorialOffered) return;
    this.userSettings.tutorialOffered = true;
    this.persistSettings();
  }

  /**
   * The tutorial (`ui-screens/menus-and-world.md` § Tutorial): the standard world of
   * `TUTORIAL_WORLD_SEED`, an embark with the default preset on the region the rule ranks first,
   * and the tutorial's box over the fortress screen.
   */
  async startTutorial(): Promise<void> {
    this.tutorialKnown();
    await this.working(this.strings.get('ui.busy.tutorial'));
    let world: WorldMap;
    let regionId: number;
    try {
      world = generate(TUTORIAL_WORLD_SEED, WORLD_SIZE_STANDARD, this.registry);
      this.appEvents.deliver([worldGeneratedEvent(world)]);
      regionId = tutorialRegion(world, this.registry);
    } finally {
      this.busy = null;
    }
    this.tutorialStarts = true;
    try {
      await this.embarkRegion(world, regionId);
    } finally {
      this.tutorialStarts = false;
    }
    this.tutorial = new Tutorial(this.registry.derived<readonly TutorialStep[]>('tutorial'), this.strings, this.keymap);
    this.tutorialInput = true;
    this.render();
  }

  /** The main menu's `Playground`: the menu of its sites (24 § Playground). */
  openPlayground(): void {
    this.pushScreen(new PlaygroundMenuScreen({
      terrains: PLAYGROUND_TERRAINS,
      start: (terrain) => { if (isPlaygroundTerrain(terrain)) void this.startPlayground(terrain); },
      back: () => this.popScreen(),
    }, this.keymap, this.strings));
    this.render();
  }

  /**
   * A playground on a site of `terrain` (24 § Playground): the fortress screen, paused, over a map
   * with no creatures whose tools act at once; the view on the map's centre, at its surface or, for
   * `rock`, in the rock under it.
   */
  async startPlayground(terrain: PlaygroundTerrain): Promise<void> {
    await this.working(this.strings.get('ui.busy.playground'));
    try {
      await this.host.newPlayground(terrain, this.registry);
      this.neverSaved();
      this.subscribe();
    } finally {
      this.busy = null;
    }
    this.tutorial = null;
    this.enterFortress();
    const start = this.host.playground?.start();
    if (start !== undefined) this.centerOn(start.x, start.y, start.z);
    this.render();
  }

  /** The tutorial's step for the tests and the e2e hook, or null when none runs. */
  tutorialState(): { step: string | null; index: number; total: number } | null {
    const t = this.tutorial;
    return t === null ? null : { step: t.step?.id ?? null, index: t.index, total: t.steps.length };
  }

  /** Check the tutorial's step after a key or a click, and every `TUTORIAL_CHECK_MS` otherwise. */
  private checkTutorial(): void {
    const tutorial = this.tutorial;
    if (tutorial === null || !this.host.started) return;
    const now = Date.now();
    if (!this.tutorialInput && now - this.tutorialCheckedAt < TUTORIAL_CHECK_MS) return;
    this.tutorialInput = false;
    this.tutorialCheckedAt = now;
    tutorial.update(readTutorialFacts({
      readers: this.host.readers,
      registry: this.registry,
      camX: this.ui.camX,
      camY: this.ui.camY,
      z: this.ui.z,
      viewCols: this.mapCols(),
      viewRows: this.mapRows(),
      lookTile: this.ui.panel === 'look' && this.ui.sidebar ? this.fortress.lookTile() : null,
      speed: this.host.speed(),
      saves: this.manualSaves,
    }));
  }

  /** The tutorial's keys, before the screen's (`F1` skip, `Shift+F1` end). Returns whether the key was one. */
  private tutorialKey(key: KeyPress): boolean {
    const tutorial = this.tutorial;
    if (tutorial === null || this.top() !== FORTRESS || !this.host.started) return false;
    const id = this.keymap.resolve('global', key)?.id;
    if (id === 'tutorial_skip') tutorial.skip();
    else if (id === 'tutorial_end') tutorial.end();
    else return false;
    if (tutorial.ended) this.tutorial = null;
    this.tutorialInput = true;
    this.render();
    return true;
  }

  openWorldGen(): void {
    this.pushScreen(
      new WorldGenScreen(
        {
          randomSeed: () => this.randomSeed(),
          generate: (seed, size, onProgress) => {
            const world = generate(seed, size, this.registry, {
              onProgress: (stage: WorldgenStage, pct: number) => onProgress(stage, pct),
            });
            this.appEvents.deliver([worldGeneratedEvent(world)]);
            return world;
          },
          back: () => this.popScreen(),
          continueTo: (world) => this.openWorldMap(world),
        },
        this.keymap,
        this.strings,
        this.worldMapCompositor,
      ),
    );
    this.render();
  }

  openWorldMap(world: WorldMap): void {
    // Read each time: another fortress may have ended on this world since.
    void this.loadRuins(world.seed).then(() => this.render());
    this.pushScreen(
      new WorldMapScreen(
        world,
        {
          embark: (w, regionId) => this.openEmbark(w, regionId),
          back: () => this.popScreen(),
          ruins: (regionId) => (this.ruins.seed === world.seed ? this.ruins.byRegion.get(regionId) ?? [] : []),
          roosts: (regionId) => surveyRoosts(localMapSpec(world, regionId, this.registry), this.registry, ruinsOf(world, regionId)),
          // 23 § Animation: the cursor blinks on the presentation clock, steady with Reduced motion.
          animation: () => ({ animFrame: Math.floor(Date.now() / FLUID_ANIM_MS), reducedMotion: this.userSettings.reducedMotion || this.forceReducedMotion }),
        },
        this.keymap,
        this.strings,
        this.worldMapCompositor,
        this.registry,
      ),
    );
    this.render();
  }

  /** The embark screen for a region (`ui-screens/embark.md`, T-M1-13). */
  openEmbark(world: WorldMap, regionId: number): void {
    const region = world.regions[regionId];
    if (region === undefined) return;
    this.pendingWorld = world;
    this.pushScreen(
      new EmbarkScreen(
        this.registry,
        world.seed,
        { name: region.name, peril: region.peril, tempC: region.tempC, signature: siteSignature(localMapSpec(world, regionId, this.registry), this.registry) },
        {
          embark: (session) => void this.embarkRegion(world, regionId, { session }),
          back: () => this.popScreen(),
          confirm: (id, params, answer) => this.confirm(id, params, answer),
          now: () => Date.now(),
          prompt: (spec, answer) => this.prompt(spec, answer),
          // The last embark's preset opens the screen (T-672), the testing preset's included.
          ...(this.userSettings.embarkPreset === '' ? {} : { preset: this.userSettings.embarkPreset }),
          rememberPreset: (id) => {
            if (id === this.userSettings.embarkPreset) return;
            this.userSettings.embarkPreset = id;
            this.persistSettings();
          },
          history: this.embarkHistory(world),
          studies: this.studies,
          loadouts: {
            list: () => this.loadouts.list(),
            put: (loadout) => void this.track(this.loadouts.put(loadout)),
            rename: (from, to) => void this.track(this.loadouts.rename(from, to)),
            remove: (name) => void this.track(this.loadouts.remove(name)),
          },
        },
        this.keymap,
        this.strings,
      ),
    );
    this.render();
  }

  /**
   * `Embark` on a region: the local map from its `LocalMapSpec` (03) and 02's arrival with the
   * embark screen's session (or a preset). Arrival step 8: "The app switches to the fortress
   * screen, paused, centered on the wagon at the surface z-level".
   */
  async embarkRegion(world: WorldMap, regionId: number, embark: HeadlessEmbark = 'default'): Promise<void> {
    await this.working(this.strings.get('ui.busy.site'));
    try {
      const spec = localMapSpec(world, regionId, this.registry);
      await this.host.newGame({ seed: world.seed, world: 'local', spec, embark, worldMap: world, studies: this.studies });
      this.neverSaved();
      this.subscribe();
    } finally {
      this.busy = null;
    }
    this.enterFortress();
    // A site where a fortress ended: the log's first line names the last one's ruin.
    const ruin = ruinsOf(world, regionId).at(-1);
    if (ruin !== undefined) this.note('note', this.strings.get('ui.embark.ruin_here', { fortress: ruin.fortress }));
  }

  /** Switch to the fortress screen, paused, centered on the wagon (arrival step 8). */
  enterFortress(): void {
    this.fortress.clearHistory();
    this.busy = null;
    this.tradeHidden = false;
    this.tradeScreen = null;
    this.fortress.resetSession();
    this.fortress.resetHints();
    // The panel that stood open in the last hall is not the new one's.
    this.fortress.openPanel(null);
    this.sidebarWas = null;
    this.sidebarCamera = null;
    this.resetTo(FORTRESS);
    this.host.setSpeed(0);
    const arrival = this.host.headless.arrival;
    if (arrival === null) this.centerOnMap();
    else this.centerOn(arrival.wagon.x, arrival.wagon.y, arrival.wagon.z);
    this.fortress.showFirstHint();
    this.render();
  }

  /** Draw a message and wait until it is on the screen, before a long synchronous step. */
  private async working(message: string): Promise<void> {
    this.busy = message;
    this.render();
    await seen();
  }

  /**
   * Once a frame: a player in a hall is told of a newer release of the site, at most once a day, for a page that stays open stays as it
   * is (`persistence.md` § A page left open over a release). Not in a fight, and not where nothing can be saved.
   */
  updateRelease(nowMs: number, hidden: boolean): void {
    if (hidden) return;
    const good = (): boolean => this.stack[0] === FORTRESS && this.host.started && !this.host.viewOnly && this.host.playground === null && !this.fortress.inFight();
    if (!this.releases.look(nowMs, good)) return;
    this.note('alert', this.strings.get('ui.part.newer_out'), 'ui.part.newer_out');
    this.render();
  }

  /** Once a frame: the world map, while it is on top, looks closer at the site its cursor rests on. */
  updateSiteLook(nowMs: number, hidden: boolean): void {
    const top = this.top();
    if (!hidden && top instanceof WorldMapScreen) top.look(nowMs);
  }

  /** The world map's cursor while it is on top (the e2e hook's `worldMapCursor`). */
  worldMapCursor(): { size: number; x: number; y: number } | null {
    const top = this.top();
    return top instanceof WorldMapScreen ? { size: top.world.size, ...top.cursor } : null;
  }

  /** The world-level reader of the running game's generated world, if any. */
  worldReader(): WorldgenReader | null {
    const top = this.top();
    // Before an embark the world is the world map screen's (the hook's readers read it there).
    if (top instanceof WorldMapScreen || top instanceof EmbarkScreen) {
      const shown = top instanceof WorldMapScreen ? top.world : this.pendingWorld;
      if (shown !== null) return worldReader(shown);
    }
    const map = this.host.started ? this.host.worldMap : null;
    return map === null ? null : worldReader(map);
  }

  // ---------- layout and drawing ----------

  /**
   * The zoom the setting asks for at a canvas size: its level, or the automatic pick (23 § Canvas and
   * cells), which in graphics mode is the interface's scale (the largest that keeps the least grid).
   */
  private requestedZoom(widthPx: number, heightPx: number): number {
    const zoom = this.userSettings.zoom;
    if (zoom !== 'auto') return zoom;
    return this.display === 'graphics' ? graphicsAutoZoom(widthPx, heightPx) : autoZoom(widthPx, heightPx);
  }

  /**
   * A command given while time is paused applies at once, but its events wait for the next tick:
   * the graphical map marks the tiles it names and the events it queued now, so a box designated or
   * a zone drawn while paused shows in the next frame (23 § Graphical mode › Performance).
   */
  private markPaused(command: Command): void {
    const painter = this.mapPainter;
    if (painter?.markPaused === undefined || this.host.speed() !== 0) return;
    const named = command['tiles'];
    const tiles = Array.isArray(named) ? named.filter((t): t is number => typeof t === 'number') : [];
    painter.markPaused(tiles, this.host.pendingEvents?.() ?? []);
  }

  /** Fit the grid to the canvas and rebuild the atlas when the cell size changed. */
  resize(cssWidth: number, cssHeight: number, dpr = this.surface.pixelRatio): void {
    // A resize keeps the view's centre tile (23 § Camera). Graphics mode's view keeps its own; the
    // glyph camera, a top-left tile, is moved by half the change of the map view's cells.
    const before = this.isoView === null && this.host.started && this.cols > 0 ? this.mapGrid() : null;
    const held = this.resizeCentre;
    const centre =
      before === null
        ? null
        : held !== null && held.camX === this.ui.camX && held.camY === this.ui.camY
          ? { x: held.x, y: held.y }
          : { x: this.ui.camX + Math.floor(before.cols / 2), y: this.ui.camY + Math.floor(before.rows / 2) };
    // 23 § Canvas and cells: the fit is over the window's device pixels, rounded, so a browser zoom
    // (a fractional ratio) does not cost a zoom step.
    const widthPx = fitPx(cssWidth, dpr);
    const heightPx = fitPx(cssHeight, dpr);
    const fit = computeViewport(widthPx, heightPx, this.requestedZoom(widthPx, heightPx), this.display === 'graphics');
    // Below the smallest zoom the backing store keeps the whole grid and the element is shrunk to
    // fit the window (23 § Canvas and cells), so the status rows are drawn too.
    this.surface.resize(
      cssWidth,
      cssHeight,
      dpr,
      fit.cssScale < 1 ? { widthPx: fit.cols * fit.cellPx, heightPx: fit.rows * fit.cellPx, cssScale: fit.cssScale } : undefined,
    );
    this.cols = fit.cols;
    this.rows = fit.rows;
    this.cssScale = fit.cssScale;
    this.ui.zoom = fit.zoom;
    if (fit.cellPx !== this.atlas.cellPx) {
      // A new cell size needs a new atlas (23 § Atlas: "drawn once per zoom").
      this.atlas = new GlyphAtlas({ cellPx: fit.cellPx, chars: glyphChars(this.registry), createCanvas: this.createCanvas, fontFamily: BUNDLED_FONT_FAMILY });
      this.renderer = new Renderer({ surface: this.surface, atlas: this.atlas, palette: this.palette });
    }
    if (before !== null && centre !== null) {
      const after = this.mapGrid();
      if (after.cols !== before.cols || after.rows !== before.rows) {
        // Clamped on the new grid ("the viewport never shows outside the map"); the last frame's layout is the old one's.
        const map = this.host.readers.map;
        this.ui.camX = clampCam(centre.x - Math.floor(after.cols / 2), after.cols, map.w);
        this.ui.camY = clampCam(centre.y - Math.floor(after.rows / 2), after.rows, map.h, stockBarRect(after) === null ? 0 : 1);
        this.resizeCentre = { ...centre, camX: this.ui.camX, camY: this.ui.camY };
        return;
      }
    }
    this.clampCamera();
  }

  get viewCols(): number {
    return this.cols;
  }

  get viewRows(): number {
    return this.rows;
  }

  /** The last composed buffer; the e2e hook reads it. */
  cellBuffer(): CellBuffer | null {
    return this.cells;
  }

  /** The last buffer's rows as text (the e2e hook and the tests read screens this way). */
  textRows(): string[] {
    const cells = this.cells;
    if (cells === null) return [];
    return new Surface(cells, this.glyphs, this.theme, this.palette).lines();
  }

  /** Compose and draw one frame. */
  /**
   * The browser's frame loop draws every frame (`boot`): what an input changes is then drawn at the
   * next frame, not at once as well (a held arrow drew its frame three times over: the pan's, the
   * key's and the frame's own).
   */
  drawOnFrames(): void {
    this.framesDraw = true;
  }

  /** What an input changed drawn: at the next frame when the frame loop draws every frame, else now. */
  private redraw(): void {
    if (this.framesDraw) this.drawOwed = true;
    else this.render();
  }

  /** The frame an input owes drawn now: before the next input acts (on the screen as the last input left it) and before a test reads the screen. */
  drawOwedFrame(): void {
    if (this.drawOwed) this.render();
  }

  /** A frame of the loop: drawn, unless the screen on top is {@link Screen.calm} and was drawn a moment ago. */
  private drawFrame(): void {
    this.stepHeld();
    const top = this.top();
    if (!this.drawOwed && this.busy === null && top !== FORTRESS && top.calm?.() === true && Date.now() - this.drawnAt < CALM_FRAME_MS) return;
    this.render();
  }

  render(): void {
    this.drawOwed = false;
    this.drawnAt = Date.now();
    const sessionOpen = this.host.started && this.host.readers.has('20') && this.host.readers.of<TradeReader>('20').sessionOpen();
    // 20 § The session: a hidden session's screen comes back with its marks; a session that ended takes them with it.
    if (!sessionOpen) this.tradeScreen = null;
    if (this.busy === null && this.top() === FORTRESS && !this.tradeHidden && sessionOpen) {
      this.host.setSpeed(0);
      this.tradeScreen ??= new TradeSessionScreen({
        readers: this.host.readers,
        registry: this.registry,
        submit: (command) => this.host.submit(command),
        commandTick: () => this.host.step(1),
        back: () => this.popScreen(),
        hide: () => { this.tradeHidden = true; },
        moveGoods: () => { this.tradeHidden = true; this.popScreen(); this.fortress.moveGoodsTo(this.host.readers.of<TradeReader>('20').session()?.depotId ?? 0); },
        confirm: (id, params, answer) => this.confirm(id, params, answer),
        strings: this.strings,
      });
      this.pushScreen(this.tradeScreen);
    }
    const top = this.top();
    if (this.busy !== null || top !== FORTRESS) {
      // Graphics mode: the game menu or a dialog over the fortress floats over it, dimmed (24 › Menus and dialogs).
      const over = this.busy === null && this.overFortress();
      if (over) this.paintBackdrop();
      if (this.screenBuffer === null || this.screenBuffer.cols !== this.cols || this.screenBuffer.rows !== this.rows) {
        this.screenBuffer = new CellBuffer(this.cols, this.rows);
      }
      const buffer = this.screenBuffer;
      buffer.fill(0, this.theme.black, this.theme.black);
      const surface = new Surface(buffer, this.glyphs, this.theme, this.palette);
      surface.mode = this.display;
      if (this.busy !== null) {
        const text = this.busy;
        surface.text(Math.max(0, Math.floor((this.cols - text.length) / 2)), Math.floor(this.rows / 2), text, this.theme.text);
      } else if (top !== FORTRESS) {
        // A caption names each key as the live keymap binds it (24 § Settings).
        const captions = top.captionKeys?.();
        if (captions !== undefined) surface.keyNames = (text, only) => this.keymap.relabel(text, only ?? captions);
        if (top instanceof TaleScreen) top.advance(Date.now());
        top.draw(surface);
        // Graphics mode: a screen's own pictures in the holes it left (the world map's regions).
        if (this.uiPainter !== null && hasPictures(top)) this.paintScreenPictures(top);
      }
      this.lastSurface = surface;
      this.cells = buffer;
      this.drawCells(buffer, surface, over);
      return;
    }
    const frame = this.fortressFrame(true);
    if (frame === null) return;
    this.cells = frame.cells;
    this.lastSurface = frame.surface;
    // The map painter paints the map rect, then every cell that is not a hole is drawn over it.
    this.paintMap(frame.view, frame.surface);
    this.drawCells(frame.cells, frame.surface);
  }

  /**
   * Whether the screen on top is the game menu or a dialog over the fortress in graphics mode: the
   * first screen under it that is neither is the running fortress.
   */
  private overFortress(): boolean {
    if (this.uiPainter === null || !this.host.started) return false;
    const modal = (e: StackEntry): boolean => e instanceof GameMenuScreen || e instanceof ConfirmScreen || e instanceof TextInputScreen || e instanceof SendSortieScreen || e instanceof MusterScreen;
    if (!modal(this.top())) return false;
    for (let k = this.stack.length - 1; k >= 0; k -= 1) {
      const e = this.stack[k] as StackEntry;
      if (!modal(e) && !(e instanceof FarMapScreen)) return e === FORTRESS;
    }
    return false;
  }

  /** Graphics mode: the fortress's frame painted as it would show, then dimmed, for a dialog to float over. */
  private paintBackdrop(): void {
    const painter = this.uiPainter;
    const frame = this.fortressFrame(false);
    if (painter === null || frame === null) return;
    this.paintMap(frame.view, frame.surface);
    painter.draw(frame.cells, frame.surface.marks, this.atlas);
    painter.margins(this.surface.widthPx, this.surface.heightPx, this.cols, this.rows, this.atlas.cellPx);
    painter.dim(Math.max(this.surface.widthPx, this.cols * this.atlas.cellPx), Math.max(this.surface.heightPx, this.rows * this.atlas.cellPx));
  }

  /**
   * Compose the fortress's frame: the map's cells and the fortress screen with its tutorial box over
   * them. `live` is the fortress on top, which also moves the tutorial on; under a dialog it is a
   * picture only. Null before a world runs.
   */
  private fortressFrame(live: boolean, laidOut = 0): { cells: CellBuffer; surface: Surface; view: ViewState } | null {
    if (!this.host.started) return null;
    const sidebarOpen = this.ui.panel !== null && this.ui.sidebar;
    // Graphics mode: a panel short enough lies over the map, as tall as its last drawing took (24 § Fortress screen layout).
    const over = this.mapPainter === null ? null : this.fortress.sidebarOver();
    const turned = this.sidebarTurn(sidebarOpen);
    // 24 § Inspection: follow moves the view with the thing in Look before the frame is composed.
    this.fortress.followView();
    const view: ViewState = {
      camX: this.ui.camX,
      camY: this.ui.camY,
      z: this.ui.z,
      // "`Tab` toggles it without changing the panel" (24 § Fortress screen layout).
      sidebarOpen,
      // A list's row under the pointer marks the place it stands for (`panels.md` § Building).
      cursor: this.fortress.pointedPlace() ?? shownCursor(this.ui),
      overlays: this.ui.overlays,
      selectedZone: this.ui.panel === 'zones' ? this.fortress.zones.selected : 0,
      // 23 § Animation: the presentation clock (`algorithms/compositor.md` `animPhase`).
      animFrame: Math.floor(Date.now() / FLUID_ANIM_MS),
      reducedMotion: this.userSettings.reducedMotion || this.forceReducedMotion,
      // Graphics mode: the map rect is the hole the map painter paints (23 § Graphical mode).
      ...(this.mapPainter === null ? {} : { holeMap: true }),
      ...(over === null ? {} : { sidebarOver: over }),
    };
    let cells = this.compositor.compose(this.host.readers, view, this.cols, this.rows);
    this.layoutPending = false;
    // A frame whose map view is wider than the last one's (the sidebar has shut) could show past the
    // map's edge: "the camera is clamped so the viewport never shows outside the map".
    const camX = this.ui.camX;
    const camY = this.ui.camY;
    this.clampCamera();
    if (this.ui.camX !== camX || this.ui.camY !== camY) {
      cells = this.compositor.compose(this.host.readers, { ...view, camX: this.ui.camX, camY: this.ui.camY }, this.cols, this.rows);
    }
    if (turned !== null) this.sidebarCamera = { x: this.ui.camX, y: this.ui.camY, wasX: turned.camX, wasY: turned.camY };
    const surface = new Surface(cells, this.glyphs, this.theme, this.palette);
    surface.mode = this.display;
    surface.mapCursor = this.compositor.cursorAt;
    this.fortress.leftTaken = this.tutorial?.boxRect?.cols ?? 0;
    this.fortress.draw(surface);
    // The panel took other rows than the frame laid it out for (it opened, changed or grew): the frame is composed again for them, once or twice.
    if (this.mapPainter !== null && laidOut < 2 && this.fortress.sidebarOver() !== over) return this.fortressFrame(live, laidOut + 1);
    // A panel a click opened is laid out now: a clicked tile it would cover moves into view, and the frame is composed again (24 § Panels).
    if (this.fortress.revealClicked()) return this.fortressFrame(live);
    // A panel opened by a key, laid out now: a map cursor it left outside the map view, or near its edge, comes in as an arrow would bring it (24 § Panels).
    if (this.fortress.keepCursorInView()) return this.fortressFrame(live);
    if (live) this.checkTutorial();
    // The tutorial's box covers the map view's top left corner, under the stock bar.
    this.tutorial?.draw(surface, underStockBar(this.compositor.layout.map), (name) => this.fortress.landmarks.get(name) ?? null);
    return { cells, surface, view };
  }

  /**
   * Glyph mode, before the frame is composed: the sidebar opening or shutting keeps the view's centre
   * (23 § Viewport and camera). The camera moves by half the change of the map view's columns, or,
   * when the sidebar's last opening or shutting left it where it is, goes back to where that found
   * it, so a panel opened and shut any number of times leaves the camera where it was. A view against
   * an edge of the map stays against it (the edge is what it was showing: a wagon at the map's edge
   * stays in view). While the
   * primary button is held (a press that opened a panel may be dragging a selection) the view keeps
   * its top left, so the map does not move under the pointer, and moves on the release. Returns the
   * camera before the move when the sidebar opened or shut this frame; null otherwise, and in
   * graphics mode, whose view keeps its own centre (`IsoMapView`).
   */
  private sidebarTurn(open: boolean): { camX: number; camY: number } | null {
    const was = this.sidebarWas;
    if (this.isoView !== null) this.sidebarCamera = null;
    if (was !== null && was !== open && this.isoView === null && this.uiPointer?.down === true) return null;
    this.sidebarWas = open;
    if (was === null || was === open || this.isoView !== null) return null;
    const before = { camX: this.ui.camX, camY: this.ui.camY };
    const back = this.sidebarCamera;
    if (back !== null && back.x === before.camX && back.y === before.camY) {
      this.ui.camX = back.wasX;
      this.ui.camY = back.wasY;
      return before;
    }
    const shut = computeLayout(this.cols, this.rows, false).map;
    const shown = computeLayout(this.cols, this.rows, true).map;
    const size = this.host.started ? this.host.readers.map : null;
    // One axis: the shift that keeps the centre, or, against an edge, what keeps the view against it.
    const turn = (cam: number, shutN: number, openN: number, extent: number): number => {
      const from = open ? shutN : openN;
      const to = open ? openN : shutN;
      if (cam <= 0) return cam;
      if (cam >= extent - from) return Math.max(0, extent - to);
      return cam + Math.floor(from / 2) - Math.floor(to / 2);
    };
    this.ui.camX = turn(this.ui.camX, shut.cols, shown.cols, size?.w ?? Infinity);
    this.ui.camY = turn(this.ui.camY, shut.rows, shown.rows, size?.h ?? Infinity);
    return before;
  }

  /**
   * The cells onto the canvas: the glyph renderer, or in graphics mode the graphical interface's
   * painter, with the pointer (what it is over is lit, a button it presses sunk). `seeThrough`: the
   * blank black cells outside every panel are not drawn, so the dimmed fortress shows there.
   */
  private drawCells(cells: CellBuffer, surface: Surface, seeThrough = false): void {
    if (this.uiPainter === null) this.renderer.draw(cells);
    else {
      // The canvas is the graphical painters' now: back in glyph mode the renderer draws every cell again.
      this.renderer.invalidate();
      this.uiPainter.draw(cells, surface.marks, this.atlas, this.uiPointer, seeThrough);
      // The pixels past the last cell are stone, not black (24 › Graphical interface); under a dialog the backdrop painted them.
      if (!seeThrough) this.uiPainter.margins(this.surface.widthPx, this.surface.heightPx, cells.cols, cells.rows, this.atlas.cellPx);
    }
  }

  /** Graphics mode: a screen paints its pictures from the map painter's sprite atlas, before the cells are drawn over them. */
  private paintScreenPictures(screen: ScreenPictures): void {
    const painter = this.mapPainter;
    if (painter === null) return;
    const letters = this.atlas.lettering();
    screen.paintPictures({ ctx: this.surface.ctx, cellPx: this.atlas.cellPx, sprites: () => painter.spriteAtlas(), createCanvas: this.createCanvas, letters: { cellPx: letters.cellPx, sheet: (fg) => letters.sheet(fg), sourceX: (glyph) => letters.sourceX(glyph), index: (ch) => this.glyphs.index(ch) } });
  }

  /** Graphics mode: the map painter paints the map rect, in device pixels; then the washes over its picture (the alert's red edge). */
  private paintMap(view: ViewState, surface: Surface): void {
    const painter = this.mapPainter;
    if (painter === null) return;
    const rect = this.compositor.layout.map;
    const cell = this.atlas.cellPx;
    painter.paint({
      readers: this.host.readers,
      view: { ...view, camX: this.ui.camX, camY: this.ui.camY },
      rect: { x: rect.col * cell, y: rect.row * cell, w: rect.cols * cell, h: rect.rows * cell },
      marks: this.isoMarks(view),
      animMs: view.reducedMotion === true ? 0 : Date.now(),
    });
    this.uiPainter?.underlay(surface.marks, cell);
    // The minimap and the level gauge, in the holes their boxes left over the map (24 § Graphical interface).
    const cam = this.isoView?.camera() ?? null;
    const corners = cam === null ? null : [cam.groundAt(0, 0), cam.groundAt(rect.cols * cell, 0), cam.groundAt(rect.cols * cell, rect.rows * cell), cam.groundAt(0, rect.rows * cell)];
    this.fortress.minimap.paint(this.surface.ctx, { palette: this.palette, createCanvas: this.createCanvas, cellPx: cell, now: Date.now(), corners });
  }

  /**
   * The marks the graphical map draws (23 § Graphical mode › Cursor and marks): the fortress
   * screen's, then the map cursor shown, the tile under the pointer and the creature Look shows.
   */
  private isoMarks(view: ViewState): MapMark[] {
    const z = this.ui.z;
    const cursor = view.cursor ?? null;
    const hover = this.fortress.hoverPoint();
    const focus = this.fortress.focusCreature();
    return [
      ...this.fortress.mapMarks(),
      ...(cursor === null ? [] : [{ kind: 'cursor', at: { x: cursor.x, y: cursor.y, z } } as const]),
      ...(hover === null ? [] : [{ kind: 'hover', at: hover } as const]),
      ...(focus === null ? [] : [{ kind: 'focus', id: focus } as const]),
    ];
  }

  // ---------- input ----------

  /** The screen object input goes to: the top of the stack, the fortress once a world runs. */
  private inputScreen(): Screen | null {
    const top = this.top();
    if (top !== FORTRESS) return top;
    return this.host.started ? this.fortress : null;
  }

  /** A key press, routed to the screen on top. Returns whether the key was consumed. */
  handleKey(key: KeyPress): boolean {
    if (this.busy !== null) return false;
    this.drawOwedFrame();
    if (this.tutorialKey(key)) return true;
    const screen = this.inputScreen();
    if (screen === null) return false;
    this.tutorialInput = true;
    // A screen written against its default keys reads a rebound key as the default it replaced;
    // a default key that was moved away does nothing there.
    const contexts = screen.translatedKeys?.() ?? [];
    const press = contexts.length === 0 ? key : this.keymap.translate(contexts, key);
    const used = press === null ? false : screen.key(press);
    // The music key acts on every screen; a screen that uses the key keeps it (24 § Music).
    if (!used && this.keymap.resolve('global', key)?.id === 'music') {
      this.toggleMusic();
      return true;
    }
    // So does the mute key (26 § The mix).
    if (!used && this.keymap.resolve('global', key)?.id === 'mute') {
      this.toggleMute();
      return true;
    }
    // So does the display key (24 § Graphical interface).
    if (!used && this.keymap.resolve('global', key)?.id === 'toggle_display') {
      this.toggleDisplay();
      return true;
    }
    this.redraw();
    return used;
  }

  /** A key's release, routed to the screen on top (a `Space` held for a pan, then let go). */
  handleKeyUp(key: KeyPress): void {
    if (this.busy !== null) return;
    const screen = this.inputScreen();
    if (screen?.keyUp === undefined) return;
    this.drawOwedFrame();
    screen.keyUp(key);
    this.redraw();
  }

  /**
   * Canvas-local CSS pixels to a cell (`algorithms/compositor.md` § Mouse mapping:
   * `cellAt(px, py) = (floor(px / cellPx), floor(py / cellPx))`, in device pixels).
   */
  cellAt(cssX: number, cssY: number): { col: number; row: number } {
    const scale = this.surface.pixelRatio / this.cssScale;
    return {
      col: Math.floor((cssX * scale) / this.atlas.cellPx),
      row: Math.floor((cssY * scale) / this.atlas.cellPx),
    };
  }

  /** The canvas-local CSS pixel at the centre of a cell: the inverse of {@link cellAt}. */
  cellCenter(col: number, row: number): { x: number; y: number } {
    const scale = this.cssScale / this.surface.pixelRatio;
    return {
      x: (col + 0.5) * this.atlas.cellPx * scale,
      y: (row + 0.5) * this.atlas.cellPx * scale,
    };
  }

  /** Canvas-local CSS pixels to canvas device px, the pixel a `MapView` picks by. */
  devicePx(cssX: number, cssY: number): { px: number; py: number } {
    const scale = this.surface.pixelRatio / this.cssScale;
    return { px: cssX * scale, py: cssY * scale };
  }

  /** The canvas-local CSS pixel of a canvas device pixel: the inverse of {@link devicePx}. */
  cssPx(px: number, py: number): { x: number; y: number } {
    const scale = this.cssScale / this.surface.pixelRatio;
    return { x: px * scale, y: py * scale };
  }

  private cellPointer(action: PointerAction): CellPointer {
    const at = this.cellAt(action.x, action.y);
    return { ...at, ...this.devicePx(action.x, action.y), button: action.button, clicks: action.clicks ?? 1, shift: action.shift, ctrl: action.ctrl, alt: action.alt, meta: action.meta, ...(action.space === true ? { space: true } : {}) };
  }

  /** Where the pointer is now, and whether the primary button is held; true when either changed. */
  private pointAt(col: number, row: number, down: boolean): boolean {
    const was = this.uiPointer;
    this.uiPointer = { col, row, down };
    return was === null || was.col !== col || was.row !== row || was.down !== down;
  }

  /** The pointer left the canvas: nothing is lit. */
  pointerLeave(): void {
    const was = this.uiPointer;
    this.uiPointer = null;
    this.held = null;
    if (was !== null && this.uiPainter !== null && this.busy === null) this.redraw();
  }

  pointerDown(action: PointerAction): void {
    if (this.busy !== null) return;
    this.drawOwedFrame();
    const p = this.cellPointer(action);
    this.pointAt(p.col, p.row, p.button === 0 || (this.uiPointer?.down ?? false));
    this.tutorialInput = true;
    // A press on the tutorial's box is the box's: its buttons act, and the map under it is not touched.
    if (this.tutorial !== null && this.top() === FORTRESS && this.tutorial.press(p.col, p.row, p.button)) {
      if (this.tutorial.ended) this.tutorial = null;
      this.redraw();
      return;
    }
    // 26 § Interface sounds: a press on something drawn as clickable, not on the map.
    if (p.button === 0 && (this.lastSurface?.hitAt(p.col, p.row) ?? null) !== null) this.uiSound('click');
    // 24 § Input model, A button held down.
    const pressed = p.button === 0 ? this.lastSurface?.hitAt(p.col, p.row)?.repeat : undefined;
    this.held = pressed === undefined ? null : new HeldButton(pressed, Date.now());
    this.inputScreen()?.pointerDown?.(p);
    this.redraw();
  }

  /** A `[-]` or `[+]` under the held button steps again when its time has come; it waits while the pointer is off it, and ends with it. */
  private stepHeld(): void {
    const held = this.held;
    if (held === null || this.busy !== null) return;
    this.drawOwedFrame();
    const hit = this.lastSurface?.stepOf(held.id) ?? null;
    if (hit === null) { this.held = null; return; }
    const at = this.uiPointer;
    const over = at !== null && at.row === hit.rect.row && at.col >= hit.rect.col - HOLD_SLACK_COLS && at.col < hit.rect.col + hit.rect.cols + HOLD_SLACK_COLS;
    if (!held.due(Date.now()) || !over) return;
    hit.action();
    this.redraw();
  }

  pointerMove(action: PointerAction): void {
    if (this.busy !== null) return;
    const p = this.cellPointer(action);
    const moved = this.pointAt(p.col, p.row, this.uiPointer?.down ?? false);
    const screen = this.inputScreen();
    if (screen?.pointerMove === undefined) {
      // Graphics mode lights what the pointer is over, so a move to another cell is drawn.
      if (moved && this.uiPainter !== null) this.redraw();
      return;
    }
    screen.pointerMove(p);
    this.redraw();
  }

  pointerUp(action: PointerAction): void {
    this.held = null;
    if (this.busy !== null) return;
    this.drawOwedFrame();
    const p = this.cellPointer(action);
    const released = this.pointAt(p.col, p.row, action.button === 0 ? false : this.uiPointer?.down ?? false);
    const screen = this.inputScreen();
    this.tutorialInput = true;
    if (screen?.pointerUp === undefined) {
      // A button that was sunk rises again.
      if (released && this.uiPainter !== null) this.redraw();
      return;
    }
    screen.pointerUp(p);
    this.redraw();
  }

  wheel(action: WheelAction): void {
    if (this.busy !== null) return;
    this.drawOwedFrame();
    const screen = this.inputScreen();
    this.tutorialInput = true;
    if (screen?.wheel === undefined) return;
    const at = this.cellAt(action.x, action.y);
    screen.wheel({ ...at, ...this.devicePx(action.x, action.y), dy: action.dy, shift: action.shift, ctrl: action.ctrl, alt: action.alt, meta: action.meta });
    this.redraw();
  }

  /** The surface of the last UI frame (its widgets' click regions). */
  get uiSurface(): Surface | null {
    return this.lastSurface;
  }

  // ---------- the fortress camera ----------

  /** "arrow keys pan by one cell, `Shift` + arrows by ten"; the camera stays inside the map. */
  /** "arrow keys pan by one cell, `Shift` + arrows by ten" (graphics: a tile along the screen arrow); the camera stays inside the map. */
  pan(dx: number, dy: number): boolean {
    this.mapView.pan(dx, dy);
    this.redraw();
    return true;
  }

  /** "`<` and `>` … z-level down and up"; "Changing `z` keeps `camX, camY`" (graphics: the ground under the centre). */
  changeZ(dz: number): boolean {
    if (this.host.started) this.mapView.changeZ(dz);
    else this.ui.z = Math.max(0, Math.min(LOCAL_MAP_Z - 1, this.ui.z + dz));
    this.redraw();
    return true;
  }

  /** `render.centerOn(tile)`: "sets the camera so the tile is centered and switches `z`". */
  centerOn(x: number, y: number, z: number, exact = false): void {
    (this.host.started ? this.mapView : this.glyphView).centreOn({ x, y, z }, exact);
  }

  /** Whether the map's last frame drew its view whole (graphics mode: no view held while a level's or a turn's layers are built); always in glyph mode. */
  mapSettled(): boolean {
    const top = this.top();
    return top instanceof TaleScreen ? top.settled() : this.mapPainter?.settled() ?? true;
  }

  /** What drawing the art has cost so far, for the perf hook; `all`: with what no frame has drawn yet, drawn now. Null in glyph mode. */
  spriteAtlasStats(all = false): AtlasStats | null {
    const sprites = this.mapPainter?.spriteAtlas() ?? null;
    if (all) sprites?.drawAll();
    return sprites?.stats ?? null;
  }

  /** The graphics camera for the e2e hook, in canvas-local CSS px; null in glyph mode or before a world. */
  isoViewState(): IsoViewState | null {
    const view = this.isoView;
    const cam = view?.camera() ?? null;
    if (view === null || cam === null) return null;
    const toCss = this.cssScale / this.surface.pixelRatio;
    return {
      centre: view.centre(),
      z: cam.z,
      drawnZ: this.mapPainter?.drawnZ() ?? cam.z,
      turn: cam.turn,
      zoom: cam.zoom,
      tileAt: (x, y) => {
        const d = this.devicePx(x, y);
        return view.tileAt(d.px, d.py);
      },
      screenOf: (tile) => {
        const at = view.screenOf(tile);
        return at === null ? null : { x: at.x * toCss, y: at.y * toCss };
      },
      boxes: ((r) => (r === null ? null : { x: r.x * toCss, y: r.y * toCss, w: r.w * toCss, h: r.h * toCss }))(this.minimapPx()),
    };
  }

  /** `render.centerOn(tile)` for the whole map: the camera starts at the middle of the map. */
  centerOnMap(): void {
    if (!this.host.started) return;
    const map = this.host.readers.map;
    this.ui.camX = Math.floor((map.w - this.mapCols()) / 2);
    this.ui.camY = Math.floor((map.h - this.mapRows()) / 2);
    this.clampCamera();
  }

  /** "The camera is clamped so the viewport never shows outside the map". */
  clampCamera(): void {
    // Graphics mode: the graphics view keeps the picture's place when the map rect changes and writes the clamped glyph camera back.
    if (this.isoView !== null && this.host.started) this.isoView.camera();
    else this.glyphView.clamp();
  }

  private mapCols(): number {
    const layout = this.compositor.layout;
    // A panel graphics mode laid over the map stands beside it once glyph mode is back.
    if (layout.over === true && this.mapPainter === null) return computeLayout(this.cols, this.rows, true).map.cols;
    return layout.map.cols > 0 ? layout.map.cols : this.cols;
  }

  /**
   * The graphics view's map rect in cells: the last frame's, or when the grid has been fitted again
   * since (a display switch, whose `Auto` cell may differ), the same layout on the grid now. After a
   * load, until the fortress is composed, the layout its frame will have: the last frame may be none
   * (Continue on a new page) or the main menu's, and a centre taken through another rect would move
   * when the first frame's rect replaced it (23 § Graphical mode › Camera: a load opens on the centre
   * it was saved on).
   */
  private mapGrid(): Rect {
    const layout = this.compositor.layout;
    if (this.layoutPending) return computeLayout(this.cols, this.rows, this.ui.panel !== null && this.ui.sidebar, this.mapPainter === null ? null : this.fortress.sidebarOver()).map;
    const fitted = layout.cols > 0 && (layout.cols !== this.cols || layout.rows !== this.rows);
    if (!fitted) return { ...layout.map, cols: this.mapCols(), rows: this.mapRows() };
    const over = this.mapPainter !== null && layout.over === true && layout.sidebar !== null ? layout.sidebar.rows : null;
    return computeLayout(this.cols, this.rows, layout.sidebar !== null, over).map;
  }

  /**
   * The glyph view's map rect in cells: the graphics view's, or with a panel laid over the map the
   * rect the sidebar beside the map leaves, so the saved camera (`camX`, `camY`, its top left) is
   * the one glyph mode draws with the same panel open (graphical-mode.md § The camera).
   */
  private glyphGrid(): Rect {
    const over = this.layoutPending ? this.mapPainter !== null && this.fortress.sidebarOver() !== null : this.compositor.layout.over === true;
    return over ? computeLayout(this.cols, this.rows, true).map : this.mapGrid();
  }

  private mapRows(): number {
    return this.compositor.layout.map.rows > 0 ? this.compositor.layout.map.rows : this.rows;
  }
}

/** The graphics camera as the e2e hook gives it: pixels are canvas-local CSS px, for driving the real mouse. */
export interface IsoViewState {
  readonly centre: { x: number; y: number; z: number };
  readonly z: number;
  /** The level of the picture the last frame showed: `z` once a level change's picture is drawn (its view held until then). */
  readonly drawnZ: number;
  readonly turn: number;
  readonly zoom: number;
  /** The tile of the view's level under a pixel, or null off the map. */
  tileAt(x: number, y: number): { x: number; y: number; z: number } | null;
  /** The pixel at a tile's top centre, or null when it is not in view. */
  screenOf(tile: { x: number; y: number; z: number }): { x: number; y: number } | null;
  /** The minimap's and the level gauge's boxes over the map as one rect, or null when they are not drawn. */
  readonly boxes: { x: number; y: number; w: number; h: number } | null;
}

/** What `window.__deepholm` exposes in test builds (`testing-strategy.md` § E2E harness). */
export interface TestHook {
  readonly host: InProcessHost;
  readonly readers: HookReaders;
  cells(): { cols: number; rows: number; glyph: number[]; fg: number[]; bg: number[] };
  /** The screen's rows decoded to text. */
  text(): string[];
  /** The id of the screen on top of the stack. */
  screen(): ScreenId;
  /** Canvas-local CSS pixels of a cell's centre, for driving the real mouse. */
  cellCenter(col: number, row: number): { x: number; y: number };
  /** Every living dwarf's tile (`readers.of('10').list()` through the movement helper). */
  dwarves(): { id: number; x: number; y: number; z: number }[];
  submit(command: Command): void;
  setSpeed(speed: Speed): void;
  step(ticks: number): void;
  /** Fights on other threads, as the send screen's trials run (`app/fight-runner.ts`); `seats`: how many threads. */
  fights(seats?: number): FightRunner;
  screenshotName(name: string): string;
  key(key: string, shift?: boolean): void;
  /** The world hash of the running game (`simulation-core.md` § Determinism), or '' before one. */
  hash(): string;
  /** The id of the last save written or loaded (T-M2-11). */
  lastSaveId(): string | null;
  /** Resolves when the app's pending saves are stored. */
  settled(): Promise<void>;
  /** Resolves when they have been tried too (`persistence.md` § A save is proved). */
  proved(): Promise<void>;
  /** The running tutorial's step (`ui-screens/menus-and-world.md` § Tutorial), or null. */
  tutorial(): { step: string | null; index: number; total: number } | null;
  /** The world map's cursor and the world's size while the world map is on top, else null. */
  worldMapCursor(): { size: number; x: number; y: number } | null;
  /** The display mode the game draws in (23 § Graphical mode). */
  display(): DisplayMode;
  /** The graphics camera and its picking, in graphics mode; null in glyph mode. */
  isoView(): IsoViewState | null;
  /** What drawing the art has cost so far, in graphics mode; `all`: with what no frame has drawn yet, drawn now. Null in glyph mode. */
  spriteAtlas(all?: boolean): AtlasStats | null;
}

/**
 * The readers the harness sees: the world's own core readers plus `ui`, which is the presentation
 * state of `schemas/system-state.md` § UiState and belongs to no system (docs/04-implementation/schemas/system-state.md § UiState), and
 * `world`, the generated world's reader when there is one (it lives outside the tick loop, `01`).
 */
export interface HookReaders {
  readonly map: InProcessHost['readers']['map'];
  readonly entities: InProcessHost['readers']['entities'];
  readonly calendar: InProcessHost['readers']['calendar'];
  readonly fortress: InProcessHost['readers']['fortress'];
  readonly ui: Readonly<UiState>;
  readonly world: WorldgenReader | null;
  /** `readers.items` of `module-interfaces.md`: 13's reader (T-M2-08). */
  readonly items: ItemsReader;
  /** 14's reader. */
  readonly buildings: BuildingsReader;
  of<T>(id: string): T;
}

/** Build the test hook for a game. Installed on `window` only in test builds. */
export function testHook(game: Game): TestHook {
  return {
    host: game.host,
    readers: {
      get map() {
        return game.host.readers.map;
      },
      get entities() {
        return game.host.readers.entities;
      },
      get calendar() {
        return game.host.readers.calendar;
      },
      get fortress() {
        return game.host.readers.fortress;
      },
      get ui() {
        // The camera as the screen shows it: a panel an input opened moves it when its frame is drawn.
        game.drawOwedFrame();
        return game.ui;
      },
      get world() {
        return game.worldReader();
      },
      get items() {
        return game.host.readers.of<ItemsReader>('13');
      },
      get buildings() {
        return game.host.readers.of<BuildingsReader>('14');
      },
      of<T>(id: string): T {
        return game.host.readers.of<T>(id);
      },
    },
    cells: () => {
      game.drawOwedFrame();
      const buffer = game.cellBuffer();
      if (buffer === null) return { cols: 0, rows: 0, glyph: [], fg: [], bg: [] };
      return {
        cols: buffer.cols,
        rows: buffer.rows,
        glyph: Array.from(buffer.glyph),
        fg: Array.from(buffer.fg),
        bg: Array.from(buffer.bg),
      };
    },
    text: () => {
      game.drawOwedFrame();
      return game.textRows();
    },
    screen: () => game.screen,
    cellCenter: (col, row) => {
      game.drawOwedFrame();
      return game.cellCenter(col, row);
    },
    dwarves: () => {
      if (!game.host.started) return [];
      const headless = game.host.headless;
      const map = headless.map;
      const ids = game.host.readers.of<{ list(): number[] }>('10').list();
      return ids.map((id) => {
        const i = headless.movement.tileOf(id);
        const x = i % map.w;
        const y = Math.floor(i / map.w) % map.h;
        const z = Math.floor(i / (map.w * map.h));
        return { id, x, y, z };
      });
    },
    submit: (command) => game.host.submit(command),
    setSpeed: (speed) => game.host.setSpeed(speed),
    fights: (seats) => new FightRunner(seats === undefined ? {} : { seats }),
    step: (ticks) => {
      game.host.step(ticks);
      game.render();
    },
    screenshotName: (name) => `reports/screenshots/${name}.png`,
    key: (key, shift = false) => {
      game.handleKey({ key, repeat: false, shift, ctrl: false, alt: false, meta: false });
      game.drawOwedFrame();
    },
    hash: () => (game.host.started ? game.host.headless.hash() : ''),
    lastSaveId: () => game.lastSaveId,
    settled: () => game.settled(),
    proved: () => game.proved(),
    tutorial: () => game.tutorialState(),
    worldMapCursor: () => game.worldMapCursor(),
    display: () => game.display,
    isoView: () => {
      game.drawOwedFrame();
      return game.isoViewState();
    },
    spriteAtlas: (all) => game.spriteAtlasStats(all),
  };
}

export interface BootOptions {
  readonly canvasId?: string;
  readonly seed?: string;
  readonly scheduler?: FrameScheduler;
  /** The page's storage, where it is open already. */
  readonly storage?: StorageAdapter;
  /** The front whose menu is up (`launch.ts`): the game opens on the menu as it stands there. Without it, on the intro or the menu. */
  readonly front?: Pick<Front, 'menu' | 'newestLine' | 'touched'>;
  /** The game is set up in slices at this pace, under a menu that goes on answering. Without it, at once. */
  readonly pace?: Pace;
}

/**
 * Wire the platform to the game and start the frame loop on the intro or the main menu. `main.ts`
 * calls this; the e2e harness reads `window.__deepholm`, which exists only when the build mode is
 * `test` (`testing-strategy.md` § E2E harness). In a test build, `?start=flat-test` opens the
 * `flat-test` fortress directly, the M0 start the `boot` test was written against (D-061), and the
 * intro is skipped at launch unless `?intro=on` lets its setting decide.
 */
export async function boot(options: BootOptions = {}): Promise<Game> {
  const element = document.getElementById(options.canvasId ?? 'screen');
  if (element === null) throw new Error('boot: no canvas element');
  const canvas = element as unknown as CanvasLike;
  const dpr = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  const storage = options.storage ?? createStorage();
  const testBuild = import.meta.env.MODE === 'test';
  const query = testBuild ? new URLSearchParams(window.location.search) : null;
  const { pace } = options;
  if (pace !== undefined) {
    await inSlices(contentAhead(), pace);
    await pace.rest();
  }
  const { innerWidth: width, innerHeight: height } = window;
  const keeper = new StoreKeeper();
  const saves = new SaveManager(storage, undefined, undefined, () => void keeper.saved());
  const game = new Game({
    canvas,
    seed: options.seed ?? 'deepholm',
    createCanvas: domCanvasFactory(document),
    devicePixelRatio: dpr,
    width,
    height,
    saves,
    ...(storage.kind === 'indexeddb' ? { prover: new SaveProver(saves, DATABASE) } : { fleeting: true }),
    keeper,
    legends: new LegendStore(storage),
    settingsStore: new SettingsStore(storage),
    siteNow: troubleNow,
    siteRelease: () => siteRelease(),
    loadouts: new LoadoutStore(storage),
    files: browserFiles(document),
    // 23 § Animation: a test build draws as with Reduced motion (e2e and screenshots).
    reducedMotion: import.meta.env.MODE === 'test',
    // The tutorial is offered on the first New world; a test build offers it only with `?tutorial=offer`.
    offerTutorial: !testBuild || query?.get('tutorial') === 'offer',
    // 12 § Studies: a test build may turn studies on or off for its new games (`?studies=on`, `=off`).
    ...(query?.get('studies') === 'on' ? { studies: true } : query?.get('studies') === 'off' ? { studies: false } : {}),
  });
  // A new player starts in graphics mode, a stored display is kept. The choice is not saved until a setting changes.
  await pace?.rest();
  await game.loadSettings(launchDisplay(query));
  // A launch in graphics mode loads its code before its first frame (glyph mode never loads it): the front stands
  // over it until it has come. If it cannot load or start, the launch draws glyphs.
  await game.displayReady();
  await game.loadouts.load();
  await pace?.rest();
  // The window may have changed between the slices.
  if (window.innerWidth !== width || window.innerHeight !== height || (window.devicePixelRatio || 1) !== dpr) game.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  // 24 § Music, § Sound effects: audio waits for the first key press or click, and a test build makes none.
  if (!testBuild) {
    const wanted = (): boolean => {
      const settings = game.heardSettings;
      return (settings.music && settings.musicVolume > 0) || (settings.sounds && settings.soundVolume > 0) || (settings.ambience && settings.ambienceVolume > 0);
    };
    const gate = new AudioGate(wanted, browserAudioContext, MUSIC_REVERB_S, MUSIC_SUSPEND_DELAY_S);
    gate.attach(window as unknown as EventTargetLike, options.front?.touched === true);
    game.attachAudio(() => gate.output());
  }
  const start = query?.get('start') ?? null;
  // 24 § Playground: `?playground` (or `?playground=forest`, `=rock`) opens one at launch, in any build.
  const playground = playgroundOfQuery(window.location.search);
  if (playground !== null && start === null) await game.startPlayground(playground);
  else if (start === 'flat-test') await game.start({ seed: options.seed ?? 'deepholm', ...(query?.get('embark') === 'default' ? { embark: 'default' as const } : {}) });
  // The intro plays at launch as its setting says; a test build skips it unless `?intro=on`.
  else if (options.front !== undefined) await game.showMainMenu(options.front);
  else if ((!testBuild || query?.get('intro') === 'on') && game.introAtLaunch()) game.openIntro();
  else await game.showMainMenu();

  const local = (x: number, y: number): { x: number; y: number } => {
    const rect = element.getBoundingClientRect();
    return { x: x - rect.left, y: y - rect.top };
  };
  const input = new InputSource(
    window as unknown as EventTargetLike,
    element as unknown as EventTargetLike,
    {
      onKey: (key) => void game.handleKey(key),
      onKeyUp: (key) => game.handleKeyUp(key),
      onPointerDown: (p) => game.pointerDown(p),
      onPointerMove: (p) => game.pointerMove(p),
      onPointerUp: (p) => game.pointerUp(p),
      onWheel: (w) => game.wheel(w),
    },
    {
      toLocal: local,
      // A function key or a Ctrl key the keymap binds now is the game's, not the browser's (a key
      // rebound to `F6` or `Ctrl+P`, 24 § Settings).
      swallow: (key) => swallowedByDefault(key) || ((key.ctrl || /^F\d{1,2}$/.test(key.key)) && game.keymap.binds(key)),
      mac: isMac(),
    },
  );
  input.attach();
  // Right click belongs to the game (24 § Input model), not to the browser's context menu.
  element.addEventListener('contextmenu', (event) => event.preventDefault());
  // Graphics mode lights what the pointer is over; off the canvas, nothing.
  element.addEventListener('mouseleave', () => game.pointerLeave());
  window.addEventListener('resize', () => {
    game.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    game.render();
  });

  // Hidden tabs can suspend RAF entirely: visibility events break the rate window even then.
  const now = browserNow();
  document.addEventListener('visibilitychange', () => {
    game.driver.reset(now());
    // 24 § Music: the music pauses while the document is hidden, and goes on when it is shown;
    // § Sound effects: no sound plays while it is hidden.
    game.music.setHidden(document.hidden === true);
    game.sounds.setHidden(document.hidden === true);
    game.ambience.setHidden(document.hidden === true);
  });
  game.music.setHidden(document.hidden === true);
  game.sounds.setHidden(document.hidden === true);
  game.ambience.setHidden(document.hidden === true);
  const loop = new FrameLoop({
    scheduler: options.scheduler ?? browserFrameScheduler(),
    hidden: browserHidden(),
  });
  loop.start((nowMs, hidden) => {
    const began = performance.now();
    game.driver.onFrame(nowMs, hidden);
    game.updateMix();
    game.updateMusic();
    game.updateSounds();
    game.updateAmbience();
    game.updateSiteLook(nowMs, hidden);
    game.updateRelease(nowMs, hidden);
    game.drawArtAhead(began, hidden);
  });

  game.drawOnFrames();
  if (testBuild) {
    (window as unknown as { __deepholm: TestHook }).__deepholm = testHook(game);
  }
  return game;
}

/** The Load screen row of a stored save's header. */
export function listingOf(id: string, header: SaveHeader, writtenAt?: number, proof?: Proof): SaveListing {
  return {
    id,
    seed: header.seed,
    ...(proof === undefined ? {} : { proof }),
    ...(writtenAt === undefined ? {} : { writtenAt }),
    kind: header.kind,
    fortress: header.fortress,
    tick: header.calendar.tick,
    population: header.population,
    wealth: header.wealth,
    ...(header.thumbnail === undefined ? {} : { thumbnail: header.thumbnail }),
    ...(header.testing === true ? { testing: true } : {}),
    ...(header.kind === 'final' ? { end: finalEndOf(header) } : {}),
  };
}

/**
 * How a final save's fortress ended: its header's `end`, or for a final save written before the
 * header kept it, fell when no dwarf was living and retired otherwise.
 */
export function finalEndOf(header: SaveHeader): SaveEnd {
  return header.end ?? (header.population === 0 ? 'fell' : 'retired');
}

/** The end a final save's header records for an end reason. */
function endOf(reason: EndReason): SaveEnd {
  return reason.kind === 'all_dead' ? 'fell' : reason.kind;
}
