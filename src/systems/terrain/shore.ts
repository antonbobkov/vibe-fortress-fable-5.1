/**
 * The sea of a coast on the map as it stands (`03-terrain-and-mining.md` § Local map generation,
 * stage 2c): which edges it lies along, for the arrivals that keep off its water (18, 20, 21) and
 * for the fish of its water (09).
 */
import type { Map3D } from '@core/map3d';
import type { ReaderSetLike } from '@core/system';
import type { Edge, TileIndex } from '@core/types';

/** The wagon's tile of the arrival, by which the black mere's lines choose their side of its shore (03 § The black mere); -1 with none. */
export function wagonTileOf(readers: Pick<ReaderSetLike, 'has' | 'of'>): TileIndex {
  return readers.has('10') ? readers.of<{ wagonTile(): TileIndex }>('10').wagonTile() : -1;
}

/**
 * Whether the sea lies along a map edge: water stands over more than half of the edge's surface
 * columns. A river or a lake never covers so much of an edge.
 */
export function seaAlongEdge(map: Map3D, edge: Edge): boolean {
  const n = edge === 'n' || edge === 's' ? map.w : map.h;
  let wet = 0;
  for (let k = 0; k < n; k += 1) {
    const x = edge === 'w' ? 0 : edge === 'e' ? map.w - 1 : k;
    const y = edge === 'n' ? 0 : edge === 's' ? map.h - 1 : k;
    const z = map.columnSurfaceZ(x, y);
    if (z >= 0 && map.fluidLevelAt(map.index(x, y, z)) > 0) wet += 1;
  }
  return wet * 2 > n;
}

/** A test of whether a tile lies on the map's edge along the sea (`seaAlongEdge`), for the edges as the map stands now. */
export function onSeaEdge(map: Map3D): (tile: TileIndex) => boolean {
  const sea = (['n', 'e', 's', 'w'] as const).filter((e) => seaAlongEdge(map, e));
  if (sea.length === 0) return () => false;
  return (tile) => {
    const x = map.xOf(tile);
    const y = map.yOf(tile);
    return sea.some((e) => (e === 'n' ? y === 0 : e === 's' ? y === map.h - 1 : e === 'w' ? x === 0 : x === map.w - 1));
  };
}
