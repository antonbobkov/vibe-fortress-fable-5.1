/** T-1731: the tutorial's word for the rock to dig, the signs of the lands in the map filter, and `[n]` to the next match (`menus-and-world.md` § World map, § Tutorial). */

import { describe, expect, it, vi } from 'vitest';
import { WORLD_SIZE_SMALL } from '@core/constants';
import { WorldMapCompositor } from '@render/world-map';
import { generate, type WorldMap } from '@systems/worldgen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, press, registry, strings, surface } from './ui-fixture';

const compositor = new WorldMapCompositor(registry, palette);
const base: WorldMap = generate('t1731', WORLD_SIZE_SMALL, registry);
const HARD = [40, 90, 200];
const world: WorldMap = { ...base, regions: base.regions.map((r) => ({ ...r, biome: 'temperate_forest', peril: HARD.includes(r.id) ? 3 : 0 })) };

describe('T-1731 the world map\'s filter', () => {
  it('draws each land\'s sign as the map does', () => {
    const screen = new WorldMapScreen(world, { embark: vi.fn(), back: vi.fn() }, keymap, strings, compositor, registry);
    screen.toggle('filter');
    const s = surface(120, 60);
    screen.draw(s);
    const lines = s.lines();
    const name = registry.table<{ id: string; name: string }>('biomes').byId('temperate_forest')?.name as string;
    const row = lines.findIndex((l) => l.includes(`] ♣ ${name}`));
    const col = Array.from(lines[row] ?? '').join('').indexOf(`♣ ${name}`);
    expect(s.cells.get(col, row)).toEqual(compositor.biomeCell('temperate_forest'));
  });

  it('[n] goes from match to match and round, and says which it is', () => {
    const screen = new WorldMapScreen(world, { embark: vi.fn(), back: vi.fn() }, keymap, strings, compositor, registry);
    const start = screen.regionId;
    screen.key(press('n'));
    expect(screen.regionId).toBe(start);
    screen.filter.peril = [3, 5];
    const s = surface(120, 60);
    const seen = [40, 90, 200, 40].map((_, k) => {
      if (k === 0) screen.focus(0);
      screen.key(press('n'));
      screen.draw(s);
      return [screen.regionId, /\[n\] next match {2}(\d of \d)/.exec(s.lines().join('\n'))?.[1]];
    });
    expect(seen).toEqual([[40, '1 of 3'], [90, '2 of 3'], [200, '3 of 3'], [40, '1 of 3']]);
  });
});

describe('T-1731 the tutorial\'s rock', () => {
  it('step 4 names the hatched rock in glyphs and the grey in graphics', () => {
    const text = (mode: string): string => strings.get('tutorial.dig', { face: strings.get(`ui.tutorial.face.${mode}`) });
    expect(text('glyphs')).toContain('a box in the hatched rock, right beside open ground');
    expect(text('graphics')).toContain('a box in the grey, right beside open ground');
  });
});
