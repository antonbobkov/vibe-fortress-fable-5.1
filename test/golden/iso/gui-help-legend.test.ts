/**
 * T-1038 picture golden `gui-help-legend`: Help › Legend in graphics mode, its Terrain rows showing
 * the terrain layer's pictures, the Cut section after them and the fluids' pictures (`ui-screens/panels.md`
 * § Help). See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-1038 golden: Help\'s Legend in graphics mode', () => {
  pictureGolden('gui-help-legend', async () => {
    const { game, canvas } = graphicsGame('t1038-gui-help-legend');
    game.changeSettings({ hints: false });
    await game.start({ embark: 'none' });
    game.fortress.openPanel('help');
    game.fortress.help.setTab(1);
    game.render();
    return { game, canvas, map: true };
  });
});
