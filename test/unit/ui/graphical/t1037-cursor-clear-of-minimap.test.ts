/**
 * T-1037: in graphics mode the keyboard cursor and what it draws stay clear of the minimap and the
 * level gauge (24 § Graphical interface › The minimap and the level gauge). `IsoMapView.marginPan`
 * treats the two boxes as outside the view: a cursor stepped toward them makes the view pan before
 * its diamond meets them; with no boxes drawn (the Minimap setting off) the old margin holds. In a
 * game, arrows toward the bottom right corner never leave the cursor under the boxes, and Look's
 * follow moves a followed tile out from under them.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import type { MapReader } from '@core/readers';
import { MemoryStorage } from '@platform/storage';
import { ISO_TILE_H, ISO_TILE_W } from '@render/constants';
import { IsoMapView, type IsoViewSource, type PxRect } from '@render/iso/map-view-iso';
import type { TilePoint } from '@render/map-view';
import { CURSOR_SCROLL_MARGIN } from '@ui/constants';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press } from '../ui-fixture';

const registry = loadContent();

/** A map rect of 800 × 704 px at (0, 16), at zoom 1, over a 192 × 192 map; the boxes at its bottom right as the minimap lays them out. */
const RECT: PxRect = { x: 0, y: 16, w: 800, h: 704 };
const BOXES: PxRect = { x: 464, y: 480, w: 320, h: 224 };

function view(boxes: PxRect | null): IsoMapView {
  const source: IsoViewSource = {
    glyph: { camX: 60, camY: 60, z: 10 },
    map: () => ({ w: 192, h: 192, d: 40 }) as unknown as MapReader,
    rect: () => RECT,
    cells: () => ({ cols: 50, rows: 44 }),
    autoWidth: () => 1280,
    zoomPref: () => 1,
    setZoomPref: () => {},
    creatureBoxes: () => [],
    ...(boxes === null ? {} : { occluded: () => boxes }),
  };
  return new IsoMapView(source);
}

/** Whether a tile's diamond (its centre, a cursor step round it) reaches into a px rect. */
function meets(v: IsoMapView, p: TilePoint, r: PxRect): boolean {
  const s = v.screenOf(p);
  if (s === null) return false;
  const hw = ISO_TILE_W / 2;
  const hh = ISO_TILE_H / 2;
  return s.x + hw > r.x && s.x - hw < r.x + r.w && s.y + hh > r.y && s.y - hh < r.y + r.h;
}

/** A tile of the view's level whose diamond's centre (canvas px) passes a test. */
function find(v: IsoMapView, test: (s: { x: number; y: number }) => boolean): TilePoint {
  const c = v.centre();
  for (let k = -40; k <= 40; k += 1) {
    for (let j = -40; j <= 40; j += 1) {
      const p = { x: c.x + k, y: c.y + j, z: c.z };
      const s = v.screenOf(p);
      if (s !== null && test(s)) return p;
    }
  }
  throw new Error('no such tile in view');
}

/** Walks a cursor `steps` times along a screen step from the view's centre, panning as `marginPan` says; the tiles it stood on. */
function walk(v: IsoMapView, dx: number, dy: number, steps: number): TilePoint[] {
  let at = v.centre();
  const seen: TilePoint[] = [];
  for (let k = 0; k < steps; k += 1) {
    const s = v.cursorStep(dx, dy);
    at = { x: at.x + s.dx, y: at.y + s.dy, z: at.z };
    const pan = v.marginPan(at, CURSOR_SCROLL_MARGIN);
    if (pan.dx !== 0 || pan.dy !== 0) v.pan(pan.dx, pan.dy);
    seen.push(at);
  }
  return seen;
}

describe('T-1037 the map cursor stays clear of the minimap and the level gauge', () => {
  it('pans before the cursor\'s diamond meets the boxes, along every arrow toward them', () => {
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, 2], [2, 1]] as const) {
      const v = view(BOXES);
      for (const p of walk(v, dx, dy, 40)) {
        expect(meets(v, p, BOXES), `step (${dx}, ${dy}) at ${p.x},${p.y}`).toBe(false);
      }
    }
  });

  it('without the boxes, leaves a tile where they would be and keeps the old margin', () => {
    const a = view(null);
    const b = view(BOXES);
    const under = find(b, (s) => s.x > BOXES.x + 60 && s.x < BOXES.x + 200 && s.y > BOXES.y + 40 && s.y < BOXES.y + 120);
    expect(a.marginPan(under, CURSOR_SCROLL_MARGIN)).toEqual({ dx: 0, dy: 0 });
    expect(b.marginPan(under, CURSOR_SCROLL_MARGIN)).not.toEqual({ dx: 0, dy: 0 });
    // Where the boxes are not near, the two views answer the same.
    const c = a.centre();
    for (let k = -15; k <= 15; k += 1) {
      const p = { x: c.x + k, y: c.y - 12, z: c.z };
      expect(b.marginPan(p, CURSOR_SCROLL_MARGIN)).toEqual(a.marginPan(p, CURSOR_SCROLL_MARGIN));
    }
  });

  it('moves the view up or left, whichever takes fewer steps', () => {
    // Under the boxes' top edge, far from their left: up.
    const v = view(BOXES);
    const high = find(v, (s) => s.y > BOXES.y + 4 && s.y < BOXES.y + 30 && s.x > BOXES.x + 150 && s.x < BOXES.x + 250);
    const up = v.marginPan(high, CURSOR_SCROLL_MARGIN);
    expect(up.dy).toBeGreaterThan(0);
    expect(up.dx).toBe(0);
    v.pan(up.dx, up.dy);
    expect(meets(v, high, BOXES)).toBe(false);
    // Inside the boxes' left edge, far from their top: left.
    const w = view(BOXES);
    const left = find(w, (s) => s.x > BOXES.x + 4 && s.x < BOXES.x + 40 && s.y > BOXES.y + 120 && s.y < BOXES.y + 180);
    const side = w.marginPan(left, CURSOR_SCROLL_MARGIN);
    expect(side.dx).toBeGreaterThan(0);
    expect(side.dy).toBe(0);
    w.pan(side.dx, side.dy);
    expect(meets(w, left, BOXES)).toBe(false);
  });

  it('Look\'s follow moves a tile out from under the boxes', () => {
    const v = view(BOXES);
    // A tile inside the middle half of the view that lies under the minimap's top left.
    const target = find(v, (s) => s.x > BOXES.x + 10 && s.x < RECT.w * 0.75 && s.y > BOXES.y + 10 && s.y < RECT.y + RECT.h * 0.75);
    v.follow(target);
    expect(meets(v, target, BOXES)).toBe(false);
  });
});

describe('T-1037 in a graphics game', () => {
  async function graphicsGame(minimap: boolean): Promise<Game> {
    const g = new Game({ canvas: new MockCanvas(), seed: 't1037', registry, createCanvas: mockCanvasFactory(),
      devicePixelRatio: 1, width: 1280, height: 800, settingsStore: new SettingsStore(new MemoryStorage()) });
    await g.start({ embark: 'default' });
    g.changeSettings({ minimap });
    g.render();
    g.handleKey(press('F6'));
    expect(g.display).toBe('graphics');
    g.render();
    return g;
  }

  /** The px rect of the minimap's and the gauge's boxes, or null when none is drawn. */
  function boxes(g: Game): PxRect | null {
    const l = g.fortress.minimap.layout();
    if (l === null) return null;
    const cell = g.atlas.cellPx;
    return { x: l.gauge.col * cell, y: l.box.row * cell, w: (l.box.col + l.box.cols - l.gauge.col) * cell, h: l.box.rows * cell };
  }

  it('the arrows toward the bottom right never leave the dig cursor under the boxes', async () => {
    const g = await graphicsGame(true);
    g.handleKey(press('d'));
    g.handleKey(press('d'));
    g.render();
    const r = boxes(g);
    if (r === null) throw new Error('no minimap drawn');
    for (const keys of [['→'], ['↓'], ['↓', '→']]) {
      for (let k = 0; k < 40; k += 1) {
        for (const key of keys) g.handleKey(press(key));
        g.render();
        const cur = g.ui.cursor;
        if (cur === null) throw new Error('no cursor');
        expect(meets(g.mapView as IsoMapView, { x: cur.x, y: cur.y, z: g.ui.z }, r), `${keys.join('')} ×${k + 1}`).toBe(false);
      }
    }
  });

  it('with the Minimap setting off no boxes are drawn and nothing holds the cursor back', async () => {
    const g = await graphicsGame(false);
    expect(g.fortress.minimap.layout()).toBeNull();
  });
});
