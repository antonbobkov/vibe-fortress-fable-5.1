/**
 * T-936: the graphical map in play (23 § Graphical mode › Camera, Picking, Keyboard and mouse;
 * graphical-mode.md § `MapPainter` and `MapView`). Glyph mode's map arithmetic is what it was, cell
 * by cell; in graphics mode a click on a wall's top designates the wall at every turn, the arrows
 * walk the cursor to any tile, a mode switch keeps the centre and the level, a turn keeps the
 * centre, `Ctrl` + wheel zooms at the pointer, and a left drag pans while `Shift` + drag selects.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { TileFlag, TileKind } from '@core/map3d';
import { MemoryStorage } from '@platform/storage';
import type { PointerAction } from '@platform/input';
import { followBox, GlyphMapView, type GlyphCameraState } from '@render/map-view-glyph';
import type { TilePoint } from '@render/map-view';
import { IsoMapView } from '@render/iso/map-view-iso';
import { ISO_LEVEL_PX } from '@render/constants';
import { cursorStep } from '@render/iso/camera';
import { CURSOR_SCROLL_MARGIN } from '@ui/constants';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();

function game(store = new SettingsStore(new MemoryStorage())): Game {
  return new Game({ canvas: new MockCanvas(), seed: 't936-iso', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1280, height: 800, settingsStore: store });
}

async function graphicsGame(store?: SettingsStore): Promise<Game> {
  const g = game(store);
  await g.start({ embark: 'default' });
  g.render();
  g.handleKey(press('F6'));
  expect(g.display).toBe('graphics');
  return g;
}

function iso(g: Game): IsoMapView {
  const view = g.mapView;
  if (!(view instanceof IsoMapView)) throw new Error('not in graphics mode');
  return view;
}

/** A mouse action at canvas px (the test canvas has one device px per CSS px). */
function at(x: number, y: number, over: Partial<PointerAction> = {}): PointerAction {
  return { x, y, button: 0, clicks: 1, shift: false, ctrl: false, alt: false, meta: false, ...over };
}

/** Each arrow's screen step. */
const ARROWS = { '←': [-1, 0], '→': [1, 0], '↑': [0, -1], '↓': [0, 1] } as const;

function click(g: Game, x: number, y: number): void {
  g.pointerDown(at(x, y));
  g.pointerUp(at(x, y));
}

describe('T-936 glyph mode keeps its map arithmetic', () => {
  const cam: GlyphCameraState = { camX: 17, camY: 9, z: 4 };
  const rect = { col: 0, row: 1, cols: 44, rows: 45 };
  const view = new GlyphMapView({ cam, rect: () => rect, cellPx: () => 16, size: () => ({ w: 96, h: 96, d: 20 }) });

  it('answers the tile under every cell of the map rect, by its cell and by any pixel of it, as the old arithmetic', () => {
    for (let row = 0; row < rect.row + rect.rows + 1; row += 1) {
      for (let col = 0; col < rect.cols + 2; col += 1) {
        const inside = col >= rect.col && row >= rect.row && col < rect.col + rect.cols && row < rect.row + rect.rows;
        const old = inside ? { x: cam.camX + col - rect.col, y: cam.camY + row - rect.row, z: cam.z } : null;
        expect(view.tileAtCell(col, row)).toEqual(old);
        expect(view.tileAt(col * 16, row * 16)).toEqual(old);
        expect(view.tileAt(col * 16 + 15.5, row * 16 + 15.9)).toEqual(old);
        if (old !== null) expect(view.tileAt(view.screenOf(old)?.x ?? -1, view.screenOf(old)?.y ?? -1)).toEqual(old);
      }
    }
    expect(view.centre()).toEqual({ x: cam.camX + 22, y: cam.camY + 22, z: 4 });
    expect(view.columns()).toEqual({ x0: 17, y0: 9, x1: 60, y1: 53 });
    expect(view.cursorStep(1, -10)).toEqual({ dx: 1, dy: -10 });
    expect(view.creatureAt(100, 100)).toBeNull();
  });

  it('scrolls for the cursor margin and follows as before', () => {
    const old = (v: number, size: number): number => (v < CURSOR_SCROLL_MARGIN ? v - CURSOR_SCROLL_MARGIN : v > size - 1 - CURSOR_SCROLL_MARGIN ? v - (size - 1 - CURSOR_SCROLL_MARGIN) : 0);
    for (let x = cam.camX - 5; x < cam.camX + rect.cols + 5; x += 1) {
      expect(view.marginPan({ x, y: cam.camY + 10, z: 4 }, CURSOR_SCROLL_MARGIN)).toEqual({ dx: old(x - cam.camX, rect.cols), dy: 0 });
    }
    const c: GlyphCameraState = { camX: 30, camY: 30, z: 2 };
    const v = new GlyphMapView({ cam: c, rect: () => rect, cellPx: () => 16, size: () => ({ w: 96, h: 96, d: 20 }) });
    v.follow({ x: 90, y: 5, z: 7 });
    expect(c).toEqual({ camX: followBox(90, 30, 44, 96), camY: followBox(5, 30, 45, 96), z: 7 });
    v.pan(-100, 3);
    expect(c.camX).toBe(0);
    v.centreOn({ x: 95, y: 95, z: 1 });
    expect(c).toEqual({ camX: 96 - 44, camY: 96 - 45, z: 1 });
    v.turn(1);
    expect(c).toEqual({ camX: 96 - 44, camY: 96 - 45, z: 1 });
  });

  it('the fortress screen of a glyph game hovers the tile the old arithmetic names, cell by cell', async () => {
    const g = game();
    await g.start({ embark: 'default' });
    g.render();
    const r = g.compositor.layout.map;
    const map = g.host.readers.map;
    for (let row = r.row; row < r.row + r.rows; row += 2) {
      for (let col = r.col; col < r.col + r.cols; col += 1) {
        g.fortress.pointerMove({ col, row, button: 0, shift: false, ctrl: false, alt: false, meta: false, px: (col + 0.5) * g.atlas.cellPx, py: (row + 0.5) * g.atlas.cellPx });
        // T-1193: the map view's top row is the stock bar's, off the map.
        expect(g.fortress.hover).toBe(row === r.row ? null : map.index(g.ui.camX + col - r.col, g.ui.camY + row - r.row, g.ui.z));
      }
    }
    // The turn keys do nothing in glyph mode.
    const before = { camX: g.ui.camX, camY: g.ui.camY, z: g.ui.z };
    g.handleKey(press('←', { ctrl: true }));
    g.handleKey(press('→', { ctrl: true }));
    expect({ camX: g.ui.camX, camY: g.ui.camY, z: g.ui.z }).toEqual(before);
  });
});

describe('T-936 the graphics map in play', () => {
  it('binds the turn keys in the Map keymap', async () => {
    const g = game();
    expect(g.keymap.resolve('map', press('←', { ctrl: true }))?.id).toBe('turn_left');
    expect(g.keymap.resolve('map', press('→', { ctrl: true }))?.id).toBe('turn_right');
    expect(g.keymap.resolve('map', press('←'))?.id).toBe('pan');
  });

  it('a click on a wall top designates the wall at every turn', async () => {
    const g = await graphicsGame();
    const map = g.host.readers.map;
    // Four rooms dug by direct setup two levels down, each a floor round a wall pillar: the pillar's
    // top stands over a floor in front of it at any turn.
    const z = g.ui.z - 2;
    const tiles = g.host.headless.map;
    const walls: TilePoint[] = [];
    for (let k = 0; k < 4; k += 1) {
      const cx = Math.floor(map.w / 2) - 15 + k * 10;
      const cy = Math.floor(map.h / 2);
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const i = map.index(cx + dx, cy + dy, z);
          tiles.setKind(i, dx === 0 && dy === 0 ? TileKind.Wall : TileKind.Floor, tiles.materialAt(i));
          tiles.setFlag(i, TileFlag.Discovered, true);
        }
      }
      walls.push({ x: cx, y: cy, z });
    }
    expect(walls.length).toBe(4);
    g.handleKey(press('d'));
    const view = iso(g);
    for (let turn = 0; turn < 4; turn += 1) {
      const wall = walls[turn] as TilePoint;
      g.centerOn(wall.x, wall.y, wall.z);
      g.render();
      expect(g.isoViewState()?.turn).toBe(turn);
      const cam = view.camera();
      if (cam === null) throw new Error('no camera');
      const r = g.compositor.layout.map;
      const cell = g.atlas.cellPx;
      // The middle of the wall's top, a level above the floor plane, and a pixel near its front corner.
      const top = cam.screenOf(wall.x + 0.5, wall.y + 0.5, wall.z + 1);
      const x = r.col * cell + top.x;
      const y = r.row * cell + top.y;
      expect(view.tileAt(x, y)).toEqual(wall);
      expect(view.tileAt(x, y + (ISO_LEVEL_PX + 10) * cam.zoom)).toEqual(wall);
      expect(view.tileAt(x, y + (ISO_LEVEL_PX + 13) * cam.zoom)).not.toEqual(wall);
      click(g, x, y);
      click(g, x, y);
      expect(map.designationAt(map.index(wall.x, wall.y, wall.z)), `turn ${turn}`).not.toBe(0);
      g.handleKey(press('→', { ctrl: true }));
    }
    expect(g.isoViewState()?.turn).toBe(0);
  });

  it('the arrows walk the cursor along the diamond edges to any tile, keeping it in view, at every turn', async () => {
    const g = await graphicsGame();
    const map = g.host.readers.map;
    for (let turn = 0; turn < 4; turn += 1) {
      const steps = (['←', '→', '↑', '↓'] as const).map((k) => cursorStep(ARROWS[k][0], ARROWS[k][1], turn as 0));
      expect(new Set(steps.map((s) => `${s.dx},${s.dy}`))).toEqual(new Set(['1,0', '-1,0', '0,1', '0,-1']));
    }
    const view = iso(g);
    g.centerOn(Math.floor(map.w / 2), Math.floor(map.h / 2), g.ui.z);
    g.handleKey(press('d'));
    for (let turn = 0; turn < 4; turn += 1) {
      if (turn > 0) g.handleKey(press('→', { ctrl: true }));
      const target = [{ x: 3, y: 4 }, { x: map.w - 2, y: 5 }, { x: map.w - 4, y: map.h - 1 }, { x: 0, y: map.h - 3 }][turn] as { x: number; y: number };
      for (let guard = 0; guard < 400; guard += 1) {
        const c = g.ui.cursor;
        if (c === null) throw new Error('no cursor');
        if (c.x === target.x && c.y === target.y) break;
        const want = c.x !== target.x ? { dx: Math.sign(target.x - c.x), dy: 0 } : { dx: 0, dy: Math.sign(target.y - c.y) };
        const key = (['←', '→', '↑', '↓'] as const).find((k) => {
          const d = view.cursorStep(ARROWS[k][0], ARROWS[k][1]);
          return d.dx === want.dx && d.dy === want.dy;
        });
        g.handleKey(press(key as string));
        const now = g.ui.cursor as { x: number; y: number };
        expect(view.screenOf({ x: now.x, y: now.y, z: g.ui.z }), `turn ${turn} cursor ${now.x},${now.y} in view`).not.toBeNull();
      }
      expect(g.ui.cursor).toEqual(target);
    }
  });

  it('a turn keeps the centre, and a switch of mode keeps the centre and the level both ways', async () => {
    const g = await graphicsGame();
    const map = g.host.readers.map;
    g.centerOn(Math.floor(map.w / 2) + 3, Math.floor(map.h / 2) - 2, g.ui.z);
    g.handleKey(press('<'));
    g.handleKey(press('→'));
    g.handleKey(press('↓'));
    const centre = g.isoViewState()?.centre;
    for (let k = 0; k < 4; k += 1) {
      g.handleKey(press('→', { ctrl: true }));
      expect(g.isoViewState()?.centre).toEqual(centre);
    }
    g.handleKey(press('←', { ctrl: true }));
    expect(g.isoViewState()?.turn).toBe(3);
    g.handleKey(press('F6'));
    expect(g.display).toBe('glyphs');
    expect(g.mapView.centre()).toEqual(centre);
    g.handleKey(press('→'));
    g.handleKey(press('>'));
    const glyphCentre = g.mapView.centre();
    g.handleKey(press('F6'));
    expect(g.isoViewState()?.centre).toEqual(glyphCentre);
    expect(g.isoViewState()?.z).toBe(glyphCentre.z);
  });

  it('the wheel steps the level, Ctrl + wheel zooms at the pointer and keeps the level as the preference', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const g = await graphicsGame(store);
    const r = g.compositor.layout.map;
    const cell = g.atlas.cellPx;
    const px = r.col * cell + Math.floor((r.cols * cell) / 3);
    const py = r.row * cell + Math.floor((r.rows * cell) / 3);
    const z = g.ui.z;
    g.wheel({ x: px, y: py, dx: 0, dy: 1, shift: false, ctrl: false, alt: false, meta: false });
    expect(g.ui.z).toBe(z + 1);
    g.wheel({ x: px, y: py, dx: 0, dy: -1, shift: false, ctrl: false, alt: false, meta: false });
    expect(g.ui.z).toBe(z);
    const view = iso(g);
    const zoom = g.isoViewState()?.zoom as number;
    const ground = view.camera()?.groundAt(px - r.col * cell, py - r.row * cell);
    g.wheel({ x: px, y: py, dx: 0, dy: zoom >= 4 ? 1 : -1, shift: false, ctrl: true, alt: false, meta: false });
    const after = g.isoViewState()?.zoom as number;
    expect(after).toBe(zoom >= 4 ? zoom - 1 : zoom + 1);
    expect(g.userSettings.graphicsZoom).toBe(after);
    const moved = view.camera()?.groundAt(px - r.col * cell, py - r.row * cell);
    expect(Math.abs((moved?.fx ?? 0) - (ground?.fx ?? 99))).toBeLessThan(0.1);
    expect(Math.abs((moved?.fy ?? 0) - (ground?.fy ?? 99))).toBeLessThan(0.1);
    await g.settled();
    expect((await store.load())?.preferences.graphicsZoom).toBe(after);
    // The keys step it too.
    g.handleKey(press('↓', { ctrl: true }));
    expect(g.isoViewState()?.zoom).toBe(Math.max(1, after - 1));
  });

  it('the Settings row Graphics zoom shows in graphics mode only, steps round Auto and the levels, and is saved', async () => {
    const store = new SettingsStore(new MemoryStorage());
    const g = game(store);
    await g.showMainMenu();
    g.openSettings();
    const text = (): string => g.textRows().join('\n');
    expect(text()).not.toContain('Graphics zoom');
    for (let k = 0; k < 30; k += 1) g.handleKey(press('ArrowDown'));
    expect(text()).toMatch(/► Wheel up goes/);
    g.changeSettings({ display: 'graphics' });
    g.render();
    // Graphics mode draws each value as a stepper, its word between the arrows.
    expect(text()).toMatch(/Wheel up goes +\[←\] down a level +\[→\] *\n +Graphics zoom +\[←\] Auto +\[→\]/);
    g.handleKey(press('ArrowDown'));
    g.handleKey(press('Enter'));
    expect(g.userSettings.graphicsZoom).toBe(1);
    g.handleKey(press('ArrowLeft'));
    g.handleKey(press('ArrowLeft'));
    expect(g.userSettings.graphicsZoom).toBe(4);
    expect(text()).toMatch(/Graphics zoom +\[←\] 4[x×] +\[→\]/);
    await g.settled();
    expect((await store.load())?.preferences.graphicsZoom).toBe(4);
  });

  it('a left drag with no tool pans with the ground under the pointer, a press released in place clicks, and Shift + drag selects', async () => {
    const g = await graphicsGame();
    const map = g.host.readers.map;
    g.centerOn(Math.floor(map.w / 2), Math.floor(map.h / 2), g.ui.z);
    g.render();
    const r = g.compositor.layout.map;
    const cell = g.atlas.cellPx;
    const x0 = r.col * cell + Math.floor((r.cols * cell) / 2);
    const y0 = r.row * cell + Math.floor((r.rows * cell) / 2);
    const view = iso(g);
    const under = view.tileAt(x0, y0);
    const before = g.isoViewState()?.centre;
    g.pointerDown(at(x0, y0));
    g.pointerMove(at(x0 + 40, y0 + 2));
    g.pointerMove(at(x0 + 90, y0 + 30));
    g.pointerUp(at(x0 + 90, y0 + 30));
    expect(g.ui.panel).toBeNull();
    expect(g.isoViewState()?.centre).not.toEqual(before);
    expect(view.tileAt(x0 + 90, y0 + 30)).toEqual(under);
    expect(g.fortress.selection).toBeNull();
    // The glyph camera follows the graphics one.
    expect(g.mapView.centre()).toEqual(g.isoViewState()?.centre);

    click(g, x0, y0);
    expect(g.ui.panel).toBe('look');
    g.handleKey(press('Esc'));
    expect(g.ui.panel).toBeNull();

    // The Shift press opens no panel over the drag (T-1145), and the picture keeps its place.
    const pressed = view.tileAt(x0, y0) as TilePoint;
    const centre = view.screenOf(pressed) as { x: number; y: number };
    g.pointerDown(at(centre.x, centre.y, { shift: true }));
    expect(g.ui.panel).toBeNull();
    expect(view.tileAt(centre.x, centre.y)).toEqual(pressed);
    g.pointerMove(at(centre.x - 64, centre.y + 48, { shift: true }));
    g.pointerUp(at(centre.x - 64, centre.y + 48, { shift: true }));
    expect(g.ui.panel).toBeNull();
    expect(g.fortress.selection).not.toBeNull();
    expect(g.fortress.selectionTiles().length).toBeGreaterThan(1);
  });
});
