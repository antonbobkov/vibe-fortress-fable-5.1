/**
 * T-1901: the game does not wait for its art (`01-architecture/graphical-mode.md` § Loading). Graphics mode starts with next
 * to nothing drawn; the pictures nobody has asked for are drawn at the end of the loop's frames, in the time a frame
 * leaves, and a page that can make no canvas for them keeps the glyphs.
 */
import '@app/graphics-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { graphicsKit, installGraphics, type GraphicsKit } from '@app/graphics-slot';
import { ART_FRAME_MS, SPRITE_PAGE_PX } from '@render/constants';
import { ArtSheet } from '@render/sprites/atlas';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

const registry = loadContent();
const kit = graphicsKit() as GraphicsKit;
/** A page that has drawn no picture yet. */
const freshPage = (): ArtSheet => {
  const art = new ArtSheet();
  installGraphics({ ...kit, art });
  return art;
};

const game = (createCanvas = mockCanvasFactory()): Game => new Game({ canvas: new MockCanvas(), seed: 't1901', registry, createCanvas, devicePixelRatio: 1, width: 1280, height: 800 });

describe('T-1901 the art in the frames of the game', () => {
  afterEach(() => { installGraphics(kit); vi.restoreAllMocks(); });

  it('graphics starts at once, with hardly a picture drawn, and a hall is drawn with the few it wants', async () => {
    const art = freshPage();
    const g = game();
    g.startDisplay('graphics');
    expect(g.display).toBe('graphics');
    expect(art.count).toBeLessThan(10);
    await g.start({ seed: 't1901' });
    g.render();
    expect(art.count).toBeGreaterThan(20);
    expect(art.count).toBeLessThan(1000);
  });

  it('a frame draws ahead until it has taken its time, one that took longer draws nothing, and in the end all is drawn', () => {
    const art = freshPage();
    const g = game();
    // In glyphs none is drawn.
    g.drawArtAhead(performance.now(), false);
    expect(art.count).toBe(0);
    g.startDisplay('graphics');
    // A clock on which every look at it is a millisecond.
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 1));
    const began = clock;
    g.drawArtAhead(began, false);
    const some = art.count;
    expect(some).toBeGreaterThan(0);
    // It stops at the first look past its time: a picture's own two looks at the clock are the most it goes over.
    expect(clock - began).toBeLessThan(ART_FRAME_MS + 4);
    g.drawArtAhead(clock - ART_FRAME_MS, false);
    expect(art.count).toBe(some);
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => 0);
    g.drawArtAhead(0, false);
    expect(art.whole).toBe(true);
    const all = art.count;
    g.drawArtAhead(0, false);
    expect(art.count).toBe(all);
  });

  it('where no canvas can be made for the pictures the glyphs stay', () => {
    freshPage();
    const make = mockCanvasFactory();
    const g = game(((w, h) => {
      const canvas = make(w, h);
      // The art's pages alone: everything else of graphics mode can be made.
      if (w === SPRITE_PAGE_PX && h === SPRITE_PAGE_PX) canvas.getContext = () => null;
      return canvas;
    }) as ReturnType<typeof mockCanvasFactory>);
    g.startDisplay('graphics');
    expect(g.display).toBe('glyphs');
  });
});
