/**
 * T-965 picture goldens `gui-embark` and `gui-embark-supplies`: the embark screen in graphics mode
 * (24 § Graphical interface › Screens outside the fortress): its tabs, the party's rows with each
 * dwarf's portrait, the attribute and skill bars, the skills' icons; and the Supplies tab's groups
 * as tabs and each line's item picture. The whole frame is hashed; the clock is fixed, so the hint
 * line holds. See `gui-pictures.ts`.
 */

import { afterEach, describe, vi } from 'vitest';
import { generate } from '@systems/worldgen';
import type { EmbarkScreen } from '@ui/screens/embark';
import type { WorldMapScreen } from '@ui/screens/world_map';
import { graphicsGame, pictureGolden } from './gui-pictures';

afterEach(() => {
  vi.restoreAllMocks();
});

async function embarkScreen(seed: string): Promise<{ game: ReturnType<typeof graphicsGame>['game']; canvas: ReturnType<typeof graphicsGame>['canvas']; screen: EmbarkScreen }> {
  vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
  const { game, canvas } = graphicsGame(seed);
  await game.showMainMenu();
  const world = generate('t965-world', 64, game.registry);
  game.openWorldMap(world);
  const map = game.topScreen as WorldMapScreen;
  game.openEmbark(world, map.regionId);
  const screen = game.topScreen as EmbarkScreen;
  return { game, canvas, screen };
}

describe('T-965 golden: the embark screen in graphics mode', () => {
  pictureGolden('gui-embark', async () => {
    const { game, canvas } = await embarkScreen('t965-gui-embark');
    game.render();
    return { game, canvas, map: false };
  });

  pictureGolden('gui-embark-supplies', async () => {
    const { game, canvas, screen } = await embarkScreen('t965-gui-embark-supplies');
    screen.setTab(1);
    screen.setFocus('items');
    game.render();
    return { game, canvas, map: false };
  });
});
