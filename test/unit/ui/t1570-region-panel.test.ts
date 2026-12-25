/** T-1570: `menus-and-world.md` § World map: the region panel's blocks "Who comes here" and "Neighbours". */
import { describe, expect, it, vi } from 'vitest';
import { WORLD_SIZE_SMALL } from '@core/constants';
import { WorldMapCompositor } from '@render/world-map';
import type { GreatBeastRow } from '@systems/threats/beast-schedule';
import { generate, type RegionRecord } from '@systems/worldgen';
import { beastAimText } from '@ui/beast-lines';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, registry, strings, surface } from './ui-fixture';

const world = generate('ui-test', WORLD_SIZE_SMALL, registry);
const hills = world.regions.find((r) => r.biome === 'temperate_hills') ?? world.regions.find((r) => r.biome !== 'ocean' && r.biome !== 'glacier')!;

function screenOf(over: Partial<RegionRecord>): WorldMapScreen {
  const region = { ...hills, traits: [], ...over };
  const screen = new WorldMapScreen({ ...world, regions: world.regions.map((r) => (r.id === hills.id ? region : r)) }, { embark: vi.fn(), back: vi.fn() }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
  screen.cursor = { x: hills.id % world.size, y: Math.floor(hills.id / world.size) };
  return screen;
}
const from = (lines: string[]): string[] => lines.slice(lines.indexOf('Who comes here'));

describe('T-1570 who comes here', () => {
  it('names the goblins and their first year, each great beast with its aim, the animals, and the peoples near', () => {
    const lines = screenOf({ peril: 2, biome: 'temperate_hills' }).regionLines(90);
    const block = from(lines);
    expect(block[1]).toMatch(/^Goblins {13}(\d+ regions \([NESW]\)|no land route; arrives from the [NESW] edge)\. Goblin raids from the second year\.$/);
    expect(block[2]).toBe('Great beasts');
    const beasts = registry.derived<readonly GreatBeastRow[]>('greatBeasts').filter((b) => b.biomes.includes('temperate_hills') && b.peril <= 2);
    expect(block.slice(3, 3 + beasts.length).map((l) => l.slice(2, 19).trim())).toEqual(beasts.map((b) => registry.table<{ id: string; name: string }>('creatures').byId(b.species)!.name));
    expect(block[3]).toBe('  hill giant        eats the food and drink left outdoors');
    const rest = block.slice(3 + beasts.length).join('\n');
    expect(rest).toMatch(/^Dangerous animals {3}\S/);
    expect(rest).toMatch(/\nOther animals {7}\S/);
    expect(rest).toContain('\nBelow               not known\n\nNeighbours\nMountainhome        ');
    expect(lines.join('\n')).toContain('\nHow many raiders come, how soon, and which great beasts.\n');
    expect(lines.join('\n')).not.toMatch(/Wildlife|Gloam/);
  });

  it('herds that only pass are apart, with their seasons', () => {
    expect(from(screenOf({ peril: 1, biome: 'cold_steppe' }).regionLines(90)).join('\n')).toContain('\nPassing herds       saiga, in spring and autumn\n');
    expect(from(screenOf({ peril: 1, biome: 'temperate_hills' }).regionLines(90)).join('\n')).not.toContain('Passing herds');
  });

  it('a quiet region says nobody comes in arms, and not where the goblins would', () => {
    for (const over of [{ peril: 0 }, { peril: 2, traits: ['serene_vale'] }]) {
      const text = screenOf(over).regionLines(200).join('\n');
      expect(text).toContain('A quiet region: none of its dangers comes in arms.');
      expect(text).toContain('A quiet region. No goblin raid, ambush, siege or great beast comes here, however rich the hall. A thief may.');
      expect(text).not.toMatch(/Goblins|Great beasts/);
    }
  });

  it('a beast with no words of its own is told by what it does; its picture stands before it', () => {
    expect(beastAimText({ has: (k: string) => k.startsWith('ui.threats'), get: () => 'It eats bells. It is loud.' } as never, registry, 'hill_giant')).toBe('eats bells');
    const screen = screenOf({ peril: 2, biome: 'temperate_hills' });
    const s = surface(180, 60);
    s.mode = 'graphics';
    screen.draw(s);
    expect(s.marks.some((m) => m.kind === 'icon' && m.sprite === 'creature:hill_giant')).toBe(true);
  });
});
