/**
 * `List` (24 § Concepts › Widget; § Panels: "Lists show at most the visible rows with a scrollbar
 * glyph column; selection is inverted"). The rows are text; the last column of the rectangle is
 * the scrollbar (`│` track, `█` thumb) when the rows do not fit. Each drawn row is a `row` mark
 * and the track a `scrollbar` mark (24 § Graphical interface › Marks).
 */

import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { Surface } from '../surface';
import { label } from './label';

export interface ListState {
  selected: number;
  scroll: number;
}

/**
 * Keeps a list's cursor on its row while the rows above it come and go: what the player looked at is what the
 * next key acts on. `follow` is asked with the rows' keys whenever the panel works them out; a cursor that was moved
 * since stays where it was put, and one whose row is gone stays at its place in the list.
 */
export class CursorHold<K> {
  private held: { readonly key: K; readonly index: number } | null = null;

  /** `find` tells where a key's row is now, for rows that are not named by one thing alone. */
  follow(state: ListState, keys: readonly K[], find: (key: K) => number = (key) => keys.indexOf(key)): void {
    const was = this.held;
    if (was !== null && was.index === state.selected && keys[was.index] !== was.key) {
      const at = find(was.key);
      if (at >= 0) {
        state.scroll = Math.max(0, state.scroll + at - was.index);
        state.selected = at;
      }
    }
    const key = keys[state.selected];
    this.held = key === undefined ? null : { key, index: state.selected };
  }

  /** The list is another one now (a tab, another order of its rows): the cursor keeps its place, not its row. */
  release(): void { this.held = null; }
}

/** Keep the selection inside the rows and visible in a window of `height` rows. */
export function clampList(state: ListState, count: number, height: number): void {
  state.selected = count === 0 ? 0 : Math.max(0, Math.min(count - 1, state.selected));
  const maxScroll = Math.max(0, count - height);
  if (state.selected < state.scroll) state.scroll = state.selected;
  if (state.selected >= state.scroll + height) state.scroll = state.selected - height + 1;
  state.scroll = Math.max(0, Math.min(maxScroll, state.scroll));
}

export function list(
  s: Surface,
  rect: Rect,
  rows: readonly string[],
  state: ListState,
  onSelect?: (index: number) => void,
  /** Whether a row is marked (a multi-selection's `Space`); the panel draws the mark in its text. */
  marked?: (index: number) => boolean,
  /** A row's colour, when it is not the text's. */
  colorOf?: (index: number) => Rgb | undefined,
): void {
  clampList(state, rows.length, rect.rows);
  const scrollbar = rows.length > rect.rows;
  const width = scrollbar ? rect.cols - 1 : rect.cols;
  for (let r = 0; r < rect.rows; r += 1) {
    const index = state.scroll + r;
    const row = rect.row + r;
    s.fill({ col: rect.col, row, cols: width, rows: 1 }, s.theme.black);
    if (index >= rows.length) continue;
    const cells = { col: rect.col, row, cols: width, rows: 1 };
    s.mark({ kind: 'row', rect: cells, selected: index === state.selected, marked: marked?.(index) ?? false });
    const fg = colorOf?.(index);
    label(s, rect.col, row, rows[index] as string, { width, ...(fg === undefined ? {} : { fg }) });
    if (index === state.selected) s.invert(cells);
    if (onSelect !== undefined) s.hit(cells, () => onSelect(index));
  }
  if (scrollbar) scrollTrack(s, { col: rect.col + rect.cols - 1, row: rect.row, cols: 1, rows: rect.rows }, rows.length, rect.rows, state);
}

/** A list's scrollbar in `track`, one column wide: `of` rows in all, `shown` of them in view (each may be several cells tall). */
export function scrollTrack(s: Surface, track: Rect, of: number, shown: number, state: ListState): void {
  const line = s.glyphs.index('│');
  const thumb = s.glyphs.index('█');
  const maxScroll = Math.max(0, of - shown);
  const thumbRow = Math.floor((state.scroll * (track.rows - 1)) / Math.max(1, maxScroll));
  // A press on the track jumps the list to that place and a drag along it follows the pointer; the
  // scroll is proportional to the pointer's row and the selection stays inside the window.
  const jump = (r: number): void => {
    const at = Math.max(0, Math.min(track.rows - 1, r));
    state.scroll = Math.round((at * maxScroll) / Math.max(1, track.rows - 1));
    state.selected = Math.max(state.scroll, Math.min(state.scroll + shown - 1, state.selected));
  };
  const tall = track.rows / shown;
  s.mark({ kind: 'scrollbar', rect: track, at: state.scroll * tall, of: of * tall });
  for (let r = 0; r < track.rows; r += 1) {
    s.put(track.col, track.row + r, r === thumbRow ? thumb : line, s.theme.border, s.theme.black);
    s.hit({ col: track.col, row: track.row + r, cols: 1, rows: 1 }, () => jump(r));
  }
  s.scrollbar(track, (row) => jump(row - track.row));
}
