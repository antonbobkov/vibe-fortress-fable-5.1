/**
 * T-966 picture golden `gui-trade`: the trade session in graphics mode, each good a row over its
 * two lines with its item's picture, the goods in the offer ticked, the merchants' and the trader's
 * portraits over their columns (24 § Graphical interface › Graphical layouts). The session is
 * `t966-site.ts`'s. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { graphicsGame, pictureGolden } from './gui-pictures';
import { tradeSession } from './t966-site';

describe('T-966 golden: the trade session in graphics mode', () => {
  pictureGolden('gui-trade', async () => {
    const { game, canvas } = graphicsGame('t966-gui-trade');
    await game.start({ embark: 'default' });
    game.host.step(2);
    game.pushScreen(tradeSession(game));
    game.render();
    return { game, canvas, map: false };
  });
});
