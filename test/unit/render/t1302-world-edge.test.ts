/**
 * T-1302 (play-test 20): every new local map is 96 tiles wide and the glyph map view at 1920 × 1080
 * with no panel open is 120 cells, so the camera's clamp keeps the map against the view's west edge
 * and the 24 columns east of it were the void, drawn black: a gap, not the end of the world. The
 * cells of the map view beyond the map's east and south edges are now the world's edge: a `│` rule in
 * `panel_border` down the first column past the east edge, a `─` along the first row past the south
 * edge meeting it at a `┘`, and a dim `░` hatch in `world_edge` past them; the camera is unchanged,
 * and north of the map (the row under the stock bar) stays the black void (23 § Viewport and camera).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { LOCAL_MAP_W } from '@core/constants';
import { MockCanvas, mockCanvasFactory } from './canvas-mock';

const registry = loadContent();

async function embark(width: number, height: number, zoom?: number): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1302-edge', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width, height, reducedMotion: true });
  await g.start({ embark: 'default' });
  g.changeSettings({ hints: false, ...(zoom === undefined ? {} : { zoom }) });
  g.ui.panel = null;
  g.ui.sidebar = false;
  g.render();
  expect(g.display).toBe('glyphs');
  return g;
}

/** A cell of the frame's buffer: its character and colours. */
function cell(g: Game, col: number, row: number): { ch: string; fg: number; bg: number } {
  const c = g.cellBuffer();
  if (c === null) throw new Error('no cell buffer');
  const i = row * c.cols + col;
  return { ch: g.glyphs.char(c.glyph[i] as number), fg: c.fg[i] as number, bg: c.bg[i] as number };
}

const palette = (id: string): number => {
  const row = registry.table<{ id: string; hex: string }>('palette').byId(id);
  if (row === undefined) throw new Error(`no palette row ${id}`);
  return Number.parseInt(row.hex.slice(1), 16);
};

describe('T-1302 the world\'s edge east of a map narrower than the glyph view', () => {
  it('1920 × 1080, no panel: the camera at the map\'s west edge, a rule down the first column past the map, a hatch beyond', async () => {
    const g = await embark(1920, 1080);
    const map = g.compositor.layout.map;
    expect(map.cols).toBe(120);
    expect(g.ui.camX).toBe(0);
    const edge = map.col + LOCAL_MAP_W - g.ui.camX;
    const black = palette('black');
    // From the row under the stock bar down: the map's last column is ground, then the rule, then the hatch.
    for (let row = map.row + 1; row < map.row + map.rows; row += 1) {
      expect(cell(g, edge - 1, row).ch).not.toBe('│');
      expect(cell(g, edge, row)).toEqual({ ch: '│', fg: palette('panel_border'), bg: black });
      for (const col of [edge + 1, edge + 10, map.col + map.cols - 1]) expect(cell(g, col, row)).toEqual({ ch: '░', fg: palette('world_edge'), bg: black });
    }
  });

  it('a map shorter than the view: a rule along the first row past its south edge, meeting the east rule at a corner', async () => {
    // 4K at the 16-pixel cell (Interface size 1): the view is taller and wider than the map.
    const g = await embark(3840, 2160, 1);
    const map = g.compositor.layout.map;
    expect(map.rows - 1).toBeGreaterThan(LOCAL_MAP_W);
    const east = map.col + LOCAL_MAP_W - g.ui.camX;
    const south = map.row + LOCAL_MAP_W - g.ui.camY;
    expect(cell(g, map.col + 5, south).ch).toBe('─');
    expect(cell(g, east - 1, south).ch).toBe('─');
    expect(cell(g, east, south).ch).toBe('┘');
    expect(cell(g, east, south - 1).ch).toBe('│');
    expect(cell(g, east, south + 1).ch).toBe('░');
    expect(cell(g, map.col + 5, south + 1).ch).toBe('░');
    expect(cell(g, east + 1, south).ch).toBe('░');
  });

  it('the void north of the map, under the stock bar, stays black', async () => {
    const g = await embark(1920, 1080);
    g.ui.camY = -1;
    g.render();
    expect(g.ui.camY).toBe(-1);
    // The compositor's own buffer, before the stock bar is written over its top row.
    const c = g.compositor.compose(g.host.readers, { camX: g.ui.camX, camY: -1, z: g.ui.z, sidebarOpen: false }, g.compositor.layout.cols, g.compositor.layout.rows);
    const map = g.compositor.layout.map;
    for (const col of [map.col, map.col + 50, map.col + map.cols - 1]) expect(c.glyph[map.row * c.cols + col]).toBe(0);
  });
});
