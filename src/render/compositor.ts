/**
 * The compositor: readers and the viewport in, a cell buffer out.
 *
 * Implements `02-systems/23-rendering.md` § Compositor steps 1, 2 and 10 and the
 * `compose` / `composeMapCell` / `terrainCell` / `fullCell` pseudo-code of
 * `04-implementation/algorithms/compositor.md`, over the glyph and color rows of
 * `03-content/glyphs-and-colors.md` § Glyphs by thing § Terrain.
 *
 * Steps 3 to 9 (fluids, buildings, items, creatures, projectiles, overlays, lighting) are the
 * layers of systems that arrive over the milestones; each is a named function called from the
 * documented place in the pipeline. Step 6 (creatures, with the dwarves' state colors) and the
 * designation overlay of step 8 are T-M1-15; buildings, items and the zone and stockpile-usage
 * overlays are T-M2-10 (`things.ts`); fluids, fire, mist, rain and snow, the `fluid levels` and
 * `temperature` overlays, lighting and the animation phases are T-M3-08 (`environment.ts`, D-103);
 * projectiles M6 (T-M6-17).
 *
 * What each tile shows (its terrain and finish, which creature, which item, a building's role and
 * state, a crop's stage, a designation's work state, the overlays on it, the night and fog steps)
 * is the scene's decision (`scene/scene.ts`, 23 § Graphical mode › Scene), which the graphical map
 * asks too; the compositor turns each scene record into a glyph and two colours.
 */

import { MOCK } from './mock-looks';
import { LEVELS_VISIBLE_BELOW } from '@core/constants';
import { Designation, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { MapReader, ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from './atlas';
import { CellBuffer, computeLayout, GLYPH_MAP_HOLE, type Cell, type Layout } from './cellbuffer';
import {
  GLYPH_BARROW_STONE,
  GLYPH_BOULDER,
  GLYPH_DESIGNATION_OUTLINE,
  GLYPH_DIGIT_0,
  GLYPH_ENGRAVED,
  GLYPH_FORTIFICATION,
  GLYPH_GRASS,
  GLYPH_NONE,
  GLYPH_ORE_SIGN,
  GLYPH_PAVED_FLOOR,
  GLYPH_PEBBLE,
  GLYPH_RAMP,
  GLYPH_ROUGH_FLOOR,
  GLYPH_ROUGH_WALL,
  GLYPH_WARD_WALL,
  GLYPH_SAPLING,
  GLYPH_SMOOTH_FLOOR,
  GLYPH_SOLID_WALL,
  GLYPH_STAIRS_DOWN,
  GLYPH_STAIRS_UP,
  GLYPH_STAIRS_UPDOWN,
  GLYPH_TREE,
} from './glyphs';
import type { LegendSample } from './legend-marks';
import type { Palette, Rgb } from './palette';
import { ThingLayers, EMBER_GLOW_HEX } from './things';
import { SurfaceKind, SurfaceMemo, SurfaceVariety } from './surface';
import { EnvironmentLayers } from './environment';
import { DebugOverlayLayers } from './debug-overlays';
import { blend, brighten, parseHex, relativeLuminance } from './palette';
import { DESIGNATION_PULSE_FACTOR, EYES_BLINK_PERIOD_MS, FIRE_LINE_TINT_ALPHA, FLUID_ANIM_MS, ORE_SIGN_PALE, ZONE_TINT_ALPHA } from './constants';
import { WORLD_CURSOR_COLOR } from './world-map';
import { SceneLayers, type Mutable } from './scene/scene';
import {
  CreatureRank,
  OVERLAY_PRIORITY_DIGITS,
  SceneTerrainFlag,
  type SceneCreature,
  type SceneItem,
  type SceneOverlay,
  type SceneStateKey,
  type SceneTerrain,
} from './scene/types';

// The scene's terrain flags as module constants, read per tile.
const SF_WEB = SceneTerrainFlag.Web;
const SF_BARROW = SceneTerrainFlag.BarrowStone;
const SF_GLASS = SceneTerrainFlag.Glass;
const SF_SNOW = SceneTerrainFlag.Snow;
const SF_ASH = SceneTerrainFlag.Ash;
const SF_OUTDOOR = SceneTerrainFlag.Outdoor;
const SF_MUD = SceneTerrainFlag.Mud;
const SF_GRASS = SceneTerrainFlag.Grass;
const SF_MOSS = SceneTerrainFlag.Moss;
const SF_DRY = SceneTerrainFlag.Dry;

interface PlantGlyphRow {
  readonly id: string;
  readonly glyph: string;
  readonly fg: string;
}

/** The `UiState` fields the compositor reads (`schemas/system-state.md` § UiState). */
export interface ViewState {
  readonly camX: number;
  readonly camY: number;
  readonly z: number;
  /** The sidebar is open when a panel is open (24 § Fortress screen layout). */
  readonly sidebarOpen: boolean;
  /**
   * Graphics mode: the open panel's rows when it is laid over the map (24 § Fortress screen layout),
   * the map keeping its whole width. Omitted: the sidebar stands beside the map.
   */
  readonly sidebarOver?: number;
  /** The map cursor, the tile's glyph in `black` on `world_cursor`, blinking (23 § Compositor step 10). */
  readonly cursor?: { readonly x: number; readonly y: number } | null;
  /**
   * The overlays switched on (`ui-keymap-and-screens.md` § Overlays: `designations` and `zones`
   * on by default, `priority digits` off). Omitted means the defaults.
   */
  readonly overlays?: readonly string[];
  /** The zone selected in the Zones panel; its tiles draw at twice the tint. Omitted is none. */
  readonly selectedZone?: number;
  /**
   * The presentation clock in `FLUID_ANIM_MS` periods (23 § Animation): fluids alternate on its
   * parity, fire, blink and the hearth pulse on the 1000 ms clock (`animFrame >> 1`). Omitted is 0.
   */
  readonly animFrame?: number;
  /** The Reduced motion setting (and every test build): designations do not blink (23 § Animation). */
  readonly reducedMotion?: boolean;
  /** Graphics mode: the map rect is the map hole, painted by the map painter (23 § Graphical mode). Omitted is false. */
  readonly holeMap?: boolean;
}

// The overlay ids and the creature ranks are the scene's; the overlay menu and the tests read them here.
export {
  CreatureRank,
  DEFAULT_OVERLAYS,
  OVERLAY_CHUNKS,
  OVERLAY_CONNECTIVITY,
  OVERLAY_FLUID_LEVELS,
  OVERLAY_JOBS,
  OVERLAY_LIGHT,
  OVERLAY_PATHS,
  OVERLAY_PRIORITY_DIGITS,
  OVERLAY_SQUAD_STATIONS,
  OVERLAY_STOCKPILE_USAGE,
  OVERLAY_TEMPERATURE,
} from './scene/types';

/** The frames of the glyph map's clock from one blink of a hidden beast's eyes to the next: they are shut for the last. */
const EYES_BLINK_FRAMES = EYES_BLINK_PERIOD_MS / FLUID_ANIM_MS;

/** 23 § Compositor step 8: the designation tint of each kind (`glyphs-and-colors.md` § Designation tints). */
export const DESIGNATION_TINTS: Readonly<Partial<Record<Designation, string>>> = Object.freeze({
  [Designation.Dig]: 'des_dig',
  [Designation.Channel]: 'des_channel',
  [Designation.StairsUp]: 'des_stairs',
  [Designation.StairsDown]: 'des_stairs',
  [Designation.StairsUpDown]: 'des_stairs',
  [Designation.Ramp]: 'des_ramp',
  [Designation.Smooth]: 'des_smooth',
  [Designation.Engrave]: 'des_engrave',
  [Designation.Remove]: 'des_remove',
  [Designation.Chop]: 'des_chop',
  [Designation.Gather]: 'des_gather',
  [Designation.Harvest]: 'des_gather',
  [Designation.HarvestIce]: 'des_dig',
  [Designation.Ignite]: 'des_remove',
  [Designation.Blast]: 'des_remove',
});

interface SpeciesRow {
  readonly id: string;
  readonly glyph: string;
  readonly namedGlyph?: string;
  readonly namedFg?: string;
  readonly ground?: string;
  readonly fg: string;
  readonly flags?: { readonly ownColor?: boolean };
}

/** One row of the `materials` table, as the compositor reads it. */
interface MaterialColorRow {
  readonly id: string;
  readonly color: string;
}

export interface CompositorOptions {
  readonly registry: Registry;
  readonly palette: Palette;
}

export class Compositor {
  readonly palette: Palette;
  /** What every tile shows, shared with the graphical map (23 § Graphical mode › Scene). */
  readonly scene: SceneLayers;
  private readonly materialColors: Int32Array;
  private readonly noMaterial: Rgb;
  private readonly undiscovered: Rgb;
  private readonly black: Rgb;
  /** The world's edge beyond the map (§ Viewport and camera): its rule's colour and its hatch's. */
  private readonly edgeRule: Rgb;
  private readonly edgeHatch: Rgb;
  /** The edge's glyphs: the rules along the map's east and south edges, their corner, the hatch. */
  private readonly edgeGlyphs: { readonly east: number; readonly south: number; readonly corner: number; readonly hatch: number };
  /** The map cursor's background, the world map's cursor colour (23 § Compositor step 10). */
  private readonly cursorBg: Rgb;
  /** Where the last frame drew the map cursor, in cells; null when it drew none. */
  private cursorCell: { readonly col: number; readonly row: number } | null = null;
  private readonly skyDay: Rgb;
  private readonly skyNight: Rgb;
  private readonly abyss: Rgb;
  private readonly grass: Rgb;
  private readonly moss: Rgb;
  private readonly barrowStone: Rgb;
  private readonly moundGreen: Rgb;
  private readonly mud: Rgb;
  private readonly snowBg: Rgb;
  private readonly snowFg: Rgb;
  private readonly ash: Rgb;
  private readonly speciesGlyph: number[] = [];
  /** The glyph of one that carries a name, for the species that have one. */
  private readonly namedGlyph = new Map<number, number>();
  /** The colour of one that carries a name, where its row gives it one. */
  private readonly namedFg = new Map<number, Rgb>();
  /** The ground a species stands on, where its row gives it one. */
  private readonly ground = new Map<number, Rgb>();
  private readonly speciesFg: Rgb[] = [];
  /** The species drawn in their own colour as foes too (`creatures.md` § Column key, `own colour`). */
  private readonly ownColor = new Set<number>();
  private readonly plantGlyphs = new Map<string, { glyph: number; fg: Rgb }>();
  private readonly cropGreen: Rgb;
  private readonly cropFlash: Rgb;
  private readonly grassDry: Rgb;
  /** A dwarf's state colours (23 § Palette › State colors), by the scene's state key. */
  private readonly stateColors: Readonly<Record<SceneStateKey, Rgb>>;
  private readonly combatColors: Readonly<Record<'hostile' | 'flash' | 'web' | 'station' | 'patrol' | 'projectile' | 'ward', Rgb>>;
  private readonly glyphOf: (ch: string) => number;
  private readonly emberOrange: Rgb;
  private readonly boneWhite: Rgb;
  private readonly raiseMark: Rgb;
  /** An artifact's mark (13 § Artifacts): the gold, the ground under it, a foe's own letter on the gold. */
  private readonly artifactGold: Rgb;
  private readonly artifactGround: Rgb;
  private readonly artifactCaptain: Rgb;
  /** The star of an inspired dwarf that waits for an answer (10 § Inspiration). */
  private readonly inspiredViolet: Rgb;
  private readonly glowHalo: Rgb;
  private readonly glowCore: Rgb;
  private readonly emberGlow: Rgb = parseHex(EMBER_GLOW_HEX);
  /** A hidden beast's eyes; a nest in its tree, and its colour with something in it and with nothing. */
  private readonly eyesGlyph: number;
  private readonly nestGlyph: number;
  /** The top of a beavers' dam: its glyph, its logs' colour and the brook's behind them. */
  private readonly damGlyph: number;
  private readonly damFg: Rgb;
  private readonly damBg: Rgb;
  private readonly nestFull: Rgb;
  private readonly nestEmpty: Rgb;
  private readonly registry: Registry;
  /** What each packed item draws as: its items row's glyph and colour, by item id. */
  private readonly packedLooks = new Map<string, { glyph: number; fg: Rgb }>();
  private readonly tints = new Map<Designation, Rgb>();
  private buffer: CellBuffer = new CellBuffer(0, 0);
  /** Steps 4, 5 and the zone and stockpile-usage overlays (T-M2-10). */
  private readonly things: ThingLayers;
  /** Steps 3 and 9, the M3 overlays and the weather particles (T-M3-08). */
  private readonly env: EnvironmentLayers;
  /** The `jobs` overlay and the three debug overlays of step 8 (T-M7-08). */
  private readonly debug: DebugOverlayLayers;
  /** Step 2's variety of natural outdoor surfaces and plants (T-436). */
  private readonly surface: SurfaceVariety;
  /** Step 2's cells kept by map column, drawn again only when what they are drawn for changes. */
  private readonly surfaceMemo = new SurfaceMemo();
  /** Per material index: 1 natural rock (stone, obsidian), 0 otherwise. */
  private readonly rockMaterial: Uint8Array;
  /** The `sand` material's index (-1 with none): its bare floors lie in one tone (23 § Outdoor surface). */
  private readonly sandMaterial: number;
  /** Materials of class `bone` (`giant_bone`, `ivory`): a boulder of one draws `•` (23 § Compositor). */
  private readonly boneMaterial: Uint8Array;
  /** Materials of class `ward` (wardstone): a rough wall of it is `▓`. */
  private readonly wardMaterial: Uint8Array;
  private readonly boneGlyph: number;
  private lastLayout: Layout = computeLayout(0, 0, false);
  /** The look-down of the cell being composed found nothing but sky (step 9 leaves it alone). */
  private skyCell = false;
  /** The scene's terrain record of the tile being drawn, reused (valid until the next {@link terrainCell}). */
  private readonly terrainScratch: Mutable<SceneTerrain> = { kind: TileKind.Open, material: 0, finish: 'rough', flags: 0, plant: null, ramp: null, variant: 0 };

  constructor(options: CompositorOptions) {
    const palette = options.palette;
    this.palette = palette;
    this.scene = new SceneLayers(options.registry);
    const materials = options.registry.table<MaterialColorRow>('materials');
    const ids = materials.ids();
    this.materialColors = new Int32Array(ids.length + 1);
    for (const id of ids) {
      this.materialColors[materials.index(id)] = palette.color(
        (materials.byId(id) as MaterialColorRow).color,
      );
    }
    // Material index 0 is "none" (registry.ts); only tiles with no material reach it.
    this.noMaterial = palette.color('gray');
    this.materialColors[0] = this.noMaterial;
    this.undiscovered = palette.color('undiscovered');
    this.black = palette.color('black');
    this.edgeRule = palette.color('panel_border');
    this.edgeHatch = palette.color('world_edge');
    this.cursorBg = palette.color(WORLD_CURSOR_COLOR);
    this.skyDay = palette.color('sky_day');
    this.skyNight = palette.color('sky_night');
    this.abyss = palette.color('abyss');
    this.grass = palette.color('grass_green');
    this.grassDry = palette.color('grass_dry');
    this.cropGreen = palette.color('grass_green');
    this.cropFlash = palette.color('green');
    this.moss = palette.color('moss_teal');
    this.barrowStone = palette.color('bone_white');
    this.moundGreen = palette.color('mound_green');
    this.mud = palette.color('mud_brown');
    this.snowBg = palette.color('snow_white');
    this.snowFg = palette.color('gray');
    this.ash = palette.color('ash_gray');
    this.emberOrange = palette.color('ember_orange');
    this.boneWhite = palette.color('bone_white');
    this.raiseMark = palette.color('grave_red');
    this.artifactGold = palette.color('artifact_gold');
    this.artifactGround = palette.color('artifact_ground');
    this.artifactCaptain = palette.color('artifact_captain');
    this.inspiredViolet = palette.color('inspired_violet');
    this.glowHalo = palette.color('glow_halo');
    this.glowCore = palette.color('glow_core');
    this.registry = options.registry;

    // Step 6: each species' glyph and color (`creatures.md`), by registry index.
    const chars = glyphChars(options.registry);
    const indexOf = (ch: string): number => {
      const at = chars.indexOf(ch);
      return at < 0 ? chars.indexOf('?') : at;
    };
    this.glyphOf = indexOf;
    this.eyesGlyph = indexOf(':');
    this.nestGlyph = indexOf('Ö');
    this.damGlyph = indexOf('╪');
    this.damFg = palette.color('meal_brown');
    this.damBg = palette.color('water_bg');
    this.nestFull = palette.color('gold_yellow');
    this.nestEmpty = palette.color('nut_brown');
    this.edgeGlyphs = { east: indexOf('│'), south: indexOf('─'), corner: indexOf('┘'), hatch: indexOf('░') };
    const species = options.registry.table<SpeciesRow>('creatures');
    for (const id of species.ids()) {
      const row = species.byId(id) as SpeciesRow;
      const k = species.index(id);
      this.speciesGlyph[k] = indexOf(Array.from(row.glyph)[0] ?? '?');
      if (row.namedGlyph !== undefined) this.namedGlyph.set(k, indexOf(Array.from(row.namedGlyph)[0] ?? '?'));
      this.speciesFg[k] = palette.has(row.fg) ? palette.color(row.fg) : this.noMaterial;
      if (row.namedFg !== undefined) this.namedFg.set(k, palette.color(row.namedFg));
      if (row.ground !== undefined) this.ground.set(k, palette.color(row.ground));
      if (row.flags?.ownColor === true) this.ownColor.add(k);
    }
    const plants = options.registry.table<PlantGlyphRow>('plants');
    for (const id of plants.ids()) {
      const row = plants.byId(id) as PlantGlyphRow;
      this.plantGlyphs.set(id, { glyph: indexOf(Array.from(row.glyph)[0] ?? '?'), fg: palette.color(row.fg) });
    }
    this.stateColors = {
      wounded: palette.color('dwarf_wounded'),
      asleep: palette.color('dwarf_asleep'),
      soldier: palette.color('dwarf_soldier'),
      child: palette.color('dwarf_child'),
      need: palette.color('dwarf_need'),
      normal: palette.color('dwarf_normal'),
    };
    this.combatColors = {
      hostile: palette.color('hostile'),
      flash: palette.color('red'), web: palette.color('silk_white'),
      station: palette.color('zone_barracks'), patrol: palette.color('zone_range'),
      projectile: palette.color('white'), ward: palette.color('ward_cyan'),
    };
    for (const [kind, id] of Object.entries(DESIGNATION_TINTS)) this.tints.set(Number(kind) as Designation, palette.color(id as string));
    this.things = new ThingLayers(options.registry, palette, indexOf, this.scene);
    this.env = new EnvironmentLayers(palette, this.scene);
    this.debug = new DebugOverlayLayers(palette);
    this.surface = new SurfaceVariety(options.registry, palette);
    this.rockMaterial = new Uint8Array(ids.length + 1);
    for (const id of ids) {
      const cls = (materials.byId(id) as MaterialColorRow & { class?: string }).class;
      if (cls === 'stone' || cls === 'obsidian') this.rockMaterial[materials.index(id)] = 1;
    }
    this.sandMaterial = materials.has('sand') ? materials.index('sand') : -1;
    this.boneMaterial = new Uint8Array(ids.length + 1);
    for (const id of ids) {
      if ((materials.byId(id) as MaterialColorRow & { class?: string }).class === 'bone') this.boneMaterial[materials.index(id)] = 1;
    }
    this.boneGlyph = indexOf('•');
    this.wardMaterial = new Uint8Array(ids.length + 1);
    for (const id of ids) {
      if ((materials.byId(id) as MaterialColorRow & { class?: string }).class === 'ward') this.wardMaterial[materials.index(id)] = 1;
    }
  }

  /** The frame's glyph-side state from the scene: the animation phases, the biome, the hearth pulse. */
  private startFrame(): void {
    this.env.beginFrame(this.scene.animFrame);
    this.surface.setBiome(this.scene.biome);
    this.surfaceMemo.setBiome(this.scene.biome);
    this.things.pulse = this.env.slowPhase;
  }

  /**
   * The cell the last {@link compose} drew the map cursor on, or null (no cursor, out of view, or
   * the blink's hidden phase). A box drawn over the map leaves this cell to the cursor.
   */
  get cursorAt(): { readonly col: number; readonly row: number } | null {
    return this.cursorCell;
  }

  /** The layout of the last {@link compose}; the app maps mouse cells through it. */
  get layout(): Layout {
    return this.lastLayout;
  }

  /** `render.compose(readers, uiState) → CellBuffer` (23 § Interfaces). */
  compose(readers: ReaderSet, ui: ViewState, cols: number, rows: number): CellBuffer {
    const layout = computeLayout(cols, rows, ui.sidebarOpen, ui.sidebarOver ?? null);
    this.lastLayout = layout;
    this.cursorCell = null;
    if (this.buffer.cols !== cols || this.buffer.rows !== rows) {
      this.buffer = new CellBuffer(cols, rows);
    }
    const cells = this.buffer;
    cells.fill(GLYPH_NONE, this.black, this.black);
    if (ui.holeMap === true) {
      // Graphics mode: the map painter paints the map rect; nothing is composed there.
      const rect = layout.map;
      for (let row = rect.row; row < rect.row + rect.rows; row += 1) {
        const at = row * cols + rect.col;
        cells.glyph.fill(GLYPH_MAP_HOLE, at, at + rect.cols);
      }
      return cells;
    }
    this.scene.beginFrame(readers, ui);
    this.startFrame();

    const map = readers.map;
    const daylight = readers.calendar.isDaylight;
    const rect = layout.map;
    for (let row = 0; row < rect.rows; row += 1) {
      const y = ui.camY + row;
      for (let col = 0; col < rect.cols; col += 1) {
        const x = ui.camX + col;
        if (!map.inBounds(x, y, ui.z)) {
          this.edgeCell(cells, rect.col + col, rect.row + row, x, y, map.w, map.h);
          continue;
        }
        const cell = this.composeMapCell(readers, map.index(x, y, ui.z), x, y, ui.z, daylight);
        cells.setCell(rect.col + col, rect.row + row, cell);
      }
    }
    this.drawCursor(cells, ui, rect.cols, rect.rows);
    return cells;
  }

  /**
   * A cell of the map view beyond the map (§ Viewport and camera): east and south of it, where a map
   * narrower or shorter than the view leaves room, the world's edge, a rule along the map's side
   * and a dim hatch past it; north and west of it (the row under the stock bar) the void, black.
   */
  private edgeCell(cells: CellBuffer, col: number, row: number, x: number, y: number, w: number, h: number): void {
    if (x < 0 || y < 0) {
      cells.set(col, row, GLYPH_NONE, this.black, this.black);
      return;
    }
    const g = this.edgeGlyphs;
    const rule = x === w ? (y < h ? g.east : y === h ? g.corner : -1) : y === h && x < w ? g.south : -1;
    if (rule >= 0) cells.set(col, row, rule, this.edgeRule, this.black);
    else cells.set(col, row, g.hatch, this.edgeHatch, this.black);
  }

  /** `composeMapCell(i, x, y, z)`. */
  composeMapCell(
    readers: ReaderSet,
    i: TileIndex,
    x: number,
    y: number,
    z: number,
    daylight: boolean,
  ): Cell {
    const map = readers.map;
    const scene = this.scene;
    // A caller that composes one cell (the tests and the inspector) gets the frame set up here, at
    // frame 0 with the view it had; `compose` has done it already for a whole frame.
    if (scene.readers !== readers) {
      scene.rebind(readers);
      this.startFrame();
    }
    // Step 1: undiscovered tiles show nothing but the overlays the player placed.
    const mound = scene.mound(i);
    if (!mound && !scene.discovered(i)) {
      const marks = scene.overlays(i);
      return this.tunnelOver(this.overlays({ glyph: GLYPH_NONE, fg: this.undiscovered, bg: this.undiscovered }, marks, true, false), marks);
    }

    // Step 2: the terrain base, and the look-down through open tiles.
    // A barrow's mound still shut shows the ground on top of it: its grass, and the stone at its middle.
    const shown = mound ? i + map.w * map.h : i;
    let cell = this.cropOver(this.terrainCell(map, shown), i);
    if (mound) cell = { ...cell, bg: this.moundGreen };
    const nest = scene.monsters?.nest(i) ?? null;
    if (nest !== null) cell = { ...cell, glyph: this.nestGlyph, fg: nest > 0 ? this.nestFull : this.nestEmpty };
    if (map.kindAt(i) === TileKind.Floor && (scene.monsters?.dam(i) ?? null) !== null) cell = { ...cell, glyph: this.damGlyph, fg: this.damFg, bg: this.damBg };
    const ore = scene.oreSign(i);
    if (ore !== 0) cell = this.oreSignOver(cell, map.kindAt(i) === TileKind.Floor, ore);
    let sky = false;
    if (map.kindAt(i) === TileKind.Open) {
      const before = this.skyCell;
      this.skyCell = false;
      cell = this.lookDown(map, i, x, y, z, daylight);
      sky = this.skyCell;
      this.skyCell = before;
    }

    // Steps 3 to 7, each the layer of a system that arrives later.
    cell = this.fluidOver(cell, i);
    cell = this.buildingOver(cell, i);
    const item = scene.items(i);
    cell = item === null && scene.dressed ? this.dressOver(cell, i) : this.itemOver(cell, item);
    const creatures = this.inTurn(scene.creatures(i));
    const creature = creatures.length > 0;
    const glow = scene.glow(i);
    if (glow > 0) cell = { ...cell, bg: glow > 1 ? this.glowCore : this.glowHalo };
    const seen = creature ? (creatures[scene.cycle(creatures.length)] as SceneCreature) : null;
    if (seen !== null) cell = this.creatureCell(cell, seen, creatures.length === 1);
    // 14 § Carry the hearth: the pan of embers glows under its carrier.
    if (i === scene.embersAt) cell = { ...cell, bg: this.emberGlow };
    cell = this.projectileOver(cell, i);
    if (!creature) cell = this.env.particleOver(cell, i, x, y);

    // Steps 8 and 9. An empty sky cell already carries the night colour of step 2, so step 9
    // does not dim it a second time (D-103).
    const marks = scene.overlays(i);
    cell = this.artifactOver(this.overlays(cell, marks, false, creature), item, seen, creatures);
    if (MOCK.cell !== null) cell = MOCK.cell(i, cell, (ch) => this.glyphOf(ch));
    if (!sky) cell = this.lighting(cell, shown);
    if (MOCK.cellLit !== null) cell = MOCK.cellLit(i, cell, (ch) => this.glyphOf(ch));
    const mist = sky || !scene.misty ? null : scene.mist(i);
    if (mist !== null) cell = this.env.mereMistOver(cell, mist, i, !creature && scene.items(i) === null);
    if (!creature && marks.length > 0) cell = this.ladderOver(this.tunnelOver(cell, marks), marks);
    // A firebloom's 3×3 shows in `ember_orange` for the frame it blooms in, over light and dark alike.
    // A raising's: the body's tile in bone with its glyph in dark red, for that frame.
    cell = this.beastOver(cell, i);
    if (scene.raising(i)) return { ...cell, fg: this.raiseMark, bg: this.boneWhite };
    return scene.bloom(i) ? { ...cell, bg: this.emberOrange } : cell;
  }

  /**
   * `for k in 1..LEVELS_VISIBLE_BELOW: ... if kind[j] != Open or level(fluid[j]) > 0:
   * c = dim(fullCell(j), k); break; else: c = { ' ', -, outdoor(i) ? sky : abyss }`.
   *
   * A column that runs out of levels before it finds anything shows the same empty cell as one
   * that is open all the way down: there is nothing below to draw either way.
   */
  private lookDown(map: MapReader, i: TileIndex, x: number, y: number, z: number, daylight: boolean): Cell {
    for (let k = 1; k <= LEVELS_VISIBLE_BELOW; k += 1) {
      if (z - k < 0) break;
      const j = map.index(x, y, z - k);
      if (map.kindAt(j) !== TileKind.Open || map.fluidLevelAt(j) > 0) {
        return this.dim(this.fullCell(map, j), k);
      }
    }
    const outdoor = map.isOutdoor(i);
    const bg = outdoor ? (daylight ? this.skyDay : this.skyNight) : this.abyss;
    this.skyCell = true;
    return { glyph: GLYPH_NONE, fg: bg, bg };
  }

  /**
   * `fullCell(j) = creatureOver(itemOver(buildingOver(fluidOver(terrainCell(j), j), j), j), j)`:
   * levels below show everything, dimmed.
   */
  private fullCell(map: MapReader, j: TileIndex): Cell {
    let cell = this.cropOver(this.terrainCell(map, j), j);
    cell = this.fluidOver(cell, j);
    cell = this.buildingOver(cell, j);
    const item = this.scene.items(j);
    cell = this.itemOver(cell, item);
    const creatures = this.inTurn(this.scene.creatures(j));
    const seen = creatures.length > 0 ? (creatures[this.scene.cycle(creatures.length)] as SceneCreature) : null;
    if (seen !== null) cell = this.creatureCell(cell, seen, creatures.length === 1);
    return this.artifactOver(cell, item, seen, creatures);
  }

  /** What a tale's place is dressed with (`scene/dress.ts`), where nothing else lies. */
  private dressOver(cell: Cell, i: TileIndex): Cell {
    const sign = this.scene.dressAt(i).find((thing) => thing.glyph !== undefined)?.glyph;
    return sign === undefined ? cell : { ...cell, glyph: this.glyphOf(sign[0]), fg: this.palette.color(sign[1]) };
  }

  /** `terrainCell(i)`: the scene's terrain (kind, finish, flags, material) as a glyph and colours. */
  terrainCell(map: MapReader, i: TileIndex): Cell {
    const t = this.scene.terrainInto(map, i, this.terrainScratch, false);
    const material = this.materialColor(t.material);
    if ((t.flags & SF_WEB) !== 0) return { glyph: this.glyphOf('*'), fg: this.combatColors.web, bg: this.black };
    switch (t.kind) {
      case TileKind.Wall:
        // "Constructed walls use the block glyph regardless" (23 § Compositor step 2).
        if (t.finish === 'constructed' || t.finish === 'smoothed') return { glyph: GLYPH_SOLID_WALL, fg: material, bg: this.black };
        if (t.finish === 'engraved') return { glyph: GLYPH_ENGRAVED, fg: material, bg: this.black };
        return { glyph: this.wardMaterial[t.material] === 1 ? GLYPH_WARD_WALL : GLYPH_ROUGH_WALL, fg: material, bg: this.black };
      case TileKind.Floor:
        if ((t.flags & SF_GLASS) !== 0) return this.glassFloorCell(map, i, material);
        return this.floorCell(map, i, t, material);
      case TileKind.Ramp:
        return { glyph: GLYPH_RAMP, fg: material, bg: this.black };
      case TileKind.StairsUp:
        return { glyph: GLYPH_STAIRS_UP, fg: material, bg: this.black };
      case TileKind.StairsDown:
        return { glyph: GLYPH_STAIRS_DOWN, fg: material, bg: this.black };
      case TileKind.StairsUpDown:
        return { glyph: GLYPH_STAIRS_UPDOWN, fg: material, bg: this.black };
      case TileKind.Fortification:
        return { glyph: GLYPH_FORTIFICATION, fg: material, bg: this.black };
      case TileKind.Tree:
        return this.shaded(map, i, this.wildPlantCell(t, GLYPH_TREE, material));
      case TileKind.Sapling:
        return this.wildPlantCell(t, GLYPH_SAPLING, material, true);
      case TileKind.Shrub:
        return this.shaded(map, i, this.wildPlantCell(t, GLYPH_GRASS, material));
      case TileKind.Boulder:
        if ((t.flags & SF_BARROW) !== 0) return { glyph: GLYPH_BARROW_STONE, fg: this.barrowStone, bg: this.black };
        // 23 § Compositor step 2: a boulder of bone (a boneyard's spine) draws `•`.
        return { glyph: this.boneMaterial[t.material] === 1 ? this.boneGlyph : GLYPH_BOULDER, fg: material, bg: this.black };
      case TileKind.Open:
        // Reached through `fullCell` for an open tile that holds a fluid; the fluid layer (M3)
        // paints over it. On its own an open tile has no terrain of its own to draw.
        return { glyph: GLYPH_NONE, fg: this.abyss, bg: this.abyss };
      default:
        return { glyph: GLYPH_NONE, fg: this.black, bg: this.black };
    }
  }

  /** Step 2: a tree or shrub in its species colour, or a lighter or darker shade of it, by tile. */
  private shaded(map: MapReader, i: TileIndex, cell: Cell): Cell {
    return { glyph: cell.glyph, fg: this.surface.plantShade(cell.fg, this.scene.variant(map, i)), bg: cell.bg };
  }

  /** 07 § Player-facing behavior: wild plants take their species' authored glyph and color. */
  private wildPlantCell(t: SceneTerrain, fallbackGlyph: number, fallbackFg: Rgb, sapling = false): Cell {
    const plant = t.plant === null ? undefined : this.plantGlyphs.get(t.plant);
    return { glyph: sapling ? GLYPH_SAPLING : (plant?.glyph ?? fallbackGlyph), fg: plant?.fg ?? fallbackFg, bg: this.black };
  }

  /** 07 § Player-facing behavior: crops brighten by stage and flash at maturity. */
  private cropOver(cell: Cell, i: TileIndex): Cell {
    const crop = this.scene.crop(i);
    if (crop === null) return cell;
    const glyph = this.plantGlyphs.get(crop.species)?.glyph;
    if (glyph === undefined) return cell;
    const phase = this.scene.animFrame % 4;
    const fg = crop.ready && phase === 0
      ? this.cropFlash
      : this.palette.dim(this.cropGreen, 3 - Math.min(3, crop.stage));
    return { glyph, fg, bg: cell.bg };
  }

  /**
   * § Terrain, glass: a glass floor draws `+` in its material's colour over what lies below, dimmed:
   * magma or water under it shows through. The first level below that is not empty air is seen,
   * as the look-down sees it; with none, the floor lies on black.
   */
  private glassFloorCell(map: MapReader, i: TileIndex, material: Rgb): Cell {
    const plane = map.w * map.h;
    for (let k = 1; k <= LEVELS_VISIBLE_BELOW; k += 1) {
      const j = i - k * plane;
      if (j < 0) break;
      if (map.kindAt(j) !== TileKind.Open || map.fluidLevelAt(j) > 0) {
        const below = this.dim(this.fluidOver(this.terrainCell(map, j), j), k + 1);
        return { glyph: GLYPH_SMOOTH_FLOOR, fg: material, bg: below.bg !== this.black ? below.bg : below.fg };
      }
    }
    return { glyph: GLYPH_SMOOTH_FLOOR, fg: material, bg: this.black };
  }

  /**
   * The floor rows of § Terrain, applied in the order the document lists them: the worked state
   * chooses the glyph, then grass, mud, snow and ash override the colors.
   */
  private floorCell(map: MapReader, i: TileIndex, t: SceneTerrain, material: Rgb): Cell {
    const flags = t.flags;
    let glyph = GLYPH_ROUGH_FLOOR;
    let fg = material;
    let bg = this.black;
    if (t.finish === 'constructed') glyph = GLYPH_PAVED_FLOOR;
    else if (t.finish === 'engraved') {
      glyph = GLYPH_ENGRAVED;
      // "engraved floor: ☼, material (dimmed)".
      fg = this.palette.dim(material, 1);
    } else if (t.finish === 'smoothed') glyph = GLYPH_SMOOTH_FLOOR;

    const natural = t.finish === 'rough';
    // Grass outdoors draws its varied surface and its flowers through mud, which the first rain leaves
    // on every soil floor for good (04 § Mud): mud tints a bare floor only. 07 counts flowers the same way.
    const plainGrass = natural && (flags & (SF_SNOW | SF_ASH)) === 0 && (flags & SF_OUTDOOR) !== 0;
    const plain = plainGrass && (flags & SF_MUD) === 0;
    if ((flags & (SF_GRASS | SF_MOSS)) !== 0) {
      glyph = GLYPH_GRASS;
      fg = (flags & SF_MOSS) !== 0 ? this.moss : (flags & SF_DRY) !== 0 ? this.grassDry : this.grass;
      if (plainGrass) return this.surfaceCell(map, i, SurfaceKind.Grass, fg);
    } else if (plain) {
      return this.surfaceCell(map, i, this.rockMaterial[t.material] === 1 ? SurfaceKind.Rock : t.material === this.sandMaterial ? SurfaceKind.Sand : SurfaceKind.Bare, material);
    }
    if ((flags & SF_MUD) !== 0) fg = this.mud;
    if ((flags & SF_SNOW) !== 0) {
      fg = this.snowFg;
      bg = this.snowBg;
    }
    if ((flags & SF_ASH) !== 0) fg = this.ash;
    return { glyph, fg, bg };
  }

  /** Step 2 (T-1795): where a miner noticed ore, `£` on the ore's colour, white on a dark one and black on a pale one; stairs and a ramp keep their glyph. */
  private oreSignOver(cell: Cell, floor: boolean, ore: number): Cell {
    const bg = this.materialColor(ore);
    return { glyph: floor ? GLYPH_ORE_SIGN : cell.glyph, fg: relativeLuminance(bg) >= ORE_SIGN_PALE ? this.black : this.palette.color('white'), bg };
  }

  private materialColor(index: number): Rgb {
    const color = this.materialColors[index];
    return color === undefined ? this.noMaterial : color;
  }

  /** `dim(c, k)`: the cell's colors through the palette's cached dimming. */
  dim(cell: Cell, level: number): Cell {
    return {
      glyph: cell.glyph,
      fg: this.palette.dim(cell.fg, level),
      bg: this.palette.dim(cell.bg, level),
    };
  }

  /**
   * Step 10: the map cursor is the tile's glyph in `black` on `world_cursor`, whatever the tile, as
   * the world map's is; it blinks with the designation blink (phase 0 of the fast clock draws it,
   * phase 1 the tile's own cell) and is steady with reduced motion (23 § Animation).
   */
  private drawCursor(cells: CellBuffer, ui: ViewState, cols: number, rows: number): void {
    const cursor = ui.cursor;
    if (cursor === undefined || cursor === null) return;
    const col = cursor.x - ui.camX;
    const row = cursor.y - ui.camY;
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    if (!this.scene.reducedMotion && (this.scene.animFrame & 1) === 1) return;
    cells.set(col, row, cells.get(col, row).glyph, this.black, this.cursorBg);
    this.cursorCell = { col, row };
  }

  // ---------- the layers of steps 3 to 7 ----------

  /** Step 3, fluids (04), mist and fire (05): T-M3-08. */
  private fluidOver(cell: Cell, i: TileIndex): Cell {
    return this.env.fluidOver(cell, this.scene.fluid(i));
  }

  /** Step 4, buildings (14; T-M2-10). */
  private buildingOver(cell: Cell, i: TileIndex): Cell {
    const b = this.scene.building(i);
    if (b === null) return cell;
    const drawn = this.things.buildingCell(cell, b);
    // 13 § Artifacts: a named piece keeps the ground it had as an item.
    return b.art === true ? { ...drawn, bg: this.artifactGround } : drawn;
  }

  /** Step 5, items (13; T-M2-10), and over them a packed charge's face (T-837). */
  private itemOver(cell: Cell, it: SceneItem | null): Cell {
    return it === null ? cell : this.chargeOver(this.things.itemCell(cell, it), it);
  }

  /** How a creature ranks for step 6 (the scene's rule): dwarves, hostiles, tame, wild. */
  rankOf(readers: ReaderSet, id: EntityId): CreatureRank {
    return this.scene.rankOf(readers, id);
  }

  /**
   * The creature step 6 draws on a tile: "topmost by priority: dwarves > hostiles > tame > wild >
   * vermin", ties to the lowest id; "stealthed hostiles are not drawn" (the scene's rule).
   */
  topCreature(i: TileIndex): EntityId | null {
    return this.scene.topCreature(i);
  }

  /** A dwarf's state color (23 § Palette › State colors), by the scene's state key. */
  stateColor(readers: ReaderSet, id: EntityId): Rgb {
    return this.stateColors[this.scene.stateKey(readers, id)];
  }

  /** The creatures that take turns on a tile (step 6): vermin have none while another creature stands there, and one between them among goods. */
  private inTurn(here: readonly SceneCreature[]): readonly SceneCreature[] {
    if (here.length < 2 || here[here.length - 1]?.rank !== CreatureRank.Vermin) return here;
    // Alone with goods, the first stands for them all: each with a turn of its own could miss every beat.
    if (here[0]?.rank === CreatureRank.Vermin) return here[0].amongGoods === undefined ? here : here.slice(0, 1);
    return here.filter((c) => c.rank !== CreatureRank.Vermin);
  }

  /** Step 6, creatures (10, 08, 18): "species glyph, color by state". */
  private creatureCell(cell: Cell, cr: SceneCreature, alone: boolean, blink = ((this.scene.animFrame >> 1) & 1) === 1): Cell {
    // 23 § Animation: a lingerer alternates with the cell under it (among others on its tile, it has its turn of theirs).
    if (cr.rank === CreatureRank.Lingerer && alone && blink && !this.scene.reducedMotion) return cell;
    // Vermin take turns with the goods under them, half of them on each beat.
    if (cr.amongGoods !== undefined && !cr.flash && !this.scene.reducedMotion && blink === ((cr.entity & 1) === 0)) return cell;
    const look = MOCK.creatures.get(cr.entity);
    if (look?.hidden === true) return cell;
    if (look?.glyph !== undefined) return { glyph: this.glyphOf(look.glyph), fg: look.fg ?? this.noMaterial, bg: look.bg ?? cell.bg };
    const glyph = cr.unconscious && blink ? this.glyphOf('_') : ((cr.named === true ? this.namedGlyph.get(cr.species) : undefined) ?? this.speciesGlyph[cr.species] ?? GLYPH_NONE);
    const fg = cr.state !== null ? this.stateColors[cr.state] : cr.hostile && cr.art !== undefined && !cr.flash && !cr.ward ? this.artifactCaptain : (cr.hostile || cr.threat === true) && !this.ownColor.has(cr.species) ? this.combatColors.hostile
      : ((cr.named === true ? this.namedFg.get(cr.species) : undefined) ?? this.speciesFg[cr.species] ?? this.noMaterial);
    // 18 § Great beasts: a white letter on red ground, from the moment the map shows it.
    if (cr.great === true && cr.hostile && !cr.flash && !cr.ward) return { glyph, fg: this.combatColors.projectile, bg: this.combatColors.hostile };
    // 25 § Player-facing behavior: a warded creature stands on a dimmed `ward_cyan` background.
    const bg = cr.flash ? this.combatColors.flash : cr.ward ? this.combatColors.ward : this.ground.get(cr.species) ?? cell.bg;
    // 10 § Inspiration: a star by turns with the glyph, violet while an idea waits for an answer, gold while one is made; with Reduced motion the glyph itself has the colour.
    if (cr.idea !== undefined && !cr.flash && (blink || this.scene.reducedMotion)) return { glyph: this.scene.reducedMotion ? glyph : this.glyphOf('*'), fg: cr.idea === 'asks' ? this.inspiredViolet : this.artifactGold, bg };
    return { glyph, fg, bg };
  }

  /**
   * An artifact's mark (13 § Artifacts), laid over the tint of the stockpile or zone and before the
   * light: `artifact_ground` under one that lies loose and under whoever has one on it, a foe's on
   * `artifact_gold` (its letter is in `artifact_captain`). Of several creatures taking turns on a tile
   * the one with an artifact marks it at every turn, a foe's band in his colours. An attack's flash and a ward's ground win.
   */
  private artifactOver(cell: Cell, item: SceneItem | null, seen: SceneCreature | null, all: readonly SceneCreature[]): Cell {
    if (seen !== null) {
      const bearer = seen.art !== undefined ? seen : all.find((c) => c.art !== undefined);
      if (bearer === undefined || seen.flash || seen.ward) return cell;
      return bearer.hostile ? { ...cell, fg: seen.hostile ? this.artifactCaptain : cell.fg, bg: this.artifactGold } : { ...cell, bg: this.artifactGround };
    }
    return item?.art === true || item?.artUnder === true ? { ...cell, bg: this.artifactGround } : cell;
  }

  /** After step 9 (18 § Great beasts), on the ground's own colour: `▲` under one on a level above, over what stands there; `:` where one hides, two eyes. */
  private beastOver(cell: Cell, i: TileIndex): Cell {
    const marks = this.scene.monsters;
    if (marks === null) return cell;
    if (marks.above(i) !== null) return this.beastMark(cell, 'above');
    const blink = !this.scene.reducedMotion && this.scene.animFrame % EYES_BLINK_FRAMES === EYES_BLINK_FRAMES - 1;
    return marks.eyes(i) && !blink ? this.beastMark(cell, 'eyes') : cell;
  }

  /** `▲` under a great beast on a level above, `:` where one hides. */
  private beastMark(cell: Cell, mark: 'above' | 'eyes'): Cell {
    return mark === 'above' ? { glyph: GLYPH_RAMP, fg: this.combatColors.hostile, bg: cell.bg } : { glyph: this.eyesGlyph, fg: this.combatColors.flash, bg: cell.bg };
  }

  /**
   * The cells of a Legend row (24 § Help, Colours and marks): each sample of `legend-marks.ts` on a bare
   * floor of granite, drawn by the steps that draw the map.
   */
  legendCells(samples: readonly LegendSample[]): Cell[] {
    const materials = this.registry.table('materials');
    const floor: Cell = { glyph: GLYPH_ROUGH_FLOOR, fg: this.materialColor(materials.index('granite')), bg: this.black };
    return samples.map((sample) => {
      switch (sample.kind) {
        case 'creature': {
          const creature: SceneCreature = { entity: 1, species: this.registry.table('creatures').index(sample.species), speciesId: sample.species, rank: sample.state === undefined ? CreatureRank.Hostile : CreatureRank.Dwarf,
            state: sample.state ?? null, hostile: false, unconscious: false, asleep: false, ward: false, flash: false, glow: false, carrying: null, ...sample.as };
          return this.artifactOver(this.creatureCell(floor, creature, true, sample.turn === true), null, creature, [creature]);
        }
        case 'artifact': {
          const item: SceneItem = { entity: 1, type: this.registry.table('items').index(sample.item), typeId: sample.item, material: 0, units: 1, count: 1, more: false, refuse: null, inContainer: false, art: true, charge: null };
          return this.artifactOver(this.things.itemCell(floor, item), item, null, []);
        }
        case 'building': return this.things.buildingCell(floor, { entity: 1, typeId: sample.type, dx: 0, dy: 0, orientation: 0, stage: 'built', role: 'plain', state: null, locked: false, danger: false, material: materials.index(sample.material), magma: false, occupant: null, ...sample.as });
        case 'beast': return this.beastMark(floor, sample.mark);
        case 'ore_sign': return this.oreSignOver(floor, true, materials.index(sample.material));
        case 'overlay': return sample.overlay.kind === 'designation' ? this.designationOver(floor, sample.overlay, false, false, sample.turn === true, sample.digits === true)
          : this.overlays(floor, [sample.overlay], false, false);
      }
    });
  }

  /** Step 7: a projectile's current tile and direction from the last ray segment. */
  private projectileOver(cell: Cell, i: TileIndex): Cell {
    const p = this.scene.projectile(i);
    if (p === null) return cell;
    const glyph = p.dx === 0 ? '|' : p.dy === 0 ? '-' : p.dx === p.dy ? '\\' : '/';
    return { glyph: this.glyphOf(glyph), fg: this.combatColors.projectile, bg: cell.bg };
  }

  /** Step 2's natural outdoor surface of a tile, kept by its column while its kind and colour stay (`SurfaceMemo`). */
  private surfaceCell(map: MapReader, i: TileIndex, kind: SurfaceKind, color: Rgb): Cell {
    const plane = map.w * map.h;
    const col = i % plane;
    const z = (i - col) / plane;
    const kept = this.surfaceMemo.get(plane, col, z, kind, color);
    if (kept !== null) return kept;
    const x = col % map.w;
    const y = (col - x) / map.w;
    const h = this.scene.variant(map, i);
    const cell = kind === SurfaceKind.Grass ? this.surface.grass(color, x, y, h) : this.surface.bareFloor(color, kind === SurfaceKind.Rock, x, y, h, kind === SurfaceKind.Sand);
    this.surfaceMemo.put(plane, col, z, kind, color, cell);
    return cell;
  }

  /** 23 § Compositor (T-824): a heard tunnel's dotted line, `·` in `hostile`, dimmer where it is still to be dug; over undiscovered rock too. */
  private tunnelOver(cell: Cell, marks: readonly SceneOverlay[]): Cell {
    const last = marks[marks.length - 1];
    if (last === undefined || last.kind !== 'tunnel') return cell;
    return { glyph: GLYPH_PEBBLE, fg: last.dug ? this.combatColors.hostile : blend(this.combatColors.hostile, cell.bg, 0.5), bg: cell.bg };
  }

  /**
   * 23 § Compositor (18 § Siege breakers, ladders): a scaling ladder raised against a wall draws `╫`
   * in `hostile` over the wall; one pushed down lies at its foot, `═` in `hostile` blended toward the ground.
   */
  private ladderOver(cell: Cell, marks: readonly SceneOverlay[]): Cell {
    const ladder = marks.find((o) => o.kind === 'ladder');
    if (ladder === undefined || ladder.kind !== 'ladder') return cell;
    const hostile = this.combatColors.hostile;
    return ladder.up ? { glyph: this.glyphOf('╫'), fg: hostile, bg: cell.bg } : { glyph: this.glyphOf('═'), fg: blend(hostile, cell.bg, 0.35), bg: cell.bg };
  }

  /** An item packed as a charge draws its items row's glyph in its row's colour (a powder keg `δ` in `charcoal_gray`). */
  private packedLook(item: string): { glyph: number; fg: Rgb } {
    let look = this.packedLooks.get(item);
    if (look === undefined) {
      const items = this.registry.table<{ id: string; glyph?: string; fg?: string }>('items');
      const row = items.has(item) ? items.byId(item) : undefined;
      look = {
        glyph: this.glyphOf(Array.from(row?.glyph ?? '?')[0] ?? '?'),
        fg: row?.fg !== undefined && this.palette.has(row.fg) ? this.palette.color(row.fg) : this.noMaterial,
      };
      this.packedLooks.set(item, look);
    }
    return look;
  }

  /** Step 5 (T-837): a packed charge's face shows what was packed, over the items there, under a creature. */
  private chargeOver(cell: Cell, it: SceneItem): Cell {
    if (it.charge === null) return cell;
    const look = this.packedLook(it.charge);
    return { glyph: look.glyph, fg: look.fg, bg: cell.bg };
  }

  /** Presentation event subscription: the scene's attack flashes and fireblooms. */
  onEvents(events: readonly GameEvent[], animFrame: number): void {
    this.scene.onEvents(events, animFrame);
  }

  /**
   * Step 8, the overlay stack in the scene's fixed order (the heard tunnel aside, drawn after step 9).
   * "Overlays alter `bg` or replace the glyph but never hide a creature".
   */
  private overlays(cell: Cell, marks: readonly SceneOverlay[], undiscovered: boolean, creature: boolean): Cell {
    let c = cell;
    for (const o of marks) {
      switch (o.kind) {
        case 'designation': c = this.designationOver(c, o, undiscovered, creature); break;
        case 'zone': c = this.things.zoneCell(c, o); break;
        case 'squad': c = { ...c, bg: blend(c.bg, o.role === 'station' ? this.combatColors.station : this.combatColors.patrol, ZONE_TINT_ALPHA) }; break;
        case 'usage': c = this.things.usageCell(c, o.band); break;
        // `light`: a tile in comfort light (14's `comfortLightAt`) takes `glow_halo`.
        case 'light': c = { ...c, bg: this.glowHalo }; break;
        case 'fluid_level': if (!creature) c = this.env.fluidLevelCell(c, o.level); break;
        case 'temperature': c = this.env.temperatureCell(c, o.celsius); break;
        case 'job': c = this.debug.jobCell(c, o.role); break;
        case 'connectivity': c = this.debug.connectivityCell(c, o.label); break;
        case 'path': c = this.debug.pathCell(c); break;
        case 'chunk_edge': c = this.debug.chunkCell(c); break;
        // 19 § Hearth alert retreat: a tile a hostile shooter can shoot into, on a dim red ground.
        case 'fire_line': c = { ...c, bg: blend(c.bg, this.combatColors.hostile, FIRE_LINE_TINT_ALPHA) }; break;
        case 'tunnel':
        case 'ladder': break;
      }
    }
    return c;
  }

  /**
   * `designations` (default on): "`bg` tinted by designation kind …, priority digit as glyph when
   * the `priority digits` sub-toggle is on"; on an undiscovered tile the designation is drawn "as an
   * outline": `░` in the tint over the undiscovered background (D-067). Digits "replace glyph only
   * if no creature".
   */
  private designationOver(cell: Cell, d: SceneOverlay & { kind: 'designation' }, undiscovered: boolean, creature: boolean,
    second = !this.scene.reducedMotion && (this.scene.animFrame & 1) === 1, digits = this.scene.overlayOn(OVERLAY_PRIORITY_DIGITS) && !creature): Cell {
    const tint = this.tints.get(d.designation);
    if (tint === undefined) return cell;
    if (undiscovered) return { glyph: GLYPH_DESIGNATION_OUTLINE, fg: tint, bg: cell.bg };
    // 23 § Animation: on the fast clock's second phase a queued designation shows the bare tile and
    // an assigned one its tint brightened; a blocked one, and every one with reduced motion, is steady.
    let bg = tint;
    if (second) {
      if (d.work === 'queued') return cell;
      if (d.work === 'assigned') bg = brighten(tint, DESIGNATION_PULSE_FACTOR);
    }
    return { glyph: digits ? GLYPH_DIGIT_0 + d.priority : cell.glyph, fg: cell.fg, bg };
  }

  /** Step 9, night, storm and fog dimming (06 weather): the scene's steps. */
  private lighting(cell: Cell, i: TileIndex): Cell {
    const l = this.scene.lighting(i);
    const k = l.night + l.fog;
    return k === 0 ? cell : this.dim(cell, k);
  }
}
