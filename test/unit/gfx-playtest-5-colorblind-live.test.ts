/**
 * Graphics play-test 5: the colorblind setting reaches the graphical map at once (23 § Palette).
 * The map's layers kept the colours they had read from the palette (it changes in place), so the
 * setting turned on in play recoloured the minimap and the danger edge but left the map's grass,
 * water and designations in the old palette until the game was loaded again, and the setting turned
 * off left them in the colorblind one. The minimap too draws its kept picture again at once.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { renderSettled, screenOfSave, type Picture } from '@app/screenshot';
import { RasterCanvas } from '@app/raster-canvas';
import { loadContent } from '@content/loader';
import { Palette, PaletteMemo } from '@render/palette';
import { GUI_MINIMAP_REFRESH_MS } from '@ui/constants';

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

describe('graphics play-test 5: the colorblind setting in play', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('a value kept per palette is read again once the palette changes', () => {
    const palette = new Palette(registry);
    const memo = new PaletteMemo<number>();
    memo.set(palette, palette.color('grass_green'));
    expect(memo.get(palette)).toBe(palette.color('grass_green'));
    palette.setColorblind(true);
    expect(memo.get(palette)).toBeUndefined();
  });

  it('turned on and off in play, the map is drawn as a map painter made in that palette draws it', async () => {
    // The test's own clock: it says when a picture kept for a while is old (the minimap's, half a second), not the machine's speed.
    let clock = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => clock);
    const { game, cellPx, map } = await screenOfSave(blob, { registry, font, display: 'graphics' });
    const canvas = game.surface.canvas as RasterCanvas;
    const c = game.mapView.centre();
    const now = (): Uint8Array => {
      game.centerOn(c.x, c.y, c.z, true);
      renderSettled(game);
      return region(canvas.picture(), cellPx, map);
    };
    const fresh = (): Uint8Array => {
      game.startDisplay('glyphs');
      game.startDisplay('graphics');
      return now();
    };
    const plain = now();

    // The minimap's picture is old by the first switch and new at the second, which then has to draw it anew for its colours (T-1875).
    clock += GUI_MINIMAP_REFRESH_MS + 1;
    game.changeSettings({ colorblind: true });
    const live = now();
    expect(differing(live, plain)).toBeGreaterThan(0);
    expect(differing(live, fresh())).toBe(0);

    game.changeSettings({ colorblind: false });
    expect(differing(now(), plain)).toBe(0);
  }, 120_000);
});
