/**
 * 14 § Placement (T-1561): where to stand to finish a building that shuts its tiles. A dwarf that set the last
 * coffin of a row from inside the tomb once stood in the corner that the row closed.
 */

import type { Map3D } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { WAY_HOME_LIMIT } from './constants';

/**
 * Of `tiles`, those that keep the way home once `shut` is closed: the ones joined to a tile of `home` over the walker
 * graph (`steps`), else (home is not to be found from any) the ones with the most room, counted to `WAY_HOME_LIMIT`
 * tiles. Null when they all stay joined to one another, so that any of them will do: in the open that is
 * settled within a few steps of the site.
 */
export function tilesWithWayHome(
  map: Map3D,
  tiles: readonly TileIndex[],
  shut: ReadonlySet<TileIndex>,
  home: ReadonlySet<TileIndex>,
  steps: (i: TileIndex, fn: (to: TileIndex) => void) => void,
): ReadonlySet<TileIndex> | null {
  // Each search claims the tiles it visits; one that runs into another's is a part of it.
  const partOf = new Map<TileIndex, number>();
  const joinedTo: number[] = [];
  const room: number[] = [];
  const root = (part: number): number => {
    let at = part;
    while (joinedTo[at] !== at) at = joinedTo[at] as number;
    return at;
  };
  // 22 § Edges: a diagonal step does not cut past a closed tile's corner.
  const cuts = (from: TileIndex, to: TileIndex): boolean => {
    if (map.zOf(from) !== map.zOf(to)) return false;
    const dx = map.xOf(to) - map.xOf(from);
    const dy = map.yOf(to) - map.yOf(from);
    return dx !== 0 && dy !== 0 && (shut.has(map.offset(from, dx, 0, 0)) || shut.has(map.offset(from, 0, dy, 0)));
  };
  const wanted = new Set(tiles);
  for (const start of tiles) {
    if (partOf.has(start)) continue;
    const part = room.length;
    joinedTo.push(part);
    room.push(0);
    partOf.set(start, part);
    const queue: TileIndex[] = [start];
    let met = 1;
    let size = 1;
    let at = start;
    let done = home.has(start);
    if (done) size = Infinity;
    const visit = (to: TileIndex): void => {
      if (done || shut.has(to) || cuts(at, to)) return;
      const other = partOf.get(to);
      if (other === part) return;
      if (other !== undefined) {
        joinedTo[part] = root(other);
        done = true;
        return;
      }
      partOf.set(to, part);
      if (wanted.has(to)) met += 1;
      if (home.has(to)) size = Infinity;
      else size += 1;
      if (met === wanted.size || size >= WAY_HOME_LIMIT) done = true;
      queue.push(to);
    };
    for (let k = 0; k < queue.length && !done; k += 1) {
      at = queue[k] as TileIndex;
      steps(at, visit);
    }
    if (met === wanted.size) return null;
    const whole = root(part);
    room[whole] = Math.max(room[whole] as number, size);
  }
  const roomOf = (t: TileIndex): number => room[root(partOf.get(t) as number)] as number;
  const best = Math.max(...tiles.map(roomOf));
  const kept = tiles.filter((t) => roomOf(t) === best);
  return kept.length === tiles.length ? null : new Set(kept);
}
