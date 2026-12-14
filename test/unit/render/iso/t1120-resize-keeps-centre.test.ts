/**
 * T-1120: a window resize keeps the view's centre tile (23 § Graphical mode › Camera). The graphics
 * view kept the picture's place against the map view's top left, the sidebar's rule, so each
 * resize moved the centre by half the change and three resizes took the view off the fortress; the
 * glyph view kept its top-left tile, so its centre moved too.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave } from '@app/screenshot';
import { loadContent } from '@content/loader';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));
/** The played fortress's wagon. */
const WAGON = { x: 49, y: 77 };
const WINDOWS = [
  [2560, 1440],
  [1280, 800],
  [1024, 640],
  [1920, 1080],
  [1280, 720],
] as const;

describe('T-1120 a window resize keeps the view centre', () => {
  it('graphics: the centre tile stays through 1280 × 800 → 2560 × 1440 → 1280 × 800 → 1024 × 640 and on', async () => {
    const { game } = await screenOfSave(blob, { registry, font, display: 'graphics' });
    const z = game.ui.z;
    game.mapView.centreOn({ ...WAGON, z }, true);
    renderSettled(game);
    expect(game.mapView.centre()).toEqual({ ...WAGON, z });
    for (const [w, h] of WINDOWS) {
      game.resize(w, h, 1);
      expect(game.mapView.centre(), `${w} × ${h}`).toEqual({ ...WAGON, z });
      renderSettled(game);
      expect(game.mapView.centre(), `${w} × ${h}, drawn`).toEqual({ ...WAGON, z });
    }
  }, 180_000);

  it('graphics: a panel opening keeps the centre too (T-1204), the picture moving left by half the panel', async () => {
    const { game } = await screenOfSave(blob, { registry, font, display: 'graphics' });
    const z = game.ui.z;
    game.mapView.centreOn({ ...WAGON, z }, true);
    renderSettled(game);
    const at = game.mapView.screenOf({ ...WAGON, z });
    if (at === null) throw new Error('not in view');
    const shut = game.compositor.layout.map.cols * game.atlas.cellPx;
    game.fortress.openPanel('units');
    renderSettled(game);
    const open = game.compositor.layout.map.cols * game.atlas.cellPx;
    expect(game.mapView.screenOf({ ...WAGON, z })).toEqual({ x: at.x - (shut - open) / 2, y: at.y });
    expect(game.mapView.centre()).toEqual({ ...WAGON, z });
  }, 180_000);

  it('glyphs: the centre tile stays through the same resizes, and comes back after a window wider than the map', async () => {
    const { game } = await screenOfSave(blob, { registry });
    const z = game.ui.z;
    const map = game.host.readers.map;
    // The glyph camera is clamped to the map: a window wider than the map shows it whole, and the
    // next window centres on the tile again.
    const middle = { x: Math.floor(map.w / 2), y: Math.floor(map.h / 2) };
    game.centerOn(middle.x, middle.y, z);
    game.render();
    expect(game.mapView.centre()).toEqual({ ...middle, z });
    for (const [w, h] of WINDOWS) {
      game.resize(w, h, 1);
      game.render();
      const c = game.mapView.centre();
      if (game.viewCols < map.w) expect(c.x, `${w} × ${h}`).toBe(middle.x);
      if (game.viewRows < map.h) expect(c.y, `${w} × ${h}`).toBe(middle.y);
    }
    game.resize(1280, 800, 1);
    game.render();
    expect(game.mapView.centre()).toEqual({ ...middle, z });
  }, 180_000);
});
