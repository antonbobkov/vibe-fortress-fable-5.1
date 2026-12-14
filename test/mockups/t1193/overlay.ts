/**
 * The T-1193 mock-ups' drawing: what each option adds to the fortress screen, drawn on the screen's
 * own surface after the screen has drawn (`run.mjs` hooks it in), so glyph mode draws its cells and
 * graphics mode paints its marks with the game's own interface painter. Mock-up code: nothing here
 * is wired into the game.
 *
 *   A  a stock bar across the top of the map: "Food 412  Drink 120  Wood 36 …" (graphics: each
 *      count after its item's picture);
 *   B  a corner box at the map's top right, one stock a row, its glyph (ASCII) or picture (graphics);
 *   C  A's bar, food and drink as days left for the population, a count running low in the alert
 *      colour and one about to run out in the danger colour.
 */

import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { Rect } from '@render/cellbuffer';
import type { ItemsReader } from '@systems/items';
import type { Surface } from '@ui/surface';
import { label } from '@ui/widgets/label';

export type Option = 'now' | 'A' | 'B' | 'C' | 'Clow';

/** One key stock: its word, its short word (narrow grid), its picture and how many there are. */
export interface Stock {
  readonly key: string;
  readonly word: string;
  readonly short: string;
  readonly item: string;
  readonly material?: string;
  readonly n: number;
  /** Days left for the population (food and drink), or null. */
  readonly days: number | null;
  /** 'ok', 'low' (alert colour) or 'out' (danger colour), for option C. */
  readonly tone: 'ok' | 'low' | 'out';
}

/** Days one edible item feeds one dwarf (`HINT_FOOD_DAYS_PER_ITEM`, src/ui/constants.ts); drink is reckoned alike here. */
const DAYS_PER_ITEM = 4;
/** `HINT_FOOD_DAYS`: under this many days food is about to run out. */
const OUT_DAYS = 5;
/** Under this many days a count is running low (unmeasured; the mock-up's choice). */
const LOW_DAYS = 10;

/** The key stocks, read from the items reader as the stocks panel counts them. */
export function stocks(readers: ReaderSet, registry: Registry): Stock[] {
  const items = readers.of<ItemsReader>('13');
  const population = Math.max(1, readers.has('10') ? readers.of<{ population(): number }>('10').population() : 1);
  const types = registry.table<{ id: string }>('items');
  const byCategory = (category: string): number => items.countMatching({ category });
  const food = items.countMatching({ edible: true });
  const drink = items.countMatching({ drinkable: true });
  const days = (n: number): number => Math.floor((n * DAYS_PER_ITEM) / population);
  const toneOfDays = (d: number): Stock['tone'] => (d < OUT_DAYS ? 'out' : d < LOW_DAYS ? 'low' : 'ok');
  const toneOfCount = (n: number, low: number): Stock['tone'] => (n === 0 ? 'out' : n < low ? 'low' : 'ok');
  const bolts = items.count(types.index('bolt')) + items.count(types.index('arrow'));
  return [
    { key: 'food', word: 'Food', short: 'Fd', item: 'easy_meal', n: food, days: days(food), tone: toneOfDays(days(food)) },
    { key: 'drink', word: 'Drink', short: 'Dr', item: 'drink', material: 'ale', n: drink, days: days(drink), tone: toneOfDays(days(drink)) },
    { key: 'wood', word: 'Wood', short: 'Wd', item: 'log', material: 'pine', n: byCategory('wood/log'), days: null, tone: toneOfCount(byCategory('wood/log'), 10) },
    { key: 'stone', word: 'Stone', short: 'St', item: 'raw_stone', material: 'granite', n: byCategory('stone/raw'), days: null, tone: toneOfCount(byCategory('stone/raw'), 10) },
    { key: 'bars', word: 'Bars', short: 'Br', item: 'bar', material: 'iron', n: byCategory('bar/metal'), days: null, tone: 'ok' },
    { key: 'cloth', word: 'Cloth', short: 'Cl', item: 'cloth', material: 'linen', n: byCategory('textile/cloth'), days: null, tone: toneOfCount(byCategory('textile/cloth'), 3) },
    { key: 'bolts', word: 'Bolts', short: 'Bt', item: 'bolt', material: 'copper', n: bolts, days: null, tone: 'ok' },
  ];
}

/** The map rect the boxes over the map lay out in: under option A and C's bar, one row lower. */
export function mapForBoxes(option: Option, map: Rect): Rect {
  if (option !== 'A' && option !== 'C' && option !== 'Clow') return map;
  return { col: map.col, row: map.row + 1, cols: map.cols, rows: map.rows - 1 };
}

/** An item's picture in graphics mode: its glyph in its material's colour, the sprite over it. */
function picture(s: Surface, registry: Registry, col: number, row: number, stock: Stock): void {
  const item = registry.table<{ id: string; glyph?: string }>('items').byId(stock.item);
  const material = stock.material === undefined ? undefined : registry.table<{ id: string; color?: string }>('materials').byId(stock.material);
  s.put(col, row, s.glyphs.index(item?.glyph ?? '?'), s.color(material?.color ?? 'text'), s.theme.black);
  if (s.mode === 'graphics') s.mark({ kind: 'icon', rect: { col, row, cols: 1, rows: 1 }, sprite: `item:${stock.item}` });
}

function fgOf(s: Surface, tone: Stock['tone'], coloured: boolean): ReturnType<Surface['color']> {
  if (!coloured || tone === 'ok') return s.theme.value;
  return tone === 'out' ? s.theme.danger : s.theme.alert;
}

/** A and C: the bar across the map's top row. */
function drawBar(s: Surface, registry: Registry, map: Rect, list: readonly Stock[], days: boolean): void {
  const row = map.row;
  const graphics = s.mode === 'graphics';
  const bar = { col: map.col, row, cols: map.cols, rows: 1 };
  s.fill(bar, s.theme.panelBg);
  if (graphics) s.mark({ kind: 'frame', rect: bar });
  const narrow = map.cols < 70;
  let col = map.col + 1;
  const end = map.col + map.cols - 1;
  for (const stock of list) {
    const value = days && stock.days !== null ? `${stock.days}d` : String(stock.n);
    // ASCII: the word (the short word on a narrow grid); graphics: the picture and the word, the
    // picture alone on a narrow grid (the word in the tooltip).
    const word = graphics && narrow ? '' : `${narrow ? stock.short : stock.word} `;
    const width = (graphics ? 2 : 0) + Array.from(word).length + value.length;
    if (col + width > end) break;
    if (graphics) {
      picture(s, registry, col, row, stock);
      col += 2;
    }
    if (word !== '') col += label(s, col, row, word, { fg: s.theme.dim, bg: s.theme.panelBg, keys: false });
    col += label(s, col, row, value, { fg: fgOf(s, stock.tone, days), bg: s.theme.panelBg, keys: false });
    s.tooltip({ col: col - width, row, cols: width, rows: 1 }, `${stock.word} ${stock.n}`);
    col += narrow ? 1 : 2;
  }
  // The bar is a button: a click opens the stocks panel ([s]).
  const caption = '[s]';
  if (col + caption.length <= end) label(s, end - caption.length, row, caption, { bg: s.theme.panelBg });
}

/** B: the corner box at the map's top right, one stock a row. */
function drawBox(s: Surface, registry: Registry, map: Rect, list: readonly Stock[]): void {
  const graphics = s.mode === 'graphics';
  const wordCols = Math.max(...list.map((st) => st.word.length));
  const valueCols = Math.max(...list.map((st) => String(st.n).length));
  const inner = 2 + wordCols + 1 + valueCols;
  const cols = inner + 2;
  const rows = list.length + 2;
  const box = { col: map.col + map.cols - cols - 1, row: map.row + 1, cols, rows };
  s.fill(box, s.theme.panelBg);
  s.mark({ kind: graphics ? 'tooltip' : 'cover', rect: box });
  if (!graphics) {
    // ASCII: a box of rules round it.
    const g = (ch: string): number => s.glyphs.index(ch);
    for (let c = 1; c < cols - 1; c += 1) {
      s.put(box.col + c, box.row, g('─'), s.theme.border, s.theme.panelBg);
      s.put(box.col + c, box.row + rows - 1, g('─'), s.theme.border, s.theme.panelBg);
    }
    for (let r = 1; r < rows - 1; r += 1) {
      s.put(box.col, box.row + r, g('│'), s.theme.border, s.theme.panelBg);
      s.put(box.col + cols - 1, box.row + r, g('│'), s.theme.border, s.theme.panelBg);
    }
    s.put(box.col, box.row, g('┌'), s.theme.border, s.theme.panelBg);
    s.put(box.col + cols - 1, box.row, g('┐'), s.theme.border, s.theme.panelBg);
    s.put(box.col, box.row + rows - 1, g('└'), s.theme.border, s.theme.panelBg);
    s.put(box.col + cols - 1, box.row + rows - 1, g('┘'), s.theme.border, s.theme.panelBg);
  }
  label(s, box.col + 1, box.row, graphics ? 'Stocks [s]' : 'Stocks[s]', { bg: s.theme.panelBg, width: cols - 2 });
  list.forEach((stock, k) => {
    const row = box.row + 1 + k;
    const col = box.col + 1;
    if (graphics) picture(s, registry, col, row, stock);
    else {
      // ASCII: the item's glyph in its colour, as the map shows it.
      const item = registry.table<{ id: string; glyph?: string }>('items').byId(stock.item);
      const material = stock.material === undefined ? undefined : registry.table<{ id: string; color?: string }>('materials').byId(stock.material);
      s.put(col, row, s.glyphs.index(item?.glyph ?? '?'), s.color(material?.color ?? 'text'), s.theme.panelBg);
    }
    label(s, col + 2, row, stock.word, { fg: s.theme.text, bg: s.theme.panelBg, keys: false });
    label(s, col + 2 + wordCols + 1, row, String(stock.n).padStart(valueCols), { fg: s.theme.value, bg: s.theme.panelBg, keys: false });
  });
}

/**
 * C as a fortress short of things would see it: the counts are set for the picture (food for 3 days,
 * drink for 8, 6 logs, no cloth), since played-halls is well stocked.
 */
function short(list: readonly Stock[]): Stock[] {
  const set: Record<string, Partial<Stock>> = {
    food: { n: 10, days: 3, tone: 'out' },
    drink: { n: 26, days: 8, tone: 'low' },
    wood: { n: 6, tone: 'low' },
    cloth: { n: 0, tone: 'out' },
  };
  return list.map((st) => ({ ...st, ...(set[st.key] ?? {}) }));
}

/** What the option draws, after the fortress screen has drawn. */
export function drawOption(option: Option, s: Surface, map: Rect, readers: ReaderSet, registry: Registry): void {
  if (option === 'now' || !readers.has('13')) return;
  const list = option === 'Clow' ? short(stocks(readers, registry)) : stocks(readers, registry);
  if (option === 'A') drawBar(s, registry, map, list, false);
  else if (option === 'C' || option === 'Clow') drawBar(s, registry, map, list, true);
  else drawBox(s, registry, map, list);
}
