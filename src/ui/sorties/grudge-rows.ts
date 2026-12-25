/**
 * The grudge book drawn (`ui-screens/panels.md` § Our raids): the newest open lines in the panel, and the whole
 * book on a page of its own. A line stands under the mark of the place that has the thing; the chosen one
 * shows the road there. The words are `grudge-words.ts`'s.
 */

import type { GrudgeView } from '@systems/sorties';
import type { PanelContext } from '../panels/context';
import { graphics, rowMark } from '../panels/gfx';
import { placeRoadShort, placeTooFar } from '../place-lines';
import type { Surface } from '../surface';
import { captionButtons, label, separator, wrapLabel } from '../widgets';
import { grudgeDate, grudgeEndText, grudgeText } from './grudge-words';
import { placeMark } from './place-rows';
import { placeOf } from './words';

/** Open lines in the panel, and the lines of the book's page. */
export const GRUDGES_IN_PANEL = 3;
export const GRUDGE_PANEL_LINES = 20;

export interface GrudgeRows {
  readonly lines: readonly GrudgeView[];
  /** Open lines that are not shown. */
  readonly older: number;
}

/** What is shown: the open lines, the newest first; on the book's page the closed ones after them. */
export function grudgeRows(all: readonly GrudgeView[], page: boolean): GrudgeRows {
  const open = all.filter((l) => l.closed === undefined);
  const shown = open.slice(0, page ? GRUDGE_PANEL_LINES : GRUDGES_IN_PANEL);
  const closed = page ? all.filter((l) => l.closed !== undefined).sort((a, b) => (b.closed?.tick ?? 0) - (a.closed?.tick ?? 0) || b.id - a.id) : [];
  return { lines: [...shown, ...closed.slice(0, GRUDGE_PANEL_LINES - shown.length)], older: open.length - shown.length };
}

/** One line under its date, as a ledger has them; the chosen one with its road and what can be sent. Returns the row after. */
function drawLine(s: Surface, col: number, row: number, cols: number, line: GrudgeView, ctx: PanelContext, chosen: boolean): number {
  const t = s.theme;
  const { strings } = ctx;
  const now = ctx.readers.calendar.tick;
  const place = placeOf(ctx, line.place);
  const open = line.closed === undefined;
  const date = grudgeDate(strings, line.tick, now);
  if (chosen) rowMark(s, { col: col - 1, row, cols: cols + 1, rows: 1 }, true);
  if (chosen && !graphics(s)) label(s, col, row, '>', { fg: t.key, keys: false });
  else if (place !== undefined && open) placeMark(s, col, row, place);
  label(s, col + 2, row, date, { fg: chosen ? t.key : t.dim, keys: false });
  row += 1;
  row += wrapLabel(s, col + 2, row, grudgeText(ctx, line, now), { fg: !open ? t.dim : chosen ? t.key : t.text, width: cols - 2, keys: false });
  if (!open) return row + wrapLabel(s, col + 2, row, grudgeEndText(ctx, line, now), { fg: line.closed?.how === 'sold' ? t.alert : t.good, width: cols - 2, keys: false });
  if (!chosen || place === undefined) return row;
  const road = placeRoadShort(strings, place);
  row += wrapLabel(s, col + 2, row, placeTooFar(place) ? strings.get('ui.sorties.round_trip_far', { road }) : road, { fg: t.value, width: cols - 2, keys: false });
  if (ctx.sendSortie === undefined || placeTooFar(place)) return row;
  captionButtons(s, col + 2, row, strings.get('ui.sorties.key.place'), [() => ctx.ownKey?.('Enter'), () => ctx.ownKey?.('s')], { width: cols - 2 });
  return row + 1;
}

export interface GrudgeDrawing {
  readonly page: boolean;
  /** The number of the chosen line; 0 for none. */
  readonly chosen: number;
  readonly choose: (id: number) => void;
  /** Told of the rows the chosen line takes, to bring it into view. */
  readonly at: (first: number, after: number) => void;
}

/** The section, or the page; nothing at all before the first line. Returns the row after. */
export function drawGrudges(s: Surface, col: number, row: number, cols: number, ctx: PanelContext, all: readonly GrudgeView[], small: number, how: GrudgeDrawing): number {
  if (all.length === 0) return row;
  const t = s.theme;
  const { strings } = ctx;
  const { lines, older } = grudgeRows(all, how.page);
  separator(s, col, row, cols, strings.get('ui.grudge.title'));
  row += 1;
  if (all.every((l) => l.closed !== undefined)) row += wrapLabel(s, col, row, strings.get('ui.grudge.all_struck'), { fg: t.good, width: cols, keys: false }) + (how.page ? 1 : 0);
  for (const line of lines) {
    const first = row;
    const on = line.id === how.chosen;
    row = drawLine(s, col, row, cols, line, ctx, on);
    s.hit({ col: col - 1, row: first, cols: cols + 1, rows: on ? 1 : row - first }, () => how.choose(line.id));
    if (on) how.at(first, row);
    if (how.page) row += 1;
  }
  if (older > 0) row += wrapLabel(s, col, row, strings.get('ui.grudge.older', { n: older }), { fg: t.dim, width: cols, keys: false });
  if (how.page && small > 0) row += wrapLabel(s, col, row, strings.get('ui.grudge.small', { n: small }), { fg: t.dim, width: cols, keys: false });
  captionButtons(s, col, row, strings.get(how.page ? 'ui.grudge.key.close' : 'ui.grudge.key.open'), [() => ctx.ownKey?.('g')], { width: cols });
  return row + 2;
}
