/**
 * T-964 picture golden `gui-load`: the Load screen in graphics mode (24 § Graphical interface ›
 * Menus and dialogs): a panel, a row per save with the selected one brass and its thumbnail's picture
 * under it, and the buttons on the panel's bottom edge. The saves are listed by a host of the test's
 * own, their thumbnail the played fortress's. See `gui-pictures.ts`.
 */

import { readFileSync } from 'node:fs';
import { describe } from 'vitest';
import { LoadScreen, type SaveListing } from '@ui/screens/load';
import { graphicsGame, pictureGolden } from './gui-pictures';

describe('T-964 golden: the Load screen in graphics mode', () => {
  pictureGolden('gui-load', async () => {
    const { game, canvas } = graphicsGame('t964-gui-load');
    game.enterLoaded(await game.host.load(new Uint8Array(readFileSync('test/fixtures/played-fortress.deepholm'))));
    const thumbnail = game.thumbnail();
    const saves: SaveListing[] = [
      { id: 'manual-2', kind: 'manual', fortress: 'Emberhall', tick: 90000, population: 23, wealth: 18450, thumbnail },
      { id: 'manual-1', kind: 'manual', fortress: 'Emberhall', tick: 40000, population: 12, wealth: 6200, thumbnail },
      { id: 'auto-1', kind: 'auto', fortress: 'Emberhall', tick: 80000, population: 20, wealth: 15000, thumbnail },
      { id: 'final-coldvein', kind: 'final', fortress: 'Coldvein Hold', tick: 300000, population: 0, wealth: 900, end: 'fell' },
    ];
    const none = (): void => undefined;
    game.pushScreen(new LoadScreen({ saves: () => saves, load: none, remove: none, exportSave: none, importSave: none, back: none }, game.keymap, game.strings));
    game.render();
    return { game, canvas, map: false };
  });
});
