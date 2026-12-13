/**
 * The map-widget mock-ups' screens (T-1162): a save loaded into a whole game drawn in graphics mode
 * on a raster canvas, as `screenOfSave` draws it, with the Settings rows the mock-ups need (Minimap)
 * set before the load and keys pressed after it (Build open, a workshop armed). Mock-up code: nothing here is wired into the game.
 */

import { readFileSync } from 'node:fs';
import type { Rect } from '@render/cellbuffer';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { renderSettled, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import type { MinimapLayout } from '@ui/graphical/minimap';

export const SAVE = process.env.MOCKUP_SAVE ?? 'test/fixtures/played-fortress.deepholm';

export interface ScreenShot {
  readonly picture: Picture;
  readonly cellPx: number;
  /** The map rect, cells. */
  readonly map: Rect;
  /** The minimap's boxes, cells, or null when none is drawn. */
  readonly layout: MinimapLayout | null;
}

export interface ScreenSpec {
  readonly width: number;
  readonly height: number;
  /** Interface size (the `zoom` setting in graphics mode). */
  readonly zoom: number | 'auto';
  readonly minimap: boolean;
  readonly keys?: readonly string[];
}

let font: Uint8Array | null = null;

/** The fortress screen of {@link SAVE} at a window size and Interface size, drawn by the game. */
export async function screen(spec: ScreenSpec): Promise<ScreenShot> {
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
  game.startDisplay('graphics');
  game.changeSettings({ hints: false, zoom: spec.zoom, minimap: spec.minimap });
  game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(SAVE))));
  renderSettled(game);
  for (const key of spec.keys ?? []) game.handleKey({ key, repeat: false, shift: false, ctrl: false, alt: false, meta: false });
  renderSettled(game);
  return { picture: raster.picture(), cellPx: game.atlas.cellPx, map: game.compositor.layout.map, layout: game.fortress.minimap.layout() };
}
