import { describe, expect, it } from 'vitest';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-913: on `three-years-p4-1` at peril 4 (T-907's probe, run 47692079500) day 324's tunnel cut its
 * stair down from the ground at (3, −5, 0), through (3, −5, −1) beside the ramp of the hollow north of
 * the gate, to (3, −5, −2), and went level through the soil into the fortress. The script channelled
 * the top and floored it (T-893), but a walker stepped onto the stair from the hollow's ramp, so its
 * foot two levels under the ground stayed the outside's, and the sappers of days 372, 427 and 478
 * started there. A wall cannot go on a stair and an up/down stair cannot be channelled, so the script
 * now fills the hollow's ground beside the stair (a ramp channelled first, then walled), while the
 * hollow keeps another way out.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The script's gatehouse in loam over a stair shaft to the halls, with a drift east off the shaft two levels down. */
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
  // A drift east off the shaft two levels down, and north from its end.
  for (let x = sx + 1; x <= sx + 3; x += 1) w.carve(w.index(x, sy, Z - 2), TileKind.Floor, loam);
  w.carve(w.index(sx + 3, sy - 1, Z - 2), TileKind.Floor, loam);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
  } as unknown as FortressState;
  return { w, state, loam };
}

/** A tile of the hollow a level under the ground: `kind`, open to the sky, the ground over it opened. */
function hollowTile(w: TestWorld, loam: number, x: number, y: number, kind: TileKind): number {
  const t = w.index(x, y, Z - 1);
  w.carve(w.index(x, y, Z), TileKind.Open, 0);
  w.carve(t, kind, loam);
  w.map.setFlag(t, TileFlag.Outdoor, true);
  return t;
}

/**
 * Day 324's tunnel: a stair from the ground at (sx + 3, sy − 5) through the hollow's level to two
 * levels down, then south through two floors of soil into the drift. Returns its route.
 */
function tunnel(w: TestWorld, loam: number): number[] {
  const top = w.index(sx + 3, sy - 5, Z);
  const mid = w.index(sx + 3, sy - 5, Z - 1);
  const foot = w.index(sx + 3, sy - 5, Z - 2);
  w.carve(top, TileKind.StairsDown, loam);
  w.carve(mid, TileKind.StairsUpDown, loam);
  w.carve(foot, TileKind.StairsUp, loam);
  const floors = [w.index(sx + 3, sy - 4, Z - 2), w.index(sx + 3, sy - 3, Z - 2), w.index(sx + 3, sy - 2, Z - 2)];
  for (const t of floors) w.carve(t, TileKind.Floor, loam);
  return [top, mid, foot, ...floors, w.index(sx + 3, sy - 1, Z - 2)];
}

/** Works the script's channels and builds what it placed, as its miners and builders would. */
function workItAll(w: TestWorld, loam: number): void {
  const map = w.map;
  for (let z = Z - 1; z <= Z; z += 1) for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
    const t = w.index(x, y, z);
    if (map.designationAt(t) !== Designation.Channel) continue;
    map.setDesignation(t, Designation.None, 0);
    const below = map.below(t);
    const ramp = map.kindAt(below) === TileKind.Wall && !map.hasFlag(below, TileFlag.Constructed);
    w.carve(t, TileKind.Open, 0);
    if (ramp) w.carve(below, TileKind.Ramp, loam);
  }
  w.step(1);
}

function buildAll(w: TestWorld): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  for (let z = Z - 2; z <= Z; z += 1) for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
    const id = buildings.at(w.index(x, y, z));
    const b = id === 0 ? undefined : buildings.get(id);
    if (b !== undefined && (b.typeId === 'wall' || b.typeId === 'floor') && b.state !== 'built') system.completeNow(id, 0, 0);
  }
  w.step(1);
}

describe('T-913 the three-year script fills the ground beside a tunnel\'s stair under the ground', () => {
  it('walls the hollow\'s ground beside the stair, so the stair\'s foot is shut off from the ground', () => {
    const { w, state, loam } = gatehouse('t913-hollow');
    const route = tunnel(w, loam);
    const [, mid, foot] = route as [number, number, number];
    // The hollow: two ramps beside the stair, a floor between them, and a third ramp, its other way up.
    const east = hollowTile(w, loam, sx + 4, sy - 5, TileKind.Ramp);
    const north = hollowTile(w, loam, sx + 3, sy - 6, TileKind.Ramp);
    const corner = hollowTile(w, loam, sx + 4, sy - 6, TileKind.Floor);
    const away = hollowTile(w, loam, sx + 5, sy - 6, TileKind.Ramp);
    w.step(1);
    const ground = w.index(sx, sy - 2, Z);
    expect(w.reachable(ground, foot), 'the foot stands in the outside\'s region').toBe(true);
    state.tunnels = [{ tile: route[5]!, into: route[6]!, route, walled: false }];
    checkFortressDefense(w, state);
    expect(state.hollowSides, 'the ground a walker steps onto the stair from').toEqual([north, corner, east].sort((a, b) => a - b));
    expect(w.map.designationAt(east), 'a ramp is channelled first').toBe(Designation.Channel);
    expect(w.map.designationAt(north)).toBe(Designation.Channel);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(buildings.at(corner))?.typeId, 'the floor is walled').toBe('wall');
    expect(buildings.at(away), 'the hollow\'s other way up is left').toBe(0);
    // The top and the ramps channelled, the rest filled, and all of it built.
    workItAll(w, loam);
    checkFortressDefense(w, state);
    expect(buildings.get(buildings.at(east))?.typeId, 'the channelled ramp is walled').toBe('wall');
    expect(buildings.get(buildings.at(north))?.typeId).toBe('wall');
    // The ramp the channel left under it, beside the stair's foot, is forbidden: no builder stands there.
    expect(w.map.kindAt(w.map.below(east))).toBe(TileKind.Ramp);
    expect(w.readers.pathing.passable(w.map.below(east), 'walker', { faction: 'fortress' })).toBe(false);
    buildAll(w);
    expect(w.map.kindAt(mid), 'the stair stays a stair').toBe(TileKind.StairsUpDown);
    expect(w.reachable(ground, mid), 'the stair is shut off from the hollow').toBe(false);
    expect(w.reachable(ground, foot), 'and so is its foot').toBe(false);
    expect(w.reachable(ground, away), 'the hollow keeps its way up').toBe(true);
  });

  it('leaves the ground beside the stair when it is the hollow\'s only way out', () => {
    const { w, state, loam } = gatehouse('t913-only-way');
    const route = tunnel(w, loam);
    // A hollow whose only ramp up is beside the stair, with a floor behind it.
    const ramp = hollowTile(w, loam, sx + 4, sy - 5, TileKind.Ramp);
    const pit = hollowTile(w, loam, sx + 5, sy - 5, TileKind.Floor);
    w.step(1);
    expect(w.reachable(w.index(sx, sy - 2, Z), pit)).toBe(true);
    state.tunnels = [{ tile: route[5]!, into: route[6]!, route, walled: false }];
    checkFortressDefense(w, state);
    expect(state.hollowSides ?? [], 'nothing is chosen to fill').toEqual([]);
    expect(w.map.designationAt(ramp)).toBe(Designation.None);
  });
});
