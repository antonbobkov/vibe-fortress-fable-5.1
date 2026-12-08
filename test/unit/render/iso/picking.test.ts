import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { IsoCamera } from '@render/iso/camera';
import { CUT_SEEN, CUT_TOP, CUT_U_FACE, CUT_V_FACE, IsoCut, isBlock, levelsDrawn } from '@render/iso/cut';
import { DrawOrder } from '@render/iso/order';
import { pickSprite, pickTile, type SpriteBox } from '@render/iso/picking';
import type { Turn } from '@render/iso/projection';
import { ALL_TURNS, IsoTestMap, topMiddle } from './iso-test-map';

const Z = 6;

function cameraOn(map: IsoTestMap, x: number, y: number, turn: Turn, zoom = 1): IsoCamera {
  const c = new IsoCamera(map);
  c.resize(640, 480);
  c.turn = turn;
  c.zoom = zoom;
  c.centreOn(x, y, Z);
  return c;
}

type Pt = { x: number; y: number };

function inConvex(p: Pt, poly: readonly Pt[]): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i] as Pt;
    const b = poly[(i + 1) % poly.length] as Pt;
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (Math.abs(cross) < 1e-9) return false;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/** The reference: every surface the cut draws, in draw order; the one on top at a pixel is the last that covers it. */
function painter(map: IsoTestMap, cam: IsoCamera): (px: number, py: number) => { x: number; y: number; z: number } | null {
  const proj = cam.projection;
  const cut = new IsoCut(map);
  cut.setView(cam.z, cam.turn);
  const order = new DrawOrder(map.w, map.h);
  const at = (u: number, v: number, h: number): Pt => cam.toScreen(proj.projectView(u, v, h).sx, proj.projectView(u, v, h).sy);
  // Each surface with the view-level tile it answers: its own column, or for a face below the view's
  // level the open column it looks into.
  const surfaces: { key: number; polys: { poly: Pt[]; x: number; y: number }[] }[] = [];
  const { from, to } = levelsDrawn(cam.z);
  for (let k = from; k <= to; k += 1) {
    for (let v = 0; v < proj.viewH; v += 1) {
      for (let u = 0; u < proj.viewW; u += 1) {
        const t = proj.worldOf(u, v);
        const m = cut.mask(t.x, t.y, k);
        if (m === 0) continue;
        const i = map.index(t.x, t.y, k);
        const polys: { poly: Pt[]; x: number; y: number }[] = [];
        const face = (nu: number, nv: number): { x: number; y: number } => (k < cam.z && proj.inView(nu, nv) ? proj.worldOf(nu, nv) : t);
        if (isBlock(map, i)) {
          if ((m & CUT_TOP) !== 0) polys.push({ poly: [at(u, v, k + 1), at(u + 1, v, k + 1), at(u + 1, v + 1, k + 1), at(u, v + 1, k + 1)], ...t });
          if ((m & CUT_U_FACE) !== 0) polys.push({ poly: [at(u + 1, v, k + 1), at(u + 1, v + 1, k + 1), at(u + 1, v + 1, k), at(u + 1, v, k)], ...face(u + 1, v) });
          if ((m & CUT_V_FACE) !== 0) polys.push({ poly: [at(u, v + 1, k + 1), at(u + 1, v + 1, k + 1), at(u + 1, v + 1, k), at(u, v + 1, k)], ...face(u, v + 1) });
        } else if ((m & CUT_SEEN) !== 0 && (map.kindAt(i) !== TileKind.Open || map.fluidAt(i) > 0)) {
          polys.push({ poly: [at(u, v, k), at(u + 1, v, k), at(u + 1, v + 1, k), at(u, v + 1, k)], ...t });
        }
        if (polys.length > 0) surfaces.push({ key: order.tile(u, v, k), polys });
      }
    }
  }
  surfaces.sort((a, b) => b.key - a.key);
  return (px, py) => {
    for (const f of surfaces) {
      const hit = f.polys.find((p) => inConvex({ x: px, y: py }, p.poly));
      if (hit !== undefined) return { x: hit.x, y: hit.y, z: cam.z };
    }
    return null;
  };
}

/** A small deterministic map of rock, rooms, shafts, glass, water and unexplored tiles. */
function randomMap(seed: number): IsoTestMap {
  let s = seed;
  const rnd = (): number => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const m = IsoTestMap.ground(9, 8, Z + 3, Z);
  for (let z = Z - 5; z <= Z + 1; z += 1) {
    for (let y = 0; y < m.h; y += 1) {
      for (let x = 0; x < m.w; x += 1) {
        const r = rnd();
        if (r < 0.3) m.set(x, y, z, TileKind.Open);
        else if (r < 0.4) m.set(x, y, z, TileKind.Floor);
        else if (r < 0.45) m.glassFloor(x, y, z);
        else if (r < 0.5) m.set(x, y, z, TileKind.Open).water(x, y, z, 3);
        else if (r < 0.55) m.hide(x, y, z);
        else if (r < 0.6) m.set(x, y, z, TileKind.Ramp);
        else if (r < 0.65) m.set(x, y, z, TileKind.Fortification);
      }
    }
  }
  return m;
}

describe('T-930 picking', () => {
  it('picks a wall by every pixel of its top and faces, not the floor around it, at every turn and zoom', () => {
    const m = IsoTestMap.ground(12, 12, 16, Z);
    m.set(5, 5, Z, TileKind.Wall);
    for (const turn of ALL_TURNS) {
      for (const zoom of [1, 2, 4]) {
        const cam = cameraOn(m, 5, 5, turn, zoom);
        const painted = painter(m, cam);
        const mid = topMiddle(cam, 5, 5, Z + 1);
        expect(pickTile(mid.x, mid.y, cam, m)).toEqual({ x: 5, y: 5, z: Z });
        // Sample the wall's whole outline: the top diamond and the two faces under it.
        let hits = 0;
        for (let dy = -12 * zoom + 1; dy < 22 * zoom; dy += 1) {
          for (let dx = -16 * zoom + 1; dx < 16 * zoom; dx += 2) {
            const px = mid.x + dx + 0.3;
            const py = mid.y + dy + 0.3;
            const want = painted(px, py);
            if (want === null || want.x !== 5 || want.y !== 5) continue;
            expect(pickTile(px, py, cam, m), `turn ${turn} zoom ${zoom} at ${dx},${dy}`).toEqual({ x: 5, y: 5, z: Z });
            hits += 1;
          }
        }
        expect(hits).toBeGreaterThan(300 * zoom * zoom);
        // The floor next to it is still the floor.
        const beside = topMiddle(cam, 8, 5, Z);
        expect(pickTile(beside.x, beside.y, cam, m)).toEqual({ x: 8, y: 5, z: Z });
      }
    }
  });

  it('answers a click down a pit with the open tile on the view level above the floor seen', () => {
    const m = IsoTestMap.ground(16, 16, 16, Z);
    m.fill(4, 4, Z - 3, 11, 11, Z, TileKind.Open);
    m.fill(4, 4, Z - 3, 11, 11, Z - 3, TileKind.Floor);
    for (const turn of ALL_TURNS) {
      const cam = cameraOn(m, 8, 8, turn, 2);
      for (const [x, y] of [
        [6, 6],
        [9, 7],
        [7, 9],
      ] as const) {
        const p = topMiddle(cam, x, y, Z - 3);
        expect(painter(m, cam)(p.x, p.y)).toEqual({ x, y, z: Z });
        expect(pickTile(p.x, p.y, cam, m)).toEqual({ x, y, z: Z });
      }
    }
  });

  it('picks a one-tile shaft by every pixel of its mouth', () => {
    const m = IsoTestMap.ground(10, 10, 16, Z);
    m.fill(5, 5, Z - 4, 5, 5, Z, TileKind.Open);
    m.set(5, 5, Z - 4, TileKind.Floor);
    for (const turn of ALL_TURNS) {
      const cam = cameraOn(m, 5, 5, turn, 3);
      // The bottom is hidden by the shaft's front rim; what shows in its mouth is its back walls'
      // faces, and they answer the shaft's tile.
      const painted = painter(m, cam);
      const o = cam.projection.viewOf(5, 5);
      let checked = 0;
      for (let a = 0.05; a < 1; a += 0.1) {
        for (let b = 0.05; b < 1; b += 0.1) {
          const f = cam.projection.projectView(o.u + a, o.v + b, Z);
          const p = cam.toScreen(f.sx, f.sy);
          expect(painted(p.x + 0.13, p.y + 0.17)).toEqual({ x: 5, y: 5, z: Z });
          expect(pickTile(p.x + 0.13, p.y + 0.17, cam, m)).toEqual({ x: 5, y: 5, z: Z });
          checked += 1;
        }
      }
      expect(checked).toBe(100);
    }
  });

  it('picks a glass floor, not what shows through it', () => {
    const m = IsoTestMap.ground(10, 10, 16, Z);
    m.fill(2, 2, Z - 2, 7, 7, Z, TileKind.Open);
    m.fill(2, 2, Z - 2, 7, 7, Z - 2, TileKind.Floor);
    m.glassFloor(4, 4, Z);
    for (const turn of ALL_TURNS) {
      const cam = cameraOn(m, 4, 4, turn, 2);
      const p = topMiddle(cam, 4, 4, Z);
      expect(pickTile(p.x, p.y, cam, m)).toEqual({ x: 4, y: 4, z: Z });
    }
  });

  it('answers the view-level tile under the pointer over empty depths, and null off the map', () => {
    const m = new IsoTestMap(10, 10, 16);
    for (const turn of ALL_TURNS) {
      const cam = cameraOn(m, 5, 5, turn, 1);
      const p = topMiddle(cam, 3, 7, Z);
      expect(pickTile(p.x, p.y, cam, m)).toEqual({ x: 3, y: 7, z: Z });
      const off = cam.screenOf(-3, -3, Z);
      expect(pickTile(off.x, off.y, cam, m)).toBeNull();
    }
  });

  it('agrees with the painted picture on a jumbled map, at every turn and zoom', () => {
    for (const seed of [7, 99, 2024]) {
      const m = randomMap(seed);
      for (const turn of ALL_TURNS) {
        for (const zoom of [1, 2]) {
          const cam = cameraOn(m, 4, 4, turn, zoom);
          const cut = new IsoCut(m);
          cut.setView(cam.z, cam.turn);
          const painted = painter(m, cam);
          let checked = 0;
          for (let py = 0.37; py < cam.viewH; py += 7) {
            for (let px = 0.41; px < cam.viewW; px += 5) {
              const want = painted(px, py);
              if (want === null) continue;
              expect(pickTile(px, py, cam, m, cut), `seed ${seed} turn ${turn} zoom ${zoom} at ${px},${py}`).toEqual(want);
              checked += 1;
            }
          }
          expect(checked).toBeGreaterThan(200);
        }
      }
    }
  });

  it('picks the topmost sprite: the largest key, the last listed of equal keys, only opaque pixels', () => {
    const box = (x: number, key: number, target: string, opaque?: (dx: number, dy: number) => boolean): SpriteBox<string> => ({
      x,
      y: 0,
      w: 10,
      h: 10,
      key,
      target,
      ...(opaque === undefined ? {} : { opaqueAt: opaque }),
    });
    const boxes = [box(0, 5, 'back'), box(4, 9, 'front'), box(4, 9, 'later'), box(2, 20, 'holey', (dx) => dx >= 5)];
    expect(pickSprite(1, 1, boxes)).toBe('back');
    expect(pickSprite(5, 1, boxes)).toBe('later');
    expect(pickSprite(8, 1, boxes)).toBe('holey');
    expect(pickSprite(30, 1, boxes)).toBeNull();
    expect(pickSprite(1, 1, [])).toBeNull();
  });
});
