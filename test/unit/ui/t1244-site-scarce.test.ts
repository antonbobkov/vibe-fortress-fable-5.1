/**
 * T-1244: the site summary's lacks row says what the list means: "Scarce here (dear from caravans):",
 * in the text colour, so a wetland whose Stone row names its layers no longer reads "This site lacks:
 * stone" in the alert colour (02 § What a site has and lacks). The missing essentials keep the alert
 * colour; the list itself, and the scarcity price, are unchanged.
 */
import { describe, expect, it } from 'vitest';
import { WorldMapCompositor } from '@render/world-map';
import { localMapSpec, siteSignature } from '@systems/embark';
import { generate } from '@systems/worldgen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, registry, strings, surface, theme } from './ui-fixture';

describe('T-1244 the site summary says scarce, not lacks', () => {
  it('a site that lacks stone but names its stone layers says "Scarce here", in the text colour', () => {
    const world = generate('t1244-sites', 32, registry);
    const site = world.regions.find((r) => {
      if (r.biome === 'ocean' || r.biome === 'glacier') return false;
      return siteSignature(localMapSpec(world, r.id, registry), registry).lacks.includes('stone');
    });
    expect(site).toBeDefined();
    const screen = new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
    screen.cursor = { x: site!.id % world.size, y: Math.floor(site!.id / world.size) };
    const text = screen.regionLines().join(' ').replace(/\s+/g, ' ');
    expect(text).toMatch(/Stone \w+: \w+/);
    expect(text).toMatch(/Scarce here \(dear from caravans\): [^.]*\bstone\b/);
    expect(text).not.toContain('lacks');
    const s = surface(120, 80);
    screen.draw(s);
    const rows = s.lines();
    const row = rows.findIndex((line) => line.includes('Scarce here (dear from caravans):'));
    expect(row).toBeGreaterThan(0);
    const fg = s.cells.get(rows[row]!.indexOf('Scarce here'), row).fg;
    expect(fg).not.toEqual(theme.alert);
    const has = rows.findIndex((line) => line.includes('This site has:'));
    expect(fg).toEqual(s.cells.get(rows[has]!.indexOf('This site has:'), has).fg);
  });
});
