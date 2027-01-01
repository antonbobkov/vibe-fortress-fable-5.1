/**
 * `Text` (24 § Concepts › Widget): a single-line text field drawn `[ value________ ]`
 * (`Seed  [ coldmere-4471________ ]`, `Fortress name [ Emberhall__________ ]`). A focused field
 * shows the caret as an inverted cell after the text, or its whole text inverted while selected.
 * Editing is by key: printable characters append, `Backspace` deletes. Its cells are a `field` mark (24 § Graphical interface › Marks): in
 * graphics mode a sunken trough stands for the brackets and the `_` fill.
 */

import type { KeyPress } from '@platform/input';
import type { Surface } from '../surface';

export interface TextFieldState {
  value: string;
  focused: boolean;
  /** The whole text is selected (`Ctrl+A` in a panel filter): drawn inverted in place of the caret. */
  readonly selected?: boolean;
  readonly maxLength: number;
}

/** The keymap's names of the arrow keys (`platform/input.ts`): they move, they type nothing. */
const ARROW_KEYS = ['←', '→', '↑', '↓'];

/**
 * The character a key event types, or null (24 § Rules, text input): a key whose `key` is one
 * printable character, `Space` being a space. Control (Cc), format (Cf), private-use (Co) and
 * unassigned (Cn) code points are refused, and so are the arrow keys, whose names are one character
 * (`←`, `→`, `↑`, `↓`); a character the font lacks is accepted and drawn `?`.
 */
export function typedChar(key: string): string | null {
  const ch = key === 'Space' ? ' ' : key;
  if (Array.from(ch).length !== 1 || ARROW_KEYS.includes(ch)) return null;
  return /[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/u.test(ch) ? null : ch;
}

/** A name as stored: trimmed, every run of spaces one space. */
export function normalizeName(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** A key press on a focused field; returns whether it was consumed. */
export function editText(state: TextFieldState, key: KeyPress): boolean {
  if (!state.focused) return false;
  if (key.key === 'Backspace') {
    state.value = Array.from(state.value).slice(0, -1).join('');
    return true;
  }
  if (key.ctrl || key.alt || key.meta) return false;
  const ch = typedChar(key.key);
  if (ch === null) return false;
  if (Array.from(state.value).length >= state.maxLength) return true;
  state.value += ch;
  return true;
}

/** Draw `[ value___ ]` in `width` cells of content; returns the cells written. */
export function textField(s: Surface, col: number, row: number, width: number, state: TextFieldState, onFocus?: () => void): number {
  const t = s.theme;
  const chars = Array.from(state.value);
  const shown = chars.slice(Math.max(0, chars.length - width + 1));
  const total = width + 4;
  s.mark({ kind: 'field', rect: { col, row, cols: total, rows: 1 }, focused: state.focused, fill: Math.max(0, width - shown.length) });
  s.text(col, row, '[ ', t.border);
  for (let k = 0; k < width; k += 1) {
    const ch = shown[k];
    s.put(col + 2 + k, row, s.glyphs.index(ch ?? '_'), ch === undefined ? t.dim : t.value, t.black);
  }
  s.text(col + 2 + width, row, ' ]', t.border);
  if (state.focused && state.selected === true && shown.length > 0) {
    s.invert({ col: col + 2, row, cols: Math.min(shown.length, width), rows: 1 });
  } else if (state.focused) {
    const caret = Math.min(shown.length, width - 1);
    s.invert({ col: col + 2 + caret, row, cols: 1, rows: 1 });
  }
  if (onFocus !== undefined) s.hit({ col, row, cols: total, rows: 1 }, onFocus);
  return total;
}
