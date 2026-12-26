/**
 * A panel body that scrolls as a whole (24 § Fortress screen layout: a panel cut above the corner
 * boxes; `ui-screens/panels.md` § Threats). The panel draws all its lines on a scratch surface as
 * tall as they need; the rows in view are copied into the body with what the panel recorded over
 * them (marks, clicks, tooltips), and when the lines do not fit, the body's last column is a
 * scrollbar as a list's is (`│` track, `█` thumb). With every line in view it is the panel drawn
 * as it always was.
 */

import { CellBuffer, type Rect } from '@render/cellbuffer';
import type { KeyPress } from '@platform/input';
import { Surface } from '../surface';

/** Where a scrolled body is: its first line in view, the lines in view and all its lines, as the last draw left them. */
export interface ScrollView {
  scroll: number;
  visible: number;
  lines: number;
}

/** The most lines a scrolled body holds; a panel's lines past them are cut. */
export const SCROLLED_ROWS_MAX = 256;

/** A fresh view, at its top. */
export function scrollView(): ScrollView {
  return { scroll: 0, visible: 0, lines: 0 };
}

/** Whether the body had lines out of view at its last draw. */
export function scrolls(view: ScrollView): boolean {
  return view.lines > view.visible && view.visible > 0;
}

/**
 * `↑` `↓` a line, `PageUp` `PageDown` a page less one line, while the body has lines out of view
 * (the wheel over the panel comes as the arrows). False otherwise, so the keys keep their global
 * meaning (the arrows pan the map).
 */
export function scrollKey(view: ScrollView, press: KeyPress): boolean {
  if (!scrolls(view) || press.shift || press.ctrl || press.alt || press.meta) return false;
  const page = Math.max(1, view.visible - 1);
  const step = press.key === 'ArrowDown' ? 1 : press.key === 'ArrowUp' ? -1 : press.key === 'PageDown' ? page : press.key === 'PageUp' ? -page : 0;
  if (step === 0) return false;
  view.scroll = Math.max(0, Math.min(view.lines - view.visible, view.scroll + step));
  return true;
}

/** `r` moved by `drow` rows and `dcol` columns. */
function shifted(r: Rect, dcol: number, drow: number): Rect {
  return { col: r.col + dcol, row: r.row + drow, cols: r.cols, rows: r.rows };
}

/** `r` cut to the rows `from` (inclusive) to `to` (exclusive); null when none is left. */
function clipRows(r: Rect, from: number, to: number): Rect | null {
  const top = Math.max(r.row, from);
  const end = Math.min(r.row + r.rows, to);
  return end > top ? { col: r.col, row: top, cols: r.cols, rows: end - top } : null;
}

/** A body drawn whole on a surface of its own, before it is known how many of its lines will be in view. */
export interface ScrolledPage {
  readonly on: Surface;
  readonly cells: CellBuffer;
  readonly lines: number;
}

/** Draw every line of a body `cols` wide: `draw` is given the rect of the scratch surface and returns the row after its last line. */
export function scrolledPage(s: Surface, cols: number, draw: (on: Surface, rect: Rect) => number): ScrolledPage {
  const t = s.theme;
  const cells = new CellBuffer(cols, SCROLLED_ROWS_MAX);
  cells.fill(32, t.text, t.black);
  const on = new Surface(cells, s.glyphs, t, s.palette);
  on.mode = s.mode;
  on.keyNames = s.keyNames;
  return { on, cells, lines: Math.max(0, Math.min(SCROLLED_ROWS_MAX, draw(on, { col: 0, row: 0, cols, rows: SCROLLED_ROWS_MAX }))) };
}

/**
 * Draw a body that scrolls as a whole. `draw` draws every line into the rect it is given (at the
 * scratch surface's top left, {@link SCROLLED_ROWS_MAX} rows tall) and returns the row after its
 * last line. The body is assumed blank (the sidebar fills it before its panel draws).
 */
export function scrolledBody(s: Surface, rect: Rect, view: ScrollView, draw: (on: Surface, rect: Rect) => number): void {
  if (rect.rows <= 0 || rect.cols <= 0) return;
  layScrolled(s, rect, view, scrolledPage(s, rect.cols, draw));
}

/** Copy the lines of a page that are in view into `rect`, as wide as the page is, with its scrollbar where they are not all in view. */
export function layScrolled(s: Surface, rect: Rect, view: ScrollView, { on, cells, lines }: ScrolledPage): void {
  if (rect.rows <= 0) return;
  const t = s.theme;
  const visible = rect.rows;
  view.lines = lines;
  view.visible = visible;
  view.scroll = Math.max(0, Math.min(Math.max(0, lines - visible), view.scroll));
  const top = view.scroll;
  // The rows in view, cell for cell.
  for (let r = 0; r < visible; r += 1) {
    const from = top + r;
    if (from >= SCROLLED_ROWS_MAX) break;
    for (let c = 0; c < rect.cols; c += 1) {
      const i = from * rect.cols + c;
      s.put(rect.col + c, rect.row + r, cells.glyph[i] as number, cells.fg[i] as number, cells.bg[i] as number);
    }
  }
  // What the panel recorded over them, in its order: a mark whole in view, a click or a tooltip cut to the rows in view.
  const drow = rect.row - top;
  const end = rect.row + visible;
  for (const m of on.marks) {
    const r = shifted(m.rect, rect.col, drow);
    if (r.row >= rect.row && r.row + r.rows <= end) s.mark({ ...m, rect: r });
  }
  for (const h of on.hits) {
    const r = clipRows(shifted(h.rect, rect.col, drow), rect.row, end);
    if (r !== null) s.hit(r, h.action);
  }
  for (const b of on.scrollbars) {
    const r = clipRows(shifted(b.rect, rect.col, drow), rect.row, end);
    if (r !== null) s.scrollbar(r, (row) => b.set(row - drow));
  }
  for (const tip of on.tooltips) {
    const r = clipRows(shifted(tip.rect, rect.col, drow), rect.row, end);
    if (r !== null) s.tooltip(r, tip.text, tip.box === false ? { box: false } : {});
  }
  if (!scrolls(view)) return;
  // The scrollbar in the last column: a press on the track jumps there, a drag along it follows the pointer.
  const track = { col: rect.col + rect.cols - 1, row: rect.row, cols: 1, rows: visible };
  const most = lines - visible;
  const thumbRow = Math.floor((view.scroll * (visible - 1)) / Math.max(1, most));
  const jump = (r: number): void => {
    const at = Math.max(0, Math.min(visible - 1, r));
    view.scroll = Math.round((at * most) / Math.max(1, visible - 1));
  };
  s.mark({ kind: 'scrollbar', rect: track, at: view.scroll, of: lines });
  for (let r = 0; r < visible; r += 1) {
    s.put(track.col, track.row + r, s.glyphs.index(r === thumbRow ? '█' : '│'), t.border, t.black);
    s.hit({ col: track.col, row: track.row + r, cols: 1, rows: 1 }, () => jump(r));
  }
  s.scrollbar(track, (row) => jump(row - track.row));
}
