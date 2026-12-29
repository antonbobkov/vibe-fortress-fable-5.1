/**
 * The question when the time of a muster is up and somebody has not come (`ui-screens/menus-and-world.md` § Somebody
 * is missing; 27 § The muster): who, and what keeps each of them; the fight tried again for those who are there; go
 * without them, wait a day, or call it off. The hall stands still behind it, so what it says is so when it is answered.
 */

import type { Command } from '@core/commands';
import type { ReaderSet } from '@core/readers';
import type { Reckoner } from '@core/reckoning';
import type { Registry } from '@core/registry';
import { normalizeKey, type KeyPress } from '@platform/input';
import { SORTIE_MIN_FIGHTERS, type SortieOrder, type SortiesReader, type SortieView } from '@systems/sorties';
import { markPortrait } from '../graphical/portraits';
import type { KeyContext } from '../keymap';
import { capitalize } from '../messages';
import { graphics } from '../panels/gfx';
import { clickHit, type CellPointer, type Screen } from '../screen';
import { calledName, calledNames, dwarvesOf, goneAgain, missingWhy, orderOfHere } from '../sorties/muster-words';
import { drawTrials } from '../sorties/trials-view';
import { sortieDate, sortieTitle } from '../sorties/words';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { button, label, wrapHang, wrapLabel } from '../widgets';

export interface MusterHost {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  submit(command: Command): void;
  /** Closed; `answered`: with a word to those who wait. */
  back(answered: boolean): void;
  /** The trial fights of those who have come. */
  readonly reckoner?: Reckoner<SortieOrder>;
}

const WIDTH = 72;
/** The most of the missing who get a row each. */
const ROWS_MOST = 10;

/** The raid that waits for the player's word; undefined for none. */
export function musterAsked(readers: ReaderSet): SortieView | undefined {
  const sortie = readers.has('27') ? readers.of<SortiesReader>('27').current() : undefined;
  return sortie?.muster?.asks === undefined ? undefined : sortie;
}

export class MusterScreen implements Screen {
  readonly id = 'muster' as const;
  private last: Surface | null = null;
  private trying = false;

  constructor(private readonly host: MusterHost) {}

  translatedKeys(): readonly KeyContext[] { return ['muster']; }
  captionKeys(): readonly KeyContext[] { return ['muster']; }

  /** Whether those who have come are enough to go. */
  private enough(sortie: SortieView): boolean {
    const here = sortie.muster?.here ?? [];
    return sortie.members.filter((id) => here.includes(id)).length >= (sortie.order.way === 'scout' ? 1 : SORTIE_MIN_FIGHTERS);
  }

  answer(what: 'go' | 'wait' | 'off'): void {
    const sortie = musterAsked(this.host.readers);
    if (sortie?.muster !== undefined) {
      if (what === 'go' && !this.enough(sortie)) return;
      if (what === 'off') this.host.submit({ type: 'CancelSortie', sortieId: sortie.id });
      else this.host.submit({ type: 'AnswerMuster', sortieId: sortie.id, answer: what, without: what === 'go' ? sortie.muster.missing.map((m) => m.id) : [] });
    }
    this.host.back(true);
  }

  /** As the send screen: its trials want the processor. */
  calm(): boolean {
    return this.trying;
  }

  key(press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const key = normalizeKey(press.key).toLowerCase();
    if (key === 'y') this.answer('go');
    else if (key === 'w') this.answer('wait');
    else if (key === 'n') this.answer('off');
    else if (key === 'esc') this.host.back(false);
    else return false;
    return true;
  }

  pointerDown(p: CellPointer): void {
    clickHit(this.last, p);
  }

  draw(s: Surface): void {
    this.last = s;
    const sortie = musterAsked(this.host.readers);
    if (sortie?.muster?.asks === undefined) return;
    const { strings } = this.host;
    const { here, missing, asks } = sortie.muster;
    const t = s.theme;
    const big = graphics(s);
    const width = Math.min(WIDTH, s.cols - 4);
    const inner = width - 4;
    const enough = this.enough(sortie);
    const order = orderOfHere(sortie, here);
    const r = order.way === 'scout' || !enough ? null : this.host.reckoner?.look(order) ?? null;
    this.trying = r !== null && r.run < r.of;
    const title = sortieTitle(this.host, sortie.order);
    const head = strings.get('ui.muster.missing', { names: capitalize(calledNames(this.host, missing.map((m) => m.id))), n: missing.length });
    const rows = missing.slice(0, ROWS_MOST);
    const each = big ? 2 : 1;
    const went = dwarvesOf(sortie, here).length;
    const of = sortie.members.length + sortie.hands.length;
    const gone = goneAgain(sortie);
    const wait = strings.get(sortie.state === 'mustering' ? 'ui.muster.at_depot' : 'ui.muster.at_edge', { n: went, of, again: gone === 0 ? '' : strings.get('ui.muster.gone_again', { n: gone }) });
    const off = strings.get('ui.muster.no_word', { date: sortieDate(strings, asks) });
    // The trials take what they need; they are drawn last but one, so the box is measured with room for all they may say.
    const trials = r === null ? 0 : 13;
    const tall = 2 + wrapHang(head, inner, 0).length + 1 + rows.length * each + 1 + wrapHang(wait, inner, 0).length + 1 + trials + wrapHang(off, inner, 0).length + 1 + 3;
    const box = { col: Math.floor((s.cols - width) / 2), row: Math.max(0, Math.floor((s.rows - tall) / 2)), cols: width, rows: tall };
    s.fill(box, t.black);
    s.mark({ kind: 'panel', rect: box, title });
    if (!big) frame(s, box);
    label(s, box.col + 2, box.row, title, { fg: t.key, keys: false });
    const col = box.col + 2;
    let row = box.row + 2;
    row += wrapLabel(s, col, row, head, { fg: t.alert, width: inner, keys: false }) + 1;
    for (const m of rows) {
      const at = big ? 3 : 0;
      if (big && m.why !== 'dead') markPortrait(s, this.host, { col, row, cols: 2, rows: 2 }, m.id);
      label(s, col + at, row, capitalize(calledName(this.host, m.id)), { width: 28, keys: false });
      label(s, col + at + 30, row, missingWhy(this.host, m), { fg: t.value, width: inner - at - 30, keys: false });
      row += each;
    }
    row += 1;
    row += wrapLabel(s, col, row, wait, { fg: t.value, width: inner, keys: false }) + 1;
    if (r !== null) row = Math.max(row + trials, drawTrials(s, { col, row, cols: inner }, r, this.host, order) + 1);
    row = Math.max(row, box.row + box.rows - 4 - wrapHang(off, inner, 0).length);
    row += wrapLabel(s, col, row, off, { fg: t.dim, width: inner, keys: false }) + 1;
    let x = col;
    x += button(s, x, row, 'y', strings.get(enough ? 'ui.muster.key.go' : 'ui.muster.key.too_few', { n: went }), () => this.answer('go'), { enabled: enough }) + 2;
    x += button(s, x, row, 'w', strings.get('ui.muster.key.wait'), () => this.answer('wait')) + 2;
    button(s, x, row, 'n', strings.get('ui.muster.key.off'), () => this.answer('off'));
  }
}

/** A box of lines (glyph mode). */
function frame(s: Surface, r: { readonly col: number; readonly row: number; readonly cols: number; readonly rows: number }): void {
  const put = (col: number, row: number, ch: string): void => s.put(col, row, s.glyphs.index(ch), s.theme.border, s.theme.black);
  const right = r.col + r.cols - 1;
  const foot = r.row + r.rows - 1;
  for (let col = r.col; col <= right; col += 1) [r.row, foot].forEach((row) => put(col, row, '─'));
  for (let row = r.row; row <= foot; row += 1) [r.col, right].forEach((col) => put(col, row, row === r.row ? (col === r.col ? '┌' : '┐') : row === foot ? (col === r.col ? '└' : '┘') : '│'));
}
