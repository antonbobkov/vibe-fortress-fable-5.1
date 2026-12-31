/**
 * T-992: graphics mode's code loads when graphics mode is first wanted (`01-architecture/graphical-mode.md`
 * § Loading). This file imports nothing of the graphics kit, as glyph mode does: the switch waits for
 * the kit's dynamic import, draws glyphs until it has come, then draws graphics; a switch back
 * before it comes leaves glyphs.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game, testHook } from '@app/game';
import { graphicsKit } from '@app/graphics-slot';
import { SPRITES } from '@render/sprites/registry';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

const registry = loadContent();

function game(): Game {
  return new Game({ canvas: new MockCanvas(), seed: 't992-lazy', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
}

describe('T-992 graphics mode loads lazily', () => {
  it('glyph mode has loaded no art; the switch to graphics loads it and then draws in graphics', async () => {
    expect(graphicsKit()).toBeNull();
    expect(SPRITES.size).toBe(0);
    const g = game();
    const back = game();
    await g.showMainMenu();
    await back.showMainMenu();
    g.changeSettings({ display: 'graphics' });
    expect(g.userSettings.display).toBe('graphics');
    expect(g.display).toBe('glyphs');
    // The other game asks for graphics and goes back to glyphs before the kit has come.
    back.changeSettings({ display: 'graphics' });
    back.changeSettings({ display: 'glyphs' });
    await g.displayReady();
    await back.displayReady();
    expect(graphicsKit()).not.toBeNull();
    expect(SPRITES.size).toBeGreaterThan(0);
    expect(g.display).toBe('graphics');
    expect(g.textRows().length).toBeGreaterThan(0);
    expect(back.display).toBe('glyphs');
    // The kit is loaded now: a switch is made as soon as the art is drawn.
    back.changeSettings({ display: 'graphics' });
    await back.displayReady();
    expect(back.display).toBe('graphics');
    // The art is drawn once: over the switch and back, and in another palette, it is the same.
    const art = testHook(g).spriteAtlas();
    expect(art).not.toBeNull();
    g.changeSettings({ display: 'glyphs' });
    expect(g.display).toBe('glyphs');
    g.changeSettings({ display: 'graphics', colorblind: true });
    expect(testHook(g).spriteAtlas()).toEqual(art);
  });
});
