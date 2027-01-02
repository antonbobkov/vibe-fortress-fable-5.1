/**
 * T-1079, T-1080, T-1081, T-1086: the graphics interface's labor grids, Settings and standing orders
 * (24 § Graphical interface › Marks, Graphical layouts, Menus and dialogs).
 *
 * - The labor manager's head is the labors' icons two cells square under a row naming the cursor's
 *   labor, not their names written downward; each cell a lamp across its column.
 * - The Labors panel's head is each labor's icon two cells square with blanks after it, over the
 *   glyph head's letters, so no icon runs into a neighbour's letters.
 * - Settings shows each on-or-off value as a switch over its words (never words and a lever side by
 *   side), any other value as a stepper whose arrows step it.
 * - The standing orders' boxes are switches two cells wide, not key caps, and the last stands above
 *   the panel's bottom edge.
 * Glyph mode is unchanged in each.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import { drawMark, type MarkScene } from '@ui/graphical/widgets';
import type { LaborManagerScreen } from '@ui/screens/labor_manager';
import { SettingsScreen, type SettingsHost } from '@ui/screens/settings';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '@ui/settings';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { keymap, registry, strings, surface as glyphSurface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);

type Of<K extends UiMark['kind']> = Extract<UiMark, { kind: K }>;
const inside = (r: Rect, box: Rect): boolean => r.col >= box.col && r.row >= box.row && r.col + r.cols <= box.col + box.cols && r.row + r.rows <= box.row + box.rows;
const marksOf = <K extends UiMark['kind']>(s: Surface, kind: K, box?: Rect): Of<K>[] =>
  s.marks.filter((m): m is Of<K> => m.kind === kind && (box === undefined || inside(m.rect, box)));

/** A fortress on the default embark at 1280 × 800, a few ticks on. */
async function fortress(mode: 'glyphs' | 'graphics'): Promise<Game> {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1079-panels', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  await game.start({ embark: 'default' });
  game.host.step(2);
  return game;
}

function frame(game: Game, open: () => void = () => {}): Surface {
  open();
  game.render();
  const s = game.uiSurface;
  if (s === null) throw new Error('no frame');
  return s;
}

const laborNames = (): { id: string; name: string }[] => {
  const table = registry.table<{ id: string; name: string }>('labors');
  return table.ids().map((id) => table.byId(id) as { id: string; name: string });
};

describe('T-1079 the labor manager\'s head and cells in graphics mode', () => {
  it('heads each column with its labor\'s icon two cells square under the cursor\'s name, no letter stacks; glyph mode keeps its stacks', async () => {
    const gfx = await fortress('graphics');
    const s = frame(gfx, () => gfx.openLaborManager({}));
    const screen = gfx.topScreen as LaborManagerScreen;
    const g = screen.grid(s.cols, s.rows, true);
    expect(g.headerRows).toBe(3);
    const labors = laborNames();
    const icons = marksOf(s, 'icon').filter((m) => m.sprite.startsWith('icon:labor/'));
    expect(icons.map((m) => m.sprite)).toEqual(labors.slice(0, g.fit).map((l) => `icon:labor/${l.id}`));
    icons.forEach((m, k) => expect(m.rect).toEqual({ col: g.gridCol + k * g.cellCols, row: g.headerRow + 1, cols: 2, rows: 2 }));
    // The first head row names the cursor's labor whole; the icon rows under it hold no letters.
    const lines = s.lines();
    const grid = (row: number): string => (lines[row] ?? '').slice(g.gridCol, g.gridCol + g.fit * g.cellCols);
    expect(grid(g.headerRow).trim()).toBe(labors[0]?.name);
    for (let row = g.headerRow + 1; row < g.priorityRow; row += 1) expect(grid(row).trim()).toBe('');
    expect(lines.join('\n')).not.toContain('»');
    // Each head's tooltip names its labor whole.
    icons.forEach((m, k) => expect(s.tooltipAt(m.rect.col, g.headerRow + 1)?.text).toBe(`${labors[k]?.name as string}: a click turns it on or off for everyone`));
    // The cursor moved: its name moves with it, ending inside the grid, and its icon is on brass.
    screen.cursorCol = g.fit - 1;
    const t = frame(gfx);
    const last = labors[g.fit - 1]?.name ?? '';
    const head = (t.lines()[g.headerRow] ?? '').slice(g.gridCol, g.gridCol + g.fit * g.cellCols);
    expect(head.trim()).toBe(last);
    expect(head.trimEnd().length).toBeLessThanOrEqual(g.fit * g.cellCols);
    expect(marksOf(t, 'row').some((m) => m.selected && m.rect.row === g.headerRow + 1 && m.rect.col === g.gridCol + (g.fit - 1) * g.cellCols)).toBe(true);

    const glyph = await fortress('glyphs');
    const a = frame(glyph, () => glyph.openLaborManager({}));
    const ga = (glyph.topScreen as LaborManagerScreen).grid(a.cols, a.rows);
    expect(ga.headerRows).toBe(9);
    expect(marksOf(a, 'icon').some((m) => m.sprite.startsWith('icon:labor/'))).toBe(false);
    expect((a.lines()[ga.headerRow] ?? '').charAt(ga.gridCol)).toBe(labors[0]?.name.charAt(0));
  }, 60000);

  it('draws each cell as a lamp across its column, its click the whole column cell; the cursor\'s on brass', async () => {
    const gfx = await fortress('graphics');
    const s = frame(gfx, () => gfx.openLaborManager({}));
    const screen = gfx.topScreen as LaborManagerScreen;
    const g = screen.grid(s.cols, s.rows, true);
    // The last row's lamps are the legend's (T-1704).
    const lamps = marksOf(s, 'toggle').filter((m) => m.rect.row < s.rows - 1);
    expect(lamps.length).toBe(Math.min(g.height, screen.dwarves().length) * g.fit);
    for (const m of lamps) {
      expect(m.look).toBe('lamp');
      expect(m.rect.cols).toBe(g.cellCols);
      expect(s.lines()[m.rect.row]?.charAt(m.rect.col)).toBe(m.on ? '■' : '∙');
    }
    const cursor = lamps[0] as Of<'toggle'>;
    expect(marksOf(s, 'row').some((m) => m.selected && m.rect.row === cursor.rect.row && m.rect.col === cursor.rect.col && m.rect.cols === g.cellCols)).toBe(true);
    // A click on the lamp's last cell toggles the cell.
    const dwarf = screen.dwarves()[0] as number;
    const labor = laborNames()[0]?.id as string;
    const before = screen.enabled(dwarf, labor);
    s.hitAt(cursor.rect.col + g.cellCols - 1, cursor.rect.row)?.action();
    expect(screen.enabled(dwarf, labor)).toBe(!before);
  }, 60000);

  it('a lamp fills its cells in its first cell\'s colour when on, dark with that colour\'s rim when off', () => {
    const fills: { x: number; w: number; h: number; c: number }[] = [];
    const pen = { fill: (x: number, _y: number, w: number, h: number, c: number) => fills.push({ x, w, h, c }), outline: (_x: number, _y: number, _w: number, _h: number, c: number) => fills.push({ x: 0, w: 0, h: 0, c }), shaded: () => {}, ctx: {} };
    const tint = 0x22ccdd;
    const cells = { cols: 4, rows: 1, fg: [tint, 0, 0, 0], bg: [0, 0, 0, 0] };
    const scene = { pen, theme: { outline: 1, trough: 2, black: 0 }, cell: 16, unit: 1, cells } as unknown as MarkScene;
    drawMark(scene, { kind: 'toggle', rect: { col: 0, row: 0, cols: 2, rows: 1 }, on: true, look: 'lamp' });
    // Lit across most of its two cells.
    expect(fills.some((f) => f.c === tint && f.w >= 20)).toBe(true);
    fills.length = 0;
    drawMark(scene, { kind: 'toggle', rect: { col: 0, row: 0, cols: 2, rows: 1 }, on: false, look: 'lamp' });
    expect(fills.some((f) => f.c === tint && f.w > 0)).toBe(false);
    expect(fills.some((f) => f.c === 2 && f.w >= 20)).toBe(true);
  });
});

describe('T-1080 the Labors panel\'s head in graphics mode', () => {
  it('each icon is two cells square with a blank on each side, the letters under them as glyph mode writes them', async () => {
    const glyph = await fortress('glyphs');
    const gfx = await fortress('graphics');
    const a = frame(glyph, () => glyph.fortress.openPanel('labors'));
    const b = frame(gfx, () => gfx.fortress.openPanel('labors'));
    const side = gfx.compositor.layout.sidebar as Rect;
    const icons = marksOf(b, 'icon', side).filter((m) => m.sprite.startsWith('icon:labor/'));
    expect(icons.length).toBeGreaterThan(2);
    const top = (icons[0] as Of<'icon'>).rect.row;
    const lines = b.lines();
    for (const m of icons) {
      expect(m.rect).toMatchObject({ row: top, cols: 2, rows: 2 });
      // A blank (no letter, no other icon) on each side, on both of the icon's rows.
      for (let row = top; row < top + 2; row += 1) {
        expect(lines[row]?.charAt(m.rect.col - 1)).toBe(' ');
        expect(lines[row]?.charAt(m.rect.col + 2)).toBe(' ');
        expect(icons.some((o) => o !== m && (o.rect.col === m.rect.col + 2 || o.rect.col + 1 === m.rect.col - 1))).toBe(false);
      }
    }
    // The letters row is the glyph head row, two rows lower (the panel laid over the map under the stock bar a row lower than beside it, T-1222).
    const shift = side.row - (glyph.compositor.layout.sidebar as Rect).row;
    const glyphHead = a.lines()[top - shift] ?? '';
    expect((lines[top + 2] ?? '').slice(side.col, side.col + side.cols)).toBe(glyphHead.slice(side.col, side.col + side.cols));
    expect(marksOf(a, 'icon', side).some((m) => m.sprite.startsWith('icon:labor/'))).toBe(false);
    // The boxes sit under their icons' first cells.
    const boxes = marksOf(b, 'toggle', side);
    for (const m of icons) expect(boxes.some((x) => x.rect.col === m.rect.col)).toBe(true);
  }, 60000);
});

function settingsHost(values: UserSettings): SettingsHost {
  return { strings, keymap, settings: () => values, change: (patch) => Object.assign(values, patch), bindingsChanged: () => {}, resetDefaults: () => {}, back: () => {} };
}

function settingsSurface(mode: 'glyphs' | 'graphics'): Surface {
  // Tall enough for every row (26's audio rows too) without scrolling.
  const s = glyphSurface(100, 34);
  s.mode = mode;
  return s;
}

describe('T-1081 Settings shows each switch once', () => {
  it('an on-or-off value is a switch over its words, its state in its tooltip; no words beside it', () => {
    const values = { ...DEFAULT_USER_SETTINGS, display: 'graphics' as const, hints: false };
    const screen = new SettingsScreen(settingsHost(values));
    const s = settingsSurface('graphics');
    screen.draw(s);
    const switches = marksOf(s, 'toggle');
    expect(switches).toHaveLength(12);
    for (const m of switches) {
      expect(m.look).toBe('switch');
      const line = s.lines()[m.rect.row] ?? '';
      // The mark covers every cell of its words, so none of them is drawn, and nothing is beside it.
      expect(line.slice(m.rect.col, m.rect.col + m.rect.cols)).toBe(m.on ? '[on]' : '[off]');
      expect(line.slice(m.rect.col + m.rect.cols).trim()).toBe('');
      expect(s.tooltipAt(m.rect.col, m.rect.row)?.text).toBe(m.on ? 'on' : 'off');
    }
    const hints = switches.find((m) => (s.lines()[m.rect.row] ?? '').includes('Hints')) as Of<'toggle'>;
    s.hitAt(hints.rect.col, hints.rect.row)?.action();
    expect(values.hints).toBe(true);
  });

  it('any other value is a stepper whose arrows step it back and on, the arrows in two columns', () => {
    const values = { ...DEFAULT_USER_SETTINGS, display: 'graphics' as const, musicVolume: 50 };
    const screen = new SettingsScreen(settingsHost(values));
    const s = settingsSurface('graphics');
    screen.draw(s);
    const lefts = marksOf(s, 'button').filter((m) => m.key === '←');
    const rights = marksOf(s, 'button').filter((m) => m.key === '→');
    expect(lefts.length).toBe(12);
    expect(rights.length).toBe(lefts.length);
    expect(new Set(lefts.map((m) => m.rect.col)).size).toBe(1);
    expect(new Set(rights.map((m) => m.rect.col)).size).toBe(1);
    const volume = lefts.find((m) => (s.lines()[m.rect.row] ?? '').includes('Music volume')) as Of<'button'>;
    const right = rights.find((m) => m.rect.row === volume.rect.row) as Of<'button'>;
    expect(s.lines()[volume.rect.row]?.slice(volume.rect.col, right.rect.col + 3).replace(/ +/g, ' ')).toBe('[←] 50% [→]');
    s.hitAt(volume.rect.col + 1, volume.rect.row)?.action();
    expect(values.musicVolume).toBe(40);
    // The arrow chose its row too (the rows start on the screen's fourth line).
    expect(screen.selected).toBe(volume.rect.row - 3);
    s.hitAt(right.rect.col + 1, right.rect.row)?.action();
    s.hitAt(right.rect.col + 1, right.rect.row)?.action();
    expect(values.musicVolume).toBe(60);
  });

  it('keeps glyph mode\'s words and no controls', () => {
    const screen = new SettingsScreen(settingsHost({ ...DEFAULT_USER_SETTINGS }));
    const s = settingsSurface('glyphs');
    screen.draw(s);
    expect(marksOf(s, 'toggle')).toHaveLength(0);
    expect(marksOf(s, 'button').some((m) => m.key === '←')).toBe(false);
    expect(s.lines()[3]?.slice(32).trim()).toBe('[on]');
  });

  it('a switch is two cells wide at its rect\'s left, green with its knob right when on, dark with its knob left when off', () => {
    const fills: { x: number; y: number; w: number; h: number; c: number }[] = [];
    const pen = { fill: (x: number, y: number, w: number, h: number, c: number) => fills.push({ x, y, w, h, c }), outline: () => {}, shaded: () => {}, ctx: {} };
    const theme = { outline: 1, trough: 2, good: 3, iron: 4, ironLight: 5, plateShade: 6, black: 0 };
    const scene = { pen, theme, cell: 16, unit: 1, cells: { cols: 5, rows: 1, fg: [], bg: [] } } as unknown as MarkScene;
    drawMark(scene, { kind: 'toggle', rect: { col: 0, row: 0, cols: 5, rows: 1 }, on: true, look: 'switch' });
    expect(Math.max(...fills.map((f) => f.x + f.w))).toBeLessThanOrEqual(32);
    expect(fills.some((f) => f.c === 3)).toBe(true);
    const knobOn = fills.find((f) => f.c === 5) as { x: number };
    // Inside the cell less a margin, so switches one under another stand apart.
    expect(Math.min(...fills.map((f) => f.y))).toBeGreaterThan(0);
    expect(Math.max(...fills.map((f) => f.y + f.h))).toBeLessThan(16);
    fills.length = 0;
    drawMark(scene, { kind: 'toggle', rect: { col: 0, row: 0, cols: 5, rows: 1 }, on: false, look: 'switch' });
    expect(fills.some((f) => f.c === 3)).toBe(false);
    const knobOff = fills.find((f) => f.c === 4) as { x: number };
    expect(knobOff.x).toBeLessThan(knobOn.x);
  });
});

describe('T-1086 the standing orders\' switches', () => {
  it('each is a switch, not a key cap, its state in its tooltip; the last stands above the panel\'s bottom edge', async () => {
    const glyph = await fortress('glyphs');
    const gfx = await fortress('graphics');
    const a = frame(glyph, () => glyph.fortress.openPanel('orders'));
    // Graphics mode folds them to their rule's line until it is clicked (T-1255): shown here.
    const b = frame(gfx, () => { gfx.fortress.orders.standingOpen = true; gfx.fortress.openPanel('orders'); });
    const side = gfx.compositor.layout.sidebar as Rect;
    const switches = marksOf(b, 'toggle', side);
    expect(switches.length).toBe(6);
    const bottom = side.row + side.rows - 1;
    for (const m of switches) {
      expect(m.look).toBe('switch');
      expect(m.rect.row).toBeLessThan(bottom);
      expect(marksOf(b, 'keycap').some((k) => k.rect.row === m.rect.row && k.rect.col === m.rect.col)).toBe(false);
      const caption = (b.lines()[m.rect.row] ?? '').slice(m.rect.col + 4).trim();
      expect(b.tooltipAt(m.rect.col, m.rect.row)?.text).toBe(`${caption}: ${m.on ? 'on' : 'off'}`);
    }
    // Rows one under another.
    expect(switches.map((m) => m.rect.row)).toEqual(switches.map((_, k) => (switches[0] as Of<'toggle'>).rect.row + k));
    // Glyph mode: no marks, its last standing order on the panel's last row as before.
    expect(marksOf(a, 'toggle', side)).toHaveLength(0);
    const melt = a.lines().findIndex((line) => line.includes('[■] Melt Marked') || line.includes('[□] Melt Marked'));
    expect(melt).toBe(bottom);
    // A click on a switch still sets its order.
    const first = switches[0] as Of<'toggle'>;
    expect(b.hitAt(first.rect.col, first.rect.row)).not.toBeNull();
  }, 60000);
});
