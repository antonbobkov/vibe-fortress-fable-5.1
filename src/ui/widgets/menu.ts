/**
 * `Menu` (24 § Concepts › Widget): a vertical list of `[k] Label` entries with a `▶` marking the
 * selection, as the main menu draws it (`ui-screens/menus-and-world.md` § Main menu). Hidden
 * entries take no row; disabled ones are dim and cannot be chosen. In graphics mode the entries'
 * words start in one column, after the widest key.
 */

import type { Surface } from '../surface';
import { writtenKeycap } from './button';
import { drawnCols, label } from './label';

export interface MenuItem {
  readonly id: string;
  readonly key: string;
  readonly label: string;
  /** Extra text after the label, dimmed (`Continue   (Emberhall · Year 2)`). */
  readonly detail?: string;
  readonly hidden?: boolean;
  readonly enabled?: boolean;
}

export const MENU_MARK = '▶';

/** The entries a menu shows, in order. */
export function visibleItems(items: readonly MenuItem[]): MenuItem[] {
  return items.filter((i) => i.hidden !== true);
}

/**
 * Move a selection by `delta` over the visible, enabled entries, wrapping; returns the new id.
 */
export function moveSelection(items: readonly MenuItem[], selected: string, delta: number): string {
  const choices = visibleItems(items).filter((i) => i.enabled !== false);
  if (choices.length === 0) return selected;
  const at = Math.max(0, choices.findIndex((i) => i.id === selected));
  const next = (((at + delta) % choices.length) + choices.length) % choices.length;
  return (choices[next] as MenuItem).id;
}

export function menu(
  s: Surface,
  col: number,
  row: number,
  items: readonly MenuItem[],
  selected: string,
  onChoose: (id: string) => void,
): number {
  let r = row;
  const shown = visibleItems(items);
  const keyCols = (item: MenuItem): number => (item.enabled !== false ? drawnCols(s, `[${item.key}]`) : Array.from(`[${item.key}]`).length);
  // Graphics mode: the words start in one column whatever the keys' widths (a `[r]` cap above `[S-s]` ones).
  const widest = s.mode === 'graphics' ? Math.max(0, ...shown.map(keyCols)) : 0;
  for (const item of shown) {
    const enabled = item.enabled !== false;
    if (item.id === selected) s.text(col, r, MENU_MARK, s.theme.key);
    const caption = `[${item.key}]${' '.repeat(Math.max(0, widest - keyCols(item)))} ${item.label}`;
    const detail = item.detail === undefined ? '' : `   ${item.detail}`;
    // The row's cells are the ones a click on it reaches: the `▶`, the caption and the detail.
    const drawn = (enabled ? drawnCols(s, caption) : Array.from(caption).length) + Array.from(detail).length;
    s.mark({ kind: 'row', rect: { col, row: r, cols: drawn + 2, rows: 1 }, selected: item.id === selected, marked: false });
    const n = enabled ? label(s, col + 2, r, caption) : s.text(col + 2, r, caption, s.theme.dim);
    if (!enabled) writtenKeycap(s, col + 2, r, item.key);
    let width = n;
    if (item.detail !== undefined) width += s.text(col + 2 + n, r, detail, s.theme.dim);
    if (enabled) s.hit({ col, row: r, cols: width + 2, rows: 1 }, () => onChoose(item.id));
    r += 1;
  }
  return r - row;
}
