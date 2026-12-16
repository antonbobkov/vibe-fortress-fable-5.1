/**
 * T-1255 (play-test 16, finding 3): with about 35 orders the Orders panel showed five at a time at
 * 1920 × 1080 in graphics mode: each order was a card three rows tall (its words, then its inputs'
 * pictures), the selected order's lines and the six standing orders took the panel's lower half,
 * and `PageDown` did nothing. Now each order is a card one row tall, its output's picture before its
 * words; the standing orders fold to their rule's line until it is clicked; and `PageUp` `PageDown`
 * move the selection by the orders in view less one, in both modes (`panels.md` § Orders).
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { MemoryStorage } from '@platform/storage';
import type { Rect } from '@render/cellbuffer';
import { STANDING_ORDERS } from '@systems/jobs/constants';
import type { UiMark } from '@ui/ui-marks';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press, registry } from '../ui-fixture';

const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

/** The played fortress with 35 orders over its workshops, in `display` at 1920 × 1080. */
async function fortress(seed: string, display: 'graphics' | 'glyphs' = 'graphics'): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed, registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1920, height: 1080, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false, graphicsZoom: 2 });
  g.startDisplay(display);
  const f = g.fortress;
  let placed = 0;
  for (let round = 0; round < 12 && placed < 35; round += 1) {
    for (const shop of g.host.readers.entities.with(C.Workshop)) {
      const recipe = f.orders.workshopRecipes(f.ctx, shop as EntityId)[round];
      if (recipe === undefined || placed >= 35) continue;
      g.host.submit({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: recipe.id, mode: 'once', remaining: 3, threshold: 0, priority: 5, materialFilter: null } });
      placed += 1;
    }
  }
  g.host.step(1);
  expect(f.orders.rows(f.ctx).length).toBeGreaterThanOrEqual(35);
  g.render();
  g.handleKey(press('o'));
  g.render();
  g.render();
  expect(g.ui.panel).toBe('orders');
  return g;
}

/** The rows of the sidebar that show an order (its count leads its words: `×3 Barrel · queued`). */
function orderRows(g: Game): number[] {
  const side = g.compositor.layout.sidebar as Rect;
  const lines = g.uiSurface?.lines() ?? [];
  const out: number[] = [];
  for (let row = side.row; row < side.row + side.rows; row += 1) if (/^\W{0,3}\s*[x×≥]\d+ /u.test((lines[row] ?? '').slice(side.col + 1))) out.push(row);
  return out;
}

/** The selected order's highlight in the sidebar. */
function highlight(g: Game): Rect | undefined {
  const side = g.compositor.layout.sidebar as Rect;
  return g.uiSurface?.marks.find((m): m is Extract<UiMark, { kind: 'row' }> => m.kind === 'row' && m.selected && m.rect.col >= side.col)?.rect;
}

describe('T-1255 the Orders panel shows many orders at once in a big fortress', () => {
  it('graphics mode at 1920 × 1080 with 35 orders: at least 12 in view, each one row tall', async () => {
    const g = await fortress('t1255-many');
    const rows = orderRows(g);
    // Before T-1255 a card was three rows and five or six orders were in view.
    expect(rows.length).toBeGreaterThanOrEqual(12);
    const cards = (g.uiSurface?.marks ?? []).filter((m) => m.kind === 'card' && m.rect.col >= (g.compositor.layout.sidebar as Rect).col);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((m) => m.rect.rows === 1)).toBe(true);
    expect(highlight(g)?.rows).toBe(1);
    // Each order's output picture in its first cell, one cell square.
    const icons = (g.uiSurface?.marks ?? []).filter((m): m is Extract<UiMark, { kind: 'icon' }> => m.kind === 'icon' && rows.includes(m.rect.row));
    expect(icons.length).toBeGreaterThanOrEqual(rows.length);
    expect(icons.every((m) => m.rect.cols === 1 && m.rect.rows === 1)).toBe(true);
    // An order whose row is cut (`»`), once selected, shows its whole row wrapped under itself.
    const lines = g.uiSurface?.lines() ?? [];
    const cut = rows.findIndex((r) => (lines[r] ?? '').trimEnd().endsWith('»') || (lines[r] ?? '').includes('»│'));
    expect(cut).toBeGreaterThan(0);
    for (let k = 0; k < cut; k += 1) g.handleKey(press('↓'));
    g.render();
    const lit = highlight(g);
    expect(lit?.rows).toBeGreaterThanOrEqual(2);
    const whole = (g.uiSurface?.lines() ?? []).slice(lit?.row ?? 0, (lit?.row ?? 0) + (lit?.rows ?? 0)).join('');
    expect(whole).not.toContain('»');
  });

  it('PageDown and PageUp move the selection by the orders in view less one, and the list scrolls with it', async () => {
    const g = await fortress('t1255-page');
    const f = g.fortress;
    const inView = orderRows(g).length;
    expect(f.orders.list.selected).toBe(0);
    g.handleKey(press('PageDown'));
    g.render();
    // Before T-1255 `PageDown` did nothing.
    expect(f.orders.list.selected).toBe(inView - 1);
    const side = g.compositor.layout.sidebar as Rect;
    const lit = highlight(g);
    expect(lit).toBeDefined();
    expect(lit?.row).toBeGreaterThanOrEqual(side.row);
    expect((lit?.row ?? 0) + (lit?.rows ?? 0)).toBeLessThanOrEqual(side.row + side.rows);
    for (let k = 0; k < 10; k += 1) g.handleKey(press('PageDown'));
    g.render();
    expect(f.orders.list.selected).toBe(f.orders.rows(f.ctx).length - 1);
    expect(orderRows(g)).toContain(highlight(g)?.row);
    // The page is the orders the last frame showed (the selected order's whole row wraps, so it varies).
    const page = f.orders.shown - 1;
    g.handleKey(press('PageUp'));
    g.render();
    expect(f.orders.list.selected).toBe(f.orders.rows(f.ctx).length - 1 - page);
  });

  it('graphics mode folds the standing orders to their rule\'s line; a click shows the six switches and folds them again', async () => {
    const g = await fortress('t1255-standing');
    const text = (): string => (g.uiSurface?.lines() ?? []).join('\n');
    expect(text()).toContain('Standing orders: all on');
    expect(text()).not.toContain('Collect Products');
    const before = orderRows(g).length;
    const line = (g.uiSurface?.lines() ?? []).findIndex((l) => l.includes('Standing orders: all on'));
    const side = g.compositor.layout.sidebar as Rect;
    g.uiSurface?.hitAt(side.col + 4, line)?.action();
    g.render();
    expect(text()).toContain('Collect Products');
    expect(orderRows(g).length).toBeLessThan(before);
    // A switch turns its order off, and the folded line counts it.
    const butcher = (g.uiSurface?.lines() ?? []).findIndex((l) => l.includes('] Butcher'));
    expect(butcher).toBeGreaterThan(0);
    g.uiSurface?.hitAt(side.col + 2, butcher)?.action();
    g.host.step(1);
    g.render();
    const shown = (g.uiSurface?.lines() ?? []).findIndex((l) => l.includes('Standing orders ▼'));
    g.uiSurface?.hitAt(side.col + 4, shown)?.action();
    g.render();
    expect(text()).toContain('Standing orders: 1 off');
    expect(STANDING_ORDERS).toHaveLength(6);
  });

  it('glyph mode keeps its rows and the standing orders shown; PageDown moves there too', async () => {
    const g = await fortress('t1255-glyphs', 'glyphs');
    const t = (g.uiSurface?.lines() ?? []).join('\n');
    expect(t).toContain('Collect Products');
    expect(t).toContain('Standing orders');
    expect(t).not.toContain('Standing orders: all on');
    g.handleKey(press('PageDown'));
    g.render();
    expect(g.fortress.orders.list.selected).toBeGreaterThan(1);
  });
});
