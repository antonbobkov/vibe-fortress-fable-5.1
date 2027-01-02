/**
 * T-1039: the Labors panel's column heads keep their names in graphics mode (24 § Graphical
 * interface › Graphical layouts, Labors): each column's head is its labor's icon over its boxes and,
 * under it (T-1080), its three letters in the key colour; the labor's name stays in the head's
 * tooltip. Glyph mode's head row is the three-letter heads alone, as before.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { registry, theme } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';

const masks = fontMasks(registry);

async function labors(mode: 'glyphs' | 'graphics'): Promise<{ s: Surface; box: Rect }> {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1039-labors', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.changeSettings({ hints: false });
  if (mode === 'graphics') game.startDisplay('graphics');
  await game.start({ embark: 'default' });
  game.fortress.openPanel('labors');
  game.render();
  const s = game.uiSurface;
  if (s === null) throw new Error('no frame');
  return { s, box: game.compositor.layout.sidebar as Rect };
}

describe('T-1039 the Labors panel\'s column heads keep their names', () => {
  it('graphics: one icon per visible column, its three letters under it in the key colour; glyph mode unchanged', async () => {
    const glyph = await labors('glyphs');
    const gfx = await labors('graphics');
    const box = gfx.box;
    const heads = gfx.s.marks.filter((m): m is Extract<UiMark, { kind: 'icon' }> => m.kind === 'icon' && m.sprite.startsWith('icon:labor/') && m.rect.col >= box.col && m.rect.col < box.col + box.cols);
    expect(heads.length).toBeGreaterThan(2);
    const row = (heads[0] as UiMark).rect.row;
    expect(heads.every((m) => m.rect.row === row)).toBe(true);
    // The glyph head row: the name column's blanks, then `AnC AnT Bre …`, each head at its column's
    // first cell; in graphics mode the same row under the icons (T-1080).
    // Graphics lays the short panel over the map under the stock bar, a row lower than beside it (T-1222).
    const glyphRow = Array.from(glyph.s.lines()[row - (box.row - glyph.box.row)] ?? '');
    const letterRow = row + (heads[0] as UiMark).rect.rows;
    const gfxRow = Array.from(gfx.s.lines()[letterRow] ?? '');
    for (const m of heads) {
      const letters = glyphRow.slice(m.rect.col, m.rect.col + 3).join('');
      expect(letters).toMatch(/^\S{3}$/u);
      expect(gfxRow.slice(m.rect.col, m.rect.col + 3).join('')).toBe(letters);
      for (let c = m.rect.col; c < m.rect.col + 3; c += 1) expect(gfx.s.cells.fg[letterRow * gfx.s.cols + c]).toBe(theme.key);
      // The tooltip names the labor in full.
      const id = m.sprite.slice('icon:labor/'.length);
      expect(gfx.s.tooltipAt(m.rect.col, row)?.text).toBe(`${registry.table<{ id: string; name: string }>('labors').byId(id)?.name as string}: click: off for everyone. Click again: as it was.`);
    }
    expect(glyph.s.marks.some((m) => m.kind === 'icon' && m.rect.row === row - (box.row - glyph.box.row))).toBe(false);
  }, 60000);
});
