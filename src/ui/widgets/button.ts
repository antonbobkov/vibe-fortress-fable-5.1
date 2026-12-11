/**
 * `Button` (24 § Concepts › Widget): `[k] Label`, the accelerator in `text_key`, clickable. A
 * disabled button is drawn in `text_dim` and does nothing ("the Embark button is dim with a reason
 * line", `ui-screens/embark.md`). Its cells are a `button` mark, its key's a `keycap`
 * (24 § Graphical interface › Marks).
 */

import type { Surface } from '../surface';
import { drawnCols, isKeyText, label } from './label';

export interface ButtonOptions {
  readonly enabled?: boolean;
  /** Draw inverted (the focused field of a form). */
  readonly focused?: boolean;
}

/** Draw `[key] text`; returns the cells written. */
export function button(
  s: Surface,
  col: number,
  row: number,
  key: string,
  text: string,
  onPress: () => void,
  options: ButtonOptions = {},
): number {
  const enabled = options.enabled !== false;
  const caption = key.length > 0 ? `[${key}] ${text}` : text;
  // The button's mark goes before its key cap's: a widget's own mark precedes the marks of what it holds.
  const cols = enabled ? drawnCols(s, caption) : Array.from(caption).length;
  s.mark({ kind: 'button', rect: { col, row, cols, rows: 1 }, ...(key.length > 0 ? { key } : {}), state: !enabled ? 'disabled' : options.focused === true ? 'hot' : 'normal' });
  // An enabled caption's key is a key cap through `label`; a dim one is written as it is.
  const n = enabled ? label(s, col, row, caption) : s.text(col, row, caption, s.theme.dim);
  if (!enabled) writtenKeycap(s, col, row, key);
  const rect = { col, row, cols: n, rows: 1 };
  if (options.focused === true) s.invert(rect);
  if (enabled) s.hit(rect, onPress);
  return n;
}

/** The `keycap` mark of a `[key]` written as it is at `(col, row)` (a dim caption, which `label` does not draw). */
export function writtenKeycap(s: Surface, col: number, row: number, key: string): void {
  // As `label` reads a key: at most six characters between the brackets, or a longer key name.
  const n = Array.from(key).length;
  if (n > 0 && isKeyText(key)) s.mark({ kind: 'keycap', rect: { col, row, cols: n + 2, rows: 1 } });
}
