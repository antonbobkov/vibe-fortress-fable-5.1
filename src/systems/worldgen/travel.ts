/** Travel over the finished world map: `02-systems/01-world-generation.md` § Travel. */

import { SEA_LEVEL } from './constants';
import { CIV_MOUNTAIN_STEP_COST } from './stages/civilizations';
import type { WorldMap } from './state';

const MOUNTAINOUS: ReadonlySet<string> = new Set(['mountain', 'alpine']);

/**
 * The land travel cost from a region to every region at most `limit` away, by region id: steps between
 * the four neighbours, a step into a mountain or alpine region costs `CIV_MOUNTAIN_STEP_COST` and any
 * other 1, none crosses the sea. The measure of a region's `civDistance`. The start is in it, at 0.
 */
export function travelCosts(world: WorldMap, from: number, limit: number): ReadonlyMap<number, number> {
  const { size, regions } = world;
  const best = new Map<number, number>([[from, 0]]);
  // One bucket a cost: no step costs more than two, so a bucket is complete when it is reached.
  const buckets: number[][] = [[from]];
  for (let cost = 0; cost <= limit; cost += 1) {
    for (const id of buckets[cost] ?? []) {
      if (best.get(id) !== cost) continue;
      const x = id % size;
      const y = Math.floor(id / size);
      const near = [y > 0 ? id - size : -1, x < size - 1 ? id + 1 : -1, y < size - 1 ? id + size : -1, x > 0 ? id - 1 : -1];
      for (const next of near) {
        const region = regions[next];
        if (region === undefined || region.elevation < SEA_LEVEL) continue;
        const total = cost + (MOUNTAINOUS.has(region.biome) ? CIV_MOUNTAIN_STEP_COST : 1);
        if (total > limit || total >= (best.get(next) ?? Infinity)) continue;
        best.set(next, total);
        (buckets[total] ??= []).push(next);
      }
    }
  }
  return best;
}

/** The eight ways out of a region, clockwise from the north. */
export const WAYS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;
export type Way = (typeof WAYS)[number];

/** The way from one region to another as the map lies (north is up): the nearest of the eight. */
export function wayTo(size: number, from: number, to: number): Way {
  const dx = (to % size) - (from % size);
  const dy = Math.floor(to / size) - Math.floor(from / size);
  // A way is straight where one part is at most five twelfths of the other (the tangent of 22.5 degrees).
  const [ax, ay] = [Math.abs(dx), Math.abs(dy)];
  const ns = 12 * ay <= 5 * ax ? '' : dy < 0 ? 'n' : 's';
  const ew = 12 * ax <= 5 * ay ? '' : dx < 0 ? 'w' : 'e';
  return ((ns + ew) || 'n') as Way;
}
