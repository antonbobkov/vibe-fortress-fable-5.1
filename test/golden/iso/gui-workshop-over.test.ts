/**
 * T-1241 picture golden `gui-workshop-over`: at 1920 × 1080 a carpenter's workshop panel, taller
 * than `GUI_PANEL_OVER_SHARE`, is laid over the full-width map under the stock bar and cut two rows
 * above the corner boxes, its recipe list scrolling, instead of standing beside the map
 * (24 § Fortress screen layout). The map rect round the panel is left out. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { graphicsGame, pictureGolden } from './gui-pictures';
import { workshopAndStockpile } from './t961-site';

describe('T-1241 golden: a workshop panel laid over the map at 1920 × 1080', () => {
  pictureGolden('gui-workshop-over', async () => {
    const { game, canvas } = graphicsGame('t1241-gui-workshop-over', 1920, 1080);
    await game.start({ embark: 'default' });
    const { workshop } = workshopAndStockpile(game);
    game.host.step(2);
    game.fortress.openBuilding(workshop);
    game.render();
    if (game.compositor.layout.over !== true) throw new Error('the workshop panel is not laid over the map');
    return { game, canvas, map: true };
  });
});
