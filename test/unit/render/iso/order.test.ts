import { describe, expect, it } from 'vitest';
import { ISO_TILE_BASIS } from '@render/iso/projection';
import { DrawOrder, REDRAW_REACH, TILE_LAYERS, TileLayer } from '@render/iso/order';

interface Cube {
  u: number;
  v: number;
  k: number;
}

/** A unit cube's outline on screen, as the range of its corners along each edge normal. */
function overlapOnScreen(p: Cube, q: Cube): boolean {
  const { ax, ay, bx, by, cx, cy } = ISO_TILE_BASIS;
  const corners = (t: Cube): { x: number; y: number }[] => {
    const out: { x: number; y: number }[] = [];
    for (const du of [0, 1]) {
      for (const dv of [0, 1]) {
        for (const dk of [0, 1]) {
          const u = t.u + du;
          const v = t.v + dv;
          const k = t.k + dk;
          out.push({ x: u * ax + v * bx + k * cx, y: u * ay + v * by + k * cy });
        }
      }
    }
    return out;
  };
  const pc = corners(p);
  const qc = corners(q);
  for (const n of [
    { x: -ay, y: ax },
    { x: -by, y: bx },
    { x: 1, y: 0 },
  ]) {
    const range = (pts: { x: number; y: number }[]): [number, number] => {
      const d = pts.map((s) => s.x * n.x + s.y * n.y);
      return [Math.min(...d), Math.max(...d)];
    };
    const [p0, p1] = range(pc);
    const [q0, q1] = range(qc);
    if (Math.min(p1, q1) - Math.max(p0, q0) <= 1e-9) return false;
  }
  return true;
}

describe('T-930 the draw order', () => {
  it('draws levels bottom to top, then u + v, then u', () => {
    const o = new DrawOrder(10, 10);
    expect(o.tile(9, 9, 2)).toBeLessThan(o.tile(0, 0, 3));
    expect(o.tile(9, 0, 2)).toBeLessThan(o.tile(2, 8, 2));
    expect(o.tile(0, 5, 2)).toBeLessThan(o.tile(1, 4, 2));
    expect(o.tile(1, 4, 2)).toBeLessThan(o.tile(0, 6, 2));
  });

  it('is exact for unit cubes: of two that overlap on screen, the one in front draws later', () => {
    const o = new DrawOrder(5, 5);
    const cubes: Cube[] = [];
    for (let k = 0; k < 3; k += 1) for (let v = 0; v < 5; v += 1) for (let u = 0; u < 5; u += 1) cubes.push({ u, v, k });
    let pairs = 0;
    for (const p of cubes) {
      for (const q of cubes) {
        if (p === q || !overlapOnScreen(p, q)) continue;
        // Disjoint cubes are split by a plane across one axis; the one on the viewer's side (larger u, v or k) is in front.
        const pFront = p.u >= q.u + 1 || p.v >= q.v + 1 || p.k >= q.k + 1;
        const qFront = q.u >= p.u + 1 || q.v >= p.v + 1 || q.k >= p.k + 1;
        expect(pFront !== qFront, `${JSON.stringify(p)} ${JSON.stringify(q)}`).toBe(true);
        if (pFront) expect(o.tile(p.u, p.v, p.k)).toBeGreaterThan(o.tile(q.u, q.v, q.k));
        pairs += 1;
      }
    }
    expect(pairs).toBeGreaterThan(100);
  });

  it('draws a tile\'s layers in the order of 23, all before the next tile', () => {
    const o = new DrawOrder(8, 8);
    const order = [
      TileLayer.Terrain,
      TileLayer.Fluid,
      TileLayer.Overlay,
      TileLayer.Item,
      TileLayer.Building,
      TileLayer.Plant,
      TileLayer.Creature,
      TileLayer.Projectile,
      TileLayer.Effect,
    ];
    expect(order.length).toBe(TILE_LAYERS);
    const keys = order.map((l) => o.thing(3, 4, 1, l));
    expect([...keys].sort((p, q) => p - q)).toEqual(keys);
    expect(new Set(keys).size).toBe(TILE_LAYERS);
    expect(o.thing(3, 4, 1, TileLayer.Terrain)).toBe(o.tile(3, 4, 1));
    expect(o.thing(3, 4, 1, TileLayer.Effect)).toBeLessThan(o.tile(4, 3, 1));
    expect(o.thing(7, 7, 1, TileLayer.Effect)).toBeLessThan(o.tile(0, 0, 2));
  });

  it('reaches by the geometry every tile drawn after a thing whose static pictures may overlap it: the three block occluders of 23 and the tall pictures further in front', () => {
    const o = new DrawOrder(64, 64);
    const at = (du: number, dv: number): boolean => REDRAW_REACH.some((r) => r.du === du && r.dv === dv && r.dk === 0);
    // The blocks that cover a thing: (u + 1, v), (u, v + 1), (u + 1, v + 1).
    expect([at(1, 0), at(0, 1), at(1, 1)]).toEqual([true, true, true]);
    // Its own row to the right; a tree four rows in front; not five.
    expect([at(1, -1), at(2, 2), at(5, 0)]).toEqual([true, true, false]);
    // Every one is drawn after the thing's tile, in draw order, and none behind it.
    for (const r of REDRAW_REACH) expect(o.tile(10 + r.du, 10 + r.dv, 1)).toBeGreaterThan(o.tile(10, 10, 1));
    const keys = REDRAW_REACH.map((r) => o.tile(10 + r.du, 10 + r.dv, 1));
    expect([...keys].sort((p, q) => p - q)).toEqual(keys);
  });
});
