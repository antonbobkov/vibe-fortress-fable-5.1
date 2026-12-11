/**
 * T-966 picture golden `gui-labors`: the labor manager in graphics mode, each labor's picture over
 * its column, each dwarf's portrait before its name, the labor's skill before the info line (24 §
 * Graphical interface › Graphical layouts). See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-966 golden: the labor manager in graphics mode', () => {
  pictureGolden('gui-labors', async () => {
    const { game, canvas } = graphicsGame('t966-gui-labors');
    await game.start({ embark: 'default' });
    game.host.step(2);
    game.openLaborManager({});
    game.render();
    return { game, canvas, map: false };
  });
});
