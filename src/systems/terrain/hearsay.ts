/**
 * `03` § Discovery, the word on the pale metal: where deepsilver lies that nobody of the fortress has seen.
 */
import { TileFlag } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { isRock, type TerrainCore } from './api';

/**
 * The nearest tile to `near` of a deepsilver vein no tile of which is discovered (§ Discovery, the word on the pale
 * metal); -1 for none.
 */
export function hiddenDeepsilver(core: TerrainCore, near: TileIndex): TileIndex {
  const { map, facts } = core.host;
  const isVein = (t: TileIndex): boolean => facts.isDeepsilver(map.materialAt(t)) && isRock(map.kindAt(t));
  const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(near)), Math.abs(map.yOf(t) - map.yOf(near))) + Math.abs(map.zOf(t) - map.zOf(near));
  const seen = new Set<TileIndex>();
  let best = -1;
  for (let i = 0; i < map.tileCount; i += 1) {
    if (!isVein(i) || seen.has(i)) continue;
    const tiles = [i];
    seen.add(i);
    for (let k = 0; k < tiles.length; k += 1) for (const n of map.neighbors6(tiles[k] as TileIndex)) {
      if (seen.has(n) || !isVein(n)) continue;
      seen.add(n);
      tiles.push(n);
    }
    if (tiles.some((t) => map.hasFlag(t, TileFlag.Discovered))) continue;
    for (const t of tiles) if (best < 0 || far(t) < far(best)) best = t;
  }
  return best;
}

/** Whether the map has deepsilver in its rock, seen or not. */
export function hasDeepsilver(core: TerrainCore): boolean {
  const { map, facts } = core.host;
  for (let i = 0; i < map.tileCount; i += 1) if (facts.isDeepsilver(map.materialAt(i)) && isRock(map.kindAt(i))) return true;
  return false;
}
