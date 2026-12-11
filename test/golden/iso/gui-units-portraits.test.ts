/**
 * T-959 picture golden `gui-units-portraits`: the reference fortress's Units panel in graphics mode
 * (24 § Graphical interface › Portraits, › Graphical layouts): each dwarf's portrait before its
 * name, soldiers in their helms, an activity icon before each activity and the mood coloured, the
 * cursor a few rows down. The map rect is left out. See `gui-pictures.ts`.
 */

import { readFileSync } from 'node:fs';
import { describe } from 'vitest';
import { press } from '../../unit/ui/ui-fixture';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-959 golden: portraits in the Units panel in graphics mode', () => {
  pictureGolden('gui-units-portraits', async () => {
    const { game, canvas } = graphicsGame('t959-gui-units-portraits');
    game.changeSettings({ hints: false });
    game.enterLoaded(await game.host.load(new Uint8Array(readFileSync('test/fixtures/reference-fortress.deepholm'))));
    game.handleKey(press('u'));
    for (let i = 0; i < 5; i += 1) game.handleKey(press('ArrowDown'));
    game.render();
    return { game, canvas, map: true };
  });
});
