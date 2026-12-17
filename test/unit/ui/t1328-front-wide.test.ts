/**
 * T-1328: on a large screen New world and the world map use the room (menus-and-world.md § World
 * generation, § World map). New world's preview is a square as tall as the screen leaves, the setup
 * column on its right; the world map is as wide as the world, the region panel taking the rest; the
 * seed's keys no longer repeat Generate's. At 80 columns both keep their old layout.
 */

import { describe, expect, it } from 'vitest';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { WorldMapCompositor } from '@render/world-map';
import { generate } from '@systems/worldgen';
import { WorldGenScreen } from '@ui/screens/world_gen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, registry, strings, surface } from './ui-fixture';

const compositor = new WorldMapCompositor(registry, palette);
const world = generate('t1328', WORLD_SIZE_STANDARD, registry);

function newWorld(): WorldGenScreen {
  const screen = new WorldGenScreen(
    { randomSeed: () => 't1328', generate: () => world, back: () => {}, continueTo: () => {} },
    keymap,
    strings,
    compositor,
  );
  screen.seed.value = 't1328';
  return screen;
}

/** The (col, row) of the first cell of `text` on a surface's lines, or null. */
function find(lines: readonly string[], text: string): { col: number; row: number } | null {
  for (let row = 0; row < lines.length; row += 1) {
    const col = (lines[row] as string).indexOf(text);
    if (col >= 0) return { col, row };
  }
  return null;
}

describe('T-1328 New world on a large screen', () => {
  it('draws the preview as a square as tall as the screen leaves, the setup on its right', () => {
    const screen = newWorld();
    screen.generate();
    const s = surface(120, 67);
    screen.draw(s);
    const lines = s.lines();
    // The box: 62 regions square (the screen's width less the setup's column), from the screen's
    // second column, centred down the screen.
    expect(find(lines, `┌${'─'.repeat(62)}┐`)).toEqual({ col: 1, row: 1 });
    expect(find(lines, `└${'─'.repeat(62)}┘`)).toEqual({ col: 1, row: 64 });
    expect(find(lines, strings.get('ui.worldgen.title'))).toEqual({ col: 68, row: 2 });
    expect(find(lines, 'Continue to the map')?.col).toBeGreaterThan(68);
    expect(find(lines, 'Land ')?.col).toBe(68);
  });

  it("keeps the 80-column layout below the large screen's size", () => {
    const screen = newWorld();
    screen.generate();
    const s = surface(80, 25);
    screen.draw(s);
    const lines = s.lines();
    expect(find(lines, `┌${'─'.repeat(42)}┐`)).toEqual({ col: 1, row: 4 });
    expect(find(lines, strings.get('ui.worldgen.title'))).toEqual({ col: 1, row: 0 });
  });

  it("says Generate once: the seed's keys are [Enter] done alone", () => {
    const screen = newWorld();
    for (const [cols, rows] of [[120, 67], [80, 25]] as const) {
      const s = surface(cols, rows);
      screen.draw(s);
      const text = s.lines().join('\n');
      expect(text.split(strings.get('ui.worldgen.generate')).length - 1).toBe(1);
      expect(text).toContain(strings.get('ui.worldgen.seed_hint'));
    }
  });
});

describe('T-1328 the world map on a large screen', () => {
  function rule(cols: number, rows: number): number {
    const screen = new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, compositor, registry);
    const s = surface(cols, rows);
    screen.draw(s);
    // The rule between the map and the panel: the first column of `│` down every row.
    const lines = s.lines();
    for (let col = 0; col < cols; col += 1) {
      if (lines.every((l) => l[col] === '│')) return col;
    }
    return -1;
  }

  it('draws the map as wide as the world and gives the panel the rest', () => {
    expect(rule(120, 67)).toBe(WORLD_SIZE_STANDARD);
  });

  it('keeps the panel its own width below the large screen', () => {
    expect(rule(96, 32)).toBe(96 - 36 - 1);
  });
});
