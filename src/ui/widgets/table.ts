/**
 * `Table` (24 § Concepts › Widget): a header row and fixed-width columns over a `List` (§ Panels:
 * "Lists show at most the visible rows with a scrollbar glyph column; selection is inverted").
 */

import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { Surface } from '../surface';
import { label } from './label';
import { list, type ListState } from './list';

export interface Column {
  readonly title: string;
  /** Cells; the last column takes what is left. */
  readonly width: number;
  readonly align?: 'left' | 'right';
  /** A cell that does not fit ends with `»` (its tooltip has the whole text); `false` clips it bare. */
  readonly mark?: boolean;
  /** The cell's last word is a fact (a count, `×9`): a cut falls in the words before it, which end with `»`, and it stays whole. */
  readonly keepLast?: boolean;
}

/** A cell in `room` cells, cut with `»`; with `keepLast`, its last word kept whole after the cut. */
function cutCell(chars: readonly string[], room: number, keepLast: boolean): string {
  const space = keepLast ? chars.lastIndexOf(' ') : -1;
  const tail = chars.length - space;
  if (space > 0 && room - tail >= 2) return `${chars.slice(0, room - tail - 1).join('')}»${chars.slice(space).join('')}`;
  return `${chars.slice(0, room - 1).join('')}»`;
}

/** One row's cells laid out in the columns (padded or clipped). */
export function tableRow(columns: readonly Column[], cells: readonly string[], total: number): string {
  let out = '';
  columns.forEach((c, k) => {
    const last = k === columns.length - 1;
    const width = last ? Math.max(0, total - out.length) : c.width;
    // A column keeps one blank before the next.
    const room = last ? width : Math.max(0, width - 1);
    const chars = Array.from(cells[k] ?? '');
    const text = c.mark !== false && chars.length > room && room > 0 ? cutCell(chars, room, c.keepLast === true) : chars.slice(0, room).join('');
    const pad = ' '.repeat(Math.max(0, width - Array.from(text).length));
    out += c.align === 'right' ? pad + text : text + pad;
  });
  return out;
}

export function table(
  s: Surface,
  rect: Rect,
  columns: readonly Column[],
  rows: readonly (readonly string[])[],
  state: ListState,
  onSelect?: (index: number) => void,
  /** Whether a row is marked (a multi-selection's `Space`): its `row` mark says so. */
  marked?: (index: number) => boolean,
  /** A row's colour, when it is not the text's. */
  colorOf?: (index: number) => Rgb | undefined,
): void {
  if (rect.rows <= 0) return;
  label(s, rect.col, rect.row, tableRow(columns, columns.map((c) => c.title), rect.cols), { fg: s.theme.key, width: rect.cols, keys: false });
  // The rows are laid out in the cells the list leaves beside its scrollbar, so a last cell that fits is not marked cut.
  const scrolls = rows.length > rect.rows - 1;
  list(
    s,
    { col: rect.col, row: rect.row + 1, cols: rect.cols, rows: rect.rows - 1 },
    rows.map((r) => tableRow(columns, r, scrolls ? rect.cols - 1 : rect.cols)),
    state,
    onSelect,
    marked,
    colorOf,
  );

  let headOffset = 0;
  for (let k = 0; k < columns.length; k += 1) {
    const c = columns[k] as Column;
    const last = k === columns.length - 1;
    const colWidth = last ? Math.max(0, rect.cols - headOffset) : c.width;
    const contentWidth = last ? colWidth : Math.max(0, colWidth - 1);
    if (Array.from(c.title).length > contentWidth && colWidth > 0) {
      s.tooltip({ col: rect.col + headOffset, row: rect.row, cols: colWidth, rows: 1 }, c.title.trim());
    }
    headOffset += colWidth;
  }

  const listHeight = rect.rows - 1;
  if (listHeight <= 0) return;
  const scrollbar = rows.length > listHeight;
  const listWidth = scrollbar ? rect.cols - 1 : rect.cols;

  for (let r = 0; r < listHeight; r += 1) {
    const index = state.scroll + r;
    if (index >= rows.length) break;
    const cells = rows[index];
    if (!cells) continue;
    let offset = 0;
    for (let k = 0; k < columns.length; k += 1) {
      const c = columns[k] as Column;
      const last = k === columns.length - 1;
      const colWidth = last ? Math.max(0, listWidth - offset) : c.width;
      const contentWidth = last ? colWidth : Math.max(0, colWidth - 1);
      const text = cells[k] ?? '';
      const chars = Array.from(text);
      if (chars.length > contentWidth && colWidth > 0) {
        const cleanText = text.replace(/^[▶\s]+/, '').replace(/\s+$/, '');
        s.tooltip({ col: rect.col + offset, row: rect.row + 1 + r, cols: colWidth, rows: 1 }, cleanText.length > 0 ? cleanText : text);
      }
      offset += colWidth;
    }
  }
}
