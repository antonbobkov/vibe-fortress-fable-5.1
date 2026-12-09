/**
 * T-1031: a load opens without Look (24 § State; § Inspection). The save keeps the open panel, but
 * not the tile, creature or item Look shows, so a Look open at the save would come back empty; it is
 * closed instead, as a new world shows nothing chosen. Another panel open at the save comes back.
 */

import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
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
});
