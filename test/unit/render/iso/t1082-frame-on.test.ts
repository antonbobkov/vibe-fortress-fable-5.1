/**
 * T-1082: `centerOn` in graphics mode frames the map (23 § Graphical mode › Camera). The centre
 * moves from the tile toward the map's middle as far as the map's diamond needs to fill the view,
 * but no farther than keeps the tile inside the middle half of the view; a tile far from the edges
 * is centred exactly, and the arrows and a drag still go to the edge. `Home` on a site whose wagon
 * is 10 tiles from an edge shows at least 80% map, where an exact centre showed three quarters; with
 * the sidebar shut the tile stays in the part of the view a panel opened after leaves; and a save and
 * a load keep a framed centre that lies nearer an edge than half the glyph view.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import type { MapReader } from '@core/readers';
import { MemoryStorage } from '@platform/storage';
import { IsoCamera } from '@render/iso/camera';
import { IsoMapView, type IsoViewSource, type PxRect } from '@render/iso/map-view-iso';
import type { TilePoint } from '@render/map-view';
import { MockCanvas, mockCanvasFactory } from '../canvas-mock';
import { press } from '../../ui/ui-fixture';

const registry = loadContent();

/** The map rect of a 1280 × 800 window with the sidebar shut: 80 × 44 cells of 16 px. */
const RECT: PxRect = { x: 0, y: 0, w: 1280, h: 704 };
const MAP = { w: 192, h: 192, d: 40 };

function view(zoom = 1): IsoMapView {
  const source: IsoViewSource = {
    glyph: { camX: 56, camY: 74, z: 10 },
    map: () => MAP as unknown as MapReader,
    rect: () => RECT,
    cells: () => ({ cols: 80, rows: 44 }),
    autoWidth: () => 1280,
    zoomPref: () => zoom,
    setZoomPref: () => {},
    creatureBoxes: () => [],
  };
  return new IsoMapView(source);
}

/** The share of a camera's view, sampled every 4 px, whose ground on the view's level lies on the map. */
function mapShare(cam: IsoCamera, map: { w: number; h: number }): number {
  let on = 0;
  let all = 0;
  for (let y = 2; y < cam.viewH; y += 4) {
    for (let x = 2; x < cam.viewW; x += 4) {
      const g = cam.groundAt(x, y);
      all += 1;
      if (g.fx >= 0 && g.fy >= 0 && g.fx < map.w && g.fy < map.h) on += 1;
    }
  }
  return on / all;
}

/** Whether a tile's top centre lies inside the middle half of the view (Look's follow box). */
function inMiddleHalf(v: IsoMapView, p: TilePoint, r: PxRect): boolean {
  const s = v.screenOf(p);
  if (s === null) return false;
  const x = s.x - r.x;
  const y = s.y - r.y;
  return x >= r.w / 4 - 1 && x <= r.w - r.w / 4 + 1 && y >= r.h / 4 - 1 && y <= r.h - r.h / 4 + 1;
}

describe('T-1082 centerOn frames the map in graphics mode', () => {
  const edges: readonly TilePoint[] = [
    { x: 10, y: 96, z: 10 },
    { x: 181, y: 96, z: 10 },
    { x: 96, y: 10, z: 10 },
    { x: 96, y: 181, z: 10 },
  ];

  it('a tile 10 tiles from any edge, at every turn and both zooms: at least 80% map, the tile in the middle half', () => {
    for (const zoom of [1, 2]) {
      for (let turn = 0; turn < 4; turn += 1) {
        for (const p of edges) {
          const v = view(zoom);
          for (let k = 0; k < turn; k += 1) v.turn(1);
          v.centreOn(p);
          const cam = v.camera() as IsoCamera;
          const what = `zoom ${zoom} turn ${turn} at ${p.x},${p.y}`;
          expect(mapShare(cam, MAP), what).toBeGreaterThanOrEqual(0.8);
          expect(inMiddleHalf(v, p, RECT), what).toBe(true);
          expect(cam.z, what).toBe(p.z);
          // At zoom 1 an exact centre, as before the framing, leaves far less of the view on the map.
          if (zoom !== 1) continue;
          const exact = new IsoCamera(MAP);
          exact.resize(RECT.w, RECT.h);
          exact.zoom = zoom;
          exact.turn = cam.turn;
          exact.centreOn(p.x, p.y, p.z);
          expect(mapShare(exact, MAP), what).toBeLessThan(0.8);
        }
      }
    }
  });

  it('centres a tile far from the edges exactly', () => {
    const v = view();
    const p = { x: 90, y: 100, z: 12 };
    v.centreOn(p);
    expect(v.centre()).toEqual(p);
  });

  it('in a corner, keeps the tile in the middle half and still shows more map than an exact centre', () => {
    const v = view();
    const p = { x: 3, y: 3, z: 10 };
    v.centreOn(p);
    const cam = v.camera() as IsoCamera;
    expect(inMiddleHalf(v, p, RECT)).toBe(true);
    const exact = new IsoCamera(MAP);
    exact.resize(RECT.w, RECT.h);
    exact.centreOn(p.x, p.y, p.z);
    expect(mapShare(cam, MAP)).toBeGreaterThan(mapShare(exact, MAP));
  });

  it('a map smaller than the view is centred in it', () => {
    const small = { w: 20, h: 20, d: 4 };
    const v = new IsoMapView({
      glyph: { camX: 0, camY: 0, z: 1 },
      map: () => small as unknown as MapReader,
      rect: () => RECT,
      cells: () => ({ cols: 80, rows: 44 }),
      autoWidth: () => 1280,
      zoomPref: () => 1,
      setZoomPref: () => {},
      creatureBoxes: () => [],
    });
    v.centreOn({ x: 10, y: 10, z: 1 });
    const cam = v.camera() as IsoCamera;
    expect(cam.fx).toBeCloseTo(10, 5);
    expect(cam.fy).toBeCloseTo(10, 5);
  });

  it('the arrows still go to the map\'s edge', () => {
    const v = view();
    v.centreOn({ x: 96, y: 96, z: 10 });
    for (let k = 0; k < 200; k += 1) v.pan(-1, 0);
    const cam = v.camera() as IsoCamera;
    expect(mapShare(cam, MAP)).toBeLessThan(0.8);
  });
});

describe('T-1082 Home in a graphics game', () => {
  async function graphicsGame(): Promise<Game> {
    const g = new Game({ canvas: new MockCanvas(), seed: 't1082', registry, createCanvas: mockCanvasFactory(),
      devicePixelRatio: 1, width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()) });
    await g.start({ embark: 'default' });
    g.render();
    g.handleKey(press('F6'));
    expect(g.display).toBe('graphics');
    g.render();
    return g;
  }

  /** Puts the arrival's wagon at a tile of its level: `Home` goes there (no hearth is built yet). */
  function wagonAt(g: Game, x: number, y: number): TilePoint {
    const arrival = g.host.headless.arrival;
    if (arrival === null) throw new Error('no arrival');
    const wagon = { x, y, z: arrival.wagon.z };
    (arrival as { wagon: TilePoint }).wagon = wagon;
    return wagon;
  }

  it('a wagon at an east edge stays in view when a panel opens after Home', async () => {
    const g = await graphicsGame();
    const map = g.host.readers.map;
    for (const [x, y] of [[map.w - 6, Math.floor(map.h / 2)], [Math.floor(map.w / 2), 1], [map.w - 3, 2]] as const) {
      const wagon = wagonAt(g, x, y);
      g.home();
      g.render();
      g.handleKey(press('u'));
      g.render();
      const rect = g.compositor.layout.map;
      const s = g.mapView.screenOf(wagon);
      expect(s, `${x},${y}`).not.toBeNull();
      expect((s as { x: number }).x, `${x},${y}`).toBeLessThan(rect.cols * g.atlas.cellPx);
      g.handleKey(press('Esc'));
      g.render();
    }
  });

  it('a save and a load keep a framed centre near the edge', async () => {
    const g = await graphicsGame();
    wagonAt(g, Math.floor(g.host.readers.map.w / 2), 1);
    g.home();
    g.render();
    const before = g.mapView.centre();
    const blob = await g.host.save({ kind: 'manual', ui: g.uiSection() });
    g.handleKey(press('←'));
    g.render();
    g.enterLoaded(await g.host.load(blob));
    g.render();
    expect(g.mapView.centre()).toEqual(before);
  });

  it('a load that closes Look keeps the framed centre, not framed again', async () => {
    const g = await graphicsGame();
    const wagon = wagonAt(g, Math.floor(g.host.readers.map.w / 2), 1);
    g.home();
    g.render();
    g.fortress.look(wagon);
    g.render();
    const before = g.mapView.centre();
    const blob = await g.host.save({ kind: 'manual', ui: g.uiSection() });
    g.handleKey(press('←'));
    g.render();
    g.enterLoaded(await g.host.load(blob));
    g.render();
    expect(g.ui.panel).toBeNull();
    expect(g.mapView.centre()).toEqual(before);
  });

  it('on a site whose wagon is 10 tiles from an edge, at least 80% of the map view is map', async () => {
    const g = await graphicsGame();
    const map = g.host.readers.map;
    const arrival = g.host.headless.arrival;
    if (arrival === null) throw new Error('no arrival');
    wagonAt(g, 10, Math.floor(map.h / 2));
    g.home();
    const cam = (g.mapView as IsoMapView).camera() as IsoCamera;
    expect(mapShare(cam, map)).toBeGreaterThanOrEqual(0.8);
    expect(cam.z).toBe(arrival.wagon.z);
    const s = g.mapView.screenOf(arrival.wagon);
    expect(s).not.toBeNull();
  });
});
