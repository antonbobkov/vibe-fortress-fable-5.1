/**
 * The stock bar (24 § Fortress screen layout): a row across the top of the map view that counts
 * the fortress's key stocks, `HUD_STOCKS` in order: food, drink, wood, stone, metal bars, cloth and
 * ammunition, each a count after its word (glyph mode) or after its picture and word (graphics
 * mode), and the Stocks key at its right end. The bar is a button: a click on it opens Stocks.
 * The counts are 13's stock counts (units, whatever their flags, unrecovered loot aside), summed
 * over the stocked types the entry takes in, read each frame from the stocked types alone, and
 * written as the panels write counts (`8,648`). A count of food or drink under its mark
 * (`drink-low.ts`) is in the alert colour.
 */

import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { Rect } from '@render/cellbuffer';
import { categoryUnder, type ItemsReader } from '@systems/items';
import type { DwarvesReader } from '@systems/dwarves';
import { DRINK_LOW_DAYS, HINT_FOOD_DAYS, HUD_STOCKS, type HudStock } from './constants';
import { andGuest } from './larder-days';
import type { LowStocks } from './drink-low';
import { categoryIcon, type IconCell } from './panels/building';
import { figure } from './panels/context';
import { cellIcon } from './panels/gfx';
import type { Strings } from './strings';
import type { Surface } from './surface';
import { label } from './widgets/label';

/** One entry of the bar: its key in `HUD_STOCKS`, its word, its picture and the units in stock. */
export interface StockEntry {
  readonly key: HudStock['key'];
  readonly word: string;
  readonly icon: IconCell;
  readonly n: number;
  /** Food or drink under its mark (`drink-low.ts`): the days the mark counts, the dwarves it feeds and the guest with them; absent while there is enough. */
  readonly low?: { readonly days: number; readonly dwarves: number; readonly guest: string };
}

/** Whether a stocked type counts toward an entry. */
function takes(entry: HudStock, row: { readonly edible?: boolean; readonly drinkable?: boolean } | undefined, category: string): boolean {
  if (entry.edible === true) return row?.edible === true;
  if (entry.drinkable === true) return row?.drinkable === true;
  return entry.category !== undefined && categoryUnder(category, entry.category) && (entry.except === undefined || !categoryUnder(category, entry.except));
}

/** The bar's entries with their counts now; none without the items reader. */
export function stockEntries(readers: ReaderSet, registry: Registry, strings: Strings, low?: LowStocks): StockEntry[] {
  if (!readers.has('13')) return [];
  const items = readers.of<ItemsReader>('13');
  const counts = HUD_STOCKS.map(() => 0);
  for (const type of items.stockedTypes()) {
    const row = items.def(type);
    const category = items.categoryOf(type);
    const n = items.count(type);
    HUD_STOCKS.forEach((entry, k) => { if (takes(entry, row, category)) counts[k] = (counts[k] ?? 0) + n; });
  }
  const dwarves = low !== undefined && (low.food || low.drink !== null) ? readers.of<DwarvesReader>('10').population() : 0;
  const guest = dwarves > 0 ? andGuest(readers, strings) : '';
  const lowOf = (key: HudStock['key']): Pick<StockEntry, 'low'> => (key === 'food' && low?.food === true ? { low: { days: HINT_FOOD_DAYS, dwarves, guest } }
    : key === 'drink' && low !== undefined && low.drink !== null ? { low: { days: DRINK_LOW_DAYS, dwarves, guest } } : {});
  return HUD_STOCKS.map((entry, k) => ({
    key: entry.key,
    word: strings.get(`ui.stock_bar.${entry.key}`),
    icon: categoryIcon(registry, entry.icon),
    n: counts[k] ?? 0,
    ...lowOf(entry.key),
  }));
}

/** The bar's rect: the map view's top row; null when the view is too short to give a row to it. */
export function stockBarRect(map: Rect): Rect | null {
  return map.rows > 1 && map.cols > 0 ? { col: map.col, row: map.row, cols: map.cols, rows: 1 } : null;
}

/** The map view under the bar: what the boxes over the map (the minimap, the banner, the cards, the tutorial) lay out in. */
export function underStockBar(map: Rect): Rect {
  return stockBarRect(map) === null ? map : { col: map.col, row: map.row + 1, cols: map.cols, rows: map.rows - 1 };
}

/** The cells between two entries. */
const GAP = 2;

/**
 * How an entry is laid out, widest first: the picture, a blank cell, the word and the count; the
 * picture against the word; the picture and the count alone (graphics mode, the word in the
 * tooltip). Glyph mode has no picture, so its one form is the word and the count.
 */
type Form = 'spaced' | 'tight' | 'pictures';

function formsOf(s: Surface): readonly Form[] {
  return s.mode === 'graphics' ? ['spaced', 'tight', 'pictures'] : ['tight'];
}

/** The cells an entry takes in a form. */
function entryCols(s: Surface, entry: StockEntry, form: Form): number {
  const picture = s.mode !== 'graphics' ? 0 : form === 'spaced' ? 2 : 1;
  const word = form === 'pictures' ? 0 : Array.from(entry.word).length + 1;
  return picture + word + figure(entry.n).length;
}

/**
 * Draws the bar over the map view's top row: the entries left to right in the widest form that
 * holds them all (a too narrow bar keeps those that fit in the narrowest), then the Stocks key at the
 * right end. Each entry's tooltip says its count in words; the whole bar opens Stocks. `besideCap`:
 * the close key of a panel laid over the map under the bar (graphics mode); the Stocks key then ends
 * a cell left of it, so the two keys stand side by side and never one over the other.
 */
export function drawStockBar(s: Surface, map: Rect, entries: readonly StockEntry[], strings: Strings, open: () => void, besideCap: Rect | null = null): void {
  const bar = stockBarRect(map);
  if (bar === null) return;
  const t = s.theme;
  const graphics = s.mode === 'graphics';
  s.fill(bar, t.panelBg);
  s.mark({ kind: 'cover', rect: bar });
  const key = strings.get('ui.stock_bar.open');
  const keyCols = Array.from(s.keyNames?.(key) ?? key).length;
  const keyAt = Math.min(bar.col + bar.cols - 1 - keyCols, besideCap === null ? Infinity : besideCap.col - 1 - keyCols);
  // The entries end a cell clear of the key.
  const room = keyAt - bar.col - 2;
  const forms = formsOf(s);
  const need = (form: Form): number => entries.reduce((sum, entry, k) => sum + entryCols(s, entry, form) + (k > 0 ? GAP : 0), 0);
  const form = forms.find((f) => need(f) <= room) ?? (forms[forms.length - 1] as Form);
  let col = bar.col + 1;
  for (const entry of entries) {
    const width = entryCols(s, entry, form);
    if (col - bar.col - 1 + width > room) break;
    const from = col;
    if (graphics) {
      s.put(col, bar.row, s.glyphs.index(entry.icon.glyph), s.color(entry.icon.fg), t.panelBg);
      cellIcon(s, col, bar.row, entry.icon);
      col += form === 'spaced' ? 2 : 1;
    }
    if (form !== 'pictures') col += label(s, col, bar.row, `${entry.word} `, { fg: t.dim, bg: t.panelBg, keys: false });
    col += label(s, col, bar.row, figure(entry.n), { fg: entry.low === undefined ? t.value : t.alert, bg: t.panelBg, keys: false });
    const tip = strings.get(`ui.stock_bar.tip.${entry.key}`, { n: figure(entry.n) });
    s.tooltip({ col: from, row: bar.row, cols: width, rows: 1 }, entry.low === undefined ? tip : strings.get('ui.stock_bar.tip.low', { text: tip, days: entry.low.days, n: entry.low.dwarves, guest: entry.low.guest }));
    col += GAP;
  }
  label(s, keyAt, bar.row, key, { bg: t.panelBg });
  s.hit(bar, open);
}
