/**
 * T-961 picture golden `gui-stockpile`: a stockpile's settings in graphics mode, its categories as
 * toggle tiles and what it holds as pictures with counts (24 § Graphical interface › Graphical
 * layouts). The map rect is left out. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { graphicsGame, pictureGolden } from './gui-pictures';
import { workshopAndStockpile } from './t961-site';

describe('T-961 golden: the stockpile editor in graphics mode', () => {
  pictureGolden('gui-stockpile', async () => {
    const { game, canvas } = graphicsGame('t961-gui-stockpile');
    await game.start({ embark: 'default' });
    const { stockpile } = workshopAndStockpile(game);
    game.host.step(2);
    game.fortress.openPanel('zones');
    game.fortress.zones.selectZone(stockpile);
    game.render();
    return { game, canvas, map: true };
  });
});
