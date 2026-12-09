/**
 * The help panel (`?`): `ui-screens/panels.md` § Help — "Two tabs: `Keys` (the keymap table
 * grouped by context, live from the keymap) and `Legend` (glyphs and colors by category, generated
 * from content: terrain, fluids, creatures, items, buildings, overlays)". 24 § Panels lists `help`
 * among the panels and `ui-keymap-and-screens.md` § Fortress panels gives it the hotkey `?`.
 *
 * The key rows read {@link Keymap.bindings}, so a rebinding (T-M7-07) shows at once. The legend's
 * terrain and fluid rows are the § Terrain rows of `glyphs-and-colors.md` that the compositor
 * draws, named through `render/glyphs.ts` so no glyph index is written twice; the creature, item
 * and building rows are the content tables' own `glyph` and `fg` columns; the overlay rows are the
 * overlay menu's (D-199).
 */

import type { Registry } from '@core/registry';
import type { Rect } from '@render/cellbuffer';
import {
  GLYPH_BOULDER,
  GLYPH_ENGRAVED,
  GLYPH_FLOWER,
  GLYPH_FORTIFICATION,
  GLYPH_GRASS,
  GLYPH_GRASS_SHORT,
  GLYPH_GRASS_TUFT,
  GLYPH_PAVED_FLOOR,
  GLYPH_RAMP,
  GLYPH_ROUGH_FLOOR,
  GLYPH_ROUGH_WALL,
  GLYPH_SAPLING,
  GLYPH_SMOOTH_FLOOR,
  GLYPH_SOLID_WALL,
  GLYPH_STAIRS_DOWN,
  GLYPH_STAIRS_UP,
  GLYPH_STAIRS_UPDOWN,
} from '@render/glyphs';
import { UI_NORMAL_SPACING } from '../constants';
import { ACTION_IDS, KEY_CONTEXTS, acceleratorLabel, keyLabel, type Binding, type KeyContext, type KeySpec, type Keymap } from '../keymap';
import { wrapHang } from '../messages';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { label, tabs, tabsWidth } from '../widgets';
import { OVERLAY_ROWS, overlayLabel } from './overlays';

export type HelpTab = 0 | 1 | 2;

/** One line of either tab. A heading has no glyph and is drawn in the key colour. */
export interface HelpRow {
  readonly category: string;
  readonly text: string;
  /** The key labels a keys row stands for (`←`, `→`, `↑`, `↓` for "←→↑↓  pan …"). */
  readonly keys?: readonly string[];
  readonly heading?: true;
  /** The palette row the line is drawn in (the legend's colours). */
  readonly fg?: string;
  /** A legend row's picture in graphics mode: the sprite of the content row its glyph stands for. */
  readonly sprite?: string;
}

/** The action wording of `ui-keymap-and-screens.md` § Keymap for each action id. */
const WORDING: Readonly<Record<string, string>> = Object.freeze(
  Object.entries(ACTION_IDS).reduce<Record<string, string>>((out, [text, id]) => {
    if (out[id] === undefined) out[id] = text;
    return out;
  }, {}),
);

/**
 * § Terrain, the solid rows: the glyphs the compositor draws and the thing they draw
 * (`ui.help.legend.<name>`), in a typical colour where the thing has one. `'trees'` stands for the
 * tree rows, one per species glyph.
 */
const TERRAIN_LEGEND: readonly ({ readonly glyphs: readonly number[]; readonly name: string; readonly fg?: string } | 'trees')[] = [
  { glyphs: [GLYPH_ROUGH_WALL], name: 'rough_wall' },
  { glyphs: [GLYPH_SOLID_WALL], name: 'smooth_wall' },
  { glyphs: [GLYPH_ENGRAVED], name: 'engraved' },
  { glyphs: [GLYPH_ROUGH_FLOOR], name: 'rough_floor' },
  { glyphs: [GLYPH_SMOOTH_FLOOR], name: 'smooth_floor' },
  { glyphs: [GLYPH_PAVED_FLOOR], name: 'paved_floor' },
  { glyphs: [GLYPH_GRASS], name: 'grass' },
  { glyphs: [GLYPH_GRASS_SHORT, GLYPH_GRASS_TUFT], name: 'grass_outdoors', fg: 'grass_green' },
  { glyphs: [GLYPH_FLOWER], name: 'flowers', fg: 'flower_yellow' },
  { glyphs: [GLYPH_FLOWER], name: 'web', fg: 'silk_white' },
  { glyphs: [GLYPH_RAMP], name: 'ramp' },
  { glyphs: [GLYPH_STAIRS_UP], name: 'stairs_up' },
  { glyphs: [GLYPH_STAIRS_DOWN], name: 'stairs_down' },
  { glyphs: [GLYPH_STAIRS_UPDOWN], name: 'stairs_updown' },
  { glyphs: [GLYPH_FORTIFICATION], name: 'fortification' },
  'trees',
  { glyphs: [GLYPH_SAPLING], name: 'sapling' },
  { glyphs: [GLYPH_BOULDER], name: 'boulder' },
];

/** The plant kinds a tree tile is drawn from (`plants.md`): each species takes its own glyph. */
const TREE_KINDS: ReadonlySet<string> = new Set(['tree', 'fungus_tree']);

interface PlantGlyphRow {
  readonly id: string;
  readonly name?: string;
  readonly kind: string;
  readonly glyph?: string;
  readonly fg?: string;
}

/**
 * One row per tree glyph of the plants table, naming the species drawn with it in table order
 * ("↑  tree: ash, birch, stalk fern"), in the colour of its first species.
 */
export function treeLegendRows(registry: Registry, strings: Strings): HelpRow[] {
  const byGlyph = new Map<string, { names: string[]; fg?: string }>();
  const plants = registry.table<PlantGlyphRow>('plants');
  for (const id of plants.ids()) {
    const row = plants.byId(id) as PlantGlyphRow;
    const glyph = Array.from(row.glyph ?? '')[0];
    if (!TREE_KINDS.has(row.kind) || glyph === undefined) continue;
    let entry = byGlyph.get(glyph);
    if (entry === undefined) {
      entry = row.fg === undefined ? { names: [] } : { names: [], fg: row.fg };
      byGlyph.set(glyph, entry);
    }
    entry.names.push(row.name ?? id.replaceAll('_', ' '));
  }
  return [...byGlyph].map(([glyph, entry]) => ({
    category: strings.get('ui.help.legend.heading.terrain'),
    text: strings.get('ui.help.legend.tree', { glyph, names: entry.names.join(', ') }),
    ...(entry.fg === undefined ? {} : { fg: entry.fg }),
  }));
}

/** § Terrain, the fluid rows and fire (`ui.help.legend.<name>`), with their ramp colours. */
const FLUID_LEGEND: readonly { readonly glyph: string; readonly name: string; readonly fg: string }[] = [
  { glyph: '~', name: 'water_low', fg: 'water_1' },
  { glyph: '≈', name: 'water_high', fg: 'water_7' },
  { glyph: '~', name: 'magma_low', fg: 'magma_1' },
  { glyph: '≈', name: 'magma_high', fg: 'magma_7' },
  { glyph: '▒', name: 'ice', fg: 'ice_blue' },
  { glyph: '^', name: 'fire', fg: 'yellow' },
];

interface GlyphRow {
  readonly id: string;
  readonly name?: string;
  readonly glyph?: string;
  readonly fg?: string;
}

/**
 * The notes that follow a panel's keymap rows on the Keys tab: what the rows do not say (the
 * mouse's way, typing in a field, the keys inside a dropdown or a list, ranges and limits), as
 * string ids in order. A `typing` note names the key that opens a field and then the field's own
 * words, which the keymap does not rebind; it comes first.
 */
interface PanelNotes {
  readonly typing?: readonly string[];
  readonly notes?: readonly string[];
  /** The key contexts the keys a note names are read in, the most specific first. */
  readonly contexts: readonly KeyContext[];
}

const PANEL_NOTES: Readonly<Partial<Record<KeyContext, PanelNotes>>> = Object.freeze({
  global: { notes: ['ui.help.global.danger'], contexts: ['global'] },
  map: { notes: ['ui.help.map.wheel'], contexts: ['map'] },
  designate_panel: { notes: ['ui.help.designate.undo'], contexts: ['global', 'designate_panel'] },
  build_panel: { notes: ['ui.help.build.drag', 'ui.help.build.corner', 'ui.help.build.order'], contexts: ['build_panel', 'map', 'fortress_panel', 'panel'] },
  zones_panel: { notes: ['ui.help.zones.select'], contexts: ['zone_inspector', 'zones_panel', 'panel'] },
  zone_inspector: {
    notes: ['ui.help.zones.links', 'ui.help.zones.preset', 'ui.help.zones.tree', 'ui.help.zones.numbers', 'ui.help.zones.materials', 'ui.help.zones.owner', 'ui.help.zones.farm'],
    contexts: ['zone_inspector', 'zones_panel', 'panel'],
  },
  jobs_panel: { typing: ['ui.help.jobs.filter'], notes: ['ui.help.jobs.waiting', 'ui.help.jobs.cycle'], contexts: ['jobs_panel', 'panel'] },
  orders_panel: { typing: ['ui.help.orders.picker'], contexts: ['orders_panel', 'panel', 'global', 'fortress_panel'] },
  building_panel: { notes: ['ui.help.building.rows'], contexts: ['building_panel', 'designate_panel', 'panel', 'look_panel'] },
  stocks_panel: { typing: ['ui.help.stocks.filter'], contexts: ['stocks_panel', 'panel'] },
  log_panel: { typing: ['ui.help.log.filter'], contexts: ['log_panel', 'panel'] },
  military_panel: { notes: ['ui.help.military.alert'], contexts: ['military_panel', 'panel'] },
  animals_panel: { notes: ['ui.help.animals.train', 'ui.help.animals.cap'], contexts: ['animals_panel', 'panel'] },
  look_panel: { notes: ['ui.help.look.pasture'], contexts: ['look_panel', 'panel'] },
  game_menu: { notes: ['ui.help.game_menu.letters', 'ui.help.game_menu.rename'], contexts: ['game_menu', 'fortress_panel'] },
});

/** Help's context order: the panel hotkeys first (Q14), then the keymap table's order. */
export const HELP_CONTEXT_ORDER: readonly KeyContext[] = ['fortress_panel', ...KEY_CONTEXTS.filter((c) => c !== 'fortress_panel')];

/**
 * A key as Help writes it: an accelerator or a Shift letter the way the panels do (`[w]`, the few
 * kept on `Shift` `[S-d]`), any other as the keymap does.
 */
export function helpKeyLabel(spec: KeySpec): string {
  if (spec.accel === true) return acceleratorLabel(spec.key, spec.shift ? new Set([spec.key]) : undefined);
  return spec.shift && !spec.ctrl && /^[A-Za-z]$/.test(spec.key) ? `[S-${spec.key.toLowerCase()}]` : keyLabel(spec);
}

/** A group's keys as one label: a run of digits as a range (`1–9`), arrows side by side, the rest spaced. */
export function keysLabel(labels: readonly string[], strings: Strings): string {
  const shown = labels.map((l) => (l === 'any-letter' ? strings.get('ui.help.any_letter') : l));
  const digits = shown.map(Number);
  if (shown.length > 2 && shown.every((l) => /^\d$/.test(l)) && digits.every((d, k) => k === 0 || d === (digits[k - 1] as number) + 1)) {
    return `${shown[0] as string}–${shown[shown.length - 1] as string}`;
  }
  if (shown.every((l) => ['←', '→', '↑', '↓'].includes(l))) return shown.join('');
  return shown.join(' ');
}

/**
 * Every binding of the live keymap under its context heading, the panel hotkeys first; the keys
 * of one action with the same wording share a row (Q14: "←→↑↓  pan by 1 cell", "1–9  set priority").
 */
export function helpKeyRows(keymap: Keymap, strings: Strings): HelpRow[] {
  const out: HelpRow[] = [];
  out.push({ category: 'shift', text: strings.get('ui.panel.shift_note') });
  for (const context of HELP_CONTEXT_ORDER) {
    const bindings = keymap.of(context);
    if (bindings.length === 0) continue;
    out.push({ category: context, text: contextTitle(context, strings), heading: true });
    const groups: { text: string; id: string; keys: string[] }[] = [];
    for (const binding of bindings) {
      const text = actionText(binding, strings);
      const last = groups[groups.length - 1];
      if (last !== undefined && last.id === binding.id && last.text === text) last.keys.push(helpKeyLabel(binding.spec));
      else groups.push({ text, id: binding.id, keys: [helpKeyLabel(binding.spec)] });
    }
    for (const g of groups) out.push({ category: context, text: `${keysLabel(g.keys, strings)}  ${g.text}`, keys: g.keys });
    // D-253: a panel's own letters come before the panel letters; the keymap table has no row to say so.
    if (context === 'panel') out.push({ category: context, text: strings.get('ui.help.accelerators') });
    // The panel's notes follow its rows, each key they still name as its binding has it now.
    const extra = PANEL_NOTES[context];
    if (extra === undefined) continue;
    const note = (id: string, words: boolean): void => {
      out.push({ category: context, text: keymap.relabel(strings.get(id), extra.contexts, words) });
    };
    for (const id of extra.typing ?? []) note(id, false);
    for (const id of extra.notes ?? []) note(id, true);
  }
  return out;
}

/**
 * The wording the keymap table gives this row (Q14: per context, so Trade's `+` reads "quantity"),
 * a panel hotkey's panel name, or the action id read as words.
 */
export function actionText(binding: Binding, strings: Strings): string {
  if (binding.text !== undefined) return binding.text;
  if (binding.context === 'fortress_panel') return strings.get('ui.help.panel_action', { panel: `${binding.id.charAt(0).toUpperCase()}${binding.id.slice(1)}` });
  return WORDING[binding.id] ?? binding.id.replaceAll('_', ' ');
}

/**
 * A key context's heading, as the keymap table names its sections (`ui.keymap.context.<context>`);
 * an unknown context is returned as it is.
 */
export function contextTitle(context: string, strings: Strings): string {
  const key = `ui.keymap.context.${context}`;
  return strings.has(key) ? strings.get(key) : context;
}

/** The six legend categories of § Help, generated from the content tables. */
/** The Legend tab's lines on a designation's blink. */
const DESIGNATION_BLINK_KEYS: readonly string[] = ['ui.help.legend.designation_queued', 'ui.help.legend.designation_assigned', 'ui.help.legend.designation_steady'];

export function helpGlyphRows(registry: Registry, charOf: (glyph: number) => string, strings: Strings): HelpRow[] {
  const out: HelpRow[] = [];
  const title = (category: string): string => strings.get(`ui.help.legend.heading.${category}`);
  const heading = (text: string): void => { out.push({ category: text, text, heading: true }); };
  const fromTable = (category: string, table: string, sprite: string): void => {
    heading(category);
    const rows = registry.table<GlyphRow>(table);
    for (const id of rows.ids()) {
      const row = rows.byId(id) as GlyphRow;
      if (row.glyph === undefined || row.glyph === '') continue;
      const entry: HelpRow = {
        category,
        text: `${Array.from(row.glyph)[0] ?? '?'}  ${row.name ?? id.replaceAll('_', ' ')}`,
        ...(row.fg === undefined ? {} : { fg: row.fg }),
        sprite: `${sprite}:${id}`,
      };
      out.push(entry);
    }
  };

  const terrain = title('terrain');
  heading(terrain);
  for (const row of TERRAIN_LEGEND) {
    if (row === 'trees') out.push(...treeLegendRows(registry, strings));
    else out.push({ category: terrain, text: `${row.glyphs.map(charOf).join(' ')}  ${strings.get(`ui.help.legend.${row.name}`)}`, ...(row.fg === undefined ? {} : { fg: row.fg }) });
  }
  const fluids = title('fluids');
  heading(fluids);
  for (const row of FLUID_LEGEND) out.push({ category: fluids, text: `${row.glyph}  ${strings.get(`ui.help.legend.${row.name}`)}`, fg: row.fg });
  fromTable(title('creatures'), 'creatures', 'creature');
  fromTable(title('items'), 'items', 'item');
  fromTable(title('buildings'), 'buildings', 'building');
  const overlays = title('overlays');
  heading(overlays);
  for (const row of OVERLAY_ROWS) out.push({ category: overlays, text: `∙  ${overlayLabel(strings, row)}` });
  // 23 § Animation: what a designation's blink says.
  for (const key of DESIGNATION_BLINK_KEYS) out.push({ category: overlays, text: `∙  ${strings.get(key)}` });
  return out;
}

/** The Start tab: the eight steps of a first season, one row each. */
export function helpStartRows(strings: Strings): HelpRow[] {
  return [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ category: 'start', text: strings.get(`ui.help.start.${n}`) }));
}

/** One drawn line of Help: a row, or the part of a row that fits the panel. */
export interface HelpLine {
  readonly text: string;
  readonly heading: boolean;
  readonly fg?: string;
  /** The first line of a keys row: where each key it names is drawn, as a key cap (graphics mode). */
  readonly caps?: readonly KeySpan[];
  /** The first line of a legend row: its glyph's picture (graphics mode). */
  readonly sprite?: string;
}

/** A key's cells within a line: from its first character, so many. */
export interface KeySpan {
  readonly from: number;
  readonly cols: number;
}

/**
 * Where {@link keysLabel} draws each key of a row: a run of digits (`1–9`) and the arrows are one
 * cap, any other key a cap of its own.
 */
export function keySpans(labels: readonly string[], strings: Strings): KeySpan[] {
  const text = keysLabel(labels, strings);
  const shown = labels.map((l) => (l === 'any-letter' ? strings.get('ui.help.any_letter') : l));
  if (text !== shown.join(' ')) return [{ from: 0, cols: Array.from(text).length }];
  const out: KeySpan[] = [];
  let at = 0;
  for (const label of shown) {
    const n = Array.from(label).length;
    out.push({ from: at, cols: n });
    at += n + 1;
  }
  return out;
}

/**
 * The rows as lines at `width`: nothing is cut. A row that does not fit wraps with a hanging indent
 * under its description (after the keys and their two spaces; after the step number on the Start tab).
 */
export function helpLines(rows: readonly HelpRow[], width: number, strings?: Strings): HelpLine[] {
  const out: HelpLine[] = [];
  for (const row of rows) {
    if (row.heading === true) { out.push({ text: row.text, heading: true }); continue; }
    const gap = row.text.indexOf('  ');
    const indent = row.keys !== undefined && gap > 0 ? gap + 2 : /^\d\. /.test(row.text) ? 3 : 2;
    wrapHang(row.text, width, indent).forEach((text, k) => {
      // The marks of a row go with its first line: its keys' caps, its glyph's picture.
      const caps = k === 0 && row.keys !== undefined && strings !== undefined ? keySpans(row.keys, strings) : undefined;
      out.push({
        text,
        heading: false,
        ...(row.fg === undefined ? {} : { fg: row.fg }),
        ...(caps === undefined ? {} : { caps }),
        ...(k === 0 && row.sprite !== undefined ? { sprite: row.sprite } : {}),
      });
    });
  }
  return out;
}

export class HelpPanel {
  tab: HelpTab = 0;
  /** The first visible line. Help is a reference list: it scrolls and has no selection. */
  scroll = 0;
  /** The lines the last draw showed at once; a page is this less one. */
  visible = 10;
  private legend: HelpRow[] | null = null;

  constructor(private readonly registry: Registry, private readonly keymap: Keymap, readonly strings: Strings) {}

  rows(charOf: (glyph: number) => string): HelpRow[] {
    if (this.tab === 0) return helpKeyRows(this.keymap, this.strings);
    if (this.tab === 2) return helpStartRows(this.strings);
    this.legend ??= helpGlyphRows(this.registry, charOf, this.strings);
    return this.legend;
  }

  setTab(tab: HelpTab): void {
    if (this.tab === tab) return;
    this.tab = tab;
    this.scroll = 0;
  }

  /** Scroll by `delta` lines; the draw clamps it to the lines that exist. */
  move(delta: number): void {
    this.scroll = Math.max(0, this.scroll + delta);
  }

  /** `PageDown` / `PageUp`: a whole page less one line, so the last line stays in view. */
  page(direction: 1 | -1): void {
    this.move(direction * Math.max(1, this.visible - 1));
  }
}

export function drawHelpPanel(surface: Surface, rect: Rect, panel: HelpPanel): void {
  if (rect.rows <= 0) return;
  const t = surface.theme;
  const strings = panel.strings;
  // Graphics mode: each tab its icon, the tabs side by side (each plate has its own rim), as long as
  // the row fits the panel to its edge; otherwise as glyph mode draws them.
  const items = [
    { key: '1', label: strings.get('ui.help.tab.keys'), icon: 'icon:tab/keys' },
    { key: '2', label: strings.get('ui.help.tab.legend'), icon: 'icon:tab/legend' },
    { key: '3', label: strings.get('ui.help.tab.start'), icon: 'icon:tab/start' },
  ];
  const icons = surface.mode === 'graphics' && tabsWidth(surface, items, 0) <= rect.cols - 1;
  tabs(surface, rect.col + 1, rect.row, icons ? items : items.map(({ key, label: caption }) => ({ key, label: caption })), panel.tab,
    (index) => panel.setTab(index as HelpTab), icons ? 0 : UI_NORMAL_SPACING);
  const width = rect.cols - 2;
  const lines = helpLines(panel.rows((glyph) => surface.glyphs.char(glyph)), width, strings);
  const visible = rect.rows - 1;
  if (visible <= 0) return;
  panel.visible = visible;
  panel.scroll = Math.max(0, Math.min(Math.max(0, lines.length - visible), panel.scroll));
  for (let k = 0; k < visible; k += 1) {
    const line = lines[panel.scroll + k];
    const row = rect.row + 1 + k;
    surface.fill({ col: rect.col + 1, row, cols: width, rows: 1 }, t.black);
    if (line === undefined) continue;
    // § Help: "glyphs and colors by category" — a heading in the key colour, a legend row in the
    // palette row its content table names.
    const fg = line.heading ? t.key : line.fg === undefined ? t.text : surface.color(line.fg);
    // 24 § Graphical interface: the keys a row names are key caps, and a legend row's glyph is the
    // picture of its content row (its glyph on a plinth while the row has no art).
    for (const cap of line.caps ?? []) {
      const cols = Math.min(cap.cols, width - cap.from);
      if (cols > 0) surface.mark({ kind: 'keycap', rect: { col: rect.col + 1 + cap.from, row, cols, rows: 1 } });
    }
    if (line.sprite !== undefined) surface.mark({ kind: 'icon', rect: { col: rect.col + 1, row, cols: 1, rows: 1 }, sprite: line.sprite });
    label(surface, rect.col + 1, row, line.text, { fg, width, keys: false });
  }
  if (lines.length > visible) {
    const step = Math.max(1, visible - 1);
    const pages = 1 + Math.ceil((lines.length - visible) / step);
    const page = Math.min(pages, 1 + Math.ceil(panel.scroll / step));
    const mark = strings.get('ui.help.page', { page, pages });
    label(surface, rect.col + rect.cols - mark.length - 1, rect.row + rect.rows - 1, mark, { fg: t.dim, keys: false });
  }
}
