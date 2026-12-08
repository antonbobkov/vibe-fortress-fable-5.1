/**
 * T-961 picture golden `gui-workshop`: a carpenter's workshop panel in graphics mode, its recipes as
 * cards with their output's and inputs' pictures (24 § Graphical interface › Graphical layouts). The
 * map rect is left out. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { graphicsGame, pictureGolden } from './gui-pictures';
import { workshopAndStockpile } from './t961-site';

describe('T-961 golden: the Workshop panel in graphics mode', () => {
  pictureGolden('gui-workshop', async () => {
    const { game, canvas } = graphicsGame('t961-gui-workshop');
    await game.start({ embark: 'default' });
    const { workshop } = workshopAndStockpile(game);
    game.host.step(2);
    game.fortress.openBuilding(workshop);
    game.render();
    return { game, canvas, map: true };
  });
});
