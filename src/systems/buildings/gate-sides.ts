/**
 * 14 § Doors and hatches, 19 § Hearth alert retreat (T-1473): the inner side of a `lock_on_alert` door is the
 * side the hearth reaches with the alert's doors shut, found over the walker graph across levels, not by the
 * hearth's x and y. A walled courtyard whose stair goes down to a hall that lies beyond the gate's far side once
 * had its open hillside taken for the inside: the danger line said every dwarf was shut out while every dwarf was
 * in the hall, and a dwarf out on the hillside did not hold the gate open.
 */

import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { GATE_SEARCH_LIMIT } from './constants';

/** A corridor door's two sides: the side the hearth reaches with the alert's doors shut, and the other. */
export interface GateSide {
  readonly inner: TileIndex;
  readonly outer: TileIndex;
  /** The layer of the search the inner side is in: 0 for the hearth's own, one more for each such door crossed. */
  readonly layer: number;
}

/** The sides of the alert's doors from one search, and the layer of each tile it visited. */
export interface GateSides {
  readonly gates: ReadonlyMap<TileIndex, GateSide>;
  readonly layers: ReadonlyMap<TileIndex, number>;
}

/** The axis a door's passage runs along: `x` with walls north and south, `y` with walls west and east; null otherwise. */
export function corridorAxis(map: Map3D, tile: TileIndex): 'x' | 'y' | null {
  const wall = (dx: number, dy: number): boolean => {
    const next = map.offset(tile, dx, dy, 0);
    return next >= 0 && map.kindAt(next) === TileKind.Wall;
  };
  return wall(-1, 0) && wall(1, 0) ? 'y' : wall(0, -1) && wall(0, 1) ? 'x' : null;
}

/** The two tiles of a corridor door's passage, one step either way along its axis (-1 for off the map). */
export function corridorEnds(map: Map3D, tile: TileIndex, axis: 'x' | 'y'): [TileIndex, TileIndex] {
  return axis === 'x' ? [map.offset(tile, -1, 0, 0), map.offset(tile, 1, 0, 0)] : [map.offset(tile, 0, -1, 0), map.offset(tile, 0, 1, 0)];
}

/** The walkable tiles around the hearth on its level (it stands on its own tile, which nobody walks). */
export function hearthDoorstep(map: Map3D, hearth: TileIndex, walkable: (i: TileIndex) => boolean): TileIndex[] {
  const out: TileIndex[] = [];
  if (walkable(hearth)) out.push(hearth);
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
    if (dx === 0 && dy === 0) continue;
    const next = map.offset(hearth, dx, dy, 0);
    if (next >= 0 && walkable(next)) out.push(next);
  }
  return out;
}

/**
 * A breadth-first search over the walker graph from the hearth's doorstep that never steps onto `shut` (the
 * alert's doors, counted locked), in layers. Layer 0 is what the hearth reaches; at its end, each corridor door
 * of `doors` with exactly one passage tile reached has that tile for its inner side and the other for its
 * outer, and the outer tiles begin the next layer, and so on. A door with both reached in the same layer (there
 * is a way round it) or neither is left out, as is every door once the search has visited `GATE_SEARCH_LIMIT`
 * tiles. So the inner door of an airlock has the hall's side, and its outer door the vestibule's.
 */
export function searchGateSides(
  start: readonly TileIndex[],
  doors: ReadonlyMap<TileIndex, readonly [TileIndex, TileIndex]>,
  shut: ReadonlySet<TileIndex>,
  walkable: (i: TileIndex) => boolean,
  steps: (i: TileIndex, fn: (to: TileIndex) => void) => void,
): GateSides {
  const layers = new Map<TileIndex, number>();
  const gates = new Map<TileIndex, GateSide>();
  const pending = new Map(doors);
  let layer = 0;
  let frontier: TileIndex[] = [];
  const seed = (t: TileIndex): void => {
    if (t < 0 || shut.has(t) || layers.has(t) || !walkable(t)) return;
    layers.set(t, layer);
    frontier.push(t);
  };
  for (const t of start) seed(t);
  let full = false;
  const visit = (to: TileIndex): void => {
    if (full || shut.has(to) || layers.has(to)) return;
    if (layers.size >= GATE_SEARCH_LIMIT) {
      full = true;
      return;
    }
    layers.set(to, layer);
    frontier.push(to);
  };
  while (frontier.length > 0 && pending.size > 0) {
    for (let k = 0; k < frontier.length && !full; k += 1) steps(frontier[k] as TileIndex, visit);
    if (full) break;
    const outer: TileIndex[] = [];
    for (const [door, [a, b]] of pending) {
      const inA = layers.has(a);
      const inB = layers.has(b);
      if (!inA && !inB) continue;
      pending.delete(door);
      if (inA && inB) continue;
      gates.set(door, { inner: inA ? a : b, outer: inA ? b : a, layer });
      outer.push(inA ? b : a);
    }
    layer += 1;
    frontier = [];
    for (const t of outer) seed(t);
  }
  return { gates, layers };
}

/** What lies beyond the alert's doors: each piece of ground the shut doors part from the hearth and from the others. */
export interface GateGrounds {
  /** The piece of ground a tile is in; a tile it does not hold lies on the hearth's side, or no walker comes to it. */
  readonly ground: ReadonlyMap<TileIndex, number>;
  /** By door: the pieces whose way to the hearth can lead through it, its outer side's own and all beyond that. */
  readonly beyond: ReadonlyMap<TileIndex, ReadonlySet<number>>;
}

/**
 * The ground beyond each door of `gates`, with every door of `shut` counted locked. The front gate has the
 * hillside; a door on the stair to a cellar has the cellar, and the cellar is not beyond the front gate: whoever is
 * down there comes home by the cellar's own door. Null once it has visited `GATE_SEARCH_LIMIT` tiles.
 */
export function searchGateGrounds(
  gates: ReadonlyMap<TileIndex, GateSide>,
  shut: ReadonlySet<TileIndex>,
  walkable: (i: TileIndex) => boolean,
  steps: (i: TileIndex, fn: (to: TileIndex) => void) => void,
): GateGrounds | null {
  const ground = new Map<TileIndex, number>();
  let count = 0;
  const all = [...gates];
  for (const [, { outer }] of all) {
    if (ground.has(outer) || shut.has(outer) || !walkable(outer)) continue;
    const piece = count;
    count += 1;
    ground.set(outer, piece);
    const queue = [outer];
    for (let k = 0; k < queue.length; k += 1) {
      if (ground.size >= GATE_SEARCH_LIMIT) return null;
      steps(queue[k] as TileIndex, (to) => {
        if (shut.has(to) || ground.has(to)) return;
        ground.set(to, piece);
        queue.push(to);
      });
    }
  }
  const beyond = new Map<TileIndex, ReadonlySet<number>>();
  for (const [door, gate] of all) {
    const pieces = new Set<number>();
    const own = ground.get(gate.outer);
    if (own !== undefined) pieces.add(own);
    // A set grows while it is walked: each piece added brings in what lies beyond its own doors.
    for (const piece of pieces) for (const [, next] of all) {
      if (ground.get(next.inner) !== piece) continue;
      const farther = ground.get(next.outer);
      if (farther !== undefined) pieces.add(farther);
    }
    beyond.set(door, pieces);
  }
  return { ground, beyond };
}

/**
 * The rule for a corridor door the search does not decide (no hearth, a way round the door, or the search's
 * limit): toward the hearth along the corridor when the hearth is on the door's level and off its line, else
 * away from the door's one `outdoor` neighbour along the corridor; 0 when neither decides.
 */
export function fallbackInwardSign(map: Map3D, tile: TileIndex, axis: 'x' | 'y', hearth: TileIndex | null): number {
  const at = axis === 'x' ? map.xOf(tile) : map.yOf(tile);
  if (hearth !== null && map.zOf(hearth) === map.zOf(tile)) {
    const home = axis === 'x' ? map.xOf(hearth) : map.yOf(hearth);
    if (home !== at) return Math.sign(home - at);
  }
  const [dx, dy] = axis === 'x' ? [1, 0] : [0, 1];
  const outdoor = (sign: number): boolean => {
    const next = map.offset(tile, sign * dx, sign * dy, 0);
    return next >= 0 && map.hasFlag(next, TileFlag.Outdoor);
  };
  const before = outdoor(-1);
  const after = outdoor(1);
  return before === after ? 0 : before ? 1 : -1;
}
