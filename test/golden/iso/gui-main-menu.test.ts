/**
 * T-964 picture golden `gui-main-menu`: the main menu in graphics mode (24 § Graphical interface ›
 * Menus and dialogs), a panel round its title and entries. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-964 golden: the main menu in graphics mode', () => {
  pictureGolden('gui-main-menu', async () => {
    const { game, canvas } = graphicsGame('t964-gui-main-menu');
    await game.showMainMenu();
    game.render();
    return { game, canvas, map: false };
  });
});
