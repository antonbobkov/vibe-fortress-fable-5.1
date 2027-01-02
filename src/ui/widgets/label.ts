/**
 * `Label` (24 § Concepts › Widget): one line of text, clipped to its width. A label may carry
 * accelerators written `[k]`: the bracketed key is drawn in `text_key` (23 § Text cells: "yellow
 * for shortcuts"), the rest in the label's color, and each key drawn whole is a `keycap` mark
 * (24 § Graphical interface › Marks).
 */

import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { KeyContext } from '../keymap';
import type { Surface } from '../surface';

export interface LabelOptions {
  readonly fg?: Rgb;
  readonly bg?: Rgb;
  readonly width?: number;
  /** Color the `[k]` accelerators; on by default. */
  readonly keys?: boolean;
  /**
   * Whether the `[k]` keys are named as the live keymap binds them (the surface's
   * {@link Surface.keyNames}): `false` never (a `[x]` button), `true` or the contexts to read them
   * in always, and by default whenever the keys are coloured.
   */
  readonly relabel?: boolean | readonly KeyContext[];
  /**
   * With `keys: false`, still draw the `[k]` keys the text shows whole as key caps in graphics mode
   * (a hint, a log line, a notification card): the words keep their colour, and glyph mode is as
   * with `keys: false` alone.
   */
  readonly caps?: boolean;
}

/**
 * A key name longer than six characters as the keymap writes one: `Ctrl+` and `Shift+` before a named
 * key or one character (`Shift+F1`, `PageDown`, `Ctrl+Shift+Backspace`, the longest a binding can be).
 */
const LONG_KEY = /^(?:Ctrl\+)?(?:Shift\+)?(?:F(?:[1-9]|1[0-2])|Esc|Enter|Space|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|[^\s+])$/u;

/**
 * Whether the text between a `[` and its `]` is a key: at most six characters of anything (`[d]`,
 * `[S-m]`, `[Esc]`, `[Ctrl+→]`), or a longer key name as the keymap writes one ({@link LONG_KEY}), so
 * every key a caption names is a key whatever it is bound to now.
 */
export function isKeyText(inner: string): boolean {
  return Array.from(inner).length <= 6 || LONG_KEY.test(inner);
}

/** A menu path as hints write one: a key, then the menu's entries (`[b > Workshops]`, `[b > Furniture > Statue]`). */
const MENU_PATH = /\[([^\s[\]]{1,6}) > ([^[\]]+)\]/gu;

/**
 * The text as graphics mode draws it: a menu path's key closed on its own, so it is a key cap, and
 * its entries words after it (`[b] > Workshops`), cell for cell as long as the text as written.
 * Glyph mode draws the text as written.
 */
export function graphicsKeyText(s: Surface, text: string): string {
  return s.mode === 'graphics' && text.includes(' > ') ? text.replace(MENU_PATH, '[$1] > $2') : text;
}

/** What a line is never broken at: the wrapping reads it as a letter, and it is drawn as a blank. */
export const HOLD = '\u00a0';

/** Two keys pressed one after the other (`[m] [1]`): the second alone, at the start of a line, would be read as a key of the open panel. */
const KEY_PAIR = /(\[[^\s[\]]{1,6}\]) (?=\[[^\s[\]]{1,6}\])/gu;
const HELD = /\[[^\s[\]]{1,6}\u00a0>\u00a0[^[\]]+\]|\]\u00a0(?=\[)/gu;

/**
 * The words of a text to be wrapped: a menu path (`[b > Furniture]`) is one, for its key is read, and drawn, only whole; so are
 * the keys of a {@link KEY_PAIR}, and words joined by {@link HOLD}.
 */
export function wordsOf(text: string): string[] {
  const paths = text.includes(' > ') ? text.replace(MENU_PATH, (path) => path.replaceAll(' ', HOLD)) : text;
  return (paths.includes('] [') ? paths.replace(KEY_PAIR, `$1${HOLD}`) : paths).split(' ');
}

/** A wrapped line with the blanks of its menu paths and pairs of keys given back ({@link wordsOf}); a caller's own {@link HOLD} stays, and is drawn as a blank. */
export const unheld = (line: string): string => (line.includes(HOLD) ? line.replace(HELD, (part) => part.replaceAll(HOLD, ' ')) : line);

/** The key that leaves a panel, as a text names it. */
const ESC_KEY = 'Esc';

/**
 * A text that names another panel's letter, shown in a panel that binds the letter itself (`own`): "Labors [l]" in Jobs, where `l`
 * turns the labor filter, is "Labors [Esc] [l]" there. A key that follows another ("[z] [o]") is meant in the panel the first one opens (24 § Key bindings: the open panel's own letters come first).
 */
export function elsewhere(text: string, own: string): string {
  return text.replace(/(?<!\] (?:then )?)\[([a-z])\]/g, (key, letter: string) => (own.includes(letter) ? `[${ESC_KEY}] ${key}` : key));
}

/** The text of a label with its `[k]` keys named as the live keymap binds them. */
function named(s: Surface, text: string, options: LabelOptions): string {
  const relabel = options.relabel;
  if (relabel !== false && s.keyNames !== null && (options.keys !== false || relabel !== undefined)) return s.keyNames(text, relabel === true || relabel === undefined ? undefined : relabel);
  return text;
}

/** A `[k]` key of a text: the characters of its `[` and its `]`. */
interface KeySpan {
  readonly from: number;
  readonly close: number;
}

/**
 * Where a text's `[k]` keys are, in characters ({@link isKeyText}), as `label` draws them whole: a
 * key's `]` is the first after its `[`, and the bracket keys are written `[[]` (the key `[`) and
 * `[]]` (the key `]`).
 */
export function keySpans(chars: readonly string[]): KeySpan[] {
  const out: KeySpan[] = [];
  for (let k = 0; k < chars.length; k += 1) {
    if (chars[k] !== '[') continue;
    const close = chars[k + 1] === ']' && chars[k + 2] === ']' ? k + 2 : chars.indexOf(']', k + 1);
    const inner = chars.slice(k + 1, close).join('');
    // A `[` inside is a later key's (`[x [y]` is the key `y`), but for the key `[` itself.
    if (close < 0 || (inner.includes('[') && inner !== '[') || !isKeyText(inner)) continue;
    out.push({ from: k, close });
    k = close;
  }
  return out;
}

/**
 * Graphics mode: a `keycap` mark over each `[k]` key ({@link keySpans}) that a text drawn at
 * `(col, row)` shows whole in its first `width` cells, its cells' colours as they were written.
 * Glyph mode records nothing, so its cells and marks are what they were.
 */
export function markKeyCaps(s: Surface, col: number, row: number, text: string, width = Infinity): void {
  if (s.mode !== 'graphics') return;
  for (const span of keySpans(Array.from(graphicsKeyText(s, text)))) {
    if (span.close >= width) break;
    s.mark({ kind: 'keycap', rect: { col: col + span.from, row, cols: span.close - span.from + 1, rows: 1 } });
  }
}

/** Draw a label; returns the cells written. */
export function label(s: Surface, col: number, row: number, text: string, options: LabelOptions = {}): number {
  text = graphicsKeyText(s, named(s, text, options));
  const fg = options.fg ?? s.theme.text;
  const bg = options.bg ?? s.theme.black;
  const width = options.width ?? Infinity;
  const chars = Array.from(text);
  const cut = chars.length > width && width > 0;
  if (chars.length > width && width > 0) {
    const cleanText = text.replace(/^[▶\s]+/, '').replace(/\s+$/, '');
    s.tooltip({ col, row, cols: width, rows: 1 }, cleanText.length > 0 ? cleanText : text);
  }
  // 24 § Rules: text that does not fit ends with `»` and has a tooltip with the whole text.
  if (options.keys === false) {
    const written = s.text(col, row, cut ? `${chars.slice(0, width - 1).join('')}»` : text, fg, bg, width);
    if (options.caps === true) markKeyCaps(s, col, row, text, cut ? width - 1 : width);
    return written;
  }
  const shown = cut ? width - 1 : width;
  // The keys drawn whole are key caps, a bracket key's too (`[[]`, `[]]`): the mark is a cap's.
  const caps = keySpans(chars);
  // A key is drawn in the key colour over every cell of its span, the bracket keys' three too.
  let cap = 0;
  let written = 0;
  for (let k = 0; k < chars.length && written < shown; k += 1) {
    const ch = chars[k] as string;
    while (cap < caps.length && (caps[cap] as KeySpan).close < k) cap += 1;
    const span = caps[cap];
    const color = span !== undefined && span.from <= k ? s.theme.key : fg;
    s.put(col + written, row, s.glyphs.index(ch), color, bg);
    written += 1;
    if (span !== undefined && span.close === k) s.mark({ kind: 'keycap', rect: { col: col + span.from, row, cols: k - span.from + 1, rows: 1 } });
  }
  if (cut) {
    s.put(col + written, row, s.glyphs.index('»'), fg, bg);
    written += 1;
  }
  return written;
}

/** The cells a text takes when `label` draws it, its `[k]` keys named as the live keymap binds them. */
export function drawnCols(s: Surface, text: string, options: LabelOptions = {}): number {
  return Array.from(named(s, text, options)).length;
}

/** One `[k]` key of a caption: the key as written, and the cells its bracketed name takes as drawn. */
export interface KeyCell {
  readonly key: string;
  readonly from: number;
  readonly cols: number;
}

/** Where the `[k]` keys of a text start and end, in characters. */
function bracketed(chars: readonly string[]): { readonly from: number; readonly close: number }[] {
  const out: { from: number; close: number }[] = [];
  for (let k = 0; k < chars.length; k += 1) {
    if (chars[k] !== '[') continue;
    // The bracket keys: `[[]` is the key `[`, `[]]` the key `]`.
    const close = chars[k + 1] === ']' && chars[k + 2] === ']' ? k + 2 : chars.indexOf(']', k);
    const inner = chars.slice(k + 1, close).join('');
    if (close <= k || close - k > 20 || (inner !== '[' && /[\s[]/.test(inner))) continue;
    out.push({ from: k, close });
    k = close;
  }
  return out;
}

/**
 * The `[k]` keys of a caption as `label` draws it, with the key each was written with: a key the
 * keymap has rebound takes the cells of its new name, and the keys after it move with it. A click
 * region over a key is measured here, not on the text as written.
 */
export function keyCells(s: Surface, text: string, options: LabelOptions = {}): KeyCell[] {
  const written = Array.from(text);
  const drawn = Array.from(named(s, text, options));
  const was = bracketed(written);
  const now = bracketed(drawn);
  if (was.length !== now.length) return [];
  // Text that does not fit ends with `»`: a key past the cut, or cut through, is not drawn whole.
  const room = options.width !== undefined && options.width > 0 && drawn.length > options.width ? options.width - 1 : Infinity;
  return now
    .map((cell, i) => ({ key: written.slice((was[i] as { from: number }).from + 1, (was[i] as { close: number }).close).join(''), from: cell.from, cols: cell.close - cell.from + 1 }))
    .filter((cell) => cell.from + cell.cols <= room);
}

/** A key cap as drawn: its key, its cells and the words between it and the cap before it (the words before the first). */
export interface DrawnCap { readonly key: string; readonly rect: Rect; readonly before: string }

/** The key caps over an area in reading order; none in glyph mode, which draws none. */
export function capsIn(s: Surface, area: Rect): DrawnCap[] {
  const out: DrawnCap[] = [];
  let words = '';
  const read = (from: number, to: number, row: number): string => {
    let text = '';
    for (let c = from; c < to; c += 1) text += s.glyphs.char(s.cells.get(c, row).glyph);
    return text;
  };
  for (let row = area.row; row < area.row + area.rows; row += 1) {
    const caps = s.marks.filter((m) => m.kind === 'keycap' && m.rect.row === row && m.rect.col >= area.col && m.rect.col < area.col + area.cols)
      .map((m) => m.rect).sort((a, b) => a.col - b.col);
    let at = area.col;
    for (const rect of caps) {
      if (rect.col < at) continue;
      words += read(at, rect.col, row);
      out.push({ key: read(rect.col + 1, rect.col + rect.cols - 1, row), rect, before: words.replace(/[\s│]+/g, ' ') });
      words = '';
      at = rect.col + rect.cols;
    }
    words += `${read(at, area.col + area.cols, row)} `;
  }
  return out;
}

/**
 * What one `[k] words` piece of a caption does on a click: `null` for a piece that does nothing now,
 * or, for a key of two keys (`[←→] pick`, `[+/-]`), a pair: the cells of the key left of its middle
 * do the first, the rest of the piece the second.
 */
export type CaptionRun = null | (() => void) | readonly [() => void, () => void];

/**
 * Draw a caption of `[k] words` pieces (`[S-t] train  [x] disband`) and make each piece clickable at
 * the cells it is drawn in: a piece starts at its `[` and ends before the blanks that precede the
 * next one, measured on the text as drawn, so a rebound key with a longer or shorter name moves the
 * pieces after it and their click regions with it. `runs[i]` is what the i-th piece does, or `null`
 * for a piece that does nothing now. Returns the cells written.
 */
export function captionButtons(
  s: Surface,
  col: number,
  row: number,
  text: string,
  runs: readonly CaptionRun[],
  options: LabelOptions = {},
): number {
  const written = label(s, col, row, text, options);
  captionHits(s, col, row, text, runs, options, written);
  return written;
}

/**
 * The click regions of {@link captionButtons} over a caption already drawn at `(col, row)` in its
 * first `written` cells (all of them when not given): a row whose text was written some other way
 * (the status row) takes its keys' clicks here.
 */
export function captionHits(
  s: Surface,
  col: number,
  row: number,
  text: string,
  runs: readonly CaptionRun[],
  options: LabelOptions = {},
  written = Infinity,
): void {
  const chars = Array.from(named(s, text, options));
  const cells = keyCells(s, text, options);
  cells.forEach((cell, i) => {
    const run = runs[i];
    if (run === undefined || run === null) return;
    let end = Math.min(written, chars.length, cells[i + 1]?.from ?? chars.length);
    while (end > cell.from + 1 && /\s/.test(chars[end - 1] as string)) end -= 1;
    if (end <= cell.from) return;
    if (typeof run === 'function') {
      s.hit({ col: col + cell.from, row, cols: end - cell.from, rows: 1 }, run);
      return;
    }
    const middle = Math.min(end, cell.from + Math.floor(cell.cols / 2));
    s.hit({ col: col + cell.from, row, cols: middle - cell.from, rows: 1 }, run[0]);
    if (end > middle) s.hit({ col: col + middle, row, cols: end - middle, rows: 1 }, run[1]);
  });
}

/**
 * Draw what a text or number field shows with its captions as written: the field reads its keys as
 * they are (`ui-keymap-and-screens.md` § Fixed keys), so a rebinding must not rename them.
 */
export function asWritten(s: Surface, draw: () => void): void {
  const names = s.keyNames;
  s.keyNames = null;
  try {
    draw();
  } finally {
    s.keyNames = names;
  }
}

/** Texts already wrapped, by width, indent and text: an open panel wraps the same lines every frame. Emptied when full. */
const wrapped = new Map<string, readonly string[]>();
const WRAPPED_KEPT = 4096;

/**
 * `text` in lines of at most `width` cells, never cutting a word that fits: each line after the
 * first starts `indent` cells in (a hanging indent under the description). A word longer than a line
 * is cut at the line's end.
 */
export function wrapHang(text: string, width: number, indent: number): string[] {
  if (width < 2) return [text];
  const key = `${width}|${indent}|${text}`;
  let lines = wrapped.get(key);
  if (lines === undefined) {
    if (wrapped.size >= WRAPPED_KEPT) wrapped.clear();
    wrapped.set(key, lines = wrapNow(text, width, indent));
  }
  return lines.slice();
}

function wrapNow(text: string, width: number, indent: number): string[] {
  const hang = ' '.repeat(Math.max(0, Math.min(indent, Math.floor(width / 2))));
  const length = (t: string): number => Array.from(t).length;
  const lines: string[] = [];
  let line = '';
  let fresh = true;
  for (const word of wordsOf(text)) {
    if (fresh) { line = (lines.length === 0 ? '' : hang) + word; fresh = false; } else if (length(line) + 1 + length(word) <= width) line += ` ${word}`;
    else { lines.push(line); line = hang + word; }
    while (length(line) > width) {
      const chars = Array.from(line);
      lines.push(chars.slice(0, width).join(''));
      line = hang + chars.slice(width).join('');
    }
  }
  lines.push(line);
  return lines.map(unheld);
}

/**
 * A name with a fact in brackets at its end ("granite mechanism (common)") in at most `room` cells:
 * the name is cut with `»` and the bracketed fact kept whole when the whole does not fit.
 */
export function cutKeepingBrackets(text: string, room: number): string {
  const chars = Array.from(text);
  if (chars.length <= room) return text;
  const open = text.endsWith(')') ? Array.from(text.slice(0, text.lastIndexOf(' ('))).length : -1;
  const tail = chars.length - open;
  return open > 0 && room - tail >= 2 ? `${chars.slice(0, room - tail - 1).join('')}»${chars.slice(open).join('')}` : cutText(text, room);
}

/** A name in at most `room` cells: whole when it fits, else cut with `»` as its last cell. */
export function cutText(text: string, room: number): string {
  const chars = Array.from(text);
  if (chars.length <= room) return text;
  return room <= 0 ? '' : `${chars.slice(0, room - 1).join('')}»`;
}

/**
 * Draw a line that says something over as many rows as it needs, at most `maxRows` (24 § Rules: a
 * line in a panel does not cut the fact it gives; it wraps under itself). Each row after the first
 * starts `indent` cells in. A text longer than `maxRows` rows ends its last row with `»` and keeps the
 * whole as its tooltip. Returns the rows used.
 */
export function wrapLabel(s: Surface, col: number, row: number, text: string, options: LabelOptions & { readonly width: number; readonly indent?: number; readonly maxRows?: number }): number {
  const lines = wrapHang(text, options.width, options.indent ?? 0);
  const rows = Math.max(1, Math.min(lines.length, options.maxRows ?? Infinity));
  const shown = lines.slice(0, rows);
  if (lines.length > rows) shown[rows - 1] = `${shown[rows - 1] as string} ${lines.slice(rows).map((line) => line.trim()).join(' ')}`;
  shown.forEach((line, k) => label(s, col, row + k, line, options));
  if (lines.length > rows) s.tooltip({ col, row, cols: options.width, rows }, text);
  return rows;
}

/** A label padded with blanks to exactly `width` cells (so a row is fully repainted). */
export function labelRow(s: Surface, col: number, row: number, width: number, text: string, options: LabelOptions = {}): void {
  const bg = options.bg ?? s.theme.black;
  s.fill({ col, row, cols: width, rows: 1 }, bg);
  label(s, col, row, text, { ...options, width });
}

/** A box's lines in `rows` rows of a box `cols` wide: the rest joined onto the last, cut with `»` where it does not fit. */
function cutRows(lines: readonly string[], rows: number, cols: number): string[] {
  const shown = lines.slice(0, rows);
  if (lines.length > rows) {
    const rest = Array.from(lines.slice(rows - 1).join(' '));
    shown[rows - 1] = rest.length > cols - 2 ? `${rest.slice(0, cols - 3).join('')}»` : rest.join('');
  }
  return shown;
}

/** Whether two cell rects share a cell. */
function overlaps(a: { col: number; row: number; cols: number; rows: number }, b: { col: number; row: number; cols: number; rows: number }): boolean {
  return a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
}

/** Where a tooltip box of an open panel's cell stands: beside the panel, in the rows from `top` (24 § Rules, Hover). */
export interface TooltipPanel {
  /** The open panel (the sidebar). */
  readonly rect: { readonly col: number; readonly row: number; readonly cols: number; readonly rows: number };
  /** The first row a box beside it may take: the map view's first row under the stock bar. */
  readonly top: number;
}

/**
 * Draw a tooltip overlay if the pointer hovers over a truncated cell (24 § Input model): a box
 * `[…]` with the whole text, one row when it fits the window's width, otherwise wrapped over as
 * many rows as it needs and at most `maxRows` (the map view's height on the fortress screen),
 * above the hovered cell when there is room and below it otherwise. The box lies above row `floor`
 * (the fortress screen's map bottom, so a box over the status row or the key bar stands above the
 * bars). A box for a cell of the open panel (`panel`) stands beside the panel instead, against its
 * left edge over the map, from the hovered row down (from `panel.top` at the highest, so a box of the
 * panel's title row, its close button's, stands below-left of it), wrapped to the cells left of the
 * panel: it never covers a control of the panel (with no cells left of the panel, as above). Any other box that would meet
 * the open panel keeps to the cells left of it, wrapped to them. Graphics mode writes no brackets: the box is a
 * `tooltip` mark, a framed panel.
 */
export function drawTooltip(s: Surface, pointer: { col: number; row: number } | null, maxRows = s.rows, floor = s.rows, panel: TooltipPanel | null = null): void {
  if (pointer === null) return;
  const tip = s.tooltipAt(pointer.col, pointer.row);
  if (tip === null || tip.box === false || s.cols < 3) return;
  const t = s.theme;
  const length = (text: string): number => Array.from(text).length;
  const end = Math.max(0, Math.min(s.rows, floor));
  const p = panel?.rect;
  const inPanel = p !== undefined && pointer.col >= p.col && pointer.row >= p.row && pointer.col < p.col + p.cols && pointer.row < p.row + p.rows;
  let box: { col: number; row: number; cols: number; rows: number };
  let shown: string[];
  if (inPanel && p !== undefined && panel !== null && p.col >= 3) {
    // Beside the panel: as wide as the text, at most the cells left of it, from the hovered row down.
    const room = p.col;
    const lines = length(tip.text) + 2 <= room ? [tip.text] : wrapHang(tip.text, room - 2, 0);
    const top = Math.max(0, Math.min(panel.top, end - 1));
    const rows = Math.max(1, Math.min(lines.length, maxRows, end - top));
    shown = cutRows(lines, rows, room);
    const width = Math.min(room, Math.max(...shown.map(length)) + 2);
    const row = Math.max(top, Math.min(pointer.row, end - rows));
    box = { col: p.col - width, row, cols: width, rows };
  } else {
    const lay = (room: number): { box: { col: number; row: number; cols: number; rows: number }; shown: string[] } | null => {
      const lines = length(tip.text) + 2 <= room ? [tip.text] : wrapHang(tip.text, room - 2, 0);
      const above = Math.min(pointer.row, end);
      const below = Math.max(0, end - pointer.row - 1);
      let rows = Math.min(lines.length, Math.max(1, maxRows));
      let boxRow: number;
      if (rows <= above) boxRow = above - rows;
      else if (rows <= below) boxRow = pointer.row + 1;
      else {
        // Neither side holds it: the side with more room, its last row cut with `»`.
        rows = Math.max(above, below);
        boxRow = above >= below ? 0 : pointer.row + 1;
      }
      if (rows <= 0) return null;
      const cut = cutRows(lines, rows, room);
      const width = Math.min(room, Math.max(...cut.map(length)) + 2);
      const boxCol = Math.max(0, Math.min(room - width, tip.rect.col));
      return { box: { col: boxCol, row: boxRow, cols: width, rows }, shown: cut };
    };
    let laid = lay(s.cols);
    // A box that would meet the open panel keeps to the columns left of it, wrapped to them: it never
    // covers a control of the panel (the key bar's box, whose rows the sidebar shares in glyph mode).
    if (laid !== null && p !== undefined && p.col >= 3 && overlaps(laid.box, p)) laid = lay(p.col);
    if (laid === null) return;
    box = laid.box;
    shown = laid.shown;
  }
  const { col: boxCol, row: boxRow, cols: width, rows } = box;
  const graphics = s.mode === 'graphics';
  s.fill(box, t.panelBg);
  s.mark({ kind: graphics ? 'tooltip' : 'cover', rect: box });
  if (!graphics) s.put(boxCol, boxRow, s.glyphs.index('['), t.border, t.panelBg);
  shown.forEach((line, k) => {
    s.text(boxCol + 1, boxRow + k, line, t.value, t.panelBg, width - 2);
    markKeyCaps(s, boxCol + 1, boxRow + k, line, width - 2);
  });
  if (!graphics) s.put(boxCol + width - 1, boxRow + rows - 1, s.glyphs.index(']'), t.border, t.panelBg);
}
