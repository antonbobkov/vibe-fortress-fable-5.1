import { describe, expect, it } from 'vitest';
import { ISO_ZOOM_LEVELS } from '@render/constants';
import { IsoCamera } from '@render/iso/camera';
import { ISO_OBJECT_BASIS, ISO_TILE_BASIS, IsoProjection, toTurn, viewDelta, worldDelta } from '@render/iso/projection';
import { ALL_TURNS } from './iso-test-map';

describe('T-930 the steep projection', () => {
  it('has the basis of 23: a = (16, 12), b = (−16, 12), c = (0, −10), and things 15 px tall', () => {
    expect(ISO_TILE_BASIS).toEqual({ a: { x: 16, y: 12 }, b: { x: -16, y: 12 }, c: { x: 0, y: -10 } });
    expect(ISO_OBJECT_BASIS.c).toEqual({ x: 0, y: -15 });
    expect(ISO_OBJECT_BASIS.a).toEqual(ISO_TILE_BASIS.a);
  });

  it('turns tiles and continuous points both ways at every turn', () => {
    for (const turn of ALL_TURNS) {
      const p = new IsoProjection(5, 7, turn);
      expect([p.viewW, p.viewH]).toEqual(turn % 2 === 0 ? [5, 7] : [7, 5]);
      const seen = new Set<string>();
      for (let y = 0; y < 7; y += 1) {
        for (let x = 0; x < 5; x += 1) {
          const v = p.viewOf(x, y);
          expect(p.inView(v.u, v.v)).toBe(true);
          expect(p.worldOf(v.u, v.v)).toEqual({ x, y });
          seen.add(`${v.u},${v.v}`);
          // A tile's middle goes to its view tile's middle.
          const c = p.viewOfC(x + 0.5, y + 0.5);
          expect([c.u, c.v]).toEqual([v.u + 0.5, v.v + 0.5]);
        }
      }
      expect(seen.size).toBe(35);
      for (const [fx, fy] of [
        [0, 0],
        [1.25, 3.5],
        [4.99, 6.01],
      ] as const) {
        const v = p.viewOfC(fx, fy);
        const w = p.worldOfC(v.u, v.v);
        expect(w.x).toBeCloseTo(fx, 9);
        expect(w.y).toBeCloseTo(fy, 9);
      }
    }
  });

  it('projects and unprojects round trip on every plane at every turn', () => {
    for (const turn of ALL_TURNS) {
      const p = new IsoProjection(30, 20, turn);
      for (const [fx, fy, h] of [
        [0, 0, 0],
        [3.5, 7.25, 4],
        [29.9, 19.1, 12.5],
        [12, 3, -2],
      ] as const) {
        const s = p.project(fx, fy, h);
        const g = p.unproject(s.sx, s.sy, h);
        expect(g.fx).toBeCloseTo(fx, 9);
        expect(g.fy).toBeCloseTo(fy, 9);
      }
    }
  });

  it('draws by the formula of 23: sx = (u − v)·16, sy = (u + v)·12 − h·10', () => {
    const p = new IsoProjection(10, 10, 0);
    expect(p.projectView(3, 1, 2)).toEqual({ sx: 32, sy: 28 });
    expect(p.project(3, 1, 2)).toEqual({ sx: 32, sy: 28 });
  });

  it('turns the map clockwise on screen by +1', () => {
    // World +x runs to the lower right unturned, to the lower left after a quarter turn.
    const dir = (turn: 0 | 1 | 2 | 3): { sx: number; sy: number } => {
      const p = new IsoProjection(10, 10, turn);
      const a = p.project(5, 5, 0);
      const b = p.project(6, 5, 0);
      return { sx: Math.sign(b.sx - a.sx), sy: Math.sign(b.sy - a.sy) };
    };
    expect(dir(0)).toEqual({ sx: 1, sy: 1 });
    expect(dir(1)).toEqual({ sx: -1, sy: 1 });
    expect(dir(2)).toEqual({ sx: -1, sy: -1 });
    expect(dir(3)).toEqual({ sx: 1, sy: -1 });
  });

  it('inverts its turn deltas and normalises turns', () => {
    for (const turn of ALL_TURNS) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-2, 3],
      ] as const) {
        const v = viewDelta(dx, dy, turn);
        expect(worldDelta(v.du, v.dv, turn)).toEqual({ dx, dy });
      }
    }
    expect([toTurn(-1), toTurn(4), toTurn(7)]).toEqual([3, 0, 3]);
  });

  it('round trips through the camera at every turn and zoom, tile corners on whole pixels', () => {
    for (const turn of ALL_TURNS) {
      for (const zoom of ISO_ZOOM_LEVELS) {
        const cam = new IsoCamera({ w: 40, h: 30, d: 20 });
        cam.resize(801, 603);
        cam.turn = turn;
        cam.zoom = zoom;
        cam.centreOn(17, 9, 6);
        cam.panPx(13, -7);
        for (const [fx, fy, h] of [
          [17.5, 9.5, 6],
          [3.2, 28.7, 9],
          [0, 0, 2],
        ] as const) {
          const s = cam.screenOf(fx, fy, h);
          const g = cam.groundAt(s.x, s.y, h);
          expect(g.fx).toBeCloseTo(fx, 6);
          expect(g.fy).toBeCloseTo(fy, 6);
        }
        for (const [x, y, z] of [
          [4, 5, 6],
          [39, 0, 7],
        ] as const) {
          const s = cam.screenOf(x, y, z);
          expect(Number.isInteger(s.x) && Number.isInteger(s.y)).toBe(true);
        }
      }
    }
  });
});
