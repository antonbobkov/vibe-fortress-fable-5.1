/**
 * T-965 picture golden `gui-world-map`: the world map in graphics mode (24 § Graphical interface ›
 * Screens outside the fortress): each region its biome's picture, the rivers' halves meeting across
 * the regions, the civilizations' homes over their ground, the cursor a world_cursor frame, and the region
 * panel as a stone panel titled by the region's name. The whole frame is hashed. See `gui-pictures.ts`.
 */

import { afterEach, describe, vi } from 'vitest';
import { generate } from '@systems/worldgen';
import { graphicsGame, pictureGolden } from './gui-pictures';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-965 golden: the world map in graphics mode', () => {
  pictureGolden('gui-world-map', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
    const { game, canvas } = graphicsGame('t965-gui-world-map');
    await game.showMainMenu();
    game.openWorldMap(generate('t965-world', 64, game.registry));
    game.render();
    return { game, canvas, map: false };
  });
});
