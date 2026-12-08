/**
 * T-966 picture golden `gui-build`: the Build panel in graphics mode, its workshops listed with
 * each building's picture before its row and each category's before its caption, the panel's own
 * picture before its title (24 § Graphical interface › Graphical layouts). The map rect is left out.
 * See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { press } from '../../unit/ui/ui-fixture';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-966 golden: the Build panel in graphics mode', () => {
  pictureGolden('gui-build', async () => {
    const { game, canvas } = graphicsGame('t966-gui-build');
    await game.start({ embark: 'default' });
    game.host.step(2);
    game.fortress.openPanel('build');
    game.handleKey(press('w'));
    game.render();
    return { game, canvas, map: true };
  });
});
