/**
 * T-1303 (T-1280's mock-ups): in graphics mode a panel laid over the map has its `[x]` close key on
 * its title row, right under the stock bar's right end, where the bar's `[s]` Stocks key stood; the
 * two caps stood one over the other in the corner and read as one block. While a panel lies over the
 * map the Stocks key ends a cell left of the close key, so the two stand side by side, a row apart;
 * nothing else moves (24 § Fortress screen layout). Glyph mode sets the panel beside the map, and the
 * key stays at the bar's right end.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { GLYPH_MAP_HOLE, type Rect } from '@render/cellbuffer';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press } from '../ui-fixture';

const registry = loadContent();

async function forest(display: 'glyphs' | 'graphics'): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1303-caps', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080 });
  g.changeSettings({ hints: false, graphicsZoom: 2 });
  await g.startPlayground('forest');
  g.startDisplay(display);
  g.render();
  expect(g.display).toBe(display);
  return g;
}

function open(g: Game, ...keys: string[]): void {
  for (const k of keys) g.handleKey(press(k));
  g.render();
}

/** The text of a row of cells, a hole read as a space. */
function rowText(g: Game, row: number): string {
  const c = g.cellBuffer();
  if (c === null) return '';
  let out = '';
  for (let col = 0; col < c.cols; col += 1) {
    const glyph = c.glyph[row * c.cols + col] as number;
    out += glyph === GLYPH_MAP_HOLE || glyph === 0 ? ' ' : g.glyphs.char(glyph);
  }
  return out;
}

const ptr = (g: Game, col: number, row: number): { x: number; y: number; button: number; clicks: number; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean } => {
  const cell = g.atlas.cellPx;
  const c = g.cssPx(col * cell + cell / 2, row * cell + cell / 2);
  return { x: c.x, y: c.y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
};

function click(g: Game, col: number, row: number): void {
  g.pointerDown(ptr(g, col, row));
  g.pointerUp(ptr(g, col, row));
  g.render();
}

describe('T-1303 the stock bar\'s [s] and a laid-over panel\'s [x] stand side by side', () => {
  for (const panel of ['u', 's', 'd']) {
    it(`graphics, 1920 × 1080, panel ${panel}: the [s] cap ends a cell left of the [x] cap and never shares its columns`, async () => {
      const g = await forest('graphics');
      open(g, panel);
      const l = g.compositor.layout;
      expect(l.over).toBe(true);
      const side = l.sidebar as Rect;
      const bar = rowText(g, l.map.row);
      const title = rowText(g, side.row);
      const s = bar.lastIndexOf('[s]');
      const x = title.lastIndexOf('[x]');
      expect(s).toBeGreaterThan(0);
      expect(x).toBe(side.col + side.cols - 4);
      // Side by side: the [s] cap's last cell a cell left of the [x] cap's first.
      expect(s + 3).toBe(x - 1);
      // Nothing else in the bar's row past the key: the cells to its right are the bar's blank ground.
      expect(bar.slice(s + 3).trim()).toBe('');
    });
  }

  it('the bar still opens Stocks from its key, and the panel\'s [x] still closes it', async () => {
    const g = await forest('graphics');
    open(g, 'u');
    const l = g.compositor.layout;
    const side = l.sidebar as Rect;
    const x = rowText(g, side.row).lastIndexOf('[x]');
    click(g, x + 1, side.row);
    expect(g.ui.panel).toBeNull();
    open(g, 'u');
    const s = rowText(g, l.map.row).lastIndexOf('[s]');
    click(g, s + 1, l.map.row);
    expect(g.ui.panel).toBe('stocks');
  });

  it('with no panel open the key stands at the bar\'s right end, as before', async () => {
    const g = await forest('graphics');
    const l = g.compositor.layout;
    const bar = rowText(g, l.map.row);
    expect(bar.lastIndexOf('[s]')).toBe(l.map.col + l.map.cols - 1 - 3);
  });

  it('glyph mode: the panel stands beside the map, and the key at the end of the bar left of it', async () => {
    const g = await forest('glyphs');
    open(g, 'u');
    const l = g.compositor.layout;
    expect(l.over).not.toBe(true);
    const bar = rowText(g, l.map.row);
    expect(bar.slice(0, l.map.col + l.map.cols).lastIndexOf('[s]')).toBe(l.map.col + l.map.cols - 1 - 3);
  });
});
