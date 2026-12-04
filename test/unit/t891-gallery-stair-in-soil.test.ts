import { describe, expect, it } from 'vitest';
import { Designation, TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, innerRingTiles, type FortressState } from '../scenarios/three_years_fortress';
import { siteOn, type Gallery } from '../scenarios/three_years_army';

/**
 * T-891: on `three-years-p4-2` at peril 4 a siege's sapper dug from the open ground behind the gate's
 * gallery, a stair down and two tiles of soil, into the gallery's stairwell one level below the
 * surface: a column from the gallery's room to a hall behind the second line, which the three-year
 * script had dug through soil (`stairFits` takes any natural wall). The line was locked with the
 * fortress behind it, and the raid came out behind it. The soil lining now takes the stairwell, once
 * the gallery is closed: the soil beside it on every level is dug and walled, and the room's floor
 * over soil is paved, so that no tunnel's stair is cut up into it.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The script's gatehouse in loam two levels deep, its second line built, the halls dug below. */
function gatehouse(seed: string): { w: TestWorld; state: FortressState; loam: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  const loam = w.game.registry.table('materials').index('loam');
  for (let z = Z - 2; z <= Z - 1; z += 1) for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
    w.carve(w.index(x, y, z), TileKind.Wall, loam);
  }
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown, z >= Z - 2 ? loam : undefined);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 6, sy - 2, HALL_Z, 5, 5);
  w.digRoom(sx + 2, sy - 2, HALL_Z, 6, 5);
  w.digRoom(sx - 1, sy, HALL_Z, 1, 1);
  w.digRoom(sx + 1, sy, HALL_Z, 1, 1);
  w.digRoom(sx, sy - 6, HALL_Z, 1, 6);
  w.digRoom(sx, sy + 1, HALL_Z, 1, 8);
  for (let y = sy - 8; y <= sy + 10; y += 1) for (let x = sx - 8; x <= sx + 9; x += 1) {
    for (let z = HALL_Z; z <= Z; z += 1) w.discover(w.index(x, y, z));
  }
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const south = w.build('door', w.index(sx, sy + 1, Z));
  const north = w.build('door', w.index(sx, sy - 1, Z));
  const hall: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx + 2; x <= sx + 7; x += 1) hall.push(w.index(x, y, HALL_Z));
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
    hearthHallTiles: hall, diningHallTiles: [],
  } as unknown as FortressState;
  for (const t of innerRingTiles(w, state)) w.carve(t, TileKind.Floor);
  checkFortressDefense(w, state);
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  for (const id of state.innerDoorIds ?? []) if (id !== 0) system.completeNow(id, 0, 0);
  return { w, state, loam };
}

describe('T-891 the gallery\'s stairwell through soil', () => {
  it('lines the soil beside the gallery\'s stairwell on every level and paves the room\'s floor over soil', () => {
    const { w, state, loam } = gatehouse('t891-column');
    // The gallery east of the gate, closed, its stairwell dug from the room's south end down through
    // the loam to the hearth hall.
    state.strongSquad = true;
    const g = siteOn(w, state, 1);
    expect(typeof g, 'a site east of the gate').not.toBe('string');
    const gallery = g as Gallery;
    expect([w.map.xOf(gallery.stair), w.map.yOf(gallery.stair)]).toEqual([sx + 4, sy + 3]);
    gallery.phase = 'done';
    state.gallery = gallery;
    const [x, y] = [sx + 4, sy + 3];
    w.carve(w.index(x, y, Z), TileKind.StairsDown);
    for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(x, y, z), TileKind.StairsUpDown, z >= Z - 2 ? loam : undefined);
    w.carve(w.index(x, y, HALL_Z), TileKind.StairsUp);
    // Sappers can come: a tunnel has been dug and walled.
    state.tunnels = [{ tile: -1, into: -1, route: [], walled: true }];
    w.step(1);
    checkFortressDefense(w, state);
    expect(w.game.world.fortress.alert).toBe('calm');

    const beside = (z: number): number[] => [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => w.index(x + dx!, y + dy!, z));
    for (const z of [Z - 1, Z - 2]) {
      for (const t of beside(z)) {
        expect(w.map.designationAt(t), `the loam beside the stairwell at ${w.map.xOf(t) - sx},${w.map.yOf(t) - sy},${z - Z}`).toBe(Designation.Dig);
      }
    }
    for (const t of beside(Z - 3)) expect(w.map.designationAt(t), 'the rock beside it is left').toBe(0);
    const buildings = w.readers.of<BuildingsReader>('14');
    const typeAt = (t: number): string | undefined => buildings.get(buildings.at(t))?.typeId;
    for (let ry = sy - 2; ry <= sy + 2; ry += 1) expect(typeAt(w.index(x, ry, Z)), `the room's floor at ${ry - sy}`).toBe('paved_floor');

    // Dug, the tiles are walled on the next day's look.
    for (const z of [Z - 1, Z - 2]) for (const t of beside(z)) w.carve(t, TileKind.Floor, loam);
    w.step(1);
    delete state.soilLinedDay;
    checkFortressDefense(w, state);
    for (const z of [Z - 1, Z - 2]) {
      for (const t of beside(z)) expect(typeAt(t), `a wall beside the stairwell at ${w.map.xOf(t) - sx},${w.map.yOf(t) - sy},${z - Z}`).toBe('wall');
    }
  });
});
