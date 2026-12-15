/**
 * T-1209: in glyph mode the stock bar (24 § Fortress screen layout) covers the map view's top row, so
 * the glyph camera may stand one row north of the map (23 § Viewport and camera): with the view at
 * the map's north edge the world's row 0 lies just under the bar, where the pointer and the keyboard
 * cursor reach it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction } from '@platform/input';
import { clampCam, followBox } from '@render/map-view-glyph';
import { stockBarRect } from '@ui/stock-bar';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

async function halls(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1209', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false });
  g.render();
  return g;
}

function at(g: Game, col: number, row: number): PointerAction {
  const c = g.cellCenter(col, row);
  return { x: c.x, y: c.y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

describe('T-1209 the map\'s north row under the stock bar (glyph mode)', () => {
  it('the clamp lets the camera stand the bar\'s rows north of the map, and no further', () => {
    expect(clampCam(-5, 40, 200)).toBe(0);
    expect(clampCam(-5, 40, 200, 1)).toBe(-1);
    expect(clampCam(500, 40, 200, 1)).toBe(160);
    // A map shorter than the view: its first row under the bar, the rest of the view below it the void.
    expect(clampCam(0, 40, 30, 1)).toBe(-1);
    expect(followBox(0, 20, 40, 200, 1)).toBe(-1);
  });

  it('panned to the north edge, the world\'s row 0 is the row under the bar, and the pointer there is on it', async () => {
    const g = await halls();
    const map = g.compositor.layout.map;
    const bar = stockBarRect(map);
    expect(bar?.row).toBe(map.row);
    for (let k = 0; k < 20; k += 1) g.handleKey(press('↑', { shift: true }));
    g.render();
    expect(g.ui.camY).toBe(-1);
    // The bar still reads its counts on the top row; the row under it is the map's row 0.
    expect((g.textRows()[map.row] ?? '').slice(map.col, map.col + 6)).toBe(' Food ');
    const col = map.col + 10;
    g.pointerMove(at(g, col, map.row + 1));
    g.render();
    expect(g.fortress.hoverPoint()).toEqual({ x: g.ui.camX + col - map.col, y: 0, z: g.ui.z });
    // The bar's own row is off the map, as before.
    g.pointerMove(at(g, col, map.row));
    g.render();
    expect(g.fortress.hoverPoint()).toBeNull();
    // A right click on row 0 looks at it.
    const x = g.ui.camX + col - map.col;
    const right = { ...at(g, col, map.row + 1), button: 2 };
    g.pointerDown(right);
    g.pointerUp(right);
    g.render();
    expect(g.ui.panel).toBe('look');
    expect(g.ui.cursor).toEqual({ x, y: 0 });
    expect(g.ui.camY).toBe(-1);
  });

  it('the keyboard cursor reaches row 0 and is drawn under the bar, not hidden by it', async () => {
    const g = await halls();
    const map = g.compositor.layout.map;
    g.handleKey(press('d'));
    g.render();
    expect(g.ui.cursor).not.toBeNull();
    for (let k = 0; k < 20; k += 1) g.handleKey(press('↑', { shift: true }));
    g.render();
    expect(g.ui.cursor?.y).toBe(0);
    expect(g.ui.camY).toBe(-1);
    const drawn = g.compositor.cursorAt;
    expect(drawn).not.toBeNull();
    expect(drawn?.row).toBe(map.row + 1);
    expect(g.mapView.screenOf({ x: g.ui.cursor?.x ?? 0, y: 0, z: g.ui.z })).not.toBeNull();
  });
});
