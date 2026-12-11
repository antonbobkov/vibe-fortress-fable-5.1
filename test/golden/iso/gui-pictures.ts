/**
 * The graphical interface's picture goldens (`01-architecture/graphical-mode.md` § Testing): a
 * whole game in graphics mode drawn on the raster canvas, its pixels hashed. The map rect is left
 * out (zeroed), so these pin the interface's painter and not the map's. A PNG of each is written
 * under `out/golden/iso/` for the reviewer. Rewritten only by `npm run golden:update -- iso/<name>`.
 */

// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { encodePng } from '@app/screenshot';
import { fontMasks, RasterCanvas, rasterCanvasFactory } from '../../unit/ui/graphical/raster-canvas';

const registry = loadContent();
const masks = fontMasks(registry);

/** A game of 1280 × 800 px in graphics mode on a raster canvas. */
export function graphicsGame(seed: string): { game: Game; canvas: RasterCanvas } {
  const canvas = new RasterCanvas(1, 1, masks);
  const game = new Game({ canvas, seed, registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1280, height: 800 });
  game.startDisplay('graphics');
  return { game, canvas };
}

interface PictureGolden {
  readonly $note: string;
  readonly width: number;
  readonly height: number;
  readonly sha256: string;
}

/** The picture of the game's canvas, the map rect zeroed when the fortress is showing. */
function picture(game: Game, canvas: RasterCanvas, withMap: boolean): RasterCanvas {
  if (withMap) {
    const rect = game.compositor.layout.map;
    const cell = game.atlas.cellPx;
    canvas.ctx.clearRect(rect.col * cell, rect.row * cell, rect.cols * cell, rect.rows * cell);
  }
  return canvas;
}

/** Compare (or, under `golden:update`, rewrite) one picture golden. */
export function pictureGolden(name: string, draw: () => Promise<{ game: Game; canvas: RasterCanvas; map: boolean }>): void {
  const goldenName = `iso/${name}`;
  const file = new URL(`./${name}.json`, import.meta.url);
  const update = process.env['DEEPHOLM_GOLDEN_UPDATE'] === goldenName || process.env['DEEPHOLM_GOLDEN_UPDATE'] === 'all';
  it(`${name} matches test/golden/iso/${name}.json`, async () => {
    const { game, canvas, map } = await draw();
    const shot = picture(game, canvas, map);
    const sha256 = createHash('sha256').update(shot.data).digest('hex');
    mkdirSync('out/golden/iso', { recursive: true });
    writeFileSync(`out/golden/iso/${name}.png`, encodePng(shot.picture(), (d) => deflateSync(d)));
    const now: PictureGolden = { $note: `npm run golden:update -- ${goldenName}`, width: shot.width, height: shot.height, sha256 };
    if (update) writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`, 'utf8');
    expect(existsSync(file)).toBe(true);
    const golden = JSON.parse(readFileSync(file, 'utf8')) as PictureGolden;
    expect(now).toEqual(golden);
  });
}
