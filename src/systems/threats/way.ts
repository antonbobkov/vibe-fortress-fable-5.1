/**
 * 18 § Party AI, A mindless party; § The revenant: how near one that cannot open a door comes to someone
 * behind one. 22's labels take a door that is shut and not locked for a way, so `nearestReachable` gives
 * the goal itself back, and the walk to it fails.
 */
import type { TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { moverOf } from '@systems/dwarves/shut-away';
import { wagonTileOf } from '@systems/terrain/shore';
import { SHUT_DOOR_SEARCH } from './constants';

/**
 * The tile before the shut door: of the tiles the creature can walk to from `from`, the first one met
 * going out from `goal` by a walker's steps, shut doors passed through; -1 with none within
 * `SHUT_DOOR_SEARCH` tiles of either end.
 */
export function beforeShutDoor(ctx: TickContext, id: EntityId, from: TileIndex, goal: TileIndex): TileIndex {
  const { pathing } = ctx.readers;
  const { cls, mover } = moverOf(ctx, id);
  const mine = search(pathing.searchEdges(cls, mover), from, () => false).seen;
  return search(pathing.searchEdges('walker'), goal, (t) => mine.has(t)).found;
}

/** How near `cls` can come to the wagon's tile from `from`, in tiles, doors passed through: 0 with a way to it or no wagon, `Infinity` with nothing near. */
export function gapToWagon(ctx: TickContext, from: TileIndex, cls: MovementClass): number {
  const wagon = wagonTileOf(ctx.readers);
  const { map } = ctx.world;
  const { pathing } = ctx.readers;
  if (!map.validIndex(wagon) || pathing.reachable(from, wagon, cls)) return 0;
  const near = pathing.nearestReachable(from, wagon, cls, SHUT_DOOR_SEARCH);
  return near < 0 ? Infinity : Math.max(Math.abs(map.xOf(near) - map.xOf(wagon)), Math.abs(map.yOf(near) - map.yOf(wagon)), Math.abs(map.zOf(near) - map.zOf(wagon)));
}

/**
 * 18 § Mist nights, The shore they come out on: those of `tiles` from which `cls` can walk to the wagon's tile, by
 * 22's labels as they stand now. Where none can (the wagon's tile is behind locked doors, or built on), those with a
 * way to the ground nearest it, doors passed through; all of them with no wagon or no such ground.
 */
export function withWayToWagon(ctx: TickContext, tiles: readonly TileIndex[], cls: MovementClass): TileIndex[] {
  const wagon = wagonTileOf(ctx.readers);
  const { map } = ctx.world;
  if (!map.validIndex(wagon)) return tiles.slice();
  const { pathing } = ctx.readers;
  const open = tiles.filter((t) => pathing.reachable(t, wagon, cls));
  if (open.length > 0) return open;
  // One search for each piece of ground, of which a shore has a few.
  const grounds = new Map<number, TileIndex>();
  for (const t of tiles) if (!grounds.has(pathing.labelOf(t, cls))) grounds.set(pathing.labelOf(t, cls), t);
  let best = 0;
  let least = Infinity;
  for (const [label, t] of grounds) {
    const near = label === 0 ? -1 : pathing.nearestReachable(t, wagon, cls, SHUT_DOOR_SEARCH);
    if (near < 0) continue;
    const far = Math.max(Math.abs(map.xOf(near) - map.xOf(wagon)), Math.abs(map.yOf(near) - map.yOf(wagon)), Math.abs(map.zOf(near) - map.zOf(wagon)));
    if (far >= least) continue;
    least = far;
    best = label;
  }
  return best === 0 ? tiles.slice() : tiles.filter((t) => pathing.labelOf(t, cls) === best);
}

function search(steps: (i: TileIndex, fn: (to: TileIndex) => void) => void, from: TileIndex, stop: (t: TileIndex) => boolean): { seen: Set<TileIndex>; found: TileIndex } {
  const seen = new Set<TileIndex>([from]);
  const queue = [from];
  for (let k = 0; k < queue.length && k < SHUT_DOOR_SEARCH; k += 1) {
    const at = queue[k] as TileIndex;
    if (stop(at)) return { seen, found: at };
    steps(at, (to) => {
      if (seen.has(to)) return;
      seen.add(to);
      queue.push(to);
    });
  }
  return { seen, found: -1 };
}
