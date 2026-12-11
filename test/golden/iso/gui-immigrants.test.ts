/**
 * T-993 picture golden `gui-immigrants`: the immigrants' line in graphics mode (24 § Graphical
 * interface › Portraits), each named newcomer's portrait before its name, on the log strip's card
 * and in the Log panel. Three of a default embark's dwarves stand in for a wave. The map rect, and
 * the feed's card over it, are left out. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { press } from '../../unit/ui/ui-fixture';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-993 golden: the immigrants line with portraits in graphics mode', () => {
  pictureGolden('gui-immigrants', async () => {
    const { game, canvas } = graphicsGame('t993-gui-immigrants');
    await game.start({ embark: 'default' });
    game.host.step(20);
    const ids = game.host.readers.of<{ list(): EntityId[] }>('10').list().slice(0, 3);
    game.fortress.onEvents([{ type: 'ImmigrantsArrived', ids, count: ids.length, children: 0, guaranteed: true } as unknown as GameEvent]);
    game.handleKey(press('a'));
    game.render();
    return { game, canvas, map: true };
  });
});
