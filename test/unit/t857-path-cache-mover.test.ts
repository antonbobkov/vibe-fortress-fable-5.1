/**
 * T-857-path-cache-mover: a cached route is served only to a mover that passes where its finder
 * passed (22 § Path cache). Passability and cost depend on the mover (a door stops a trollkin and
 * not a dwarf, the forbidden set stops only the fortress), so the cache's key carries the mover's
 * facts. Before, a dwarf's route through an unlocked door was handed to a trollkin asking from the
 * same chunk for the same tile, and the trollkin was stopped at the door each time it asked again.
 */
import { describe, it, expect } from 'vitest';
import { C, createEntityStore, type Creature, type Motion, type Position } from '@core/components';
import { Map3D, TileKind } from '@core/map3d';
import { MovementHelper, type MovementContext } from '@core/movement';
import { STEP_COST } from '@core/path-constants';
import { PathingCore, type MoverOptions, type TerrainHooks } from '@core/pathfinding';
import { SpatialIndex } from '@core/spatial';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { fillRect, put, solidMap } from './path-fixtures';

/** 14's door rule for unlocked doors: `large`, `wild` and hostiles that do not open doors are stopped. */
function doorHooks(doors: ReadonlySet<TileIndex>, forbidden: ReadonlySet<TileIndex> = new Set()): Partial<TerrainHooks> {
  return {
    doorAt: (i) => doors.has(i),
    forbidden: (i) => forbidden.has(i),
    blocksMovementAt: (i: TileIndex, cls: MovementClass, faction: string | undefined, mover?: MoverOptions) => {
      if (!doors.has(i)) return false;
      if (cls === 'large') return true;
      if (faction === undefined) return false;
      if (faction === 'wild') return true;
      return faction.startsWith('hostile') && mover?.opensDoors !== true;
    },
  };
}

/**
 * A corridor along y = 5 from x = 1 to x = 30 with a short way through (10, 5) and a long way
 * round it: down at x = 8 to y = 12, across to x = 12 and up again.
 */
function corridor(map: Map3D): { gate: TileIndex; target: TileIndex; detour: TileIndex } {
  fillRect(map, 1, 5, 30, 5, 0, TileKind.Floor);
  fillRect(map, 8, 5, 8, 12, 0, TileKind.Floor);
  fillRect(map, 8, 12, 12, 12, 0, TileKind.Floor);
  fillRect(map, 12, 5, 12, 12, 0, TileKind.Floor);
  return { gate: put(map, 10, 5, 0, TileKind.Floor), target: map.index(30, 5, 0), detour: map.index(10, 12, 0) };
}

function settle(core: PathingCore, id: number): readonly TileIndex[] | null {
  for (let k = 0; k < 20 && core.pathfinder.pathResult(id).state === 'pending'; k += 1) core.pathfinder.tick();
  return core.pathfinder.path(id);
}

const DWARF: MoverOptions = { faction: 'fortress', size: 60 };
const TROLLKIN: MoverOptions = { faction: 'hostile:gloam', size: 70 };
const GLOAM: MoverOptions = { faction: 'hostile:gloam', size: 60, opensDoors: true };

describe('T-857-path-cache-mover: the key', () => {
  it('a dwarf\'s cached route through a door is not served to a trollkin the door stops', () => {
    const map = solidMap(40, 20, 1);
    const t = corridor(map);
    const core = new PathingCore(map, doorHooks(new Set([t.gate])), { cache: true });
    const a = map.index(2, 5, 0);
    const b = map.index(3, 5, 0);
    expect(map.chunkOf(a)).toBe(map.chunkOf(b));
    const dwarf = settle(core, core.pathfinder.requestPath(1, a, t.target, 'walker', 'job', {}, DWARF)) as readonly TileIndex[];
    expect(dwarf).toContain(t.gate);
    expect(core.pathfinder.cacheSize).toBe(1);
    // The trollkin asks from the same chunk for the same tile: it gets the long way round.
    const troll = settle(core, core.pathfinder.requestPath(2, b, t.target, 'walker', 'combat', {}, TROLLKIN)) as readonly TileIndex[];
    expect(troll).not.toContain(t.gate);
    expect(troll).toContain(t.detour);
    // Every step of it is one the trollkin may take.
    let prev = b;
    for (const next of troll) {
      expect(core.graph.hasEdge(prev, next, 'walker', TROLLKIN)).toBe(true);
      prev = next;
    }
    // Each mover's route is cached under its own key, and each is served its own again.
    expect(core.pathfinder.cacheSize).toBe(2);
    expect(settle(core, core.pathfinder.requestPath(3, b, t.target, 'walker', 'combat', {}, TROLLKIN))).toContain(t.detour);
    expect(settle(core, core.pathfinder.requestPath(4, b, t.target, 'walker', 'job', {}, DWARF))).toContain(t.gate);
  });

  it('a mover with the same facts shares the route: another dwarf, and a goblin that opens doors is not a trollkin', () => {
    const map = solidMap(40, 20, 1);
    const t = corridor(map);
    const core = new PathingCore(map, doorHooks(new Set([t.gate])), { cache: true });
    settle(core, core.pathfinder.requestPath(1, map.index(2, 5, 0), t.target, 'walker', 'job', {}, DWARF));
    settle(core, core.pathfinder.requestPath(2, map.index(3, 5, 0), t.target, 'walker', 'job', {}, { faction: 'fortress', size: 60 }));
    expect(core.pathfinder.cacheSize).toBe(1);
    // A walker's size does not change where it may walk: two goblins of different sizes share a key.
    settle(core, core.pathfinder.requestPath(3, map.index(2, 5, 0), t.target, 'walker', 'combat', {}, GLOAM));
    settle(core, core.pathfinder.requestPath(4, map.index(3, 5, 0), t.target, 'walker', 'combat', {}, { ...GLOAM, size: 90 }));
    expect(core.pathfinder.cacheSize).toBe(2);
  });

  it('a wild beast\'s route through a forbidden tile is not served to a dwarf', () => {
    const map = solidMap(40, 20, 1);
    const t = corridor(map);
    const core = new PathingCore(map, doorHooks(new Set(), new Set([t.gate])), { cache: true });
    const beast = settle(core, core.pathfinder.requestPath(1, map.index(2, 5, 0), t.target, 'walker', 'wander', {}, { faction: 'wild' })) as readonly TileIndex[];
    expect(beast).toContain(t.gate);
    const dwarf = settle(core, core.pathfinder.requestPath(2, map.index(3, 5, 0), t.target, 'walker', 'job', {}, DWARF)) as readonly TileIndex[];
    expect(dwarf).not.toContain(t.gate);
    expect(dwarf).toContain(t.detour);
  });
});

describe('T-857-path-cache-mover: the walk', () => {
  it('a trollkin after a dwarf walks round the door and arrives, and is never stopped at it', () => {
    const map = solidMap(40, 20, 1);
    const t = corridor(map);
    const entities = createEntityStore();
    const spatial = new SpatialIndex(map, entities);
    const core = new PathingCore(map, doorHooks(new Set([t.gate])), { cache: true });
    const movement = new MovementHelper(map, entities, spatial, core);
    const ctx: MovementContext = { tick: 0, emit: () => undefined };
    const spawn = (tile: TileIndex, faction: string): EntityId => {
      const id = entities.create('creature');
      entities.add<Position>(id, C.Position, map.unpack(tile));
      entities.add<Creature>(id, C.Creature, { species: 1, name: 'test', sex: 0, ageTicks: 0, faction, sizeClass: 60, bodyPlan: 1 });
      entities.add<Motion>(id, C.Motion, { pathId: 0, stepIndex: 0, progress: 0, speed: STEP_COST, movementClass: 'walker', repathCount: 0, waitUntil: 0 });
      spatial.insert(id, tile);
      return id;
    };
    settle(core, core.pathfinder.requestPath(1, map.index(2, 5, 0), t.target, 'walker', 'job', {}, DWARF));
    const troll = spawn(map.index(3, 5, 0), 'hostile:gloam');
    let outcome = '';
    for (let k = 0; k < 400 && outcome !== 'arrived' && outcome !== 'unreachable'; k += 1) {
      outcome = movement.walkTo(troll, t.target, 'combat', { ...ctx, tick: k });
      core.pathfinder.tick();
    }
    // Served the dwarf's route, it was stopped at the door at each ask until `REPATH_LIMIT`.
    expect(outcome).toBe('arrived');
    expect(entities.get<Motion>(troll, C.Motion)?.repathCount).toBe(0);
  });
});

describe('T-857-path-cache-mover: a save', () => {
  it('a route saves and loads under its mover\'s key; a key that names no mover is dropped on load', () => {
    const map = solidMap(40, 20, 1);
    const t = corridor(map);
    const core = new PathingCore(map, doorHooks(new Set([t.gate])), { cache: true });
    settle(core, core.pathfinder.requestPath(1, map.index(2, 5, 0), t.target, 'walker', 'job', {}, DWARF));
    const state = core.pathfinder.saveState();
    expect(state.cache.length).toBe(1);
    const loaded = new PathingCore(map, doorHooks(new Set([t.gate])), { cache: true });
    loaded.pathfinder.loadState(state);
    expect(loaded.pathfinder.cacheSize).toBe(1);
    const entry = state.cache[0]!;
    const older = { ...state, cache: [{ ...entry, key: entry.key.split('|').slice(0, 3).join('|') }] };
    loaded.pathfinder.loadState(older);
    expect(loaded.pathfinder.cacheSize).toBe(0);
  });
});
