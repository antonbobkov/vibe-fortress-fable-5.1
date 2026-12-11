/**
 * T-957 picture golden `gui-units`: the fortress with the Units panel in graphics mode (24 §
 * Graphical interface): the sidebar, the log and the status rows, drawn by the graphical
 * interface's painter. The map rect is left out. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { press } from '../../unit/ui/ui-fixture';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-957 golden: the Units panel in graphics mode', () => {
  pictureGolden('gui-units', async () => {
    const { game, canvas } = graphicsGame('t957-gui-units');
    await game.start({ embark: 'default' });
    game.host.step(20);
    game.handleKey(press('u'));
    game.render();
    return { game, canvas, map: true };
  });
});
