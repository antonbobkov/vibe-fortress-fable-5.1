/**
 * `Number` (24 § Concepts › Widget): `[-] n [+]`, as the embark screen draws skills and quantities
 * (`ui-screens/embark.md`: "`▶ Mining [-] 5 [+]`", "`Iron pick 108 ☼ [-] 2 [+] = 216`"). "The
 * `max` per entry disables `[+]` at the limit": a control at its bound is drawn dim and does
 * nothing.
 */

import type { Rgb } from '@render/palette';
import type { Surface } from '../surface';
import { writtenKeycap } from './button';
import { label } from './label';

export interface NumberOptions {
  readonly min?: number;
  readonly max?: number;
  /** Cells the value is right-aligned in; the value's own width by default. */
  readonly width?: number;
  /** The value's colour; the theme's value colour by default. */
  readonly fg?: Rgb;
  /** What the number is of, when another's may come to stand in its cells: a button held down then goes on with this one alone. */
  readonly id?: string;
}

/** Draw `[-] n [+]`; returns the cells written. `onChange` gets −1 or +1. */
export function numberField(
  s: Surface,
  col: number,
  row: number,
  value: number,
  onChange: (delta: number) => void,
  options: NumberOptions = {},
): number {
  const t = s.theme;
  const canDown = options.min === undefined || value > options.min;
  const canUp = options.max === undefined || value < options.max;
  // A control at its bound is a disabled button: its key a dim key cap in graphics mode.
  const dim = (at: number, key: string): number => {
    s.mark({ kind: 'button', rect: { col: at, row, cols: 3, rows: 1 }, key, state: 'disabled' });
    writtenKeycap(s, at, row, key);
    return s.text(at, row, `[${key}]`, t.dim);
  };
  const name = options.id ?? `${col}:${row}`;
  let c = col;
  const minus = canDown ? label(s, c, row, '[-]') : dim(c, '-');
  if (canDown) s.step({ col: c, row, cols: 3, rows: 1 }, `${name}:down`, () => onChange(-1));
  c += minus + 1;
  const text = String(value);
  const width = Math.max(options.width ?? text.length, text.length);
  c += s.text(c + width - text.length, row, text, options.fg ?? t.value) + (width - text.length) + 1;
  const plus = canUp ? label(s, c, row, '[+]') : dim(c, '+');
  if (canUp) s.step({ col: c, row, cols: 3, rows: 1 }, `${name}:up`, () => onChange(1));
  c += plus;
  return c - col;
}
