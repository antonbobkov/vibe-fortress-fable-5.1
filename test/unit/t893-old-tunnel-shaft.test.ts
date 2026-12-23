import { describe, expect, it } from 'vitest';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { TerrainReader } from '@systems/terrain/reader';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, liningLevels, shaftTops, tunnelStillOpen, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-893: on `three-years-p4-1` at peril 4 the sapper of day 324 started its tunnel at the foot of an
 * earlier tunnel's stairs, two levels under the ground: the earlier tunnel had been walled off from
 * the fortress beside its mouth (T-884), but its stairs from the ground stood open, in the outside's
 * walker region, so the party's loiter tile was their foot and the new tunnel reached three levels
 * down, into an ore drift off the gate's shaft below the soil lining's two levels. The three-year
 * script now fills such a stair in once the alert is Calm and the party gone, as a player would:
 * the down stair on the ground is channelled out and a built floor laid over the hole.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The script's gatehouse in loam over a stair shaft to the halls, with a coal drift two levels down west of the shaft. */
function gatehouse(seed: string): { w: TestWorld; state: FortressState; loam: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  const loam = w.game.registry.table('materials').index('loam');
  for (let z = Z - 2; z <= Z - 1; z += 1) for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
    w.carve(w.index(x, y, z), TileKind.Wall, loam);
    w.discover(w.index(x, y, z));
  }
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown, z >= Z - 2 ? loam : undefined);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 3, sy - 2, HALL_Z, 3, 5);
  for (let y = sy - 4; y <= sy + 4; y += 1) for (let x = sx - 6; x <= sx + 6; x += 1) w.discover(w.index(x, y, HALL_Z));
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const south = w.build('door', w.index(sx, sy + 1, Z));
  const north = w.build('door', w.index(sx, sy - 1, Z));
  w.build('hearth', w.index(sx - 2, sy, HALL_Z));
  for (let x = sx - 4; x <= sx - 1; x += 1) w.carve(w.index(x, sy, Z - 2), TileKind.Floor, loam);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
  } as unknown as FortressState;
  return { w, state, loam };
}

/** A tunnel's stairs cut down from the ground at (x, y) to the level `depth` under it. */
function stairsDown(w: TestWorld, loam: number, x: number, y: number, depth: number): number[] {
  const route = [w.index(x, y, Z)];
  w.carve(route[0]!, TileKind.StairsDown);
  for (let d = 1; d <= depth; d += 1) {
    route.push(w.index(x, y, Z - d));
    w.carve(route[d]!, d === depth ? TileKind.StairsUp : TileKind.StairsUpDown, loam);
  }
  return route;
}

describe('T-893 the three-year script fills in a tunnel\'s stairs from the ground', () => {
  it('channels out the top of a walled tunnel\'s stairs and lays a floor over it, cutting their foot off from the ground', () => {
    const { w, state, loam } = gatehouse('t893-walled');
    // A sapper cut down from the ground to the drift, all stairs, and broke into it.
    const route = stairsDown(w, loam, sx - 3, sy, 2);
    w.step(1);
    state.tunnels = [{ tile: route[1]!, into: route[2]!, route, walled: false }];
    const ground = w.index(sx - 3, sy - 1, Z);
    expect(w.reachable(ground, route[2]!), 'the foot stands in the outside\'s region').toBe(true);
    checkFortressDefense(w, state);
    expect(w.game.world.fortress.alert).toBe('calm');
    expect(state.tunnels[0]!.walled, 'the tunnel is walled off beside its mouth').toBe(true);
    expect(w.map.designationAt(route[0]!), 'the stair on the ground is channelled out').toBe(Designation.Channel);
    expect(shaftTops(w, state)).toEqual([route[0]]);

    // Channelled: a built floor goes over the hole.
    w.map.setDesignation(route[0]!, Designation.None, 0);
    w.carve(route[0]!, TileKind.Open, 0);
    w.step(1);
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    const floorId = buildings.at(route[0]!);
    expect(buildings.get(floorId)?.typeId, 'a floor over the hole').toBe('floor');
    // A floor planned there is not placed again.
    checkFortressDefense(w, state);
    expect(buildings.at(route[0]!)).toBe(floorId);
    // The walls beside the mouth and the floor built.
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    for (const x of [sx - 4, sx - 2]) system.completeNow(buildings.at(w.index(x, sy, Z - 2)), 0, 0);
    system.completeNow(floorId, 0, 0);
    w.step(1);
    expect(w.map.kindAt(route[0]!)).toBe(TileKind.Floor);
    expect(shaftTops(w, state), 'nothing left to fill').toEqual([]);
    expect(w.reachable(ground, route[2]!), 'the foot is cut off from the ground').toBe(false);
  });

  it('lines the soil down to two levels under the lowest open ground outside the gate', () => {
    const { w, state, loam } = gatehouse('t893-relief');
    expect(liningLevels(w, state), 'flat ground: the two levels under the gate').toEqual([Z - 1, Z - 2]);
    // An ore drift three levels down, west from the shaft.
    for (let x = sx - 4; x <= sx - 1; x += 1) {
      w.carve(w.index(x, sy, Z - 3), TileKind.Floor, loam);
      w.discover(w.index(x, sy, Z - 3));
      for (const dy of [-1, 1]) {
        w.carve(w.index(x, sy + dy, Z - 3), TileKind.Wall, loam);
        w.discover(w.index(x, sy + dy, Z - 3));
      }
    }
    // A hollow north-east of the gate, a level lower: a ramp up to the ground, open to the sky.
    const hollow = w.index(sx + 5, sy - 5, Z - 1);
    w.carve(w.index(sx + 5, sy - 5, Z), TileKind.Open, 0);
    w.carve(hollow, TileKind.Ramp, loam);
    w.map.setFlag(hollow, TileFlag.Outdoor, true);
    w.step(1);
    expect(w.reachable(w.index(sx, sy - 2, Z), hollow), 'the hollow is the outside\'s ground').toBe(true);
    expect(liningLevels(w, state)).toEqual([Z - 1, Z - 2, Z - 3]);
    state.strongSquad = true;
    state.gallery = null;
    state.tunnels = [{ tile: -1, into: -1, route: [], walled: true }];
    checkFortressDefense(w, state);
    expect(w.map.designationAt(w.index(sx - 2, sy - 1, Z - 3)), 'the soil beside the drift three levels down').toBe(Designation.Dig);
  });

  it('walls a lining tile again once its wall has come down to a floor of stone, or open air', () => {
    const { w, state } = gatehouse('t893-blown');
    // Two of the lining's dug tiles beside the drift two levels down, their walls come down: a floor of
    // the blocks' stone, and open air over the floor below.
    const stone = w.game.registry.table('materials').index('granite');
    const floor = w.index(sx - 2, sy - 1, Z - 2);
    const open = w.index(sx - 3, sy - 1, Z - 2);
    w.carve(floor, TileKind.Floor, stone);
    w.carve(open, TileKind.Open, 0);
    w.carve(w.index(sx - 3, sy - 1, Z - 3), TileKind.Floor, stone);
    w.step(1);
    state.strongSquad = true;
    state.gallery = null;
    state.soilLining = true;
    state.soilDug = [floor, open];
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(buildings.at(floor))?.typeId).toBe('wall');
    expect(buildings.get(buildings.at(open))?.typeId).toBe('wall');
  });

  it('fills in a tunnel\'s stair cut down under the soil beside a hollow\'s open ground', () => {
    const { w, state, loam } = gatehouse('t893-hollow');
    // A hollow north-east of the gate, a level lower: a ramp up to the ground, open to the sky.
    const hollow = w.index(sx + 5, sy - 5, Z - 1);
    w.carve(w.index(sx + 5, sy - 5, Z), TileKind.Open, 0);
    w.carve(hollow, TileKind.Ramp, loam);
    w.map.setFlag(hollow, TileFlag.Outdoor, true);
    // A sapper dug west from it into the soil and cut down: its top lies under the ground's soil.
    const top = w.index(sx + 4, sy - 5, Z - 1);
    w.carve(top, TileKind.StairsDown, loam);
    w.carve(w.index(sx + 4, sy - 5, Z - 2), TileKind.StairsUp, loam);
    const route = [hollow, top, w.index(sx + 4, sy - 5, Z - 2), w.index(sx + 4, sy - 4, Z - 2)];
    w.step(1);
    expect(w.reachable(w.index(sx, sy - 2, Z), w.index(sx + 4, sy - 5, Z - 2)), 'the tunnel\'s foot is the outside\'s').toBe(true);
    state.heardTunnels = [route];
    checkFortressDefense(w, state);
    expect(w.map.designationAt(top)).toBe(Designation.Channel);
    expect(shaftTops(w, state)).toEqual([top]);
    // Channelled: under the ground's soil the hole is walled up, not floored (a floor there would be
    // walkable from the hollow beside it).
    w.map.setDesignation(top, Designation.None, 0);
    w.carve(top, TileKind.Open, 0);
    w.step(1);
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(buildings.at(top))?.typeId).toBe('wall');
  });

  // T-1471: on `three-years-p4-3` at shift 150 the sapper of day 243 dug from the hillside's ramp a step in and down into
  // the gatehouse shaft; walled beside its mouth with one side kept, its stair was not filled, and the raid of day 290 walked in.
  it('fills in the stair of a tunnel a step in from a hollow and down onto the tile it broke into, and counts it open until then', () => {
    const { w, state, loam } = gatehouse('t1471-short');
    const hollow = w.index(sx + 5, sy - 5, Z - 1);
    w.carve(w.index(sx + 5, sy - 5, Z), TileKind.Open, 0);
    w.carve(hollow, TileKind.Ramp, loam);
    w.map.setFlag(hollow, TileFlag.Outdoor, true);
    const top = w.index(sx + 4, sy - 5, Z - 1);
    const into = w.index(sx + 4, sy - 5, Z - 2);
    w.carve(top, TileKind.StairsDown, loam);
    w.carve(into, TileKind.StairsUp, loam);
    // A drift of the fortress beside the mouth, kept open (its wall would part the fortress).
    w.carve(w.index(sx + 4, sy - 4, Z - 2), TileKind.Floor, loam);
    w.step(1);
    const tunnel = { tile: top, into, route: [hollow, top, into], walled: true, sealed: true, insideEnd: 3 };
    // Its inside was forbidden when it was walled beside its mouth, its stair with it.
    expect(w.game.world.applyCommand({ type: 'SetTraffic', tiles: [top, into], mode: 'forbidden' }).ok).toBe(true);
    state.tunnels = [tunnel];
    expect(shaftTops(w, state), 'its stair, cut down onto the tile it broke into').toEqual([top]);
    expect(tunnelStillOpen(w, tunnel), 'a way in while its stair stands').toBe(true);
    checkFortressDefense(w, state);
    expect(w.map.designationAt(top), 'channelled out').toBe(Designation.Channel);
    expect(w.readers.of<TerrainReader>('03').isForbidden(top), 'and let again, as a channel is dug standing on it').toBe(false);
    // Filled: channelled, and a wall over the hole (under the ground's soil).
    w.carve(top, TileKind.Open, 0);
    w.build('wall', top);
    w.step(1);
    expect(tunnelStillOpen(w, tunnel), 'shut once its top is walled').toBe(false);
  });

  it('fills in the stairs of a tunnel heard and not through, and leaves the gate\'s own stair', () => {
    const { w, state, loam } = gatehouse('t893-heard');
    const route = stairsDown(w, loam, sx + 3, sy - 3, 1);
    // The plan went on west through the soil toward the shaft, one level down, to the gate's stair.
    route.push(w.index(sx + 2, sy - 3, Z - 1), w.index(sx + 1, sy - 3, Z - 1), w.index(sx, sy - 3, Z - 1), w.index(sx, sy - 2, Z - 1), w.index(sx, sy, Z - 1));
    w.step(1);
    state.heardTunnels = [route];
    checkFortressDefense(w, state);
    expect(w.map.designationAt(route[0]!)).toBe(Designation.Channel);
    expect(w.map.designationAt(w.index(sx, sy, Z)), 'the gate\'s stair').toBe(Designation.None);
    expect(shaftTops(w, state)).toEqual([route[0]]);
  });
});
