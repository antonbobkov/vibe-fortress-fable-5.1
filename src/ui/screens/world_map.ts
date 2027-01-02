/**
 * The world map screen: `04-implementation/ui-screens/menus-and-world.md` § World map,
 * `02-systems/01-world-generation.md` § Player-facing behavior and 24 § Screens outside the
 * fortress ("the map with the cursor; the region panel on the right; the filter panel (`f`);
 * `Embark` (`Enter` on a valid region). Legend of biome glyphs (`?`)"), with the `world_map`
 * keys of `ui-keymap-and-screens.md` (arrows move the cursor, `Shift`: 8).
 *
 * The region panel states the record in words; "Regions that cannot be embarked on (ocean,
 * glacier) say so." The filter panel narrows `findRegions`: matching regions keep full color,
 * the others dim.
 *
 * In graphics mode (24 § Graphical interface › Screens outside the fortress) the map's cells are
 * holes that the app has the screen paint ({@link ScreenPictures}): each region its biome's picture
 * with its river, lake, home or ruin over it, the cursor a thick `world_cursor` frame (`render/world-map.ts`). The
 * side panel is a stone panel; the filter's check boxes are toggles and its biomes, and the legend's,
 * show their pictures. Every word, key and click is the glyph layout's.
 */

import { SIDEBAR_COLS } from '@core/constants';
import type { Registry } from '@core/registry';
import type { Civ, Edge } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { WorldMapCompositor, WorldPictureFrame, WorldPictureTarget } from '@render/world-map';
import { WORLD_RIVER_KEY, WORLD_RUIN_KEY, worldBiomeKey, worldHomeKey } from '@render/sprites/world-keys';
import type { RoostCount } from '@systems/terrain/generate/roost-survey';
import { localMapSpec, siteFrostbite, siteLacks, siteSummary, type LocalMapSpec, type SiteSummary } from '@systems/embark';
import { CIVS, hasLandRoute, matchesFilter, type RegionFilter, type RegionRecord, type WorldMap } from '@systems/worldgen';
import { COMES_LABEL_COLS, FRONT_WIDE_COLS, FRONT_WIDE_ROWS, SITE_LABEL_COLS, SITE_LIST_NAMES, SITE_SURVEY_REST_MS, START_SITE_EASY_BIOMES, START_SITE_HARD_BIOMES, START_SITE_PERIL_MAX, START_SITE_REACH_DIVISOR } from '../constants';
import { beastAimText, beastName, regionBeasts } from '../beast-lines';
import type { KeyContext, Keymap } from '../keymap';
import { clickHit, type CellPointer, type CellWheel, type Screen } from '../screen';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { bar, button, label, list, separator, type ListState } from '../widgets';
import { chainText, listText, wrapHang, wrapText } from '../messages';
import { goodsText, scarceText } from '../site-words';
import { creatureIcon, drawIcon } from '../panels/building';
import { firstRaidYear } from '../raid-lines';
import { sortByWords } from '../words-order';

/** The season words of `ui.season.<word>`, spring … winter. */
const SEASON_WORDS = ['spring', 'summer', 'autumn', 'winter'] as const;

/** `01` § Region record: ratings are integers 0–`RATING_MAX`; the wireframe draws five cells. */
export const RATING_BAR_CELLS = 5;
const RATING_TOP = 4;

/** `world_map` › arrows: "move the cursor (`Shift`: 8)". */
export const WORLD_CURSOR_SHIFT_STEP = 8;

/** `ui-keymap-and-screens.md` § Mouse: the wheel over the sidebar "scrolls … three rows a notch". */
const WHEEL_ROWS = 3;

/**
 * A screen that paints pictures of its own into the holes it left in its cells (graphics mode): the
 * app calls it after the screen has drawn and before the interface's painter draws the other cells.
 */
export interface ScreenPictures {
  paintPictures(target: WorldPictureTarget): void;
}

/** Whether a screen paints pictures of its own. */
export function hasPictures(screen: object): screen is ScreenPictures {
  return typeof (screen as Partial<ScreenPictures>).paintPictures === 'function';
}

export interface WorldMapHost {
  embark(world: WorldMap, regionId: number): void;
  back(): void;
  /**
   * The presentation clock and the Reduced motion setting (23 § Animation), which blink the
   * cursor; absent: a steady cursor.
   */
  animation?(): { readonly animFrame: number; readonly reducedMotion: boolean };
  /** The fortresses that ended on a region of this world, from the Legends (T-672); absent: none. */
  ruins?(regionId: number): readonly { readonly fortress: string; readonly cause: string }[];
  /** A look at a region's own local map for its bat roosts, a piece at each `next` (§ Site summary); absent: no Bats row. */
  roosts?(regionId: number): Iterator<void, RoostCount>;
}

interface BiomeRow {
  readonly id: string;
  readonly name: string;
  readonly glyph: string;
  readonly embarkable: boolean;
}

interface NamedRow {
  readonly id: string;
  readonly name: string;
}

type TriState = 'any' | 'yes' | 'no';

/** The colour of a region panel line: the name, plain text, a note, a missing essential. */
export type PanelTone = 'key' | 'text' | 'dim' | 'alert';

/** One line of the region panel: words in a tone, or a rating with its bar. */
export type PanelLine = { readonly text: string; readonly fg: PanelTone; /** The species whose picture stands in the line's first cell. */ readonly icon?: string; /** What a click on the line does; its key is drawn as one. */ readonly go?: () => void } | { readonly rating: string; readonly value: number };

/** A row of the filter panel; `range` marks a rating bound, stepped by its `[-]` and `[+]`. */
export interface FilterRow {
  readonly text: string;
  readonly toggle: () => void;
  readonly adjust: (d: number) => void;
  readonly range?: true;
}

/** The filter panel's state; everything open by default. */
export interface FilterState {
  excludedBiomes: string[];
  wealth: [number, number];
  peril: [number, number];
  temper: [number, number];
  river: TriState;
  volcano: TriState;
  traits: string[];
}

export function defaultFilter(): FilterState {
  return {
    excludedBiomes: [],
    wealth: [0, RATING_TOP],
    peril: [0, RATING_TOP],
    temper: [0, RATING_TOP],
    river: 'any',
    volcano: 'any',
    traits: [],
  };
}

/** The `RegionFilter` of `world.findRegions` a filter state stands for. */
export function regionFilterOf(state: FilterState, allBiomes: readonly string[]): RegionFilter {
  const f: { -readonly [K in keyof RegionFilter]: RegionFilter[K] } = {
    wealth: state.wealth,
    peril: state.peril,
    temper: state.temper,
  };
  if (state.excludedBiomes.length > 0) f.biomes = allBiomes.filter((b) => !state.excludedBiomes.includes(b));
  if (state.river !== 'any') f.river = state.river === 'yes';
  if (state.volcano !== 'any') f.volcano = state.volcano === 'yes';
  if (state.traits.length > 0) f.traits = state.traits;
  return f;
}

function capitalize(text: string): string {
  return text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

export class WorldMapScreen implements Screen, ScreenPictures {
  readonly id = 'world_map' as const;

  captionKeys(): readonly KeyContext[] { return ['world_map', 'panel']; }
  cursor: { x: number; y: number };
  camX = 0;
  camY = 0;
  mode: 'region' | 'filter' | 'legend' = 'region';
  filter: FilterState = defaultFilter();
  readonly filterList: ListState = { selected: 0, scroll: 0 };
  private last: Surface | null = null;
  private mapCols = 0;
  private mapRows = 0;
  private readonly biomes: BiomeRow[];
  private readonly traitNames: Map<string, string>;
  private readonly civNames: Map<string, string>;
  private readonly materialNames: Map<string, string>;
  private readonly plantNames: Map<string, string>;
  private readonly creatureNames: Map<string, string>;
  private siteCache: { regionId: number; summary: SiteSummary; civEdges: LocalMapSpec['civEdges'] } | null = null;
  /** The sites looked at for bat roosts, and the look the cursor's site is having. */
  private readonly roosts = new Map<number, RoostCount>();
  private survey: { readonly regionId: number; readonly since: number; run: Iterator<void, RoostCount> | null } | null = null;
  /** Graphics mode: what the map's holes show, as last drawn; null in glyph mode. */
  private picture: WorldPictureFrame | null = null;
  /** The first region panel line shown; the panel scrolls when its text is longer than it. */
  regionScroll = 0;
  private panelCols = SIDEBAR_COLS;

  constructor(
    readonly world: WorldMap,
    private readonly host: WorldMapHost,
    private readonly keymap: Keymap,
    private readonly strings: Strings,
    private readonly compositor: WorldMapCompositor,
    private readonly registry: Registry,
  ) {
    const biomes = registry.table<BiomeRow>('biomes');
    // The filter's and the legend's biomes A to Z by the names they show.
    this.biomes = sortByWords(biomes.ids().map((id) => biomes.byId(id) as BiomeRow), (b) => b.name);
    const names = (table: string): Map<string, string> => {
      const t = registry.table<NamedRow>(table);
      return new Map(t.ids().map((id) => [id, (t.byId(id) as NamedRow).name]));
    };
    this.traitNames = names('regionTraits');
    this.materialNames = names('materials');
    this.plantNames = names('plants');
    this.creatureNames = names('creatures');
    const civs = registry.table<NamedRow>('civilizations');
    this.civNames = new Map(civs.ids().map((id) => [id, (civs.byId(id) as NamedRow).name.replace(/^the /, '')]));
    this.cursor = this.startCursor();
  }

  /**
   * Where the cursor starts: the region nearest the centre where a fortress can embark (and that the
   * filter keeps, when one is set), by Chebyshev distance, ties to the lowest id. It prefers a good
   * site (`good`) within the world's size / `START_SITE_REACH_DIVISOR` of the centre: of those, one of
   * an easy start's biome (`START_SITE_EASY_BIOMES`), else of a biome that is no hard start's
   * (`START_SITE_HARD_BIOMES`), else any; among sites of that ease one of peril 1 or 2 that goblins
   * visit, else a quiet one, else one of a higher peril (`START_SITE_PERIL_MAX`); of those one without `beastwood`; and of those the nearest. With no good site,
   * the nearest with no frostbite from the first night; else the nearest. The centre on a world with none.
   */
  private startCursor(): { x: number; y: number } {
    const size = this.world.size;
    const mid = Math.floor(size / 2);
    const matches = this.matches();
    const nearest = (keep: (r: RegionRecord) => boolean): RegionRecord | null => {
      const sites = this.byDistance(mid, mid, keep);
      // An easy start's biome first, a hard start's last; then who comes there; then one without wolves and bears in double packs.
      const rank = (r: RegionRecord): number => (START_SITE_EASY_BIOMES.includes(r.biome) ? 0 : START_SITE_HARD_BIOMES.includes(r.biome) ? 6 : 3) + this.perilRank(r) + (r.traits.includes('beastwood') ? 0.5 : 0);
      // The sites come nearest first, so the first of a rank is its nearest, and a site of no better
      // rank than the best found so far needs no look.
      let best: RegionRecord | null = null;
      for (const r of sites) {
        if (this.distance(r.id, mid, mid) > Math.floor(size / START_SITE_REACH_DIVISOR)) break;
        if (best !== null && rank(r) >= rank(best)) continue;
        if (this.good(r)) best = r;
        if (best !== null && rank(best) === 0) break;
      }
      return best ?? sites.find((r) => this.thaws(r)) ?? sites[0] ?? null;
    };
    const site = (matches === undefined ? null : nearest((r) => this.embarkable(r) && matches(r.id))) ?? nearest((r) => this.embarkable(r));
    return site === null ? { x: mid, y: mid } : { x: site.id % size, y: Math.floor(site.id / size) };
  }

  /** Regions between a region and a place, by Chebyshev distance. */
  private distance(id: number, x: number, y: number): number {
    const size = this.world.size;
    return Math.max(Math.abs((id % size) - x), Math.abs(Math.floor(id / size) - y));
  }

  /** The regions kept, nearest a place first; they come in id order and the sort is stable, so ties go to the lowest id. */
  private byDistance(x: number, y: number, keep: (r: RegionRecord) => boolean): RegionRecord[] {
    return this.world.regions.filter(keep).sort((a, b) => this.distance(a.id, x, y) - this.distance(b.id, x, y));
  }

  /** No frostbite from the first night (02 § Site summary). */
  private thaws(r: RegionRecord): boolean {
    return siteFrostbite(localMapSpec(this.world, r.id, this.registry), this.registry)?.arrival !== true;
  }

  /** A good site: no frostbite from the first night and no missing essential (§ What a site has and lacks). */
  private good(r: RegionRecord): boolean {
    return this.thaws(r) && siteLacks(localMapSpec(this.world, r.id, this.registry), this.registry).length === 0;
  }

  /** 0 for a place that goblins visit at a peril a first hall can bear, 1 for a quiet one, 2 for a worse one. */
  private perilRank(r: RegionRecord): number {
    if (firstRaidYear(this.registry, r.peril, r.traits) === null) return 1;
    return r.peril <= START_SITE_PERIL_MAX ? 0 : 2;
  }

  /** The place `[n]` goes to from a quiet one with no filter set, by the region it was looked for from. */
  private visitedCache: { readonly from: number; readonly to: number | null } | null = null;

  /** From a quiet site, with no filter set: the nearest good site of an easy start's biome that goblins visit (`perilRank` 0); null for any other site and with none. */
  private visitedNear(): number | null {
    const at = this.region();
    if (this.matches() !== undefined || at === undefined || !this.embarkable(at) || this.perilRank(at) !== 1) return null;
    if (this.visitedCache?.from !== at.id) {
      const sites = this.byDistance(this.cursor.x, this.cursor.y, (r) => START_SITE_EASY_BIOMES.includes(r.biome) && this.perilRank(r) === 0);
      this.visitedCache = { from: at.id, to: sites.find((r) => this.good(r))?.id ?? null };
    }
    return this.visitedCache.to;
  }

  /** Put the cursor on a region: a new embark after an abandoned fortress starts on its site. */
  focus(regionId: number): void {
    if (this.world.regions[regionId] === undefined) return;
    this.cursor = { x: regionId % this.world.size, y: Math.floor(regionId / this.world.size) };
    this.regionScroll = 0;
    this.follow();
  }

  get regionId(): number {
    return this.cursor.y * this.world.size + this.cursor.x;
  }

  region(): RegionRecord | undefined {
    return this.world.regions[this.regionId];
  }

  embarkable(region: RegionRecord | undefined): boolean {
    if (region === undefined) return false;
    return this.biomes.find((b) => b.id === region.biome)?.embarkable === true;
  }

  private matches(): ((id: number) => boolean) | undefined {
    const f = regionFilterOf(this.filter, this.biomes.map((b) => b.id));
    const open = defaultFilter();
    const isOpen = JSON.stringify(this.filter) === JSON.stringify(open);
    if (isOpen) return undefined;
    return (id) => {
      const r = this.world.regions[id];
      return r !== undefined && matchesFilter(r, f);
    };
  }

  /** The sites the filter keeps, by id: the regions it keeps where a fortress can embark (no ocean). */
  private sites(): readonly RegionRecord[] {
    const m = this.matches();
    return this.world.regions.filter((r) => this.embarkable(r) && (m === undefined || m(r.id)));
  }

  /** The number of sites the filter keeps. */
  matchCount(): number {
    return this.sites().length;
  }

  /**
   * `[n]`: the cursor on the next site the filter keeps, row by row over the map, and round again. With
   * no filter set, from a quiet site to the nearest easy one that goblins visit, and from any other nowhere.
   */
  nextMatch(): void {
    if (this.matches() === undefined) {
      const to = this.visitedNear();
      if (to !== null) this.focus(to);
      return;
    }
    const sites = this.sites();
    const next = sites.find((r) => r.id > this.regionId) ?? sites[0];
    if (next !== undefined) this.focus(next.id);
  }

  /** The `[n]` button and, with the cursor on a site the filter keeps, which of them it is ("3 of 15"); nothing with no filter set. */
  private matchButton(surface: Surface, col: number, row: number): void {
    if (this.matches() === undefined) return;
    const sites = this.sites();
    if (sites.length === 0) return;
    const end = col + button(surface, col, row, 'n', this.strings.get('ui.worldmap.next_match'), () => this.nextMatch()) + 2;
    const at = sites.findIndex((r) => r.id === this.regionId);
    if (at >= 0) label(surface, end, row, this.strings.get('ui.worldmap.match_of', { k: at + 1, n: sites.length }), { fg: surface.theme.value });
  }

  moveCursor(dx: number, dy: number): void {
    const size = this.world.size;
    this.cursor = {
      x: Math.max(0, Math.min(size - 1, this.cursor.x + dx)),
      y: Math.max(0, Math.min(size - 1, this.cursor.y + dy)),
    };
    this.regionScroll = 0;
    this.follow();
  }

  /** Keep the cursor inside the visible map rectangle. */
  private follow(): void {
    const size = this.world.size;
    if (this.mapCols <= 0 || this.mapRows <= 0) return;
    if (this.cursor.x < this.camX) this.camX = this.cursor.x;
    if (this.cursor.x >= this.camX + this.mapCols) this.camX = this.cursor.x - this.mapCols + 1;
    if (this.cursor.y < this.camY) this.camY = this.cursor.y;
    if (this.cursor.y >= this.camY + this.mapRows) this.camY = this.cursor.y - this.mapRows + 1;
    this.camX = Math.max(0, Math.min(Math.max(0, size - this.mapCols), this.camX));
    this.camY = Math.max(0, Math.min(Math.max(0, size - this.mapRows), this.camY));
  }

  draw(surface: Surface): void {
    this.last = surface;
    // A large screen: the map as wide as the world, at most, and the panel takes the rest, so no
    // empty band stands between them (menus-and-world.md § World map).
    const wide = surface.cols >= FRONT_WIDE_COLS && surface.rows >= FRONT_WIDE_ROWS;
    const narrow = Math.min(SIDEBAR_COLS, Math.max(0, surface.cols - 20));
    const side = wide ? surface.cols - 1 - Math.min(this.world.size, surface.cols - SIDEBAR_COLS - 1) : narrow;
    this.panelCols = side;
    this.mapCols = surface.cols - side - 1;
    this.mapRows = surface.rows;
    this.follow();
    const matches = this.matches();
    const animation = this.host.animation?.() ?? { animFrame: 0, reducedMotion: true };
    const graphics = surface.mode === 'graphics';
    const mapRect = { col: 0, row: 0, cols: this.mapCols, rows: this.mapRows };
    this.compositor.compose(
      surface.cells,
      mapRect,
      this.world,
      { camX: this.camX, camY: this.camY, cursor: this.cursor, animFrame: animation.animFrame, reducedMotion: animation.reducedMotion, ruined: (id) => this.ruined(id), holes: graphics, ...(matches === undefined ? {} : { matches }) },
    );
    this.picture = graphics ? { ...this.pictureFrame(mapRect, matches), cursorLit: animation.reducedMotion || (animation.animFrame & 1) === 0 } : null;
    surface.hit(mapRect, () => {});
    const rule = surface.glyphs.index('│');
    for (let r = 0; r < surface.rows; r += 1) surface.put(this.mapCols, r, rule, surface.theme.border, surface.theme.black);
    const panel = { col: this.mapCols + 1, row: 0, cols: side, rows: surface.rows };
    // A stone panel against the map, its frame on the rule and the screen's right edge, its title the
    // panel's first line; its foot is under the screen's, so the key rows keep their last row.
    if (graphics) surface.mark({ kind: 'panel', rect: { col: this.mapCols, row: 0, cols: side + 1, rows: surface.rows + 1 } });
    if (this.mode === 'filter') this.drawFilter(surface, panel);
    else if (this.mode === 'legend') this.drawLegend(surface, panel);
    else this.drawRegion(surface, panel);
  }

  /** The regions the map rectangle shows, for the pictures of graphics mode. */
  private pictureFrame(rect: { col: number; row: number; cols: number; rows: number }, matches: ((id: number) => boolean) | undefined): WorldPictureFrame {
    const size = this.world.size;
    const camX = this.camX;
    const camY = this.camY;
    const cursor = { col: this.cursor.x - camX, row: this.cursor.y - camY };
    const shown = cursor.col >= 0 && cursor.row >= 0 && cursor.col < rect.cols && cursor.row < rect.rows;
    return {
      world: this.world,
      rect,
      regionAt: (col, row) => {
        const x = camX + col;
        const y = camY + row;
        return x < 0 || y < 0 || x >= size || y >= size ? -1 : y * size + x;
      },
      ruined: (id) => this.ruined(id),
      cursor: shown ? cursor : null,
      ...(matches === undefined ? {} : { matches }),
    };
  }

  /** Graphics mode: the regions, as pictures, in the holes of the map rectangle. */
  paintPictures(target: WorldPictureTarget): void {
    if (this.picture !== null) this.compositor.paintPicture(target, this.picture);
  }

  /** The site summary of the region under the cursor (`02` § Site summary), or null at sea. */
  site(): SiteSummary | null {
    const r = this.region();
    if (r === undefined || !this.embarkable(r)) return null;
    return this.siteOf(r).summary;
  }

  /** The cached summary and arrival edges of a region that can be embarked on. */
  private siteOf(r: RegionRecord): { summary: SiteSummary; civEdges: LocalMapSpec['civEdges'] } {
    if (this.siteCache?.regionId !== r.id) {
      const spec = localMapSpec(this.world, r.id, this.registry);
      this.siteCache = { regionId: r.id, summary: siteSummary(spec, this.registry), civEdges: spec.civEdges };
    }
    return this.siteCache;
  }

  /**
   * Once a frame: the site the cursor has rested on for `SITE_SURVEY_REST_MS` is looked at for its bat
   * roosts, a piece of its local map a frame, so the cursor and the screen never wait for the map.
   */
  look(nowMs: number): void {
    const r = this.region();
    if (r === undefined || this.host.roosts === undefined || this.roosts.has(r.id) || !this.embarkable(r)) {
      this.survey = null;
      return;
    }
    if (this.survey?.regionId !== r.id) {
      this.survey = { regionId: r.id, since: nowMs, run: null };
      return;
    }
    if (nowMs - this.survey.since < SITE_SURVEY_REST_MS) return;
    this.survey.run ??= this.host.roosts(r.id);
    const piece = this.survey.run.next();
    if (piece.done !== true) return;
    this.roosts.set(r.id, piece.value);
    this.survey = null;
  }

  /** The Bats row's words for the cursor's site: what the look at it found, or that it is still going on. */
  private batsText(): string {
    const found = this.roosts.get(this.regionId);
    if (found === undefined) return this.strings.get('ui.site.bats_looking');
    const n = found.first + found.second;
    if (n === 0) return this.strings.get('ui.site.bats_none');
    if (found.second === 0) return this.strings.get('ui.site.bats_first', { n });
    return found.first === 0 ? this.strings.get('ui.site.bats_second', { n }) : this.strings.get('ui.site.bats_both', { n, m: found.second });
  }

  /** Names joined, at most `SITE_LIST_NAMES` of them and then "and N more". */
  private listOf(names: readonly string[]): string {
    if (names.length <= SITE_LIST_NAMES) return names.join(', ');
    return this.strings.get('ui.site.more', { list: names.slice(0, SITE_LIST_NAMES).join(', '), n: names.length - SITE_LIST_NAMES });
  }

  /** The rows of the site summary: a label and its value, in words. */
  siteRows(site: SiteSummary): [string, string][] {
    const s = this.strings;
    const material = (id: string): string => this.materialNames.get(id) ?? id;
    const plant = (id: string): string => this.plantNames.get(id) ?? id;
    const count = (c: { estimate: number; species: readonly string[] } | null): string =>
      c === null ? s.get('ui.site.none') : s.get('ui.site.count', { n: c.estimate.toLocaleString('en-US'), species: this.listOf(c.species.map(plant)) });

    const soil = site.soil !== null
      ? s.get('ui.site.soil_value', { materials: site.soil.materials.map(material).join(', '), n: site.soil.depth })
      : s.get(site.ground === 'obsidian' ? 'ui.site.soil_obsidian' : 'ui.site.soil_rock');

    const edge = (e: Edge): string => s.get(`ui.edge.${e}`);
    const water: string[] = [];
    const w = site.water;
    if (w.river !== null) {
      const params = { class: s.get(`ui.site.river_class.${w.river.class}`), from: chainText(s, w.river.inflow.map(edge), 'and') };
      const spring = w.river.inflow.length === 0;
      water.push(w.river.outflow === null
        ? s.get(spring ? 'ui.site.river_spring_lake' : 'ui.site.river_lake', params)
        : s.get(spring ? 'ui.site.river_spring' : 'ui.site.river', { ...params, to: edge(w.river.outflow) }));
    }
    if (w.lake && (w.river === null || w.river.outflow !== null)) water.push(s.get('ui.site.lake'));
    if (w.mere) water.push(s.get('ui.site.mere'));
    if (w.marsh) water.push(s.get('ui.site.marsh'));
    if (w.sea.length > 0) water.push(s.get('ui.site.sea', { edges: listText(s, w.sea.map(edge), 'and') }));
    if ((w.river !== null || w.lake || w.mere || w.marsh || w.sea.length > 0) && w.freezes) water.push(s.get('ui.site.freezes'));
    if (w.springs) water.push(s.get('ui.site.springs'));

    const ores = site.ores.length > 0 ? s.get('ui.site.ores_value', { ores: this.listOf(site.ores.map(material)) }) : s.get('ui.site.ores_none');
    const c = site.climate;
    return [
      [s.get('ui.site.soil'), soil],
      [s.get('ui.site.trees'), count(site.trees)],
      [s.get('ui.site.shrubs'), `${count(site.shrubs)}; ${s.get(site.grass ? 'ui.site.grass' : 'ui.site.no_grass')}`],
      [s.get('ui.site.water'), water.length > 0 ? water.join('; ') : s.get('ui.site.water_none')],
      [s.get('ui.site.stone'), s.get('ui.site.stone_value', { geology: s.get(`ui.site.geology.${site.stone.geology}`), layers: this.listOf(site.stone.layers.map(material)) })],
      [s.get('ui.site.ores'), site.deepsilver ? `${ores}; ${s.get('ui.site.deepsilver', { n: site.deepsilverDepth })}` : ores],
      [
        s.get('ui.site.climate'),
        s.get('ui.site.climate_value', { band: s.get(`ui.site.band.${c.band}`), mean: c.meanC, summer: c.summerC, winter: c.winterC }) +
          (c.summerTooHot ? s.get('ui.site.summer_too_hot') : '') +
          (c.longWinter ? s.get('ui.site.long_winter') : '') +
          (c.frostbite !== null && !c.frostbite.arrival
            ? s.get('ui.site.frostbite_later', { season: s.get(`ui.season.${SEASON_WORDS[c.frostbite.season] ?? 'winter'}`).toLowerCase(), c: c.frostbite.nightC })
            : ''),
      ],
      ...(this.host.roosts === undefined ? [] : [[s.get('ui.site.bats'), this.batsText()] as [string, string]]),
    ];
  }

  /**
   * "Who comes here" and "Neighbours" (menus-and-world.md § World map): who raids and from when, each great
   * beast the region can send and what it is after, the animals, what is below; then the three peoples who trade.
   * A quiet region says in one sentence that nobody comes in arms, and not where the goblins would.
   */
  private comers(r: RegionRecord, site: SiteSummary, width: number): PanelLine[] {
    const s = this.strings;
    const { registry } = this;
    const out: PanelLine[] = [];
    const row = (name: string, value: string): void => {
      for (const t of wrapHang(`${name.padEnd(COMES_LABEL_COLS - 1)} ${value}`, width, COMES_LABEL_COLS)) out.push({ text: t, fg: 'text' });
    };
    const list = (ids: readonly string[]): string => (ids.length === 0 ? s.get('ui.site.none') : ids.map((id) => this.creatureNames.get(id) ?? id).join(', '));
    // Each people comes over the spec's edge for it: its nearest edge, or the nearest land edge when that is sea (02).
    const { civEdges } = this.siteOf(r);
    const way = (civ: Civ): string => s.get(hasLandRoute(this.world.size, r.civDistance[civ]) ? 'ui.worldmap.civ' : 'ui.worldmap.civ_no_route',
      { n: r.civDistance[civ], edge: s.get(`ui.edge_short.${civEdges[civ]}`) });
    out.push({ text: '', fg: 'text' }, { text: s.get('ui.site.comes'), fg: 'key' });
    const raids = firstRaidYear(registry, r.peril, r.traits);
    if (raids === null) for (const t of wrapHang(s.get('ui.site.quiet'), width, 0)) out.push({ text: t, fg: 'text' });
    else {
      row(s.get('ui.site.goblins'), s.get('ui.site.goblins_value', { where: way('gloam'), raids: s.get(raids <= 2 ? `ui.site.raids.${raids}` : 'ui.site.raids.later', { n: raids }) }));
      const beasts = regionBeasts(registry, r);
      if (beasts.length === 0) row(s.get('ui.site.beasts'), s.get('ui.site.none'));
      else out.push({ text: s.get('ui.site.beasts'), fg: 'text' });
      for (const id of beasts) {
        const words = `  ${beastName(registry, id).padEnd(COMES_LABEL_COLS - 3)} ${beastAimText(s, registry, id)}`;
        wrapHang(words, width, COMES_LABEL_COLS).forEach((t, k) => out.push({ text: t, fg: 'text', ...(k === 0 ? { icon: id } : {}) }));
      }
    }
    const wild = site.wildlife;
    row(s.get('ui.site.dangerous'), list(wild.dangerous));
    row(s.get('ui.site.others'), list(wild.other));
    if (wild.passing.length > 0) {
      row(s.get('ui.site.passing'), wild.passing.map((p) => s.get('ui.site.passing_one', { species: this.creatureNames.get(p.species) ?? p.species,
        seasons: listText(s, p.seasons.map((q) => s.get(`ui.season.${SEASON_WORDS[q] ?? 'spring'}`).toLowerCase()), 'and') })).join('; '));
    }
    row(s.get('ui.site.below'), s.get('ui.site.below_unknown'));
    out.push({ text: '', fg: 'text' }, { text: s.get('ui.site.neighbours'), fg: 'key' });
    for (const civ of CIVS as readonly Civ[]) if (civ !== 'gloam') row(capitalize(this.civNames.get(civ) ?? civ), way(civ));
    return out;
  }

  /**
   * The summary's two rows after the last subject (`02` § What a site has and lacks): "This site has:" and
   * "Scarce here (dear from caravans):", the lacks, each its goods in table order, a good the map
   * gets only by a roll "likely".
   */
  signatureRows(site: SiteSummary): [string, string] {
    const s = this.strings;
    return [
      s.get('ui.site.has', { list: goodsText(s, this.registry, site.signature.has) }),
      scarceText(s, this.registry, site.signature),
    ];
  }

  /**
   * The region panel's lines, in words (`01` § Player-facing behavior; menus-and-world.md § World
   * map): the name and biome, the missing essentials in the alert colour, the site summary, the
   * ratings and traits, who comes here and who lives near.
   */
  panelLines(width: number): PanelLine[] {
    const s = this.strings;
    const r = this.region();
    if (r === undefined) return [];
    const biome = this.biomes.find((b) => b.id === r.biome);
    const out: PanelLine[] = [];
    const text = (t: string, fg: PanelTone = 'text'): void => {
      out.push({ text: t, fg });
    };
    if (r.name.length > 0) text(r.name, 'key');
    text(capitalize(biome?.name ?? r.biome));
    const site = this.site();
    if (site === null) {
      text(s.get('ui.worldmap.no_embark', { biome: biome?.name ?? r.biome }));
      return out;
    }
    if (r.volcano) text(s.get('ui.worldmap.volcano'));
    for (const lack of site.lacks) for (const t of wrapHang(s.get(`ui.site.lack.${lack}`), width, 2)) text(t, 'alert');
    // 02 § Site summary: frostbite is a missing essential too, a warmth the site does not give.
    const frost = site.climate.frostbite;
    if (frost?.arrival === true) {
      for (const t of wrapHang(s.get('ui.site.frostbite_arrival', { c: frost.nightC, limit: frost.limitC }), width, 2)) text(t, 'alert');
    }
    out.push({ text: '', fg: 'text' });
    for (const [name, value] of this.siteRows(site)) {
      for (const t of wrapHang(`${name.padEnd(SITE_LABEL_COLS - 1)} ${value}`, width, SITE_LABEL_COLS)) text(t);
    }
    // The scarce goods are dear, not missing (a site may have its stone under deep soil): the text
    // colour, which leaves the alert colour to the missing essentials above.
    const [has, scarce] = this.signatureRows(site);
    for (const t of wrapHang(has, width, 2)) text(t);
    for (const t of wrapHang(scarce, width, 2)) text(t);
    out.push({ text: '', fg: 'text' });
    out.push({ rating: 'ui.worldmap.wealth', value: r.wealth });
    out.push({ rating: 'ui.worldmap.peril', value: r.peril });
    for (const t of wrapText(s.get(firstRaidYear(this.registry, r.peril, r.traits) === null ? 'ui.worldmap.peril_note_quiet' : 'ui.worldmap.peril_note'), width, 5)) text(t, 'dim');
    // On a quiet site, the way to one that is not.
    if (this.visitedNear() !== null) for (const t of wrapText(s.get('ui.worldmap.quiet_next'), width, 3)) out.push({ text: t, fg: 'text', go: () => this.nextMatch() });
    out.push({ rating: 'ui.worldmap.temper', value: r.temper });
    for (const t of wrapText(s.get('ui.worldmap.temper_note'), width, 3)) text(t, 'dim');
    // Each trait on its own line, and under it what the trait does.
    for (const id of r.traits) {
      text(s.get('ui.worldmap.trait', { traits: this.traitNames.get(id) ?? id }));
      const key = id === 'gemsprings' && !site.water.springs ? 'ui.site.trait.gemsprings_dry' : `ui.site.trait.${id}`;
      if (s.has(key)) for (const t of wrapHang(capitalize(s.get(key)), width, 2)) text(t, 'dim');
    }
    // A fortress that ended here, by its legend record: the site is remembered, not rebuilt (T-672).
    for (const ruin of this.host.ruins?.(r.id) ?? []) for (const t of wrapHang(s.get('ui.worldmap.ruins', ruin), width, 2)) text(t, 'dim');
    out.push(...this.comers(r, site, width));
    return out;
  }

  /** The region panel's lines as text, a rating as its name and value. */
  regionLines(width = SIDEBAR_COLS - 2): string[] {
    return this.panelLines(width).map((l) => ('rating' in l ? `${this.strings.get(l.rating)} ${l.value}` : l.text));
  }

  /**
   * The key rows at the foot of the region panel: the move row, then filter and legend, then
   * Embark. The move row gives way, before the text above scrolls, when the text and the three
   * rows (and the gap before them) do not fit.
   */
  private keyRows(panel: { rows: number }, total: number): number {
    return total <= panel.rows - 4 ? 3 : 2;
  }

  /** The rows the region panel's text may use above its key rows and the gap before them. */
  private regionHeight(panel: { rows: number }, total: number): number {
    return Math.max(1, panel.rows - 1 - this.keyRows(panel, total));
  }

  /** The region panel's size as last drawn. */
  private panelSize(): { rows: number; cols: number } {
    return this.last === null ? { rows: 0, cols: SIDEBAR_COLS } : { rows: this.last.rows, cols: this.panelCols };
  }

  /** Scroll the region panel by `delta` rows, inside its text. */
  scrollRegion(delta: number): void {
    const panel = this.panelSize();
    const total = this.panelLines(Math.max(1, panel.cols - 2)).length;
    const max = Math.max(0, total - this.regionHeight(panel, total));
    this.regionScroll = Math.max(0, Math.min(max, this.regionScroll + delta));
  }

  private drawRegion(surface: Surface, panel: { col: number; row: number; cols: number; rows: number }): void {
    const s = this.strings;
    const t = surface.theme;
    const tone: Record<PanelTone, typeof t.text> = { key: t.key, text: t.text, dim: t.dim, alert: t.alert };
    const creatures = this.registry.table('creatures');
    const lines = this.panelLines(Math.max(1, panel.cols - 2));
    const height = this.regionHeight(panel, lines.length);
    this.regionScroll = Math.max(0, Math.min(Math.max(0, lines.length - height), this.regionScroll));
    const shown = lines.slice(this.regionScroll, this.regionScroll + height);
    shown.forEach((l, k) => {
      const row = panel.row + k;
      if ('rating' in l) {
        label(surface, panel.col + 1, row, s.get(l.rating));
        bar(surface, panel.col + 9, row, l.value, RATING_BAR_CELLS, RATING_BAR_CELLS);
        label(surface, panel.col + 9 + RATING_BAR_CELLS + 1, row, String(l.value), { fg: t.value });
      } else {
        label(surface, panel.col + 1, row, l.text, { fg: tone[l.fg], width: panel.cols - 2, keys: l.go !== undefined });
        if (l.go !== undefined) surface.hit({ col: panel.col + 1, row, cols: panel.cols - 2, rows: 1 }, l.go);
        const icon = l.icon === undefined || !creatures.has(l.icon) ? null : creatureIcon(this.registry, creatures.index(l.icon));
        if (icon !== null && surface.mode === 'graphics') drawIcon(surface, panel.col + 1, row, icon);
        else if (icon !== null) surface.put(panel.col + 1, row, surface.glyphs.index(icon.glyph), surface.color(icon.fg), surface.theme.black);
      }
    });
    // The text scrolls (PageUp, PageDown, the wheel); arrows at the right edge say there is more.
    const edge = panel.col + panel.cols - 1;
    if (this.regionScroll > 0) label(surface, edge, panel.row, '▲', { fg: t.dim });
    if (this.regionScroll + height < lines.length) label(surface, edge, panel.row + height - 1, '▼', { fg: t.dim });
    // The key rows show on every region; off land the last says so in place of Embark.
    let row = panel.row + panel.rows - this.keyRows(panel, lines.length);
    if (this.keyRows(panel, lines.length) === 3) {
      label(surface, panel.col + 1, row, s.get('ui.worldmap.move'), { width: panel.cols - 2 });
      row += 1;
    }
    let c = panel.col + 1;
    c += button(surface, c, row, 'f', s.get('ui.worldmap.filter'), () => this.toggle('filter')) + 2;
    c += button(surface, c, row, '?', s.get('ui.worldmap.legend'), () => this.toggle('legend')) + 2;
    this.matchButton(surface, c, row);
    row += 1;
    const used = this.site() === null
      ? label(surface, panel.col + 1, row, s.get('ui.worldmap.no_embark_move'), { fg: t.dim, width: panel.cols - 2 })
      : button(surface, panel.col + 1, row, 'Enter', s.get('ui.worldmap.embark'), () => this.embark());
    // The way out, where it fits beside the other.
    if (used + 2 + 'Esc'.length + 3 + Array.from(s.get('ui.worldmap.back')).length <= panel.cols - 2) button(surface, panel.col + 1 + used + 2, row, 'Esc', s.get('ui.worldmap.back'), () => this.host.back());
  }

  /**
   * The filter panel's rows: biome toggles, rating bounds, river and volcano, traits. A rating bound
   * is a range row (`range`): a click on its `[-]` or `[+]` steps it, a click elsewhere selects it.
   */
  filterRows(): FilterRow[] {
    const s = this.strings;
    const f = this.filter;
    const rows: FilterRow[] = [];
    for (const b of this.biomes) {
      const on = !f.excludedBiomes.includes(b.id);
      const toggle = (): void => {
        f.excludedBiomes = on ? [...f.excludedBiomes, b.id].sort() : f.excludedBiomes.filter((x) => x !== b.id);
      };
      rows.push({ text: `[${on ? 'x' : ' '}] ${b.glyph} ${b.name}`, toggle, adjust: toggle });
    }
    const bound = (key: 'wealth' | 'peril' | 'temper', end: 0 | 1): void => {
      const range = f[key];
      const name = `${s.get(`ui.worldmap.${key}`)} ${s.get(end === 0 ? 'ui.worldmap.filter_min' : 'ui.worldmap.filter_max')}`;
      const adjust = (d: number): void => {
        const next: [number, number] = [range[0], range[1]];
        next[end] = Math.max(0, Math.min(RATING_TOP, next[end] + d));
        if (next[0] > next[1]) return;
        f[key] = next;
      };
      rows.push({ text: `${name.padEnd(14)} [-] ${range[end]} [+]`, toggle: () => adjust(1), adjust, range: true });
    };
    for (const key of ['wealth', 'peril', 'temper'] as const) {
      bound(key, 0);
      bound(key, 1);
    }
    const tri = (key: 'river' | 'volcano'): void => {
      const order: TriState[] = ['any', 'yes', 'no'];
      const cycle = (d: number): void => {
        f[key] = order[(order.indexOf(f[key]) + d + 3) % 3] as TriState;
      };
      rows.push({ text: `${s.get(`ui.worldmap.filter_${key}`).padEnd(14)} ${s.get(`ui.worldmap.filter_${f[key]}`)}`, toggle: () => cycle(1), adjust: cycle });
    };
    tri('river');
    tri('volcano');
    for (const [id, name] of Array.from(this.traitNames.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      const on = f.traits.includes(id);
      const toggle = (): void => {
        f.traits = on ? f.traits.filter((x) => x !== id) : [...f.traits, id].sort();
      };
      rows.push({ text: `[${on ? 'x' : ' '}] ${name}`, toggle, adjust: toggle });
    }
    return rows;
  }

  /**
   * The filter's "only this land": the map keeps the land under the list's cursor alone; on a land that is
   * alone already, every land again. False on a row that is no land.
   */
  onlyLand(): boolean {
    const land = this.biomes[this.filterList.selected];
    if (land === undefined) return false;
    this.filter.excludedBiomes = this.landAlone(land.id) ? [] : this.biomes.map((b) => b.id).filter((id) => id !== land.id).sort();
    return true;
  }

  private landAlone(id: string): boolean {
    return this.filter.excludedBiomes.length === this.biomes.length - 1 && !this.filter.excludedBiomes.includes(id);
  }

  private drawFilter(surface: Surface, panel: { col: number; row: number; cols: number; rows: number }): void {
    const s = this.strings;
    label(surface, panel.col + 1, panel.row, s.get('ui.worldmap.filter_title'), { fg: surface.theme.key });
    const matches = s.get('ui.worldmap.filter_matches', { n: this.matchCount() });
    label(surface, panel.col + 1, panel.row + 1, matches, { fg: surface.theme.value });
    this.matchButton(surface, panel.col + 1 + matches.length + 2, panel.row + 1);
    const rows = this.filterRows();
    const height = Math.max(1, panel.rows - 5);
    list(
      surface,
      { col: panel.col + 1, row: panel.row + 2, cols: panel.cols - 1, rows: height },
      rows.map((r) => r.text),
      this.filterList,
      (index) => {
        this.filterList.selected = index;
        if (rows[index]?.range !== true) rows[index]?.toggle();
      },
    );
    this.rangeHits(surface, panel.col + 1, panel.row + 2, height, rows);
    // Each land's sign as the map draws it, as in the legend.
    for (let r = 0; r < height; r += 1) {
      const biome = this.biomes[this.filterList.scroll + r];
      if (biome !== undefined && surface.inside(panel.col + 5, panel.row + 2 + r)) surface.cells.setCell(panel.col + 5, panel.row + 2 + r, this.compositor.biomeCell(biome.id));
    }
    if (surface.mode === 'graphics') this.markFilter(surface, panel.col + 1, panel.row + 2, height, rows.length);
    separator(surface, panel.col + 1, panel.row + 2 + height, panel.cols - 2);
    label(surface, panel.col + 1, panel.row + 3 + height, s.get('ui.worldmap.filter_help'));
    const closing = button(surface, panel.col + 1, panel.row + 4 + height, 'f', s.get('ui.worldmap.close'), () => this.toggle('filter'));
    const land = this.biomes[this.filterList.selected];
    if (land !== undefined) button(surface, panel.col + 1 + closing + 2, panel.row + 4 + height, 'o', s.get(this.landAlone(land.id) ? 'ui.worldmap.filter_all' : 'ui.worldmap.filter_only'), () => void this.onlyLand());
  }

  /** A range row's `[-]` and `[+]`: a click steps its bound down or up a point and selects the row. */
  private rangeHits(surface: Surface, col: number, top: number, height: number, rows: readonly FilterRow[]): void {
    for (let r = 0; r < height; r += 1) {
      const index = this.filterList.scroll + r;
      const row = rows[index];
      if (row === undefined) break;
      if (row.range !== true) continue;
      const minus = row.text.indexOf('[-]');
      const plus = row.text.lastIndexOf('[+]');
      const step = (d: number) => (): void => {
        this.filterList.selected = index;
        row.adjust(d);
      };
      if (minus >= 0) surface.step({ col: col + minus, row: top + r, cols: 3, rows: 1 }, `range:${index}:down`, step(-1));
      if (plus >= 0) surface.step({ col: col + plus, row: top + r, cols: 3, rows: 1 }, `range:${index}:up`, step(1));
    }
  }

  /**
   * The filter's graphics (24 § Graphical interface › Graphical layouts): a check box (`[x]`, `[ ]`)
   * is a slide switch (no key cap), and a biome's glyph its picture. The rows are `filterRows`' in their order: the
   * biomes, the six rating bounds, river and volcano, then the traits.
   */
  private markFilter(surface: Surface, col: number, top: number, height: number, count: number): void {
    const traits = this.biomes.length + 8;
    for (let r = 0; r < height; r += 1) {
      const index = this.filterList.scroll + r;
      if (index >= count) break;
      const row = top + r;
      if (index < this.biomes.length) {
        const biome = this.biomes[index] as BiomeRow;
        surface.mark({ kind: 'toggle', rect: { col, row, cols: 3, rows: 1 }, on: !this.filter.excludedBiomes.includes(biome.id), look: 'switch' });
        surface.mark({ kind: 'icon', rect: { col: col + 4, row, cols: 1, rows: 1 }, sprite: worldBiomeKey(biome.id) });
      } else if (index >= traits) {
        const id = Array.from(this.traitNames.keys()).sort((a, b) => a.localeCompare(b))[index - traits];
        if (id !== undefined) surface.mark({ kind: 'toggle', rect: { col, row, cols: 3, rows: 1 }, on: this.filter.traits.includes(id), look: 'switch' });
      }
    }
  }

  /**
   * A fortress ended on the region (T-690): the world holds its ruin (`WorldMap.ruins`), or the
   * Legends name a fortress there (one that ended before T-686 left ruins).
   */
  ruined(regionId: number): boolean {
    return (this.world.ruins ?? []).some((r) => r.regionId === regionId) || (this.host.ruins?.(regionId).length ?? 0) > 0;
  }

  private drawLegend(surface: Surface, panel: { col: number; row: number; cols: number; rows: number }): void {
    const s = this.strings;
    label(surface, panel.col + 1, panel.row, s.get('ui.worldmap.legend_title'), { fg: surface.theme.key });
    let row = panel.row + 1;
    // Graphics mode: each glyph is its picture (24 § Graphical interface › Screens outside the fortress).
    const picture = (r: number, key: string): void => {
      if (surface.mode === 'graphics' && surface.inside(panel.col + 1, r)) surface.mark({ kind: 'icon', rect: { col: panel.col + 1, row: r, cols: 1, rows: 1 }, sprite: key });
    };
    for (const b of this.biomes) {
      if (surface.inside(panel.col + 1, row)) surface.cells.setCell(panel.col + 1, row, this.compositor.biomeCell(b.id));
      picture(row, worldBiomeKey(b.id));
      label(surface, panel.col + 3, row, b.name);
      row += 1;
    }
    // Each civilization's home, as the map marks it, and whose it is.
    const civs = this.registry.table<{ id: string; name?: string }>('civilizations');
    for (const civ of civs.ids()) {
      const cell = this.compositor.civCell(civ);
      if (cell === null || this.world.civHomes[civ as keyof WorldMap['civHomes']] === undefined) continue;
      if (surface.inside(panel.col + 1, row)) surface.cells.setCell(panel.col + 1, row, cell);
      picture(row, worldHomeKey(civ));
      label(surface, panel.col + 3, row, s.get('ui.worldmap.legend_home', { civ: civs.byId(civ)?.name ?? civ }));
      row += 1;
    }
    if (surface.inside(panel.col + 1, row)) surface.cells.setCell(panel.col + 1, row, this.compositor.riverCell());
    picture(row, WORLD_RIVER_KEY);
    label(surface, panel.col + 3, row, s.get('ui.worldmap.legend_river'));
    row += 1;
    if (surface.inside(panel.col + 1, row)) surface.cells.setCell(panel.col + 1, row, this.compositor.ruinCell());
    picture(row, WORLD_RUIN_KEY);
    label(surface, panel.col + 3, row, s.get('ui.worldmap.legend_ruin'));
    row += 2;
    button(surface, panel.col + 1, row, '?', s.get('ui.worldmap.close'), () => this.toggle('legend'));
  }

  toggle(mode: 'filter' | 'legend'): void {
    this.mode = this.mode === mode ? 'region' : mode;
  }

  embark(): void {
    if (!this.embarkable(this.region())) return;
    this.host.embark(this.world, this.regionId);
  }

  key(press: KeyPress): boolean {
    if (this.mode === 'filter') {
      const rows = this.filterRows();
      const p = this.keymap.resolve('panel', press);
      if (p?.id === 'select') {
        this.filterList.selected = Math.max(0, Math.min(rows.length - 1, this.filterList.selected + (p.arg === '↑' ? -1 : 1)));
        return true;
      }
      if (p?.id === 'activate') {
        rows[this.filterList.selected]?.toggle();
        return true;
      }
      const own = this.keymap.resolve('world_map', press);
      if (own?.id === 'adjust') {
        rows[this.filterList.selected]?.adjust(Number(own.arg) < 0 ? -1 : 1);
        return true;
      }
      if (own?.id === 'only_land') {
        this.onlyLand();
        return true;
      }
      if (press.key === 'Esc') {
        this.mode = 'region';
        return true;
      }
    }
    if (press.key === 'Esc') {
      if (this.mode !== 'region') this.mode = 'region';
      else this.host.back();
      return true;
    }
    const action = this.keymap.resolve('world_map', press);
    if (action === null) {
      // `panel` › PageUp / PageDown: scroll the region panel's text by a page.
      const p = this.mode === 'region' ? this.keymap.resolve('panel', press) : null;
      if (p?.id !== 'scroll') return false;
      const panel = this.panelSize();
      const page = Math.max(1, this.regionHeight(panel, this.panelLines(Math.max(1, panel.cols - 2)).length) - 1);
      this.scrollRegion(Number(p.arg) * page);
      return true;
    }
    switch (action.id) {
      case 'cursor': {
        const step = action.shift ? WORLD_CURSOR_SHIFT_STEP : 1;
        const d = { '←': [-1, 0], '→': [1, 0], '↑': [0, -1], '↓': [0, 1] }[action.arg as '←'] ?? [0, 0];
        this.moveCursor((d[0] as number) * step, (d[1] as number) * step);
        return true;
      }
      case 'filter':
        this.toggle('filter');
        return true;
      case 'legend':
        this.toggle('legend');
        return true;
      case 'next_match':
        this.nextMatch();
        return true;
      case 'embark':
        this.embark();
        return true;
      default:
        return false;
    }
  }

  pointerDown(p: CellPointer): void {
    if (p.button === 0 && p.col < this.mapCols && p.row < this.mapRows) {
      this.moveCursor(this.camX + p.col - this.cursor.x, this.camY + p.row - this.cursor.y);
      return;
    }
    clickHit(this.last, p);
  }

  /** The wheel over the region panel scrolls its text three rows a notch. */
  wheel(w: CellWheel): void {
    if (this.mode !== 'region' || w.col <= this.mapCols) return;
    this.scrollRegion(Math.sign(w.dy) * WHEEL_ROWS);
  }
}
