/**
 * Graphics play-test 5: a box designated while time is paused shows on the graphical map at once
 * (23 § Graphical mode › Performance). A paused command applies at once but its events wait for
 * the next tick, so the map painter marks the tiles it names and the events it queued; before, the
 * cached layers kept the tiles as they were until time ran, and a new player's first dig box (the
 * game starts paused) drew nothing.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave, screenshotKey, type Picture } from '@app/screenshot';
import { RasterCanvas } from '@app/raster-canvas';
import { loadContent } from '@content/loader';
import type { TerrainReader } from '@systems/terrain/reader';

const registry = loadContent();
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

function region(p: Picture, cellPx: number, map: { col: number; row: number; cols: number; rows: number }): Uint8Array {
  const out: number[] = [];
  for (let y = map.row * cellPx; y < (map.row + map.rows) * cellPx; y += 1) {
    const at = (y * p.width + map.col * cellPx) * 3;
    for (const v of p.rgb.subarray(at, at + map.cols * cellPx * 3)) out.push(v);
  }
  return Uint8Array.from(out);
}

/** How many bytes of two pictures' regions differ (a count, so a failure prints a number, not two arrays of millions). */
function differing(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) return Math.max(a.length, b.length);
  let n = 0;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) n += 1;
  return n;
}

describe('graphics play-test 5: designating while paused', () => {
  it('a dig box made with the keys while paused is drawn in the next frame, as a fresh map painter draws it', async () => {
    const { game, cellPx } = await screenOfSave(blob, { registry, font, display: 'graphics' });
    const canvas = game.surface.canvas as RasterCanvas;
    const press = (spec: string): void => {
      const k = screenshotKey(spec);
      game.handleKey({ key: k.key, repeat: false, shift: k.shift, ctrl: k.ctrl, alt: false, meta: false });
    };
    const map = (): Uint8Array => region(canvas.picture(), cellPx, game.compositor.layout.map);
    const count = (): number => game.host.readers.of<TerrainReader>('03').designations().length;
    // The Designate panel open on Chop trees, the view where it stands: the picture before the box.
    press('d');
    press('t');
    // The view and the box's first corner where they stood before T-1204 (the view kept its top left
    // as the panel opened). Centred where the view stands now, the box falls on trees whose chop
    // marks a paused box never draws (T-NEW-gfx-paused-chop-marks-stale).
    const c = { x: 29, y: 32, z: 32 };
    game.centerOn(c.x, c.y, c.z, true);
    renderSettled(game);
    const before = map();
    const designated = count();
    game.ui.cursor = { x: 38, y: 23 };
    for (const k of ['Enter', 'S-→', 'S-↓', 'Enter']) press(k);
    expect(game.host.speed()).toBe(0);
    expect(count()).toBeGreaterThan(designated);
    game.centerOn(c.x, c.y, c.z, true);
    renderSettled(game);
    const shown = map();
    // A new map painter builds every layer from the readers as they are now.
    game.startDisplay('glyphs');
    game.startDisplay('graphics');
    game.centerOn(c.x, c.y, c.z, true);
    renderSettled(game);
    const fresh = map();
    expect(differing(fresh, before)).toBeGreaterThan(0);
    expect(differing(shown, fresh)).toBe(0);
  }, 120_000);
});
