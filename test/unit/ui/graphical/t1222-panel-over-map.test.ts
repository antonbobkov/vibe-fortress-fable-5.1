/**
 * T-1222 (play-test 12, step B): in graphics mode a panel short enough lies over the map, which
 * keeps the whole width; it stands under the stock bar at the right edge, as tall as its rows, and
 * the map shows below it. A panel as tall as the view stands beside the map as before, unless its
 * lists scroll (T-1241: then it is laid over, cut above the corner boxes). The panel
 * covers the map: a pointer on it is off the map and a click on it never reaches the map. The
 * minimap and the camera bar keep the corner: a panel that would reach them stops above them
 * (T-1233; 24 § Fortress screen layout). Glyph mode keeps the sidebar beside the map.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SIDEBAR_COLS } from '@core/constants';
import { computeLayout, GLYPH_MAP_HOLE, type Rect } from '@render/cellbuffer';
import { GUI_PANEL_OVER_SHARE } from '@ui/constants';
import { panelFit, recordsAt } from '@ui/graphical/panel-over';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press, surface, theme } from '../ui-fixture';

const registry = loadContent();

async function forest(display: 'glyphs' | 'graphics', height = 1080): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1222-over', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height });
  g.changeSettings({ hints: false, graphicsZoom: 2 });
  await g.startPlayground('forest');
  g.startDisplay(display);
  g.render();
  expect(g.display).toBe(display);
  return g;
}

const ptr = (g: Game, col: number, row: number): { x: number; y: number; button: number; clicks: number; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean } => {
  const cell = g.atlas.cellPx;
  const c = g.cssPx(col * cell + cell / 2, row * cell + cell / 2);
  return { x: c.x, y: c.y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
};

function open(g: Game, ...keys: string[]): void {
  for (const k of keys) g.handleKey(press(k));
  g.render();
}

/** The text of a row of cells between two columns, a hole read as a space. */
function text(g: Game, row: number, col0: number, col1: number): string {
  const c = g.cellBuffer();
  if (c === null) return '';
  let out = '';
  for (let col = col0; col < col1; col += 1) {
    const glyph = c.glyph[row * c.cols + col] as number;
    out += glyph === GLYPH_MAP_HOLE || glyph === 0 ? ' ' : g.glyphs.char(glyph);
  }
  return out;
}

const within = (r: Rect, col: number, row: number): boolean => col >= r.col && row >= r.row && col < r.col + r.cols && row < r.row + r.rows;

describe('T-1222 the layout of a panel laid over the map', () => {
  it('computeLayout gives the map every column and the sidebar the rows asked for, under the stock bar', () => {
    const beside = computeLayout(120, 67, true);
    expect(beside.map.cols).toBe(120 - SIDEBAR_COLS);
    expect(beside.sidebar).toEqual({ col: 120 - SIDEBAR_COLS, row: 0, cols: SIDEBAR_COLS, rows: beside.map.rows });
    expect(beside.over).toBeUndefined();
    const over = computeLayout(120, 67, true, 12);
    expect(over.map).toEqual({ ...beside.map, cols: 120 });
    expect(over.sidebar).toEqual({ col: 120 - SIDEBAR_COLS, row: 1, cols: SIDEBAR_COLS, rows: 12 });
    expect(over.over).toBe(true);
    // No taller than the map view under the bar; shut, there is no sidebar to lay over anything.
    expect(computeLayout(120, 67, true, 500).sidebar?.rows).toBe(over.map.rows - 1);
    expect(computeLayout(120, 67, false, 12)).toEqual(computeLayout(120, 67, false));
  });
});

describe('T-1222 the rows a panel takes', () => {
  const rect: Rect = { col: 0, row: 0, cols: 36, rows: 30 };
  const drawn = (rows: readonly number[]): ReturnType<typeof surface> => {
    const s = surface(36, 30);
    for (const row of rows) s.text(2, row, 'words', theme.text);
    return s;
  };

  it('down to its last row drawn on, and a blank row under them for the frame', () => {
    const s = drawn([0, 1, 2, 5]);
    expect(panelFit(s, rect, recordsAt(surface(1, 1)), theme.black)).toEqual({ rows: 7, foot: 1, footer: 0, footerAt: 30 });
  });

  it('a band at its foot under three or more blank rows stands a blank row under the rest', () => {
    const s = drawn([0, 1, 2, 3, 4, 5, 26, 28]);
    // Rows 0–5, a blank row, the band's three rows (26, 27 blank, 28), the foot.
    expect(panelFit(s, rect, recordsAt(surface(1, 1)), theme.black)).toEqual({ rows: 11, foot: 1, footer: 3, footerAt: 26 });
  });

  it('rows two blank rows apart are one list, kept whole', () => {
    const s = drawn([0, 1, 2, 3, 4, 5, 8, 11, 14, 17, 20, 23, 26]);
    expect(panelFit(s, rect, recordsAt(surface(1, 1)), theme.black)).toEqual({ rows: 28, foot: 1, footer: 0, footerAt: 30 });
  });

  it('a record of the panel on a blank row counts as drawn on; a cell in the rule column does not', () => {
    const s = drawn([0, 1]);
    s.put(0, 12, 0x41, theme.text, theme.black);
    const from = recordsAt(s);
    s.hit({ col: 4, row: 9, cols: 6, rows: 1 }, () => undefined);
    expect(panelFit(s, rect, from, theme.black).rows).toBe(11);
  });
});

describe('T-1222 a short panel lies over the full-width map at 1920 × 1080', () => {
  it('Designate: the map keeps every column, the panel is as tall as its rows, and the map shows below it', async () => {
    const g = await forest('graphics');
    const shut = g.compositor.layout.map;
    const centre = g.mapView.centre();
    open(g, 'd');
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    expect(l.map).toEqual(shut);
    const side = l.sidebar as Rect;
    expect(side).toMatchObject({ col: l.cols - SIDEBAR_COLS, row: 1, cols: SIDEBAR_COLS });
    expect(side.rows).toBeGreaterThan(8);
    expect(side.rows).toBeLessThanOrEqual(Math.floor(GUI_PANEL_OVER_SHARE * (l.map.rows - 1)));
    // Opening it moved nothing on the map.
    expect(g.mapView.centre()).toEqual(centre);
    // The title under the stock bar; the last row a blank one for the frame's edge; then the map's holes.
    expect(text(g, side.row, side.col, side.col + side.cols)).toContain('Designate');
    expect(text(g, side.row + side.rows - 1, side.col + 1, side.col + side.cols).trim()).toBe('');
    expect(text(g, side.row + side.rows - 2, side.col + 1, side.col + side.cols).trim()).not.toBe('');
    const c = g.cellBuffer();
    expect(c).not.toBeNull();
    for (const row of [side.row + side.rows, side.row + side.rows + 5]) {
      for (const col of [side.col, side.col + 10, side.col + side.cols - 1]) expect(c?.glyph[row * (c?.cols ?? 0) + col]).toBe(GLYPH_MAP_HOLE);
    }
    // No mark, click or tooltip of the panel in the rows under it (the minimap's boxes lie far lower).
    const surface = g.uiSurface;
    expect(surface).not.toBeNull();
    const under: Rect = { col: side.col, row: side.row + side.rows, cols: side.cols, rows: 6 };
    const meets = (r: Rect): boolean => r.col < under.col + under.cols && r.col + r.cols > under.col && r.row < under.row + under.rows && r.row + r.rows > under.row;
    expect(surface?.marks.filter((m) => meets(m.rect))).toEqual([]);
    expect(surface?.hits.filter((h) => meets(h.rect))).toEqual([]);
    expect(surface?.tooltips.filter((t) => meets(t.rect))).toEqual([]);
    expect(within(side, side.col, side.row)).toBe(true);
  });

  it('the Wild tab keeps its line of keys a blank row under its rows, not at the view\'s foot', async () => {
    const g = await forest('graphics');
    open(g, 'n', '2');
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    const side = l.sidebar as Rect;
    expect(side.rows).toBeLessThan(12);
    const keys = text(g, side.row + side.rows - 2, side.col + 1, side.col + side.cols);
    expect(keys).toContain('hunt');
    expect(text(g, side.row + side.rows - 1, side.col + 1, side.col + side.cols).trim()).toBe('');
  });

  it('a pointer on the panel is off the map, and a click on its blank cells never reaches the map', async () => {
    const g = await forest('graphics');
    open(g, 'd');
    const side = g.compositor.layout.sidebar as Rect;
    const blank = { col: side.col + Math.floor(side.cols / 2), row: side.row + side.rows - 1 };
    g.pointerMove(ptr(g, blank.col, blank.row));
    g.render();
    expect(g.fortress.hoverPoint()).toBeNull();
    g.pointerDown(ptr(g, blank.col, blank.row));
    g.pointerUp(ptr(g, blank.col, blank.row));
    g.render();
    expect(g.fortress.tool.anchor).toBeNull();
    // Left of the panel, on the same row, the map is the map: the hover is a tile, a click a corner.
    const map = { col: side.col - 10, row: blank.row };
    g.pointerMove(ptr(g, map.col, map.row));
    g.render();
    expect(g.fortress.hoverPoint()).not.toBeNull();
    g.pointerDown(ptr(g, map.col, map.row));
    g.pointerUp(ptr(g, map.col, map.row));
    g.render();
    expect(g.fortress.tool.anchor).not.toBeNull();
    // And below the panel, at the map view's right edge, too.
    g.handleKey(press('Escape'));
    open(g, 'd');
    const right = { col: side.col + side.cols - 3, row: side.row + side.rows + 3 };
    g.pointerMove(ptr(g, right.col, right.row));
    g.render();
    expect(g.fortress.hoverPoint()).not.toBeNull();
  });

  it('the minimap and the camera bar keep the view\'s bottom right corner under a short panel', async () => {
    const g = await forest('graphics');
    const shut = g.fortress.minimap.layout();
    open(g, 'd');
    const l = g.fortress.minimap.layout();
    expect(l).not.toBeNull();
    expect(l?.box).toEqual(shut?.box);
    expect(l?.camera?.box).toEqual(shut?.camera?.box);
  });

  it('they never step left of a laid-over panel: one that would reach them and cannot lay itself out above them stands beside the map (T-1233)', async () => {
    // A short window: Designate's rows would reach the row above the camera bar, and the five rows
    // above the boxes are too few for it (before T-1233 it lay over the map and they stepped left).
    const g = await forest('graphics', 520);
    open(g, 'd');
    const lay = g.compositor.layout;
    expect(lay.over).toBeUndefined();
    const side = lay.sidebar as Rect;
    expect(side.rows).toBe(lay.map.rows);
    const l = g.fortress.minimap.layout();
    expect(l).not.toBeNull();
    // At the bottom right of the map view it leaves.
    expect((l?.box.col ?? 0) + (l?.box.cols ?? 0)).toBe(lay.map.cols - 1);
    for (const b of [l?.box, l?.gauge, l?.camera?.box]) if (b !== undefined) expect(b.col + b.cols).toBeLessThan(side.col);
  });

  it('a panel as tall as the view whose list scrolls is laid over the full-width map too, cut above the corner boxes (T-1241)', async () => {
    const g = await forest('graphics');
    const shut = g.compositor.layout.map;
    // A category's Build list: each building two rows. Before T-1241 it stood beside the map.
    open(g, 'b', 'f');
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    expect(l.map).toEqual(shut);
    const side = l.sidebar as Rect;
    expect(side.rows).toBeGreaterThan(Math.floor(GUI_PANEL_OVER_SHARE * (l.map.rows - 1)) - 10);
    const boxes = g.fortress.minimap.layout();
    expect(side.row + side.rows).toBeLessThan(Math.min(boxes?.box.row ?? 0, boxes?.camera?.box.row ?? Infinity));
  });

  it('glyph mode keeps the sidebar beside the map for every panel', async () => {
    const g = await forest('glyphs');
    open(g, 'd');
    const l = g.compositor.layout;
    expect(l.over).toBeUndefined();
    expect(l.map.cols).toBe(l.cols - SIDEBAR_COLS);
    expect(g.fortress.sidebarOver()).toBeNull();
  });
});
