/**
 * T-858-diagonal-past-blocking-buildings: every building that blocks a mover on its own tile stands
 * beside a diagonal step as a wall does (22 § Edges): a raised drawbridge, a closed floodgate, an
 * impassable building (a statue) or a workshop's impassable tile, as well as a door the mover may not
 * pass. A lowered bridge and an open floodgate do not. The designation reach of 24 reads the same
 * rule, so a box behind a locked door at a dug corner is out of reach.
 */
import { describe, it, expect } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { TileGraph, type MoverOptions, type TerrainHooks } from '@core/pathfinding';
import type { MovementClass, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { batchReach } from '@ui/panels/designate';
import { TestWorld } from '../scenarios/test-world';
import { put, solidMap } from './path-fixtures';

/** Buildings that block every mover on the tiles of `shut` (a raised bridge, a closed floodgate, a statue). */
function shutHooks(shut: ReadonlySet<TileIndex>): Partial<TerrainHooks> {
  return {
    blocksMovementAt: (i: TileIndex, _cls: MovementClass, _faction: string | undefined, _mover?: MoverOptions) => shut.has(i),
  };
}

describe('T-858-diagonal-past-blocking-buildings: the edge', () => {
  it('a building that blocks everyone on its tile stops a diagonal beside it, for every mover and the labels', () => {
    const map = solidMap(12, 12, 1);
    // The foot at (5, 5), a tile east and a tile south of it, the corner south-east of it dug.
    const foot = put(map, 5, 5, 0, TileKind.Floor);
    const east = put(map, 6, 5, 0, TileKind.Floor);
    const south = put(map, 5, 6, 0, TileKind.Floor);
    const corner = put(map, 6, 6, 0, TileKind.Floor);
    const shut = new Set<TileIndex>();
    const graph = new TileGraph(map, shutHooks(shut));
    const dwarf = { faction: 'fortress' };
    expect(graph.hasEdge(foot, corner, 'walker', dwarf)).toBe(true);
    // A raised bridge east and a closed floodgate south: no diagonal between them.
    shut.add(east);
    shut.add(south);
    for (const mover of [{}, dwarf, { faction: 'hostile:gloam', opensDoors: true }, { faction: 'wild' }]) {
      expect(graph.hasEdge(foot, corner, 'walker', mover)).toBe(false);
    }
    expect(graph.hasEdge(foot, corner, 'large')).toBe(false);
    expect(graph.cornerBlocks(east, 'walker')).toBe(true);
    expect(graph.cutsCorner(foot, corner, 'walker', dwarf)).toBe(true);
    // One of them alone, beside open floor, is enough.
    shut.delete(south);
    expect(graph.hasEdge(foot, corner, 'walker', dwarf)).toBe(false);
    // Lowered and opened, they are floor to a diagonal.
    shut.delete(east);
    expect(graph.hasEdge(foot, corner, 'walker', dwarf)).toBe(true);
  });
});

describe('T-858-diagonal-past-blocking-buildings: in the game', () => {
  it('a closed floodgate and a statue at a dug corner split the labels; the floodgate opened joins them', () => {
    const Z = FLAT_TEST_SURFACE_Z;
    const w = new TestWorld({ seed: 't858-corner', world: 'flat-test', embark: 'none' });
    const granite = w.game.registry.table('materials').index('granite');
    const terrain = w.game.world.services.terrain;
    for (let y = 30; y <= 52; y += 1) for (let x = 30; x <= 52; x += 1) terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
    const floor = (x: number, y: number): void => terrain.setKind(w.index(x, y, Z), TileKind.Floor, granite);
    // The foot at (40, 40): a corridor west, a floodgate east and a statue south, a hall behind them.
    for (let x = 31; x <= 40; x += 1) floor(x, 40);
    floor(41, 40);
    floor(40, 41);
    for (let y = 42; y <= 48; y += 1) for (let x = 40; x <= 48; x += 1) floor(x, y);
    for (let y = 40; y <= 48; y += 1) for (let x = 42; x <= 48; x += 1) floor(x, y);
    const gate = w.build('floodgate_building', w.index(41, 40, Z), 'granite');
    w.build('statue', w.index(40, 41, Z), 'granite');
    floor(41, 41);
    w.step(1);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(gate)?.toggled).toBe(false);
    const outer = w.index(32, 40, Z);
    const inner = w.index(46, 46, Z);
    expect(w.reachable(outer, inner)).toBe(false);
    expect(w.findPath(w.index(40, 40, Z), inner)).toBeNull();
    // A pressure plate linked to the floodgate opens it: the way runs through the floodgate's tile.
    const plate = w.build('pressure_plate', w.index(33, 40, Z), 'granite');
    const p = w.game.world.entities.get(plate, C.Building)!;
    w.game.world.entities.add(plate, C.Building, { ...p, linkedIds: [gate] });
    w.game.world.emit({ type: 'MechanismTriggered', sourceId: plate, on: true });
    w.until(() => buildings.get(gate)?.toggled === true, 200);
    w.step(1);
    expect(w.reachable(outer, inner)).toBe(true);
  });

  it('a forge\'s impassable corner stops a diagonal beside it', () => {
    const Z = FLAT_TEST_SURFACE_Z;
    const w = new TestWorld({ seed: 't858-forge', world: 'flat-test', embark: 'none' });
    // The forge's footprint is (40..42, 40..42); its corner (42, 42) is impassable.
    w.build('forge', w.index(40, 40, Z), 'granite');
    w.step(1);
    const graph = w.game.pathing.graph;
    const inside = w.index(42, 41, Z);
    const outside = w.index(43, 42, Z);
    expect(w.readers.pathing.passable(inside, 'walker')).toBe(true);
    expect(w.readers.pathing.passable(w.index(42, 42, Z), 'walker')).toBe(false);
    // (42, 41) to (43, 42) cuts past the forge's corner (42, 42).
    expect(graph.hasEdge(inside, outside, 'walker', { faction: 'fortress' })).toBe(false);
    expect(w.readers.pathing.cornerBlocks(w.index(42, 42, Z), 'walker')).toBe(true);
    // The way out by the side is open.
    expect(graph.hasEdge(inside, w.index(43, 41, Z), 'walker', { faction: 'fortress' })).toBe(true);
  });
});

describe('T-858-diagonal-past-blocking-buildings: the designation reach', () => {
  it('a box behind two locked doors at a dug corner is out of reach; unlocked, it is in reach', () => {
    const Z = FLAT_TEST_SURFACE_Z;
    const w = new TestWorld({ seed: 't858-reach', world: 'flat-test', embark: 'none' });
    const granite = w.game.registry.table('materials').index('granite');
    const terrain = w.game.world.services.terrain;
    for (let y = 30; y <= 52; y += 1) for (let x = 30; x <= 52; x += 1) terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
    const floor = (x: number, y: number): void => terrain.setKind(w.index(x, y, Z), TileKind.Floor, granite);
    // The foot at (40, 40) with a corridor west, doors east and south, rock behind them.
    for (let x = 31; x <= 40; x += 1) floor(x, 40);
    floor(41, 40);
    floor(40, 41);
    const doors = [w.build('door', w.index(41, 40, Z), 'granite'), w.build('door', w.index(40, 41, Z), 'granite')];
    for (const d of doors) expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: d, mode: 'locked' }).ok).toBe(true);
    w.step(20);
    const pathing = w.readers.pathing;
    const home = pathing.labelOf(w.index(32, 40, Z), 'walker');
    const probe = {
      reached: (i: TileIndex) => pathing.labelOf(i, 'walker') === home,
      passable: (i: TileIndex) => pathing.passable(i, 'walker'),
      cornerBlocks: (i: TileIndex) => pathing.cornerBlocks(i, 'walker'),
    };
    // Dig the corner (41, 41) and a room beyond it, (42..44, 41..43).
    const tiles: TileIndex[] = [w.index(41, 41, Z)];
    for (let y = 41; y <= 43; y += 1) for (let x = 42; x <= 44; x += 1) tiles.push(w.index(x, y, Z));
    const batch = [{ type: 'Designate', kind: 'dig', tiles, priority: 4 }] as const;
    const locked = batchReach(w.readers.map, probe, batch as never);
    // The corner is dug from the foot's diagonal, and the walker steps no further past the locked doors.
    expect(locked.total).toBe(10);
    expect(locked.unreachable).not.toContain(w.index(41, 41, Z));
    expect(locked.unreachable.length).toBe(9);
    for (const d of doors) expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: d, mode: 'open' }).ok).toBe(true);
    w.step(20);
    const open = batchReach(w.readers.map, { ...probe, reached: (i: TileIndex) => pathing.labelOf(i, 'walker') === pathing.labelOf(w.index(32, 40, Z), 'walker') }, batch as never);
    expect(open.unreachable).toEqual([]);
  });
});
