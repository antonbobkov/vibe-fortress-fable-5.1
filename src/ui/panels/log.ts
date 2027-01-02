/**
 * The log panel and the log strip.
 *
 * 24 § Announcements and the log: "The log panel lists everything with filters by severity and
 * category …, newest first, and jumps to the focus on click"; `ui-screens/fortress-screen.md`:
 * "The log strip shows the last three announcements; danger lines are prefixed `!!`, alerts `!`".
 * The combat tab belongs to 16 (M6).
 */

import { dayOfSeasonOf, seasonOf, yearOf } from '@core/calendar';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import { combatOnly, lineText, type LogLine, type Severity } from '../announcements';
import type { Strings } from '../strings';
import type { Surface, Theme } from '../surface';
import { captionButtons, label, markKeyCaps, type ListState } from '../widgets';
import { PanelFilter, drawPanelFilter } from './filter';
import { wrapHang, wrapText } from '../messages';
import type { KeyContext } from '../keymap';
import { cardGlyphColour, cardKind, markCard } from '../graphical/feed';
import { markNamePortraits, namePortraitText, type PortraitContext } from '../graphical/portraits';

/** The contexts a hint's keys are read in: the panel letters, the global and map keys, and the building panel's (`hint_gate`). */
export const HINT_KEY_CONTEXTS: readonly KeyContext[] = ['global', 'fortress_panel', 'map', 'building_panel'];

/** A log line's text, with a hint's keys named as the live keymap binds them. */
function shownText(s: Surface, line: LogLine, strings: Strings): string {
  const text = lineText(line, strings);
  return line.category === 'hint' && s.keyNames !== null ? s.keyNames(text, HINT_KEY_CONTEXTS) : text;
}

/**
 * A log line's text as drawn: in graphics mode, given `portraits`, with a portrait's cell before each
 * creature it names by name (the immigrants' newcomers), else as shown; and those creatures.
 */
function drawnLine(s: Surface, line: LogLine, strings: Strings, portraits: PortraitContext | undefined): { text: string; ids: EntityId[] } {
  const text = shownText(s, line, strings);
  return s.mode === 'graphics' && portraits !== undefined ? namePortraitText(text, line.named, portraits) : { text, ids: [] };
}

/** The creatures a log line may name, and what a click on a name does. */
export interface LogCreatures {
  readonly names: readonly { readonly id: EntityId; readonly name: string }[];
  readonly open: (id: EntityId) => void;
  /** The name of the creature or item a line names whose view `[v]` opens, or null when it is gone (T-679). */
  readonly subject?: (line: LogLine) => string | null;
  /** Whether a line is about an idea a dwarf still has, which `Enter` opens (10 § Inspiration). */
  readonly idea?: (line: LogLine) => boolean;
  /** Whether a line offers a midwinter feast that may still be answered, which `Enter` opens. */
  readonly feast?: (line: LogLine) => boolean;
  /** Whether a line is the offer of raiders shut in that still stands, which `Enter` answers in the Threats panel (18 § Party AI, Shut in). */
  readonly raiders?: (line: LogLine) => boolean;
  /** Whether a line is the return of a party whose tale the hall keeps, which `Enter` opens (27 § The tale). */
  readonly tale?: (line: LogLine) => boolean;
  /** What the foot's `[Enter]` and `[v]` do with the chosen line: their clicks. */
  readonly goTo?: (line: LogLine) => void;
  readonly view?: (line: LogLine) => void;
}

/** `0` all but the combat notes, `1` alerts and danger, `2` combat. */
export type LogFilter = 0 | 1 | 2;

export function colorOf(theme: Theme, severity: Severity): Rgb {
  return severity === 'danger' ? theme.danger : severity === 'alert' ? theme.alert : theme.note;
}

export function filterLines(lines: readonly LogLine[], filter: LogFilter): LogLine[] {
  // The blows and kills are the Combat tab's alone (16 § Combat log).
  if (filter === 0) return lines.filter((l) => !combatOnly(l));
  if (filter === 1) return lines.filter((l) => l.severity !== 'note');
  return lines.filter((l) => l.category === 'combat');
}

/** The lines of a tab whose text as the panel shows it contains `text`, ignoring case (panels.md § Log: the filter field). */
export function matchLines(s: Surface, lines: readonly LogLine[], filter: LogFilter, text: string, strings: Strings): LogLine[] {
  const tab = filterLines(lines, filter);
  if (text === '') return tab;
  const needle = text.toLowerCase();
  return tab.filter((line) => shownText(s, line, strings).toLowerCase().includes(needle));
}

/** A log row's date: "Sp 8", with the year ("Y2 Sp 8") for a line of an earlier year than `now`. */
export function logDate(strings: Strings, tick: number, now: number): string {
  const season = strings.get(`ui.log.season.${seasonOf(tick)}`);
  const day = dayOfSeasonOf(tick);
  return yearOf(tick) === yearOf(now) ? strings.get('ui.log.date', { season, day }) : strings.get('ui.log.date_year', { year: yearOf(tick), season, day });
}

/**
 * The log panel's place in its list, counted in entries (newest first), not in rows: an entry wraps
 * over as many rows as its text needs, and `↑` `↓` `PageUp` `PageDown` move by entries.
 */
export class LogView implements ListState {
  /** The selected entry. */
  selected = 0;
  /** The first entry drawn. */
  scroll = 0;
  /** The selected line, so that lines arriving above it do not move the selection off it. */
  line: LogLine | null = null;
  /** The entries the last draw showed whole; a page is this less one. */
  visible = 1;
  /** Whether the player has chosen an entry: until then nothing is inverted and the newest is the selected one. */
  chosen = false;
  /** The `/filter` field under the tabs: only the entries containing its text are listed. */
  readonly filter = new PanelFilter();

  /** Move the selection by `delta` entries; the draw clamps it to the entries that exist. The first `↑` or `↓` marks the selected entry. */
  move(delta: number): void {
    const first = !this.chosen;
    this.chosen = true;
    if (first && Math.abs(delta) === 1) return;
    this.selected = Math.max(0, this.selected + delta);
    this.line = null;
  }

  /** `PageDown` / `PageUp`: a page of entries less one, so the last one stays in view. */
  page(direction: 1 | -1): void {
    this.move(direction * Math.max(1, this.visible - 1));
  }

  /** Back to the newest entry (another tab, or another filter text). */
  reset(): void {
    this.selected = 0;
    this.scroll = 0;
    this.line = null;
    this.chosen = false;
  }
}

/** One entry as the panel lays it out: its text's rows, and how many of them the panel holds. */
interface PlacedEntry {
  readonly index: number;
  readonly date: string;
  readonly parts: readonly string[];
  readonly rows: number;
}

interface LogLayout {
  readonly dateCols: number;
  readonly textCols: number;
  readonly entries: readonly PlacedEntry[];
}

/** The entries from `scroll` in `height` rows of `cols` cells: the date column, then the text wrapped under itself. */
function layoutLog(textOf: (line: LogLine) => string, shown: readonly LogLine[], dates: (index: number) => string, scroll: number, height: number, cols: number): LogLayout {
  const end = Math.min(shown.length, scroll + height);
  let widest = 0;
  for (let index = scroll; index < end; index += 1) widest = Math.max(widest, Array.from(dates(index)).length);
  const dateCols = Math.min(widest + 1, Math.max(0, cols - 1));
  const textCols = Math.max(1, cols - dateCols);
  const entries: PlacedEntry[] = [];
  let used = 0;
  for (let index = scroll; index < shown.length && used < height; index += 1) {
    const parts = wrapHang(textOf(shown[index] as LogLine), textCols, 0);
    const rows = Math.min(parts.length, height - used);
    // The log never cuts an entry: one the rows left cannot hold whole is left for the scroll, unless it is
    // the first drawn (an entry taller than the panel).
    if (rows < parts.length && entries.length > 0) break;
    entries.push({ index, date: dates(index), parts, rows });
    used += rows;
  }
  return { dateCols, textCols, entries };
}

const whole = (entry: PlacedEntry): boolean => entry.rows === entry.parts.length;

/**
 * The log panel: newest first, each entry wrapped under its own text with its date before it,
 * the chosen entry inverted over all its rows, and a scrollbar when the entries do not all fit.
 */
export function drawLogPanel(
  s: Surface,
  rect: Rect,
  lines: readonly LogLine[],
  filter: LogFilter,
  strings: Strings,
  now: number,
  /** A click on an entry with a place: `again` when it was already the chosen entry, which goes there (T-679). */
  onFocus: (line: LogLine, again: boolean) => void,
  view: LogView = new LogView(),
  /** The creatures a line may name, and what a click on a name does (24 § Inspection: inspect that creature). */
  creatures?: LogCreatures,
  /** Graphics mode: what the portraits of the creatures a line names are read with; none, no portraits. */
  portraits?: PortraitContext,
  /** A click on a tab, `[1] All` … `[3] Combat`: what its key does. None, the tabs take no click. */
  onFilter?: (filter: LogFilter) => void,
): void {
  const tabs = [0, 1, 2].map((n) => (onFilter === undefined ? null : () => onFilter(n as LogFilter)));
  captionButtons(s, rect.col + 1, rect.row, strings.get('ui.log.filter'), tabs, { width: rect.cols - 2 });
  if (rect.rows > 1) drawPanelFilter(s, rect.col + 1, rect.row + 1, rect.cols - 2, view.filter, { strings });
  const shown = matchLines(s, lines, filter, view.filter.value, strings).reverse();
  if (shown.length === 0) {
    view.reset();
    const empty = view.filter.value === '' ? 'ui.log.empty' : 'ui.log.no_match';
    label(s, rect.col + 1, rect.row + 2, strings.get(empty), { fg: s.theme.dim, width: rect.cols - 2 });
    return;
  }
  // A selection below the newest entry stays on its line while newer lines arrive above it.
  if (view.line !== null && view.selected > 0) {
    const at = shown.indexOf(view.line);
    if (at >= 0) {
      view.scroll = Math.max(0, view.scroll + at - view.selected);
      view.selected = at;
    }
  }
  view.selected = Math.max(0, Math.min(shown.length - 1, view.selected));
  const footer = rect.rows >= 5 ? 1 : 0;
  const top = rect.row + 2;
  const height = rect.rows - 2 - footer;
  if (height <= 0) return;
  const dateOf = new Map<number, string>();
  const dates = (index: number): string => {
    let date = dateOf.get(index);
    if (date === undefined) {
      date = logDate(strings, (shown[index] as LogLine).tick, now);
      dateOf.set(index, date);
    }
    return date;
  };
  const textOf = (line: LogLine): string => drawnLine(s, line, strings, portraits).text;
  const place = (cols: number): LogLayout => {
    view.scroll = Math.max(0, Math.min(view.selected, view.scroll));
    let layout = layoutLog(textOf, shown, dates, view.scroll, height, cols);
    // Down until the selected entry is whole; an entry taller than the panel is shown from its top.
    while (view.scroll < view.selected && !layout.entries.some((e) => e.index === view.selected && whole(e))) {
      view.scroll += 1;
      layout = layoutLog(textOf, shown, dates, view.scroll, height, cols);
    }
    // Up while every entry from one earlier to the oldest still fits, so the end of the list fills the panel.
    while (view.scroll > 0) {
      const earlier = layoutLog(textOf, shown, dates, view.scroll - 1, height, cols);
      const last = earlier.entries[earlier.entries.length - 1];
      if (last === undefined || last.index !== shown.length - 1 || !whole(last)) break;
      view.scroll -= 1;
      layout = earlier;
    }
    return layout;
  };
  let layout = place(rect.cols - 2);
  const end = layout.entries[layout.entries.length - 1];
  const bar = view.scroll > 0 || end === undefined || end.index < shown.length - 1 || !whole(end);
  if (bar) layout = place(rect.cols - 3);
  const cols = rect.cols - 2 - (bar ? 1 : 0);
  view.visible = Math.max(1, layout.entries.filter(whole).length);
  view.line = shown[view.selected] ?? null;
  let row = top;
  for (const entry of layout.entries) {
    const line = shown[entry.index] as LogLine;
    const fg = colorOf(s.theme, line.severity);
    const cells = { col: rect.col + 1, row, cols, rows: entry.rows };
    s.fill(cells, s.theme.black);
    // Graphics mode: each entry a card in its kind's tone, its kind's icon in the blank cell before it;
    // the chosen entry on brass, its icon kept.
    if (s.mode === 'graphics') {
      const card = { col: rect.col, row, cols: cols + 1, rows: entry.rows };
      if (view.chosen && entry.index === view.selected) {
        s.mark({ kind: 'row', rect: card, selected: true, marked: false });
        const kind = cardKind(line);
        s.put(rect.col, row, s.glyphs.index(kind.glyph), cardGlyphColour(s, kind.tone), s.theme.black);
        s.mark({ kind: 'icon', rect: { col: rect.col, row, cols: 1, rows: 1 }, sprite: kind.icon });
      } else markCard(s, card, line);
    }
    label(s, rect.col + 1, row, entry.date, { fg: s.theme.dim, width: layout.dateCols, keys: false });
    const ids = portraits === undefined ? [] : drawnLine(s, line, strings, portraits).ids;
    const next = { at: 0 };
    for (let k = 0; k < entry.rows; k += 1) {
      // The last row of an entry the panel cannot hold whole ends with `»`.
      const text = k === entry.rows - 1 && !whole(entry) ? entry.parts.slice(k).join(' ') : entry.parts[k] as string;
      label(s, rect.col + 1 + layout.dateCols, row + k, text, { fg, width: layout.textCols, keys: false, caps: true });
      if (portraits !== undefined) markNamePortraits(s, portraits, rect.col + 1 + layout.dateCols, row + k, text, layout.textCols, ids, next);
    }
    // Such an entry's tooltip is the whole entry.
    if (!whole(entry)) s.tooltip(cells, shownText(s, line, strings));
    if (view.chosen && entry.index === view.selected) s.invert(cells);
    s.hit({ col: rect.col, row, cols: cols + 1, rows: entry.rows }, () => {
      const again = view.chosen && view.selected === entry.index;
      view.selected = entry.index;
      view.line = line;
      view.chosen = true;
      if (line.focus !== undefined) onFocus(line, again);
    });
    if (creatures !== undefined) {
      const col = rect.col + 1 + layout.dateCols;
      for (let k = 0; k < entry.rows; k += 1) {
        const text = k === entry.rows - 1 && !whole(entry) ? entry.parts.slice(k).join(' ') : entry.parts[k] as string;
        nameHits(s, col, row + k, layout.textCols, text, creatures);
        if (k + 1 < entry.rows) brokenNameHits(s, col, row + k, [entry.parts[k] as string, entry.parts[k + 1] as string], creatures);
      }
    }
    row += entry.rows;
  }
  if (bar) drawLogScrollbar(s, { col: rect.col + rect.cols - 2, row: top, cols: 1, rows: height }, view, shown.length);
  if (footer === 1) drawLogFooter(s, { col: rect.col + 1, row: rect.row + rect.rows - 1, cols: rect.cols - 2, rows: 1 }, view.line, strings, creatures);
}

/**
 * The action row for the selected entry (T-679): `[Enter] go there` when it has a place, `[v]` and the
 * name of the creature or item it names while that still exists, else that it has neither.
 */
function drawLogFooter(s: Surface, at: Rect, line: LogLine | null, strings: Strings, creatures?: LogCreatures): void {
  const name = line === null || creatures?.subject === undefined ? null : creatures.subject(line);
  const place = line?.focus !== undefined;
  const page = line === null ? null : creatures?.feast?.(line) === true ? 'ui.log.actions_feast' : creatures?.raiders?.(line) === true ? 'ui.log.actions_raiders' : creatures?.tale?.(line) === true ? 'ui.log.actions_tale' : line.goods === true ? 'ui.log.actions_goods' : null;
  const text = page !== null ? strings.get(page)
    : place && name !== null ? strings.get(line !== null && creatures?.idea?.(line) === true ? 'ui.log.actions_idea' : 'ui.log.actions_view', { name })
    : place ? strings.get('ui.log.actions')
    : name !== null ? strings.get('ui.log.view_only', { name })
    : strings.get('ui.log.nowhere');
  const go = line === null || creatures?.goTo === undefined ? null : () => creatures.goTo?.(line);
  const view = line === null || creatures?.view === undefined ? null : () => creatures.view?.(line);
  const live = place || name !== null || page !== null;
  captionButtons(s, at.col, at.row, text, page !== null || place ? [go, view] : [view], { width: at.cols, ...(live ? {} : { fg: s.theme.dim }) });
}

/** A click on a creature's name in a log row inspects it; a longer name wins over a shorter one inside it. */
function nameHits(s: Surface, col: number, row: number, width: number, text: string, creatures: LogCreatures): void {
  const byLength = creatures.names.slice().sort((a, b) => a.name.length - b.name.length);
  for (const { id, name } of byLength) {
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + name.length)) {
      const from = Array.from(text.slice(0, at)).length;
      const cols = Math.min(Array.from(name).length, width - from);
      if (cols > 0) s.hit({ col: col + from, row, cols, rows: 1 }, () => creatures.open(id));
    }
  }
}

/** A name the wrap breaks, "Helga" at the end of a row and "Boarroot" on the next: a click on either part inspects it too. */
function brokenNameHits(s: Surface, col: number, row: number, [above, below]: readonly [string, string], creatures: LogCreatures): void {
  const end = above.trimEnd();
  const start = below.trimStart();
  for (const { id, name } of creatures.names) {
    for (let at = name.indexOf(' '); at >= 0; at = name.indexOf(' ', at + 1)) {
      const first = name.slice(0, at);
      const rest = name.slice(at + 1);
      if (!(end === first || end.endsWith(` ${first}`)) || !start.startsWith(rest)) continue;
      const long = (text: string): number => Array.from(text).length;
      s.hit({ col: col + long(end) - long(first), row, cols: long(first), rows: 1 }, () => creatures.open(id));
      s.hit({ col: col + long(below) - long(start), row: row + 1, cols: long(rest), rows: 1 }, () => creatures.open(id));
    }
  }
}

/** The scrollbar of the log panel, over entries: a press or a drag on the track scrolls to that place. */
function drawLogScrollbar(s: Surface, track: Rect, view: LogView, count: number): void {
  const last = Math.max(1, count - 1);
  const thumbRow = Math.round((view.scroll * (track.rows - 1)) / last);
  const jump = (r: number): void => {
    const at = Math.max(0, Math.min(track.rows - 1, r));
    view.scroll = Math.round((at * last) / Math.max(1, track.rows - 1));
    view.selected = Math.max(view.scroll, Math.min(view.scroll + view.visible - 1, view.selected));
    view.line = null;
  };
  for (let r = 0; r < track.rows; r += 1) {
    s.put(track.col, track.row + r, s.glyphs.index(r === thumbRow ? '█' : '│'), s.theme.border, s.theme.black);
    s.hit({ col: track.col, row: track.row + r, cols: 1, rows: 1 }, () => jump(r));
  }
  s.scrollbar(track, (row) => jump(row - track.row));
  if (s.mode === 'graphics') s.mark({ kind: 'scrollbar', rect: track, at: view.scroll, of: Math.max(count, view.scroll + track.rows) });
}

/**
 * The rows each of the strip's lines takes, oldest first, given those it `needs` to be whole
 * (`ui-screens/fortress-screen.md`): filled from the newest line back, a line over as many as the newer ones leave.
 * A plain note wraps only over an older note's row, never over that of an alert, a danger line or a hint. The danger
 * line the strip holds (`pin`, -1 for none) keeps its rows from every newer line but an alert's one. 0: not drawn.
 */
export function stripRows(shown: readonly LogLine[], needs: readonly number[], pin: number, rows: number): number[] {
  const loud = shown.map((line) => line.severity !== 'note');
  const count = (from: number, to: number): number => loud.slice(from, to).filter(Boolean).length;
  const need = (k: number): number => needs[k] as number;
  const held = pin < 0 ? 0 : Math.max(1, Math.min(need(pin), rows - count(pin + 1, shown.length)));
  const out = shown.map(() => 0);
  let left = rows;
  for (let k = shown.length - 1; k >= 0 && left > 0; k -= 1) {
    const room = left - (k > pin && pin >= 0 ? held + (loud[k] === true ? 0 : count(pin + 1, k)) : 0);
    if (room <= 0) continue;
    let span = Math.min(need(k), room);
    if (loud[k] !== true && shown[k]?.category !== 'hint') {
      // What the older lines take, down to the last that a note gives way to.
      const last = shown.findIndex((line, j) => j < k && (loud[j] === true || line.category === 'hint'));
      let older = 0;
      for (let j = last; j >= 0 && j < k; j += 1) older += loud[j] === true || shown[j]?.category === 'hint' ? need(j) : 1;
      span = Math.min(span, Math.max(1, left - older));
    }
    out[k] = span;
    left -= span;
  }
  return out;
}

/**
 * The strip: the last `rect.rows` lines but the combat notes, newest at the bottom, a line that does not fit one row
 * wrapped over those {@link stripRows} gives it, the last cut with `»`; a pinned danger line stays until any key;
 * `flash` draws the strip on the panel background for the alert's second. In graphics mode each line is a card over
 * its rows, with its kind's icon in the strip's first cell, and a click on a card calls `onFocus` with its line when
 * the line has a focus (24 § Graphical interface › The status bar, the log and notifications). Returns the pinned
 * line's rows. `words` has the words a line that stands has now, in place of those it was told with.
 */
export function drawLogStrip(s: Surface, rect: Rect, lines: readonly LogLine[], pinned: LogLine | null, flash: boolean, strings: Strings, onFocus?: (line: LogLine) => void, portraits?: PortraitContext, words?: ReadonlyMap<LogLine, string>): Rect | null {
  const bg = flash ? s.theme.panelBg : s.theme.black;
  s.fill(rect, bg);
  // The newest lines but the combat notes, which only the Combat tab lists (16 § Combat log).
  const tail: LogLine[] = [];
  for (let k = lines.length - 1; k >= 0 && tail.length < rect.rows; k -= 1) {
    const line = lines[k] as LogLine;
    if (!combatOnly(line)) tail.unshift(line);
  }
  const shown = pinned !== null && !tail.includes(pinned) ? [...tail.slice(1), pinned] : tail;
  const width = rect.cols - 2;
  const drawn = shown.map((line) => {
    const text = words?.get(line);
    return drawnLine(s, text === undefined ? line : { ...line, text }, strings, portraits);
  });
  const spans = stripRows(shown, drawn.map((d) => wrapText(d.text, width, rect.rows).length), pinned === null ? -1 : shown.indexOf(pinned), rect.rows);
  const rows: { text: string; color: Rgb; line: LogLine; ids: readonly EntityId[] }[] = [];
  shown.forEach((line, k) => {
    const span = spans[k] as number;
    const { text, ids } = drawn[k] as { text: string; ids: EntityId[] };
    if (span === 0) return;
    const color = line.category === 'hint' ? s.theme.value : colorOf(s.theme, line.severity);
    for (const part of span === 1 ? [text] : wrapText(text, width, span)) rows.push({ text: part, color, line, ids });
  });
  const offset = rect.rows - rows.length;
  rows.forEach((row, k) => {
    label(s, rect.col + 1, rect.row + offset + k, row.text, { fg: row.color, bg, width, keys: false });
  });
  const first = pinned === null ? -1 : rows.findIndex((row) => row.line === pinned);
  const pin = first < 0 ? null : { col: rect.col, row: rect.row + offset + first, cols: rect.cols, rows: rows.filter((row) => row.line === pinned).length };
  if (s.mode !== 'graphics') return pin;
  markStripCards(s, rect, offset, rows.map((r) => r.line), onFocus);
  // Over the cards, the keys a line or a hint names whole are key caps.
  rows.forEach((row, k) => {
    markKeyCaps(s, rect.col + 1, rect.row + offset + k, row.text, Array.from(row.text).length > width ? width - 1 : width);
  });
  // Over its card, each name's portrait (the immigrants' newcomers).
  if (portraits === undefined) return pin;
  const next = new Map<LogLine, { at: number }>();
  rows.forEach((row, k) => {
    const at = next.get(row.line) ?? { at: 0 };
    next.set(row.line, at);
    markNamePortraits(s, portraits, rect.col + 1, rect.row + offset + k, row.text, width, row.ids, at);
  });
  return pin;
}

/** Graphics mode: a card over each line's rows of the strip, its icon in the first cell; a click goes to its focus. */
function markStripCards(s: Surface, rect: Rect, offset: number, rowLines: readonly LogLine[], onFocus?: (line: LogLine) => void): void {
  for (let k = 0; k < rowLines.length;) {
    const line = rowLines[k] as LogLine;
    let n = 1;
    while (k + n < rowLines.length && rowLines[k + n] === line) n += 1;
    const card = { col: rect.col, row: rect.row + offset + k, cols: rect.cols, rows: n };
    markCard(s, card, line);
    if (onFocus !== undefined && line.focus !== undefined) s.hit(card, () => onFocus(line));
    k += n;
  }
}
