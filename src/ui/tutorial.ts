/**
 * The tutorial: `04-implementation/ui-screens/menus-and-world.md` § Tutorial, with its steps from
 * `03-content/ui-keymap-and-screens.md` § Tutorial (the `tutorial` content table) and the strings
 * `tutorial.<id>`.
 *
 * A step is done when its check holds. The checks are the fixed set of {@link TUTORIAL_CHECKS};
 * each reads {@link TutorialFacts}, which the app takes from the readers and the presentation state,
 * so the tutorial only reads and draws: it gives no command and changes no rule. The box is drawn
 * over the map view after the fortress screen has drawn, and the highlight recolours the cells of a
 * landmark the fortress screen recorded; neither takes a key or a click that is not its own.
 */

import { C } from '@core/components';
import { Designation, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import { localMapSpec, siteSummary } from '@systems/embark';
import { categoryUnder, type ItemsReader } from '@systems/items';
import type { PlantRow, PlantsReader } from '@systems/plants';
import { seasonAllows } from '@systems/plants/growth';
import type { WorkshopsReader } from '@systems/workshops';
import type { WorldMap } from '@systems/worldgen';
import { TUTORIAL_BOX_COLS, TUTORIAL_DIG_TILES, TUTORIAL_LOGS } from './constants';
import { PANEL_CONTEXTS, type KeyContext, type Keymap } from './keymap';
import { wrapText } from './messages';
import type { Speed } from './status';
import type { Strings } from './strings';
import type { Surface } from './surface';
import { label } from './widgets';

/** A row of the `tutorial` content table. */
export interface TutorialStep {
  readonly id: string;
  /** One of {@link TUTORIAL_CHECKS}. */
  readonly check: string;
  /** A fortress panel id, or `z`, `speed` or `menu`. */
  readonly highlight: string;
  readonly text: string;
}

/** The fixed set of checks a step may name (§ Tutorial, The steps). */
export const TUTORIAL_CHECKS = [
  'view_moved', 'looked', 'paused_and_sped', 'dig_designated', 'stairs_designated', 'stockpile_made',
  'workshop_placed', 'study_ordered', 'order_queued', 'farm_plot_made', 'labors_changed', 'saved',
  'trees_felled', 'beds_stand', 'hearth_lit',
] as const;

/** The fields of status row 1 a step may highlight; any other highlight is a panel id. */
export const TUTORIAL_FIELDS: readonly string[] = ['z', 'speed', 'menu'];

/** What the checks read. The counts that walk the map are methods, computed only when a check asks. */
export interface TutorialFacts {
  readonly camX: number;
  readonly camY: number;
  readonly z: number;
  /** The map is larger than the map view in some direction, so the view can move. */
  readonly canPan: boolean;
  /** The tile the look panel shows while it is open, or null. */
  readonly lookTile: TileIndex | null;
  /** A dwarf of the fortress is on {@link lookTile}. */
  readonly lookDwarf: boolean;
  readonly speed: Speed;
  /** Manual and quick saves of this fortress written in this session. */
  readonly saves: number;
  /** Tiles designated for digging. */
  digDesignations(): number;
  /** Tiles designated for down stairs or up/down stairs. */
  stairDesignations(): number;
  /** Tiles that are down stairs or up/down stairs. */
  downStairs(): number;
  /** Stockpile zones that accept at least one item category (a new one takes nothing until its preset is chosen). */
  stockpilesTaking(): number;
  /**
   * Farm plots with a crop chosen for the current season; in a season no surface crop grows in,
   * farm plots with a crop chosen for any season.
   */
  farmPlotsSown(): number;
  /** Workshops in any state: planned, under construction or built. */
  workshops(): number;
  /** Work orders of a recipe, at a workshop or for the fortress; a study's order is not one. */
  orders(): number;
  /** Orders of a study (12 § Studies), at a workshop or for the fortress. */
  studyOrders(): number;
  /** Every dwarf's labors, as one string: `id:labor,labor;id:…`. */
  labors(): string;
  /** Logs in stock, as the stock bar counts wood. */
  logs(): number;
  /** Tiles designated for felling a tree. */
  chopDesignations(): number;
  /** Beds that stand in a bedroom, and those placed in one, or planned with one, that do not stand yet. */
  beds(): { readonly stand: number; readonly placed: number };
  /** A planned bedroom waits for a door, with none in stock and none ordered. */
  doorWanted(): boolean;
  /** The hearth: lit, placed and what it still waits for (`stone` while the mason has none to cut, `order` while none is ordered), or null for none. */
  hearth(): 'lit' | 'stone' | 'order' | 'blocks' | 'log' | 'building' | null;
}

/** What a check keeps between two looks within one step: its start and the parts that have held. */
export type TutorialMemo = Record<string, number | string | boolean>;

/**
 * Whether a step's check holds. The first call of a step (an empty memo) takes the step's start;
 * a check with two parts holds once each part has held at some time during the step.
 */
export function tutorialCheck(check: string, f: TutorialFacts, memo: TutorialMemo): boolean {
  const first = memo['begun'] !== true;
  memo['begun'] = true;
  switch (check) {
    case 'view_moved':
      if (first) { memo['camX'] = f.camX; memo['camY'] = f.camY; memo['z'] = f.z; }
      if (!f.canPan || f.camX !== memo['camX'] || f.camY !== memo['camY']) memo['moved'] = true;
      if (f.z !== memo['z']) memo['away'] = true;
      else if (memo['away'] === true) memo['level'] = true;
      return memo['moved'] === true && memo['level'] === true;
    case 'looked':
      if (f.lookTile !== null) memo[f.lookDwarf ? 'dwarf' : 'tile'] = true;
      return memo['tile'] === true && memo['dwarf'] === true;
    case 'dig_designated':
      return f.digDesignations() >= TUTORIAL_DIG_TILES;
    case 'stairs_designated':
      if (first) memo['stairs'] = f.downStairs();
      return f.stairDesignations() > 0 || f.downStairs() > (memo['stairs'] as number);
    case 'stockpile_made':
      return f.stockpilesTaking() > 0;
    case 'workshop_placed':
      return f.workshops() > 0;
    case 'study_ordered':
      return f.studyOrders() > 0;
    case 'order_queued':
      return f.orders() > 0;
    case 'farm_plot_made':
      return f.farmPlotsSown() > 0;
    case 'labors_changed':
      if (first) memo['labors'] = f.labors();
      return laborsDiffer(memo['labors'] as string, f.labors());
    case 'paused_and_sped':
      if (!first && (memo['speed'] as number) > 0 && f.speed === 0) memo['paused'] = true;
      if (f.speed >= 2) memo['fast'] = true;
      memo['speed'] = f.speed;
      return memo['paused'] === true && memo['fast'] === true;
    case 'saved':
      if (first) memo['saves'] = f.saves;
      return f.saves > (memo['saves'] as number);
    case 'trees_felled':
      // A workshop placed over a tree marks it too: only trees marked during the step count as its orders.
      if (first) memo['chop'] = f.chopDesignations();
      return f.logs() >= TUTORIAL_LOGS;
    case 'beds_stand':
      return f.beds().stand > 0;
    case 'hearth_lit':
      return f.hearth() === 'lit';
    default:
      return false;
  }
}

/** Whether a dwarf of both strings has other labors in the second: one who came or died since changed nobody's. */
function laborsDiffer(then: string, now: string): boolean {
  const before = new Map(then.split(';').map((dwarf) => dwarf.split(':') as [string, string]));
  return now.split(';').some((dwarf) => {
    const [id, labors] = dwarf.split(':') as [string, string];
    return before.has(id) && before.get(id) !== labors;
  });
}

/**
 * What a step waits for once its orders are given (§ Tutorial, The box): the string key of the one
 * line the box then shows, or null while the player still has something to do.
 */
export function tutorialWait(check: string, f: TutorialFacts, memo: TutorialMemo): string | null {
  const wait = check === 'trees_felled' ? (f.chopDesignations() > Number(memo['chop'] ?? 0) ? 'trees' : null)
    : check === 'beds_stand' ? (f.beds().placed > 0 ? (f.doorWanted() ? 'door' : 'beds') : null)
      : check === 'hearth_lit' ? f.hearth() : null;
  if (wait === null || wait === 'lit') return null;
  // The door is still the player's to order: that is said first, paused or not.
  if (wait === 'door') return 'ui.tutorial.wait.door';
  return `ui.tutorial.wait.${f.speed === 0 ? 'paused' : wait}`;
}

/** What the app gives {@link readTutorialFacts}: the readers and the view. */
export interface TutorialView {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly camX: number;
  readonly camY: number;
  readonly z: number;
  /** The map view's size in cells. */
  readonly viewCols: number;
  readonly viewRows: number;
  readonly lookTile: TileIndex | null;
  readonly speed: Speed;
  readonly saves: number;
}

/** The facts of the running fortress. The map is walked once, on the first count a check asks for. */
export function readTutorialFacts(v: TutorialView): TutorialFacts {
  const { readers, registry } = v;
  const map = readers.map;
  let scan: { dig: number; stairs: number; down: number; chop: number } | null = null;
  const counts = (): { dig: number; stairs: number; down: number; chop: number } => {
    if (scan !== null) return scan;
    let dig = 0;
    let stairs = 0;
    let down = 0;
    let chop = 0;
    const n = map.w * map.h * map.d;
    for (let i = 0; i < n; i += 1) {
      const d = map.designationAt(i);
      if (d === Designation.Dig) dig += 1;
      else if (d === Designation.StairsDown || d === Designation.StairsUpDown) stairs += 1;
      else if (d === Designation.Chop) chop += 1;
      const k = map.kindAt(i);
      if (k === TileKind.StairsDown || k === TileKind.StairsUpDown) down += 1;
    }
    scan = { dig, stairs, down, chop };
    return scan;
  };
  const dwarf = registry.table('creatures').has('dwarf') ? registry.table('creatures').index('dwarf') : -1;
  const isDwarf = (id: number): boolean => {
    const c = readers.entities.get(id, C.Creature);
    return c !== undefined && readers.entities.alive(id) && c.faction === 'fortress' && c.species === dwarf;
  };
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  // A study's order runs its trial recipe, which names the study (12 § Studies).
  const orderCount = (study: boolean): number => {
    if (!readers.has('12')) return 0;
    const workshops = readers.of<WorkshopsReader>('12');
    return workshops.allOrders().filter(({ order }) => (workshops.recipe(order.recipe)?.study !== undefined) === study).length;
  };
  /** Units in stock of a category, as the stock bar counts them. */
  const stocked = (category: string): number => {
    if (!readers.has('13')) return 0;
    const items = readers.of<ItemsReader>('13');
    return items.stockedTypes().filter((type) => categoryUnder(items.categoryOf(type), category)).reduce((sum, type) => sum + items.count(type), 0);
  };
  /** Whether some order, at a workshop or the fortress's, makes the item. */
  const ordered = (item: string): boolean => {
    if (!readers.has('12')) return false;
    const workshops = readers.of<WorkshopsReader>('12');
    return workshops.allOrders().some(({ order }) => workshops.recipe(order.recipe)?.outputs.some((out) => out.item === item) === true);
  };
  return {
    camX: v.camX,
    camY: v.camY,
    z: v.z,
    canPan: map.w > v.viewCols || map.h > v.viewRows,
    lookTile: v.lookTile,
    lookDwarf: v.lookTile !== null && readers.entities.at(v.lookTile).some(isDwarf),
    speed: v.speed,
    saves: v.saves,
    digDesignations: () => counts().dig,
    stairDesignations: () => counts().stairs,
    downStairs: () => counts().down,
    stockpilesTaking: () => {
      const items = readers.has('13') ? readers.of<ItemsReader>('13') : null;
      return (buildings?.zonesOfType('stockpile') ?? []).filter((id) => (items?.stockpile(id)?.filter.categories.length ?? 0) > 0).length;
    },
    farmPlotsSown: () => {
      if (!readers.has('07')) return 0;
      const plants = readers.of<PlantsReader>('07');
      const season = readers.calendar.season;
      // No surface crop grows in this season (winter): a crop for any season will do.
      const anySeason = !registry.table<PlantRow>('plants').rows.some((p) => p?.kind === 'crop' && seasonAllows(p, false, season));
      return (buildings?.zonesOfType('farm_plot') ?? []).filter((id) => {
        const crops = plants.plotSettings(id);
        return anySeason ? crops.some((c) => c !== 0) : (crops[season] ?? 0) !== 0;
      }).length;
    },
    workshops: () => {
      const types = registry.table<{ id: string; category?: string }>('buildings');
      return readers.entities.with(C.Building).filter((id) => {
        const type = buildings?.get(id)?.typeId;
        return type !== undefined && types.byId(type)?.category === 'workshop';
      }).length;
    },
    orders: () => orderCount(false),
    studyOrders: () => orderCount(true),
    labors: () => readers.entities.with(C.Labors).filter(isDwarf).sort((a, b) => a - b)
      .map((id) => `${id}:${Array.from(readers.entities.get(id, C.Labors)?.enabled ?? []).join(',')}`).join(';'),
    logs: () => stocked('wood/log'),
    chopDesignations: () => counts().chop,
    beds: () => {
      const housed = (buildings?.byTag('sleep') ?? []).map((id) => buildings?.get(id))
        .filter((b) => b !== undefined && b.state !== 'ruined' && buildings?.zonesAt(b.origin).some((zone) => buildings.zone(zone)?.type === 'bedroom') === true);
      const stand = housed.filter((b) => b?.state === 'built').length;
      // A room of the bedroom tool is a plan, and no zone, until it is dug.
      const planned = (buildings?.roomPlans() ?? []).filter((plan) => plan.zoneType === 'bedroom').length;
      return { stand, placed: housed.length - stand + planned };
    },
    doorWanted: () => (buildings?.roomPlans() ?? []).some((plan) => plan.pieces.some((piece) => piece.buildingType === 'door')) &&
      (!readers.has('13') || readers.of<ItemsReader>('13').count('door') === 0) && !ordered('door'),
    hearth: () => {
      const hearth = buildings?.get(buildings.hearth());
      if (hearth === undefined || hearth.state === 'ruined') return null;
      if (hearth.state === 'built') return 'lit';
      if (hearth.state === 'constructing') return 'building';
      // What the placed hearth's row asks for, in the row's order: blocks, then a log.
      const inputs = buildings?.types().find((row) => row.id === hearth.typeId)?.inputs ?? [];
      const items = readers.has('13') ? readers.of<ItemsReader>('13') : null;
      const short = inputs.find((input) => (buildings?.inputTypes(input.match) ?? []).reduce((sum, type) => sum + (items?.count(type) ?? 0), 0) < Number(input.count));
      if (short === undefined) return 'building';
      if (short.match === 'log') return 'log';
      return !ordered(short.match) ? 'order' : stocked('stone/raw') === 0 ? 'stone' : 'blocks';
    },
  };
}

interface RegionRank {
  readonly id: number;
  readonly key: readonly number[];
}

/**
 * The region the tutorial embarks on (§ Tutorial, The site): the first by the fewest missing
 * essentials, the lowest peril, a river or brook, the `temperate_forest` biome, the fewest traits,
 * a temperate climate and the lowest id. Biomes no one can embark on are not ranked.
 */
export function tutorialRegion(world: WorldMap, registry: Registry): number {
  const biomes = registry.table<{ id: string; embarkable: boolean }>('biomes');
  let best: RegionRank | null = null;
  for (const r of world.regions) {
    if (biomes.byId(r.biome)?.embarkable !== true) continue;
    // The cheap keys first: no summary is read for a region that cannot rank first on peril alone
    // once the best so far lacks nothing.
    if (best !== null && best.key[0] === 0 && r.peril > (best.key[1] as number)) continue;
    const site = siteSummary(localMapSpec(world, r.id, registry), registry);
    const key = [
      site.lacks.length,
      r.peril,
      site.water.river === null ? 1 : 0,
      r.biome === 'temperate_forest' ? 0 : 1,
      r.traits.length,
      site.climate.band === 'temperate' ? 0 : 1,
      r.id,
    ];
    if (best === null || before(key, best.key)) best = { id: r.id, key };
  }
  return best?.id ?? 0;
}

function before(a: readonly number[], b: readonly number[]): boolean {
  for (let k = 0; k < a.length; k += 1) {
    if ((a[k] as number) !== (b[k] as number)) return (a[k] as number) < (b[k] as number);
  }
  return false;
}

/**
 * The contexts a step's keys are read in: the global keys, the panel letters, the step's own panel,
 * then the map and list keys, so a letter the panel and the map both have is the panel's (Designate's
 * `[w]` stairs, not the playground's erase key). A panel letter in the text puts that panel's keys
 * first for the keys after it (`[z]`, then `[S-s]`).
 */
const STEP_CONTEXTS: readonly KeyContext[] = ['global', 'fortress_panel'];
const STEP_AFTER: readonly KeyContext[] = ['map', 'panel'];

interface Button { readonly rect: Rect; readonly run: () => void }

/** A running tutorial: the step it is on, and its box. */
export class Tutorial {
  /** The step on, or `steps.length` once every step is done. */
  index = 0;
  /** Set when the player ends or closes the tutorial; the app then drops it. */
  ended = false;
  private memo: TutorialMemo = {};
  /** The line the box shrinks to while the step's orders are carried out, or null (`tutorialWait`). */
  private waiting: string | null = null;
  /** The last step was done, not skipped: the hearth is lit. */
  private finished = false;
  /** The mode the last frame was drawn in: undug rock is grey in graphics mode, black in glyph mode. */
  private mode: Surface['mode'] = 'graphics';
  private box: Rect | null = null;
  private buttons: Button[] = [];

  constructor(
    readonly steps: readonly TutorialStep[],
    private readonly strings: Strings,
    private readonly keymap: Keymap,
  ) {}

  /** Every step is done: the box says so and offers to close. */
  get done(): boolean {
    return this.index >= this.steps.length;
  }

  get step(): TutorialStep | null {
    return this.steps[this.index] ?? null;
  }

  /** Check the step against the facts; a step whose check holds gives way to the next. Returns the steps completed. */
  update(facts: TutorialFacts): number {
    let completed = 0;
    for (let step = this.step; step !== null && !this.ended; step = this.step) {
      if (!tutorialCheck(step.check, facts, this.memo)) break;
      this.next();
      this.finished = true;
      completed += 1;
    }
    const wait = this.step === null ? null : tutorialWait(this.step.check, facts, this.memo);
    this.waiting = wait === null ? null : this.strings.get(wait, wait.endsWith('.trees') ? { n: facts.logs(), of: TUTORIAL_LOGS } : {});
    return completed;
  }

  /** The skip key or button: the next step; once every step is done, closing. */
  skip(): void {
    if (this.done) this.end();
    else this.next();
  }

  end(): void {
    this.ended = true;
  }

  private next(): void {
    this.index += 1;
    this.memo = {};
    this.waiting = null;
    this.finished = false;
  }

  /** The step's text with its keys as they are bound now; one line while its orders are carried out. */
  text(): string {
    const step = this.step;
    if (this.waiting !== null) return this.keymap.relabel(this.waiting, [...STEP_CONTEXTS, ...STEP_AFTER], true);
    if (step === null) return this.keymap.relabel(this.strings.get(this.finished ? 'ui.tutorial.done' : 'ui.tutorial.done_skipped'), [...STEP_CONTEXTS, ...STEP_AFTER], true);
    const own = PANEL_CONTEXTS[step.highlight];
    return this.keymap.relabel(this.strings.get(`tutorial.${step.id}`, { undug: this.strings.get(`ui.tutorial.undug.${this.mode}`), face: this.strings.get(`ui.tutorial.face.${this.mode}`) }), own === undefined ? [...STEP_CONTEXTS, ...STEP_AFTER] : [...STEP_CONTEXTS, own, ...STEP_AFTER], true);
  }

  /** The box's title. */
  title(): string {
    return this.done ? this.strings.get('ui.tutorial.done_title') : this.strings.get('ui.tutorial.title', { n: this.index + 1, total: this.steps.length });
  }

  /** The cells a highlight covers: a panel's title row or its strip entry, or a field of status row 1. */
  highlight(landmark: (name: string) => Rect | null): Rect | null {
    const step = this.step;
    if (step === null) return null;
    if (TUTORIAL_FIELDS.includes(step.highlight)) return landmark(step.highlight);
    return landmark(`panel:${step.highlight}`) ?? landmark(`strip:${step.highlight}`);
  }

  /** Draw the highlight and the box over the fortress screen; the box sits in the map view's top left corner. */
  draw(surface: Surface, map: Rect, landmark: (name: string) => Rect | null): void {
    this.box = null;
    this.buttons = [];
    if (this.ended) return;
    this.mode = surface.mode;
    const t = surface.theme;
    const lit = this.highlight(landmark);
    if (lit !== null) {
      for (let r = 0; r < lit.rows; r += 1) {
        for (let c = 0; c < lit.cols; c += 1) {
          const col = lit.col + c;
          const row = lit.row + r;
          if (!surface.inside(col, row)) continue;
          surface.put(col, row, surface.cells.get(col, row).glyph, t.black, t.key);
        }
      }
    }
    const cols = Math.min(TUTORIAL_BOX_COLS, map.cols);
    if (cols < 16 || map.rows < 5) return;
    const inner = cols - 4;
    const lines = wrapText(this.text(), inner, Math.max(1, map.rows - 3));
    const rows = lines.length + 3;
    const box = { col: map.col, row: map.row, cols, rows };
    this.box = box;
    surface.fill(box, t.panelBg);
    // 24 § Graphical interface: the box is a panel, its title on its top edge.
    surface.mark({ kind: 'panel', rect: box, title: this.title() });
    const g = (ch: string): number => surface.glyphs.index(ch);
    for (let c = 1; c < cols - 1; c += 1) {
      surface.put(box.col + c, box.row, g('─'), t.border, t.panelBg);
      surface.put(box.col + c, box.row + rows - 1, g('─'), t.border, t.panelBg);
    }
    for (let r = 1; r < rows - 1; r += 1) {
      surface.put(box.col, box.row + r, g('│'), t.border, t.panelBg);
      surface.put(box.col + cols - 1, box.row + r, g('│'), t.border, t.panelBg);
    }
    surface.put(box.col, box.row, g('┌'), t.border, t.panelBg);
    surface.put(box.col + cols - 1, box.row, g('┐'), t.border, t.panelBg);
    surface.put(box.col, box.row + rows - 1, g('└'), t.border, t.panelBg);
    surface.put(box.col + cols - 1, box.row + rows - 1, g('┘'), t.border, t.panelBg);
    label(surface, box.col + 2, box.row, ` ${this.title()} `, { fg: t.key, bg: t.panelBg, width: cols - 4, keys: false });
    lines.forEach((line, k) => label(surface, box.col + 2, box.row + 1 + k, line, { bg: t.panelBg, width: inner, relabel: false }));
    const buttons = this.done
      ? [{ text: this.strings.get('ui.tutorial.close'), run: () => this.end() }]
      : [{ text: this.strings.get('ui.tutorial.skip'), run: () => this.skip() }, { text: this.strings.get('ui.tutorial.end'), run: () => this.end() }];
    let at = box.col + 2;
    const row = box.row + rows - 2;
    for (const button of buttons) {
      const text = this.keymap.relabel(button.text, ['global']);
      const width = Math.max(0, box.col + cols - 2 - at);
      surface.mark({ kind: 'button', rect: { col: at, row, cols: Math.min(width, Array.from(text).length), rows: 1 }, state: 'normal' });
      const n = label(surface, at, row, text, { bg: t.panelBg, width, relabel: false });
      this.buttons.push({ rect: { col: at, row, cols: n, rows: 1 }, run: button.run });
      at += n + 2;
    }
  }

  /** The box's cells in the last frame, or null when none was drawn. */
  get boxRect(): Rect | null {
    return this.box;
  }

  /**
   * A press on the box: a left click on a button does what its key does. Returns whether the press
   * was on the box, which then keeps it from the map under it.
   */
  press(col: number, row: number, button: number): boolean {
    const box = this.box;
    if (box === null || col < box.col || row < box.row || col >= box.col + box.cols || row >= box.row + box.rows) return false;
    if (button !== 0) return true;
    const hit = this.buttons.find((b) => row === b.rect.row && col >= b.rect.col && col < b.rect.col + b.rect.cols);
    hit?.run();
    return true;
  }
}
