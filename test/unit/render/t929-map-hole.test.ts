/**
 * T-929: the map hole of graphics mode (23 § Graphical mode › The mode). The compositor leaves the
 * map rect as holes and composes the rest as before; the renderer neither fills nor draws a hole;
 * a hole reads as a space; the iso painter fills the map rect with `abyss` before it draws the map.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { STATUS_ROWS } from '@core/constants';
import { CanvasSurface } from '@platform/canvas';
import { GlyphAtlas, glyphChars } from '@render/atlas';
import { CellBuffer, GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { Compositor } from '@render/compositor';
import { LOG_ROWS } from '@render/constants';
import { IsoMapPainter } from '@render/iso/painter';
import { Palette } from '@render/palette';
import { Renderer } from '@render/renderer';
import { GlyphMap, Surface, themeOf } from '@ui/surface';
import { fontGlyphMasks } from '@render/font-masks';
import { MockCanvas, mockCanvasFactory } from './canvas-mock';
import { FIXTURE_H, FIXTURE_W, FIXTURE_Z, buildTerrainFixture } from './terrain-fixture';

const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const COLS = FIXTURE_W;
const ROWS = FIXTURE_H + LOG_ROWS + STATUS_ROWS;

describe('T-929 compositor: the map hole', () => {
  it('fills the map rect with holes and composes the rest as without it', () => {
    const fixture = buildTerrainFixture();
    const palette = new Palette(fixture.registry);
    const view = { camX: 0, camY: 0, z: FIXTURE_Z, sidebarOpen: false, cursor: { x: 1, y: 1 } };
    const glyphs = new Compositor({ registry: fixture.registry, palette }).compose(fixture.world.readers, view, COLS, ROWS);
    const holed = new Compositor({ registry: fixture.registry, palette }).compose(fixture.world.readers, { ...view, holeMap: true }, COLS, ROWS);
    const map = { cols: FIXTURE_W, rows: FIXTURE_H };
    let holes = 0;
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const inMap = col < map.cols && row < map.rows;
        if (inMap) {
          expect(holed.get(col, row).glyph).toBe(GLYPH_MAP_HOLE);
          holes += 1;
        } else {
          expect(holed.get(col, row)).toEqual(glyphs.get(col, row));
        }
      }
    }
    expect(holes).toBe(FIXTURE_W * FIXTURE_H);
  });

  it('with the sidebar open, holes only the map rect', () => {
    const fixture = buildTerrainFixture();
    const palette = new Palette(fixture.registry);
    const cols = COLS + 40;
    const compositor = new Compositor({ registry: fixture.registry, palette });
    const cells = compositor.compose(fixture.world.readers, { camX: 0, camY: 0, z: FIXTURE_Z, sidebarOpen: true, holeMap: true }, cols, ROWS);
    const rect = compositor.layout.map;
    let holes = 0;
    for (let i = 0; i < cells.length; i += 1) if (cells.glyph[i] === GLYPH_MAP_HOLE) holes += 1;
    expect(holes).toBe(rect.cols * rect.rows);
    expect(cells.get(rect.cols, 0).glyph).not.toBe(GLYPH_MAP_HOLE);
  });
});

describe('T-929 renderer and text: a hole is skipped', () => {
  const registry = loadContent();
  function setup(cols: number, rows: number): { renderer: Renderer; cells: CellBuffer; canvas: MockCanvas } {
    const canvas = new MockCanvas();
    const surface = new CanvasSurface(canvas);
    surface.resize(cols * 16, rows * 16, 1);
    const atlas = new GlyphAtlas({ cellPx: 16, chars: glyphChars(registry), createCanvas: mockCanvasFactory() });
    return { renderer: new Renderer({ surface, atlas, palette: new Palette(registry) }), cells: new CellBuffer(cols, rows), canvas };
  }

  it('neither clears, fills nor draws over a hole, and draws every other cell as before', () => {
    const { renderer, cells, canvas } = setup(5, 2);
    cells.fill(219, 0xffffff, 0x000000);
    // Row 0: a hole at columns 1 to 3; row 1: no hole.
    for (let col = 1; col <= 3; col += 1) cells.set(col, 0, GLYPH_MAP_HOLE, 0x000000, 0x000000);
    renderer.draw(cells);
    expect(canvas.ctx.of('clearRect')).toHaveLength(0);
    expect(canvas.ctx.of('fillRect').map((f) => f.args)).toEqual([
      [0, 0, 16, 16],
      [64, 0, 16, 16],
      [0, 16, 80, 16],
    ]);
    const blits = canvas.ctx.of('drawImage').map((d) => [d.args[5], d.args[6]]);
    expect(blits).toEqual([[0, 0], [64, 0], [0, 16], [16, 16], [32, 16], [48, 16], [64, 16]]);
  });

  it('a frame with no hole clears and fills as it always did', () => {
    const { renderer, cells, canvas } = setup(3, 1);
    cells.fill(0, 0xffffff, 0x000000);
    renderer.draw(cells);
    expect(canvas.ctx.of('clearRect')).toHaveLength(1);
    expect(canvas.ctx.of('fillRect').map((f) => f.args)).toEqual([[0, 0, 48, 16]]);
  });

  it('reads a hole as a space', () => {
    const palette = new Palette(registry);
    const cells = new CellBuffer(3, 1);
    cells.fill(GLYPH_MAP_HOLE, 0, 0);
    const glyphs = GlyphMap.of(registry);
    cells.set(1, 0, glyphs.index('A'), 0xffffff, 0);
    expect(new Surface(cells, glyphs, themeOf(palette), palette).lines()).toEqual([' A ']);
  });

  it('the iso painter fills the map rect with abyss, then draws the terrain from the atlas', () => {
    const canvas = new MockCanvas(200, 100);
    const palette = new Palette(registry);
    const fixture = buildTerrainFixture();
    const painter = new IsoMapPainter({ ctx: canvas.ctx, palette, registry: fixture.registry, masks: () => fontGlyphMasks(font, glyphChars(fixture.registry)), createCanvas: mockCanvasFactory(), cellPx: () => 16 });
    expect(painter.mode).toBe('graphics');
    painter.paint({ readers: fixture.world.readers, view: { camX: 0, camY: 0, z: FIXTURE_Z, sidebarOpen: false }, rect: { x: 0, y: 0, w: 160, h: 80 }, marks: [], animMs: 0 });
    const calls = canvas.ctx.calls;
    const first = calls[0];
    if (first?.op === 'drawImage') {
      // The composed frame (its base filled with abyss) blitted over the whole rect: no fill under it (T-1115).
      expect(first.args.slice(5, 9)).toEqual([0, 0, 160, 80]);
    } else expect([first?.op, first?.args, first?.fillStyle]).toEqual(['fillRect', [0, 0, 160, 80], palette.hex(palette.color('abyss'))]);
    expect(canvas.ctx.of('drawImage').length).toBeGreaterThan(0);
  });
});
