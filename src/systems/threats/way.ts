/**
 * 18 § Party AI, A mindless party; § The revenant: how near one that cannot open a door comes to someone
 * behind one. 22's labels take a door that is shut and not locked for a way, so `nearestReachable` gives
 * the goal itself back, and the walk to it fails. § Great beasts and § The Deep: the door that one which breaks
 * doors goes for (`wayIn`).
 */
import type { TickContext } from '@core/system';
import type { MoverOptions } from '@core/pathfinding';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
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

/**
 * The way in from the ground a creature stands on to `goal`, found from the goal outward by the steps of `cls`, doors
 * passed through whatever their lock: the tile of its ground the search first comes out on, and the door it came
 * through last (0 for none). Null with no way within `SHUT_DOOR_SEARCH` tiles; the tiles looked at are then added to
 * `closed`, from none of which a way leads.
 */
export function wayIn(ctx: TickContext, goal: TileIndex, ground: ReadonlySet<TileIndex>, cls: MovementClass, mover: MoverOptions, closed?: Set<TileIndex>): { stand: TileIndex; door: EntityId } | null {
  const { map } = ctx.world;
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const door = (t: TileIndex): boolean => buildings !== null && buildings.doorAt(t);
  const steps = ctx.readers.pathing.searchEdges(cls, mover);
  const from = new Map<TileIndex, TileIndex>([[goal, -1]]);
  const queue = [goal];
  for (let k = 0; k < queue.length && k < SHUT_DOOR_SEARCH; k += 1) {
    const at = queue[k] as TileIndex;
    if (ground.has(at)) {
      const last = from.get(at) ?? -1;
      return { stand: at, door: last >= 0 && door(last) ? (buildings?.at(last) ?? 0) : 0 };
    }
    const push = (to: TileIndex): void => {
      if (from.has(to)) return;
      from.set(to, at);
      queue.push(to);
    };
    steps(at, push);
    const { x, y, z } = map.unpack(at);
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
      if (!map.inBounds(x + dx, y + dy, z)) continue;
      const to = map.index(x + dx, y + dy, z);
      if (door(to) || (door(at) && ctx.readers.pathing.passable(to, cls, mover))) push(to);
    }
  }
  for (const t of queue) closed?.add(t);
  return null;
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
