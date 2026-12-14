/**
 * T-1130: a click on the map that opens a panel keeps the clicked thing in view (24 § Panels). The
 * sidebar takes the map view's right columns, so a click on the right of the map opened Look or a
 * workshop's panel over the thing clicked; now a clicked tile the panel would cover, or leave within
 * `PANEL_REVEAL_MARGIN` tiles of its edge, moves sideways to the middle of the map view, once, at the
 * open. Since T-1204 the view keeps its centre as the panel opens, so a tile clicked at the view's
 * far left would leave it on the left and comes to the middle too; a click in the middle, and a panel
 * opened by a key, move the view only by the panel's half-width shift (a key, since T-1206, then as far
 * as keeps the map cursor `CURSOR_SCROLL_MARGIN` tiles inside the view). Both display modes.
 *
 * T-1135: `Ctrl` + wheel and `Ctrl+↑↓` with the pointer on the minimap or the camera bar zoom about
 * the view's centre, as off the map (23 § Graphical mode › Camera); on the map they still keep the
 * ground under the pointer.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import type { BuildingsReader } from '@systems/buildings';
import { C } from '@core/components';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction, WheelAction } from '@platform/input';
import type { TilePoint } from '@render/map-view';
import { CURSOR_SCROLL_MARGIN, PANEL_REVEAL_MARGIN } from '@ui/constants';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press } from '../ui-fixture';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

async function hallsGame(display: 'glyphs' | 'graphics'): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1130', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false, graphicsZoom: 2 });
  g.render();
  if (display === 'graphics') {
    g.handleKey(press('F6'));
    g.render();
  }
  expect(g.display).toBe(display);
  return g;
}

function click(x: number, y: number, button = 0): PointerAction {
  return { x, y, button, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
}

function wheel(x: number, y: number, dy: number): WheelAction {
  return { x, y, dx: 0, dy, shift: false, ctrl: true, alt: false, meta: false };
}

/** A built workshop of the save: its origin tile. */
function workshop(g: Game): TilePoint {
  const buildings = g.host.readers.of<BuildingsReader>('14');
  for (const id of g.host.readers.entities.with(C.Workshop)) {
    const b = buildings.get(id);
    if (b?.state === 'built') return g.host.readers.map.unpack(b.origin);
  }
  throw new Error('no built workshop');
}

/** Puts a tile at a canvas px of the map (graphics: the picture moves by px; glyphs: the camera by cells). */
function place(g: Game, p: TilePoint, x: number, y: number): { x: number; y: number } {
  g.centerOn(p.x, p.y, p.z, true);
  g.render();
  const s = g.mapView.screenOf(p);
  if (s === null) throw new Error('not in view');
  g.mapView.panPx(x - s.x, y - s.y);
  g.render();
  const at = g.mapView.screenOf(p);
  if (at === null) throw new Error('not in view after the pan');
  return at;
}

/** `Esc` until no panel is open. */
function shut(g: Game): void {
  for (let k = 0; k < 4 && g.ui.panel !== null; k += 1) g.handleKey(press('Esc'));
  expect(g.ui.panel).toBeNull();
  g.render();
}

/** The px of the sidebar's first column. */
function panelLeft(g: Game): number {
  const side = g.compositor.layout.sidebar;
  if (side === null) throw new Error('no sidebar');
  return side.col * g.atlas.cellPx;
}

describe('T-1130 a click that opens a panel keeps the clicked thing in view', () => {
  it('graphics, 1280 × 800: a workshop clicked at x 900 opens its panel left of it; at x 200 too; a click at x 640 keeps the centre', async () => {
    const g = await hallsGame('graphics');
    const forge = workshop(g);
    const at = place(g, forge, 900, 380);
    expect(Math.abs(at.x - 900)).toBeLessThan(40);
    const clicked = g.mapView.tileAt(at.x, at.y);
    expect(clicked).not.toBeNull();
    g.pointerDown(click(at.x, at.y));
    g.pointerUp(click(at.x, at.y));
    expect(g.ui.panel).toBe('workshop');
    const left = panelLeft(g);
    // Under the sidebar before the fix; now in the middle of the map view, well clear of the panel.
    const now = g.mapView.screenOf(forge);
    expect(now).not.toBeNull();
    expect((now as { x: number }).x).toBeLessThan(left - PANEL_REVEAL_MARGIN * 64);
    // The level and the turn stay.
    expect(g.ui.z).toBe(forge.z);
    // The next frames do not follow: the view stays where the open put it.
    const centre = g.mapView.centre();
    g.render();
    expect(g.mapView.centre()).toEqual(centre);

    // A click at the view's far left: the view keeping its centre would leave the tile past the map
    // view's left edge (T-1204), so it comes to the middle too.
    shut(g);
    const west = place(g, forge, 200, 380);
    g.pointerDown(click(west.x, west.y));
    g.pointerUp(click(west.x, west.y));
    expect(g.ui.panel).toBe('workshop');
    const there = g.mapView.screenOf(forge);
    expect(there).not.toBeNull();
    expect(Math.abs((there as { x: number }).x - panelLeft(g) / 2)).toBeLessThan(64);

    // A click in the middle of the map opens the panel with the view keeping its centre: the tile
    // moves left by half the panel's width, and no more.
    shut(g);
    const mid = place(g, forge, 640, 380);
    const before = g.mapView.screenOf(forge);
    if (before === null) throw new Error('not in view');
    g.pointerDown(click(mid.x, mid.y));
    g.pointerUp(click(mid.x, mid.y));
    expect(g.ui.panel).not.toBeNull();
    expect(g.mapView.screenOf(forge)).toEqual({ x: before.x - (1280 - panelLeft(g)) / 2, y: before.y });
  }, 120_000);

  it('graphics: a right click (Look) at the right moves the tile into view; `k` over the same tile moves it only to the cursor\'s margin', async () => {
    const g = await hallsGame('graphics');
    const forge = workshop(g);
    const at = place(g, forge, 900, 300);
    g.pointerDown(click(at.x, at.y, 2));
    g.pointerUp(click(at.x, at.y, 2));
    expect(g.ui.panel).toBe('look');
    const cursor = g.ui.cursor;
    if (cursor === null) throw new Error('no cursor');
    const shown = g.mapView.screenOf({ x: cursor.x, y: cursor.y, z: g.ui.z });
    expect(shown).not.toBeNull();
    expect((shown as { x: number }).x).toBeLessThan(panelLeft(g) - PANEL_REVEAL_MARGIN * 64);

    // A key opens Look at the pointer's tile and nothing was clicked: the view keeps its centre (the
    // picture moves left by half the panel's width), and then (T-1206) only as far as the cursor's own
    // scroll would move it to keep the cursor `CURSOR_SCROLL_MARGIN` tiles inside the view, not to the
    // middle as the click's reveal does.
    shut(g);
    const again = place(g, forge, 900, 300);
    g.pointerMove(click(again.x, again.y));
    g.handleKey(press('k'));
    g.render();
    expect(g.ui.panel).toBe('look');
    const look = g.ui.cursor;
    if (look === null) throw new Error('no cursor');
    const tile = { x: look.x, y: look.y, z: g.ui.z };
    expect(g.mapView.marginPan(tile, CURSOR_SCROLL_MARGIN)).toEqual({ dx: 0, dy: 0 });
    const kept = again.x - (1280 - panelLeft(g)) / 2;
    const now = g.mapView.screenOf(forge) as { x: number; y: number };
    expect(now.x).toBeLessThan(kept);
    expect(now.x).toBeGreaterThan(panelLeft(g) / 2 + 64);
  }, 120_000);

  it('glyph mode: a tile clicked in the map view\'s last columns opens Look with the tile in view, as near the middle as the map\'s edge lets it', async () => {
    const g = await hallsGame('glyphs');
    const cell = g.atlas.cellPx;
    const map = g.compositor.layout.map;
    const world = g.host.readers.map;
    // A click in the middle moves the camera only as the panel's opening does: the view keeps its
    // centre, or stays against the map's edge (T-1204), and shut it is back where it was.
    const cam = { x: g.ui.camX, y: g.ui.camY };
    const shift = Math.floor(map.cols / 2) - Math.floor((map.cols - 36) / 2);
    const opened = cam.x <= 0 ? 0 : cam.x >= world.w - map.cols ? Math.max(0, world.w - (map.cols - 36)) : cam.x + shift;
    g.pointerDown(click(40.5 * cell, 20.5 * cell));
    g.pointerUp(click(40.5 * cell, 20.5 * cell));
    expect(g.ui.panel).not.toBeNull();
    g.render();
    expect({ x: g.ui.camX, y: g.ui.camY }).toEqual({ x: opened, y: cam.y });
    shut(g);
    expect({ x: g.ui.camX, y: g.ui.camY }).toEqual(cam);
    // A press that drags a selection from a tile by the panel's edge does not move the view under the
    // drag; on the release the view keeps its centre for the panel the press opened, and no more.
    const from = { x: (map.cols - 37 + 0.5) * cell, y: 20.5 * cell };
    expect(g.mapView.tileAt(from.x, from.y)).not.toBeNull();
    g.pointerDown(click(from.x, from.y));
    g.pointerMove(click(from.x - 3 * cell, from.y + 2 * cell));
    expect({ x: g.ui.camX, y: g.ui.camY }).toEqual(cam);
    g.pointerUp(click(from.x - 3 * cell, from.y + 2 * cell));
    expect(g.fortress.selection).not.toBeNull();
    expect({ x: g.ui.camX, y: g.ui.camY }).toEqual({ x: opened, y: cam.y });
    shut(g);
    expect({ x: g.ui.camX, y: g.ui.camY }).toEqual(cam);
    // The save's map is narrower than the shut view: its east edge is on screen, and the panel covers it.
    const p = { x: world.w - 2, y: g.ui.camY + 20, z: g.ui.z };
    const at = g.mapView.screenOf(p);
    if (at === null) throw new Error('not in view');
    expect(Math.floor(at.x / cell)).toBeGreaterThanOrEqual(map.cols - 36);
    g.pointerDown(click(at.x, at.y));
    g.pointerUp(click(at.x, at.y));
    expect(g.ui.panel).not.toBeNull();
    const open = g.compositor.layout.map;
    const now = g.mapView.screenOf(p);
    expect(now).not.toBeNull();
    // The camera went as far right as the clamp allows ("the viewport never shows outside the map").
    expect(g.ui.camX).toBe(Math.min(Math.max(0, world.w - open.cols), p.x - Math.floor(open.cols / 2)));
    expect(Math.floor((now as { x: number }).x / cell)).toBeLessThan(open.col + open.cols);

  }, 120_000);
});

describe('T-1135 zoom with the pointer on the boxes over the map keeps the centre', () => {
  it('Ctrl+wheel on the minimap and Ctrl+↑ on the camera bar keep the centre; on the map the ground under the pointer stays', async () => {
    const g = await hallsGame('graphics');
    g.centerOn(24, 20, g.ui.z, true);
    g.render();
    const l = g.fortress.minimap.layout();
    if (l === null || l.camera === null) throw new Error('no minimap or camera bar drawn');
    const cell = g.atlas.cellPx;
    const mid = (r: { col: number; row: number; cols: number; rows: number }): { x: number; y: number } => ({ x: (r.col + r.cols / 2) * cell, y: (r.row + r.rows / 2) * cell });

    const centre = g.mapView.centre();
    const onMinimap = mid(l.picture);
    g.wheel(wheel(onMinimap.x, onMinimap.y, 100));
    expect(g.userSettings.graphicsZoom).toBe(1);
    expect(g.mapView.centre()).toEqual(centre);

    // Ctrl+↑ with the pointer resting on the camera bar's middle (between its turn and zoom buttons).
    const bar = g.fortress.minimap.layout()?.camera;
    if (bar === undefined || bar === null) throw new Error('no camera bar');
    const onBar = mid(bar.box);
    g.pointerMove(click(onBar.x, onBar.y));
    g.handleKey(press('↑', { ctrl: true }));
    expect(g.userSettings.graphicsZoom).toBe(2);
    expect(g.mapView.centre()).toEqual(centre);

    // On the map the zoom keeps the tile under the pointer (and moves the centre).
    const px = { x: 300, y: 250 };
    const under = g.mapView.tileAt(px.x, px.y);
    g.wheel(wheel(px.x, px.y, -100));
    expect(g.userSettings.graphicsZoom).toBe(3);
    expect(g.mapView.tileAt(px.x, px.y)).toEqual(under);
    expect(g.mapView.centre()).not.toEqual(centre);
  }, 120_000);
});
