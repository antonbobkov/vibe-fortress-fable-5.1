/**
 * T-1100: the stockpile editor's category tiles keep the name, the tree's arrow and the switch apart
 * (ui-screens/panels.md › Stockpile editor): the name and the switch on the first row with a blank
 * cell between, the arrow on the second row under the name's last cell. A tile whose name fills its
 * width ("Furniture", "Container") no longer runs into its arrow, and no arrow touches a switch. The
 * tiles' hits are as before: the name's part selects and opens, the box toggles.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Rect } from '@render/cellbuffer';
import type { UiMark } from '@ui/ui-marks';
import { registry } from '../ui-fixture';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './raster-canvas';
import { workshopAndStockpile } from '../../../golden/iso/t961-site';

const masks = fontMasks(registry);

type Of<K extends UiMark['kind']> = Extract<UiMark, { kind: K }>;
const inside = (r: Rect, box: Rect): boolean => r.col >= box.col && r.row >= box.row && r.col + r.cols <= box.col + box.cols && r.row + r.rows <= box.row + box.rows;
const marksOf = <K extends UiMark['kind']>(marks: readonly UiMark[], kind: K, box?: Rect): Of<K>[] =>
  marks.filter((m): m is Of<K> => m.kind === kind && (box === undefined || inside(m.rect, box)));

/** The tree's arrows, as the strings write them and as the glyph set draws them. */
const ARROWS = /[▸▾►▼]/u;

describe('T-1100 the stockpile tiles keep the name, the arrow and the switch apart', () => {
  for (const [w, h] of [[1280, 800], [1920, 1080]] as const) {
    it(`at ${w} × ${h}: a blank cell before each switch, the arrow on the second row under the name's end, hits unchanged`, async () => {
      const g = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1100-tiles', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: w, height: h });
      g.changeSettings({ hints: false });
      g.startDisplay('graphics');
      await g.start({ embark: 'default' });
      g.host.step(2);
      const { stockpile } = workshopAndStockpile(g);
      g.fortress.openPanel('zones');
      g.fortress.zones.selectZone(stockpile);
      g.render();
      const s = g.uiSurface;
      if (s === null) throw new Error('no frame');
      const side = g.compositor.layout.sidebar as Rect;
      const lines = s.lines();
      const tiles = marksOf(s.marks, 'row', side).filter((m) => m.rect.rows === 2);
      expect(tiles.length).toBeGreaterThan(8);
      const names: string[] = [];
      let full = 0;
      for (const tile of tiles) {
        const box = marksOf(s.marks, 'toggle', tile.rect)[0];
        if (box === undefined) throw new Error('a tile with no switch');
        const { row } = tile.rect;
        const first = (lines[row] ?? '').slice(tile.rect.col, box.rect.col);
        const second = (lines[row + 1] ?? '').slice(tile.rect.col, box.rect.col);
        // The first row: the name, then a blank cell before the switch, and no arrow.
        expect(first.at(-1), `the cell before ${first.trim()}'s switch`).toBe(' ');
        expect(ARROWS.test(first)).toBe(false);
        // The second row: the arrow (or a blank, for a leaf) in the name's last cell, a blank after it.
        const tooltip = s.tooltipAt(tile.rect.col, row)?.text ?? '';
        const opens = ARROWS.test(tooltip.charAt(0));
        expect(opens ? ARROWS.test(second.at(-2) ?? '') : second.at(-2) === ' ', `${tooltip}: the second row ${JSON.stringify(second)}`).toBe(true);
        expect(second.at(-1)).toBe(' ');
        const name = first.slice(3).trimEnd();
        names.push(name);
        if (first.slice(3).length - 1 === name.length) full += 1;
        // The hits: the box toggles, two rows tall; the rest of the tile selects and opens.
        expect(s.hitAt(box.rect.col, row)?.rect).toEqual({ col: box.rect.col, row, cols: 3, rows: 2 });
        expect(s.hitAt(tile.rect.col + 3, row + 1)?.rect).toEqual({ col: tile.rect.col, row, cols: box.rect.col - tile.rect.col, rows: 2 });
      }
      // The long names ("Furniture", "Container") fill their cells, and keep the blank cell all the same.
      expect(full).toBeGreaterThan(0);
      expect(names).toContain('Furniture');
    }, 60000);
  }
});
