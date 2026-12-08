/**
 * The graphical map's draw order (23 § Graphical mode › Draw order): painter's order, back to front.
 *
 * Levels are drawn bottom to top; within a level, tiles by `u + v` (the screen row of their
 * diamonds), ties by `u`; within a tile, its layers in `TileLayer` order. For unit cubes in this
 * projection the order is exact: a block can only cover what lies behind it, at a smaller
 * `u + v` on its own level or on a level below.
 *
 * A thing standing on a tile is drawn in the object basis, `ISO_OBJECT_PX` tall, and so reaches
 * above its level. Tiles drawn after it that it overlaps on screen are either in front of it (they
 * must cover it) or behind and above it (it must cover them). A renderer that draws the static
 * terrain first and the things over it redraws the occluders, the tiles in front, after them.
 */

import { ISO_OBJECT_BASIS, ISO_TILE_BASIS, type IsoBasis, type Vec2 } from './projection';

/**
 * The layers of one tile, in the order they are drawn. The cursor, the hover outline and the
 * marks are not tile layers: they are drawn last, over everything.
 */
export enum TileLayer {
  Terrain = 0,
  Fluid = 1,
  /** Designations, zones and the other tints of 23 § Graphical mode › Overlays, on the ground. */
  Overlay = 2,
  Item = 3,
  Building = 4,
  Plant = 5,
  Creature = 6,
  Projectile = 7,
  Effect = 8,
}

/** How many `TileLayer`s there are. */
export const TILE_LAYERS = 9;

/** A view step from a tile to another: `du`, `dv` and levels up. */
export interface ViewOffset {
  readonly du: number;
  readonly dv: number;
  readonly dk: number;
}

/** Draw-order keys over a `w × h` map: the same strides at every turn. */
export class DrawOrder {
  private readonly diagStride: number;
  private readonly levelStride: number;

  constructor(w: number, h: number) {
    const side = Math.max(w, h);
    this.diagStride = side * TILE_LAYERS;
    this.levelStride = 2 * side * this.diagStride;
  }

  /** The key of view tile `(u, v)` on level `k`: its terrain's key. */
  tile(u: number, v: number, k: number): number {
    return k * this.levelStride + (u + v) * this.diagStride + u * TILE_LAYERS;
  }

  /** The key of one layer of a tile; things of one layer on one tile keep the order they were listed in (a stable sort). */
  thing(u: number, v: number, k: number, layer: TileLayer): number {
    return this.tile(u, v, k) + layer;
  }
}

/** The six screen points of a box: the base diamond of view tile `(du, dv)` on plane `z0` and the same lifted by `liftPx`. */
function boxPoints(basis: IsoBasis, du: number, dv: number, z0: number, liftPx: number): Vec2[] {
  const out: Vec2[] = [];
  for (const [cu, cv] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ] as const) {
    const u = du + cu;
    const v = dv + cv;
    const x = u * basis.a.x + v * basis.b.x + z0 * basis.c.x;
    const y = u * basis.a.y + v * basis.b.y + z0 * basis.c.y;
    out.push({ x, y }, { x, y: y - liftPx });
  }
  return out;
}

/**
 * Whether two such boxes overlap on screen with some area. Every edge of their outlines runs along
 * `a`, along `b` or straight up, so the separating axes are those three edges' normals.
 */
function overlaps(p: readonly Vec2[], q: readonly Vec2[]): boolean {
  const { a, b } = ISO_TILE_BASIS;
  const axes: Vec2[] = [
    { x: -a.y, y: a.x },
    { x: -b.y, y: b.x },
    { x: 1, y: 0 },
  ];
  for (const n of axes) {
    let pLo = Infinity;
    let pHi = -Infinity;
    let qLo = Infinity;
    let qHi = -Infinity;
    for (const s of p) {
      const d = s.x * n.x + s.y * n.y;
      pLo = Math.min(pLo, d);
      pHi = Math.max(pHi, d);
    }
    for (const s of q) {
      const d = s.x * n.x + s.y * n.y;
      qLo = Math.min(qLo, d);
      qHi = Math.max(qHi, d);
    }
    if (Math.min(pHi, qHi) - Math.max(pLo, qLo) <= 1e-9) return false;
  }
  return true;
}

/**
 * The occluders of a thing standing on a tile, by the geometry: the tiles in front of it on its
 * level (`du ≥ 0`, `dv ≥ 0`, not its own) whose block would cover part of its `ISO_OBJECT_PX` box
 * on screen, in draw order. They come out as the three tiles `(+1, 0)`, `(0, +1)` and `(+1, +1)`.
 * A thing below the view's level needs no more: the levels above it are drawn after it.
 */
function sameLevelOccluders(): readonly ViewOffset[] {
  const thing = boxPoints(ISO_TILE_BASIS, 0, 0, 0, -ISO_OBJECT_BASIS.c.y);
  const out: ViewOffset[] = [];
  const reach = 4;
  for (let s = 1; s <= 2 * reach; s += 1) {
    for (let du = 0; du <= s; du += 1) {
      const dv = s - du;
      if (du > reach || dv > reach) continue;
      if (overlaps(thing, boxPoints(ISO_TILE_BASIS, du, dv, 0, -ISO_TILE_BASIS.c.y))) out.push({ du, dv, dk: 0 });
    }
  }
  return out;
}

/**
 * The tiles a moving picture is covered again by after it is drawn: the solid blocks, buildings
 * and trees on these offsets from its tile, on its level (23 § Graphical mode › Draw order).
 */
export const OCCLUDERS: readonly ViewOffset[] = sameLevelOccluders();
