/**
 * T-1698: in graphics mode the panel title a tutorial step points at stands on a lit plate
 * (`02-systems/24-ui-and-input.md` § Graphical interface, the `Panel` mark).
 */
import { describe, expect, it } from 'vitest';
import { GlyphAtlas } from '@render/atlas';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { Keymap } from '@ui/keymap';
import { Tutorial, type TutorialStep } from '@ui/tutorial';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';
import { glyphs, keymap, palette, registry, strings, surface, theme } from '../ui-fixture';

describe('T-1698 the title a step points at, in graphics mode', () => {
  it('stands black on the key colour: the plate keeps the lit colour', () => {
    const CELL = 16;
    const factory = rasterCanvasFactory(fontMasks(registry));
    const atlas = new GlyphAtlas({ cellPx: CELL, chars: glyphs.chars, createCanvas: factory });
    const paint = (lit: boolean): number => {
      const s = surface(30, 10);
      s.mode = 'graphics';
      s.mark({ kind: 'panel', rect: { col: 2, row: 2, cols: 24, rows: 6 }, title: 'Zones' });
      s.text(4, 2, 'Zones', theme.key);
      const t = new Tutorial(registry.derived<readonly TutorialStep[]>('tutorial'), strings, new Keymap(keymap.bindings));
      if (lit) t.draw(s, { col: 0, row: 0, cols: 0, rows: 0 }, () => ({ col: 3, row: 2, cols: 8, rows: 1 }));
      const canvas = new RasterCanvas(s.cols * CELL, s.rows * CELL, fontMasks(registry));
      new GraphicalUiPainter(canvas.ctx, palette, glyphs, factory).draw(s.cells, s.marks, atlas);
      // The plate's bottom left, inside its rim and beside the first letter.
      return canvas.pixel(4 * CELL - 3, 3 * CELL - 3);
    };
    expect(paint(true)).toBe(theme.key);
    expect(paint(false)).not.toBe(theme.key);
  });
});
