/**
 * T-963 picture golden `gui-minimap`: the minimap and the level gauge over the map in graphics mode
 * (24 § Graphical interface › The minimap and the level gauge): the minimap of the view's level with
 * the view's frame, the dwarves in their state colours and a spotted raider red, and the gauge with
 * its buttons, its track, the surface's tick, the marker at the view's level and the two levels named.
 * Every other pixel is left out (zeroed), so the map layers' and the status bar's tasks do not move
 * it. The clock is fixed. See `gui-pictures.ts`.
 */

import { afterEach, describe, vi } from 'vitest';
import { C } from '@core/components';
import { graphicsGame, pictureGolden } from './gui-pictures';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-963 golden: the minimap and the level gauge in graphics mode', () => {
  pictureGolden('gui-minimap', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
    const { game, canvas } = graphicsGame('t963-gui-minimap');
    game.changeSettings({ hints: false });
    await game.start({ embark: 'default' });
    game.host.step(20);
    const readers = game.host.readers;
    const map = readers.map;
    // A spotted raider near the view's centre, on the ground the view looks down on.
    const centre = game.mapView.centre();
    const ground = map.columnSurfaceZ(centre.x + 6, centre.y + 4);
    const world = game.host.world;
    const raider = world.services.spawn.creature(game.registry.table('creatures').index('gloam_warrior'), map.index(centre.x + 6, centre.y + 4, ground), 'hostile:gloam');
    world.entities.add(raider, C.Hostile, { partyId: 0, role: 'warrior', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    game.render();
    // Every pixel out but the two boxes': the map's, the status bar's and the log's are other goldens'.
    const l = game.fortress.minimap.layout();
    if (l === null) throw new Error('no minimap');
    const cell = game.atlas.cellPx;
    const kept = [l.box, l.gauge];
    for (let row = 0; row < Math.ceil(canvas.height / cell); row += 1) {
      for (let col = 0; col < Math.ceil(canvas.width / cell); col += 1) {
        if (kept.some((r) => col >= r.col && col < r.col + r.cols && row >= r.row && row < r.row + r.rows)) continue;
        canvas.ctx.clearRect(col * cell, row * cell, cell, cell);
      }
    }
    return { game, canvas, map: false };
  });
});
