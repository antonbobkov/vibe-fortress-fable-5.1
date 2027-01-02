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

import { Designation } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { Cell, Rect } from '@render/cellbuffer';
import {
  GLYPH_BARROW_STONE,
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
import { LEGEND_MARKS, LEGEND_OVERLAYS, type LegendSample } from '@render/legend-marks';
import { brighten, type Rgb } from '@render/palette';
import { DESIGNATION_PULSE_FACTOR } from '@render/constants';
import { CUT_COLOR, CUT_TINT, mix } from '@render/sprites/raster';
import { DESIGNATION_TINTS } from '@render/compositor';
import { UI_COMPACT_SPACING, UI_NORMAL_SPACING } from '../constants';
import { ACTION_IDS, KEY_CONTEXTS, acceleratorLabel, keyLabel, type Binding, type KeyContext, type KeySpec, type Keymap } from '../keymap';
import { wrapHang } from '../messages';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { label, tabs, tabsWidth, type TabSpec } from '../widgets';
import { DESIGNATE_KINDS } from './designate';
import { OVERLAY_ROWS, overlayLabel } from './overlays';

export type HelpTab = 0 | 1 | 2 | 3;

/** One line of either tab. A heading has no glyph and is drawn in the key colour. */
export interface HelpRow {
  readonly category: string;
  readonly text: string;
  /** The key labels a keys row stands for (`←`, `→`, `↑`, `↓` for "←→↑↓  pan …"). */
  readonly keys?: readonly string[];
  /** Graphics mode: the row's keys are written as `[k]` caps in its text, which its label draws as key caps. */
  readonly capped?: true;
  /** A row of a key that opens a panel: the key as it is bound now, which a click on the row presses. */
  readonly press?: KeySpec;
  readonly heading?: true;
  /** The palette row the line is drawn in (the legend's colours). */
  readonly fg?: string;
  /** A legend row's picture in graphics mode: the sprite of the content row its glyph stands for. */
  readonly sprite?: string;
  /** A graphics legend row's pictures of the map: each over one character of its text. */
  readonly pictures?: readonly LegendPicture[];
  /** A glyph legend row's cells of the map, drawn over the first characters of its text ({@link LEGEND_CELLS}). */
  readonly cells?: readonly Cell[];
}

/** The cells a **Colours and marks** or overlay row of the glyph Legend keeps for its samples, before two blanks and its words. */
const LEGEND_CELLS = 3;

/** Draws a legend row's samples as the map draws them: the compositor's `legendCells`. */
export type LegendCells = (samples: readonly LegendSample[]) => readonly Cell[];

/**
 * A picture of the graphical map on a Legend row (graphics mode): its sprite (and animation) from the
 * cell of the row's `at`-th character, tinted by `tint` as the map's layer tints it (a palette row
 * or a colour). A picture of the map (any key but an interface icon's, `icon:`) takes two cells
 * square ({@link LEGEND_PICTURE_CELLS}), so its row takes two lines at least; an interface icon one cell.
 */
export interface LegendPicture {
  readonly at: number;
  readonly sprite: string;
  readonly anim?: string;
  readonly tint?: string | Rgb;
  /** Sprites laid on its frame before it is fitted, each tinted by its own `tint`, else the row's colour (the flowers' specks on the grass). */
  readonly over?: readonly { readonly sprite: string; readonly anim?: string; readonly frame?: number; readonly tint?: string | Rgb }[];
}

/** The cells a side of a map picture takes on the Legend (24 › Marks, Icon: a content picture in two cells square where its row has two lines). */
export const LEGEND_PICTURE_CELLS = 2;

/** Whether a Legend picture is the map's (two cells square) and not an interface icon (one cell). */
export function bigPicture(p: { readonly sprite: string }): boolean {
  return !p.sprite.startsWith('icon:');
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
  { glyphs: [GLYPH_BARROW_STONE], name: 'barrow_stone', fg: 'bone_white' },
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
  global: { notes: ['ui.help.global.danger', 'ui.help.undo'], contexts: ['global'] },
  map: { notes: ['ui.help.map.wheel'], contexts: ['map'] },
  build_panel: { notes: ['ui.help.build.drag', 'ui.help.build.corner', 'ui.help.build.order'], contexts: ['build_panel', 'map', 'fortress_panel', 'panel'] },
  zones_panel: { notes: ['ui.help.zones.select'], contexts: ['zone_inspector', 'zones_panel', 'panel'] },
  room_plan: { notes: ['ui.help.rooms.box', 'ui.help.rooms.priority', 'ui.help.rooms.undo'], contexts: ['room_plan', 'global', 'panel'] },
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
 * One key of a Keys row as graphics mode writes it, each part a `[k]` cap: a key written as a cap
 * already (`[w]`, `[S-d]`, `[letter]`) as it is, a chord a cap per part joined by `+` (`[Ctrl]+[S]`,
 * `[Shift]+[F1]`), any other key its own cap (`[d]`, `[+]`).
 */
export function capKeyLabel(label: string): string {
  if (/^\[.*\]$/u.test(label)) return label;
  const chord = /^((?:Ctrl\+|Shift\+)*)(.+)$/u.exec(label);
  const mods = (chord?.[1] ?? '').split('+').filter((m) => m !== '');
  return [...mods, chord?.[2] ?? label].map((part) => `[${part}]`).join('+');
}

/**
 * A group's keys as graphics mode writes them ({@link keysLabel}): a run of digits (`[1–9]`) or the
 * arrows (`[←→↑↓]`) one cap, any other key its own ({@link capKeyLabel}), spaced.
 */
export function capsKeysLabel(labels: readonly string[], strings: Strings): string {
  const text = keysLabel(labels, strings);
  const shown = labels.map((l) => (l === 'any-letter' ? strings.get('ui.help.any_letter') : l));
  if (text !== shown.join(' ')) return `[${text}]`;
  return shown.map(capKeyLabel).join(' ');
}

/**
 * Every binding of the live keymap under its context heading, the panel hotkeys first; the keys
 * of one action with the same wording share a row (Q14: "←→↑↓  pan by 1 cell", "1–9  set priority").
 * In graphics mode (`caps`) each row's keys are written as key caps ({@link capsKeysLabel}).
 */
export function helpKeyRows(keymap: Keymap, strings: Strings, caps = false): HelpRow[] {
  const out: HelpRow[] = [];
  out.push({ category: 'shift', text: strings.get('ui.panel.shift_note') });
  for (const context of HELP_CONTEXT_ORDER) {
    const bindings = keymap.of(context);
    if (bindings.length === 0) continue;
    out.push({ category: context, text: contextTitle(context, strings), heading: true });
    const groups: { text: string; id: string; keys: string[]; spec: KeySpec }[] = [];
    for (const binding of bindings) {
      const text = actionText(binding, strings);
      const last = groups[groups.length - 1];
      if (last !== undefined && last.id === binding.id && last.text === text) last.keys.push(helpKeyLabel(binding.spec));
      else groups.push({ text, id: binding.id, keys: [helpKeyLabel(binding.spec)], spec: binding.spec });
    }
    // A panel key's row is a button that does what the key does (the strip's entries are).
    const opens = context === 'fortress_panel';
    for (const g of groups) {
      out.push({
        category: context,
        text: `${caps ? capsKeysLabel(g.keys, strings) : keysLabel(g.keys, strings)}  ${g.text}`,
        keys: g.keys,
        ...(caps ? { capped: true as const } : {}),
        ...(opens ? { press: g.spec } : {}),
      });
    }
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
  // The player never reads "sortie": 27's panel is named by its title.
  if (binding.context === 'fortress_panel' && strings.has(`ui.help.panel_action.${binding.id}`)) return strings.get(`ui.help.panel_action.${binding.id}`);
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

/** The Legend tab's lines on a designation's blink. */
const DESIGNATION_BLINKS: readonly string[] = ['designation_queued', 'designation_assigned', 'designation_steady'];

/** A legend row whose sign is cells of the map. */
function cellRow(category: string, cells: readonly Cell[], text: string): HelpRow {
  return { category, text: `${' '.repeat(LEGEND_CELLS)}  ${text}`, cells };
}

/**
 * The rows of the glyph Legend. With `cells` (the glyph map's own) it opens with **Colours and marks**,
 * and the overlays stand in their colours; without, the overlay rows have a plain `∙` (the graphics
 * Legend puts its pictures there).
 */
export function helpGlyphRows(registry: Registry, charOf: (glyph: number) => string, strings: Strings, cells?: LegendCells): HelpRow[] {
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

  if (cells !== undefined) {
    const marks = title('marks');
    heading(marks);
    for (const mark of LEGEND_MARKS) out.push(cellRow(marks, cells(mark.cells), strings.get(`ui.help.legend.mark.${mark.id}`)));
  }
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
  const overlay = (name: string, text: string): void => {
    out.push(cells === undefined ? { category: overlays, text: `∙  ${text}` } : cellRow(overlays, cells(LEGEND_OVERLAYS[name] ?? []), text));
  };
  for (const row of OVERLAY_ROWS) {
    const said = `ui.help.legend.overlay.${row.name}`;
    overlay(row.name, cells !== undefined && strings.has(said) ? strings.get(said) : overlayLabel(strings, row));
  }
  // 23 § Animation: what a designation's blink says.
  for (const name of DESIGNATION_BLINKS) overlay(name, strings.get(`ui.help.legend.${name}`));
  return out;
}

/** A picture without its place: what {@link LegendPicture} draws. */
type Picture = Omit<LegendPicture, 'at'>;

/**
 * The terrain layer's pictures of § Terrain's rows (23 § Graphical mode › Terrain pictures), by row
 * name; one per glyph of the row. A picture with no tint of its own takes its row's colour, else the
 * colour of stone.
 */
const TERRAIN_PICTURES: Readonly<Record<string, readonly Picture[]>> = {
  rough_wall: [{ sprite: 'tile:wall/rough', anim: 'top' }],
  smooth_wall: [{ sprite: 'tile:wall/smoothed', anim: 'top' }],
  engraved: [{ sprite: 'tile:wall/engraved', anim: 'top' }],
  rough_floor: [{ sprite: 'tile:floor/rough' }],
  smooth_floor: [{ sprite: 'tile:floor/smoothed' }],
  paved_floor: [{ sprite: 'tile:floor/constructed' }],
  grass: [{ sprite: 'tile:floor/grass', tint: 'grass_green' }],
  grass_outdoors: [{ sprite: 'tile:floor/grass', tint: 'grass_green' }, { sprite: 'tile:floor/grass', tint: 'grass_dry' }],
  // The flowers as the map shows them: their specks, in the row's colour, on the outdoor grass.
  flowers: [{ sprite: 'tile:floor/grass', tint: 'grass_green', over: [0, 1, 2].map((frame) => ({ sprite: 'tile:flowers/small', frame })) }],
  web: [{ sprite: 'fx:web' }],
  ramp: [{ sprite: 'tile:ramp/rough' }],
  stairs_up: [{ sprite: 'tile:stair/up' }],
  stairs_down: [{ sprite: 'tile:stair/down' }],
  stairs_updown: [{ sprite: 'tile:stair/updown' }],
  fortification: [{ sprite: 'tile:fortification/rough', anim: 'top' }],
  boulder: [{ sprite: 'tile:boulder/rough' }],
  barrow_stone: [{ sprite: 'tile:boulder/barrow' }],
};

/** The fluids layer's pictures of the fluid rows: a surface in its band's ramp colour, ice the terrain's, fire its flames. */
const FLUID_PICTURES: Readonly<Record<string, Picture>> = {
  water_low: { sprite: 'fluid:water-top', anim: 'top' },
  water_high: { sprite: 'fluid:water-top', anim: 'top' },
  magma_low: { sprite: 'fluid:magma-top', anim: 'top' },
  magma_high: { sprite: 'fluid:magma-top', anim: 'top' },
  ice: { sprite: 'tile:floor/rough/ice' },
  fire: { sprite: 'fx:fire', anim: 'burn' },
};

/**
 * The material classes and ids the cut hatches in a pattern of its own (`tile:cut/section/<by>`,
 * 23 § Graphical mode › The cut), in the Legend's order; stone, the plain cut, comes first.
 */
export const CUT_LEGEND: readonly string[] = ['soil', 'sand', 'clay', 'ore', 'gem', 'obsidian', 'ice', 'glass', 'ward', 'wood', 'metal'];

/** A tint that the cut leans toward: drawn as the terrain layer draws a cut top of that colour. */
export const CUT_TINT_PREFIX = 'cut:';

/** A tint brightened as an assigned designation's blink brightens it (`DESIGNATION_PULSE_FACTOR`). */
export const PULSE_TINT_PREFIX = 'pulse:';

/**
 * The colour (a palette row) the terrain layer tints a picture of a class or a material id by: the
 * colour of the material of that id, else of the first material of that class in table order.
 */
function materialColour(registry: Registry, by: string): string | undefined {
  const materials = registry.table<{ id: string; class?: string; color?: string }>('materials');
  const own = materials.byId(by);
  if (own !== undefined) return own.color;
  for (const id of materials.ids()) {
    const row = materials.byId(id);
    if (row?.class === by) return row.color;
  }
  return undefined;
}

/**
 * The Legend of graphics mode (`ui-screens/panels.md` § Help): glyph mode's rows and words, each
 * terrain and fluid glyph's cell showing the map's own picture of it; after Terrain a Cut section,
 * the cut's plane by material class and the undiscovered block; and the Overlays rows with the
 * pictures the overlays, the marks and the creatures layers lay on the map.
 */
export function helpPictureRows(registry: Registry, charOf: (glyph: number) => string, strings: Strings): HelpRow[] {
  const glyphRows = helpGlyphRows(registry, charOf, strings);
  const title = (category: string): string => strings.get(`ui.help.legend.heading.${category}`);
  const terrain = title('terrain');
  const fluids = title('fluids');
  const overlays = title('overlays');
  const stone = materialColour(registry, 'stone');
  const plants = registry.table<PlantGlyphRow>('plants');
  const firstTree = plants.ids().find((id) => TREE_KINDS.has((plants.byId(id) as PlantGlyphRow).kind));
  // The glyph rows of each section in order, matched to the tables they were made from.
  const terrainNames = TERRAIN_LEGEND.flatMap((row) => (row === 'trees' ? treeLegendRows(registry, strings).map(() => 'trees') : [row.name]));
  const treeSpecies = new Map<string, string>();
  for (const id of plants.ids()) {
    const row = plants.byId(id) as PlantGlyphRow;
    const glyph = Array.from(row.glyph ?? '')[0];
    if (TREE_KINDS.has(row.kind) && glyph !== undefined && !treeSpecies.has(glyph)) treeSpecies.set(glyph, id);
  }
  const out: HelpRow[] = [];
  let terrainAt = 0;
  let fluidAt = 0;
  const glyphCells = (text: string): number[] => {
    // A row's glyphs stand before its two spaces, one character apart.
    const head = text.indexOf('  ');
    const cells: number[] = [];
    for (let k = 0; k < head; k += 2) cells.push(k);
    return cells;
  };
  const tinted = (p: Picture, fg: string | undefined, fallback: string | undefined): Picture => {
    const tint = p.tint ?? fg ?? fallback;
    return tint === undefined ? p : { ...p, tint };
  };
  for (const row of glyphRows) {
    if (row.category === terrain && row.heading !== true) {
      const name = terrainNames[terrainAt] ?? '';
      terrainAt += 1;
      let pictures: Picture[];
      if (name === 'trees') {
        const species = treeSpecies.get(Array.from(row.text)[0] ?? '');
        pictures = species === undefined ? [] : [{ sprite: `plant:${species}`, anim: 'summer-a' }];
      } else if (name === 'sapling') pictures = firstTree === undefined ? [] : [{ sprite: `plant:${firstTree}`, anim: 'sapling' }];
      else pictures = (TERRAIN_PICTURES[name] ?? []).map((p) => tinted(p, row.fg, stone));
      const cells = glyphCells(row.text);
      out.push({ ...row, pictures: pictures.slice(0, cells.length).map((p, k) => ({ at: cells[k] as number, ...p })) });
      continue;
    }
    if (row.category === fluids && row.heading !== true) {
      const fluid = FLUID_LEGEND[fluidAt];
      fluidAt += 1;
      const p = fluid === undefined ? undefined : FLUID_PICTURES[fluid.name];
      out.push(p === undefined ? row : { ...row, pictures: [{ at: 0, ...tinted(p, row.fg, undefined) }] });
      continue;
    }
    if (row.category === fluids && row.heading === true) {
      // Terrain ends with the ground seen through the open air; the Cut section stands between Terrain and Fluids.
      out.push({ category: terrain, text: `∙  ${strings.get('ui.help.legend.open_air')}`, pictures: [{ at: 0, ...OPEN_AIR_PICTURE }] });
      out.push(...cutRows(registry, strings, stone));
      out.push(row);
      continue;
    }
    if (row.category === overlays && row.heading !== true) {
      const overlay = OVERLAY_ROWS.find((o) => row.text === `∙  ${overlayLabel(strings, o)}`);
      out.push({ ...row, pictures: overlay === undefined ? blinkPictures(row.text, strings) : [{ at: 0, sprite: `icon:overlay/${overlay.id}` }] });
      continue;
    }
    // A creature's, an item's or a building's row: its content row's picture, two cells square.
    if (row.sprite !== undefined) {
      const { sprite, ...rest } = row;
      out.push({ ...rest, pictures: [{ at: 0, sprite }] });
      continue;
    }
    out.push(row);
  }
  out.push(...overlayPictureRows(strings, overlays));
  return out;
}

/** Help's picture of an overlay's tint on a tile: a diamond tinted by its cell. */
const LEGEND_TINT = 'icon:legend/tint';

/**
 * The open-air row's picture: a grass floor as the terrain layer draws it on a level below the view,
 * at its own colours (23 › The cut: a level below is drawn as it is, with no fog).
 */
const OPEN_AIR_PICTURE: Picture = { sprite: 'tile:floor/grass', tint: 'grass_green' };

/**
 * The pictures of a designation's blink (23 § Animation), the dig tint's diamond in the cell of the
 * line's mark and in the blank after it: queued, the tint and the bare tile (the diamond in
 * `gray`); assigned, the tint and the tint brightened by `DESIGNATION_PULSE_FACTOR`;
 * steady, the tint alone.
 */
function blinkPictures(text: string, strings: Strings): LegendPicture[] {
  const tint = { at: 0, sprite: LEGEND_TINT, tint: 'des_dig' };
  if (text === `∙  ${strings.get('ui.help.legend.designation_queued')}`) return [tint, { at: 1, sprite: LEGEND_TINT, tint: 'gray' }];
  if (text === `∙  ${strings.get('ui.help.legend.designation_assigned')}`) return [tint, { at: 1, sprite: LEGEND_TINT, tint: BLINK_PULSE }];
  return [tint];
}

/** The tint an assigned designation pulses to: a marker the panel reads as the dig tint brightened. */
const BLINK_PULSE = `${PULSE_TINT_PREFIX}des_dig`;

/** The Cut section: the plain cut of stone, the cut of each class, and the undiscovered block. */
function cutRows(registry: Registry, strings: Strings, stone: string | undefined): HelpRow[] {
  const cut = strings.get('ui.help.legend.heading.cut');
  const row = (words: string, sprite: string, colour: string | undefined, plain = false): HelpRow => ({
    category: cut,
    text: `∙  ${words}`,
    pictures: [{ at: 0, sprite, ...(colour === undefined ? {} : { tint: plain ? colour : `${CUT_TINT_PREFIX}${colour}` }) }],
  });
  return [
    { category: cut, text: cut, heading: true },
    row(strings.get('ui.help.legend.cut.stone'), 'tile:cut/section', stone),
    ...CUT_LEGEND.map((by) => row(strings.get(`ui.help.legend.cut.${by}`), `tile:cut/section/${by}`, materialColour(registry, by))),
    row(strings.get('ui.help.legend.cut.undiscovered'), 'tile:undiscovered/rough', 'undiscovered', true),
  ];
}

/**
 * The Overlays section's pictures of the map's marks: each designation tint with the tools that lay
 * it, a zone's tint, a building's ghost where it fits and where it is blocked, and a hostile's ring.
 */
function overlayPictureRows(strings: Strings, overlays: string): HelpRow[] {
  const out: HelpRow[] = [];
  const tools = new Map<string, string[]>();
  for (const kind of DESIGNATE_KINDS) {
    const designation = kind.designation ?? (kind.special === 'stairs' ? Designation.StairsUp : undefined);
    const tint = designation === undefined ? undefined : DESIGNATION_TINTS[designation];
    if (tint === undefined) continue;
    const names = tools.get(tint) ?? [];
    names.push(strings.get(`ui.tool.designate.${kind.id}`));
    tools.set(tint, names);
  }
  const row = (text: string, sprite: string, tint: string): void => {
    out.push({ category: overlays, text: `∙  ${text}`, pictures: [{ at: 0, sprite, tint }] });
  };
  for (const [tint, names] of tools) row(strings.get('ui.help.legend.designated', { tools: names.join(', ') }), LEGEND_TINT, tint);
  row(strings.get('ui.help.legend.zone_tint'), LEGEND_TINT, 'zone_stockpile');
  row(strings.get('ui.help.legend.ghost_ok'), LEGEND_TINT, 'ghost_ok');
  row(strings.get('ui.help.legend.ghost_bad'), LEGEND_TINT, 'ghost_bad');
  // Where a miner noticed ore (03 § Discovery, ore signs).
  row(strings.get('ui.help.legend.mark.ore_sign'), 'mark:ore_sign', 'malachite_green');
  row(strings.get('ui.help.legend.hostile_ring'), 'icon:legend/ring', 'hostile');
  // A raider (24 › The alert moment): the red ring round its hostile ring, and the tag naming it.
  out.push({ category: overlays, text: `∙  ${strings.get('ui.help.legend.raider_ring')}`, pictures: [{ at: 0, sprite: 'icon:legend/ring', tint: 'hostile' }, { at: 1, sprite: 'icon:legend/ring', tint: 'danger' }] });
  out.push({ category: overlays, text: `∙  ${strings.get('ui.help.legend.raider_tag')}`, pictures: [{ at: 0, sprite: 'icon:status/hostiles' }] });
  return out;
}

/** The Keys tab's first rows: what the mouse does, with no keys' rows of its own in the keymap. In glyph mode a drag marks things, where the graphics map moves with it, and the messages take no click. */
export function helpMouseRows(strings: Strings, graphics: boolean): HelpRow[] {
  const ids = ['click', 'right', graphics ? 'drag' : 'drag_glyphs', 'middle', 'wheel', 'tool', 'hold', 'bar', 'speed', graphics ? 'log' : 'log_glyphs', 'more'];
  return [{ category: 'mouse', text: strings.get('ui.help.mouse.heading'), heading: true }, ...ids.map((id): HelpRow => ({ category: 'mouse', text: strings.get(`ui.help.mouse.${id}`) }))];
}

/** The contexts the Start tab's keys are read in: the panel letters, then the global keys (`Space`, `?`). */
const START_CONTEXTS: readonly KeyContext[] = ['fortress_panel', 'global'];

/** The Start tab: the nine steps of a first season, one row each, each key it names as its binding has it now. */
export function helpStartRows(strings: Strings, keymap?: Keymap): HelpRow[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
    const text = strings.get(`ui.help.start.${n}`);
    return { category: 'start', text: keymap === undefined ? text : keymap.relabel(text, START_CONTEXTS, true) };
  });
}

/** The Later tab (T-1665): what the first year does not need, by subject, with the lines of each. */
const LATER: readonly (readonly [subject: string, lines: number])[] = [['shut', 2], ['siege', 8], ['metal', 4], ['caverns', 3], ['water', 4]];

export function helpLaterRows(strings: Strings, keymap?: Keymap): HelpRow[] {
  return LATER.flatMap(([subject, lines]): HelpRow[] => [
    { category: 'later', text: strings.get(`ui.help.later.heading.${subject}`), heading: true },
    ...Array.from({ length: lines }, (_, k): HelpRow => {
      const text = strings.get(`ui.help.later.${subject}.${k + 1}`);
      return { category: 'later', text: keymap === undefined ? text : keymap.relabel(text, START_CONTEXTS, true) };
    }),
  ]);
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
  /** The first line of a graphics legend row: the map's pictures over its glyphs. */
  readonly pictures?: readonly LegendPicture[];
  /** The first line of a glyph legend row: the map's cells over its first characters. */
  readonly cells?: readonly Cell[];
  /** Every line of a panel key's row: the key a click on the line presses. */
  readonly press?: KeySpec;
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
    // A row with pictures (graphics mode) hangs its later lines under its words; one with a map
    // picture two cells square takes two lines at least.
    const big = row.pictures?.some(bigPicture) === true;
    const indent = row.cells !== undefined ? LEGEND_CELLS + 2 : (row.keys !== undefined || row.pictures !== undefined) && gap > 0 ? gap + 2 : /^\d\. /.test(row.text) ? 3 : 2;
    const wrapped = wrapHang(row.text, width, indent);
    // A row with a map picture ends with a blank line under its words, its picture's second line
    // when its words take one, so its last line never touches the next row's first.
    if (big) {
      wrapped.push('');
      while (wrapped.length < LEGEND_PICTURE_CELLS) wrapped.push('');
    }
    wrapped.forEach((text, k) => {
      // The marks of a row go with its first line: its keys' caps, its glyph's picture.
      const caps = k === 0 && row.keys !== undefined && row.capped !== true && strings !== undefined ? keySpans(row.keys, strings) : undefined;
      out.push({
        text,
        heading: false,
        ...(row.fg === undefined ? {} : { fg: row.fg }),
        ...(caps === undefined ? {} : { caps }),
        ...(k === 0 && row.sprite !== undefined ? { sprite: row.sprite } : {}),
        ...(k === 0 && row.pictures !== undefined ? { pictures: row.pictures } : {}),
        ...(k === 0 && row.cells !== undefined ? { cells: row.cells } : {}),
        ...(row.press === undefined ? {} : { press: row.press }),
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
  private pictureLegend: HelpRow[] | null = null;

  constructor(private readonly registry: Registry, private readonly keymap: Keymap, readonly strings: Strings, private readonly legendCells?: LegendCells) {}

  /** The tab's rows; the Legend's are the map's pictures in graphics mode. */
  rows(charOf: (glyph: number) => string, graphics = false): HelpRow[] {
    // Graphics mode's caps draw the Shift sign for `S-`, so its Keys tab does not say what `S-` is.
    if (this.tab === 0) return [...helpMouseRows(this.strings, graphics), ...(graphics ? helpKeyRows(this.keymap, this.strings, true).filter((row) => row.category !== 'shift') : helpKeyRows(this.keymap, this.strings))];
    if (this.tab === 2) return helpStartRows(this.strings, this.keymap);
    if (this.tab === 3) return helpLaterRows(this.strings, this.keymap);
    if (graphics) {
      this.pictureLegend ??= helpPictureRows(this.registry, charOf, this.strings);
      return this.pictureLegend;
    }
    // The map's marks are drawn as they are now: Reduced motion changes two of them.
    return helpGlyphRows(this.registry, charOf, this.strings, this.legendCells);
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

/**
 * Draw Help. `press`, when given, is what a click on a panel key's row does: the fortress screen
 * presses the key, so the row opens its panel as the strip's entries do.
 */
export function drawHelpPanel(surface: Surface, rect: Rect, panel: HelpPanel, press?: (spec: KeySpec) => void): void {
  if (rect.rows <= 0) return;
  const t = surface.theme;
  const strings = panel.strings;
  // Graphics mode (T-1173): as on Units' tabs, each tab its icon, a blank and its key cap, a cell
  // between tabs. The row is a cell too wide for the sidebar, so each caption gives up its blank
  // after the key cap (`[1]Keys`) when it must. Four tabs that still do not fit to the panel's edge
  // stand in two rows of two, in either mode (T-1665).
  const items = [
    { key: '1', label: strings.get('ui.help.tab.keys'), icon: 'icon:tab/keys' },
    { key: '2', label: strings.get('ui.help.tab.legend'), icon: 'icon:tab/legend' },
    { key: '3', label: strings.get('ui.help.tab.start'), icon: 'icon:tab/start' },
    { key: '4', label: strings.get('ui.help.tab.later'), icon: 'icon:tab/later' },
  ];
  const graphics = surface.mode === 'graphics';
  const fits = (row: readonly TabSpec[], spacing: number, tight = false): boolean => tabsWidth(surface, row, spacing, tight) <= rect.cols - 1;
  const shown: readonly TabSpec[] = graphics ? items : items.map(({ key, label: caption }) => ({ key, label: caption }));
  const spacing = graphics ? UI_COMPACT_SPACING : UI_NORMAL_SPACING;
  const tight = graphics && !fits(shown, spacing) && fits(shown, spacing, true);
  const tabRows = fits(shown, spacing, tight) ? [shown] : [shown.slice(0, 2), shown.slice(2)];
  tabRows.forEach((row, k) => tabs(surface, rect.col + 1, rect.row + k, row, panel.tab - 2 * k, (index) => panel.setTab((index + 2 * k) as HelpTab), spacing, tight));
  const top = rect.row + tabRows.length;
  const width = rect.cols - 2;
  const lines = helpLines(panel.rows((glyph) => surface.glyphs.char(glyph), surface.mode === 'graphics'), width, strings);
  const room = rect.rows - tabRows.length;
  if (room <= 0) return;
  // When the lines do not fit, the page mark takes the last row to itself (§ Help: no line is cut).
  const paged = lines.length > room;
  const visible = paged ? Math.max(1, room - 1) : room;
  panel.visible = visible;
  panel.scroll = Math.max(0, Math.min(Math.max(0, lines.length - visible), panel.scroll));
  for (let k = 0; k < room; k += 1) {
    const line = lines[panel.scroll + k];
    const row = top + k;
    surface.fill({ col: rect.col + 1, row, cols: width, rows: 1 }, t.black);
    if (line === undefined || k >= visible) continue;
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
    // A `[k]` key a line names whole is a key cap in graphics mode (Start's steps, Keys' rows and notes).
    label(surface, rect.col + 1, row, line.text, { fg, width, keys: false, caps: true });
    line.cells?.forEach((cell, at) => surface.cells.setCell(rect.col + 1 + at, row, cell));
    if (press !== undefined && line.press !== undefined) {
      const spec = line.press;
      const cells = { col: rect.col + 1, row, cols: width, rows: 1 };
      if (surface.mode === 'graphics') surface.mark({ kind: 'row', rect: cells, selected: false, marked: false });
      surface.hit(cells, () => press(spec));
    }
    // The map's pictures over a graphics legend row's glyphs, two cells square (one where the
    // panel's last line cuts it), an interface icon in its one cell: the first cell takes its tint.
    for (const p of line.pictures ?? []) {
      const side = bigPicture(p) ? LEGEND_PICTURE_CELLS : 1;
      if (p.at + side > width) continue;
      const col = rect.col + 1 + p.at;
      const tintOf = (tint: string | Rgb | undefined): Rgb => (tint === undefined ? fg : typeof tint === 'number' ? tint
        : tint.startsWith(CUT_TINT_PREFIX) ? mix(CUT_COLOR, surface.color(tint.slice(CUT_TINT_PREFIX.length)), CUT_TINT)
          : tint.startsWith(PULSE_TINT_PREFIX) ? brighten(surface.color(tint.slice(PULSE_TINT_PREFIX.length)), DESIGNATION_PULSE_FACTOR) : surface.color(tint));
      surface.put(col, row, surface.cells.glyph[row * surface.cols + col] as number, tintOf(p.tint), t.black);
      const rows = Math.min(side, visible - k);
      const over = (p.over ?? []).map((o) => ({ sprite: o.sprite, tint: tintOf(o.tint), ...(o.anim === undefined ? {} : { anim: o.anim }), ...(o.frame === undefined ? {} : { frame: o.frame }) }));
      surface.mark({ kind: 'icon', rect: { col, row, cols: side, rows }, sprite: p.sprite, ...(p.anim === undefined ? {} : { anim: p.anim }), ...(over.length === 0 ? {} : { over }) });
    }
  }
  if (paged) {
    const step = Math.max(1, visible - 1);
    const pages = 1 + Math.ceil((lines.length - visible) / step);
    const page = Math.min(pages, 1 + Math.ceil(panel.scroll / step));
    const mark = strings.get('ui.help.page', { page, pages });
    const row = rect.row + rect.rows - 1;
    const end = rect.col + rect.cols - 1;
    label(surface, end - mark.length - 2, row, mark, { fg: t.dim, keys: false });
    // The arrows beside the mark turn the page; one with no page on its side is dim.
    for (const [col, arrow, on, by] of [[end - mark.length - 4, '◄', page > 1, -1], [end - 1, '►', page < pages, 1]] as const) {
      label(surface, col, row, arrow, { fg: on ? t.key : t.dim, keys: false });
      if (on) surface.hit({ col: col - 1, row, cols: 3, rows: 1 }, () => panel.page(by));
    }
  }
}
