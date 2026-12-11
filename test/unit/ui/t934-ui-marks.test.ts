/** T-934: every widget records what it is (a UI mark) over exactly the cells it writes; the cells do not change. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout, type Rect } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import type { Surface } from '@ui/surface';
import type { UiMark, UiMarkKind } from '@ui/ui-marks';
import { defaultUiState } from '@ui/ui-state';
import { bar, button, captionButtons, dropdown, label, list, menu, separator, table, tabs, toggle, tree, buildTree, type ListState } from '@ui/widgets';
import { TestWorld } from '../../scenarios/test-world';
import { cellRows, keymap, strings, surface } from './ui-fixture';

const nothing = (): void => {};

function of<K extends UiMarkKind>(s: Surface, kind: K): Extract<UiMark, { kind: K }>[] {
  return s.marks.filter((m): m is Extract<UiMark, { kind: K }> => m.kind === kind);
}

function rect(col: number, row: number, cols: number, rows = 1): Rect {
  return { col, row, cols, rows };
}

/** The text of a rectangle's cells. */
function textOf(s: Surface, r: Rect): string {
  return s.lines().slice(r.row, r.row + r.rows).map((line) => Array.from(line).slice(r.col, r.col + r.cols).join('')).join('\n');
}

describe('T-934 UI marks: the surface', () => {
  it('starts in glyph mode with no marks, and records a mark as given', () => {
    const s = surface(20, 4);
    expect(s.mode).toBe('glyphs');
    expect(s.marks).toEqual([]);
    s.mark({ kind: 'frame', rect: rect(0, 0, 5) });
    expect(s.marks).toEqual([{ kind: 'frame', rect: rect(0, 0, 5) }]);
  });
});

describe('T-934 UI marks: each widget', () => {
  it('bar: one bar mark over its width with value, max and tone; a full and an empty bar', () => {
    const s = surface(30, 4);
    bar(s, 2, 0, 10, 10, 5);
    bar(s, 2, 1, 0, 10, 5, s.theme.good);
    bar(s, 2, 2, 3, 10, 6, s.theme.bad);
    bar(s, 2, 3, 7, 10, 4, s.theme.value, 'need');
    expect(s.marks).toEqual([
      { kind: 'bar', rect: rect(2, 0, 5), value: 10, max: 10, tone: 'value' },
      { kind: 'bar', rect: rect(2, 1, 5), value: 0, max: 10, tone: 'good' },
      { kind: 'bar', rect: rect(2, 2, 6), value: 3, max: 10, tone: 'bad' },
      { kind: 'bar', rect: rect(2, 3, 4), value: 7, max: 10, tone: 'need' },
    ]);
    expect(textOf(s, rect(2, 0, 5))).toBe('▓▓▓▓▓');
    expect(textOf(s, rect(2, 1, 5))).toBe('░░░░░');
  });

  it('button: a button over its caption and a key cap over its `[k]`; disabled and focused states', () => {
    const s = surface(40, 4);
    const n = button(s, 1, 0, 'b', 'Build', nothing);
    button(s, 1, 1, 'e', 'Embark', nothing, { enabled: false });
    button(s, 1, 2, 'Enter', 'Accept', nothing, { focused: true });
    button(s, 1, 3, '', 'Close', nothing);
    expect(of(s, 'button')).toEqual([
      { kind: 'button', rect: rect(1, 0, n), key: 'b', state: 'normal' },
      { kind: 'button', rect: rect(1, 1, 10), key: 'e', state: 'disabled' },
      { kind: 'button', rect: rect(1, 2, 14), key: 'Enter', state: 'hot' },
      { kind: 'button', rect: rect(1, 3, 5), state: 'normal' },
    ]);
    expect(of(s, 'keycap').map((m) => textOf(s, m.rect))).toEqual(['[b]', '[e]', '[Enter]']);
    // The button's mark is the click region; a disabled button has none.
    expect(s.hits.map((h) => h.rect)).toEqual([rect(1, 0, n), rect(1, 2, 14), rect(1, 3, 5)]);
    // The button's own mark precedes its key cap's.
    expect(s.marks.slice(0, 2).map((m) => m.kind)).toEqual(['button', 'keycap']);
  });

  it('tabs: one tab each, the active one marked, over exactly its click region', () => {
    const s = surface(60, 1);
    tabs(s, 0, 0, [{ key: '1', label: 'Dwarves' }, { key: '2', label: 'Supplies' }, { key: '3', label: 'Animals' }], 1, nothing);
    const marks = of(s, 'tab');
    expect(marks.map((m) => m.active)).toEqual([false, true, false]);
    expect(marks.map((m) => m.rect)).toEqual(s.hits.map((h) => h.rect));
    expect(marks.map((m) => textOf(s, m.rect))).toEqual(['[1] Dwarves', '[2] Supplies', '[3] Animals']);
    expect(of(s, 'keycap').map((m) => textOf(s, m.rect))).toEqual(['[1]', '[2]', '[3]']);
  });

  it('list: a row for each drawn row with its selection and mark, and a scrollbar when the rows do not fit', () => {
    const s = surface(20, 6);
    const state: ListState = { selected: 2, scroll: 0 };
    const rows = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta'];
    list(s, rect(0, 1, 12, 4), rows, state, nothing, (index) => index === 1 || index === 3);
    const marks = of(s, 'row');
    expect(marks).toEqual([
      { kind: 'row', rect: rect(0, 1, 11), selected: false, marked: false },
      { kind: 'row', rect: rect(0, 2, 11), selected: false, marked: true },
      { kind: 'row', rect: rect(0, 3, 11), selected: true, marked: false },
      { kind: 'row', rect: rect(0, 4, 11), selected: false, marked: true },
    ]);
    expect(of(s, 'scrollbar')).toEqual([{ kind: 'scrollbar', rect: rect(11, 1, 1, 4), at: 0, of: 8 }]);
    // The selected row is inverted in the cells, as before.
    const sel = s.cells.get(0, 3);
    expect(sel.bg).toBe(s.theme.text);
  });

  it('list: no rows past the last, and no scrollbar when they fit', () => {
    const s = surface(20, 6);
    list(s, rect(0, 0, 12, 5), ['one', 'two'], { selected: 0, scroll: 0 });
    expect(of(s, 'row').map((m) => m.rect)).toEqual([rect(0, 0, 12), rect(0, 1, 12)]);
    expect(of(s, 'scrollbar')).toEqual([]);
  });

  it('table: the header is not a row; the rows and the scrollbar come from its list', () => {
    const s = surface(30, 5);
    const state: ListState = { selected: 3, scroll: 0 };
    table(s, rect(0, 0, 20, 4), [{ title: 'Name', width: 10 }, { title: 'Job', width: 10 }], [['a', 'x'], ['b', 'y'], ['c', 'z'], ['d', 'w']], state, nothing, (i) => i === 0);
    const marks = of(s, 'row');
    expect(marks.map((m) => m.rect.row)).toEqual([1, 2, 3]);
    expect(marks.map((m) => m.rect.cols)).toEqual([19, 19, 19]);
    expect(marks.find((m) => m.selected)?.rect.row).toBe(3);
    expect(of(s, 'scrollbar')).toEqual([{ kind: 'scrollbar', rect: rect(19, 1, 1, 3), at: 1, of: 4 }]);
    expect(marks.filter((m) => m.marked)).toEqual([]);
  });

  it('toggle: its three box cells, on or off; the caption is text', () => {
    const s = surface(30, 2);
    toggle(s, 2, 0, true, 'Hauling', nothing);
    toggle(s, 2, 1, false, 'Mining', nothing);
    expect(s.marks).toEqual([
      { kind: 'toggle', rect: rect(2, 0, 3), on: true, look: 'switch' },
      { kind: 'toggle', rect: rect(2, 1, 3), on: false, look: 'switch' },
    ]);
    expect(textOf(s, rect(2, 0, 3))).toBe('[■]');
  });

  it('menu: a row for each visible entry over its click cells; a dim entry keeps its key cap', () => {
    const s = surface(50, 4);
    const items = [
      { id: 'new', key: 'n', label: 'New world' },
      { id: 'hidden', key: 'h', label: 'Hidden', hidden: true },
      { id: 'load', key: 'l', label: 'Load', enabled: false },
      { id: 'quit', key: 'q', label: 'Quit', detail: '(bye)' },
    ];
    menu(s, 1, 0, items, 'quit', nothing);
    const rows = of(s, 'row');
    expect(rows.map((m) => [m.rect.row, m.selected])).toEqual([[0, false], [1, false], [2, true]]);
    expect(rows.map((m) => m.rect.cols)).toEqual([15, 10, 18]);
    expect(rows[2]?.rect).toEqual(s.hits[1]?.rect);
    expect(of(s, 'keycap').map((m) => textOf(s, m.rect))).toEqual(['[n]', '[l]', '[q]']);
  });

  it('dropdown: the closed field is a button; open, each option is a row with the highlighted one selected', () => {
    const s = surface(40, 4);
    const options = [{ id: 'a', label: 'Balanced' }, { id: 'b', label: 'Warband' }];
    dropdown(s, 0, 0, 16, 'Balanced', options, { open: false, highlighted: 0 }, nothing, nothing);
    expect(s.marks).toEqual([{ kind: 'button', rect: rect(0, 0, 16), state: 'normal' }]);
    const t = surface(40, 4);
    dropdown(t, 0, 0, 16, 'Balanced', options, { open: true, highlighted: 1 }, nothing, nothing);
    expect(t.marks).toEqual([
      { kind: 'button', rect: rect(0, 0, 16), state: 'hot' },
      // The open list covers what was drawn under it.
      { kind: 'cover', rect: rect(0, 1, 16, 2) },
      { kind: 'row', rect: rect(0, 1, 16), selected: false, marked: false },
      { kind: 'row', rect: rect(0, 2, 16), selected: true, marked: false },
    ]);
  });

  it('separator: a frame over its width', () => {
    const s = surface(30, 1);
    separator(s, 1, 0, 20, 'Skills');
    expect(s.marks).toEqual([{ kind: 'frame', rect: rect(1, 0, 20) }]);
  });

  it('tree: a row for each drawn row, the selected one marked', () => {
    const s = surface(30, 5);
    tree(s, rect(0, 0, 30, 5), buildTree(['food', 'food/meat', 'stone']), { selected: 1, scroll: 0, expanded: new Set(['food']) }, null, {});
    expect(of(s, 'row').map((m) => [m.rect.row, m.rect.cols, m.selected])).toEqual([[0, 30, false], [1, 30, true], [2, 30, false]]);
  });

  it('key captions: each `[k]` a label colours is a key cap, as drawn; none uncoloured or cut', () => {
    const s = surface(60, 4);
    captionButtons(s, 0, 0, '[S-t] train  [x] disband', [nothing, nothing]);
    expect(of(s, 'keycap').map((m) => [m.rect.col, textOf(s, m.rect)])).toEqual([[0, '[S-t]'], [13, '[x]']]);
    const t = surface(60, 4);
    label(t, 0, 0, '[a] one', { keys: false });
    label(t, 0, 1, 'go [Esc]', { width: 6 });
    expect(t.marks).toEqual([]);
  });

  it('the cells a widget writes are the same whatever marks it records', () => {
    // A mark is data beside the cells: dropping every mark leaves the buffer as it was drawn.
    const s = surface(40, 6);
    button(s, 0, 0, 'b', 'Build', nothing);
    bar(s, 0, 1, 3, 5, 5);
    list(s, rect(0, 2, 10, 3), ['a', 'b', 'c', 'd'], { selected: 1, scroll: 0 });
    const before = cellRows(s);
    s.marks.length = 0;
    expect(cellRows(s)).toEqual(before);
    expect(s.lines()[0]?.startsWith('[b] Build')).toBe(true);
  });
});

describe('T-934 UI marks: the Units panel', () => {
  it('records a row for each drawn dwarf, the selected one marked, and its scrollbar', () => {
    const z = FLAT_TEST_SURFACE_Z;
    const w = new TestWorld({ seed: 't934', world: 'flat-test', embark: 'none' });
    for (let k = 0; k < 60; k += 1) w.spawnDwarf({ at: w.index(10 + (k % 40), 10 + Math.floor(k / 40), z), name: `Dwarf${String(k).padStart(2, '0')} Stone` });
    const layout = computeLayout(80, 42, true);
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {},
      pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
      prompt: () => {}, laborManager: () => {},
    };
    const screen = new FortressScreen(host, keymap, strings);
    screen.openPanel('units');
    const s = surface(80, 42);
    screen.draw(s);
    const sidebar = layout.sidebar as Rect;
    const rows = of(s, 'row').filter((m) => m.rect.col >= sidebar.col);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.filter((m) => m.selected)).toHaveLength(1);
    expect(rows.slice(0, 3).every((m) => /Dwarf\d\d/.test(textOf(s, m.rect)))).toBe(true);
    const bars = of(s, 'scrollbar').filter((m) => m.rect.col >= sidebar.col);
    expect(bars).toHaveLength(1);
    expect(bars[0]?.of).toBe(60);
  });
});
