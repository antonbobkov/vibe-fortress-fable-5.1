/** Finished fortress list and record (24 § The legend record). */
import { SEASON_NAMES } from '@core/calendar';
import { SEASONS_PER_YEAR, TICKS_PER_YEAR } from '@core/constants';
import type { KeyPress } from '@platform/input';
import type { Registry } from '@core/registry';
import type { Rgb } from '@render/palette';
import { appearanceOf } from '@render/sprites/appearance';
import { PORTRAIT_DWARF_SPECIES, type PortraitLook } from '../graphical/portraits';
import { clickHit, type CellPointer, type CellWheel, type Screen } from '../screen';
import type { KeyContext } from '../keymap';
import { seasonName } from '../panels/calendar';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { button } from '../widgets';
import { cutText, wrapHang } from '../widgets/label';

export interface LegendRecord {
  readonly id: string;
  readonly name: string;
  readonly seed: string;
  readonly region: string;
  /** The world map region the fortress stood on; absent in a record written before T-672. */
  readonly regionId?: number;
  readonly biome: string;
  readonly wealthRating: number;
  readonly perilRating: number;
  readonly foundedTick: number;
  readonly endedTick: number;
  readonly yearsSurvived: number;
  readonly daysSurvived: number;
  readonly peakPopulation: number;
  readonly deepestLevel: number;
  readonly finalWealth: number;
  /** The fortress's dwarves who died in its life; absent when none did, or the journal did not count them. */
  readonly dwarvesLost?: number;
  /** The epitaphs of the remembered dead (14 § Burial), the latest first; absent when none is remembered. */
  readonly epitaphs?: readonly string[];
  readonly milestones: readonly { id: string; date: string; text: string }[];
  readonly killsOfNote: readonly string[];
  /**
   * Each kill of note's doer, by index: its species and whether it was a child, null where the
   * journal did not say; absent in a record written before the journal kept them, whose doers are
   * known by name alone.
   */
  readonly killDoers?: readonly (LegendDoer | null)[];
  /** The lingerers laid to rest, a line each under the kills of note; absent when there were none. */
  readonly lingered?: readonly string[];
  /** The artifacts gained and lost, a line each under their own heading; absent when there were none. */
  readonly artifacts?: readonly string[];
  /** The visits of great beasts, a line each under their own heading, oldest first; absent when there were none (18 § Great beasts). */
  readonly beasts?: readonly string[];
  readonly lastWords: readonly string[];
  readonly cause: string;
  /** Started in the embark's testing mode (`02` § Testing mode); absent for a normal fortress. */
  readonly testing?: boolean;
}

/** A kill of note's doer: its species' content id, and `child` when it was a child at its latest kill. */
export interface LegendDoer {
  readonly species: string;
  readonly child?: true;
}

/**
 * What a line of the record is, for the graphics layout: the fortress's name, a heading, a
 * milestone, a deed (a kill of note), a last word, or any other line.
 */
export type LegendLineKind = 'name' | 'line' | 'heading' | 'milestone' | 'deed' | 'word';

/** One line of the record, and where its continuation rows start when it wraps. */
interface LegendLine {
  readonly text: string;
  /** The cells a continuation row is indented by. */
  readonly hang: number;
  readonly kind: LegendLineKind;
  /** A milestone's date, a deed's doer, a last word's mark (`!` or `!!`): what the graphics layout draws apart. */
  readonly part?: string;
  /** A deed's doer by species, when the record keeps it. */
  readonly doer?: LegendDoer;
}

/** A row of the record as drawn: its words, its line's kind, and whether it is its line's first row. */
export interface LegendRow {
  readonly text: string;
  readonly kind: LegendLineKind;
  readonly first: boolean;
  readonly part?: string;
  readonly doer?: LegendDoer;
}

/** The record's own indent: a milestone, a deed and a last word stand two cells in. */
const INDENT = '  ';

/**
 * The cause in its lines: the date of the fall is a sentence of its own, and the rest (the last
 * dwarf and how they died) starts the next line (`ui-screens/menus-and-world.md` § Legend).
 */
function causeLines(cause: string): string[] {
  const end = /\.\s+(?=\S)/.exec(cause);
  if (end === null) return [cause];
  return [cause.slice(0, end.index + 1), cause.slice(end.index + end[0].length)];
}

/** A last word's continuation lines up after its `!!` or `!` mark. */
function markHang(entry: string): number {
  const mark = /^!+\s+/.exec(entry);
  return INDENT.length + (mark === null ? INDENT.length : mark[0].length);
}

/**
 * The doer a kill of note names: the text its `ui.legend.kill` line puts where the name goes, read
 * back by the line's words before the name and those after it that do not change with the count;
 * null when the line does not read so.
 */
export function deedDoer(entry: string, strings: Strings): string | null {
  const mark = '\u0000';
  const one = strings.get('ui.legend.kill', { name: mark, n: 1 });
  const two = strings.get('ui.legend.kill', { name: mark, n: 2 });
  const at = one.indexOf(mark);
  if (at < 0) return null;
  const before = one.slice(0, at);
  const a = Array.from(one.slice(at + 1));
  const b = Array.from(two.slice(two.indexOf(mark) + 1));
  let same = 0;
  while (same < a.length && a[same] === b[same]) same += 1;
  const after = a.slice(0, same).join('');
  if (!entry.startsWith(before)) return null;
  const end = after === '' ? entry.length : entry.indexOf(after, before.length);
  return end > before.length ? entry.slice(before.length, end) : null;
}

function legendEntries(record: LegendRecord, strings: Strings): LegendLine[] {
  const foundedSeason = SEASON_NAMES[Math.floor(record.foundedTick / (TICKS_PER_YEAR / SEASONS_PER_YEAR)) % SEASONS_PER_YEAR] ?? 'spring';
  const foundedYear = Math.floor(record.foundedTick / TICKS_PER_YEAR) + 1;
  const testing = record.testing === true;
  const top = (text: string, kind: LegendLineKind = 'line'): LegendLine => ({ text, hang: INDENT.length, kind });
  return [
    top(testing ? strings.get('ui.legend.name_testing', { name: record.name }) : record.name, 'name'),
    ...(testing ? [top(strings.get('ui.legend.testing_note'))] : []),
    top(strings.get('ui.legend.founded', { season: seasonName(strings, foundedSeason), year: foundedYear, region: record.region, biome: record.biome, wealth: record.wealthRating, peril: record.perilRating })),
    ...causeLines(record.cause).map((text) => top(text)),
    top(strings.get('ui.legend.stats', { years: record.yearsSurvived, days: record.daysSurvived, peak: record.peakPopulation, deepest: record.deepestLevel, wealth: record.finalWealth.toLocaleString('en-US') })),
    ...(record.dwarvesLost === undefined ? [] : [top(strings.get('ui.legend.lost', { n: record.dwarvesLost }))]),
    ...(record.epitaphs === undefined || record.epitaphs.length === 0 ? [] : [top(strings.get('ui.legend.remembered'), 'heading'),
      ...record.epitaphs.map((entry): LegendLine => ({ text: `${INDENT}${entry}`, hang: INDENT.length * 2, kind: 'line' }))]),
    top(strings.get(testing ? 'ui.legend.milestones_testing' : 'ui.legend.milestones'), 'heading'),
    ...record.milestones.map((entry): LegendLine => ({ text: `${INDENT}${entry.date}${INDENT}${entry.text}`, hang: INDENT.length * 2 + Array.from(entry.date).length, kind: 'milestone', part: entry.date })),
    top(strings.get('ui.legend.notable'), 'heading'),
    ...record.killsOfNote.map((entry, i): LegendLine => {
      const doer = deedDoer(entry, strings);
      const kind = record.killDoers?.[i] ?? null;
      return { text: `${INDENT}${entry}`, hang: INDENT.length * 2, kind: 'deed', ...(doer === null ? {} : { part: doer }), ...(kind === null ? {} : { doer: kind }) };
    }),
    ...(record.lingered ?? []).map((entry): LegendLine => ({ text: `${INDENT}${entry}`, hang: INDENT.length * 2, kind: 'line' })),
    ...(record.artifacts === undefined || record.artifacts.length === 0 ? [] : [top(strings.get('ui.legend.artifacts'), 'heading'),
      ...record.artifacts.map((entry): LegendLine => ({ text: `${INDENT}${entry}`, hang: INDENT.length * 2, kind: 'line' }))]),
    ...(record.beasts === undefined || record.beasts.length === 0 ? [] : [top(strings.get('ui.legend.beasts'), 'heading'),
      ...record.beasts.map((entry): LegendLine => ({ text: `${INDENT}${entry}`, hang: INDENT.length * 2, kind: 'line' }))]),
    top(strings.get('ui.legend.last_words'), 'heading'),
    ...record.lastWords.map((entry): LegendLine => {
      const mark = /^!+/.exec(entry)?.[0];
      return { text: `${INDENT}${entry}`, hang: markHang(entry), kind: 'word', ...(mark === undefined ? {} : { part: mark }) };
    }),
  ];
}

/** The record's lines, each whole: the cause's date sentence and its last dwarf on lines of their own. */
export function legendLines(record: LegendRecord, strings: Strings): string[] {
  return legendEntries(record, strings).map((line) => line.text);
}

/**
 * The record's rows on a screen `width` cells wide: every line wraps at word boundaries, each
 * continuation indented under its line's own text (a last word's after its mark, a milestone's after
 * its date). The scroll counts these rows.
 */
export function legendRows(record: LegendRecord, strings: Strings, width: number): string[] {
  return legendRowsOf(record, strings, width).map((row) => row.text);
}

/**
 * {@link legendRows} with each row's line kind, for the graphics layout; `spaced` (graphics mode)
 * puts a blank row before each heading. The scroll counts these rows.
 */
export function legendRowsOf(record: LegendRecord, strings: Strings, width: number, spaced = false): LegendRow[] {
  return legendEntries(record, strings).flatMap((line) => [
    ...(spaced && line.kind === 'heading' ? [{ text: '', kind: 'line', first: true } as const] : []),
    ...wrapHang(line.text, width, line.hang).map((text, k): LegendRow => ({
      text,
      kind: line.kind,
      first: k === 0,
      ...(line.part === undefined ? {} : { part: line.part }),
      ...(line.doer === undefined ? {} : { doer: line.doer }),
    })),
  ]);
}

/** Graphics mode: the icon before a milestone's first row (its date's). */
const MILESTONE_ICON = 'icon:panel/calendar';

/** Graphics mode: the icon before a last word's first row, by its mark: `!!` danger, `!` an alert. */
const WORD_ICONS: Readonly<Record<string, string>> = Object.freeze({ '!!': 'icon:log/danger', '!': 'icon:log/alert' });

interface CreatureRow {
  readonly id: string;
  readonly name?: string;
  readonly fg?: string;
}

/**
 * The portrait of a deed's doer (24 › Graphical interface › Graphical layouts). When the record keeps
 * the doer's species: a dwarf of the name's looks, a child's bust for a child, bare-headed; any
 * other species its own portrait. When it does not (an older record), by name alone: a species whose
 * id or name the name is (an animal with no name of its own is named by its species), else a dwarf
 * of that name's looks, grown and bare-headed.
 */
export function doerLook(name: string, registry: Registry | undefined, color: (row: string) => Rgb, doer?: LegendDoer): PortraitLook {
  const lower = name.toLowerCase();
  const rows = registry?.hasTable('creatures') === true ? registry.table<CreatureRow>('creatures') : null;
  if (doer !== undefined) {
    if (doer.species === PORTRAIT_DWARF_SPECIES) return { kind: 'dwarf', appearance: appearanceOf(name, PORTRAIT_DWARF_SPECIES), child: doer.child === true, helm: null };
    const row = rows?.byId(doer.species);
    if (row !== undefined) return { kind: 'species', species: doer.species, color: color(row.fg ?? 'text'), hostile: false };
  }
  for (const id of rows?.ids() ?? []) {
    const row = rows?.byId(id);
    if (row === undefined || id === PORTRAIT_DWARF_SPECIES) continue;
    if (id === lower || row.name?.toLowerCase() === lower) return { kind: 'species', species: id, color: color(row.fg ?? 'text'), hostile: false };
  }
  return { kind: 'dwarf', appearance: appearanceOf(name, PORTRAIT_DWARF_SPECIES), child: false, helm: null };
}

/** The record's rows on a surface of `rows`: below the title, above the scroll line and the buttons. */
function pageRows(rows: number): number {
  return Math.max(0, rows - 5);
}

/** The width the record's rows wrap at: the surface less two cells each side. */
function rowWidth(cols: number): number {
  return Math.max(1, cols - 4);
}

export interface LegendHost {
  back(): void;
  /** A fortress's end: `Enter` goes to the world map of its world for a new embark (T-672). */
  embarkAgain?(): void;
  /** The game's strings. */
  readonly strings: Strings;
  /** The content registry, which tells an animal's name from a dwarf's for the graphics portraits; absent: every doer a dwarf. */
  readonly registry?: Registry;
}

export class LegendScreen implements Screen {
  readonly id = 'legend' as const;

  /** The list keys of § Panels; `Esc` is fixed. */
  translatedKeys(): readonly KeyContext[] { return ['panel']; }
  captionKeys(): readonly KeyContext[] { return ['panel']; }
  selected = 0;
  detail = false;
  scroll = 0;
  private last: Surface | null = null;

  constructor(private readonly records: readonly LegendRecord[], private readonly host: LegendHost, openId?: string) {
    if (openId !== undefined) {
      this.selected = Math.max(0, records.findIndex((record) => record.id === openId));
      this.detail = records.length > 0;
    }
  }

  private back(): void {
    if (this.detail && this.records.length > 1) { this.detail = false; this.scroll = 0; }
    else this.host.back();
  }

  draw(surface: Surface): void {
    this.last = surface;
    const { text, key, dim } = surface.theme;
    const strings = this.host.strings;
    const title = strings.get(this.detail ? 'ui.legend.title_one' : 'ui.legend.title');
    // 24 § Graphical interface: the screen is a panel, its title on the top edge and its buttons on
    // the bottom edge's row; a fortress of the list is a row, the selected one brass. The edge cells are blank.
    surface.mark({ kind: 'panel', rect: { col: 1, row: 1, cols: Math.max(1, surface.cols - 2), rows: Math.max(1, surface.rows - 1) }, title });
    surface.text(2, 1, title, key);
    if (this.detail) {
      const record = this.records[this.selected];
      if (record !== undefined) {
        const lines = legendRowsOf(record, strings, rowWidth(surface.cols), surface.mode === 'graphics');
        const visible = pageRows(surface.rows);
        this.scroll = Math.min(this.scroll, Math.max(0, lines.length - visible));
        for (let i = 0; i < visible && i + this.scroll < lines.length; i += 1) {
          const line = lines[i + this.scroll] as LegendRow;
          surface.text(2, 3 + i, line.text, text);
          if (surface.mode === 'graphics') this.dressRow(surface, 3 + i, line);
        }
        if (lines.length > visible) surface.text(2, surface.rows - 2, strings.get('ui.legend.scroll', { at: this.scroll + 1, n: lines.length }), dim);
      }
    } else if (this.records.length === 0) surface.text(2, 3, strings.get('ui.legend.none'), dim);
    else {
      for (let i = 0; i < this.records.length && i < surface.rows - 5; i += 1) {
        const record = this.records[i] as LegendRecord;
        const line = strings.get(record.testing === true ? 'ui.legend.row_testing' : 'ui.legend.row', { marker: i === this.selected ? '▶' : ' ', name: record.name, region: record.region, year: Math.floor(record.endedTick / TICKS_PER_YEAR) + 1 });
        // A row too long for the screen keeps one row and ends in `»`.
        const shown = cutText(line, rowWidth(surface.cols));
        surface.mark({ kind: 'row', rect: { col: 2, row: i + 3, cols: Array.from(shown).length, rows: 1 }, selected: i === this.selected, marked: false });
        surface.text(2, i + 3, shown, i === this.selected ? key : text);
        surface.hit({ col: 2, row: i + 3, cols: Array.from(shown).length, rows: 1 }, () => {
          this.selected = i;
          this.detail = true;
        });
      }
    }
    const back = button(surface, 2, surface.rows - 1, 'Esc', strings.get('ui.legend.back'), () => this.back());
    const again = this.host.embarkAgain;
    if (again !== undefined && this.detail) button(surface, 2 + back + 2, surface.rows - 1, 'Enter', strings.get('ui.legend.embark_again'), () => again());
  }

  /**
   * Graphics mode: a record's row dressed (24 › Graphical interface › Graphical layouts), its words
   * and cells as glyph mode has them: the name in the key colour; a heading in the key colour with
   * an iron rule after it to the panel's edge; before a milestone's first row the calendar's icon and
   * its date dim; before a deed's first row its doer's portrait; before a last word's first row the
   * log's icon of its mark (`!!` danger, `!` alert), its mark in that kind's colour.
   */
  private dressRow(surface: Surface, row: number, line: LegendRow): void {
    const t = surface.theme;
    const width = rowWidth(surface.cols);
    const icon = (sprite: string): void => surface.mark({ kind: 'icon', rect: { col: 2 + INDENT.length - 1, row, cols: 1, rows: 1 }, sprite });
    if (line.kind === 'name') surface.text(2, row, line.text, t.key);
    else if (line.kind === 'heading') {
      surface.text(2, row, line.text, t.key);
      const from = Array.from(line.text).length + 1;
      if (from + 1 < width) {
        const rule = surface.glyphs.index('─');
        for (let c = from; c < width; c += 1) surface.put(2 + c, row, rule, t.border, t.black);
        surface.mark({ kind: 'frame', rect: { col: 2 + from, row, cols: width - from, rows: 1 } });
      }
    } else if (!line.first || line.part === undefined) return;
    else if (line.kind === 'milestone') {
      icon(MILESTONE_ICON);
      surface.text(2 + INDENT.length, row, line.part, t.dim);
    } else if (line.kind === 'deed') {
      const look = doerLook(line.part, this.host.registry, (id) => surface.color(id), line.doer);
      surface.mark({ kind: 'portrait', rect: { col: 2 + INDENT.length - 1, row, cols: 1, rows: 1 }, creature: 0, name: line.part, look });
    } else if (line.kind === 'word') {
      const sprite = WORD_ICONS[line.part];
      if (sprite === undefined) return;
      icon(sprite);
      surface.text(2 + INDENT.length, row, line.part, line.part === '!!' ? t.danger : t.alert);
    }
  }

  key(press: KeyPress): boolean {
    if (press.key === 'Esc' || press.key === 'Escape') { this.back(); return true; }
    if (press.key === 'ArrowUp' || press.key === '↑') {
      if (this.detail) this.scroll = Math.max(0, this.scroll - 1);
      else this.selected = Math.max(0, this.selected - 1);
      return true;
    }
    if (press.key === 'ArrowDown' || press.key === '↓') {
      if (this.detail) this.scrollBy(1);
      else this.selected = Math.min(this.records.length - 1, this.selected + 1);
      return true;
    }
    // T-720: a page at a time, and to either end, as the help and log panels do.
    if (this.detail && (press.key === 'PageUp' || press.key === 'PageDown')) {
      const page = Math.max(1, pageRows(this.last?.rows ?? 0) - 1);
      this.scrollBy(press.key === 'PageUp' ? -page : page);
      return true;
    }
    if (this.detail && (press.key === 'Home' || press.key === 'End')) { this.scrollBy(press.key === 'Home' ? -Infinity : Infinity); return true; }
    if (press.key === 'Enter' && !this.detail && this.records.length > 0) { this.detail = true; return true; }
    if (press.key === 'Enter' && this.detail && this.host.embarkAgain !== undefined) { this.host.embarkAgain(); return true; }
    return false;
  }

  pointerDown(p: CellPointer): void { clickHit(this.last, p); }
  wheel(w: CellWheel): void { if (this.detail) this.scrollBy(Math.sign(w.dy)); }

  /** The record's last scroll offset, in wrapped rows: its last page starts there, so `↓` stops at the last row (T-720). */
  maxScroll(): number {
    const record = this.records[this.selected];
    if (record === undefined || this.last === null) return 0;
    return Math.max(0, legendRowsOf(record, this.host.strings, rowWidth(this.last.cols), this.last.mode === 'graphics').length - pageRows(this.last.rows));
  }

  private scrollBy(delta: number): void {
    this.scroll = Math.max(0, Math.min(this.maxScroll(), this.scroll + delta));
  }
}
