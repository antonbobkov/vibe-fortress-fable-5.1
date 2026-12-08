/**
 * T-960 picture golden `gui-dwarf`: a dwarf's view in Look in graphics mode (24 § Graphical
 * interface › Graphical layouts): the portrait beside the pinned lines, the needs, skills and body
 * parts as bars, the mood gauge and the "Helps:" card, opened from the Units panel with `Enter`.
 * The dwarf is T-960's (`t960-creature-setup.ts`). The map rect is left out. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { press } from '../../unit/ui/ui-fixture';
import { dressDwarf } from '../../unit/ui/graphical/t960-creature-setup';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-960 golden: the dwarf view in graphics mode', () => {
  pictureGolden('gui-dwarf', async () => {
    const { game, canvas } = graphicsGame('t960-gui-dwarf');
    await game.start({ embark: 'default' });
    dressDwarf(game);
    game.handleKey(press('u'));
    game.handleKey(press('Enter'));
    game.render();
    return { game, canvas, map: true };
  });
});
