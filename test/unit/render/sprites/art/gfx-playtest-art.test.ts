/**
 * The graphics play-test of 2026-12-10 (`reports/audits/2026-12-10-graphics-playtest.md`): the art
 * it fixed.
 *
 * - A barrel lying in a stockpile stood a head taller than the dwarves beside it (27 px drawn to a
 *   dwarf's 18): it is now no taller than a dwarf.
 * - Rain was one faint eight-pixel streak a drop, lost on the grass at the zooms the map is played
 *   at: a falling drop now draws two streaks, the longer one brighter at its foot.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { drawnBounds, SpriteAtlas } from '@render/sprites/atlas';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry));

describe('graphics play-test 2026-12-10: art', () => {
  const atlas = SpriteAtlas.build(registry, palette, null, { masks });
  /** The drawn (opaque) height of a key's frame 0 of an animation at facing 0. */
  const height = (key: string, anim: string): number => drawnBounds(atlas.pixels(atlas.frame(atlas.resolve(key), anim, 0, 0))).h;

  it('a barrel, empty or full, stands no taller than a dwarf', () => {
    const dwarf = height('creature:dwarf', 'idle');
    expect(dwarf).toBeGreaterThan(12);
    expect(height('item:barrel', 'idle')).toBeLessThanOrEqual(dwarf);
    expect(height('item:barrel', 'full')).toBeLessThanOrEqual(dwarf);
  });

  it('a falling raindrop draws two streaks, at least fourteen pixels', () => {
    const r = atlas.pixels(atlas.frame(atlas.resolve('fx:weather/rain'), 'fall', 0, 0));
    let lit = 0;
    let columns = new Set<number>();
    for (let y = 0; y < r.height; y += 1) {
      for (let x = 0; x < r.width; x += 1) {
        if ((r.data[(y * r.width + x) * 4 + 3] ?? 0) === 0) continue;
        lit += 1;
        columns.add(x);
      }
    }
    expect(lit).toBeGreaterThanOrEqual(14);
    // Two streaks apart: the drawn columns do not make one run.
    const xs = [...columns].sort((a, b) => a - b);
    columns = new Set(xs.filter((x, k) => k > 0 && x - (xs[k - 1] ?? x) > 1));
    expect(columns.size).toBeGreaterThan(0);
  });
});
