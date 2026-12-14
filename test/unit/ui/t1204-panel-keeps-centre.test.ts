/**
 * T-1204: a side panel opening keeps the view's centre (23 § Viewport and camera, § Graphical mode ›
 * Camera; 24 § Panels). The view opens centred on the wagon, and a panel covers the map view's right
 * part: the view kept its top left, so the wagon sat at the panel's edge or under it. Now what was in
 * the middle of the map view is in the middle of the map view the panel leaves, in both display
 * modes and at Interface sizes 1 and 1.5, and a panel opened and closed any number of times leaves
 * the camera exactly where it was (the saved camera does not drift), at the map's edge too.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderSettled, screenOfSave } from '@app/screenshot';
import type { Game } from '@app/game';
import { loadContent } from '@content/loader';
import { ISO_TILE_W } from '@render/constants';
import { computeLayout } from '@render/cellbuffer';
import type { TilePoint } from '@render/map-view';
import type { PointerAction } from '@platform/input';
import { PANEL_REVEAL_MARGIN } from '@ui/constants';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

/** Interface size 1 and 1.5: on 1280 × 800 and 1920 × 1080 in glyph mode, and graphics mode's large-text grid at 1.5 on 1280 × 800 too. */
const SIZES = [
  { zoom: 1, w: 1280, h: 800, cell: 16, modes: ['glyphs', 'graphics'] },
  { zoom: 1.5, w: 1920, h: 1080, cell: 24, modes: ['glyphs', 'graphics'] },
  { zoom: 1.5, w: 1280, h: 800, cell: 24, modes: ['graphics'] },
] as const;

async function game(display: 'glyphs' | 'graphics', zoom: number, w: number, h: number): Promise<Game> {
  const { game: g } = await screenOfSave(blob, display === 'graphics' ? { registry, font, display } : { registry });
  g.changeSettings({ zoom });
  g.resize(w, h, 1);
  renderSettled(g);
  expect(g.display).toBe(display);
  return g;
}

function click(x: number, y: number): PointerAction {
  return { x, y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

/** The tile's screen px, relative to the map view's left, and the map view's width, px. */
function placeOf(g: Game, p: TilePoint): { x: number; w: number } {
  const s = g.mapView.screenOf(p);
  if (s === null) throw new Error(`${p.x},${p.y} not in view`);
  const map = g.compositor.layout.map;
  const cell = g.atlas.cellPx;
  return { x: s.x - map.col * cell, w: map.cols * cell };
}

describe('T-1204 a side panel keeps what the view was centred on in the middle of the map it leaves', () => {
  for (const size of SIZES) {
    for (const mode of size.modes) {
      it(`${mode}, Interface size ${size.zoom} on ${size.w} × ${size.h}: the centre with and without a panel, opened and closed five times`, async () => {
        const g = await game(mode, size.zoom, size.w, size.h);
        expect(g.atlas.cellPx).toBe(size.cell);
        const z = g.ui.z;
        // The map's middle, far from its edges (the camera's clamp does not hold it).
        const map = g.host.readers.map;
        const tile = { x: Math.floor(map.w / 2), y: Math.floor(map.h / 2), z };
        g.centerOn(tile.x, tile.y, z, true);
        renderSettled(g);
        expect(g.mapView.centre()).toEqual(tile);
        const shut = { camX: g.ui.camX, camY: g.ui.camY };
        const cell = g.atlas.cellPx;
        for (let k = 0; k < 5; k += 1) {
          g.fortress.openPanel('stocks');
          renderSettled(g);
          expect(g.compositor.layout.sidebar).not.toBeNull();
          // The wagon in the middle of the map view the panel leaves: the middle column in glyph mode,
          // within half a diamond of the middle in graphics mode. With the view's top left kept it
          // stood at the panel's edge (glyphs) or under it (graphics).
          const at = placeOf(g, tile);
          if (mode === 'glyphs') expect(Math.floor(at.x / cell), `open ${k}`).toBe(Math.floor(g.compositor.layout.map.cols / 2));
          else expect(Math.abs(at.x - at.w / 2), `open ${k}`).toBeLessThanOrEqual((ISO_TILE_W * (g.isoViewState()?.zoom ?? 1)) / 2);
          expect(g.mapView.centre(), `open ${k}`).toEqual(tile);
          g.fortress.openPanel(null);
          renderSettled(g);
          expect(g.compositor.layout.sidebar).toBeNull();
          // Shut again: the camera exactly where it was, so nothing drifts.
          expect({ camX: g.ui.camX, camY: g.ui.camY }, `shut ${k}`).toEqual(shut);
          expect(g.mapView.centre(), `shut ${k}`).toEqual(tile);
        }
        // `Tab` hides and shows the sidebar: the same.
        g.fortress.openPanel('stocks');
        renderSettled(g);
        const open = { camX: g.ui.camX, camY: g.ui.camY };
        g.ui.sidebar = false;
        renderSettled(g);
        expect({ camX: g.ui.camX, camY: g.ui.camY }).toEqual(shut);
        g.ui.sidebar = true;
        renderSettled(g);
        expect({ camX: g.ui.camX, camY: g.ui.camY }).toEqual(open);
      }, 180_000);
    }
  }

  it('glyphs: a view against the map\'s west or east edge stays against it while a panel is open, and comes back when it shuts', async () => {
    const g = await game('glyphs', 1, 1280, 800);
    const w = g.host.readers.map.w;
    const shutCols = g.compositor.layout.map.cols;
    const openCols = computeLayout(g.viewCols, g.viewRows, true).map.cols;
    // West: the edge is what the view shows (a wagon at the map's edge stays in view).
    // East: the clamp holds the view against the edge, and the edge's tiles stay in view.
    for (const [edge, camX, openX] of [['west', 0, 0], ['east', w - shutCols, w - openCols]] as const) {
      g.ui.camX = camX;
      g.render();
      const shut = { camX: g.ui.camX, camY: g.ui.camY };
      expect(shut.camX, edge).toBe(camX);
      for (let k = 0; k < 3; k += 1) {
        g.fortress.openPanel('units');
        g.render();
        expect(g.ui.camX, edge).toBe(openX);
        g.fortress.openPanel(null);
        g.render();
        expect({ camX: g.ui.camX, camY: g.ui.camY }, edge).toEqual(shut);
      }
    }
  }, 120_000);

  it('a tile clicked at the view\'s left opens its panel with the tile in view, in the middle of the map view', async () => {
    for (const mode of ['glyphs', 'graphics'] as const) {
      const g = await game(mode, 1, 1280, 800);
      const z = g.ui.z;
      const map = g.host.readers.map;
      g.centerOn(Math.floor(map.w / 2), Math.floor(map.h / 2), z, true);
      renderSettled(g);
      const cell = g.atlas.cellPx;
      const rows = g.compositor.layout.map.rows;
      // The far left of the shut view: the panel's half-width shift would take it past the view's left edge.
      const px = { x: 3.5 * cell, y: Math.floor(rows / 2) * cell + cell / 2 };
      const clicked = g.mapView.tileAt(px.x, px.y);
      if (clicked === null) throw new Error('no tile at the left');
      g.pointerDown(click(px.x, px.y));
      g.pointerUp(click(px.x, px.y));
      renderSettled(g);
      expect(g.ui.panel, mode).not.toBeNull();
      const at = placeOf(g, clicked);
      const tileW = mode === 'glyphs' ? cell : ISO_TILE_W * (g.isoViewState()?.zoom ?? 1);
      expect(at.x, mode).toBeGreaterThan(PANEL_REVEAL_MARGIN * tileW);
      expect(at.x, mode).toBeLessThan(at.w - PANEL_REVEAL_MARGIN * tileW);
      // In the middle, as near as the map's west edge lets it (the glyph camera's clamp).
      if (mode === 'graphics' || g.ui.camX > 0) expect(Math.abs(at.x - at.w / 2), mode).toBeLessThanOrEqual(tileW);
      g.fortress.openPanel(null);
      renderSettled(g);
    }
  }, 180_000);
});
