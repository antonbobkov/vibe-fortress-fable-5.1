/**
 * T-854-diagonal-past-locked-doors: a door the mover may not pass stands beside a diagonal step as a
 * wall does (22 § Edges). A locked door stops everyone, so the labels (no mover) see it; an unlocked
 * one stops only the movers it blocks (wild, large, hostiles that do not open doors, pets at a
 * `no_pets` door). Locking or unlocking refreshes the labels of the corner it stands at, the movement
 * helper refuses a diagonal whose corner was locked after its path was found, and a cached route
 * that cuts a corner in a chunk it does not enter is dropped when that chunk changes.
 */
import { describe, it, expect } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, createEntityStore, type Creature, type Motion, type Position } from '@core/components';
import { Map3D, TileKind } from '@core/map3d';
import { MovementHelper, type MovementContext } from '@core/movement';
import { STEP_COST } from '@core/path-constants';
import { PathingCore, TileGraph, type MoverOptions, type TerrainHooks } from '@core/pathfinding';
import { SpatialIndex } from '@core/spatial';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { TestWorld } from '../scenarios/test-world';
import { fillRect, put, solidMap } from './path-fixtures';

/** Doors on the given tiles, with 14's passability rule; `locked` holds the locked ones. */
function doorHooks(doors: ReadonlySet<TileIndex>, locked: ReadonlySet<TileIndex>): Partial<TerrainHooks> {
  return {
    doorAt: (i) => doors.has(i),
    blocksMovementAt: (i: TileIndex, cls: MovementClass, faction: string | undefined, mover?: MoverOptions) => {
      if (!doors.has(i)) return false;
      if (locked.has(i) || cls === 'large') return true;
      if (faction === undefined) return false;
      if (faction === 'wild') return true;
      return faction.startsWith('hostile') && mover?.opensDoors !== true;
    },
  };
}

/**
 * The stair's foot of the three-year script's second line, at (fx, fy): an outer corridor west of
 * it, a door east and a door south of it, and the dug corner south-east of it, which opens on the
 * hall behind the doors.
 */
function foot(map: Map3D, fx: number, fy: number): { outer: TileIndex; foot: TileIndex; east: TileIndex; south: TileIndex; corner: TileIndex; inner: TileIndex } {
  fillRect(map, fx - 4, fy, fx, fy, 0, TileKind.Floor);
  const east = put(map, fx + 1, fy, 0, TileKind.Floor);
  const south = put(map, fx, fy + 1, 0, TileKind.Floor);
  fillRect(map, fx + 1, fy + 1, fx + 5, fy + 5, 0, TileKind.Floor);
  put(map, fx + 2, fy, 0, TileKind.Floor);
  put(map, fx, fy + 2, 0, TileKind.Floor);
  return {
    outer: map.index(fx - 4, fy, 0),
    foot: map.index(fx, fy, 0),
    east,
    south,
    corner: map.index(fx + 1, fy + 1, 0),
    inner: map.index(fx + 5, fy + 5, 0),
  };
}

describe('T-854-diagonal-past-locked-doors: the edge', () => {
  it('a locked door beside a diagonal stops it for everyone; an unlocked one only for the movers it blocks', () => {
    const map = solidMap(12, 12, 1);
    const t = foot(map, 5, 5);
    const doors = new Set([t.east, t.south]);
    const locked = new Set<TileIndex>();
    const graph = new TileGraph(map, doorHooks(doors, locked));
    const dwarf = { faction: 'fortress' };
    const gloam = { faction: 'hostile:gloam', opensDoors: true };
    const trollkin = { faction: 'hostile:gloam' };
    // Unlocked: a dwarf and a goblin, who pass the doors, may cut the corner.
    expect(graph.hasEdge(t.foot, t.corner, 'walker')).toBe(true);
    expect(graph.hasEdge(t.foot, t.corner, 'walker', dwarf)).toBe(true);
    expect(graph.hasEdge(t.foot, t.corner, 'walker', gloam)).toBe(true);
    // A trollkin, a wild beast and a large creature, whom a closed door stops, may not.
    expect(graph.hasEdge(t.foot, t.corner, 'walker', trollkin)).toBe(false);
    expect(graph.hasEdge(t.foot, t.corner, 'walker', { faction: 'wild' })).toBe(false);
    expect(graph.hasEdge(t.foot, t.corner, 'large')).toBe(false);
    // One door locked, the other a wall's worth of nothing: the locked one alone stops the diagonal.
    locked.add(t.east);
    expect(graph.hasEdge(t.foot, t.corner, 'walker')).toBe(false);
    expect(graph.hasEdge(t.foot, t.corner, 'walker', dwarf)).toBe(false);
    expect(graph.hasEdge(t.foot, t.corner, 'walker', gloam)).toBe(false);
    // A locked door and a wall.
    map.setKind(t.south, TileKind.Wall, 1);
    expect(graph.hasEdge(t.foot, t.corner, 'walker', dwarf)).toBe(false);
    // Unlocked again beside the wall: the wall stops it as it always did.
    locked.delete(t.east);
    expect(graph.hasEdge(t.foot, t.corner, 'walker', dwarf)).toBe(false);
    map.setKind(t.south, TileKind.Floor, 1);
    expect(graph.hasEdge(t.foot, t.corner, 'walker', dwarf)).toBe(true);
  });
});

describe('T-854-diagonal-past-locked-doors: the labels', () => {
  it('locking the two doors at a corner where four chunks meet splits the labels; unlocking joins them', () => {
    // The foot at (15, 15), its doors in the chunks east and south of it, its corner in a fourth.
    const map = solidMap(40, 40, 1);
    const t = foot(map, 15, 15);
    expect(new Set([t.foot, t.east, t.south, t.corner].map((i) => map.chunkOf(i))).size).toBe(4);
    const doors = new Set([t.east, t.south]);
    const locked = new Set<TileIndex>();
    const core = new PathingCore(map, doorHooks(doors, locked));
    expect(core.connectivity.reachable(t.outer, t.inner, 'walker')).toBe(true);
    // 14 locks a door and dirties its chunk; only the doors' chunks are marked.
    for (const d of doors) {
      locked.add(d);
      map.markChunkDirty(d, true, true);
    }
    core.onTickEnd();
    expect(core.connectivity.reachable(t.outer, t.inner, 'walker')).toBe(false);
    expect(core.connectivity.reachable(t.outer, t.foot, 'walker')).toBe(true);
    // The incremental labels are those of a full rebuild.
    const fresh = new PathingCore(map, doorHooks(doors, locked));
    for (const a of [t.outer, t.foot, t.corner, t.inner]) {
      for (const b of [t.outer, t.foot, t.corner, t.inner]) {
        expect(core.connectivity.reachable(a, b, 'walker')).toBe(fresh.connectivity.reachable(a, b, 'walker'));
      }
    }
    // Before this rule the corner joined them: one door unlocked joins them through its doorway.
    locked.delete(t.east);
    map.markChunkDirty(t.east, true, true);
    core.onTickEnd();
    expect(core.connectivity.reachable(t.outer, t.inner, 'walker')).toBe(true);
  });
});

function harness(map: Map3D, hooks: Partial<TerrainHooks>): { pathing: PathingCore; movement: MovementHelper; entities: ReturnType<typeof createEntityStore>; ctx: MovementContext; spawn: (tile: TileIndex) => EntityId } {
  const entities = createEntityStore();
  const spatial = new SpatialIndex(map, entities);
  const pathing = new PathingCore(map, hooks, { cache: true });
  const movement = new MovementHelper(map, entities, spatial, pathing);
  const ctx: MovementContext = { tick: 0, emit: () => undefined };
  const spawn = (tile: TileIndex): EntityId => {
    const id = entities.create('creature');
    entities.add<Position>(id, C.Position, map.unpack(tile));
    entities.add<Creature>(id, C.Creature, { species: 1, name: 'test', sex: 0, ageTicks: 0, faction: 'fortress', sizeClass: 60, bodyPlan: 1 });
    entities.add<Motion>(id, C.Motion, { pathId: 0, stepIndex: 0, progress: 0, speed: STEP_COST, movementClass: 'walker', repathCount: 0, waitUntil: 0 });
    spatial.insert(id, tile);
    return id;
  };
  return { pathing, movement, entities, ctx, spawn };
}

describe('T-854-diagonal-past-locked-doors: a path found before the lock', () => {
  it('the movement helper refuses the diagonal once its corner doors are locked', () => {
    const map = solidMap(12, 12, 1);
    const t = foot(map, 5, 5);
    const doors = new Set([t.east, t.south]);
    const locked = new Set<TileIndex>();
    const h = harness(map, doorHooks(doors, locked));
    const id = h.spawn(t.foot);
    const pathId = h.pathing.pathfinder.requestPath(id, t.foot, t.corner, 'walker', 'job', {}, { faction: 'fortress' });
    h.pathing.pathfinder.tick();
    expect(h.pathing.pathfinder.path(pathId)).toEqual([t.corner]);
    const m = h.entities.get<Motion>(id, C.Motion) as Motion;
    h.entities.add<Motion>(id, C.Motion, { ...m, pathId });
    locked.add(t.east);
    locked.add(t.south);
    expect(h.movement.moveAlongPath(id, h.ctx)).toBe('blocked');
    expect(h.movement.tileOf(id)).toBe(t.foot);
  });

  it('a cached route cutting a corner in a chunk it does not enter is dropped when that corner locks', () => {
    // The foot at (15, 15): the route foot -> corner -> hall crosses chunks 0 and the one south-east;
    // the doors stand in the chunks east and south. A long way round joins the outer and inner sides.
    const map = solidMap(40, 40, 1);
    const t = foot(map, 15, 15);
    fillRect(map, 11, 15, 11, 30, 0, TileKind.Floor);
    fillRect(map, 11, 30, 20, 30, 0, TileKind.Floor);
    fillRect(map, 20, 20, 20, 30, 0, TileKind.Floor);
    const doors = new Set([t.east, t.south]);
    const locked = new Set<TileIndex>();
    const h = harness(map, doorHooks(doors, locked));
    const id = h.spawn(t.outer);
    const first = h.pathing.pathfinder.requestPath(id, t.outer, t.inner, 'walker', 'job', {}, { faction: 'fortress' });
    h.pathing.pathfinder.tick();
    const before = h.pathing.pathfinder.path(first) as readonly TileIndex[];
    expect(before).toContain(t.corner);
    expect(before).not.toContain(t.east);
    expect(before).not.toContain(t.south);
    for (const d of doors) {
      locked.add(d);
      map.markChunkDirty(d, true, true);
    }
    h.pathing.onTickEnd();
    expect(h.pathing.connectivity.reachable(t.outer, t.inner, 'walker')).toBe(true);
    const second = h.pathing.pathfinder.requestPath(id, t.outer, t.inner, 'walker', 'job', {}, { faction: 'fortress' });
    for (let k = 0; k < 10 && h.pathing.pathfinder.pathResult(second).state === 'pending'; k += 1) h.pathing.pathfinder.tick();
    const after = h.pathing.pathfinder.path(second) as readonly TileIndex[];
    expect(after).not.toContain(t.corner);
    expect(after).toContain(map.index(11, 30, 0));
  });
});

describe('T-854-diagonal-past-locked-doors: in the game', () => {
  it('a second line locked on a dug corner holds: the labels split and a goblin does not walk past it', () => {
    const Z = FLAT_TEST_SURFACE_Z;
    const w = new TestWorld({ seed: 't854-corner', world: 'flat-test', embark: 'none' });
    const granite = w.game.registry.table('materials').index('granite');
    const terrain = w.game.world.services.terrain;
    for (let y = 30; y <= 52; y += 1) for (let x = 30; x <= 52; x += 1) terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
    const floor = (x: number, y: number): void => terrain.setKind(w.index(x, y, Z), TileKind.Floor, granite);
    // The foot at (40, 40): a corridor west to the edge of the box, doors east and south, a hall behind.
    for (let x = 31; x <= 40; x += 1) floor(x, 40);
    floor(41, 40);
    floor(40, 41);
    floor(42, 40);
    floor(40, 42);
    for (let y = 42; y <= 48; y += 1) for (let x = 40; x <= 48; x += 1) floor(x, y);
    for (let y = 40; y <= 48; y += 1) for (let x = 42; x <= 48; x += 1) floor(x, y);
    const east = w.build('door', w.index(41, 40, Z), 'granite');
    const south = w.build('door', w.index(40, 41, Z), 'granite');
    // The corner, a flank of both doors, is dug afterwards, as the fortress's own digging did.
    floor(41, 41);
    w.step(1);
    const outer = w.index(32, 40, Z);
    const inner = w.index(46, 46, Z);
    expect(w.reachable(outer, inner)).toBe(true);
    for (const d of [east, south]) expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: d, mode: 'locked' }).ok).toBe(true);
    w.step(20);
    expect(w.reachable(outer, inner)).toBe(false);
    expect(w.findPath(w.index(40, 40, Z), inner)).toBeNull();
    const gloam = w.spawnCreature('gloam_warrior', w.index(34, 40, Z), 'hostile:gloam');
    const movement = w.game.world.services.movement!;
    let outcome = '';
    for (let k = 0; k < 400 && outcome !== 'arrived' && outcome !== 'unreachable'; k += 1) {
      outcome = movement.walkTo(gloam, inner, 'combat', { tick: w.tick, emit: (e) => w.game.world.emit(e) });
      w.step(1);
    }
    expect(outcome).toBe('unreachable');
    const at = w.game.world.entities.get(gloam, C.Position)!;
    expect(at.x <= 40 && at.y <= 40).toBe(true);
    // Unlocked, the doors let the fortress (and a goblin) through again.
    for (const d of [east, south]) expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: d, mode: 'open' }).ok).toBe(true);
    w.step(20);
    expect(w.reachable(outer, inner)).toBe(true);
  });
});
