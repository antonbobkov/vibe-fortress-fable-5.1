/**
 * `Tabs` (24 § Concepts › Widget): a row of `[k] Label` captions separated by three spaces, the
 * active one inverted (`[1] Dwarves   [2] Supplies   [3] Animals`, `ui-screens/embark.md`).
 */

import type { Surface } from '../surface';
import type { SpriteKey } from '../ui-marks';
import { drawnCols, label } from './label';
import { UI_NORMAL_SPACING } from '../constants';

export interface TabSpec {
  readonly key: string;
  readonly label: string;
  /** The tab's picture in graphics mode (`icon:panel/<id>`): drawn in the tab's first cell, before its caption. */
  readonly icon?: SpriteKey;
}

/** Draw the tabs; returns the cells written. */
export function tabs(
  s: Surface,
  col: number,
  row: number,
  items: readonly TabSpec[],
  active: number,
  onChoose: (index: number) => void,
  spacing = UI_NORMAL_SPACING,
): number {
  let c = col;
  items.forEach((item, index) => {
    if (index > 0) c += spacing;
    const caption = `[${item.key}] ${item.label}`;
    // Graphics mode: a tab with a picture takes two cells more, the picture and a blank, before its caption.
    const lead = s.mode === 'graphics' && item.icon !== undefined ? 2 : 0;
    s.mark({ kind: 'tab', rect: { col: c, row, cols: lead + drawnCols(s, caption), rows: 1 }, active: index === active, ...(lead > 0 ? { icon: item.icon } : {}) });
    if (lead > 0) s.fill({ col: c, row, cols: lead, rows: 1 }, s.theme.black);
    const n = lead + label(s, c + lead, row, caption);
    const rect = { col: c, row, cols: n, rows: 1 };
    if (index === active) s.invert(rect);
    s.hit(rect, () => onChoose(index));
    c += n;
  });
  return c - col;
}
