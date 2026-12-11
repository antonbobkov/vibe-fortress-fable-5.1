/**
 * T-1104: water deep enough to drown in (04's `FLUID_DEEP_LEVEL`, where 22 closes the tile to
 * walkers) is drawn as deep water on the graphical map, dark and nearly opaque; only the water a
 * dwarf can wade, below it, is the pale see-through wash (23 § Graphical mode › Fluids, fire and
 * weather).
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { FLUID_DEEP_LEVEL, FLUID_MAX_LEVEL, FLUID_WADE_LEVEL } from '@core/constants';
import { ISO_DEEP_WATER_MIX, ISO_WATER_ALPHA } from '@render/constants';
import { waterLook } from '@render/iso/layers/fluids';
import { Palette, type Rgb } from '@render/palette';
import { mix } from '@render/sprites/raster';

let palette: Palette;

beforeAll(() => {
  palette = new Palette(loadContent());
});

const lum = (c: Rgb): number => ((c >> 16) & 255) * 0.299 + ((c >> 8) & 255) * 0.587 + (c & 255) * 0.114;

describe('T-1104 drowning water is drawn deep', () => {
  it('draws a level-4 tile in the deep colour and opacity, and a level-3 one in the shallow band', () => {
    expect(FLUID_WADE_LEVEL).toBe(FLUID_DEEP_LEVEL - 1);
    const drown = waterLook(palette, FLUID_DEEP_LEVEL);
    expect(drown.tint).toBe(mix(palette.color('water_3'), palette.color('water_7'), ISO_DEEP_WATER_MIX[0]));
    expect(drown.alpha).toBe(ISO_WATER_ALPHA[2]);
    const wade = waterLook(palette, FLUID_WADE_LEVEL);
    expect(wade.tint).toBe(palette.color('water_2'));
    expect(wade.alpha).toBe(ISO_WATER_ALPHA[1]);
  });

  it('draws every level a creature drowns in darker than every level a dwarf wades', () => {
    let wadeDarkest = Infinity;
    for (let l = 1; l < FLUID_DEEP_LEVEL; l += 1) wadeDarkest = Math.min(wadeDarkest, lum(waterLook(palette, l).tint));
    for (let l = FLUID_DEEP_LEVEL; l <= FLUID_MAX_LEVEL; l += 1) {
      const deep = waterLook(palette, l);
      expect(lum(deep.tint), `level ${l}`).toBeLessThan(wadeDarkest * 0.6);
      expect(deep.alpha, `level ${l}`).toBeGreaterThanOrEqual(ISO_WATER_ALPHA[2] as number);
    }
  });
});
