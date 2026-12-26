/**
 * T-973, T-1023 and T-1024: the last panels' marks in graphics mode (24 § Graphical interface ›
 * Marks). The sidebar is a panel over its cells, titled by its title row; the Units list and the
 * squad's add and remove lists tick their marked rows; the world generation preview's box is a panel;
 * a word on a panel's edge stands in a gap of its iron. The labor grids' one-cell boxes are one-cell
 * toggles, drawn as sockets in their cell's colour. The Units and embark tabs carry their icons where
 * the row fits with them. Glyph mode's cells and clicks are unchanged; its render goldens guard them.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import { SPRITES } from '@render/sprites/registry';
import { generate } from '@systems/worldgen';
import { drawMark, type MarkScene } from '@ui/graphical/widgets';
import type { EmbarkScreen } from '@ui/screens/embark';
import type { LaborManagerScreen } from '@ui/screens/labor_manager';
import type { WorldMapScreen } from '@ui/screens/world_map';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { tabsWidth } from '@ui/widgets';
import { press, registry, surface } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);

function newGame(mode: 'glyphs' | 'graphics', seed: string, width = 1280): Game {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  return game;
}

/** A fortress on the default embark, a few ticks on, in a mode. */
async function fortress(mode: 'glyphs' | 'graphics'): Promise<Game> {
  const game = newGame(mode, 't973-panels');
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

const inside = (r: Rect, box: Rect): boolean => r.col >= box.col && r.row >= box.row && r.col + r.cols <= box.col + box.cols && r.row + r.rows <= box.row + box.rows;
type Of<K extends UiMark['kind']> = Extract<UiMark, { kind: K }>;
const marksOf = <K extends UiMark['kind']>(s: Surface, kind: K, box?: Rect): Of<K>[] =>
  s.marks.filter((m): m is Of<K> => m.kind === kind && (box === undefined || inside(m.rect, box)));
const hitRects = (s: Surface, box: Rect): Rect[] => s.hits.map((h) => h.rect).filter((r) => inside(r, box));

/**
 * Rects with their rows numbered in order, top first: graphics lays a short panel over the map under
 * the stock bar (T-1222), a row lower than glyph mode, a band of keys at its foot moved up; the
 * order of its rows stays.
 */
function ranked(rs: readonly Rect[]): Rect[] {
  const rows = [...new Set(rs.map((r) => r.row))].sort((p, q) => p - q);
  return rs.map((r) => ({ ...r, row: rows.indexOf(r.row) }));
}

describe('T-973 the sidebar, the marked rows and the world generation box', () => {
  it('the sidebar is one panel over its cells, titled as its title row, recorded before the title row\'s key caps', async () => {
    const game = await fortress('graphics');
    const s = frame(game, () => game.fortress.openPanel('units'));
    const side = game.compositor.layout.sidebar as Rect;
    const panels = marksOf(s, 'panel').filter((m) => m.rect.col === side.col && m.rect.row === side.row);
    expect(panels).toHaveLength(1);
    expect(panels[0]?.rect).toEqual(side);
    const title = panels[0]?.title ?? '';
    expect(title).toMatch(/^Units/);
    expect(s.lines()[side.row]).toContain(title);
    const at = s.marks.indexOf(panels[0] as UiMark);
    const caps = s.marks.filter((m) => m.kind === 'keycap' && m.rect.row === side.row);
    expect(caps.length).toBeGreaterThan(0);
    for (const cap of caps) expect(s.marks.indexOf(cap)).toBeGreaterThan(at);
  }, 60000);

  it('a marked dwarf\'s row in the Units list is marked, the cursor\'s selected', async () => {
    const game = await fortress('graphics');
    game.fortress.openPanel('units');
    game.render();
    game.handleKey(press(' '));
    game.handleKey(press('ArrowDown'));
    game.handleKey(press(' '));
    game.handleKey(press('ArrowDown'));
    const s = frame(game);
    const rows = marksOf(s, 'row', game.compositor.layout.sidebar as Rect);
    expect(rows.filter((m) => m.marked)).toHaveLength(2);
    expect(rows.filter((m) => m.selected)).toHaveLength(1);
    expect(rows.find((m) => m.selected)?.marked).toBe(false);
    expect(game.fortress.units.marks.size).toBe(2);
  }, 60000);

  it('the squad\'s add list draws each dwarf as a row, the marked ones ticked, in graphics mode only, its clicks kept', async () => {
    const open = (game: Game) => () => {
      game.host.submit({ type: 'CreateSquad', name: 'T973' });
      game.host.step(1);
      game.fortress.openPanel('military');
      game.handleKey(press('a'));
      game.handleKey(press(' '));
      game.handleKey(press('ArrowDown'));
    };
    const glyph = await fortress('glyphs');
    const gfx = await fortress('graphics');
    const a = frame(glyph, open(glyph));
    const b = frame(gfx, open(gfx));
    const side = gfx.compositor.layout.sidebar as Rect;
    const choice = gfx.fortress.military.memberChoice;
    expect(choice?.kind).toBe('add');
    expect(choice?.marks.size).toBe(1);
    const rows = marksOf(b, 'row', side).filter((m) => m.rect.row > side.row + 6);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.filter((m) => m.marked)).toHaveLength(1);
    expect(rows.filter((m) => m.selected)).toHaveLength(1);
    const aside = glyph.compositor.layout.sidebar as Rect;
    expect(marksOf(a, 'row', aside).filter((m) => m.rect.row > aside.row + 6)).toEqual([]);
    expect(ranked(hitRects(b, side))).toEqual(ranked(hitRects(a, aside)));
  }, 60000);

  it('the world generation preview\'s box is a panel over its lines', async () => {
    const game = newGame('graphics', 't973-worldgen');
    await game.showMainMenu();
    game.openWorldGen();
    const s = frame(game);
    const panels = marksOf(s, 'panel');
    expect(panels).toHaveLength(1);
    const r = (panels[0] as Of<'panel'>).rect;
    expect(r).toMatchObject({ col: 1, row: 4 });
    const at = (col: number, row: number): string => s.lines()[row]?.charAt(col) ?? '';
    expect(at(r.col, r.row)).toBe('┌');
    expect(at(r.col + r.cols - 1, r.row + r.rows - 1)).toBe('┘');
  });

  it('a word on a panel\'s left, right or bottom edge, and a blank between two words, get their stone back; the rest keep the iron', () => {
    // A 6 × 4 panel: its bottom row `ab c` from col 1, a word in its right column on row 1, a rule on its left.
    const text = new Map<string, string>([['1,3', 'a'], ['2,3', 'b'], ['4,3', 'c'], ['5,1', 'x'], ['0,2', '│']]);
    const opened: string[] = [];
    const pen = { fill: () => {}, outline: () => {}, shaded: () => {}, ctx: {} };
    const scene = {
      pen, theme: { outline: 0, iron: 0, ironLight: 0, brassDark: 0, stoneDark: 0, brass: 0 }, cell: 16, unit: 1,
      cells: { cols: 10, rows: 10 },
      slab: (r: Rect) => { if (r.cols === 1 && r.rows === 1) opened.push(`${r.col},${r.row}`); },
      isRule: (col: number, row: number) => text.get(`${col},${row}`) === '│',
      isBlank: (col: number, row: number) => !text.has(`${col},${row}`),
    } as unknown as MarkScene;
    drawMark(scene, { kind: 'panel', rect: { col: 0, row: 0, cols: 6, rows: 4 } });
    expect(opened.sort()).toEqual(['1,3', '2,3', '3,3', '4,3', '5,1']);
  });
});

describe('T-1023 the labor grids\' one-cell boxes', () => {
  it('the Labors panel draws each box as a one-cell toggle of its state in graphics mode, none in glyph mode, its clicks kept', async () => {
    const glyph = await fortress('glyphs');
    const gfx = await fortress('graphics');
    const a = frame(glyph, () => glyph.fortress.openPanel('labors'));
    const b = frame(gfx, () => gfx.fortress.openPanel('labors'));
    const side = gfx.compositor.layout.sidebar as Rect;
    expect(marksOf(a, 'toggle', side)).toEqual([]);
    const boxes = marksOf(b, 'toggle', side);
    expect(boxes.length).toBeGreaterThan(7);
    for (const m of boxes) {
      expect(m.rect).toMatchObject({ cols: 1, rows: 1 });
      // The glyph under the mark is the box's state as glyph mode draws it.
      expect(b.lines()[m.rect.row]?.charAt(m.rect.col)).toBe(m.on ? '■' : '□');
    }
    // The graphics head is three rows (T-1080), so the clicks move down, but there are as many (each in its own sidebar: graphics lays it over the map, T-1222).
    expect(hitRects(b, side).length).toBe(hitRects(a, glyph.compositor.layout.sidebar as Rect).length);
  }, 60000);

  it('the labor manager draws each box as a lamp of its state across its column (T-1079), its tint kept in the cell, its clicks kept', async () => {
    const glyph = await fortress('glyphs');
    const gfx = await fortress('graphics');
    const a = frame(glyph, () => glyph.openLaborManager({}));
    const b = frame(gfx, () => gfx.openLaborManager({}));
    const all = { col: 0, row: 0, cols: b.cols, rows: b.rows };
    expect(marksOf(a, 'toggle')).toEqual([]);
    // The last row's lamps, one cell each, are the legend's (T-1704).
    const boxes = marksOf(b, 'toggle').filter((m) => m.rect.row < b.rows - 1);
    expect(marksOf(b, 'toggle').length - boxes.length).toBe(5);
    expect(boxes.length).toBeGreaterThan(7);
    const ga = (glyph.topScreen as LaborManagerScreen).grid(a.cols, a.rows);
    const gb = (gfx.topScreen as LaborManagerScreen).grid(b.cols, b.rows, true);
    for (const m of boxes) {
      expect(m).toMatchObject({ look: 'lamp', rect: { cols: gb.cellCols, rows: 1 } });
      expect(b.lines()[m.rect.row]?.charAt(m.rect.col)).toBe(m.on ? '■' : '∙');
    }
    // The cells under the marks are glyph mode's for the same dwarf and labor, colours and all (the
    // graphics head is shorter, so the grid starts higher).
    for (const m of boxes.slice(0, 20)) {
      const k = m.rect.row * b.cells.cols + m.rect.col;
      const j = (m.rect.row - gb.dataRow + ga.dataRow) * a.cells.cols + m.rect.col;
      expect([b.cells.glyph[k], b.cells.fg[k], b.cells.bg[k]]).toEqual([a.cells.glyph[j], a.cells.fg[j], a.cells.bg[j]]);
    }
    expect(hitRects(b, all).length).toBe(hitRects(a, all).length);
  }, 60000);

  it('a one-cell toggle is a socket rimmed in its cell\'s colour, with a plate of that colour when on; an inverted cell gives its background', () => {
    const fills: { w: number; c: number }[] = [];
    const pen = { fill: (_x: number, _y: number, w: number, _h: number, c: number) => fills.push({ w, c }), outline: () => {}, shaded: () => {}, ctx: {} };
    const tint = 0x22ccdd;
    const cells = { cols: 4, rows: 1, fg: [tint, 0, 0, 0], bg: [0, tint, 0, 0] };
    const scene = { pen, theme: { outline: 1, trough: 2, black: 0 }, cell: 16, unit: 1, cells } as unknown as MarkScene;
    drawMark(scene, { kind: 'toggle', rect: { col: 0, row: 0, cols: 1, rows: 1 }, on: true });
    expect(fills.some((f) => f.c === tint && f.w > 1)).toBe(true);
    fills.length = 0;
    drawMark(scene, { kind: 'toggle', rect: { col: 0, row: 0, cols: 1, rows: 1 }, on: false });
    expect(fills.some((f) => f.c === tint)).toBe(false);
    fills.length = 0;
    drawMark(scene, { kind: 'toggle', rect: { col: 1, row: 0, cols: 1, rows: 1 }, on: true });
    expect(fills.some((f) => f.c === tint && f.w > 1)).toBe(true);
  });
});

describe('T-1024 the tabs\' icons', () => {
  it('the Units tabs carry their icons in graphics mode and none in glyph mode; a click on a tab\'s icon chooses it', async () => {
    const glyph = await fortress('glyphs');
    const gfx = await fortress('graphics');
    const a = frame(glyph, () => glyph.fortress.openPanel('units'));
    const b = frame(gfx, () => gfx.fortress.openPanel('units'));
    const side = gfx.compositor.layout.sidebar as Rect;
    expect(marksOf(a, 'tab', side).map((m) => m.icon)).toEqual([undefined, undefined]);
    const tabMarks = marksOf(b, 'tab', side);
    expect(tabMarks.map((m) => m.icon)).toEqual(['icon:panel/units', 'icon:tab/creatures']);
    expect(tabMarks[1]?.active).toBe(false);
    // The row fits the panel to its edge.
    const last = tabMarks[1] as Of<'tab'>;
    expect(last.rect.col + last.rect.cols).toBeLessThanOrEqual(side.col + side.cols);
    const icon = b.hitAt(last.rect.col, last.rect.row);
    expect(icon).toBeDefined();
    icon?.action();
    expect(gfx.fortress.units.tab).toBe(1);
  }, 60000);

  it('a row of tabs is two cells wider for each icon in graphics mode only', () => {
    const items = [{ key: '1', label: 'Dwarves', icon: 'icon:panel/units' }, { key: '2', label: 'All' }];
    const glyph = surface(40, 2);
    const gfx = surface(40, 2);
    gfx.mode = 'graphics';
    expect(tabsWidth(glyph, items, 1)).toBe(Array.from('[1] Dwarves [2] All').length);
    expect(tabsWidth(gfx, items, 1)).toBe(tabsWidth(glyph, items, 1) + 2);
  });

  it('the embark tabs carry their icons where the row fits with them, and keep the glyph layout where it does not', async () => {
    const open = async (width: number): Promise<{ s: Surface; screen: EmbarkScreen }> => {
      const spy = vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
      const game = newGame('graphics', 't973-embark', width);
      await game.showMainMenu();
      const world = generate('t965-world', 64, game.registry);
      game.openWorldMap(world);
      game.openEmbark(world, (game.topScreen as WorldMapScreen).regionId);
      const s = frame(game);
      spy.mockRestore();
      return { s, screen: game.topScreen as EmbarkScreen };
    };
    const wide = await open(1600);
    const icons = marksOf(wide.s, 'tab').map((m) => m.icon);
    expect(icons).toEqual(['icon:panel/units', 'icon:panel/stocks', 'icon:panel/animals']);
    const supplies = marksOf(wide.s, 'tab')[1] as Of<'tab'>;
    wide.s.hitAt(supplies.rect.col, supplies.rect.row)?.action();
    expect(wide.screen.tab).toBe(1);
    const narrow = await open(1280);
    expect(marksOf(narrow.s, 'tab').map((m) => m.icon)).toEqual([undefined, undefined, undefined]);
  }, 60000);
});

describe('T-1032 the All tab\'s and Help\'s tab icons', () => {
  it('Help\'s Keys, Legend and Start tabs carry their icons in graphics mode, none in glyph mode, the row inside the sidebar', async () => {
    const glyph = await fortress('glyphs');
    const gfx = await fortress('graphics');
    const a = frame(glyph, () => glyph.fortress.openPanel('help'));
    const b = frame(gfx, () => gfx.fortress.openPanel('help'));
    const side = gfx.compositor.layout.sidebar as Rect;
    expect(marksOf(a, 'tab', side).map((m) => m.icon)).toEqual([undefined, undefined, undefined, undefined]);
    const tabMarks = marksOf(b, 'tab', side);
    expect(tabMarks.map((m) => m.icon)).toEqual(['icon:tab/keys', 'icon:tab/legend', 'icon:tab/start', 'icon:tab/later']);
    for (const m of tabMarks) expect(m.rect.col + m.rect.cols).toBeLessThanOrEqual(side.col + side.cols);
    // Each icon is a picture of its own (T-956's check covers its art).
    for (const m of tabMarks) expect(SPRITES.has(m.icon as string), m.icon).toBe(true);
  }, 60000);
});
