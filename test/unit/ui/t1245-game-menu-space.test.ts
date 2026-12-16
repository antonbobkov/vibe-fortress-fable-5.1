/**
 * T-1245: after one `Esc` too many the game menu is open, and `Space` (the pause key, however bound)
 * closes it, restores the speed the menu paused, and pauses or resumes as on the fortress screen; the
 * speed keys do the same (`ui-keymap-and-screens.md` § Game menu).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

async function fortress(): Promise<Game> {
  const game = new Game({ canvas: new MockCanvas(), seed: 't1245-menu-space', registry, createCanvas: mockCanvasFactory(), width: 1280, height: 800 });
  await game.start({ embark: 'default' });
  expect(game.screen).toBe('fortress');
  return game;
}

describe('T-1245 Space in the game menu runs the fortress', () => {
  it('paused, Esc with nothing open opens the menu, then Space closes it and the game runs', async () => {
    const game = await fortress();
    game.host.setSpeed(0);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('game_menu');
    game.handleKey(press('Space'));
    expect(game.screen).toBe('fortress');
    expect(game.host.speed()).toBeGreaterThan(0);
  });

  it('running, the menu pauses; Space closes it and pauses, as it would have on the fortress', async () => {
    const game = await fortress();
    game.host.setSpeed(4);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('game_menu');
    expect(game.host.speed()).toBe(0);
    game.handleKey(press('Space'));
    expect(game.screen).toBe('fortress');
    expect(game.host.speed()).toBe(0);
    // Space again runs it at the speed it had.
    game.handleKey(press('Space'));
    expect(game.host.speed()).toBe(4);
  });

  it('the speed keys close the menu and change the speed it restores', async () => {
    const game = await fortress();
    game.host.setSpeed(1);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('game_menu');
    game.handleKey(press('+'));
    expect(game.screen).toBe('fortress');
    expect(game.host.speed()).toBe(2);
    game.handleKey(press('Esc'));
    game.handleKey(press('-'));
    expect(game.screen).toBe('fortress');
    expect(game.host.speed()).toBe(1);
  });

  it('a key that is no menu row, panel letter or time key does nothing', async () => {
    const game = await fortress();
    game.host.setSpeed(0);
    game.handleKey(press('Esc'));
    // `q` is no menu row, panel letter or time key: the menu stays.
    game.handleKey(press('q'));
    expect(game.screen).toBe('game_menu');
    expect(game.host.speed()).toBe(0);
  });
});
