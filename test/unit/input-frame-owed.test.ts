/**
 * What an input changes is drawn at the next frame when the browser's frame loop draws every frame
 * (performance-budget.md § Rendering budget): a held arrow drew each of its presses three times over
 * (the pan's frame, the key's and the frame loop's). An input that comes before that frame, and the
 * test hook before it reads the screen, draws the owed frame first. With no frame loop (the tests,
 * a tool), an input draws at once, as before.
 */

import { describe, expect, it, vi } from 'vitest';
import { Game, testHook } from '@app/game';
import { MockCanvas, mockCanvasFactory } from './render/canvas-mock';

const key = (k: string) => ({ key: k, repeat: false, shift: false, ctrl: false, alt: false, meta: false });

async function game(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), createCanvas: mockCanvasFactory(), seed: 'input-frame-owed', width: 1280, height: 800 });
  await g.start({ embark: 'none' });
  g.render();
  return g;
}

describe('an input owes the frame loop its frame', () => {
  it('with no frame loop, a pan and a level change each draw at once', async () => {
    const g = await game();
    const render = vi.spyOn(g, 'render');
    g.handleKey(key('ArrowRight'));
    g.handleKey(key('<'));
    expect(render.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('with the frame loop, a held arrow draws nothing at once; the next frame draws it, once', async () => {
    const g = await game();
    g.drawOnFrames();
    const render = vi.spyOn(g, 'render');
    g.handleKey({ ...key('ArrowRight'), repeat: true });
    expect(render).not.toHaveBeenCalled();
    // The frame loop's frame draws it; nothing is owed after.
    g.render();
    render.mockClear();
    g.drawOwedFrame();
    expect(render).not.toHaveBeenCalled();
  });

  it('a second key before the frame draws the first key\'s frame first, and the hook draws an owed frame before it reads', async () => {
    const g = await game();
    g.drawOnFrames();
    const render = vi.spyOn(g, 'render');
    g.handleKey(key('ArrowRight'));
    g.handleKey(key('ArrowRight'));
    expect(render).toHaveBeenCalledTimes(1);
    render.mockClear();
    const hook = testHook(g);
    hook.text();
    expect(render).toHaveBeenCalledTimes(1);
    render.mockClear();
    hook.text();
    expect(render).not.toHaveBeenCalled();
  });

  it('the hook gives the camera as the owed frame leaves it: a panel just opened has moved it', async () => {
    const g = await game();
    g.drawOnFrames();
    const { ui } = testHook(g).readers;
    const before = ui.camX;
    g.handleKey(key('b'));
    const read = testHook(g).readers.ui.camX;
    expect(read).not.toBe(before);
    g.render();
    expect(g.ui.camX).toBe(read);
  });
});
