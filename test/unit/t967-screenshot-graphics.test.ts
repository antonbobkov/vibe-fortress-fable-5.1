/**
 * T-967: `npm run screenshot -- --display graphics` (`tooling.md` § Screenshots). The graphical map
 * of a save is drawn by the iso renderer through the raster backend, pixel for pixel what the
 * picture goldens draw; with `--screen` the whole game is drawn in graphics mode on a raster canvas
 * whose opacity and clip are those the map painter's canvas backend sets.
 */

import { readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { gameGlyphMasks, isoMapPicture, isoSpriteAtlas, rasterPicture, screenOfSave, type Picture } from '@app/screenshot';
import { RasterCanvas } from '@app/raster-canvas';
import { loadContent } from '@content/loader';
import { drawView, isoFixture } from '../golden/iso/iso-harness';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));

/** The distinct colours of a rectangle of a picture. */
function colours(p: Picture, x0: number, y0: number, w: number, h: number): number {
  const seen = new Set<number>();
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const k = (y * p.width + x) * 3;
      seen.add(((p.rgb[k] as number) << 16) | ((p.rgb[k + 1] as number) << 8) | (p.rgb[k + 2] as number));
    }
  }
  return seen.size;
}

describe('T-967 graphics-mode screenshots', () => {
  it('the map picture is the raster backend\'s, as the picture goldens draw it', async () => {
    const game = await isoFixture({ fixture: 'played-fortress.deepholm', ticks: 0 });
    const view = { centre: [46, 86] as const, z: 27, turn: 1, zoom: 2, w: 320, h: 200 };
    const golden = rasterPicture(drawView(game.world.readers, view));
    const shot = isoMapPicture(game.world.readers, registry, isoSpriteAtlas(registry, gameGlyphMasks(font, registry)), { x: 46, y: 86, z: 27, turn: 1, zoom: 2, w: 320, h: 200 });
    expect([shot.width, shot.height]).toEqual([320, 200]);
    expect(shot.rgb).toEqual(golden.rgb);
    expect(colours(shot, 0, 0, 320, 200)).toBeGreaterThan(50);
  }, 60_000);

  it('a save on a whole screen in graphics mode: the map painted, the panel drawn', async () => {
    const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));
    const { picture, map, game, cellPx } = await screenOfSave(blob, { registry, font, display: 'graphics', keys: ['u'] });
    expect(game.display).toBe('graphics');
    expect(game.ui.panel).toBe('units');
    if (picture === undefined) throw new Error('no picture');
    expect([picture.width, picture.height]).toEqual([1280, 800]);
    expect(colours(picture, map.col * cellPx, map.row * cellPx, map.cols * cellPx, map.rows * cellPx)).toBeGreaterThan(50);
  }, 60_000);

  it('the script makes a PNG of the graphical map', async () => {
    const api = await import(pathToFileURL(resolve('scripts/screenshot.mjs')).href) as { main(argv: string[]): Promise<number> };
    const out = join('out', 'screenshots', 't967-script.png');
    rmSync(out, { force: true });
    expect(await api.main(['node', 'screenshot.mjs', 'test/fixtures/played-fortress.deepholm', '--display', 'graphics', '--turn', '2', '--zoom', '1', '--size', '200x120', '--out', out])).toBe(0);
    const png = new Uint8Array(readFileSync(out));
    const ihdr = new DataView(png.buffer, png.byteOffset + 16, 8);
    expect([ihdr.getUint32(0), ihdr.getUint32(4)]).toEqual([200, 120]);
    rmSync(out, { force: true });
    expect(await api.main(['node', 'screenshot.mjs', 'test/fixtures/played-fortress.deepholm', '--display', 'pictures'])).toBe(2);
  }, 60_000);

  it('the raster canvas blends at the opacity and keeps to the clip', () => {
    const c = new RasterCanvas(4, 2);
    const ctx = c.ctx;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 4, 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 2, 2);
    ctx.clip();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 4, 1);
    ctx.restore();
    expect(Array.from(c.data.subarray(0, 4))).toEqual([128, 0, 0, 255]);
    expect(Array.from(c.data.subarray(8, 12))).toEqual([0, 0, 0, 255]);
    // Restored: opaque and unclipped.
    const src = new RasterCanvas(1, 1);
    src.ctx.fillStyle = '#00ff00';
    src.ctx.fillRect(0, 0, 1, 1);
    ctx.drawImage(src, 0, 0, 1, 1, 2, 1, 2, 1);
    expect(Array.from(c.data.subarray((4 + 2) * 4, (4 + 4) * 4))).toEqual([0, 255, 0, 255, 0, 255, 0, 255]);
  });
});
