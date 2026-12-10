/**
 * T-1031: a load opens without Look (24 § State; § Inspection). The save keeps the open panel, but
 * not the tile, creature or item Look shows, so a Look open at the save would come back empty; it is
 * closed instead, as a new world shows nothing chosen. Another panel open at the save comes back.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from './graphical/raster-canvas';
import { registry } from './ui-fixture';

async function game(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), registry, seed: 't1031-look', createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'none' });
  return g;
}

describe('T-1031 Look after a load', () => {
  it('Look open on a tile at the save is closed by the load; the sidebar shows no empty Look', async () => {
    const g = await game();
    g.fortress.look(g.mapView.centre());
    g.render();
    expect(g.ui.panel).toBe('look');
    const blob = await g.host.save({ kind: 'manual', ui: g.uiSection() });
    g.enterLoaded(await g.host.load(blob));
    expect(g.ui.panel).toBeNull();
    expect(g.ui.cursor).toBeNull();
  });

  it('another panel open at the save comes back with the load', async () => {
    const g = await game();
    g.fortress.openPanel('units');
    const blob = await g.host.save({ kind: 'manual', ui: g.uiSection() });
    g.fortress.look(g.mapView.centre());
    g.enterLoaded(await g.host.load(blob));
    expect(g.ui.panel).toBe('units');
  });

  // Graphics: the flat test map is narrower than a glyph view without the sidebar, which clamps it to its edge.
  for (const mode of ['graphics'] as const) {
    it(`${mode}: the load that closes Look opens on the centre the save was made on`, async () => {
      const masks = fontMasks(registry);
      const g = new Game({ canvas: new RasterCanvas(1, 1, masks), registry, seed: 't1031-centre', createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
      if (mode === 'graphics') g.startDisplay('graphics');
      await g.start({ embark: 'default' });
      const map = g.host.readers.map;
      g.mapView.centreOn({ x: Math.floor(map.w / 2), y: Math.floor(map.h / 2), z: g.ui.z });
      g.fortress.look(g.mapView.centre());
      g.render();
      const centre = g.mapView.centre();
      const blob = await g.host.save({ kind: 'manual', ui: g.uiSection() });
      g.mapView.pan(5, 3);
      g.enterLoaded(await g.host.load(blob));
      g.render();
      expect(g.ui.panel).toBeNull();
      expect(g.mapView.centre()).toEqual(centre);
    }, 60000);
  }
});

describe('T-1049 the panels of one building after a load', () => {
  // The Workshop, Building and Depot panels show one building the save does not name.
  for (const panel of ['workshop', 'building', 'depot'] as const) {
    it(`the ${panel} panel open at the save is closed by the load, in the same game and in another`, async () => {
      for (const same of [true, false]) {
        const before = await game();
        const g = same ? before : await game();
        before.fortress.openPanel(panel);
        before.render();
        expect(before.ui.panel).toBe(panel);
        const blob = await before.host.save({ kind: 'manual', ui: before.uiSection() });
        if (!same) g.fortress.openPanel('units');
        g.enterLoaded(await g.host.load(blob));
        g.render();
        expect(g.ui.panel).toBeNull();
      }
    });
  }
});
