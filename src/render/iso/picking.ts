/**
 * Picking on the graphical map (23 § Graphical mode › Picking): which tile, and which sprite, a
 * screen px shows.
 *
 * `pickTile` follows the line of sight down from the view's level through the cut: a block's top
 * on plane `z + 1` first, then its faces and the floor plane `z`, then each level below that the
 * cut draws. The first drawn surface it meets is the one the pixel shows, since the draw order
 * paints nearer surfaces over farther ones. The answer is a tile of the view's level, since the
 * map's tools act on it: for a top or a floor, the tile of its column; for a face below the view's
 * level, seen down an open column, the tile of that open column (the face's `+u` or `+v`
 * neighbour), so every pixel of a shaft or a pit picks the shaft's or the pit's tile. A face on the
 * view's level, or one on the map's side, answers its own block.
 */

import { FLUID_LEVEL_MASK, TileKind } from '@core/map3d';
import type { IsoCamera } from './camera';
import { CUT_SEEN, CUT_TOP, CUT_U_FACE, CUT_V_FACE, IsoCut, isBlock, levelsDrawn, type CutMap } from './cut';

/** A tile of the view's level. */
export interface PickedTile {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** How the line of sight entered a cell of one level. */
const enum Entry {
  Top,
  UFace,
  VFace,
}

/**
 * The tile of the view's level whose column shows at screen px `(px, py)`; when no drawn surface
 * lies under it, the tile of the view's floor plane there; null off the map. `cut`, when given,
 * is the frame's cut, already set to the camera's level and turn.
 */
export function pickTile(px: number, py: number, camera: IsoCamera, map: CutMap, cut?: IsoCut): PickedTile | null {
  const proj = camera.projection;
  const z = camera.z;
  const c = cut ?? new IsoCut(map);
  if (cut === undefined) c.setView(z, camera.turn);
  const w = camera.toWorldPx(px, py);
  const { from } = levelsDrawn(z);
  for (let k = z; k >= from; k -= 1) {
    const top = proj.unprojectView(w.sx, w.sy, k + 1);
    const bottom = proj.unprojectView(w.sx, w.sy, k);
    // Going down, the line of sight runs toward −u and −v by the same amount; it crosses at most
    // one u boundary and one v boundary within a level.
    const run = top.u - bottom.u;
    const cuts: { t: number; entry: Entry }[] = [];
    const tu = top.u - Math.floor(top.u);
    const tv = top.v - Math.floor(top.v);
    if (tu > 0 && tu < run) cuts.push({ t: tu, entry: Entry.UFace });
    if (tv > 0 && tv < run) cuts.push({ t: tv, entry: Entry.VFace });
    cuts.sort((p, q) => p.t - q.t);
    const marks = [{ t: 0, entry: Entry.Top }, ...cuts, { t: run, entry: Entry.Top }];
    let last: { x: number; y: number } | null = null;
    for (let s = 0; s + 1 < marks.length; s += 1) {
      const m0 = marks[s];
      const m1 = marks[s + 1];
      if (m0 === undefined || m1 === undefined || m1.t <= m0.t) continue;
      const mid = (m0.t + m1.t) / 2;
      const u = Math.floor(top.u - mid);
      const v = Math.floor(top.v - mid);
      last = null;
      if (!proj.inView(u, v)) continue;
      const t = proj.worldOf(u, v);
      last = t;
      const i = map.index(t.x, t.y, k);
      if (!isBlock(map, i)) continue;
      const mask = c.mask(t.x, t.y, k);
      const need = m0.entry === Entry.Top ? CUT_TOP : m0.entry === Entry.UFace ? CUT_U_FACE : CUT_V_FACE;
      if ((mask & need) === 0) continue;
      if (m0.entry !== Entry.Top && k < z) {
        const nu = m0.entry === Entry.UFace ? u + 1 : u;
        const nv = m0.entry === Entry.VFace ? v + 1 : v;
        if (proj.inView(nu, nv)) {
          const n = proj.worldOf(nu, nv);
          return { x: n.x, y: n.y, z };
        }
      }
      return { x: t.x, y: t.y, z };
    }
    // The floor plane of level k, in the cell the line of sight reaches it in.
    if (last !== null) {
      const i = map.index(last.x, last.y, k);
      const air = map.kindAt(i) === TileKind.Open && (map.fluidAt(i) & FLUID_LEVEL_MASK) === 0;
      if (!air && !isBlock(map, i) && (c.mask(last.x, last.y, k) & CUT_SEEN) !== 0) return { x: last.x, y: last.y, z };
    }
  }
  const g = camera.groundAt(px, py, z);
  const x = Math.floor(g.fx);
  const y = Math.floor(g.fy);
  return map.inBounds(x, y, z) ? { x, y, z } : null;
}

/**
 * The plane of the surface column `(x, y)` shows from view level `z` straight down, the one
 * {@link pickTile} answers the column's view-level tile for: a block's top (`k + 1`), a floor's or a
 * liquid's plane (`k`), past every open tile with no liquid on it, down to level `from`; the view's
 * floor plane `z` when none of the levels drawn shows one. The marks of a view-level tile are drawn
 * there, so they lie under the pointer that picked it.
 */
export function shownPlane(map: CutMap, x: number, y: number, z: number, from: number): number {
  for (let k = z; k >= from; k -= 1) {
    const i = map.index(x, y, k);
    if (isBlock(map, i)) return k + 1;
    if (map.kindAt(i) !== TileKind.Open || (map.fluidAt(i) & FLUID_LEVEL_MASK) !== 0) return k;
  }
  return z;
}

/** A sprite's box on screen as the renderer drew it, with its draw-order key and what it shows. */
export interface SpriteBox<T> {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly key: number;
  readonly target: T;
  /** Whether the sprite's pixel at `(dx, dy)` within the box is drawn; every pixel of the box when absent. */
  readonly opaqueAt?: (dx: number, dy: number) => boolean;
}

/** The topmost sprite under screen px `(px, py)`: the largest key, and of equal keys the last listed; null when none. */
export function pickSprite<T>(px: number, py: number, boxes: readonly SpriteBox<T>[]): T | null {
  let best: SpriteBox<T> | null = null;
  for (const b of boxes) {
    if (px < b.x || py < b.y || px >= b.x + b.w || py >= b.y + b.h) continue;
    if (b.opaqueAt !== undefined && !b.opaqueAt(Math.floor(px - b.x), Math.floor(py - b.y))) continue;
    if (best === null || b.key >= best.key) best = b;
  }
  return best === null ? null : best.target;
}
