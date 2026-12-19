/**
 * T-1148: at an Interface size above 1 the boxes over the graphical map (the camera bar, the level
 * gauge, the minimap) do not grow over the map with the text. The minimap keeps the size on screen
 * it has at Interface size 1 (8 cells of 24 px at 1.5, as 12 of 16 px at 1); the gauge's numbers and
 * arrows and the camera bar's buttons stay at the text's size. At 1.5 on 1280 × 800 the boxes cover
 * at most 15% of the map view, and the camera bar's buttons still answer clicks
 * (24 § The minimap and the level gauge).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import { GUI_MINIMAP_COLS, GUI_MINIMAP_MIN_COLS } from '@ui/constants';
import { minimapCols, minimapLayout } from '@ui/graphical/minimap';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

/** The covered share the owner picked for Interface size 1.5 on 1280 × 800. */
const MOST_COVERED = 0.15;

async function halls(width: number, height: number, zoom: number, dpr = 1): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1148', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: dpr, width, height, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.startDisplay('graphics');
  g.changeSettings({ hints: false, zoom });
  g.enterLoaded(await g.host.load(blob));
  g.render();
  expect(g.display).toBe('graphics');
  return g;
}

/** The share of the map rect's cells under the boxes (they do not overlap). */
function covered(g: Game): number {
  const l = g.fortress.minimap.layout();
  if (l === null) throw new Error('no minimap');
  const map = g.compositor.layout.map;
  const area = (r: Rect): number => r.cols * r.rows;
  return [l.box, l.gauge, ...(l.camera === null ? [] : [l.camera.box])].reduce((s, r) => s + area(r), 0) / area(map);
}

function at(x: number, y: number): PointerAction {
  return { x, y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

describe('T-1148 the map boxes keep their size at large Interface sizes', () => {
  it('the minimap is 12 cells at Interface size 1, 8 at 1.5 and 6 at 2; below 1 it keeps its size too (16 at 0.75)', () => {
    expect([minimapCols(0.75), minimapCols(1), minimapCols(1.5), minimapCols(2)]).toEqual([16, GUI_MINIMAP_COLS, 8, 6]);
    const map = { col: 0, row: 0, cols: 53, rows: 31 };
    expect(minimapLayout(map, 96, 96, 1.5)?.picture.cols).toBe(8);
    // A map too small for 6 cells at scale 2 still gets none, as at any scale.
    expect(minimapLayout({ col: 0, row: 0, cols: 80, rows: GUI_MINIMAP_MIN_COLS + 3 }, 96, 96, 2)).toBeNull();
  });

  for (const [width, height] of [[1280, 800], [1366, 768]] as const) {
    it(`at Interface size 1.5 on ${width} × ${height} the minimap's picture is its size-1 px and the boxes cover at most 15% of the map`, async () => {
      const one = await halls(width, height, 1);
      const big = await halls(width, height, 1.5);
      expect(big.atlas.cellPx).toBe(24);
      const small = one.fortress.minimap.layout();
      const large = big.fortress.minimap.layout();
      if (small === null || large === null) throw new Error('no minimap');
      expect(small.picture.cols * one.atlas.cellPx).toBe(192);
      expect(large.picture.cols * big.atlas.cellPx).toBe(192);
      // The gauge keeps its cells (its numbers and arrows at the text's size), the camera bar its buttons.
      expect(large.gauge.cols).toBe(small.gauge.cols);
      expect(large.camera).not.toBeNull();
      // Before the fix: 23% at 1280 × 800, 22% at 1366 × 768.
      expect(covered(big)).toBeLessThanOrEqual(MOST_COVERED);
    }, 120_000);
  }

  it('the camera bar\'s buttons at 1.5 still answer clicks', async () => {
    const g = await halls(1280, 800, 1.5);
    const bar = g.fortress.minimap.layout()?.camera;
    if (bar === undefined || bar === null) throw new Error('no camera bar');
    const cell = g.atlas.cellPx;
    const click = (r: Rect): void => {
      const p = { x: (r.col + r.cols / 2) * cell, y: (r.row + r.rows / 2) * cell };
      g.pointerDown(at(p.x, p.y));
      g.pointerUp(at(p.x, p.y));
      g.render();
    };
    const turn = g.isoViewState()?.turn;
    click(bar.turnRight);
    expect(g.isoViewState()?.turn).not.toBe(turn);
    const zoom = g.isoViewState()?.zoom;
    click(bar.zoomIn);
    expect(g.isoViewState()?.zoom).not.toBe(zoom);
  }, 120_000);

  it('on a screen of twice the pixel density, Interface size 2 (a cell of 16 CSS px) keeps the 12-cell minimap', async () => {
    const g = await halls(1280, 800, 2, 2);
    expect(g.atlas.cellPx).toBe(32);
    expect(g.fortress.minimap.layout()?.picture.cols).toBe(GUI_MINIMAP_COLS);
  }, 120_000);
});
