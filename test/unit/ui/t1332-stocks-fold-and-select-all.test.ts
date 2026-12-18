/**
 * T-1332: Stocks folds a category that holds only the one type of its own name ("log", not "log ▾
 * log"), under the category's id; and `Ctrl+A` in a panel filter selects its text, so the next key
 * replaces it (`panels.md` § Stocks, the filter row).
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import type { KeyPress } from '@platform/input';
import { swallowedByDefault } from '@platform/input';
import type { PanelContext } from '@ui/panels/context';
import { PanelFilter } from '@ui/panels/filter';
import { drawStocksPanel, StocksPanel } from '@ui/panels/stocks';
import { TestWorld } from '../../scenarios/test-world';
import { cellRows, hexOf, strings, surface, theme } from './ui-fixture';

const Z = 32;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
    focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
  return { w, ctx, panel: new StocksPanel() };
}

function rows(panel: StocksPanel, ctx: PanelContext): string[] {
  return panel.visibleRows(ctx);
}

function draw(panel: StocksPanel, ctx: PanelContext, cols = 36): string[] {
  const s = surface(cols, 50);
  drawStocksPanel(s, { col: 0, row: 0, cols, rows: 50 }, panel, ctx);
  return s.lines().map((line) => line.trimEnd());
}

const press = (key: string, ctrl = false): KeyPress => ({ key, ctrl, shift: false, alt: false, meta: false, repeat: false });

describe('T-1332 Stocks folds "log ▾ log"', () => {
  it('a filtered "willow" tree has one log row, the category\'s, opening to the willow stacks', () => {
    const { w, ctx, panel } = setup('t1332-fold');
    w.spawnItem('log', 'willow', w.index(10, 10, Z), 5);
    w.spawnItem('log', 'oak', w.index(11, 10, Z), 3);
    w.spawnItem('figurine', 'granite', w.index(12, 10, Z), 1, 1);
    panel.filter.value = 'willow';
    const shown = rows(panel, ctx);
    expect(shown.some((id) => id.startsWith('type:'))).toBe(false);
    expect(shown.slice(0, 2)).toEqual(['wood', 'wood/log']);
    const lines = draw(panel, ctx);
    const logRows = lines.filter((line) => /^ +[▼►] log /.test(line));
    expect(logRows).toHaveLength(1);
    expect(lines.filter((line) => /^ +[▼►] willow /.test(line))).toHaveLength(1);
    // The count is the willow's alone.
    expect(logRows[0]).toMatch(/ log +5 /);
  });

  it('unfiltered, the log and figurine rows open straight to their stacks, one level up; f acts on the type', () => {
    const { w, ctx, panel } = setup('t1332-open');
    w.spawnItem('log', 'willow', w.index(10, 10, Z), 5);
    const figurine = w.spawnItem('figurine', 'granite', w.index(12, 10, Z), 1, 1);
    for (const id of ['wood', 'wood/log', 'craft', 'craft/figurine']) panel.tree.expanded.add(id);
    const shown = rows(panel, ctx);
    // Under `log`, the willow logs (a row of like stacks); under `figurine`, the granite one.
    expect(shown[shown.indexOf('wood/log') + 1]).toMatch(/^stacks:\d+:.*willow$/);
    expect(shown[shown.indexOf('craft/figurine') + 1]).toBe(`item:${figurine}`);
    expect(shown.some((id) => id.startsWith('type:'))).toBe(false);
    const lines = draw(panel, ctx);
    expect(lines.filter((line) => /^ +[▼►] figurine /.test(line))).toHaveLength(1);
    expect(lines.filter((line) => /^ +[▼►] log /.test(line))).toHaveLength(1);
    // A category that holds other types keeps them: `furniture` is not folded into one of its types.
    panel.tree.selected = shown.indexOf('wood/log');
    expect(panel.flagCommands(ctx, 'ForbidItem')).toEqual([{ type: 'ForbidItem', typeId: w.game.registry.table('items').index('log'), on: true }]);
  });

  it('a category with two types of which one shares its name is not folded', () => {
    const { w, ctx, panel } = setup('t1332-two');
    w.spawnItem('shield', 'oak', w.index(10, 10, Z), 1, 1);
    w.spawnItem('buckler', 'oak', w.index(11, 10, Z), 1, 1);
    for (const id of ['armor', 'armor/shield']) panel.tree.expanded.add(id);
    const shown = rows(panel, ctx);
    expect(shown.filter((id) => id.startsWith('type:'))).toHaveLength(2);
  });
});

describe('T-1332 Ctrl+A in a panel filter', () => {
  it('selects the text: the next character replaces it, Backspace clears it, Enter leaves it', () => {
    const filter = new PanelFilter();
    filter.focused = true;
    for (const k of ['w', 'i', 'l']) filter.key(press(k));
    expect(filter.value).toBe('wil');
    expect(filter.key(press('a', true))).toBe(true);
    expect(filter.selected).toBe(true);
    expect(filter.value).toBe('wil');
    filter.key(press('o'));
    expect(filter.value).toBe('o');
    expect(filter.selected).toBe(false);
    filter.key(press('a'));
    expect(filter.value).toBe('oa');
    filter.key(press('A', true));
    filter.key(press('Backspace'));
    expect(filter.value).toBe('');
    // An empty field has nothing to select; Enter drops a selection.
    filter.key(press('a', true));
    expect(filter.selected).toBe(false);
    filter.key(press('x'));
    filter.key(press('a', true));
    filter.key(press('Enter'));
    expect(filter.focused).toBe(false);
    expect(filter.selected).toBe(false);
    expect(filter.value).toBe('x');
    // The browser's own select-all never takes the key.
    expect(swallowedByDefault(press('a', true))).toBe(true);
  });

  it('the selected text is drawn inverted in place of the caret, in the Stocks filter row', () => {
    const { ctx, panel } = setup('t1332-draw');
    panel.filter.focused = true;
    for (const k of ['l', 'o', 'g']) panel.filter.key(press(k));
    const s1 = surface(36, 50);
    drawStocksPanel(s1, { col: 0, row: 0, cols: 36, rows: 50 }, panel, ctx);
    panel.filter.key(press('a', true));
    const s2 = surface(36, 50);
    drawStocksPanel(s2, { col: 0, row: 0, cols: 36, rows: 50 }, panel, ctx);
    // An inverted cell of the field has the field's black for its glyph and a lit ground.
    const inverted = (s: ReturnType<typeof surface>): number =>
      (cellRows(s)[0] ?? []).filter((cell) => cell.endsWith(`:${hexOf(theme.value)}`) || cell.endsWith(`:${hexOf(theme.dim)}`)).length;
    expect(inverted(s1)).toBe(1);
    expect(inverted(s2)).toBe(3);
  });
});
