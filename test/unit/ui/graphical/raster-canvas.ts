/**
 * The raster canvas the graphical interface's tests and picture goldens draw on
 * (`01-architecture/graphical-mode.md` § Testing: the graphical mode is drawn in Node): the app's own
 * (`@app/raster-canvas`, which `npm run screenshot -- --display graphics --screen` draws a whole game
 * on), with the bundled font's design bitmaps read from the repository.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Registry } from '@core/registry';
import { fontMasksByChar } from '@app/raster-canvas';
import type { GlyphMask } from '@render/atlas';

export { RasterCanvas, RasterCtx, rasterCanvasFactory } from '@app/raster-canvas';

/** The bundled font, from the repository root (the tests run there). */
const FONT = resolve('src/assets/unscii-8.ttf');

/** The bundled font's design bitmaps by character. */
export function fontMasks(registry: Registry): Map<string, GlyphMask> {
  return fontMasksByChar(new Uint8Array(readFileSync(FONT)), registry);
}
