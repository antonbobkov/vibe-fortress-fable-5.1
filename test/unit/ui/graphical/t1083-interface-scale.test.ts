/**
 * T-1083: in graphics mode the Zoom setting's `Auto` is the interface's scale (23 § Canvas and
 * cells). T-1222 (step C) made it the glyph rule's; since the owner's 2026-12-17 report it keeps
 * 128 columns and may take the 14 px level, so 1920 × 1080 draws 14 px cells (137 × 77) and 2560 ×
 * 1440 16 px ones, while 1280 × 800 and every glyph window keep theirs. The canvas's pixels
 * past the last cell are the status bar's dark stone, not left unpainted. A switch of display keeps the centre when the cell size changes, and Settings
 * names the row Interface size in graphics mode (24 § Settings).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { autoZoom, graphicsAutoZoom } from '@render/cellbuffer';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const registry = loadContent();
const masks = fontMasks(registry);

function game(width: number, height: number, display: 'glyphs' | 'graphics'): Game {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1083', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width, height, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.startDisplay(display);
  return g;
}

describe('T-1083 the interface scale in graphics mode', () => {
  // Graphics mode's Auto keeps GRAPHICS_AUTO_MIN_COLS (128) columns and may take 0.875 (14 px): 1920 × 1080 is 14 px.
  it('Auto keeps 128 columns, 14 px at 1920 × 1080; the glyph Auto is unchanged', () => {
    expect(graphicsAutoZoom(1280, 800)).toBe(1);
    expect(graphicsAutoZoom(1366, 768)).toBe(1);
    expect(graphicsAutoZoom(1600, 900)).toBe(1);
    expect(graphicsAutoZoom(1920, 1080)).toBe(0.875);
    expect(graphicsAutoZoom(1920, 950)).toBe(0.875);
    expect(graphicsAutoZoom(1920, 1200)).toBe(0.875);
    expect(graphicsAutoZoom(2560, 1440)).toBe(1);
    expect(graphicsAutoZoom(3840, 2160)).toBe(1.5);
    expect(graphicsAutoZoom(960, 540)).toBe(1);
    expect(autoZoom(1920, 1080)).toBe(1);
    expect(autoZoom(2560, 1440)).toBe(1.5);
  });

  it('at 1920 × 1080 with Auto the cells are 14 px in graphics mode (137 × 77), 16 px in glyphs; 2560 × 1440 16 px; 1280 × 800 keeps 16 px', () => {
    const big = game(1920, 1080, 'graphics');
    expect(big.display).toBe('graphics');
    expect(big.atlas.cellPx).toBe(14);
    expect([big.viewCols, big.viewRows]).toEqual([137, 77]);
    expect(game(1920, 1080, 'glyphs').atlas.cellPx).toBe(16);
    expect(game(1280, 800, 'graphics').atlas.cellPx).toBe(16);
    expect(game(2560, 1440, 'graphics').atlas.cellPx).toBe(16);
  });

  it('a fixed Zoom stays fixed in graphics mode', () => {
    const g = game(1920, 1080, 'graphics');
    g.changeSettings({ zoom: 1.5 });
    expect(g.atlas.cellPx).toBe(24);
    g.changeSettings({ zoom: 1 });
    expect(g.atlas.cellPx).toBe(16);
    g.changeSettings({ zoom: 'auto' });
    expect(g.atlas.cellPx).toBe(14);
  });

  it('a switch of display at 1920 × 1080 keeps the view\'s centre and level', async () => {
    const g = game(1920, 1080, 'glyphs');
    await g.start({ embark: 'default' });
    g.render();
    const before = g.mapView.centre();
    g.handleKey(press('F6'));
    g.render();
    expect(g.display).toBe('graphics');
    expect(g.atlas.cellPx).toBe(14);
    expect(g.mapView.centre()).toEqual(before);
    g.handleKey(press('F6'));
    g.render();
    expect(g.display).toBe('glyphs');
    expect(g.atlas.cellPx).toBe(16);
    expect(g.mapView.centre()).toEqual(before);
  });

  it('Settings names the Zoom row Interface size in graphics mode, Zoom in glyph mode', () => {
    const g = game(1280, 800, 'graphics');
    g.openSettings();
    expect(g.textRows().join('\n')).toContain('Interface size');
    g.changeSettings({ display: 'glyphs' });
    expect(g.textRows().join('\n')).not.toContain('Interface size');
    expect(g.textRows().join('\n')).toMatch(/ Zoom /);
  });
});

describe('T-1083 the pixels past the last cell', () => {
  /** Whether every pixel of a column strip of the canvas is painted (opaque). */
  function painted(canvas: RasterCanvas, x0: number, x1: number, y0: number, y1: number): boolean {
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        if ((canvas.data[(y * canvas.width + x) * 4 + 3] as number) !== 255) return false;
      }
    }
    return true;
  }

  it('at 1366 × 768 the 6 px strip at the right is stone, on the fortress and over the game menu', async () => {
    const canvas = new RasterCanvas(1, 1, masks);
    const g = new Game({ canvas, seed: 't1083-strip', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1366, height: 768 });
    g.startDisplay('graphics');
    await g.start({ embark: 'default' });
    g.render();
    expect(g.atlas.cellPx).toBe(16);
    expect(g.viewCols).toBe(85);
    expect(canvas.width).toBe(1366);
    const grid = g.viewCols * g.atlas.cellPx;
    expect(painted(canvas, grid, canvas.width, 0, canvas.height)).toBe(true);
    // The strip is the dark stone of the cells beside it, not a colour of its own.
    const at = (x: number, y: number): number => (canvas.data[(y * canvas.width + x) * 4] as number);
    expect(Math.abs(at(grid + 2, canvas.height - 8) - at(grid - 3, canvas.height - 8))).toBeLessThan(24);
    // Under the game menu the backdrop paints it too.
    canvas.ctx.clearRect(grid, 0, canvas.width - grid, canvas.height);
    g.openGameMenu();
    g.render();
    expect(g.screen).toBe('game_menu');
    expect(painted(canvas, grid, canvas.width, 0, canvas.height)).toBe(true);
  });
});
