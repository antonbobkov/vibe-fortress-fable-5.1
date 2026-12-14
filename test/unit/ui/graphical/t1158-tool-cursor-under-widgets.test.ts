/**
 * T-1158: with a tool armed on the graphical map, a pointer on a box drawn over the map (the camera
 * bar, the gauge, the minimap) moves neither the map cursor (nor so a building's ghost) nor a
 * drag's end: they stay where the pointer left the map, as when it leaves the map view. The boxes
 * tested are those of the map rect as it is now, laid out again when a panel has opened or closed
 * since the last draw (24 § The minimap and the level gauge).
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
import type { Rect } from '@render/cellbuffer';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press } from '../ui-fixture';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

async function hallsGraphics(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1158', registry, createCanvas: mockCanvasFactory(),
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

/** The canvas px of a rect's middle cell. */
function mid(g: Game, r: Rect): { x: number; y: number } {
  const cell = g.atlas.cellPx;
  return { x: (r.col + Math.floor(r.cols / 2) + 0.5) * cell, y: (r.row + Math.floor(r.rows / 2) + 0.5) * cell };
}

/**
 * The dig tool armed (its panel open) and drawn, with the boxes laid out beside the panel. The view
 * centred where it was: at this zoom the map view beside the panel is narrower than the cursor's
 * margins, so the key's panel moves the view a step to keep the cursor in (T-1206).
 */
function digArmed(g: Game): void {
  const c = g.mapView.centre();
  g.handleKey(press('d'));
  g.render();
  expect(g.fortress.tool.active).toBe(true);
  g.centerOn(c.x, c.y, c.z, true);
  g.render();
}

/** `Esc` until the panel is closed (the tool first, then the panel). */
function closePanel(g: Game): void {
  for (let k = 0; k < 4 && g.ui.panel !== null; k += 1) g.handleKey(press('Esc'));
}

describe('T-1158 the tool cursor and a drag stay off the boxes over the graphical map', () => {
  it('with the dig tool armed, the pointer moved from the map onto a camera-bar button leaves the cursor on the last map tile', async () => {
    const g = await hallsGraphics();
    digArmed(g);
    const bar = g.fortress.minimap.layout()?.camera;
    if (bar === undefined || bar === null) throw new Error('no camera bar');
    g.pointerMove(at(420, 300));
    const cursor = g.ui.cursor;
    expect(cursor).not.toBeNull();
    expect(cursor).toEqual((({ x, y }) => ({ x, y }))(g.mapView.tileAt(420, 300) ?? { x: -1, y: -1 }));
    for (const r of [bar.turnRight, bar.box]) {
      const on = mid(g, r);
      // A map tile lies hidden under the button: before the fix the cursor went to it.
      expect(g.mapView.tileAt(on.x, on.y)).not.toBeNull();
      g.pointerMove(at(on.x, on.y));
      expect(g.ui.cursor).toEqual(cursor);
      g.render();
      expect(g.ui.cursor).toEqual(cursor);
    }
  }, 120_000);

  it('a drag from the map onto the minimap and back keeps a map tile as its end, and released on the minimap ends where it left the map', async () => {
    const g = await hallsGraphics();
    digArmed(g);
    const l = g.fortress.minimap.layout();
    if (l === null) throw new Error('no minimap');
    const map = g.mapView;
    const a = { x: 300, y: 260 };
    const b = { x: 380, y: 320 };
    const c = { x: 360, y: 300 };
    const onMini = mid(g, l.picture);
    const hidden = map.tileAt(onMini.x, onMini.y);
    expect(hidden).not.toBeNull();
    const tileB = map.tileAt(b.x, b.y);
    const tileC = map.tileAt(c.x, c.y);
    if (tileB === null || tileC === null) throw new Error('off the map');
    g.pointerDown(at(a.x, a.y));
    g.pointerMove(at(b.x, b.y));
    expect(g.fortress.tool.end).toEqual(tileB);
    g.pointerMove(at(onMini.x, onMini.y));
    // Before the fix the drag's end was the tile hidden under the minimap.
    expect(g.fortress.tool.end).toEqual(tileB);
    g.render();
    g.pointerMove(at(c.x, c.y));
    expect(g.fortress.tool.end).toEqual(tileC);
    g.pointerMove(at(onMini.x, onMini.y));
    expect(g.fortress.tool.end).toEqual(tileC);
    // Let go over the minimap: the box designated runs from the press to C, not under the minimap.
    const anchor = g.fortress.tool.anchor;
    if (anchor === null) throw new Error('no anchor');
    g.pointerUp(at(onMini.x, onMini.y));
    expect(g.fortress.tool.anchor).toBeNull();
    const designated = (t: { x: number; y: number; z: number }): boolean => {
      const m = g.host.readers.map;
      return m.designationAt(m.index(t.x, t.y, t.z)) !== 0;
    };
    expect(hidden !== null && designated({ x: hidden.x, y: hidden.y, z: anchor.z })).toBe(false);
  }, 120_000);

  it('right after a panel opens or closes (no draw between), the boxes are where the next draw puts them', async () => {
    const g = await hallsGraphics();
    // Where the boxes sit beside the panel, and where they sit with no panel.
    digArmed(g);
    const beside = g.fortress.minimap.layout();
    closePanel(g);
    g.render();
    expect(g.ui.panel).toBeNull();
    const alone = g.fortress.minimap.layout();
    if (beside === null || alone === null) throw new Error('no minimap');
    expect(beside.box.col).toBeLessThan(alone.box.col);

    // Closed: a pointer move onto a cell the boxes covered beside the panel, before any draw, is a map move.
    const was = mid(g, beside.picture);
    expect(g.mapView.tileAt(was.x, was.y)).not.toBeNull();
    digArmed(g);
    closePanel(g);
    expect(g.ui.panel).toBeNull();
    g.pointerMove(at(was.x, was.y));
    // Before the fix the stale boxes beside the panel hid the map here until the next draw.
    expect(g.fortress.hoverPoint()).toEqual(g.mapView.tileAt(was.x, was.y));
    g.render();

    // Opened: the boxes move beside the panel at once, so a pointer there moves no cursor.
    g.pointerMove(at(420, 300));
    g.handleKey(press('d'));
    expect(g.fortress.tool.active).toBe(true);
    g.pointerMove(at(420, 300));
    const cursor = g.ui.cursor;
    expect(cursor).not.toBeNull();
    g.pointerMove(at(was.x, was.y));
    expect(g.fortress.hoverPoint()).toBeNull();
    expect(g.ui.cursor).toEqual(cursor);
  }, 120_000);
});
