/**
 * T-1191: the wagon site of `02` § Arrival before T-1191, kept for the fixtures whose plans were
 * drawn around it: the 3×3 patch of walkable surface tiles with no trees nearest to the midpoint of
 * the arrival edge, within `EDGE_SITE_DEPTH` tiles of that edge; if none, the nearest such patch
 * where trees stand, its trees cleared (as the arrival clears them, when `clear`). The game's own
 * site is the patch nearest the map's centre (`findWagonSite`). A test world built with
 * `wagonSite: edgeWagonSite(edge)`, or a test build's host with `wagonAtEdge` set, keeps its wagon
 * by the edge, as the fixture was written. Not a rule of the game: nothing in a play calls it.
 */

import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Edge, TileIndex } from '@core/types';
import type { WagonSite } from './arrival';

/** `ARRIVAL_SEARCH_DEPTH` of `02` before T-1191: tiles inward from the edge. */
export const EDGE_SITE_DEPTH = 20;

export function edgeSite(map: Map3D, edge: Edge, clear: boolean): WagonSite | null {
  const mid = edge === 'n' ? { x: Math.floor(map.w / 2), y: 0 } : edge === 's' ? { x: Math.floor(map.w / 2), y: map.h - 1 }
    : edge === 'w' ? { x: 0, y: Math.floor(map.h / 2) } : { x: map.w - 1, y: Math.floor(map.h / 2) };
  const inward = (x: number, y: number): number => (edge === 'n' ? y : edge === 's' ? map.h - 1 - y : edge === 'w' ? x : map.w - 1 - x);
  let best: { x: number; y: number; z: number; d: number } | null = null;
  let wooded: { x: number; y: number; z: number; d: number; trees: TileIndex[] } | null = null;
  for (let cy = 1; cy < map.h - 1; cy += 1) {
    for (let cx = 1; cx < map.w - 1; cx += 1) {
      if (inward(cx, cy) > EDGE_SITE_DEPTH) continue;
      const z = map.columnSurfaceZ(cx, cy);
      if (z < 0) continue;
      let ok = true;
      const trees: TileIndex[] = [];
      for (let dy = -1; dy <= 1 && ok; dy += 1) {
        for (let dx = -1; dx <= 1 && ok; dx += 1) {
          if (map.columnSurfaceZ(cx + dx, cy + dy) !== z) { ok = false; break; }
          const i = map.index(cx + dx, cy + dy, z);
          if (map.fluidLevelAt(i) > 0) ok = false;
          else if (map.kindAt(i) === TileKind.Tree) trees.push(i);
          else if (map.kindAt(i) !== TileKind.Floor) ok = false;
        }
      }
      if (!ok) continue;
      const d = (cx - mid.x) ** 2 + (cy - mid.y) ** 2;
      if (trees.length === 0) {
        if (best === null || d < best.d) best = { x: cx, y: cy, z, d };
      } else if (wooded === null || d < wooded.d) wooded = { x: cx, y: cy, z, d, trees };
    }
  }
  if (best !== null) return { x: best.x, y: best.y, z: best.z, cleared: [] };
  if (wooded === null) return null;
  const species = wooded.trees.map((i) => map.materialAt(i));
  if (clear) {
    for (const i of wooded.trees) {
      map.setKind(i, TileKind.Floor, map.materialAt(map.below(i)));
      map.setFlag(i, TileFlag.Grass, true);
    }
  }
  return { x: wooded.x, y: wooded.y, z: wooded.z, cleared: clear ? wooded.trees : [], clearedSpecies: clear ? species : [] };
}

/** A test world's `wagonSite`: the wagon by `edge`, as before T-1191. */
export function edgeWagonSite(edge: Edge): (map: Map3D) => WagonSite | null {
  return (map) => edgeSite(map, edge, true);
}
