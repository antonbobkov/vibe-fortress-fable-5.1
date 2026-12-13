/**
 * T-1161 pass 2: 22's A* expands faster and finds what it found: the corner test of a diagonal asks each cardinal
 * neighbour once a node, and the heuristic is read once an edge. The edges are compared with the rule of § Edges read
 * edge by edge, and the searches with a plain A* over the same edges (open set ordered by `f` then tile index).
 */
import { describe, expect, it } from 'vitest';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { DIAGONAL_COST_NUMERATOR, PATH_NODE_LIMIT, STEP_COST, Z_HEURISTIC_COST } from '@core/path-constants';
import { Pathfinder, TileGraph, type MoverOptions } from '@core/pathfinding';
import type { MovementClass, TileIndex } from '@core/types';

const W = 40;
const H = 40;

/** A two-level map of floor with walls, trees and boulders, stairs between the levels, restricted and snowy tiles. */
function scatterMap(seed: number): { map: Map3D; doors: Set<TileIndex>; shut: Set<TileIndex> } {
  let s = seed;
  const rnd = (): number => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 0x1_0000_0000;
  };
  const map = new Map3D(W, H, 3);
  map.kind.fill(TileKind.Wall);
  const doors = new Set<TileIndex>();
  const shut = new Set<TileIndex>();
  for (const z of [0, 1]) {
    for (let y = 1; y < H - 1; y += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        const i = map.index(x, y, z);
        const roll = rnd();
        map.setKind(i, roll < 0.18 ? TileKind.Wall : roll < 0.22 ? TileKind.Tree : roll < 0.24 ? TileKind.Boulder : TileKind.Floor, 1);
        if (roll > 0.95) map.setFlag(i, TileFlag.Restricted, true);
        else if (roll > 0.9) map.setFlag(i, TileFlag.Snow, true);
        else if (roll > 0.88) doors.add(i);
        else if (roll > 0.87) shut.add(i);
      }
    }
  }
  for (let k = 0; k < 6; k += 1) {
    const x = 2 + Math.floor(rnd() * (W - 4));
    const y = 2 + Math.floor(rnd() * (H - 4));
    map.setKind(map.index(x, y, 0), TileKind.StairsUp, 1);
    map.setKind(map.index(x, y, 1), TileKind.StairsDown, 1);
  }
  return { map, doors, shut };
}

function graphOf(seed: number): TileGraph {
  const { map, doors, shut } = scatterMap(seed);
  return new TileGraph(map, {
    doorAt: (i) => doors.has(i),
    // A door blocks the large; a shut building blocks everyone (a diagonal past it is cut too).
    blocksMovementAt: (i, cls) => shut.has(i) || (cls === 'large' && doors.has(i)),
  });
}

const HORIZONTALS: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** § Edges as written: every horizontal neighbour, a diagonal cut by either cardinal it passes; then the vertical edges. */
function ruleEdges(graph: TileGraph, i: TileIndex, cls: MovementClass, mover: MoverOptions): [TileIndex, number][] {
  const map = graph.map;
  const out: [TileIndex, number][] = [];
  const x = map.xOf(i);
  const y = map.yOf(i);
  const z = map.zOf(i);
  for (const [dx, dy] of HORIZONTALS) {
    if (!map.inBounds(x + dx, y + dy, z)) continue;
    const j = map.index(x + dx, y + dy, z);
    if (!graph.passable(j, cls, mover)) continue;
    if (dx !== 0 && dy !== 0) {
      if (graph.cornerBlocksFor(map.index(x + dx, y, z), cls, mover) || graph.cornerBlocksFor(map.index(x, y + dy, z), cls, mover)) continue;
      out.push([j, Math.trunc((graph.cost(j, cls, mover) * DIAGONAL_COST_NUMERATOR) / STEP_COST)]);
    } else out.push([j, graph.cost(j, cls, mover)]);
  }
  graph.forEachVerticalEdge(i, cls, (to, c) => out.push([to, c]), mover);
  return out;
}

/** A plain A*: the open set ordered by `f` then tile index, a node closed when first popped, `PATH_NODE_LIMIT` nodes. */
function plainAStar(graph: TileGraph, from: TileIndex, to: TileIndex, cls: MovementClass, mover: MoverOptions): readonly TileIndex[] | 'unreachable' | 'too_far' {
  const map = graph.map;
  const h = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(to)), Math.abs(map.yOf(t) - map.yOf(to))) * STEP_COST
    + Math.abs(map.zOf(t) - map.zOf(to)) * Z_HEURISTIC_COST;
  const g = new Map<TileIndex, number>([[from, 0]]);
  const parent = new Map<TileIndex, TileIndex>();
  const closed = new Set<TileIndex>();
  const open: [number, TileIndex][] = [[h(from), from]];
  let expanded = 0;
  while (open.length > 0) {
    let best = 0;
    for (let k = 1; k < open.length; k += 1) {
      const a = open[k] as [number, TileIndex];
      const b = open[best] as [number, TileIndex];
      if (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])) best = k;
    }
    const cur = (open.splice(best, 1)[0] as [number, TileIndex])[1];
    if (cur === to) {
      const path: TileIndex[] = [];
      for (let at = cur; at !== from; at = parent.get(at) as TileIndex) path.unshift(at);
      return path;
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    expanded += 1;
    if (expanded >= PATH_NODE_LIMIT) return 'too_far';
    const gc = g.get(cur) as number;
    graph.forEachEdge(cur, cls, (next, c) => {
      const ng = gc + c;
      if (ng >= (g.get(next) ?? Number.MAX_SAFE_INTEGER)) return;
      g.set(next, ng);
      parent.set(next, cur);
      open.push([ng + h(next), next]);
    }, mover);
  }
  return 'unreachable';
}

const CLASSES: readonly MovementClass[] = ['walker', 'large', 'small'];
const MOVERS: readonly MoverOptions[] = [{}, { faction: 'fortress' }];

describe('T-1161 A* expands faster and finds the same paths', () => {
  it('gives every tile the edges of § Edges, in their order, for each class and mover', () => {
    for (const seed of [1, 2, 3]) {
      const graph = graphOf(seed);
      for (let i = 0; i < graph.map.tileCount; i += 1) {
        for (const cls of CLASSES) for (const mover of MOVERS) expect(graph.edges(i, cls, mover)).toEqual(ruleEdges(graph, i, cls, mover));
      }
    }
  });

  it('finds the path a plain A* finds, served a few nodes a tick', () => {
    let checked = 0;
    let ready = 0;
    for (const seed of [4, 5]) {
      const graph = graphOf(seed);
      const map = graph.map;
      const floors: TileIndex[] = [];
      for (let i = 0; i < map.tileCount; i += 1) if (graph.passable(i, 'walker')) floors.push(i);
      const finder = new Pathfinder(map, graph);
      for (let k = 0; k < 60; k += 1) {
        const from = floors[(k * 97) % floors.length] as TileIndex;
        const to = floors[(k * 389 + 11) % floors.length] as TileIndex;
        const cls = CLASSES[k % CLASSES.length] as MovementClass;
        const mover = MOVERS[k % MOVERS.length] as MoverOptions;
        const id = finder.requestPath(1, from, to, cls, 'job', {}, mover);
        for (let t = 0; t < 10_000 && finder.pathResult(id).state === 'pending'; t += 1) finder.tick(37);
        const got = finder.pathResult(id);
        const want = plainAStar(graph, from, to, cls, mover);
        if (typeof want === 'string') expect(got).toEqual({ state: 'failed', reason: want });
        else {
          expect(got).toEqual({ state: 'ready', path: want });
          ready += 1;
        }
        finder.release(id);
        checked += 1;
      }
    }
    expect(checked).toBe(120);
    expect(ready).toBeGreaterThan(60);
  });

  it('finds the same paths with many requests of different classes and movers served in one tick, the map changing between ticks', () => {
    const graph = graphOf(6);
    const map = graph.map;
    const floors: TileIndex[] = [];
    for (let i = 0; i < map.tileCount; i += 1) if (graph.passable(i, 'walker')) floors.push(i);
    const finder = new Pathfinder(map, graph);
    for (let round = 0; round < 3; round += 1) {
      const asked: { id: number; from: TileIndex; to: TileIndex; cls: MovementClass; mover: MoverOptions }[] = [];
      for (let k = 0; k < 12; k += 1) {
        const from = floors[(k * 131 + round * 7) % floors.length] as TileIndex;
        const to = floors[(k * 433 + 29 + round * 13) % floors.length] as TileIndex;
        const cls = CLASSES[(k + round) % CLASSES.length] as MovementClass;
        const mover = MOVERS[Math.floor(k / 3) % MOVERS.length] as MoverOptions;
        asked.push({ id: finder.requestPath(1, from, to, cls, 'job', {}, mover), from, to, cls, mover });
      }
      while (asked.some((a) => finder.pathResult(a.id).state === 'pending')) finder.tick();
      for (const a of asked) {
        const want = plainAStar(graph, a.from, a.to, a.cls, a.mover);
        expect(finder.pathResult(a.id)).toEqual(typeof want === 'string' ? { state: 'failed', reason: want } : { state: 'ready', path: want });
        finder.release(a.id);
      }
      // A wall across the middle before the next round's searches: what the last tick read is not kept.
      for (let y = 1; y < H - 1; y += 1) map.setKind(map.index(20 + round, y, 0), TileKind.Wall, 1);
    }
  });
});
