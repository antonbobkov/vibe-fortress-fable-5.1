/**
 * T-1193: the stock bar across the top of the map view (24 § Fortress screen layout): food, drink,
 * wood, stone, metal bars, cloth and ammunition as counts, each after its word (glyph mode) or its
 * picture and word (graphics mode); a pointer on it is off the map, and a click on it opens Stocks.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction } from '@platform/input';
import type { ItemsReader } from '@systems/items';
import { HUD_STOCKS } from '@ui/constants';
import { stockEntries } from '@ui/stock-bar';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press, strings } from './ui-fixture';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

async function halls(width = 1920, height = 1080): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1193', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width, height, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false });
  g.render();
  return g;
}

function click(g: Game, col: number, row: number, button = 0): PointerAction {
  const c = g.cellCenter(col, row);
  return { x: c.x, y: c.y, button, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

describe('T-1193 the stock bar', () => {
  it('counts the key stocks as the items reader does: edible and drinkable units, and the units under each category', async () => {
    const g = await halls();
    const items = g.host.readers.of<ItemsReader>('13');
    const entries = stockEntries(g.host.readers, g.registry, strings);
    expect(entries.map((e) => e.key)).toEqual(['food', 'drink', 'wood', 'stone', 'bars', 'cloth', 'ammo']);
    expect(entries.map((e) => e.word)).toEqual(['Food', 'Drink', 'Wood', 'Stone', 'Metal', 'Cloth', 'Ammo']);
    const expected = HUD_STOCKS.map((entry) => items.countMatching(entry.edible === true ? { edible: true } : entry.drinkable === true ? { drinkable: true } : { category: entry.category as string })
      - (entry.except === undefined ? 0 : items.countMatching({ category: entry.except })));
    expect(entries.map((e) => e.n)).toEqual(expected);
    // played-halls is a stocked fortress: food, drink, wood and stone in the hundreds.
    for (const k of [0, 1, 2, 3]) expect(entries[k]?.n ?? 0).toBeGreaterThan(50);
  });

  it('glyph mode: the map view\'s top row reads each word and count, and the Stocks key at its right end', async () => {
    const g = await halls();
    const entries = stockEntries(g.host.readers, g.registry, strings);
    const top = g.textRows()[0] ?? '';
    const map = g.compositor.layout.map;
    const bar = top.slice(map.col, map.col + map.cols);
    expect(bar.trimEnd()).toBe(` ${entries.map((e) => `${e.word} ${e.n}`).join('  ')}`.padEnd(map.cols - 4) + '[s]');
  });

  it('a click on the bar opens Stocks, and a pointer on it has no map hover', async () => {
    const g = await halls();
    expect(g.ui.panel).toBeNull();
    g.pointerMove(click(g, 30, 0));
    g.render();
    expect(g.fortress.hoverPoint()).toBeNull();
    g.pointerMove(click(g, 30, 1));
    g.render();
    expect(g.fortress.hoverPoint()).not.toBeNull();
    g.pointerDown(click(g, 30, 0));
    g.pointerUp(click(g, 30, 0));
    g.render();
    expect(g.ui.panel).toBe('stocks');
  });

  it('graphics mode, Interface size 1 and 1.5: every entry after its picture, the words while they fit, the pictures and counts alone in a narrow view', async () => {
    for (const zoom of [1, 1.5]) {
      const g = await halls();
      g.handleKey(press('F6'));
      g.changeSettings({ zoom });
      g.render();
      expect(g.display).toBe('graphics');
      const entries = stockEntries(g.host.readers, g.registry, strings);
      const top = (g.uiSurface?.lines()[0] ?? '');
      for (const e of entries) expect(top, `size ${zoom}`).toContain(`${e.word} ${e.n}`);
      // Each entry's picture is an icon mark on the bar's row.
      const pictures = (): string[] => (g.uiSurface?.marks ?? []).flatMap((m) => (m.kind === 'icon' && m.rect.row === 0 && m.sprite.startsWith('item-cat:') ? [m.sprite] : []));
      expect(pictures(), `size ${zoom}`).toEqual(['item-cat:food', 'item-cat:drink', 'item-cat:wood', 'item-cat:stone', 'item-cat:bar', 'item-cat:textile', 'item-cat:ammo']);
      // A panel open leaves 44 columns at 1.5: the words go, the pictures and the counts stay.
      g.handleKey(press('s'));
      g.render();
      const narrow = g.uiSurface?.lines()[0] ?? '';
      const map = g.compositor.layout.map;
      if (map.cols < 60) {
        for (const e of entries) expect(narrow).not.toContain(e.word);
        expect(pictures().length).toBe(entries.length);
      }
    }
  });
});
