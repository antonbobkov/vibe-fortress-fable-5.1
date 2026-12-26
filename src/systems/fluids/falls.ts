/**
 * `02-systems/04-fluids.md` § Mist, *A fall in a room*: the tiles a running fall fills or sprays, whether one runs in
 * a room or in a niche that opens on it, and what water it is. Pure reads of the map and of 04's mist.
 */

import { CAVERN_1_Z_MAX } from '@core/constants';
import { FluidType, TileKind, type Map3D } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { onSeaEdge } from '@systems/terrain/shore';
import { FALL_TRACE_TILES } from './constants';

/** Where a fall's water comes from. */
export type FallWater = 'sea' | 'river' | 'cavern';

/** `fluids.inFall(i)`: mist lies on the tile, or on a tile under it that nothing but open air parts from it. */
export function inFall(map: Map3D, misty: (i: TileIndex) => boolean, i: TileIndex): boolean {
  for (let t = i; map.validIndex(t); t = map.below(t)) {
    if (misty(t)) return true;
    if (map.kindAt(t) !== TileKind.Open) return false;
  }
  return false;
}

/** The first tile, in index order, of a fall among a room's tiles and those of its border that no wall fills; -1 for none. */
export function fallIn(map: Map3D, tiles: readonly TileIndex[], falls: (i: TileIndex) => boolean): TileIndex {
  let first = -1;
  const look = (t: TileIndex): void => {
    if (t < 0 || (first >= 0 && t >= first)) return;
    const kind = map.kindAt(t);
    if (kind !== TileKind.Wall && kind !== TileKind.Fortification && falls(t)) first = t;
  };
  for (const t of tiles) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) look(dx === 0 && dy === 0 ? t : map.offset(t, dx, dy, 0));
  return first;
}

/**
 * The water of the fall by `at`: followed from the fall through at most `FALL_TRACE_TILES` tiles of water to a source,
 * the sea's where the source lies on an edge the sea runs along (as 09 tells a body of water). A cistern shut off from
 * its source is a cavern's water at a cavern's depth, else that of the nearest source.
 */
export function fallWater(map: Map3D, at: TileIndex): FallWater {
  const sea = onSeaEdge(map);
  const wet = (t: TileIndex): boolean => t >= 0 && map.fluidLevelAt(t) > 0 && map.fluidTypeAt(t) === FluidType.Water;
  const seen = new Set<TileIndex>();
  const queue: TileIndex[] = [];
  const add = (t: TileIndex): void => {
    if (!wet(t) || seen.has(t)) return;
    seen.add(t);
    queue.push(t);
  };
  // The water of a fall comes down in gusts: the shafts round the place are climbed whether or not they are wet now.
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
    for (let t = dx === 0 && dy === 0 ? at : map.offset(at, dx, dy, 0); t >= 0; t = map.above(t)) {
      add(t);
      for (const n of map.neighbors6(t)) add(n);
      if (map.kindAt(t) !== TileKind.Open) break;
    }
  }
  for (let head = 0; head < queue.length && queue.length < FALL_TRACE_TILES; head += 1) {
    const t = queue[head] as TileIndex;
    if (map.fluidSourceAt(t)) return sea(t) ? 'sea' : 'river';
    for (const n of map.neighbors6(t)) add(n);
  }
  if (map.zOf(at) <= CAVERN_1_Z_MAX) return 'cavern';
  const { x, y } = map.unpack(at);
  let best = Infinity;
  let found: FallWater = 'river';
  for (let t = 0; t < map.tileCount; t += 1) {
    if (!map.fluidSourceAt(t) || !wet(t)) continue;
    const p = map.unpack(t);
    const d = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
    if (d < best) {
      best = d;
      found = sea(t) ? 'sea' : 'river';
    }
  }
  return found;
}
