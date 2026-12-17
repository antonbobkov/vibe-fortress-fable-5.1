/**
 * T-1273: glyph mode at a snowy surface drew every cell of the screen every frame, even paused
 * (play-test 18: 33 ms a frame and about 6,200 `drawImage` calls at 1920 × 1080). The renderer now
 * draws only the cells unlike the frame before, so a still screen draws nothing (23 § Canvas and
 * cells; `algorithms/compositor.md`'s `draw(cells)`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { loadContent } from '@content/loader';
import { CanvasSurface } from '@platform/canvas';
import { GlyphAtlas, glyphChars } from '@render/atlas';
import { CellBuffer } from '@render/cellbuffer';
import { Compositor, type ViewState } from '@render/compositor';
import { Palette } from '@render/palette';
import { Renderer } from '@render/renderer';
import { TestWorld } from '../../scenarios/test-world';
import { MockCanvas, mockCanvasFactory } from './canvas-mock';

const registry = loadContent();
const palette = new Palette(registry);
/** The glyph grid of a 1920 × 1080 window at zoom 1. */
const COLS = 120;
const ROWS = 67;

function setup(cols: number, rows: number): { renderer: Renderer; canvas: MockCanvas; surface: CanvasSurface } {
  const canvas = new MockCanvas();
  const surface = new CanvasSurface(canvas);
  surface.resize(cols * 16, rows * 16, 1);
  const atlas = new GlyphAtlas({ cellPx: 16, chars: glyphChars(registry), createCanvas: mockCanvasFactory() });
  return { renderer: new Renderer({ surface, atlas, palette }), canvas, surface };
}

/** The draw calls a frame made, by kind. */
function frame(renderer: Renderer, canvas: MockCanvas, cells: CellBuffer): { blits: number; fills: number; clears: number } {
  canvas.ctx.calls.length = 0;
  renderer.draw(cells);
  return { blits: canvas.ctx.of('drawImage').length, fills: canvas.ctx.of('fillRect').length, clears: canvas.ctx.of('clearRect').length };
}

describe('T-1273 a still glyph frame draws nothing', () => {
  it('draws only the cells that changed since the frame before', () => {
    const { renderer, canvas } = setup(8, 2);
    const cells = new CellBuffer(8, 2);
    cells.fill(42, 0xffffff, 0x202020);
    expect(frame(renderer, canvas, cells)).toEqual({ blits: 16, fills: 2, clears: 1 });
    expect(frame(renderer, canvas, cells), 'the same cells again: nothing').toEqual({ blits: 0, fills: 0, clears: 0 });
    // One cell's glyph, two side by side of one new background: their fills are one run.
    cells.set(1, 0, 43, 0xffffff, 0x202020);
    cells.set(4, 1, 42, 0xffffff, 0x1e3a8a);
    cells.set(5, 1, 32, 0xffffff, 0x1e3a8a);
    const changed = frame(renderer, canvas, cells);
    expect(changed).toEqual({ blits: 2, fills: 2, clears: 0 });
    expect(canvas.ctx.of('fillRect').map((f) => f.args)).toEqual([[16, 0, 16, 16], [64, 16, 32, 16]]);
    expect(renderer.lastCellsDrawn).toBe(3);
  });

  it('draws every cell again after another painter drew, after a resize and on a new grid', () => {
    const { renderer, canvas, surface } = setup(4, 1);
    const cells = new CellBuffer(4, 1);
    cells.fill(42, 0xffffff, 0x000000);
    frame(renderer, canvas, cells);
    renderer.invalidate();
    expect(frame(renderer, canvas, cells)).toEqual({ blits: 4, fills: 1, clears: 1 });
    surface.resize(5 * 16, 16, 1);
    expect(frame(renderer, canvas, cells), 'a resized canvas is blank').toEqual({ blits: 4, fills: 1, clears: 1 });
    const wider = new CellBuffer(5, 1);
    wider.fill(42, 0xffffff, 0x000000);
    expect(frame(renderer, canvas, wider)).toEqual({ blits: 5, fills: 1, clears: 1 });
    expect(frame(renderer, canvas, wider)).toEqual({ blits: 0, fills: 0, clears: 0 });
  });

  it('a snowy surface paused at 1920 × 1080 draws its whole grid once, then nothing', () => {
    const w = new TestWorld({ seed: 't1273-snow', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_HOUR });
    const map = w.game.world.map;
    for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
      for (let z = 0; z < map.d; z += 1) {
        const i = map.index(x, y, z);
        if (map.hasFlag(i, TileFlag.Outdoor)) map.setFlag(i, TileFlag.Snow, true);
      }
    }
    const compositor = new Compositor({ registry, palette });
    const view: ViewState = { camX: 0, camY: 0, z: Z, sidebarOpen: false, cursor: null, animFrame: 0 };
    const { renderer, canvas } = setup(COLS, ROWS);
    const first = frame(renderer, canvas, compositor.compose(w.readers, view, COLS, ROWS));
    expect(first.blits, 'the snow fills the map with glyphs').toBeGreaterThan(5000);
    const still = frame(renderer, canvas, compositor.compose(w.readers, view, COLS, ROWS));
    expect(still.blits + still.fills, 'nothing moved, so nothing is drawn').toBeLessThan(20);
    expect(still.clears).toBe(0);
  });
});
