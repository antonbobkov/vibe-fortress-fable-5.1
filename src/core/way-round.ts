/**
 * Whether the ground goes on round a tile that is about to be shut (`22` § Connectivity labels, *A way round*): a tree that
 * grows up, water that freezes to a wall, a building the player places.
 *
 * It looks at the steps near the tile alone. Where they still join without it, nothing anywhere is cut in two, so the
 * answer is sound; where they do not, the way round is long or there is none.
 */

import type { Map3D } from './map3d';
import { WAY_ROUND_TILES } from './path-constants';
import type { MovementClass, TileIndex } from './types';

/** The steps of 22, as `readers.pathing` tells them. */
export interface WaySteps {
  passable(i: TileIndex, cls: MovementClass): boolean;
  edges(i: TileIndex, cls: MovementClass): readonly (readonly [TileIndex, number])[];
}

type Grid = Pick<Map3D, 'unpack' | 'index' | 'inBounds'>;

const SIDES = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

/** A step on one level past a corner that is blocked (`22` § Edges: no corner is cut). */
export function cutsCorner(map: Grid, from: TileIndex, to: TileIndex, blocked: ReadonlySet<TileIndex>): boolean {
  const a = map.unpack(from);
  const b = map.unpack(to);
  if (a.z !== b.z || a.x === b.x || a.y === b.y) return false;
  return blocked.has(map.index(b.x, a.y, a.z)) || blocked.has(map.index(a.x, b.y, a.z));
}

/**
 * Whether all the tiles a walker steps to from `placed` still join each other within `WAY_ROUND_TILES` of it once the
 * `blocked` tiles (`placed` among them) are shut. `opens` tells a tile that stands shut now and will open again (a locked
 * door, a raised bridge): it counts as open, so that the last tile before it is not taken for a dead end.
 */
export function wayRound(map: Grid, pathing: WaySteps, placed: readonly TileIndex[], blocked: ReadonlySet<TileIndex>, opens: (i: TileIndex) => boolean = () => false): boolean {
  const shutNow = (i: TileIndex): boolean => !pathing.passable(i, 'walker') && opens(i);
  const steps = (i: TileIndex): TileIndex[] => {
    const shut = shutNow(i);
    const out = shut ? [] : pathing.edges(i, 'walker').map(([to]) => to);
    const { x, y, z } = map.unpack(i);
    for (const [dx, dy] of SIDES) {
      if (!map.inBounds(x + dx, y + dy, z)) continue;
      const n = map.index(x + dx, y + dy, z);
      if (shutNow(n) || (shut && pathing.passable(n, 'walker'))) out.push(n);
    }
    return out;
  };
  const rim = new Set<TileIndex>();
  let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
  for (const t of placed) {
    const at = map.unpack(t);
    x0 = Math.min(x0, at.x - WAY_ROUND_TILES); x1 = Math.max(x1, at.x + WAY_ROUND_TILES);
    y0 = Math.min(y0, at.y - WAY_ROUND_TILES); y1 = Math.max(y1, at.y + WAY_ROUND_TILES);
    if (pathing.passable(t, 'walker')) for (const to of steps(t)) if (!blocked.has(to)) rim.add(to);
  }
  const first = rim.values().next().value;
  if (first === undefined) return true;
  const seen = new Set<TileIndex>([first]);
  let left = rim.size - 1;
  for (const from of seen) {
    if (left === 0) return true;
    for (const to of steps(from)) {
      if (seen.has(to) || blocked.has(to) || cutsCorner(map, from, to, blocked)) continue;
      const { x, y } = map.unpack(to);
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      seen.add(to);
      if (rim.has(to)) left -= 1;
    }
  }
  return left === 0;
}
