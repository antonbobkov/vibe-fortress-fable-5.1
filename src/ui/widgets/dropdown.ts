/**
 * `Dropdown` (24 § Concepts › Widget): a closed field `[ value ▼ ]` that opens into a list of
 * options below it, the highlighted one marked `▶` (the presets menu of `ui-screens/embark.md`:
 * "Balanced, Miner's Guild, Farmstead, Warband, each with its one-line description and total").
 */

import type { KeyPress } from '@platform/input';
import type { Surface } from '../surface';
import { label } from './label';

export interface DropdownOption {
  readonly id: string;
  readonly label: string;
  readonly detail?: string;
  /** The label in the dim colour: an option that is there but will not serve (a crop that cannot grow). */
  readonly dim?: boolean;
  /** The detail in the bad colour, saying why, in place of the dim of a plain detail. */
  readonly detailBad?: boolean;
}

export interface DropdownState {
  open: boolean;
  highlighted: number;
}

/**
 * A key on an open dropdown: `↑`/`↓` move, `Enter` chooses, `Esc` closes. Returns the chosen id,
 * `'handled'` for a key it used, or `null`.
 */
export function dropdownKey(state: DropdownState, options: readonly DropdownOption[], key: KeyPress): string | 'handled' | null {
  if (!state.open) return null;
  if (key.key === '↑' || key.key === '↓') {
    const d = key.key === '↑' ? -1 : 1;
    state.highlighted = (state.highlighted + d + options.length) % Math.max(1, options.length);
    return 'handled';
  }
  if (key.key === 'Esc') {
    state.open = false;
    return 'handled';
  }
  if (key.key === 'Enter') {
    const chosen = options[state.highlighted];
    state.open = false;
    return chosen === undefined ? 'handled' : chosen.id;
  }
  return null;
}

/** Draw the dropdown; returns the rows used (1 closed, 1 + options open). The open list may be wider than the field. */
export function dropdown(
  s: Surface,
  col: number,
  row: number,
  width: number,
  value: string,
  options: readonly DropdownOption[],
  state: DropdownState,
  onChoose: (id: string) => void,
  onToggle: () => void,
  listWidth: number = width,
): number {
  const t = s.theme;
  const inner = Math.max(1, width - 6);
  // A value that does not fit ends with `»` and has the whole as its tooltip.
  const chars = Array.from(value);
  const cut = chars.length > inner;
  const shown = (cut ? `${chars.slice(0, inner - 1).join('')}»` : value).padEnd(inner);
  s.text(col, row, `[ ${shown} ▼ ]`, t.value);
  s.mark({ kind: 'button', rect: { col, row, cols: width, rows: 1 }, state: state.open ? 'hot' : 'normal' });
  if (cut) s.tooltip({ col, row, cols: width, rows: 1 }, value);
  s.hit({ col, row, cols: width, rows: 1 }, onToggle);
  if (!state.open) return 1;
  // The open list lies over what the screen drew under it: none of that shows through; in graphics
  // mode it is framed and shadowed as a tooltip box is, so its end shows over a panel (24 › Marks).
  s.mark({ kind: s.mode === 'graphics' ? 'tooltip' : 'cover', rect: { col, row: row + 1, cols: listWidth, rows: options.length } });
  options.forEach((option, index) => {
    const r = row + 1 + index;
    s.fill({ col, row: r, cols: listWidth, rows: 1 }, t.panelBg);
    const mark = index === state.highlighted ? '▶ ' : '  ';
    s.mark({ kind: 'row', rect: { col, row: r, cols: listWidth, rows: 1 }, selected: index === state.highlighted, marked: false });
    const n = label(s, col, r, `${mark}${option.label}`, { bg: t.panelBg, width: listWidth, ...(option.dim === true ? { fg: t.dim } : {}) });
    if (option.detail !== undefined) label(s, col + n + 1, r, option.detail, { fg: option.detailBad === true ? t.bad : t.dim, bg: t.panelBg, width: Math.max(1, listWidth - n - 1), keys: false });
    s.hit({ col, row: r, cols: listWidth, rows: 1 }, () => onChoose(option.id));
  });
  return 1 + options.length;
}
