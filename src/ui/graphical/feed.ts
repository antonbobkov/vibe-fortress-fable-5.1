/**
 * The notification cards of graphics mode (24 § Graphical interface › The status bar, the log and
 * notifications): a log line's card, its kind and tone, and the feed of the newest alert and
 * danger lines over the map view's top left.
 *
 * Nothing here changes a cell in glyph mode. The feed watches the log every frame in either mode, so
 * a switch to graphics shows only news that came after it was first watched, and draws only in
 * graphics, over the map's hole cells, which its cards replace as a tooltip box would.
 */

import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import { combatOnly, lineText, type LogLine } from '../announcements';
import { GUI_FEED_CARDS, GUI_FEED_MIN_COLS, GUI_FEED_ROWS, GUI_FEED_SECONDS } from '../constants';
import { wrapText } from '../messages';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import type { CardTone, SpriteKey } from '../ui-marks';
import { label } from '../widgets';
import { markNamePortraits, namePortraitText, type PortraitContext } from './portraits';

/** A log line's kind as a card shows it: its tone, its icon, and the glyph drawn under the icon. */
export interface CardKind {
  readonly kind: 'danger' | 'alert' | 'mood' | 'trade' | 'hint' | 'note';
  readonly tone: CardTone;
  readonly icon: SpriteKey;
  readonly glyph: string;
}

/** The string keys of the mood lines (15's): a sulk, a mood tier, a shared thought, the miserable. */
const MOOD_KEYS = ['announce.sulk', 'announce.mood_tier', 'announce.thought', 'announce.miserable'];

/** The string keys of the trade lines (20's): a caravan, a trade, the depot's goods, a reputation. */
const TRADE_KEYS = ['announce.caravan', 'announce.trade', 'announce.oil_wagon', 'announce.depot_goods', 'announce.reputation'];

function keyed(line: LogLine, prefixes: readonly string[]): boolean {
  const key = line.key;
  return key !== undefined && prefixes.some((p) => key === p || key.startsWith(`${p}_`) || key.startsWith(`${p}.`));
}

const KINDS: Readonly<Record<CardKind['kind'], Omit<CardKind, 'kind'>>> = Object.freeze({
  danger: { tone: 'danger', icon: 'icon:log/danger', glyph: '!' },
  alert: { tone: 'alert', icon: 'icon:log/alert', glyph: '!' },
  mood: { tone: 'mood', icon: 'icon:log/mood', glyph: '♥' },
  trade: { tone: 'trade', icon: 'icon:log/trade', glyph: '$' },
  hint: { tone: 'note', icon: 'icon:log/hint', glyph: '☼' },
  note: { tone: 'note', icon: 'icon:log/note', glyph: '·' },
});

/**
 * A line's kind: danger by its severity; else mood or trade by the string key its words were filled
 * from; else a hint, an alert or a note.
 */
export function cardKind(line: LogLine): CardKind {
  const kind: CardKind['kind'] = line.severity === 'danger' ? 'danger'
    : keyed(line, MOOD_KEYS) ? 'mood'
      : keyed(line, TRADE_KEYS) ? 'trade'
        : line.category === 'hint' ? 'hint'
          : line.severity === 'alert' ? 'alert'
            : 'note';
  return { kind, ...KINDS[kind] };
}

/** The colour of a card's icon glyph: its tone's. */
export function cardGlyphColour(s: Surface, tone: CardTone): Rgb {
  switch (tone) {
    case 'danger': return s.theme.danger;
    case 'alert': return s.theme.alert;
    case 'mood': return s.color('hollow_violet');
    case 'trade': return s.color('gui_brass');
    case 'note': return s.theme.note;
  }
}

/**
 * A card's marks over `rect`: the card in its kind's tone, and its icon in the first cell, the
 * kind's glyph written there in its tone (a blank cell in glyph mode's layout).
 */
export function markCard(s: Surface, rect: Rect, line: LogLine): CardKind {
  const kind = cardKind(line);
  s.mark({ kind: 'card', rect, tone: kind.tone });
  s.put(rect.col, rect.row, s.glyphs.index(kind.glyph), cardGlyphColour(s, kind.tone), s.theme.black);
  s.mark({ kind: 'icon', rect: { col: rect.col, row: rect.row, cols: 1, rows: 1 }, sprite: kind.icon });
  return kind;
}

/** A card the feed draws this frame: its place, its line, and its words as wrapped. */
interface PlacedCard {
  readonly rect: Rect;
  readonly line: LogLine;
  readonly text: string;
  readonly drawn: { readonly text: string; readonly ids: readonly EntityId[] };
  readonly parts: readonly string[];
  readonly textCols: number;
}

/** A line shown in the feed, and when it became news (the presentation clock, ms). */
interface FeedEntry {
  readonly line: LogLine;
  readonly at: number;
}

const NONE: ReadonlyMap<LogLine, string> = new Map();

/** Whether a line is the feed's: an alert or a danger line, not one of the combat notes. */
function feedLine(line: LogLine): boolean {
  return (line.severity === 'alert' || line.severity === 'danger') && !combatOnly(line);
}

/**
 * The feed over the map. A line is news when it first appears in the log, or when its count grows
 * (a repeat merged into it); a standing alert folded into its line of the day before is not, as it
 * does not flash. The log the feed first watches, and a log that is replaced (a load, a new
 * fortress), are taken as read.
 */
export class NotificationFeed {
  /**
   * `standing`: the lines of the log whose cards stay for as long as what they say does, with their words as they are now, the
   * most pressing first. They stand over the news, and leave it one card.
   */
  constructor(private readonly standing: (lines: readonly LogLine[]) => ReadonlyMap<LogLine, string> = () => NONE) {}

  /** Each line's count when last seen. */
  private seen = new WeakMap<LogLine, number>();
  /** The newest line seen last frame, so a replaced log is noticed. */
  private tail: LogLine | null = null;
  private primed = false;
  /** The news, newest first. */
  private entries: FeedEntry[] = [];
  /** The cards drawn last frame, for a click. */
  private cards: { readonly rect: Rect; readonly line: LogLine }[] = [];

  /** Read the log: what is new since the last frame becomes news at `now`. */
  observe(lines: readonly LogLine[], now: number): void {
    const replaced = this.tail !== null && !includesFromEnd(lines, this.tail);
    if (!this.primed || replaced) {
      this.seen = new WeakMap();
      for (const line of lines) this.seen.set(line, line.count);
      this.entries = [];
      this.primed = true;
      this.tail = lines[lines.length - 1] ?? null;
      return;
    }
    const fresh: LogLine[] = [];
    for (let k = lines.length - 1; k >= 0; k -= 1) {
      const line = lines[k] as LogLine;
      const was = this.seen.get(line);
      if (was !== undefined && line.count <= was) continue;
      this.seen.set(line, line.count);
      if (feedLine(line)) fresh.push(line);
    }
    if (fresh.length > 0) {
      // Newest first: the log's order, from its end.
      const news = fresh.map((line) => ({ line, at: now }));
      this.entries = [...news, ...this.entries.filter((e) => !fresh.includes(e.line))];
    }
    this.entries = this.entries.filter((e) => now - e.at < GUI_FEED_SECONDS * 1000).slice(0, GUI_FEED_CARDS);
    this.tail = lines[lines.length - 1] ?? null;
  }

  /** The lines the feed shows at `now`, newest first. */
  shown(now: number): readonly LogLine[] {
    return this.entries.filter((e) => now - e.at < GUI_FEED_SECONDS * 1000).slice(0, GUI_FEED_CARDS).map((e) => e.line);
  }

  /**
   * Watch the log, and in graphics mode draw the feed's cards at the top left of `map`, newest on
   * top: each half the map view's width but at least `GUI_FEED_MIN_COLS` cells (and never wider than the
   * map leaves), its line's words over at most `GUI_FEED_ROWS` rows (cut with `»`, the whole line its
   * tooltip), a row of the map between two cards.
   */
  draw(s: Surface, map: Rect, lines: readonly LogLine[], now: number, strings: Strings, portraits?: PortraitContext): void {
    this.cards = [];
    const placed = this.place(s.mode, map, lines, now, strings, portraits);
    for (const { rect, line, text, drawn, parts, textCols } of placed) {
      s.fill(rect, s.theme.black);
      markCard(s, rect, line);
      const fg = line.severity === 'danger' ? s.theme.danger : line.severity === 'alert' ? s.theme.alert : s.theme.note;
      const next = { at: 0 };
      parts.forEach((part, k) => {
        label(s, rect.col + 2, rect.row + k, part, { fg, width: textCols, keys: false, caps: true });
        if (portraits !== undefined) markNamePortraits(s, portraits, rect.col + 2, rect.row + k, part, textCols, drawn.ids, next);
      });
      if (Array.from(parts[parts.length - 1] as string).length > textCols) s.tooltip(rect, text);
      this.cards.push({ rect, line });
    }
  }

  /**
   * Where {@link draw} puts the feed's cards over `map` this frame, in the same order, having watched
   * the log as it does (so asking first and drawing after places them alike): what the raiders' tags
   * keep off (24 › The alert moment). None in glyph mode.
   */
  cardRects(mode: Surface['mode'], map: Rect, lines: readonly LogLine[], now: number, strings: Strings, portraits?: PortraitContext): Rect[] {
    return this.place(mode, map, lines, now, strings, portraits).map((p) => p.rect);
  }

  /** The cards' places and words over `map`, after watching the log. */
  private place(mode: Surface['mode'], map: Rect, lines: readonly LogLine[], now: number, strings: Strings, portraits?: PortraitContext): PlacedCard[] {
    this.observe(lines, now);
    const out: PlacedCard[] = [];
    if (mode !== 'graphics' || map.cols < 8 || map.rows < 3) return out;
    const cols = Math.min(map.cols - 2, Math.max(GUI_FEED_MIN_COLS, Math.ceil(map.cols / 2)));
    const textCols = cols - 3;
    let row = map.row + 1;
    const standing = this.standing(lines);
    const stay = Array.from(standing).slice(0, GUI_FEED_CARDS - 1).map(([line, text]) => ({ line, now: { ...line, text } }));
    const news = this.shown(now).filter((line) => !standing.has(line)).map((line) => ({ line, now: line }));
    for (const { line: of, now: line } of [...stay, ...news].slice(0, GUI_FEED_CARDS)) {
      const text = lineText(line, strings);
      // Each creature the line names by name has its portrait before the name (the immigrants' newcomers).
      const drawn = portraits === undefined ? { text, ids: [] } : namePortraitText(text, line.named, portraits);
      const parts = wrapText(drawn.text, textCols, GUI_FEED_ROWS);
      const rows = parts.length;
      if (row + rows > map.row + map.rows) break;
      out.push({ rect: { col: map.col + 1, row, cols, rows }, line: of, text, drawn, parts, textCols });
      row += rows + 1;
    }
    return out;
  }

  /** The line of the card under a cell, or null. */
  cardAt(col: number, row: number): LogLine | null {
    for (const { rect, line } of this.cards) {
      if (col >= rect.col && row >= rect.row && col < rect.col + rect.cols && row < rect.row + rect.rows) return line;
    }
    return null;
  }

  /** A press on a card: centre on its line's focus (`focus`), and take the press. False off the cards. */
  click(col: number, row: number, focus: (line: LogLine) => void): boolean {
    const line = this.cardAt(col, row);
    if (line === null) return false;
    focus(line);
    return true;
  }
}

function includesFromEnd(lines: readonly LogLine[], line: LogLine): boolean {
  for (let k = lines.length - 1; k >= 0; k -= 1) if (lines[k] === line) return true;
  return false;
}
