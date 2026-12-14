/**
 * The T-1193 mock-ups' screens: `played-halls` loaded into a whole game drawn on a raster canvas at
 * a window and Interface size, in glyph or graphics mode, with an option's stock summary drawn over
 * the fortress screen (`overlay.ts`, hooked in by `run.mjs`'s transform of `src/ui/screens/fortress.ts`).
 * Mock-up code: nothing here is wired into the game.
 */

import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { gameGlyphMasks, rasterize, renderSettled, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import type { Surface } from '@ui/surface';
import { drawOption, mapForBoxes, stocks, type Option, type Stock } from './overlay';

export const SAVE = process.env.MOCKUP_SAVE ?? 'test/fixtures/played-halls.deepholm';

export interface ScreenSpec {
  readonly display: 'glyphs' | 'graphics';
  readonly width: number;
  readonly height: number;
  /** Interface size (the `zoom` setting in graphics mode). */
  readonly zoom: number;
}

export interface ScreenShot {
  readonly picture: Picture;
  readonly cellPx: number;
  readonly cols: number;
  readonly rows: number;
  readonly lines: readonly string[];
  readonly stocks: readonly Stock[];
}

let font: Uint8Array | null = null;

interface Hook {
  draw(s: Surface, layout: { map: { col: number; row: number; cols: number; rows: number } }, readers: Game['host']['readers'], registry: Game['registry']): void;
  map(m: { col: number; row: number; cols: number; rows: number }): { col: number; row: number; cols: number; rows: number };
}

export async function shot(option: Option, spec: ScreenSpec): Promise<ScreenShot> {
  const hook: Hook = {
    draw: (s, layout, readers, registry) => drawOption(option, s, layout.map, readers, registry),
    map: (m) => mapForBoxes(option, m),
  };
  (globalThis as { __t1193?: Hook }).__t1193 = hook;
  const registry = contentRegistry();
  font ??= new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
  const masks = fontMasksByChar(font, registry);
  const raster = new RasterCanvas(1, 1, masks);
  const game = new Game({
    canvas: raster,
    seed: 'screenshot',
    registry,
    createCanvas: rasterCanvasFactory(masks),
    devicePixelRatio: 1,
    width: spec.width,
    height: spec.height,
    reducedMotion: true,
  });
  if (spec.display === 'graphics') game.startDisplay('graphics');
  game.changeSettings({ hints: false, ...(spec.display === 'graphics' ? { zoom: spec.zoom } : {}) });
  game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(SAVE))));
  renderSettled(game);
  const surface = game.uiSurface as Surface;
  const cells = game.cellBuffer();
  if (cells === null) throw new Error('mock-up: no screen');
  // Glyph mode: the cells as the atlas draws them (8 px design, twice); graphics: the canvas.
  const picture = spec.display === 'graphics' ? raster.picture() : rasterize(cells, gameGlyphMasks(font, registry), 2);
  return {
    picture,
    cellPx: spec.display === 'graphics' ? game.atlas.cellPx : 16,
    cols: cells.cols,
    rows: cells.rows,
    lines: surface.lines(),
    stocks: stocks(game.host.readers, registry),
  };
}
