/**
 * T-1119: under the colorblind palette the minimap's grass and water are told apart. The minimap
 * paints a grass tile `grass_green` and water `water_2` (wading) or `water_3` (deep); the colorblind
 * grass was a steel blue one shade from `water_2`, so a river through a meadow vanished at a pixel
 * or two a tile (23 § Palette).
 */

import { describe, expect, it } from 'vitest';
import { FLUID_DEEP_LEVEL, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { ciede2000, Palette, simulateVision, toHex, type Rgb } from '@render/palette';
import { tileColour } from '@ui/graphical/minimap';
import { TestWorld } from '../../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const registry = loadContent();

describe('T-1119 the colorblind minimap: a river through grass', () => {
  it('paints the meadow and its river at least ΔE 15 apart, as every reader sees them', () => {
    const w = new TestWorld({ seed: 't1119', world: 'flat-test', embark: 'none', startTick: 8 * TICKS_PER_HOUR });
    const palette = new Palette(registry, { colorblind: true });
    const none = new Int32Array(1);
    const grass: Rgb[] = [];
    const water: Rgb[] = [];
    for (let x = 10; x < 30; x += 1) {
      for (const y of [19, 21]) {
        const t = w.index(x, y, Z);
        w.map.setFlag(t, TileFlag.Grass, true);
        grass.push(tileColour(w.readers.map, t, palette, none) as Rgb);
      }
      // The river: wading water along most of it, a deep pool every fourth tile.
      const r = w.index(x, 20, Z);
      w.setFluid(r, x % 4 === 0 ? FLUID_DEEP_LEVEL + 1 : FLUID_DEEP_LEVEL - 1);
      water.push(tileColour(w.readers.map, r, palette, none) as Rgb);
    }
    const grassColours = new Set(grass);
    const waterColours = new Set(water);
    expect([...grassColours]).toEqual([palette.color('grass_green')]);
    expect([...waterColours].sort()).toEqual([palette.color('water_2'), palette.color('water_3')].sort());
    const seen = (c: Rgb, v: 'plain' | 'deuteranopia' | 'protanopia'): Rgb => (v === 'plain' ? c : simulateVision(c, v));
    for (const v of ['plain', 'deuteranopia', 'protanopia'] as const) {
      for (const g of grassColours) {
        for (const c of waterColours) {
          const de = ciede2000(seen(g, v), seen(c, v));
          expect(de, `${v}: grass ${toHex(g)} vs water ${toHex(c)} ΔE ${de.toFixed(1)}`).toBeGreaterThanOrEqual(15);
        }
      }
    }
  });
});
