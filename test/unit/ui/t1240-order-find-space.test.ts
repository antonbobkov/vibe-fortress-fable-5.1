/**
 * T-1240: a space typed in a text field is typing, never the pause key (`ui-keymap-and-screens.md`
 * § Orders and the reserved keys). In Add order's Find a space matches a word break: "brew drink"
 * finds Brew drink, "easy m" Easy meal, and the paused fortress stays paused. The panels' `/` filters
 * (Stocks, Jobs, Log, Units) take a space as text too.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { recipeFound } from '@ui/panels/orders';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

async function fortress(): Promise<{ game: Game; screen: Game['fortress'] }> {
  const game = new Game({ canvas: new MockCanvas(), seed: 't1240-find-space', registry, createCanvas: mockCanvasFactory(), width: 1280, height: 800 });
  await game.start({ embark: 'default' });
  expect(game.screen).toBe('fortress');
  game.host.setSpeed(0);
  return { game, screen: game.fortress };
}

function type(game: Game, text: string): void {
  for (const ch of text) game.handleKey(press(ch === ' ' ? 'Space' : ch));
}

describe('T-1240 a space in a text field is typed, not the pause key', () => {
  it('matches a space in the filter to a word break only', () => {
    expect(recipeFound('Brew drink', 'brew drink')).toBe(true);
    expect(recipeFound('Brew drink', 'brewdrink')).toBe(true);
    expect(recipeFound('Brew drink', 'brew ')).toBe(true);
    expect(recipeFound('Brew drink', 'ew dr')).toBe(true);
    expect(recipeFound('Brew drink', 'brewd rink')).toBe(false);
    expect(recipeFound('Easy meal', 'easy m')).toBe(true);
    expect(recipeFound("Mechanic's workshop", 'mechanics w')).toBe(true);
    expect(recipeFound('Brew draught of mending', 'brew drink')).toBe(false);
  });

  it('Add order: "brew drink" is the filter, Brew drink is highlighted and the fortress stays paused', async () => {
    const { game, screen } = await fortress();
    game.handleKey(press('o'));
    expect(screen.ui.panel).toBe('orders');
    game.handleKey(press('n'));
    expect(screen.orders.picker.open).toBe(true);
    type(game, 'brew drink');
    expect(screen.orders.picker.filter).toBe('brew drink');
    expect(screen.orders.pickerRecipe(screen.ctx)?.name).toBe('Brew drink');
    expect(game.host.speed()).toBe(0);
    // A second space in a row, or a space first, adds nothing and still does not run time.
    for (const ch of ['Backspace', 'Backspace', 'Backspace', 'Backspace', 'Backspace']) game.handleKey(press(ch));
    expect(screen.orders.picker.filter).toBe('brew ');
    game.handleKey(press('Space'));
    game.handleKey(press(' '));
    expect(screen.orders.picker.filter).toBe('brew ');
    expect(game.host.speed()).toBe(0);
    for (let k = 0; k < 5; k += 1) game.handleKey(press('Backspace'));
    game.handleKey(press('Space'));
    expect(screen.orders.picker.filter).toBe('');
    type(game, 'easy m');
    expect(screen.orders.pickerRecipe(screen.ctx)?.name).toBe('Easy meal');
    expect(game.host.speed()).toBe(0);
  });

  it('the panels\' / filters take a space as text and never pause or resume', async () => {
    const { game, screen } = await fortress();
    const fields: [string, () => string][] = [
      ['stocks', () => screen.stocks.filter.value],
      ['jobs', () => screen.jobs.filter.value],
      ['log', () => screen.logView.filter.value],
      ['units', () => screen.units.filter],
    ];
    for (const [panel, value] of fields) {
      screen.openPanel(panel as never);
      expect(screen.ui.panel).toBe(panel);
      game.handleKey(press('/'));
      type(game, 'a b');
      expect(value(), panel).toBe('a b');
      expect(game.host.speed(), panel).toBe(0);
      game.handleKey(press('Enter'));
      game.handleKey(press('Esc'));
    }
  });
});
