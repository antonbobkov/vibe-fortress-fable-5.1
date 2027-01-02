/**
 * The labors panel: `ui-screens/panels.md` § Labors ("click to toggle · shift-click: whole column
 * · [a] all on/off") and `11` § Player-facing behavior. Rows are the dwarves, columns the labors of
 * `labors.json` under two-letter heads; the columns that do not fit scroll with `←`/`→` while the
 * panel is open. A click submits `SetLabor`; a click on a head, or a shift-click, sends the whole
 * column round (`labor-round.ts`); `[a]` turns the selected dwarf's row all on, or off when it is (D-077).
 *
 * The panel is the quick view; `Enter` (or a click on its last row) opens the labor manager, the
 * full-window screen with every column, the priorities and the templates (UI audit M5, D-246).
 * Hovering a column head names the labor in full.
 */

import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import type { Surface } from '../surface';
import { captionButtons, clampList, CursorHold, label, separator, toggleGlyph } from '../widgets';
import { ColumnRounds, headTip, leftAlone, type ColumnCell } from '../labor-round';
import { ownKeyRun, type PanelContext } from './context';
import { dwarvesOf, nameOf } from './units';
import { cellPortrait, cellToggle, graphics, rowMark } from './gfx';

const CELL = 4;
const NAME = 11;
const HEAD = 3;
/** Graphics mode: a column head's picture is this many cells square. */
const PICTURE = 2;

/**
 * The three-letter column heads of the quick grid: the first three letters of a one-word name
 * ("Bre"), the first two of the first word and the initial of the second for a two-word name
 * ("AnC", "AnT"). Two names that would share a head take further letters until they differ.
 */
export function laborHeads(names: readonly string[]): string[] {
  const make = (name: string, extra: number): string => {
    const words = name.split(' ').filter((w) => w !== '');
    const letters = Array.from(words[0] ?? '');
    if (words.length < 2) return letters.slice(0, HEAD + extra).join('');
    const second = Array.from(words[1] as string);
    return letters.slice(0, HEAD - 1).join('') + (second[0] ?? '').toUpperCase() + second.slice(1, 1 + extra).join('');
  };
  const heads = names.map((name) => make(name, 0));
  for (let extra = 1; extra <= 8; extra += 1) {
    const seen = new Map<string, number>();
    for (const head of heads) seen.set(head, (seen.get(head) ?? 0) + 1);
    if (![...seen.values()].some((n) => n > 1)) break;
    names.forEach((name, k) => { if ((seen.get(heads[k] as string) ?? 0) > 1) heads[k] = make(name, extra); });
  }
  return heads;
}

export class LaborsPanel {
  selectedRow = 0;
  firstColumn = 0;
  /** The first dwarf row shown; the grid scrolls to keep the selected row in view (Q13). */
  firstRow = 0;
  /** Where the clicks on the columns' heads stand, while the panel is open. */
  readonly rounds = new ColumnRounds();
  /** The cursor keeps its dwarf while others die, leave or arrive. */
  private readonly hold = new CursorHold<EntityId>();

  /** The dwarves in row order, the cursor brought back to its dwarf's row. */
  rows(ctx: PanelContext): readonly EntityId[] {
    const dwarves = dwarvesOf(ctx);
    const at = { selected: this.selectedRow, scroll: this.firstRow };
    this.hold.follow(at, dwarves);
    this.selectedRow = at.selected;
    this.firstRow = at.scroll;
    return dwarves;
  }

  /** The cursor's dwarf. */
  selected(ctx: PanelContext): EntityId | undefined {
    return this.rows(ctx)[this.selectedRow];
  }

  labors(ctx: PanelContext): string[] {
    return ctx.registry.table<{ id: string }>('labors').ids().slice();
  }

  enabled(ctx: PanelContext, dwarf: EntityId, labor: string): boolean {
    return ctx.readers.has('11') && ctx.readers.of<JobsReader>('11').laborEnabled(dwarf, labor);
  }

  /** A click on one cell. */
  toggleCell(ctx: PanelContext, dwarf: EntityId, labor: string): Command {
    return { type: 'SetLabor', dwarfId: dwarf, labor, on: !this.enabled(ctx, dwarf, labor) };
  }

  /** A click on a column's head, or a shift-click on a cell of it: the whole column. */
  toggleColumn(ctx: PanelContext, labor: string): Command[] {
    return this.rounds.click(labor, this.column(ctx, labor), ctx.readers.calendar.tick).commands;
  }

  /** What a click on the head of a column says it does. */
  headTip(ctx: PanelContext, labor: string, name: string): string {
    return headTip(ctx.strings, name, this.rounds.steps(labor, this.column(ctx, labor), ctx.readers.calendar.tick), 0);
  }

  /** Children take no labors (11 § Labors): they neither hold the column open nor are asked. */
  private column(ctx: PanelContext, labor: string): ColumnCell[] {
    return dwarvesOf(ctx).filter((d) => !isChild(ctx, d)).map((id) => ({ id, on: this.enabled(ctx, id, labor), left: leftAlone(ctx.readers, ctx.registry, id, labor) }));
  }

  /** `[a]`: every labor of the selected dwarf. */
  toggleRow(ctx: PanelContext): Command[] {
    const dwarf = this.selected(ctx);
    if (dwarf === undefined || isChild(ctx, dwarf)) return [];
    const labors = this.labors(ctx);
    const on = !labors.every((l) => this.enabled(ctx, dwarf, l));
    return labors.map((labor) => ({ type: 'SetLabor', dwarfId: dwarf, labor, on }));
  }

  visibleColumns(ctx: PanelContext, cols: number): string[] {
    const fit = Math.max(1, Math.floor((cols - NAME - 1) / CELL));
    const labors = this.labors(ctx);
    this.firstColumn = Math.max(0, Math.min(Math.max(0, labors.length - fit), this.firstColumn));
    return labors.slice(this.firstColumn, this.firstColumn + fit);
  }

  move(delta: number, ctx: PanelContext): void {
    const n = this.rows(ctx).length;
    this.selectedRow = Math.max(0, Math.min(Math.max(0, n - 1), this.selectedRow + delta));
  }

  scroll(delta: number): void {
    this.firstColumn = Math.max(0, this.firstColumn + delta);
  }
}

function isChild(ctx: PanelContext, dwarf: EntityId): boolean {
  return ctx.readers.has('10') && ctx.readers.of<DwarvesReader>('10').isChild(dwarf);
}

/** "Ketil I.": the given name and the family initial. */
function shortName(name: string): string {
  const [first, second] = name.split(' ');
  return second === undefined ? (first ?? '') : `${first ?? ''} ${second.charAt(0)}.`;
}

export function drawLaborsPanel(s: Surface, rect: Rect, panel: LaborsPanel, ctx: PanelContext): void {
  const t = s.theme;
  const strings = ctx.strings;
  const columns = panel.visibleColumns(ctx, rect.cols - 1);
  const labors = ctx.registry.table<{ id: string; name: string }>('labors');
  let head = ' '.repeat(NAME);
  const heads = laborHeads(panel.labors(ctx).map((l) => labors.byId(l)?.name ?? l));
  const headOf = (l: string): string => heads[panel.labors(ctx).indexOf(l)] ?? l.slice(0, HEAD);
  for (const l of columns) head += `${headOf(l).padEnd(CELL)}`;
  const more = panel.firstColumn + columns.length < panel.labors(ctx).length ? '…' : '';
  // Graphics mode: the head is three rows, each column's labor's picture two cells square over its
  // boxes with blanks between, and under it the glyph head's letters; the labor's name in the head's tooltip.
  const headRows = graphics(s) ? 1 + PICTURE : 1;
  label(s, rect.col + 1, rect.row + headRows - 1, head + more, { fg: t.key, width: rect.cols - 2, keys: false });
  columns.forEach((l, k) => {
    const cell = { col: rect.col + 1 + NAME + k * CELL, row: rect.row, cols: HEAD, rows: headRows };
    if (graphics(s)) s.mark({ kind: 'icon', rect: { col: cell.col, row: cell.row, cols: PICTURE, rows: PICTURE }, sprite: `icon:labor/${l}` });
    s.tooltip({ ...cell, cols: CELL }, panel.headTip(ctx, l, labors.byId(l)?.name ?? l));
    s.hit(cell, () => {
      for (const c of panel.toggleColumn(ctx, l)) ctx.submit(c);
    });
  });
  const dwarves = panel.rows(ctx);
  const height = Math.max(1, rect.rows - 4 - headRows);
  const rows = { selected: panel.selectedRow, scroll: panel.firstRow };
  clampList(rows, dwarves.length, height);
  panel.selectedRow = rows.selected;
  panel.firstRow = rows.scroll;
  for (let r = 0; r < height && panel.firstRow + r < dwarves.length; r += 1) {
    const index = panel.firstRow + r;
    const d = dwarves[index] as EntityId;
    const row = rect.row + headRows + r;
    label(s, rect.col + 1, row, shortName(nameOf(ctx, d)).slice(0, NAME - 1), { width: NAME - 1, keys: false });
    if (index === panel.selectedRow) s.invert({ col: rect.col + 1, row, cols: NAME - 1, rows: 1 });
    // Graphics mode: the dwarf's portrait in the blank cell before its name, the selected row on brass.
    rowMark(s, { col: rect.col + 1, row, cols: NAME - 1, rows: 1 }, index === panel.selectedRow);
    cellPortrait(s, ctx, rect.col, row, d, nameOf(ctx, d));
    s.hit({ col: rect.col + 1, row, cols: NAME - 1, rows: 1 }, () => {
      panel.selectedRow = index;
    });
    columns.forEach((l, k) => {
      const col = rect.col + 1 + NAME + k * CELL;
      const on = panel.enabled(ctx, d, l);
      // Glyph mode has no empty box: an off labor is the manager's dot, so the box to click shows.
      if (on || graphics(s)) label(s, col, row, toggleGlyph(on), { fg: t.value, keys: false });
      else label(s, col, row, '∙', { fg: t.dim, keys: false });
      cellToggle(s, col, row, on);
      s.hit({ col, row, cols: HEAD, rows: 1 }, () => {
        if (ctx.shiftClick()) for (const c of panel.toggleColumn(ctx, l)) ctx.submit(c);
        else ctx.submit(panel.toggleCell(ctx, d, l));
      });
    });
  }
  const row = rect.row + headRows + height;
  separator(s, rect.col + 1, row, rect.cols - 2);
  label(s, rect.col + 1, row + 1, strings.get('ui.labors.help1'), { fg: t.dim, width: rect.cols - 2 });
  captionButtons(s, rect.col + 1, row + 2, strings.get('ui.labors.help2'), [ownKeyRun(ctx, 'a')], { fg: t.dim, width: rect.cols - 2 });
  label(s, rect.col + 1, row + 3, strings.get('ui.labors.manager'), { width: rect.cols - 2 });
  s.hit({ col: rect.col + 1, row: row + 3, cols: rect.cols - 2, rows: 1 }, () => ctx.laborManager?.({ focus: panel.selected(ctx) }));
}
