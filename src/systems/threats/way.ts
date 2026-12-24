/**
 * 18 § Party AI, A mindless party; § The revenant: how near one that cannot open a door comes to someone
 * behind one. 22's labels take a door that is shut and not locked for a way, so `nearestReachable` gives
 * the goal itself back, and the walk to it fails.
 */
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { moverOf } from '@systems/dwarves/shut-away';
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
