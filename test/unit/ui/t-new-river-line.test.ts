/**
 * T-NEW river line (play-test 18, noted): "Spring, Year 2. The river runs again." came on a site with
 * no surface water. The spring line says the river runs again only when outdoor water froze or
 * thawed (04's `TileFrozen`, `TileThawed`) since the last spring line (06 § Registrations); the
 * memory is presentation state, saved in the UI section.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { readJsonSection } from '@app/save-manager';
import { defaultUiState, fromSaved, type SavedUiState } from '@ui/ui-state';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

const registry = loadContent();

async function fortressGame(): Promise<Game> {
  const game = new Game({ canvas: new MockCanvas(), seed: 't-new-river-line', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await game.start();
  return game;
}

/** A map with a river over it, or with the sea alone (T-1852). */
function withRiver(game: Game, river: boolean): void {
  const terrain = game.host.world.readers.of<{ spec(): object | null }>('03');
  const spec = terrain.spec();
  terrain.spec = () => ({ ...spec, river: river ? { inflowEdges: ['n'], outflowEdge: 's', class: 'river' } : null });
}

const spring = (year: number): never => ({ type: 'SeasonChanged', season: 0, year }) as never;
const lastText = (game: Game): string | undefined => game.fortress.log.lines.at(-1)?.text;

describe('T-NEW the spring line names the river only when water froze', () => {
  it('a spring with no ice since the last says only the season; one after a freeze says the river runs again, once', async () => {
    const game = await fortressGame();
    withRiver(game, true);
    game.fortress.onEvents([spring(2)]);
    expect(lastText(game)).toBe('Spring, Year 2.');
    game.fortress.onEvents([{ type: 'TileFrozen', tile: 5 } as never]);
    expect(game.ui.waterFroze).toBe(true);
    game.fortress.onEvents([spring(3)]);
    expect(lastText(game)).toBe('Spring, Year 3. The river runs again.');
    expect(game.ui.waterFroze).toBe(false);
    // The next spring with no ice in between is plain again; a thaw alone also counts.
    game.fortress.onEvents([spring(4)]);
    expect(lastText(game)).toBe('Spring, Year 4.');
    game.fortress.onEvents([{ type: 'TileThawed', tile: 5 } as never, spring(5)]);
    expect(lastText(game)).toBe('Spring, Year 5. The river runs again.');
    // The other seasons' lines are as they were.
    game.fortress.onEvents([{ type: 'TileFrozen', tile: 5 } as never, { type: 'SeasonChanged', season: 3, year: 5 } as never]);
    expect(lastText(game)).toBe('Winter, Year 5.');
    expect(game.ui.waterFroze).toBe(true);
  });

  it('T-1852: with the sea alone it is the ice that breaks up, not a river that runs', async () => {
    const game = await fortressGame();
    withRiver(game, false);
    game.fortress.onEvents([{ type: 'TileFrozen', tile: 5 } as never, spring(2)]);
    expect(lastText(game)).toBe('Spring, Year 2. The ice breaks up.');
    game.fortress.onEvents([spring(3)]);
    expect(lastText(game)).toBe('Spring, Year 3.');
  });

  it('the memory is saved in the UI section and restored on load', async () => {
    const game = await fortressGame();
    game.fortress.onEvents([{ type: 'TileFrozen', tile: 5 } as never]);
    const saved = readJsonSection(game.uiSection()) as SavedUiState;
    expect(saved.waterFroze).toBe(true);
    const ui = defaultUiState(0);
    expect(ui.waterFroze).toBe(false);
    fromSaved(ui, saved);
    expect(ui.waterFroze).toBe(true);
    const none = readJsonSection((await fortressGame()).uiSection()) as SavedUiState;
    expect(none.waterFroze).toBeUndefined();
  });
});
