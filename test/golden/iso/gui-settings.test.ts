/**
 * T-957 picture golden `gui-settings`: the Settings screen in graphics mode (24 § Graphical
 * interface), drawn by the graphical interface's painter. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-957 golden: the Settings screen in graphics mode', () => {
  pictureGolden('gui-settings', async () => {
    const { game, canvas } = graphicsGame('t957-gui-settings');
    await game.showMainMenu();
    game.openSettings();
    game.render();
    return { game, canvas, map: false };
  });
});
