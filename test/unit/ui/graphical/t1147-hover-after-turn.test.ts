/**
 * T-1147: the graphical map's hover (its outline and status row 3) is the tile under the pointer
 * now. A turn, a zoom or a level change under a still pointer moves it to the tile the pointer is
 * on after the move, without waiting for the pointer to move; and a pointer on the camera bar, the
 * gauge or the minimap has no map hover: no outline, and row 3 is the map cursor's tile, as with
 * the pointer off the map (24 § Fortress screen layout, § The minimap and the level gauge).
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
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { tileContents } from '@ui/panels/look';
import { press, strings } from '../ui-fixture';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

async function hallsGraphics(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1147', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false, graphicsZoom: 2 });
  g.render();
  g.handleKey(press('F6'));
  g.render();
  expect(g.display).toBe('graphics');
  g.centerOn(24, 20, g.ui.z, true);
  g.render();
  return g;
}

function at(x: number, y: number, button = 0): PointerAction {
  return { x, y, button, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

/** The status bar's last row, the hover line, as drawn. */
function row3(g: Game): string {
  const rows = g.textRows();
  return rows[rows.length - 1]?.trim() ?? '';
}

describe('T-1147 the hover follows the camera and hides under the boxes over the map', () => {
  it('with the pointer still, a turn, a zoom and a level change move the hover to the tile now under it', async () => {
    const g = await hallsGraphics();
    const px = { x: 420, y: 300 };
    g.pointerMove(at(px.x, px.y));
    g.render();
    const before = g.fortress.hoverPoint();
    expect(before).toEqual(g.mapView.tileAt(px.x, px.y));

    g.handleKey(press('→', { ctrl: true }));
    g.render();
    const turned = g.mapView.tileAt(px.x, px.y);
    expect(turned).not.toBeNull();
    expect(turned).not.toEqual(before);
    // Before the fix the hover kept the tile from before the turn until the pointer moved.
    expect(g.fortress.hoverPoint()).toEqual(turned);

    g.handleKey(press('↑', { ctrl: true }));
    g.render();
    expect(g.fortress.hoverPoint()).toEqual(g.mapView.tileAt(px.x, px.y));

    g.handleKey(press('<'));
    g.render();
    expect(g.fortress.hoverPoint()).toEqual(g.mapView.tileAt(px.x, px.y));
  }, 120_000);

  it('a click on the camera bar\'s turn button leaves no hover on the map: no outline, and row 3 is the cursor\'s tile', async () => {
    const g = await hallsGraphics();
    const bar = g.fortress.minimap.layout()?.camera;
    if (bar === undefined || bar === null) throw new Error('no camera bar');
    const cell = g.atlas.cellPx;
    const on = { x: (bar.turnRight.col + bar.turnRight.cols / 2) * cell, y: (bar.turnRight.row + bar.turnRight.rows / 2) * cell };
    // The map tile hidden under the button.
    expect(g.mapView.tileAt(on.x, on.y)).not.toBeNull();
    g.pointerMove(at(on.x, on.y));
    g.render();
    expect(g.fortress.hoverPoint()).toBeNull();
    expect(row3(g)).toBe('');

    // The click turns the view; the pointer is still on the button, so still no hover (the outline is `hoverPoint()`'s).
    const turn = g.isoViewState()?.turn;
    g.pointerDown(at(on.x, on.y));
    g.pointerUp(at(on.x, on.y));
    g.render();
    expect(g.isoViewState()?.turn).not.toBe(turn);
    expect(g.fortress.hoverPoint()).toBeNull();
    expect(row3(g)).toBe('');

    // With the look cursor shown, row 3 describes the cursor's tile, as with the pointer off the map.
    g.pointerMove(at(420, 300));
    g.handleKey(press('k'));
    g.render();
    const cursor = g.ui.cursor;
    if (cursor === null) throw new Error('no cursor');
    const map = g.host.readers.map;
    const line = tileContents(g.host.readers, registry, strings, map.index(cursor.x, cursor.y, g.ui.z));
    g.pointerMove(at(on.x, on.y));
    g.render();
    expect(g.fortress.hoverPoint()).toBeNull();
    expect(g.ui.cursor).toEqual(cursor);
    expect(g.fortress.hoverLine()).toBe(line);
  }, 120_000);

  it('the gauge and the minimap have no map hover either; the map beside them does', async () => {
    const g = await hallsGraphics();
    const l = g.fortress.minimap.layout();
    if (l === null) throw new Error('no minimap');
    const cell = g.atlas.cellPx;
    for (const r of [l.picture, l.track, l.box, l.gauge]) {
      g.pointerMove(at((r.col + r.cols / 2) * cell, (r.row + r.rows / 2) * cell));
      g.render();
      expect(g.fortress.hoverPoint()).toBeNull();
    }
    const left = { x: (l.gauge.col - 2) * cell, y: (l.gauge.row + 2) * cell };
    g.pointerMove(at(left.x, left.y));
    g.render();
    expect(g.fortress.hoverPoint()).toEqual(g.mapView.tileAt(left.x, left.y));
  }, 120_000);
});
