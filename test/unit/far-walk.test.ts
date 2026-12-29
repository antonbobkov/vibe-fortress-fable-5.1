/**
 * T-1806: a walk whose search meets its limit is searched for again along the way over the regions (22 § Far walks),
 * a place no way is found to is not searched for at every tick, and all of it is saved.
 */
import { describe, expect, it } from 'vitest';
import { C, createEntityStore, type Creature, type Motion } from '@core/components';
import { Map3D, TileKind } from '@core/map3d';
import { MovementHelper } from '@core/movement';
import { FAR_NODE_LIMIT, FAR_RETRY_TICKS, PATH_NODE_LIMIT } from '@core/path-constants';
import { PathingCore, type TerrainHooks } from '@core/pathfinding';
import { RegionGuide } from '@core/region-guide';
import { serializeJson } from '@core/serialize';
import { SpatialIndex } from '@core/spatial';
import type { EntityId, TileIndex } from '@core/types';
import { fillRect, put, solidMap } from './path-fixtures';

const SIDE = 96;

/** Two open levels joined by one stair in the far corner: under the walker's feet lies the place, the whole level's length away. */
function twoHalls(): { map: Map3D; from: TileIndex; to: TileIndex } {
  const map = solidMap(SIDE, SIDE, 2);
  fillRect(map, 0, 0, SIDE - 1, SIDE - 1, 1, TileKind.Floor);
  fillRect(map, 0, 0, SIDE - 1, SIDE - 1, 0, TileKind.Floor);
  put(map, SIDE - 2, SIDE - 2, 1, TileKind.StairsDown);
  put(map, SIDE - 2, SIDE - 2, 0, TileKind.StairsUp);
  return { map, from: map.index(2, 2, 1), to: map.index(2, 2, 0) };
}

function walker(map: Map3D, from: TileIndex, hooks: Partial<TerrainHooks> = {}): { movement: MovementHelper; pathing: PathingCore; id: EntityId } {
  const entities = createEntityStore();
  const spatial = new SpatialIndex(map, entities);
  const pathing = new PathingCore(map, hooks);
  const movement = new MovementHelper(map, entities, spatial, pathing);
  const id = entities.create('creature');
  entities.add<Creature>(id, C.Creature, { species: 1, name: 'test', sex: 0, ageTicks: 0, faction: 'fortress', sizeClass: 60, bodyPlan: 1 });
  entities.add<Motion>(id, C.Motion, { pathId: 0, stepIndex: 0, progress: 0, speed: 1000, movementClass: 'walker', repathCount: 0, waitUntil: 0 });
  movement.teleport(id, from);
  return { movement, pathing, id };
}

describe('T-1806 far walks', () => {
  it('finds the way past the first limit, with a small second search', () => {
    const { map, from, to } = twoHalls();
    const { pathfinder } = new PathingCore(map);
    expect(pathfinder.searchImmediate(from, to, 'walker')).toBeNull();
    const id = pathfinder.requestPath(1, from, to, 'walker');
    const nodes = pathfinder.tick();
    const result = pathfinder.pathResult(id);
    expect(result.state).toBe('ready');
    const path = result.state === 'ready' ? result.path : [];
    expect(path.at(-1)).toBe(to);
    // 92 diagonal steps to the stair, one down and 92 back, give or take what the regions' borders cost.
    expect(path.length).toBeLessThan(200);
    expect(nodes - PATH_NODE_LIMIT).toBeLessThan(2000);
  });

  it('goes on over several ticks, through a save, to the same way', () => {
    const { map, from, to } = twoHalls();
    const whole = new PathingCore(map).pathfinder;
    const id = whole.requestPath(1, from, to, 'walker');
    whole.tick();
    let core = new PathingCore(map).pathfinder;
    core.requestPath(1, from, to, 'walker');
    for (let k = 0; k < 200 && core.openRequests > 0; k += 1) {
      core.tick(83);
      const state = JSON.parse(JSON.stringify(core.saveState())) as ReturnType<typeof core.saveState>;
      core = new PathingCore(map).pathfinder;
      core.loadState(state);
    }
    expect(core.path(id)).toEqual(whole.path(id));
  });

  it('can be saved on the tick its first search ends on', () => {
    const { map, from, to } = twoHalls();
    const whole = new PathingCore(map).pathfinder;
    const id = whole.requestPath(1, from, to, 'walker');
    expect(whole.tick(PATH_NODE_LIMIT)).toBe(PATH_NODE_LIMIT);
    expect(whole.saveState().requests[0]).toMatchObject({ far: true, state: 'running', expanded: 0 });
    const loaded = new PathingCore(map).pathfinder;
    loaded.loadState(JSON.parse(serializeJson(whole.saveState())) as ReturnType<typeof whole.saveState>);
    whole.tick();
    loaded.tick();
    expect(whole.path(id)).not.toBeNull();
    expect(loaded.path(id)).toEqual(whole.path(id));
  });

  it('a place closed to the walker fails within both limits, and is not searched for again for a while', () => {
    const { map, from, to } = twoHalls();
    // The labels do not see the forbidden set: they say the place is joined.
    const { movement, pathing, id } = walker(map, from, { forbidden: (i) => i === map.index(SIDE - 2, SIDE - 2, 0) });
    let tick = 0;
    let nodes = 0;
    const ask = (): string => {
      tick += 1;
      nodes += pathing.pathfinder.tick();
      return movement.walkTo(id, to, 'job', { tick, emit: () => {} });
    };
    while (ask() !== 'unreachable');
    expect(nodes).toBeLessThanOrEqual(PATH_NODE_LIMIT + FAR_NODE_LIMIT);
    const failed = tick;
    const spent = nodes;
    while (ask() === 'unreachable');
    expect(tick - failed).toBe(FAR_RETRY_TICKS);
    expect(nodes).toBe(spent);
  });

  it('a tile this walker may not enter gets no second search, and the tile beside it is asked for at once', () => {
    const { map, from, to } = twoHalls();
    // The labels ask for no faction, as with a door shut to some: they say the place is joined.
    const { movement, pathing, id } = walker(map, from, { blocksMovementAt: (i, _cls, faction) => i === to && faction !== undefined });
    let tick = 0;
    let nodes = 0;
    const ask = (target: number): string => {
      tick += 1;
      nodes += pathing.pathfinder.tick();
      return movement.walkTo(id, target, 'combat', { tick, emit: () => {} });
    };
    while (ask(to) !== 'unreachable');
    expect(nodes).toBeLessThanOrEqual(PATH_NODE_LIMIT);
    expect(ask(to)).toBe('unreachable');
    expect(ask(to - 1)).toBe('pending');
  });

  it('the guide after digging is that of the map relabelled whole', () => {
    let s = 5;
    const rnd = (n: number): number => {
      s = (Math.imul(s, 1103515245) + 12345) >>> 0;
      return Math.floor((s / 0x1_0000_0000) * n);
    };
    const map = solidMap(48, 48, 3);
    for (let k = 0; k < 3600; k += 1) put(map, rnd(48), rnd(48), rnd(3), TileKind.Floor);
    const core = new PathingCore(map);
    for (let round = 0; round < 6; round += 1) {
      for (let k = 0; k < 60; k += 1) {
        const [x, y] = [1 + rnd(46), 1 + rnd(46)];
        if (k % 6 === 0) {
          put(map, x, y, 1, TileKind.StairsUp);
          put(map, x, y, 2, TileKind.StairsDown);
        } else put(map, x, y, rnd(3), k % 5 === 0 ? TileKind.Wall : TileKind.Floor);
      }
      core.onTickEnd();
      const fresh = new PathingCore(map);
      let target = 0;
      while (core.connectivity.label(target, 'walker') === 0) target = rnd(map.tileCount);
      const running = core.connectivity.guideTo(target, 'walker');
      const loaded = new RegionGuide(map, fresh.connectivity, target, 'walker');
      // Asked from opposite ends: what it says does not depend on the order it is asked in.
      const a = Array.from({ length: map.tileCount }, (_, i) => running.toGo(i));
      const b = Array.from({ length: map.tileCount }, (_, i) => loaded.toGo(map.tileCount - 1 - i)).reverse();
      expect(a).toEqual(b);
      expect(a.every((v, i) => Number.isFinite(v) === core.connectivity.reachable(i, target, 'walker'))).toBe(true);
    }
  });
});
