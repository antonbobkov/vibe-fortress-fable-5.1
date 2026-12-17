/**
 * T-1241 (play-test 14, finding 2): in graphics mode at 1920 × 1080 a workshop's panel and a
 * category's Build list were too tall to lie over the map, so they stood beside it, and the map,
 * keeping its centre, slid about 290 px left as the panel opened and back on `Esc`: the workshop
 * clicked jumped from the pointer, and a click right after `Esc` hit the wrong tile. Now a panel
 * whose lists scroll is laid over the map however tall it is, cut to the rows above the corner
 * boxes, and scrolls: the map does not move as it opens or shuts (24 § Fortress screen layout).
 * On a window too small for that (fewer than `GUI_PANEL_SCROLL_MIN_ROWS` rows) it stands beside
 * the map as before. Since the owner's workshop-list fix the corner boxes give way to a workshop's
 * panel and Build's Workshops list, which run down to the view's bottom; Build's other lists still
 * end above the boxes.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { C } from '@core/components';
import { SIDEBAR_COLS } from '@core/constants';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import type { TilePoint } from '@render/map-view';
import type { BuildingsReader } from '@systems/buildings';
import { GUI_PANEL_OVER_SHARE, GUI_PANEL_SCROLL_MIN_ROWS } from '@ui/constants';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press, registry } from '../ui-fixture';

const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

async function fortress(width = 1920, height = 1080, display: 'graphics' | 'glyphs' = 'graphics'): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1241-tall', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width, height, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false, graphicsZoom: 2 });
  g.startDisplay(display);
  g.render();
  expect(g.display).toBe(display);
  return g;
}

/** The save's built kitchen: the tiles of its 3 × 3. */
function kitchen(g: Game): TilePoint[] {
  const buildings = g.host.readers.of<BuildingsReader>('14');
  for (const id of g.host.readers.entities.with(C.Workshop)) {
    const b = buildings.get(id);
    if (b?.state !== 'built' || b.typeId !== 'kitchen') continue;
    const o = g.host.readers.map.unpack(b.origin);
    return [1, 0, 2].flatMap((dy) => [1, 0, 2].map((dx) => ({ x: o.x + dx, y: o.y + dy, z: o.z })));
  }
  throw new Error('no built kitchen');
}

/** The first of the kitchen's tiles whose click opens its panel (the others hold items), put at a canvas px, and its place there. */
function kitchenTile(g: Game, x: number, y: number): { tile: TilePoint; at: { x: number; y: number } } {
  for (const tile of kitchen(g)) {
    const at = place(g, tile, x, y);
    click(g, at);
    const opened = g.ui.panel === 'workshop';
    g.handleKey(press('Esc'));
    g.render();
    if (opened) return { tile, at: place(g, tile, x, y) };
  }
  throw new Error('no click on the kitchen opens its panel');
}

/** Puts a tile at a canvas px of the map. */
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

function click(g: Game, at: { x: number; y: number }): void {
  const css = g.cssPx(at.x, at.y);
  const a: PointerAction = { x: css.x, y: css.y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false };
  g.pointerDown(a);
  g.pointerUp(a);
  g.render();
}

/** The corner boxes' highest row. */
function boxesTop(g: Game): number {
  const l = g.fortress.minimap.layout();
  if (l === null) throw new Error('no minimap');
  return Math.min(l.box.row, l.gauge.row, ...(l.camera === null ? [] : [l.camera.box.row]));
}

describe('T-1241 a tall panel whose lists scroll lies over the map, which does not move', () => {
  it('the kitchen\'s panel, opened by a click at 1920 × 1080: laid over, the corner boxes given way to it, the clicked tile where it was, and still there after Esc', async () => {
    const g = await fortress();
    const shut = g.compositor.layout.map;
    const boxes = g.fortress.minimap.layout();
    const top = boxesTop(g);
    const { tile, at: before } = kitchenTile(g, 640, 500);
    click(g, before);
    expect(g.ui.panel).toBe('workshop');
    const l = g.compositor.layout;
    // Laid over the map, which keeps every column (before T-1241 it stood beside, the map 84 of 120 columns).
    expect(l.over).toBe(true);
    expect(l.map).toEqual(shut);
    const side = l.sidebar as Rect;
    expect(side).toMatchObject({ col: l.cols - SIDEBAR_COLS, row: 1, cols: SIDEBAR_COLS });
    // Taller than the share, it is cut to the view's rows under the stock bar: the boxes are not drawn while it is open.
    expect(side.rows).toBeGreaterThanOrEqual(GUI_PANEL_SCROLL_MIN_ROWS);
    expect(side.row + side.rows).toBeGreaterThan(top);
    expect(side.row + side.rows).toBeLessThanOrEqual(l.map.row + l.map.rows);
    expect(g.fortress.minimap.layout()).toBeNull();
    // The kitchen stayed under the pointer (before T-1241 it slid 288 px left).
    expect(g.mapView.screenOf(tile)).toEqual(before);
    g.handleKey(press('Esc'));
    g.render();
    expect(g.ui.panel).toBeNull();
    expect(g.mapView.screenOf(tile)).toEqual(before);
    expect(g.fortress.minimap.layout()?.box).toEqual(boxes?.box);
  });

  it('Build › Furniture by keys at 1920 × 1080: laid over above the corner boxes, the map still, and its highlight scrolls the list to its last row', async () => {
    const g = await fortress();
    const tile = kitchen(g)[0] as TilePoint;
    const before = place(g, tile, 640, 500);
    for (const k of ['b', 'f']) g.handleKey(press(k));
    g.render();
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    const side = l.sidebar as Rect;
    expect(side.row + side.rows).toBeLessThanOrEqual(boxesTop(g) - 1);
    expect(g.mapView.screenOf(tile)).toEqual(before);
    // The highlighted row stays among the panel's rows down to the list's end.
    const highlighted = (): Rect | undefined => g.uiSurface?.marks.find((m): m is Extract<typeof m, { kind: 'row' }> => m.kind === 'row' && m.selected && m.rect.col >= side.col)?.rect;
    const first = highlighted();
    expect(first).toBeDefined();
    for (let i = 0; i < 40; i += 1) g.handleKey(press('↓'));
    g.render();
    const last = highlighted();
    expect(last).toBeDefined();
    expect(last?.row).toBeGreaterThanOrEqual(side.row);
    expect((last?.row ?? 0) + (last?.rows ?? 0)).toBeLessThanOrEqual(side.row + side.rows);
    expect(g.compositor.layout.over).toBe(true);
    expect(g.mapView.screenOf(tile)).toEqual(before);
  });

  it('on a window whose map rows are fewer than GUI_PANEL_SCROLL_MIN_ROWS (1024 × 600) the kitchen\'s panel, the boxes given way, lies over the map\'s rows under the stock bar', async () => {
    const g = await fortress(1024, 600);
    const map = g.compositor.layout.map;
    expect(map.rows - 1).toBeLessThan(GUI_PANEL_SCROLL_MIN_ROWS);
    expect(Math.floor(GUI_PANEL_OVER_SHARE * (map.rows - 1))).toBeGreaterThan(0);
    const { at } = kitchenTile(g, 300, 300);
    click(g, at);
    expect(g.ui.panel).toBe('workshop');
    const l = g.compositor.layout;
    expect(l.over).toBe(true);
    expect(l.map).toEqual(map);
    const side = l.sidebar as Rect;
    expect(side.row + side.rows).toBeLessThanOrEqual(map.row + map.rows);
    expect(side.rows).toBeGreaterThan(Math.floor(GUI_PANEL_OVER_SHARE * (map.rows - 1)));
  });

  it('glyph mode keeps the kitchen\'s panel beside the map at 1920 × 1080', async () => {
    const g = await fortress(1920, 1080, 'glyphs');
    const { at } = kitchenTile(g, 640, 500);
    click(g, at);
    expect(g.ui.panel).toBe('workshop');
    const l = g.compositor.layout;
    expect(l.over).toBeUndefined();
    expect(l.map.cols).toBe(l.cols - SIDEBAR_COLS);
    expect(g.fortress.sidebarOver()).toBeNull();
  });
});
