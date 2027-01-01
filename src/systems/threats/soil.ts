/**
 * Which rooms lie in soil, where a sapper can dig in from beside (18 § Siege breakers, A hall in soil). Read-only: the
 * panels and the log name them. What lies under a room's floor or over it is not asked here.
 */

import { TileFlag, TileKind } from '@core/map3d';
import type { MapReader } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { TerrainFacts } from '@systems/terrain/facts';
import { SAPPER_DEPTH, SAPPER_START_RADIUS } from './constants';

/**
 * How many of a room's tiles lie in soil: under a roof, open to stand on, and beside one of their four sides on their
 * level a wall of natural soil, which no more than `SAPPER_DEPTH` levels part from open ground at most
 * `SAPPER_START_RADIUS` tiles off. A built wall is not soil, nor is rock, and a tunnel never comes so deep as a cavern.
 */
export function tilesInSoil(map: MapReader, registry: Registry, tiles: readonly TileIndex[]): number {
  const facts = factsOf(registry);
  const soil = (x: number, y: number, z: number): boolean => {
    if (!map.inBounds(x, y, z)) return false;
    const i = map.index(x, y, z);
    return map.kindAt(i) === TileKind.Wall && (map.flagsAt(i) & TileFlag.Constructed) === 0 && facts.classOf(map.materialAt(i)) === 'soil';
  };
  let n = 0;
  for (const tile of tiles) {
    if (map.kindAt(tile) === TileKind.Wall || map.isOutdoor(tile)) continue;
    const { x, y, z } = map.unpack(tile);
    if ((soil(x + 1, y, z) || soil(x - 1, y, z) || soil(x, y + 1, z) || soil(x, y - 1, z)) && nearOpenGround(map, x, y, z)) n += 1;
  }
  return n;
}

function nearOpenGround(map: MapReader, x: number, y: number, z: number): boolean {
  const near = (ax: number, ay: number): boolean => map.inBounds(ax, ay, z) && Math.abs(map.columnSurfaceZ(ax, ay) - z) <= SAPPER_DEPTH;
  if (near(x, y)) return true;
  for (let dy = -SAPPER_START_RADIUS; dy <= SAPPER_START_RADIUS; dy += 1) {
    for (let dx = -SAPPER_START_RADIUS; dx <= SAPPER_START_RADIUS; dx += 1) if (near(x + dx, y + dy)) return true;
  }
  return false;
}

const byRegistry = new WeakMap<Registry, TerrainFacts>();
function factsOf(registry: Registry): TerrainFacts {
  let facts = byRegistry.get(registry);
  if (facts === undefined) byRegistry.set(registry, facts = new TerrainFacts(registry));
  return facts;
}
