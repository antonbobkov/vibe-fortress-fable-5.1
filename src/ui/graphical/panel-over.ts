/**
 * A panel laid over the map in graphics mode (24 § Fortress screen layout): how many rows the open
 * panel's drawing takes, and the drawing fitted to them. The panel draws as it always does, into
 * the sidebar's whole height; its rows are those down to its last drawn row, with a band drawn
 * against its bottom edge (a line of keys under a rule, `[Bksp] back`) moved up under the rest. A
 * panel short enough is then cut to those rows, and the map shows below it.
 */

import { isBlankGlyph, type Rect } from '@render/cellbuffer';
import type { Surface } from '../surface';
import type { UiMark } from '../ui-marks';

/** Where the panel's own records start in the surface's lists: what was recorded from these on is the panel's. */
export interface PanelRecords {
  readonly marks: number;
  readonly hits: number;
  readonly tooltips: number;
  readonly scrollbars: number;
}

/** The records a surface holds now: a panel drawn next records after them. */
export function recordsAt(s: Surface): PanelRecords {
  return { marks: s.marks.length, hits: s.hits.length, tooltips: s.tooltips.length, scrollbars: s.scrollbars.length };
}

/**
 * The rows a panel takes: `rows` in all, its title row first and a blank row last where the rect
 * has it (`foot`, 1 or 0: the frame's lower edge lies on it); above that blank row, the last
 * `footer` rows are a band that was drawn at the panel's foot.
 */
export interface PanelFit {
  readonly rows: number;
  readonly foot: number;
  readonly footer: number;
  /** The first row of the band as drawn (absolute); the rect's end when there is none. */
  readonly footerAt: number;
}

/** The blank rows above a band that make it a band kept at the panel's foot rather than more of its rows. */
const FOOTER_GAP = 3;

/** Marks that stand for a box around other things and say nothing of where a panel's content ends. */
const FRAME_KINDS: ReadonlySet<UiMark['kind']> = new Set(['panel', 'frame', 'cover', 'tooltip', 'vignette']);

/**
 * The rows a panel drawn into `rect` takes. A row is drawn on when a cell right of the rule (the
 * rect's first column) holds a glyph or a background other than `blank`, or a record of the panel
 * (a mark, a click, a tooltip, a scrollbar) lies on it. The rows from the rect's top down to the
 * last row drawn on, but a band of rows drawn on in the rect's lower half under three or more blank
 * rows (a line of keys, a back button, kept at the panel's foot) is counted as if it stood a blank
 * row under the rows above it; and a blank row more, for the frame's lower edge.
 */
export function panelFit(s: Surface, rect: Rect, from: PanelRecords, blank: number): PanelFit {
  const end = rect.row + rect.rows;
  const used = new Uint8Array(rect.rows);
  const cells = s.cells;
  for (let r = 0; r < rect.rows; r += 1) {
    const row = rect.row + r;
    if (row < 0 || row >= cells.rows) continue;
    for (let c = rect.col + 1; c < rect.col + rect.cols && c < cells.cols; c += 1) {
      const i = row * cells.cols + c;
      if (!isBlankGlyph(cells.glyph[i] as number) || cells.bg[i] !== blank) {
        used[r] = 1;
        break;
      }
    }
  }
  const mark = (box: Rect): void => {
    for (let row = Math.max(rect.row, box.row); row < Math.min(end, box.row + box.rows); row += 1) used[row - rect.row] = 1;
  };
  for (const m of s.marks.slice(from.marks)) if (!FRAME_KINDS.has(m.kind)) mark(m.rect);
  for (const h of s.hits.slice(from.hits)) mark(h.rect);
  for (const t of s.tooltips.slice(from.tooltips)) mark(t.rect);
  for (const b of s.scrollbars.slice(from.scrollbars)) mark(b.rect);
  let last = rect.rows - 1;
  while (last > 0 && used[last] === 0) last -= 1;
  const fit = (rows: number, footer: number, footerAt: number): PanelFit => {
    const foot = rows < rect.rows ? 1 : 0;
    return { rows: rows + foot, foot, footer, footerAt };
  };
  const plain = fit(last + 1, 0, end);
  // Only a band in the lower half stood against the foot (a line of keys a panel keeps at its bottom).
  if (last < rect.rows / 2) return plain;
  // The band: the rows drawn on up from the last, across one or two blank rows, to a gap of three or more.
  let band = last;
  for (;;) {
    let up = band - 1;
    while (up > 0 && used[up] === 0) up -= 1;
    if (up <= 0 || band - up - 1 >= FOOTER_GAP) break;
    band = up;
    while (band > 0 && used[band - 1] === 1) band -= 1;
  }
  let above = band - 1;
  while (above > 0 && used[above] === 0) above -= 1;
  if (band - above - 1 < FOOTER_GAP) return plain;
  // The band stands a blank row under the rows above it.
  const footer = last - band + 1;
  return fit(above + 2 + footer, footer, rect.row + band);
}

/** A box `by` rows higher, and cut at row `end`; null when nothing of it is left above `end`. */
function moved(box: Rect, from: number, by: number, end: number): Rect | null {
  const row = box.row >= from ? box.row - by : box.row;
  const rows = Math.min(box.rows, end - row);
  if (rows <= 0) return null;
  return row === box.row && rows === box.rows ? box : { ...box, row, rows };
}

/**
 * The panel drawn into `rect` cut to `fit.rows`: its footer band moved up under the rows above it
 * (cells and records), every record of the panel past the new foot dropped and one that runs past
 * it cut there, the `panel` mark at `panelMark` sized to the rows, and the cells below the foot
 * given back as they were before the panel was drawn (`under`, the rect's cells row by row).
 */
export function fitPanel(s: Surface, rect: Rect, from: PanelRecords, fit: PanelFit, panelMark: number, under: CellsSaved): void {
  const end = rect.row + fit.rows;
  const cells = s.cells;
  const to = end - fit.foot - fit.footer;
  const by = fit.footer > 0 ? fit.footerAt - to : 0;
  if (by > 0) {
    for (let r = 0; r < fit.footer; r += 1) {
      const src = (fit.footerAt + r) * cells.cols + rect.col;
      const dst = (to + r) * cells.cols + rect.col;
      cells.glyph.copyWithin(dst, src, src + rect.cols);
      cells.fg.copyWithin(dst, src, src + rect.cols);
      cells.bg.copyWithin(dst, src, src + rect.cols);
    }
    // The foot row as blank as the gap row above the band (the band, moved up, may have stood on it).
    if (fit.foot > 0) {
      const src = (to - 1) * cells.cols + rect.col;
      const dst = (end - 1) * cells.cols + rect.col;
      cells.glyph.copyWithin(dst, src, src + rect.cols);
      cells.fg.copyWithin(dst, src, src + rect.cols);
      cells.bg.copyWithin(dst, src, src + rect.cols);
    }
  }
  const keep = <T extends { readonly rect: Rect }>(list: T[], start: number): void => {
    const kept: T[] = [];
    for (const item of list.slice(start)) {
      const box = moved(item.rect, fit.footerAt, by, end);
      if (box !== null) kept.push(box === item.rect ? item : { ...item, rect: box });
    }
    list.splice(start, list.length - start, ...kept);
  };
  keep(s.marks, from.marks);
  keep(s.hits, from.hits);
  keep(s.tooltips, from.tooltips);
  keep(s.scrollbars, from.scrollbars);
  const panel = s.marks[panelMark];
  if (panel !== undefined && panel.kind === 'panel') s.marks[panelMark] = { ...panel, rect: { ...panel.rect, rows: fit.rows } };
  under.restore(end);
}

/** The cells of a rect as they were, to give back the rows a cut panel leaves. */
export class CellsSaved {
  private readonly glyph: Uint16Array;
  private readonly fg: Int32Array;
  private readonly bg: Int32Array;

  constructor(private readonly s: Surface, private readonly rect: Rect) {
    const n = rect.cols * rect.rows;
    this.glyph = new Uint16Array(n);
    this.fg = new Int32Array(n);
    this.bg = new Int32Array(n);
    const cells = s.cells;
    for (let r = 0; r < rect.rows; r += 1) {
      const at = (rect.row + r) * cells.cols + rect.col;
      this.glyph.set(cells.glyph.subarray(at, at + rect.cols), r * rect.cols);
      this.fg.set(cells.fg.subarray(at, at + rect.cols), r * rect.cols);
      this.bg.set(cells.bg.subarray(at, at + rect.cols), r * rect.cols);
    }
  }

  /** Whether a cell of the rect's rows from `row` (absolute) down is other than it was. */
  changedFrom(row: number): boolean {
    const rect = this.rect;
    const cells = this.s.cells;
    for (let r = Math.max(0, row - rect.row); r < rect.rows; r += 1) {
      const at = (rect.row + r) * cells.cols + rect.col;
      for (let c = 0; c < rect.cols; c += 1) {
        const k = r * rect.cols + c;
        if (cells.glyph[at + c] !== this.glyph[k] || cells.fg[at + c] !== this.fg[k] || cells.bg[at + c] !== this.bg[k]) return true;
      }
    }
    return false;
  }

  /** The rect's rows from `row` (absolute) down, as they were. */
  restore(row: number): void {
    const rect = this.rect;
    const cells = this.s.cells;
    for (let r = Math.max(0, row - rect.row); r < rect.rows; r += 1) {
      const at = (rect.row + r) * cells.cols + rect.col;
      cells.glyph.set(this.glyph.subarray(r * rect.cols, (r + 1) * rect.cols), at);
      cells.fg.set(this.fg.subarray(r * rect.cols, (r + 1) * rect.cols), at);
      cells.bg.set(this.bg.subarray(r * rect.cols, (r + 1) * rect.cols), at);
    }
  }
}
