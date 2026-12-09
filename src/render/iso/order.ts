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
 * pictures first and the moving things over them draws the occluders in front of a moving thing
 * again among them, each in its own place in this order and only within the thing's box.
 */

import { ISO_OBJECT_BASIS, ISO_TILE_BASIS } from './projection';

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

/** How many levels a static picture may reach above its tile's floor (a tree into the level above), and how many px to its sides. */
export const REACH_UP_LEVELS = 3;
export const REACH_SIDE_PX = 24;

/**
 * How far a picture of a static layer may reach to either side of its anchor, world px: three
 * quarters of a tile. A level's standing pictures are drawn chunk by chunk, the chunks in painter's
 * order of their nearest corner, so two tiles of different chunks can be drawn against painter's
 * order: side by side on one screen row, neither in front of the other (a tile across the seam at
 * `(−1, +1)` or `(+1, −1)`, a tile apart), or on different rows at least three half-tiles apart
 * (`(+1, −2)`, `(−2, +1)` or further), twice this reach. So two static pictures that keep within it
 * never overlap where one should cover the other and their chunks draw them the other way; a
 * picture that reaches further is drawn with the moving pictures.
 */
export const STATIC_REACH_PX = (ISO_TILE_BASIS.a.x * 3) / 2;

/**
 * The tiles whose static pictures may overlap a thing standing on a tile and are drawn after it,
 * by the screen boxes: the thing's (its diamond and `ISO_OBJECT_PX` above it) against each other
 * tile's (its diamond, {@link REACH_UP_LEVELS} levels above it, {@link REACH_SIDE_PX} to each side),
 * for every tile on its level whose key is greater (a row in front, or its own row to the right).
 * They include the three tiles whose blocks cover a thing, `(+1, 0)`, `(0, +1)` and `(+1, +1)`; a
 * tall tree up to four rows in front reaches it too. A thing below the view's level needs no more:
 * the levels above it are drawn after it.
 */
function redrawReach(): readonly ViewOffset[] {
  const halfW = ISO_TILE_BASIS.a.x;
  const halfH = ISO_TILE_BASIS.a.y;
  const thing = { x0: -halfW, x1: halfW, y0: -halfH + ISO_OBJECT_BASIS.c.y, y1: halfH };
  const out: ViewOffset[] = [];
  for (let row = 0; row <= 16; row += 1) {
    for (let du = -16; du <= row + 16; du += 1) {
      const dv = row - du;
      if (row === 0 && du <= 0) continue;
      const cx = (du - dv) * halfW;
      const cy = row * halfH;
      const other = { x0: cx - halfW - REACH_SIDE_PX, x1: cx + halfW + REACH_SIDE_PX, y0: cy - halfH + REACH_UP_LEVELS * ISO_TILE_BASIS.c.y, y1: cy + halfH };
      if (Math.min(thing.x1, other.x1) - Math.max(thing.x0, other.x0) > 0 && Math.min(thing.y1, other.y1) - Math.max(thing.y0, other.y0) > 0) out.push({ du, dv, dk: 0 });
    }
  }
  return out;
}

/**
 * The tiles whose occluders (the solid blocks, buildings, trees and static items) a moving picture
 * is covered again by after it is drawn, on its level, as far as they overlap it on the screen (23 §
 * Graphical mode › Draw order), in draw order.
 */
export const REDRAW_REACH: readonly ViewOffset[] = redrawReach();
