/**
 * T-NEW game menu pauses (play-test 19, noted: "the game menu does not pause"; the owner's decision):
 * opening the Esc menu pauses the fortress, nothing runs behind it, and closing it gives back the
 * speed the player had (24 § Game menu). Settings and the menu's dialogs keep it paused.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

async function fortress(): Promise<Game> {
  const game = new Game({ canvas: new MockCanvas(), seed: 't-new-menu-pauses', registry, createCanvas: mockCanvasFactory(), width: 1280, height: 800 });
  await game.start({ embark: 'default' });
  expect(game.screen).toBe('fortress');
  return game;
}

/** A second of frames, 60 a second, through the game's own frame driver. */
function runSecond(game: Game, from: number): number {
  let t = from;
  for (let k = 0; k < 60; k += 1) { t += 1000 / 60; game.driver.onFrame(t, false); }
  return t;
}

describe('T-NEW the game menu pauses the fortress and gives back its speed', () => {
  it('nothing runs while the menu is open; Esc gives back the speed and the frames run again', async () => {
    const game = await fortress();
    game.host.setSpeed(4);
    let t = 0;
    game.driver.reset(t);
    t = runSecond(game, t);
    const running = game.host.readers.calendar.tick;
    expect(running).toBeGreaterThan(0);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('game_menu');
    expect(game.host.speed()).toBe(0);
    t = runSecond(game, t);
    t = runSecond(game, t);
    expect(game.host.readers.calendar.tick).toBe(running);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('fortress');
    expect(game.host.speed()).toBe(4);
    runSecond(game, t);
    expect(game.host.readers.calendar.tick).toBeGreaterThan(running);
  });

  it('Settings from the menu keeps it paused; Resume gives back the speed', async () => {
    const game = await fortress();
    game.host.setSpeed(2);
    game.handleKey(press('Esc'));
    game.handleKey(press('o', { shift: true }));
    expect(game.screen).toBe('settings');
    expect(game.host.speed()).toBe(0);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('game_menu');
    expect(game.host.speed()).toBe(0);
    game.handleKey(press('r'));
    expect(game.screen).toBe('fortress');
    expect(game.host.speed()).toBe(2);
  });

  it('a panel letter closes the menu, opens its panel and gives back the speed; a paused fortress stays paused', async () => {
    const game = await fortress();
    game.host.setSpeed(1);
    game.handleKey(press('Esc'));
    expect(game.host.speed()).toBe(0);
    game.handleKey(press('s'));
    expect(game.screen).toBe('fortress');
    expect(game.ui.panel).toBe('stocks');
    expect(game.host.speed()).toBe(1);
    game.fortress.openPanel(null);
    game.host.setSpeed(0);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('game_menu');
    game.handleKey(press('Esc'));
    expect(game.host.speed()).toBe(0);
  });
});
