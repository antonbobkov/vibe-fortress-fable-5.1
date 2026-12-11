/**
 * T-1111: the glyph map draws water deep enough to drown in (from `FLUID_DEEP_LEVEL`, 04 § Step) in
 * the deep band's `water_3`, so the wading bands are the levels below it (23 § Compositor step 3);
 * the minimap's two water colours split at the same level.
 */

import { describe, it, expect } from 'vitest';
import { FLUID_DEEP_LEVEL, FLUID_MAX_LEVEL, STATUS_ROWS, TICKS_PER_HOUR } from '@core/constants';
import { LOG_ROWS } from '@render/constants';
import { Compositor, type ViewState } from '@render/compositor';
import { GLYPH_WATER_HIGH, waterBand } from '@render/environment';
import { Palette } from '@render/palette';
import { loadContent } from '@content/loader';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { tileColour } from '@ui/graphical/minimap';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const registry = loadContent();
const palette = new Palette(registry);

function cellAt(w: TestWorld, x: number, y: number): { glyph: number; fg: number; bg: number } {
  const compositor = new Compositor({ registry, palette });
  const view: ViewState = { camX: x, camY: y, z: Z, sidebarOpen: false, cursor: null, animFrame: 0 };
  return compositor.compose(w.readers, view, 4, 4 + LOG_ROWS + STATUS_ROWS).get(0, 0);
}

describe('T-1111 glyph mode: drowning water is drawn deep', () => {
  it('draws level 3 in the wading band and level 4 in the deep band', () => {
    expect(FLUID_DEEP_LEVEL).toBe(4);
    const w = new TestWorld({ seed: 't1111', world: 'flat-test', embark: 'none', startTick: 8 * TICKS_PER_HOUR });
    for (let level = 1; level <= FLUID_MAX_LEVEL; level += 1) {
      const t = w.index(19 + level, 20, Z);
      w.setFluid(t, level);
      w.fluids.sim.deactivate(t);
    }
    const wade = cellAt(w, 19 + FLUID_DEEP_LEVEL - 1, 20);
    const drown = cellAt(w, 19 + FLUID_DEEP_LEVEL, 20);
    expect(wade.glyph).toBe(GLYPH_WATER_HIGH);
    expect(wade.fg).toBe(palette.color('water_2'));
    expect(drown.glyph).toBe(GLYPH_WATER_HIGH);
    expect(drown.fg).toBe(palette.color('water_3'));
    expect(drown.bg).toBe(palette.color('water_bg'));
    // Level 7 keeps the deepest colour and the full background.
    expect(cellAt(w, 19 + FLUID_MAX_LEVEL, 20).fg).toBe(palette.color('water_7'));
    expect(cellAt(w, 19 + FLUID_MAX_LEVEL, 20).bg).toBe(palette.color('blue'));
    for (let level = 1; level <= FLUID_MAX_LEVEL; level += 1) {
      expect(waterBand(level) >= 2, `level ${level}`).toBe(level >= FLUID_DEEP_LEVEL);
    }
  });

  it('leaves magma in its own bands (level 4 is magma_2)', () => {
    const w = new TestWorld({ seed: 't1111-magma', world: 'flat-test', embark: 'none', startTick: 8 * TICKS_PER_HOUR });
    w.setFluid(w.index(20, 20, Z), 4, 'magma');
    expect(cellAt(w, 20, 20).fg).toBe(palette.color('magma_2'));
  });

  it('the minimap splits its water colours at the same level', () => {
    const w = new TestWorld({ seed: 't1111-mini', world: 'flat-test', embark: 'none', startTick: 8 * TICKS_PER_HOUR });
    const wade = w.index(20, 20, Z);
    const drown = w.index(21, 20, Z);
    w.setFluid(wade, FLUID_DEEP_LEVEL - 1);
    w.setFluid(drown, FLUID_DEEP_LEVEL);
    const none = new Int32Array(1);
    expect(tileColour(w.readers.map, wade, palette, none)).toBe(palette.color('water_2'));
    expect(tileColour(w.readers.map, drown, palette, none)).toBe(palette.color('water_3'));
  });
});
