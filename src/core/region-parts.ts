/**
 * The parts that closed tiles cut the walk regions into (`22` § Connectivity labels, *Parts*).
 *
 * The labels know the terrain only, so they join the two sides of a tile that one mover may not enter (forbidden
 * traffic). This tells the sides apart without walking the map: chunk by chunk, over the labels' own components and
 * portals, and tile by tile only in the chunks that hold a closed tile.
 */

import type { Connectivity } from './connectivity';
import type { Map3D } from './map3d';
import type { ChunkIndex, MovementClass, TileIndex } from './types';

/** The mover's own steps and tiles, as `TileGraph` tells them. */
export interface PartsMover {
  passable(i: TileIndex): boolean;
  eachStep(i: TileIndex, fn: (to: TileIndex) => void): void;
}

/**
 * For each tile the number of its part, 0 where its label is not cut; null when none is. Parts are numbered from 1, those
 * of a label together, in the order of the closed tiles. The cost grows with the components of the labels that closed
 * tiles lie in, and it stops as soon as the sides of them all have met.
 */
export function regionParts(map: Map3D, labels: Connectivity, cls: MovementClass, closed: readonly TileIndex[], mover: PartsMover): ((i: TileIndex) => number) | null {
  const regions = labels.regionCount(cls);
  const fine = new Set<ChunkIndex>();
  for (const t of closed) fine.add(map.chunkOf(t));
  // A node is a component of a chunk, or, in a chunk with a closed tile, a tile (above every component's number).
  const nodeOf = (i: TileIndex): number => (fine.has(map.chunkOf(i)) ? (mover.passable(i) ? regions + i : -1) : labels.regionOf(i, cls));
  // The sides of the closed tiles, by label: every tile from which a step leads onto one.
  const sides = new Map<number, Set<number>>();
  const groups: Set<number>[] = [];
  for (const t of closed) {
    const label = labels.label(t, cls);
    if (label === 0) continue;
    let of = sides.get(label);
    if (of === undefined) {
      of = new Set();
      sides.set(label, of);
      groups.push(of);
    }
    for (const n of map.neighbors26(t)) {
      if (labels.label(n, cls) !== label || !mover.passable(n)) continue;
      const node = nodeOf(n);
      if (node >= 0) of.add(node);
    }
  }
  const parts = new Map<number, number>();
  let next = 1;
  for (const group of groups) {
    const walks: Set<number>[] = [];
    for (const start of group) {
      if (walks.some((w) => w.has(start))) continue;
      const seen = new Set([start]);
      // Only the first walk may find all of them, and then nothing is cut.
      let left = walks.length === 0 ? group.size - 1 : Infinity;
      const reach = (node: number): void => {
        if (node < 0 || seen.has(node)) return;
        seen.add(node);
        if (group.has(node)) left -= 1;
      };
      const step = (to: TileIndex): void => { reach(nodeOf(to)); };
      const cross = (_: TileIndex, to: TileIndex): void => { reach(nodeOf(to)); };
      for (const node of seen) {
        if (left === 0) break;
        if (node >= regions) mover.eachStep(node - regions, step);
        else labels.eachPortal(node, labels.chunkOfRegion(node, cls), cls, cross);
      }
      walks.push(seen);
      if (left === 0) break;
    }
    if (walks.length < 2) continue;
    for (const seen of walks) {
      for (const node of seen) parts.set(node, next);
      next += 1;
    }
  }
  return next === 1 ? null : (i) => parts.get(fine.has(map.chunkOf(i)) ? regions + i : labels.regionOf(i, cls)) ?? 0;
}
