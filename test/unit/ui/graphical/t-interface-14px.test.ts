/**
 * The interface at 14 px (owner, 2026-12-17/19; docs/archive/tasks/T-1386-interface-size-14px.md): graphics
 * mode's `Auto` takes `GRAPHICS_FINE_ZOOM` at 1920 × 1080 (23 § Canvas and cells), letters in a 14 px
 * cell cover it (23 § Atlas), the minimap keeps its size (24 § The minimap and the level gauge), a
 * stored Interface size of 1.5 reads as Auto once (24 § Accessibility and comfort), and the front
 * screens show the whole standard world a region a cell (menus-and-world.md).
 */
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import { ATLAS_FONT_DESIGN_PX } from '@render/constants';
import { computeViewport } from '@render/cellbuffer';
import { layoutSheet, stretchedLetters, type GlyphMask } from '@render/atlas';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { WorldMapCompositor } from '@render/world-map';
import { generate } from '@systems/worldgen';
import { WorldGenScreen } from '@ui/screens/world_gen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { minimapCols } from '@ui/graphical/minimap';
import { GUI_MINIMAP_COLS } from '@ui/constants';
import { readSettings } from '@ui/settings';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { keymap, palette, registry as fixtureRegistry, strings, surface } from '../ui-fixture';

const registry = loadContent();

function game(width: number, height: number): Game {
  const g = new Game({ canvas: new MockCanvas(), seed: 't-14px', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width, height, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.startDisplay('graphics');
  return g;
}

describe('the interface at 14 px', () => {
  it('Auto at 1920 × 1080 is 14 px cells, at 125% Windows scale too; a window too small for it steps to 12 px', () => {
    expect(game(1920, 1080).atlas.cellPx).toBe(14);
    const scaled = new Game({ canvas: new MockCanvas(), seed: 't-14px', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1.25, width: 1536, height: 740 });
    scaled.startDisplay('graphics');
    expect(scaled.atlas.cellPx).toBe(14);
    expect(computeViewport(1000, 600, 0.875, true).zoom).toBe(0.75);
    expect(computeViewport(1920, 1080, 0.875, true)).toEqual({ zoom: 0.875, cellPx: 14, cols: 137, rows: 77, cssScale: 1 });
  });

  it('a letter in a 14 px cell covers the cell but a pixel above and below; 12 and 16 px cells keep whole scales', () => {
    expect([12, 14, 16, 24, 32].map(stretchedLetters)).toEqual([false, true, false, false, false]);
    // A design glyph of every pixel on, drawn as a letter: at 14 px it reaches x 0..13 and y 1..12.
    const full: GlyphMask = new Uint8Array(ATLAS_FONT_DESIGN_PX * ATLAS_FONT_DESIGN_PX).fill(1);
    const inked = (cell: number): { xs: number[]; ys: number[] } => {
      const px = layoutSheet([full], ['A'], cell, 0xffffff);
      const xs: number[] = [];
      const ys: number[] = [];
      for (let y = 0; y < cell; y += 1) {
        for (let x = 0; x < cell; x += 1) {
          if ((px[(y * cell + x) * 4 + 3] as number) > 0) { xs.push(x); ys.push(y); }
        }
      }
      return { xs, ys };
    };
    const at14 = inked(14);
    expect([Math.min(...at14.xs), Math.max(...at14.xs), Math.min(...at14.ys), Math.max(...at14.ys)]).toEqual([0, 13, 1, 12]);
    // 12 px keeps the 8 px letter in the cell's middle.
    const at12 = inked(12);
    expect([Math.min(...at12.xs), Math.max(...at12.xs)]).toEqual([2, 9]);
  });

  it('the minimap keeps its size below Interface size 1 as above it', () => {
    expect(minimapCols(1)).toBe(GUI_MINIMAP_COLS);
    expect(minimapCols(0.875)).toBe(14);
    expect(minimapCols(1.5)).toBe(8);
  });

  it('a stored Interface size of 1.5 reads as Auto once; set again after the reset, it stays', () => {
    expect(readSettings({ zoom: 1.5 }).zoom).toBe('auto');
    expect(readSettings({ zoom: 1.5 }).interfaceSizeReset).toBe(true);
    expect(readSettings({ zoom: 1.5, interfaceSizeReset: true }).zoom).toBe(1.5);
    expect(readSettings({ zoom: 2 }).zoom).toBe(2);
    expect(readSettings({ zoom: 0.875 }).zoom).toBe(0.875);
    expect(readSettings({}).interfaceSizeReset).toBe(true);
  });

  it('a saved 1.5 opens at 14 px; Settings offers 0.875', async () => {
    const storage = new MemoryStorage();
    // As stored before the reset: no interfaceSizeReset field.
    const { interfaceSizeReset: _, ...old } = { ...readSettings({}), zoom: 1.5 };
    await storage.put('settings', 'settings', { preferences: old, keymapOverrides: [] });
    const g = new Game({ canvas: new MockCanvas(), seed: 't-14px', registry, createCanvas: mockCanvasFactory(),
      devicePixelRatio: 1, width: 1920, height: 1080, settingsStore: new SettingsStore(storage) });
    g.startDisplay('graphics');
    await g.loadSettings();
    g.render();
    expect(g.atlas.cellPx).toBe(14);
    g.changeSettings({ zoom: 0.875 });
    expect(g.atlas.cellPx).toBe(14);
  });
});

describe('the front screens at 137 × 77 cells', () => {
  const compositor = new WorldMapCompositor(fixtureRegistry, palette);
  const world = generate('t-14px', WORLD_SIZE_STANDARD, fixtureRegistry);

  it("New world's preview is the standard world a region a cell", () => {
    const screen = new WorldGenScreen({ randomSeed: () => 't-14px', generate: () => world, back: () => {}, continueTo: () => {} }, keymap, strings, compositor);
    screen.seed.value = 't-14px';
    screen.generate();
    const s = surface(137, 77);
    screen.draw(s);
    const lines = s.lines();
    expect(lines.some((l) => l.includes(`┌${'─'.repeat(64)}┐`))).toBe(true);
  });

  it('the world map shows the whole standard world', () => {
    const screen = new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, compositor, fixtureRegistry);
    const s = surface(137, 77);
    screen.draw(s);
    const rule = (s.lines()[0] as string).indexOf('│');
    expect(rule).toBe(64);
  });
});
