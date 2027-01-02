/**
 * T-964: the menus, Settings, Load, Legends, Help and the dialogs in graphics mode (24 § Graphical
 * interface › Menus and dialogs). Each screen is a panel; its entries, settings, bindings, saves and
 * fortresses are rows; its choices buttons with key caps; and every action keeps its key and its click.
 * The marks write no cell, so the glyph layout (and every render golden) is what it was.
 */
import { describe, expect, it } from 'vitest';
import type { Rect } from '@render/cellbuffer';
import { drawHelpPanel, helpLines, helpMouseRows, HelpPanel, keySpans } from '@ui/panels/help';
import { ConfirmScreen } from '@ui/screens/confirm';
import { GameMenuScreen, type GameMenuHost } from '@ui/screens/game_menu';
import { LegendScreen, type LegendRecord } from '@ui/screens/legend';
import { LoadScreen, type LoadHost, type SaveListing } from '@ui/screens/load';
import { MainMenuScreen, type MainMenuHost } from '@ui/screens/main_menu';
import { SettingsScreen, type SettingsHost } from '@ui/screens/settings';
import { TextInputScreen } from '@ui/screens/text_input';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '@ui/settings';
import type { Surface } from '@ui/surface';
import { Tutorial, type TutorialStep } from '@ui/tutorial';
import type { UiMark, UiMarkKind } from '@ui/ui-marks';
import { cellRows, keymap, press, registry, strings, surface as glyphSurface } from '../ui-fixture';

function surface(cols: number, rows: number, mode: 'glyphs' | 'graphics' = 'graphics'): Surface {
  const s = glyphSurface(cols, rows);
  s.mode = mode;
  return s;
}

function of<K extends UiMarkKind>(s: Surface, kind: K): Extract<UiMark, { kind: K }>[] {
  return s.marks.filter((m): m is Extract<UiMark, { kind: K }> => m.kind === kind);
}

function textOf(s: Surface, r: Rect): string {
  return (s.lines()[r.row] ?? '').slice(r.col, r.col + r.cols);
}

/** Whether `inner` lies inside `outer`'s frame (not on its edge cells). */
function inside(outer: Rect, inner: Rect): boolean {
  return inner.col > outer.col && inner.row > outer.row && inner.col + inner.cols < outer.col + outer.cols && inner.row + inner.rows < outer.row + outer.rows;
}

/** The cells a panel's edge covers are blank but for its title on the top edge. */
function edgeBlank(s: Surface, r: Rect, title?: string): void {
  const lines = s.lines();
  const top = (lines[r.row] ?? '').slice(r.col, r.col + r.cols);
  expect(title === undefined ? top.trim() : top.replace(title, '').trim()).toBe('');
  expect((lines[r.row + r.rows - 1] ?? '').slice(r.col, r.col + r.cols).trim()).toBe('');
  for (let row = r.row; row < r.row + r.rows; row += 1) {
    expect(lines[row]?.[r.col]).toBe(' ');
    expect(lines[row]?.[r.col + r.cols - 1] ?? ' ').toBe(' ');
  }
}

/** A screen whose graphics layout is the glyph layout writes the same cells in both modes: its marks write none. */
function sameCells(draw: (s: Surface) => void, cols = 80, rows = 25): void {
  const glyphs = surface(cols, rows, 'glyphs');
  draw(glyphs);
  const graphics = surface(cols, rows, 'graphics');
  draw(graphics);
  expect(cellRows(graphics)).toEqual(cellRows(glyphs));
}

function menuHost(log: string[]): MainMenuHost {
  return {
    newestSave: () => 'Emberhall · Year 2',
    newWorld: () => log.push('new_world'),
    continueGame: () => log.push('continue'),
    available: (entry) => entry !== 'about',
    open: (entry) => log.push(entry),
  };
}

describe('T-964 the main menu', () => {
  it('is a panel titled by the game, round every entry as a row with its key cap', () => {
    const s = surface(80, 25);
    const screen = new MainMenuScreen(menuHost([]), keymap, strings);
    screen.draw(s);
    const panels = of(s, 'panel');
    expect(panels).toHaveLength(1);
    const panel = panels[0] as Extract<UiMark, { kind: 'panel' }>;
    expect(panel.title).toBe(strings.get('ui.menu.title'));
    edgeBlank(s, panel.rect, strings.get('ui.menu.title'));
    const rows = of(s, 'row');
    expect(rows.map((r) => textOf(s, r.rect).replace('►', ' ').trim())).toEqual(['[n] New world', '[t] Tutorial', '[c] Continue   (Emberhall · Year 2)', '[l] Load', '[g] Legends', '[o] Settings', '[i] Intro', '[p] Playground']);
    expect(rows.filter((r) => r.selected)).toHaveLength(1);
    for (const r of rows) expect(inside(panel.rect, r.rect)).toBe(true);
    expect(of(s, 'keycap')).toHaveLength(rows.length);
    // The panel precedes what it holds.
    expect(s.marks[0]?.kind).toBe('panel');
  });

  it('keeps every entry on its key and its click', () => {
    const log: string[] = [];
    const screen = new MainMenuScreen(menuHost(log), keymap, strings);
    const s = surface(80, 25);
    screen.draw(s);
    for (const key of ['n', 't', 'c', 'l', 'g', 'o', 'i', 'p']) expect(screen.key(press(key))).toBe(true);
    expect(log).toEqual(['new_world', 'tutorial', 'continue', 'load', 'legends', 'settings', 'intro', 'playground']);
    log.length = 0;
    for (const r of of(s, 'row')) s.hitAt(r.rect.col + 3, r.rect.row)?.action();
    expect(log).toEqual(['new_world', 'tutorial', 'continue', 'load', 'legends', 'settings', 'intro', 'playground']);
  });

  it('writes the same cells in both modes', () => {
    sameCells((s) => new MainMenuScreen(menuHost([]), keymap, strings).draw(s));
  });
});

function gameMenuHost(log: string[]): GameMenuHost {
  return {
    fortressName: () => 'Emberhall',
    resume: () => log.push('resume'),
    save: () => log.push('save'),
    load: () => log.push('load'),
    settings: () => log.push('settings'),
    rename: () => log.push('rename'),
    retire: () => log.push('retire'),
    abandon: () => log.push('abandon'),
    canAbandon: () => true,
    mainMenu: () => log.push('main_menu'),
    viewOnly: () => false,
    now: () => 0,
  };
}

describe('T-964 the game menu', () => {
  it('is a panel titled by the fortress, round the message and every entry', () => {
    const screen = new GameMenuScreen(gameMenuHost([]), strings);
    screen.flash('Saved Emberhall, Day 3 of Spring, Year 1.');
    const s = surface(80, 25);
    screen.draw(s);
    const [panel] = of(s, 'panel');
    const title = strings.get('ui.game_menu.title', { fortress: 'Emberhall' });
    expect(panel?.title).toBe(title);
    if (panel === undefined) return;
    edgeBlank(s, panel.rect, title);
    const rows = of(s, 'row');
    expect(rows).toHaveLength(8);
    for (const r of rows) expect(inside(panel.rect, r.rect)).toBe(true);
    // The message stands inside the panel.
    const message = s.lines().findIndex((line) => line.includes('Saved Emberhall'));
    expect(message).toBe(panel.rect.row + 1);
    expect(s.lines()[message]?.indexOf('Saved') ?? 0).toBeLessThan(panel.rect.col + panel.rect.cols - 1);
  });

  it('keeps every entry on its key', () => {
    const log: string[] = [];
    const screen = new GameMenuScreen(gameMenuHost(log), strings);
    for (const key of ['r', 'S', 'L', 'O', 'N', 'X', 'A', 'M']) screen.key(press(key, { shift: key !== 'r' }));
    expect(log).toEqual(['resume', 'save', 'load', 'settings', 'rename', 'retire', 'abandon', 'main_menu']);
  });

  it('writes the same cells in both modes but Resume\'s words, lined up with the rest (T-1101; no Shift note since T-1102)', () => {
    const glyphs = surface(80, 25, 'glyphs');
    new GameMenuScreen(gameMenuHost([]), strings).draw(glyphs);
    const graphics = surface(80, 25, 'graphics');
    new GameMenuScreen(gameMenuHost([]), strings).draw(graphics);
    const a = cellRows(glyphs);
    const b = cellRows(graphics);
    const differ = a.flatMap((row, k) => (JSON.stringify(row) === JSON.stringify(b[k]) ? [] : [k]));
    const resume = glyphs.lines().findIndex((line) => line.includes('Resume'));
    expect(differ).toEqual([resume]);
  });
});

describe('T-964 the dialogs', () => {
  it('a confirmation is a panel over its box, its answers buttons with key caps', () => {
    const answers: boolean[] = [];
    const screen = new ConfirmScreen(registry, strings, 'c_retire', { fortress: 'Emberhall' }, (yes) => answers.push(yes));
    const s = surface(80, 25);
    screen.draw(s);
    const [panel] = of(s, 'panel');
    expect(panel).toBeDefined();
    if (panel === undefined) return;
    edgeBlank(s, panel.rect);
    const buttons = of(s, 'button');
    expect(buttons.map((b) => [b.key, b.state])).toEqual([['y', 'normal'], ['n', 'hot']]);
    for (const b of buttons) expect(inside(panel.rect, b.rect)).toBe(true);
    expect(of(s, 'keycap')).toHaveLength(2);
    sameCells((g) => new ConfirmScreen(registry, strings, 'c_retire', { fortress: 'Emberhall' }, () => {}).draw(g));
    screen.key(press('y'));
    screen.key(press('n'));
    screen.key(press('Enter'));
    expect(answers).toEqual([true, false, false]);
  });

  it('a text dialog is a panel titled by its prompt, its two buttons inside', () => {
    const answers: (string | null)[] = [];
    const screen = new TextInputScreen({ title: 'Rename Emberhall', value: 'Emberhall', maxLength: 32 }, strings, (text) => answers.push(text));
    const s = surface(80, 25);
    screen.draw(s);
    const [panel] = of(s, 'panel');
    expect(panel?.title).toBe('Rename Emberhall');
    if (panel === undefined) return;
    edgeBlank(s, panel.rect);
    const buttons = of(s, 'button');
    expect(buttons.map((b) => b.key)).toEqual(['Enter', 'Esc']);
    for (const b of buttons) expect(inside(panel.rect, b.rect)).toBe(true);
    screen.key(press('Enter'));
    screen.key(press('Esc'));
    expect(answers).toEqual(['Emberhall', null]);
  });

  it('the tutorial box is a panel titled by its step, its choices buttons', () => {
    const tutorial = new Tutorial(registry.derived<readonly TutorialStep[]>('tutorial'), strings, keymap);
    const s = surface(100, 40);
    tutorial.draw(s, { col: 0, row: 0, cols: 70, rows: 30 }, () => null);
    const [panel] = of(s, 'panel');
    expect(panel?.title).toBe(tutorial.title());
    expect(panel?.rect).toEqual(tutorial.boxRect);
    const buttons = of(s, 'button');
    expect(buttons).toHaveLength(2);
    for (const b of buttons) expect(s.lines()[b.rect.row]?.slice(b.rect.col, b.rect.col + b.rect.cols)).toMatch(/^\[.+\] /);
  });
});

function settingsHost(values: UserSettings, log: string[] = []): SettingsHost {
  return {
    strings,
    keymap,
    settings: () => values,
    change: (patch) => Object.assign(values, patch),
    bindingsChanged: () => {},
    resetDefaults: () => log.push('reset'),
    back: () => log.push('back'),
  };
}

describe('T-964 Settings', () => {
  it('is a panel titled Settings with a row per setting, the selected one brass', () => {
    const screen = new SettingsScreen(settingsHost({ ...DEFAULT_USER_SETTINGS, display: 'graphics' }));
    screen.selected = 3;
    // Tall enough for every row, 26's audio rows too.
    const s = surface(100, 34);
    screen.draw(s);
    const [panel] = of(s, 'panel');
    expect(panel?.title).toBe(strings.get('ui.settings.title'));
    if (panel === undefined) return;
    edgeBlank(s, panel.rect, strings.get('ui.settings.title'));
    const rows = of(s, 'row');
    expect(rows).toHaveLength(25);
    expect(rows.map((r) => r.selected)).toEqual(rows.map((_, k) => k === 3));
    for (const r of rows) expect(inside(panel.rect, r.rect)).toBe(true);
    // Every line inside the frame ends before its right edge, the zoom hint the widest.
    const right = panel.rect.col + panel.rect.cols - 1;
    for (let row = panel.rect.row + 1; row < panel.rect.row + panel.rect.rows - 1; row += 1) expect((s.lines()[row] ?? '').trimEnd().length).toBeLessThan(right);
    // The footer's two captions are buttons over their clicks.
    const footer = of(s, 'button').filter((b) => b.key === 'd' || b.key === 'Esc');
    expect(footer.map((b) => textOf(s, b.rect))).toEqual(['[d] Reset to defaults', '[Esc] Back']);
  });

  it('gives an on-or-off setting a switch over its word, any other value a stepper (T-1081), the rows\' names as in glyph mode', () => {
    const values = { ...DEFAULT_USER_SETTINGS, display: 'graphics' as const, hints: false };
    const screen = new SettingsScreen(settingsHost(values));
    const s = surface(100, 34);
    screen.draw(s);
    const toggles = of(s, 'toggle');
    // Twelve settings are on or off (Minimap shows in graphics mode; Mute all and Ambience, 26).
    expect(toggles).toHaveLength(12);
    const hints = toggles.find((t) => (s.lines()[t.rect.row] ?? '').includes('Hints'));
    expect(hints?.on).toBe(false);
    // The switch stands over the word's cells: the screen's text still reads it.
    expect(textOf(s, hints?.rect ?? { col: 0, row: 0, cols: 0, rows: 0 })).toBe('[off]');
    expect(hints?.look).toBe('switch');
    const display = of(s, 'button').find((b) => b.key === undefined && (s.lines()[b.rect.row] ?? '').includes('Display'));
    expect(display === undefined ? '' : textOf(s, display.rect).trim()).toBe('Graphics');
    // A click on the switch changes the setting, as Enter on its row does.
    s.hitAt(hints?.rect.col ?? 0, hints?.rect.row ?? 0)?.action();
    expect(values.hints).toBe(true);
    screen.key(press('Enter'));
    expect(values.hints).toBe(false);
    // The rows' names are the glyph layout's; only the values are drawn as controls.
    const glyphs = surface(100, 34, 'glyphs');
    new SettingsScreen(settingsHost({ ...values })).draw(glyphs);
    expect(s.lines().map((line) => line.slice(0, 32))).toEqual(glyphs.lines().map((line) => line.slice(0, 32)));
  });

  it('keeps the glyph layout in glyph mode', () => {
    const screen = new SettingsScreen(settingsHost({ ...DEFAULT_USER_SETTINGS }));
    const s = surface(80, 25, 'glyphs');
    screen.draw(s);
    expect(s.lines()[3]?.slice(32).trim()).toBe('[on]');
    expect(of(s, 'toggle')).toHaveLength(0);
  });

  it('the keybindings editor is a panel with a row per binding drawn, its footer under it', () => {
    const screen = new SettingsScreen(settingsHost({ ...DEFAULT_USER_SETTINGS }));
    screen.keybindings = true;
    const s = surface(100, 30);
    screen.draw(s);
    const [panel] = of(s, 'panel');
    expect(panel?.title).toBe(strings.get('ui.settings.title_keybindings'));
    if (panel === undefined) return;
    const rows = of(s, 'row');
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.filter((r) => r.selected)).toHaveLength(1);
    for (const r of rows) expect(inside(panel.rect, r.rect)).toBe(true);
    expect(panel.rect.row + panel.rect.rows).toBeLessThanOrEqual(s.rows - 2);
    sameCells((g) => {
      const again = new SettingsScreen(settingsHost({ ...DEFAULT_USER_SETTINGS }));
      again.keybindings = true;
      again.draw(g);
    });
  });
});

const SAVES: readonly SaveListing[] = [
  { id: 'manual-2', kind: 'manual', fortress: 'Emberhall', tick: 24000, population: 23, wealth: 18450 },
  { id: 'auto-1', kind: 'auto', fortress: 'Emberhall', tick: 20000, population: 20, wealth: 15200 },
  { id: 'final-coldvein', kind: 'final', fortress: 'Coldvein Hold', tick: 48000, population: 0, wealth: 52300, end: 'fell' },
];

function loadHost(log: string[]): LoadHost {
  return {
    saves: () => SAVES,
    load: (id) => log.push(`load ${id}`),
    remove: (id) => log.push(`remove ${id}`),
    exportSave: (id) => log.push(`export ${id}`),
    importSave: () => log.push('import'),
    back: () => log.push('back'),
  };
}

describe('T-964 Load', () => {
  it('is a panel titled Load, a row per save, its buttons on the bottom edge', () => {
    const screen = new LoadScreen(loadHost([]), keymap, strings);
    const s = surface(80, 25);
    screen.draw(s);
    const [panel] = of(s, 'panel');
    expect(panel?.title).toBe(strings.get('ui.load.title'));
    if (panel === undefined) return;
    expect(panel.rect).toEqual({ col: 1, row: 1, cols: 78, rows: 24 });
    const rows = of(s, 'row');
    expect(rows.map((r) => textOf(s, r.rect).slice(2).split(' · ')[0])).toEqual(['Emberhall', 'Emberhall', 'Coldvein Hold']);
    expect(rows.map((r) => r.selected)).toEqual([true, false, false]);
    expect(of(s, 'button').map((b) => b.rect.row)).toEqual([24, 24, 24, 24, 24]);
  });

  it('keeps every action on its key and its click', () => {
    const log: string[] = [];
    const screen = new LoadScreen(loadHost(log), keymap, strings);
    const s = surface(80, 25);
    screen.draw(s);
    s.hitAt(5, (of(s, 'row')[1] as Extract<UiMark, { kind: 'row' }>).rect.row)?.action();
    for (const key of ['Enter', 'x', 'e', 'i', 'Esc']) screen.key(press(key));
    expect(log).toEqual(['load auto-1', 'remove auto-1', 'export auto-1', 'import', 'back']);
  });

  it('writes the same cells in both modes', () => {
    sameCells((s) => new LoadScreen(loadHost([]), keymap, strings).draw(s));
  });
});

const RECORD: LegendRecord = {
  id: 'emberhall', name: 'Emberhall', seed: 's', region: 'Ashfell', biome: 'mountain', wealthRating: 3, perilRating: 2,
  foundedTick: 0, endedTick: 48000, yearsSurvived: 3, daysSurvived: 10, peakPopulation: 30, deepestLevel: 6, finalWealth: 9000,
  milestones: [], killsOfNote: [], lastWords: [], cause: 'Retired in Year 3 with 30 dwarves.',
};

describe('T-964 Legends', () => {
  it('is a panel titled Legends, a row per fortress, the selected one brass', () => {
    const log: string[] = [];
    const screen = new LegendScreen([RECORD, { ...RECORD, id: 'b', name: 'Coldvein Hold' }], { strings, back: () => log.push('back') });
    screen.selected = 1;
    const s = surface(80, 25);
    screen.draw(s);
    const [panel] = of(s, 'panel');
    expect(panel?.title).toBe(strings.get('ui.legend.title'));
    const rows = of(s, 'row');
    expect(rows.map((r) => r.selected)).toEqual([false, true]);
    expect(rows.map((r) => textOf(s, r.rect))).toEqual(rows.map((r) => (s.lines()[r.rect.row] ?? '').slice(2).trimEnd()));
    // The record opens by its key and by a click on its row; Esc goes back.
    s.hitAt(3, rows[0]?.rect.row ?? 0)?.action();
    expect([screen.detail, screen.selected]).toEqual([true, 0]);
    const record = surface(80, 25);
    screen.draw(record);
    expect(of(record, 'panel')[0]?.title).toBe(strings.get('ui.legend.title_one'));
    screen.key(press('Esc'));
    expect(screen.detail).toBe(false);
    screen.key(press('Enter'));
    expect(screen.detail).toBe(true);
    sameCells((g) => new LegendScreen([RECORD, { ...RECORD, id: 'b', name: 'Coldvein Hold' }], { strings, back: () => {} }).draw(g));
    // The record itself is dressed in graphics mode (its rules, colours and blank rows): t-gui-text.test.ts.
  });
});

describe('T-964 Help', () => {
  const rect = { col: 0, row: 0, cols: 40, rows: 30 };

  it('draws the keys a row names as key caps', () => {
    const panel = new HelpPanel(registry, keymap, strings);
    panel.scroll = helpLines(helpMouseRows(strings, true), rect.cols - 2, strings).length;
    const s = surface(40, 30);
    drawHelpPanel(s, rect, panel);
    const caps = of(s, 'keycap').filter((c) => c.rect.row > 0);
    expect(caps.length).toBeGreaterThan(5);
    // Each cap covers a key as Help writes it: no blank at either end.
    for (const c of caps) expect(textOf(s, c.rect)).toMatch(/^\S(.*\S)?$/);
    expect(keySpans(['←', '→', '↑', '↓'], strings)).toEqual([{ from: 0, cols: 4 }]);
    expect(keySpans(['1', '2', '3'], strings)).toEqual([{ from: 0, cols: 3 }]);
    expect(keySpans(['<', 'Shift+<'], strings)).toEqual([{ from: 0, cols: 1 }, { from: 2, cols: 7 }]);
  });

  it('draws a creature, item or building row of the legend with its picture over its glyph', () => {
    const panel = new HelpPanel(registry, keymap, strings);
    panel.setTab(1);
    const s = surface(40, 30);
    const rows = panel.rows((g) => s.glyphs.char(g), true);
    const creature = (p: { readonly pictures?: readonly { readonly sprite: string }[] }): boolean => p.pictures?.[0]?.sprite.startsWith('creature:') === true;
    panel.scroll = helpLines(rows, rect.cols - 2, strings).findIndex(creature);
    drawHelpPanel(s, rect, panel);
    const icons = of(s, 'icon');
    expect(icons.length).toBeGreaterThan(5);
    const first = rows.find(creature);
    expect(icons[0]?.sprite).toBe(first?.pictures?.[0]?.sprite);
    // The picture is two cells square from its glyph's cell (T-1010).
    expect(icons[0]?.rect).toMatchObject({ cols: 2, rows: 2 });
    expect(textOf(s, { ...(icons[0]?.rect ?? rect), cols: 1, rows: 1 })).toBe(Array.from(first?.text ?? '')[0]);
  });
});
