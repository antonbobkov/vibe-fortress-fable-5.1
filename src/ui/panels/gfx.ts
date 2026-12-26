/**
 * The sidebar panels' graphics-mode pictures (24 § Graphical interface › Graphical layouts): an icon
 * in the blank cell before a row, a portrait there, and the marks of a list's rows. Every helper does
 * nothing in glyph mode, so a panel calls it unguarded and glyph mode's cells and marks stay as they
 * were.
 *
 * A panel draws its rows from `rect.col + 1`, so the cell before them (`rect.col`) is blank in both
 * modes: in graphics mode it holds the row's picture, and nothing else of the layout moves.
 */

import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { Surface } from '../surface';
import type { SpriteKey } from '../ui-marks';
import { markPortrait } from '../graphical/portraits';
import { drawIcon, type IconCell } from './building';
import type { PanelContext } from './context';

/** The panels the interface's icons picture (`icon:panel/<id>`); the others (a workshop, a building, the depot, Debug) have none. */
const PANEL_ICONS: ReadonlySet<string> = new Set(['animals', 'build', 'calendar', 'civilizations', 'designate', 'help', 'jobs', 'labors', 'log', 'look',
  'military', 'mood', 'orders', 'overlays', 'population', 'sorties', 'stocks', 'threats', 'units', 'zones']);

/** A panel's picture, before its title in graphics mode, or null. */
export function panelIcon(id: string): SpriteKey | null {
  return PANEL_ICONS.has(id) ? `icon:panel/${id}` : null;
}

/** Whether the surface draws for graphics mode. */
export function graphics(s: Surface): boolean {
  return s.mode === 'graphics';
}

/**
 * A picture in one cell: an interface icon (`icon:<group>/<id>`, a key alone, drawn in its own
 * colours over a blank cell) or a content row's picture (an `IconCell`, its glyph written in the cell
 * in its colour, which the painter tints a grey picture by and shows when the atlas has no art).
 */
export function cellIcon(s: Surface, col: number, row: number, icon: SpriteKey | IconCell | null): void {
  if (!graphics(s) || icon === null) return;
  if (typeof icon === 'string') s.mark({ kind: 'icon', rect: { col, row, cols: 1, rows: 1 }, sprite: icon });
  else drawIcon(s, col, row, icon);
}

/** A creature's portrait in one cell, its name as the cell's tooltip. */
export function cellPortrait(s: Surface, ctx: Pick<PanelContext, 'readers' | 'registry'>, col: number, row: number, id: EntityId, name?: string): void {
  if (!graphics(s) || id === 0) return;
  const rect = { col, row, cols: 1, rows: 1 };
  markPortrait(s, ctx, rect, id);
  if (name !== undefined && name !== '') s.tooltip(rect, name);
}

/** A drawn row of a list that draws its rows by hand: its selection as brass, its mark as a tick. */
export function rowMark(s: Surface, rect: Rect, selected: boolean, marked = false): void {
  if (graphics(s)) s.mark({ kind: 'row', rect, selected, marked });
}

/** A one-cell box (`■`/`□`, `■`/`∙`): a socket in its cell's colour, a plate in it when on. */
export function cellToggle(s: Surface, col: number, row: number, on: boolean): void {
  if (graphics(s)) s.mark({ kind: 'toggle', rect: { col, row, cols: 1, rows: 1 }, on });
}

/** A hand-drawn scrollbar's track: `at` the first row shown, `of` the rows in all. */
export function scrollMark(s: Surface, rect: Rect, at: number, of: number): void {
  if (graphics(s)) s.mark({ kind: 'scrollbar', rect, at, of });
}

/**
 * The pictures of a `table`'s or `list`'s visible rows, one in column `col` of each: `rows` is the
 * list's first row on screen (a table's is one under its header), `height` how many it shows and
 * `scroll` the first index shown.
 */
export function listIcons(s: Surface, col: number, rows: number, height: number, scroll: number, count: number, iconOf: (index: number) => SpriteKey | IconCell | null): void {
  if (!graphics(s)) return;
  for (let r = 0; r < height && scroll + r < count; r += 1) cellIcon(s, col, rows + r, iconOf(scroll + r));
}
