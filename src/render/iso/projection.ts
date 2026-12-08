/**
 * The graphical map's projection: the steep diagonal camera of 23 § Graphical mode › Projection.
 *
 * Three frames of reference:
 *
 * - **world**: tile `(x, y)` on level `z`; a continuous point `(fx, fy)` lies in tile
 *   `(floor(fx), floor(fy))`, and a height `h` in levels is the plane at the bottom of level `h`
 *   (a floor at `z` lies on plane `z`, a wall at `z` has its top on plane `z + 1`);
 * - **view**: the world turned by the camera's quarter turn, `(u, v)` with `u` running to the
 *   screen's lower right and `v` to its lower left;
 * - **world px**: pixels at zoom 1 with no camera, `u·a + v·b + h·c` over the basis below. The
 *   camera (`camera.ts`) moves and scales them onto the screen.
 *
 * The basis is integral, so a tile's corners on a whole plane land on whole pixels.
 */

import { ISO_LEVEL_PX, ISO_OBJECT_PX, ISO_TILE_H, ISO_TILE_W } from '../constants';

/** A quarter turn of the camera: 0 is the world unturned; each step turns the map 90° clockwise on screen. */
export type Turn = 0 | 1 | 2 | 3;

/** The four turns, in order. */
export const TURNS: readonly Turn[] = [0, 1, 2, 3];

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/** A projection basis: the screen step of one unit along `u`, along `v` and one level up. */
export interface IsoBasis {
  readonly a: Vec2;
  readonly b: Vec2;
  readonly c: Vec2;
}

/** The terrain basis: `a = (16, 12)` per `u`, `b = (−16, 12)` per `v`, `c = (0, −10)` per level. */
export const ISO_TILE_BASIS: IsoBasis = {
  a: { x: ISO_TILE_W / 2, y: ISO_TILE_H / 2 },
  b: { x: -ISO_TILE_W / 2, y: ISO_TILE_H / 2 },
  c: { x: 0, y: -ISO_LEVEL_PX },
};

/** The object basis: the terrain basis with things standing `ISO_OBJECT_PX` tall. */
export const ISO_OBJECT_BASIS: IsoBasis = {
  a: ISO_TILE_BASIS.a,
  b: ISO_TILE_BASIS.b,
  c: { x: 0, y: -ISO_OBJECT_PX },
};

/** Normalises any integer to a turn. */
export function toTurn(n: number): Turn {
  return (((n % 4) + 4) % 4) as Turn;
}

/** The view's step for one world step `(dx, dy)` under a turn (the linear part of the turn); `0 - n` keeps zeros positive. */
export function viewDelta(dx: number, dy: number, turn: Turn): { du: number; dv: number } {
  switch (turn) {
    case 1:
      return { du: 0 - dy, dv: dx };
    case 2:
      return { du: 0 - dx, dv: 0 - dy };
    case 3:
      return { du: dy, dv: 0 - dx };
    case 0:
      return { du: dx, dv: dy };
  }
}

/** The world's step for one view step `(du, dv)` under a turn: the inverse of `viewDelta`. */
export function worldDelta(du: number, dv: number, turn: Turn): { dx: number; dy: number } {
  switch (turn) {
    case 1:
      return { dx: dv, dy: 0 - du };
    case 2:
      return { dx: 0 - du, dy: 0 - dv };
    case 3:
      return { dx: 0 - dv, dy: du };
    case 0:
      return { dx: du, dy: dv };
  }
}

/**
 * The projection of a `w × h` map under one turn. Immutable: a camera holds one per turn.
 *
 * Tile functions (`viewOf`, `worldOf`) map whole tiles to whole tiles; the `C` functions map
 * continuous points, so a tile's corner `(x, y)` goes to a view corner and its middle
 * `(x + 0.5, y + 0.5)` to the view tile's middle.
 */
export class IsoProjection {
  /** The view's extent along `u` and along `v`: the map's sides, swapped on an odd turn. */
  readonly viewW: number;
  readonly viewH: number;

  constructor(
    readonly w: number,
    readonly h: number,
    readonly turn: Turn = 0,
    readonly basis: IsoBasis = ISO_TILE_BASIS,
  ) {
    this.viewW = turn % 2 === 0 ? w : h;
    this.viewH = turn % 2 === 0 ? h : w;
  }

  /** The same map under another turn. */
  turned(turn: Turn): IsoProjection {
    return turn === this.turn ? this : new IsoProjection(this.w, this.h, turn, this.basis);
  }

  /** The view tile of world tile `(x, y)`. */
  viewOf(x: number, y: number): { u: number; v: number } {
    const { w, h } = this;
    switch (this.turn) {
      case 1:
        return { u: h - 1 - y, v: x };
      case 2:
        return { u: w - 1 - x, v: h - 1 - y };
      case 3:
        return { u: y, v: w - 1 - x };
      case 0:
        return { u: x, v: y };
    }
  }

  /** The world tile of view tile `(u, v)`. */
  worldOf(u: number, v: number): { x: number; y: number } {
    const { w, h } = this;
    switch (this.turn) {
      case 1:
        return { x: v, y: h - 1 - u };
      case 2:
        return { x: w - 1 - u, y: h - 1 - v };
      case 3:
        return { x: w - 1 - v, y: u };
      case 0:
        return { x: u, y: v };
    }
  }

  /** The view point of a continuous world point. */
  viewOfC(fx: number, fy: number): { u: number; v: number } {
    const { w, h } = this;
    switch (this.turn) {
      case 1:
        return { u: h - fy, v: fx };
      case 2:
        return { u: w - fx, v: h - fy };
      case 3:
        return { u: fy, v: w - fx };
      case 0:
        return { u: fx, v: fy };
    }
  }

  /** The continuous world point of a view point. */
  worldOfC(u: number, v: number): { x: number; y: number } {
    const { w, h } = this;
    switch (this.turn) {
      case 1:
        return { x: v, y: h - u };
      case 2:
        return { x: w - u, y: h - v };
      case 3:
        return { x: w - v, y: u };
      case 0:
        return { x: u, y: v };
    }
  }

  /** Whether view tile `(u, v)` lies on the map. */
  inView(u: number, v: number): boolean {
    return u >= 0 && v >= 0 && u < this.viewW && v < this.viewH;
  }

  /** World px of view point `(u, v)` at height `z` (levels). */
  projectView(u: number, v: number, z: number): { sx: number; sy: number } {
    const { a, b, c } = this.basis;
    return { sx: u * a.x + v * b.x + z * c.x, sy: u * a.y + v * b.y + z * c.y };
  }

  /** World px of the continuous world point `(x, y)` at height `z`. */
  project(x: number, y: number, z: number): { sx: number; sy: number } {
    const p = this.viewOfC(x, y);
    return this.projectView(p.u, p.v, z);
  }

  /** The view point on the plane at height `plane` that world px `(sx, sy)` shows. */
  unprojectView(sx: number, sy: number, plane: number): { u: number; v: number } {
    const { a, b, c } = this.basis;
    const X = sx - plane * c.x;
    const Y = sy - plane * c.y;
    const det = a.x * b.y - a.y * b.x;
    return { u: (X * b.y - Y * b.x) / det, v: (a.x * Y - a.y * X) / det };
  }

  /** The continuous world point on the plane at height `plane` that world px `(sx, sy)` shows. */
  unproject(sx: number, sy: number, plane: number): { fx: number; fy: number } {
    const p = this.unprojectView(sx, sy, plane);
    const q = this.worldOfC(p.u, p.v);
    return { fx: q.x, fy: q.y };
  }

  /** The view step `(du, dv)` that moves the projection by world px `(sx, sy)` on one plane. */
  viewStepOfPx(sx: number, sy: number): { du: number; dv: number } {
    // On plane 0 the unprojection is linear: world px (0, 0) is view (0, 0).
    const p = this.unprojectView(sx, sy, 0);
    return { du: p.u, dv: p.v };
  }
}
