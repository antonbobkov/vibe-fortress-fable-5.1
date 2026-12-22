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
  /**
   * A second row under the option, in the good colour, two cells in: what the option adds (a preset
   * that brings workshops). The option's mark, hit and highlight cover both rows.
   */
  readonly note?: string;
  /** The note in the dim colour: facts about the option (a crop's days and use) rather than what it adds. */
  readonly noteDim?: boolean;
  /** Graphics mode: pictures (sprite ids) one cell each before the note, in its first cells. */
  readonly noteIcons?: readonly string[];
}

/** Whether an option's detail goes on a row of its own, two cells in: it does not fit after the label (a reason is never cut, 24 § Input model). */
function detailUnder(option: DropdownOption, listWidth: number): boolean {
  return option.detail !== undefined && 2 + Array.from(option.label).length + 1 + Array.from(option.detail).length > listWidth;
}

/** The rows an option takes in an open dropdown: one more for a note, and one more for a detail under its label. */
function optionRows(option: DropdownOption, listWidth: number): number {
  return 1 + (option.note === undefined ? 0 : 1) + (detailUnder(option, listWidth) ? 1 : 0);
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

/**
 * Draw the dropdown; returns the rows used (1 closed, 1 + the options' rows open, one more for a
 * framed list's foot). The open list may be wider than the field.
 */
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
  framed = false,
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
  const listRows = options.reduce((sum, option) => sum + optionRows(option, listWidth), 0);
  s.mark({ kind: s.mode === 'graphics' ? 'tooltip' : 'cover', rect: { col, row: row + 1, cols: listWidth, rows: listRows } });
  let r = row + 1;
  options.forEach((option, index) => {
    const rows = optionRows(option, listWidth);
    const under = detailUnder(option, listWidth);
    s.fill({ col, row: r, cols: listWidth, rows }, t.panelBg);
    const mark = index === state.highlighted ? '▶ ' : '  ';
    s.mark({ kind: 'row', rect: { col, row: r, cols: listWidth, rows }, selected: index === state.highlighted, marked: false });
    const n = label(s, col, r, `${mark}${option.label}`, { bg: t.panelBg, width: listWidth, ...(option.dim === true ? { fg: t.dim } : {}) });
    if (option.detail !== undefined) {
      const at = under ? { col: col + 2, row: r + 1 } : { col: col + n + 1, row: r };
      label(s, at.col, at.row, option.detail, { fg: option.detailBad === true ? t.bad : t.dim, bg: t.panelBg, width: Math.max(1, listWidth - (at.col - col)), keys: false });
    }
    if (option.note !== undefined) {
      const noteRow = r + (under ? 2 : 1);
      const icons = s.mode === 'graphics' ? option.noteIcons ?? [] : [];
      icons.forEach((sprite, k) => s.mark({ kind: 'icon', rect: { col: col + 2 + k, row: noteRow, cols: 1, rows: 1 }, sprite }));
      const noteCol = col + 2 + (icons.length > 0 ? icons.length + 1 : 0);
      label(s, noteCol, noteRow, option.note, { fg: option.noteDim === true ? t.dim : t.good, bg: t.panelBg, width: Math.max(1, listWidth - (noteCol - col)), keys: false });
    }
    s.hit({ col, row: r, cols: listWidth, rows }, () => onChoose(option.id));
    r += rows;
  });
  // Glyph mode, `framed`: a line round the open list (its field is the top edge), so the screen's
  // text beside it never reads as part of an option (the embark screen's presets over the dwarf card).
  if (framed && s.mode !== 'graphics') {
    const edge = (c: number, rr: number, glyph: string): void => {
      if (c >= 0 && c < s.cols && rr >= 0 && rr < s.rows) s.put(c, rr, s.glyphs.index(glyph), t.border, t.panelBg);
    };
    for (let rr = row + 1; rr < row + 1 + listRows; rr += 1) {
      edge(col - 1, rr, '│');
      edge(col + listWidth, rr, '│');
    }
    const foot = row + 1 + listRows;
    edge(col - 1, foot, '└');
    for (let c = col; c < col + listWidth; c += 1) edge(c, foot, '─');
    edge(col + listWidth, foot, '┘');
    return 2 + listRows;
  }
  return 1 + listRows;
}
