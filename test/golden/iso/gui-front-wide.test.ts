/**
 * T-1328 picture goldens `gui-front-wide-gen` and `gui-front-wide-map`: New world and the world map in
 * graphics mode on a 1920 × 1080 screen (menus-and-world.md § World generation, § World map). New
 * world's preview is a square as tall as the screen leaves, the setup column on its right; the world
 * map is as wide as the world and the region panel takes the rest, no empty band between them. The
 * whole frame is hashed. See `gui-pictures.ts`.
 */

import { afterEach, describe, vi } from 'vitest';
import { WorldGenScreen } from '@ui/screens/world_gen';
import { graphicsGame, pictureGolden } from './gui-pictures';

afterEach(() => {
  vi.restoreAllMocks();
});

/** New world on a 1920 × 1080 screen, its standard world generated from a fixed seed. */
async function newWorld(name: string): Promise<{ game: ReturnType<typeof graphicsGame>['game']; canvas: ReturnType<typeof graphicsGame>['canvas']; gen: WorldGenScreen }> {
  vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
  const { game, canvas } = graphicsGame(name, 1920, 1080);
  await game.showMainMenu();
  game.openWorldGen();
  const gen = game.topScreen as WorldGenScreen;
  gen.seed.value = 't1328-world';
  gen.setFocus('size');
  gen.generate();
  return { game, canvas, gen };
}

describe('T-1328 golden: New world and the world map on a large screen', () => {
  pictureGolden('gui-front-wide-gen', async () => {
    const { game, canvas } = await newWorld('t1328-gui-front-gen');
    game.render();
    return { game, canvas, map: false };
  });

  pictureGolden('gui-front-wide-map', async () => {
    const { game, canvas, gen } = await newWorld('t1328-gui-front-map');
    gen.continue();
    game.render();
    return { game, canvas, map: false };
  });
});
