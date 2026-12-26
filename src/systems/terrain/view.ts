/**
 * `03` § The view over a cavern: where a room stands open to a cavern, whether its open side is a balcony or a way in,
 * and what is seen from there. Pure functions of the map.
 */

import { TileKind, type Map3D } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { cavernAt, isRock } from './api';
import { VIEW_OPEN, VIEW_SIGHT } from './constants';

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The tile is a cavern's open air: open, in its band, and with `VIEW_OPEN` open tiles in the five by five about it, so a shaft is none. */
export function cavernAir(map: Map3D, i: TileIndex): boolean {
  if (!map.validIndex(i) || map.kindAt(i) !== TileKind.Open || cavernAt(map.zOf(i)) === 0) return false;
  let open = 0;
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
    const n = map.offset(i, dx, dy, 0);
    if (n >= 0 && map.kindAt(n) === TileKind.Open) open += 1;
  }
  return open >= VIEW_OPEN;
}

/** A cavern's air at the edge of a floor, a level or more above whatever lies under it, with no ramp up to it: nobody walks in there. */
export function isBalcony(map: Map3D, i: TileIndex): boolean {
  if (!cavernAir(map, i)) return false;
  const under = map.below(i);
  return under >= 0 && map.kindAt(under) !== TileKind.Ramp;
}

/** The cavern's air seen past a tile on a room's border: the tile itself, or the air behind a slit or a wall of glass; -1 for none. */
export function outlook(map: Map3D, i: TileIndex, glass: (i: TileIndex) => boolean): TileIndex {
  if (cavernAir(map, i)) return i;
  if (map.kindAt(i) !== TileKind.Fortification && !glass(i)) return -1;
  for (const [dx, dy] of SIDES) {
    const n = map.offset(i, dx, dy, 0);
    if (n >= 0 && cavernAir(map, n)) return n;
  }
  return -1;
}

/** Whether a straight line from a cavern's air runs clear of rock and floors to a tree at or under its level, within `VIEW_SIGHT`. */
export function seesDown(map: Map3D, from: TileIndex, to: TileIndex): boolean {
  const a = map.unpack(from);
  const b = map.unpack(to);
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const n = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  if (n > VIEW_SIGHT || dz > 0) return false;
  let z = a.z;
  for (let k = 1; k <= n; k += 1) {
    const [x, y] = [Math.round(a.x + (dx * k) / n), Math.round(a.y + (dy * k) / n)];
    const next = Math.round(a.z + (dz * k) / n);
    // The way down is through open air, never through a floor.
    if (next !== z && map.kindAt(map.index(x, y, z)) !== TileKind.Open) return false;
    z = next;
    const t = map.index(x, y, z);
    if (t !== to && isRock(map.kindAt(t))) return false;
  }
  return true;
}
