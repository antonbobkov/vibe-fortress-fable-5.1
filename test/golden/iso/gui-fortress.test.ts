/**
 * T-958 picture golden `gui-fortress`: the fortress screen with the sidebar shut in graphics mode
 * (24 § Graphical interface › The status bar, the log and notifications): the status rows with
 * their icons, the hostiles' pill and the speed button, the hover line's picture, the log strip's
 * cards, the stock bar and the feed's cards over the map. The map's own pixels are left out (zeroed), all but the
 * stock bar and the feed's cards, so the map layers' tasks do not move it. The clock is fixed, so the feed shows.
 * See `gui-pictures.ts`.
 */

import { afterEach, describe, vi } from 'vitest';
import { C } from '@core/components';
import { underStockBar } from '@ui/stock-bar';
import { graphicsGame, pictureGolden } from './gui-pictures';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-958 golden: the fortress screen in graphics mode', () => {
  pictureGolden('gui-fortress', async () => {
    let now = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { game, canvas } = graphicsGame('t958-gui-fortress');
    await game.start({ embark: 'default' });
    game.host.step(20);
    game.render();
    const readers = game.host.readers;
    const map = readers.map;
    const rect = game.compositor.layout.map;
    const z = game.ui.z;
    const centre = map.index(game.ui.camX + Math.floor(rect.cols / 2), game.ui.camY + Math.floor(rect.rows / 2), z);
    // A spotted raider in view: the pill glows.
    const world = game.host.world;
    const raider = world.services.spawn.creature(game.registry.table('creatures').index('gloam_warrior'), centre, 'hostile:gloam');
    world.entities.add(raider, C.Hostile, { partyId: 0, role: 'warrior', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    // A line of each kind.
    const log = game.fortress.log;
    const tick = readers.calendar.tick;
    log.append('note', 'Ketil Ironvein has found hematite.', tick, centre);
    log.append('alert', 'A caravan has arrived from the Hillfolk.', tick, centre, undefined, 'announce.caravan_arrived');
    log.append('alert', '2 dwarves are miserable: Solveig, Hakon. "I have not talked to anyone in a while."', tick, centre, undefined, 'announce.miserable_many');
    log.append('alert', 'A wolf has come to the valley.', tick, centre);
    log.append('alert', 'A wolf has come to the valley.', tick, centre);
    log.append('danger', 'A band of goblin raiders has been seen at the eastern edge. They will come tomorrow.', tick, centre);
    now += 500;
    // The pointer over the map: the hover line describes the tile under it.
    const cell = game.atlas.cellPx;
    game.pointerMove({ x: (rect.col + 24) * cell + 2, y: (rect.row + 30) * cell + 2, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    game.render();
    // The map's pixels out, the feed's cards and the stock bar across the view's top row (T-1193) kept.
    const cards = (game.uiSurface?.marks ?? []).filter((m) => m.kind === 'card' && m.rect.row < rect.row + rect.rows).map((m) => m.rect);
    for (let row = underStockBar(rect).row; row < rect.row + rect.rows; row += 1) {
      for (let col = rect.col; col < rect.col + rect.cols; col += 1) {
        if (cards.some((r) => col >= r.col && col < r.col + r.cols && row >= r.row && row < r.row + r.rows)) continue;
        canvas.ctx.clearRect(col * cell, row * cell, cell, cell);
      }
    }
    return { game, canvas, map: false };
  });
});
