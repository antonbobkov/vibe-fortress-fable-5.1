/**
 * T-987 picture golden `gui-dwarf-gear`: the lower half of a dwarf's view in Look in graphics mode
 * (24 § Graphical interface › Graphical layouts): the body outline beside the Health section's part
 * lines and the paper doll of what the dwarf holds and wears over the Equipment line, scrolled to
 * with `PageDown`. The dwarf is T-960's (`t960-creature-setup.ts`), armed with an axe and a shield
 * and in a helm of iron over its clothes, so the doll has a hand, a shield, a head, a body, legs and
 * feet, and its arms are an empty slot (T-1055: the outline of a bracer). The map rect is left out.
 * See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import type { Game } from '@app/game';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { press } from '../../unit/ui/ui-fixture';
import { dressDwarf } from '../../unit/ui/graphical/t960-creature-setup';
import { graphicsGame, pictureGolden } from './gui-pictures';

/** Arm `dwarf` with an iron axe and shield, and put an iron helm on it; its arms stay bare. */
export function armDwarf(game: Game, dwarf: EntityId): void {
  const world = game.host.world;
  const registry = game.fortress.ctx.registry;
  const at = world.entities.get(dwarf, C.Position);
  if (at === undefined) throw new Error('no position');
  const tile = game.host.readers.map.index(at.x, at.y, at.z);
  const iron = registry.table('materials').index('iron');
  const item = (id: string): EntityId => world.services.spawn.item(registry.table('items').index(id), iron, tile);
  const equip = world.entities.get(dwarf, C.Equipment);
  if (equip === undefined) throw new Error('no equipment');
  equip.weapon = item('axe');
  equip.shield = item('shield');
  equip.armor.head = item('helm');
}

describe('T-987 golden: the body outline and the paper doll in graphics mode', () => {
  pictureGolden('gui-dwarf-gear', async () => {
    const { game, canvas } = graphicsGame('t960-gui-dwarf');
    await game.start({ embark: 'default' });
    armDwarf(game, dressDwarf(game));
    game.handleKey(press('u'));
    game.handleKey(press('Enter'));
    game.handleKey(press('PageDown'));
    game.render();
    return { game, canvas, map: true };
  });
});
