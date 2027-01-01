import { describe, expect, it } from 'vitest';
import { gameHeader, gameSections, loadGame, validateImport } from '@app/game-save';
import { HeadlessGame } from '@app/headless';
import { errorWords, jsonSection, writeSave, type SaveSection } from '@app/save-manager';
import { loadContent } from '@content/loader';
import { Strings } from '@ui/strings';

/** A save whose sections open, and hold what the game does not expect. */
async function savedWith(change: (name: string, section: SaveSection) => SaveSection): Promise<Uint8Array> {
  const game = new HeadlessGame({ seed: 'damaged', world: 'flat-test' });
  game.step(5);
  return writeSave(gameHeader(game, 'manual'), gameSections(game).map((s) => change(s.name, s)));
}

describe('a save whose sections hold what the game does not expect', () => {
  const words = (error: unknown): string => errorWords(new Strings(loadContent()), error);

  it.each([
    ['a system without its state', 'systems', { 11: { stateVersion: 1, state: null } }],
    ['entities without their slots', 'entities', { components: {} }],
    ['a world without its map size', 'world', {}],
  ])('%s: the player reads that the save is damaged', async (_, name, value) => {
    const blob = await savedWith((n, s) => (n === name ? jsonSection(name, value) : s));
    const error = await loadGame(blob).then(() => null, (e: unknown) => e);
    expect(words(error)).toBe('the save is damaged');
    // What went wrong stays with it, for the console.
    expect((error as Error).cause).toBeInstanceOf(TypeError);
  });

  it('an import says the same', async () => {
    const blob = await savedWith((n, s) => (n === 'entities' ? jsonSection('entities', { stateVersion: 1 }) : s));
    expect(words(await validateImport(blob).then(() => null, (e: unknown) => e))).toBe('the save is damaged');
  });
});
