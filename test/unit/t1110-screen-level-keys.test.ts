/**
 * T-1110: `screenshot.mjs --screen --display graphics` draws the level the keys led to
 * (`tooling.md` § Screenshots). A level change holds the old view's picture while the new level's
 * layers are built over the next frames (23 § Graphical mode › Performance); the tool renders until
 * the map has drawn its view whole, so the picture and a click after the keys are of the new level.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave, type Picture } from '@app/screenshot';
import { RasterCanvas } from '@app/raster-canvas';
import { loadContent } from '@content/loader';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

/** The pixels of a rectangle of cells of a picture, as one array. */
function region(p: Picture, cellPx: number, map: { col: number; row: number; cols: number; rows: number }): Uint8Array {
  const out: number[] = [];
  for (let y = map.row * cellPx; y < (map.row + map.rows) * cellPx; y += 1) {
    const at = (y * p.width + map.col * cellPx) * 3;
    for (const v of p.rgb.subarray(at, at + map.cols * cellPx * 3)) out.push(v);
  }
  return Uint8Array.from(out);
}

describe('T-1110 the graphics screenshot after the level keys', () => {
  it('six presses of < draw level 26, as a fresh map painter draws that view at once', async () => {
    const surface = await screenOfSave(blob, { registry, font, display: 'graphics' });
    const keyed = await screenOfSave(blob, { registry, font, display: 'graphics', keys: ['<', '<', '<', '<', '<', '<'] });
    const game = keyed.game;
    expect(game.ui.z).toBe(26);
    expect(game.mapSettled()).toBe(true);
    if (keyed.picture === undefined || surface.picture === undefined) throw new Error('no picture');
    const shot = region(keyed.picture, keyed.cellPx, keyed.map);
    // Not the surface's picture it was keyed from.
    expect(shot).not.toEqual(region(surface.picture, surface.cellPx, surface.map));
    // Centred exactly where it stands, then drawn by a new map painter, which holds no view: its first
    // frame draws level 26 whole, as the settled frames of the painter the keys moved did.
    const c = game.mapView.centre();
    game.centerOn(c.x, c.y, 26, true);
    renderSettled(game);
    const canvas = game.surface.canvas as RasterCanvas;
    const settled = region(canvas.picture(), keyed.cellPx, keyed.map);
    game.startDisplay('glyphs');
    game.startDisplay('graphics');
    game.centerOn(c.x, c.y, 26, true);
    game.render();
    expect(game.mapView.centre()).toEqual(c);
    expect(region(canvas.picture(), keyed.cellPx, keyed.map)).toEqual(settled);
  }, 120_000);

  it('at 1920 × 1080 a screen centred on level 26 stays on 26, and a click there picks on 26', async () => {
    const { game } = await screenOfSave(blob, { registry, font, display: 'graphics', width: 1920, height: 1080, centre: { x: 25, y: 14, z: 26 }, clicks: [{ x: 25, y: 14 }] });
    expect(game.ui.z).toBe(26);
    expect(game.mapView.centre().z).toBe(26);
    expect(game.textRows().some((row) => row.includes('z 26'))).toBe(true);
    expect(game.ui.panel).not.toBeNull();
  }, 120_000);
});
