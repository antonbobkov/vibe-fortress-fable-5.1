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

/** Graphics mode: the cells a tab's icon adds before its caption, the icon and a blank. */
export const TAB_ICON_COLS = 2;

/**
 * The cells a row of tabs takes as drawn: a tab with an icon two more in graphics mode. `tight`:
 * each caption without its blank after the key cap (`[1]Keys`), for a row a cell or two too wide.
 */
export function tabsWidth(s: Surface, items: readonly TabSpec[], spacing = UI_NORMAL_SPACING, tight = false): number {
  return items.reduce((sum, item, index) => sum + (index > 0 ? spacing : 0) + iconLead(s, item) + drawnCols(s, caption(item, tight)), 0);
}

function caption(item: TabSpec, tight: boolean): string {
  return `[${item.key}]${tight ? '' : ' '}${item.label}`;
}

/** Graphics mode: a tab with a picture takes two cells more, the picture and a blank, before its caption. */
function iconLead(s: Surface, item: TabSpec): number {
  return s.mode === 'graphics' && item.icon !== undefined ? TAB_ICON_COLS : 0;
}

/** Draw the tabs; returns the cells written. `tight` as for `tabsWidth`. */
export function tabs(
  s: Surface,
  col: number,
  row: number,
  items: readonly TabSpec[],
  active: number,
  onChoose: (index: number) => void,
  spacing = UI_NORMAL_SPACING,
  tight = false,
): number {
  let c = col;
  items.forEach((item, index) => {
    if (index > 0) c += spacing;
    const text = caption(item, tight);
    const lead = iconLead(s, item);
    s.mark({ kind: 'tab', rect: { col: c, row, cols: lead + drawnCols(s, text), rows: 1 }, active: index === active, ...(lead > 0 ? { icon: item.icon } : {}) });
    if (lead > 0) s.fill({ col: c, row, cols: lead, rows: 1 }, s.theme.black);
    const n = lead + label(s, c + lead, row, text);
    const rect = { col: c, row, cols: n, rows: 1 };
    if (index === active) s.invert(rect);
    s.hit(rect, () => onChoose(index));
    c += n;
  });
  return c - col;
}
