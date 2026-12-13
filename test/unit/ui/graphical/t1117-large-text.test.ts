/**
 * T-1117: large text on a laptop screen, and a browser zoom that never shrinks the text (23 § Canvas
 * and cells, 24 § Accessibility and comfort). The fit is over the window's device pixels rounded,
 * and a grid short of them by less than one CSS pixel fits; in graphics mode an Interface size of
 * 1 or more keeps the large-text grid (`GRAPHICS_MIN_VIEW_COLS` × `GRAPHICS_MIN_VIEW_ROWS`), so
 * 1.5 shows at 1280 × 800 as 53 × 33 cells of 24 px; glyph mode keeps its 80 × 45.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { computeViewport, fitPx, leastCanvasPx } from '@render/cellbuffer';
import { GRAPHICS_MIN_VIEW_COLS, GRAPHICS_MIN_VIEW_ROWS } from '@render/constants';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';

const registry = loadContent();

function game(width: number, height: number, display: 'glyphs' | 'graphics', dpr = 1, canvas = new MockCanvas()): Game {
  const g = new Game({ canvas, seed: 't1117', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: dpr, width, height, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.startDisplay(display);
  return g;
}

describe('T-1117 a browser zoom never costs a zoom step', () => {
  it('fits over the device pixels rounded, a CSS pixel short still fitting', () => {
    expect(fitPx(1280, 1)).toBe(1280);
    expect(fitPx(1279, 1)).toBe(1279);
    expect(fitPx(853.33, 1.5)).toBe(1281);
    expect(fitPx(853, 1.5)).toBe(1281);
    // 175 % of a 1280 px screen: 731 CSS px are 1279.25 device px.
    expect(fitPx(731, 1.75)).toBe(1280);
    // 300 %: 426 CSS px are 1278.
    expect(fitPx(426, 3)).toBe(1280);
  });

  it('Game.resize(853.33, 533.33, 1.5) keeps zoom 1 and the 80-column grid', () => {
    const g = game(1280, 800, 'glyphs');
    g.resize(853.33, 533.33, 1.5);
    expect(g.ui.zoom).toBe(1);
    expect(g.atlas.cellPx).toBe(16);
    expect(g.viewCols).toBe(80);
    g.resize(731, 457, 1.75);
    expect(g.ui.zoom).toBe(1);
    expect(g.viewCols).toBe(80);
  });

  it('the backing store rounds as the fit does', () => {
    const canvas = new MockCanvas();
    const g = game(1280, 800, 'glyphs', 1, canvas);
    g.resize(853.33, 533.33, 1.5);
    expect([canvas.width, canvas.height]).toEqual([1280, 800]);
  });
});

describe('T-1117 large text on a small window in graphics mode', () => {
  it('Interface size 1.5 at 1280 × 800 draws 24 px cells, 1.5 × those of size 1, over 53 × 33 cells', () => {
    const g = game(1280, 800, 'graphics');
    expect(g.atlas.cellPx).toBe(16);
    g.changeSettings({ zoom: 1.5 });
    expect(g.ui.zoom).toBe(1.5);
    expect(g.atlas.cellPx).toBe(24);
    expect([g.viewCols, g.viewRows]).toEqual([53, 33]);
    // The status row, as every row, is drawn in those cells: its letters are 1.5 × their size at 1.
    g.changeSettings({ zoom: 1 });
    expect(g.atlas.cellPx).toBe(16);
  });

  it('1366 × 768 and 1440 × 900 take 1.5; 2 steps down to 1.5 there', () => {
    for (const [w, h] of [[1366, 768], [1440, 900]] as const) {
      const g = game(w, h, 'graphics');
      g.changeSettings({ zoom: 1.5 });
      expect(g.ui.zoom).toBe(1.5);
      g.changeSettings({ zoom: 2 });
      expect(g.ui.zoom).toBe(1.5);
    }
  });

  it('glyph mode keeps its 80 × 45 grid: 1.5 at 1280 × 800 shows at 1', () => {
    const g = game(1280, 800, 'glyphs');
    g.changeSettings({ zoom: 1.5 });
    expect(g.ui.zoom).toBe(1);
    expect(computeViewport(1280, 800, 1.5).zoom).toBe(1);
  });

  it('a small window keeps 16 px cells in graphics mode with Auto, not 12 px ones', () => {
    const g = game(1024, 640, 'graphics');
    expect(g.ui.zoom).toBe(1);
    expect([g.viewCols, g.viewRows]).toEqual([64, 40]);
    expect(game(1024, 640, 'glyphs').ui.zoom).toBe(0.75);
    // Under the large-text grid at 1 it still steps down.
    expect(computeViewport(800, 400, 1, true).zoom).toBe(0.75);
    expect(computeViewport(GRAPHICS_MIN_VIEW_COLS * 16, GRAPHICS_MIN_VIEW_ROWS * 16, 1, true).zoom).toBe(1);
  });

  it('Settings says the window a refused size needs', () => {
    const g = game(1280, 800, 'graphics');
    g.changeSettings({ zoom: 2 });
    g.openSettings();
    const need = leastCanvasPx(2, true);
    expect(need).toEqual({ width: 1664, height: 832 });
    // Graphics mode names the row Interface size (T-1149); the note wraps inside the panel at 1.5.
    expect(g.textRows().map((r) => r.trim()).join(' ')).toContain('Interface size 2x (shown at 1.5x: needs 1664 x 832 px)');
  });
});
