import { describe, expect, it } from 'vitest';
import { ISO_AUTO_MIN_TILES, ISO_LEVEL_PX, ISO_TILE_H, ISO_TILE_W, ISO_ZOOM_LEVELS } from '@render/constants';
import { IsoCamera, autoZoom, cursorStep } from '@render/iso/camera';
import { IsoProjection, type Turn } from '@render/iso/projection';
import { ALL_TURNS } from './iso-test-map';

const MAP = { w: 96, h: 96, d: 48 };

function camera(turn: Turn, zoom = 1): IsoCamera {
  const c = new IsoCamera(MAP);
  c.resize(1000, 700);
  c.turn = turn;
  c.zoom = zoom;
  c.centreOn(40, 50, 20);
  return c;
}

const state = (c: IsoCamera): unknown => ({ fx: c.fx, fy: c.fy, z: c.z, turn: c.turn, zoom: c.zoom });

describe('T-930 the graphical camera', () => {
  it('comes back to where it was after four quarter turns, either way', () => {
    for (const d of [1, -1]) {
      const c = camera(0, 2);
      c.panPx(17, 5);
      const before = state(c);
      const at = c.screenOf(33.5, 41.5, 20);
      for (let k = 0; k < 4; k += 1) c.turnBy(d);
      expect(state(c)).toEqual(before);
      expect(c.screenOf(33.5, 41.5, 20)).toEqual(at);
    }
  });

  it('keeps the centre tile on the screen centre through a turn', () => {
    for (const turn of ALL_TURNS) {
      const c = camera(turn, 3);
      const tile = c.centreTile();
      c.turnBy(1);
      expect(c.centreTile()).toEqual(tile);
      const g = c.groundAt(c.viewW / 2, c.viewH / 2);
      expect([Math.floor(g.fx), Math.floor(g.fy)]).toEqual([tile.x, tile.y]);
    }
  });

  it('keeps the ground under the centre when the level changes; the picture moves by a level', () => {
    for (const turn of ALL_TURNS) {
      for (const zoom of ISO_ZOOM_LEVELS) {
        const c = camera(turn, zoom);
        const g0 = c.groundAt(c.viewW / 2, c.viewH / 2);
        const fixed = c.screenOf(10.5, 10.5, 5);
        c.changeZ(1);
        expect(c.z).toBe(21);
        const g1 = c.groundAt(c.viewW / 2, c.viewH / 2);
        expect(g1.fx).toBeCloseTo(g0.fx, 6);
        expect(g1.fy).toBeCloseTo(g0.fy, 6);
        // A point at a fixed height moves down by one level's height on screen.
        const moved = c.screenOf(10.5, 10.5, 5);
        expect(moved.x).toBe(fixed.x);
        expect(moved.y - fixed.y).toBe(ISO_LEVEL_PX * zoom);
      }
    }
  });

  it('keeps the point under the pointer when zooming, in and out, at every turn', () => {
    for (const turn of ALL_TURNS) {
      for (const at of [
        { x: 100, y: 80 },
        { x: 731, y: 512 },
        { x: 500, y: 350 },
      ]) {
        const c = camera(turn, 2);
        for (const delta of [1, 1, -1, -1, -1] as const) {
          const g = c.groundAt(at.x, at.y);
          const was = c.zoom;
          c.zoomAt(delta, at);
          expect(c.zoom).toBe(ISO_ZOOM_LEVELS[Math.max(0, Math.min(ISO_ZOOM_LEVELS.length - 1, ISO_ZOOM_LEVELS.indexOf(was) + delta))]);
          const s = c.screenOf(g.fx, g.fy, c.z);
          expect(Math.abs(s.x - at.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(s.y - at.y)).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('pans one tile along the screen arrow at any zoom and turn', () => {
    for (const turn of ALL_TURNS) {
      for (const zoom of [1, 3]) {
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const c = camera(turn, zoom);
          const a = c.screenOf(30.5, 30.5, 20);
          c.pan(dx, dy);
          const b = c.screenOf(30.5, 30.5, 20);
          expect({ x: a.x - b.x, y: a.y - b.y }).toEqual({ x: dx * ISO_TILE_W * zoom, y: dy * ISO_TILE_H * zoom });
          // A centre on a tile's middle stays on one.
          expect(c.fx % 1).toBeCloseTo(0.5, 9);
          expect(c.fy % 1).toBeCloseTo(0.5, 9);
        }
      }
    }
  });

  it('drags the ground with the pointer', () => {
    for (const turn of ALL_TURNS) {
      const c = camera(turn, 2);
      const g = c.groundAt(300, 200);
      c.panPx(40, -26);
      const s = c.screenOf(g.fx, g.fy, c.z);
      expect(Math.abs(s.x - 340)).toBeLessThanOrEqual(1);
      expect(Math.abs(s.y - 174)).toBeLessThanOrEqual(1);
    }
  });

  it('clamps the centre to the map and the level to its levels', () => {
    for (const turn of ALL_TURNS) {
      const c = camera(turn);
      for (let k = 0; k < 200; k += 1) c.pan(1, 1);
      expect(c.fx).toBeGreaterThanOrEqual(0.5);
      expect(c.fy).toBeGreaterThanOrEqual(0.5);
      expect(c.fx).toBeLessThanOrEqual(MAP.w - 0.5);
      expect(c.fy).toBeLessThanOrEqual(MAP.h - 0.5);
      c.panPx(-1e6, 3e5);
      expect(c.centreTile().x).toBeGreaterThanOrEqual(0);
      expect(c.centreTile().x).toBeLessThan(MAP.w);
      c.changeZ(100);
      expect(c.z).toBe(MAP.d - 1);
      c.changeZ(-1000);
      expect(c.z).toBe(0);
    }
  });

  it('round trips with the glyph camera, keeping the centre tile', () => {
    const c = new IsoCamera(MAP);
    for (const [camX, camY, cols, rows] of [
      [10, 20, 80, 45],
      [0, 0, 41, 23],
      [30, 12, 51, 30],
    ] as const) {
      c.fromGlyph(camX, camY, cols, rows);
      expect(c.centreTile()).toMatchObject({ x: camX + Math.floor(cols / 2), y: camY + Math.floor(rows / 2) });
      expect(c.toGlyph(cols, rows)).toEqual({ camX, camY });
    }
    for (const turn of ALL_TURNS) {
      const g = camera(turn, 2);
      g.panPx(57, 31);
      const tile = g.centreTile();
      const glyph = g.toGlyph(60, 33);
      const back = new IsoCamera(MAP);
      back.fromGlyph(glyph.camX, glyph.camY, 60, 33);
      expect(back.centreTile()).toMatchObject({ x: tile.x, y: tile.y });
    }
    // Near the map's edge the glyph view clamps as 23 clamps it.
    c.centreOn(2, 94, 5);
    expect(c.toGlyph(80, 45)).toEqual({ camX: 0, camY: MAP.h - 45 });
    c.centreOn(50, 50, 5);
    expect(c.toGlyph(200, 45)).toEqual({ camX: 0, camY: 50 - 22 });
  });

  it('steps the cursor along the diamond edges: ↑ top right, → bottom right, ↓ bottom left, ← top left', () => {
    for (const turn of ALL_TURNS) {
      const p = new IsoProjection(MAP.w, MAP.h, turn);
      const screenStep = (dx: number, dy: number): { x: number; y: number } => {
        const s = cursorStep(dx, dy, turn);
        const a = p.project(40.5, 40.5, 0);
        const b = p.project(40.5 + s.dx, 40.5 + s.dy, 0);
        return { x: Math.sign(b.sx - a.sx), y: Math.sign(b.sy - a.sy) };
      };
      expect(screenStep(0, -1)).toEqual({ x: 1, y: -1 });
      expect(screenStep(1, 0)).toEqual({ x: 1, y: 1 });
      expect(screenStep(0, 1)).toEqual({ x: -1, y: 1 });
      expect(screenStep(-1, 0)).toEqual({ x: -1, y: -1 });
    }
  });

  it('reaches every tile with the cursor arrows (no parity trap)', () => {
    for (const turn of ALL_TURNS) {
      const w = 9;
      const h = 6;
      const seen = new Set<number>([0]);
      const queue = [{ x: 0, y: 0 }];
      for (let q = queue.shift(); q !== undefined; q = queue.shift()) {
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const s = cursorStep(dx, dy, turn);
          expect(Math.abs(s.dx) + Math.abs(s.dy)).toBe(1);
          const x = q.x + s.dx;
          const y = q.y + s.dy;
          if (x < 0 || y < 0 || x >= w || y >= h || seen.has(y * w + x)) continue;
          seen.add(y * w + x);
          queue.push({ x, y });
        }
      }
      expect(seen.size).toBe(w * h);
    }
  });

  it('takes the Auto zoom as the largest scale keeping ISO_AUTO_MIN_TILES tiles across, else 1', () => {
    const across = (z: number): number => ISO_AUTO_MIN_TILES * ISO_TILE_W * z;
    expect(autoZoom(100)).toBe(1);
    expect(autoZoom(across(1))).toBe(1);
    expect(autoZoom(across(2) - 1)).toBe(1);
    expect(autoZoom(across(2))).toBe(2);
    expect(autoZoom(across(3) + 5)).toBe(3);
    expect(autoZoom(across(4) * 3)).toBe(4);
  });

  it('T-1041 opens Auto on a wide view: zoom 1 at 1280 px, 2 at 1920 px, 3 at 2560 px', () => {
    expect(autoZoom(1280)).toBe(1);
    expect(autoZoom(1535)).toBe(1);
    expect(autoZoom(1536)).toBe(2);
    expect(autoZoom(1920)).toBe(2);
    expect(autoZoom(2304)).toBe(3);
    expect(autoZoom(2560)).toBe(3);
  });
});
