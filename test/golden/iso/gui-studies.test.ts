/**
 * T-1226 picture goldens `gui-studies-*`: the panels of a fortress that studies (12 § Studies) in
 * graphics mode: Build › Workshops with "To work out" and a study chosen, the mason's Workshop panel
 * with its studies as cards and a study chosen, Orders with the study's order chosen, and Add order
 * filtered to a study and recipes not worked out yet (24 § Graphical interface › Graphical layouts).
 * The map rect is left out. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { press } from '../../unit/ui/ui-fixture';
import { graphicsGame, pictureGolden } from './gui-pictures';
import { studiesFortress } from './t1226-site';

describe('T-1226 goldens: studies in graphics mode', () => {
  pictureGolden('gui-studies-build', async () => {
    const { game, canvas } = graphicsGame('t1226-gui-studies');
    await game.start({ embark: 'default' });
    studiesFortress(game);
    const f = game.fortress;
    f.openPanel('build');
    game.handleKey(press('w'));
    f.build.list.selected = f.build.rows(f.ctx).length;
    game.render();
    return { game, canvas, map: true };
  });

  pictureGolden('gui-studies-workshop', async () => {
    const { game, canvas } = graphicsGame('t1226-gui-studies');
    await game.start({ embark: 'default' });
    const { mason } = studiesFortress(game);
    const f = game.fortress;
    f.openBuilding(mason);
    f.orders.workshopList(mason).selected = f.orders.workshopRecipes(f.ctx, mason).length;
    game.render();
    return { game, canvas, map: true };
  });

  pictureGolden('gui-studies-orders', async () => {
    const { game, canvas } = graphicsGame('t1226-gui-studies');
    await game.start({ embark: 'default' });
    const { mason } = studiesFortress(game);
    game.host.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { studyId: 'ws_craftdwarf' } });
    game.host.step(1);
    const f = game.fortress;
    f.openPanel('orders');
    game.handleKey(press('Down'));
    game.render();
    return { game, canvas, map: true };
  });

  pictureGolden('gui-studies-add-order', async () => {
    const { game, canvas } = graphicsGame('t1226-gui-studies');
    await game.start({ embark: 'default' });
    studiesFortress(game);
    const f = game.fortress;
    f.openPanel('orders');
    game.handleKey(press('N', { shift: true }));
    for (const ch of 'chest') game.handleKey(press(ch));
    game.render();
    return { game, canvas, map: true };
  });
});
