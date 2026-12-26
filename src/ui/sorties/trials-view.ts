/** The trial fights drawn (`ui-screens/menus-and-world.md` § Sending a raid, *The trial fights*): the send screen's, and the question's when somebody is missing. */

import type { Reckoning, Spread } from '@core/reckoning';
import type { Rgb } from '@render/palette';
import type { SortieOrder } from '@systems/sorties';
import { graphics } from '../panels/gfx';
import type { Surface } from '../surface';
import { label, wrapLabel } from '../widgets';
import { spreadText, takesAlive, takingsText, trialsText, turnsEarly, unseenText } from './send-words';
import type { SortieWords } from './words';

/** Lamps in a row: 48 are three rows of 16. */
const LAMPS_ACROSS = 16;
/** Rows of what comes and goes as the trials end: a long list of goods, what it is worth, what no trial showed. */
const ROWS_TO_COME = 7;

/** The rows to keep free for the trials of an order from the first, so that nothing under them moves as they end. */
export const trialsRows = (r: Reckoning): number => 1 + Math.ceil(r.ends.length / LAMPS_ACROSS) + 2 + 4 + ROWS_TO_COME;

/**
 * A lamp for each trial, those that were won first, then those that turned back, then those that were lost, so that
 * the odds are read at a glance; the ones still to come are dark. Then what the trials cost and brought, each in its
 * place from the start and left open until the trials can say something; `trade`: what that is worth. The row after it.
 */
export function drawTrials(s: Surface, top: { readonly col: number; readonly row: number; readonly cols: number }, r: Reckoning, ctx: SortieWords, order: Pick<SortieOrder, 'place' | 'way'>, trade: { readonly text: string; readonly poor: boolean } = { text: '', poor: false }): number {
  const { col, cols } = top;
  let { row } = top;
  const { strings } = ctx;
  const t = s.theme;
  row += wrapLabel(s, col, row, trialsText(strings, r, order.way), { fg: t.value, width: cols, keys: false });
  const wide = Math.max(1, Math.floor(cols / LAMPS_ACROSS));
  r.ends.forEach((_, k) => {
    const fg = k < r.won ? t.good : k < r.won + r.turnedBack ? t.alert : k < r.run ? t.bad : t.dim;
    const at = { col: col + (k % LAMPS_ACROSS) * wide, row: row + Math.floor(k / LAMPS_ACROSS), cols: wide, rows: 1 };
    const lit = k < r.run;
    for (let c = 0; c < wide; c += 1) s.put(at.col + c, at.row, s.glyphs.index(c === wide - 1 && wide > 1 && !graphics(s) ? ' ' : lit ? (graphics(s) ? '█' : '■') : '░'), fg, t.black);
    if (graphics(s)) s.mark({ kind: 'toggle', rect: at, on: lit, look: 'lamp' });
  });
  row += Math.ceil(r.ends.length / LAMPS_ACROSS);
  let x = col;
  for (const [key, n, fg] of [['won', r.won, t.good], ['turned_back', r.turnedBack, t.alert], ['lost', r.lost, t.bad]] as const) x += label(s, x, row, strings.get(`ui.send_sortie.count.${key}`, { n }), { fg: r.run === 0 ? t.dim : fg, width: col + cols - x, keys: false }) + 3;
  row += 2;
  const fact = (key: string, text: string, fg: Rgb): void => {
    if (text === '') return;
    const name = strings.get(key);
    label(s, col, row, name, { fg: t.dim, keys: false });
    row += wrapLabel(s, col + 14, row, text, { fg, width: cols - 14, keys: false });
  };
  const said = r.enough || r.rough;
  const spread = (key: string, of: Spread | undefined, fg: (of: Spread) => Rgb): void => {
    if (!said || of === undefined) fact(key, strings.get('ui.send_sortie.not_yet'), t.dim);
    else fact(key, spreadText(strings, of, r.rough), fg(of));
  };
  spread('ui.send_sortie.struck_down', r.down, () => t.text);
  spread('ui.send_sortie.not_home', r.gone, (of) => (of.usual > 0 ? t.bad : of.most > 0 ? t.alert : t.good));
  if (r.taken !== undefined || takesAlive(ctx, order.place)) spread('ui.send_sortie.taken', r.taken ?? { usual: 0, most: 0 }, (of) => (of.usual > 0 ? t.bad : of.most > 0 ? t.alert : t.good));
  const home = said ? takingsText(ctx, r, order.place) || strings.get('ui.send_sortie.nothing') : strings.get('ui.send_sortie.not_yet');
  fact('ui.send_sortie.likely_home', home, said && r.takings.length + r.ours.length > 0 ? t.good : t.dim);
  if (turnsEarly(r)) row += wrapLabel(s, col, row, strings.get('ui.send_sortie.turns_early', { n: r.turnedBack, of: r.run }), { fg: t.alert, width: cols, keys: false });
  if (trade.text !== '') row += wrapLabel(s, col, row, trade.text, { fg: trade.poor ? t.alert : t.good, width: cols, keys: false });
  const unseen = said ? unseenText(strings, r) : '';
  if (unseen !== '') row += wrapLabel(s, col, row, unseen, { fg: t.alert, width: cols, keys: false });
  return row;
}
