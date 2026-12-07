import { describe, expect, it } from 'vitest';
import { TileFlag, TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, leftoverFloors, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-907: on `three-years-p4-1` at peril 4 (T-893's final probe, run 47592130724) day 485's tunnel dug
 * west from the hollow north of the gate, a level down, through two floors of soil into old stairs,
 * and was walled at the floor nearest the fortress. The other floor stayed the outside's, under the
 * ground: day 569's sapper started there and cut down into an ore drift, and day 653's started from
 * that stair's top, never filled. The three-year script now walls up a tunnel's floors dug under a
 * roof, in front of its wall and of a tunnel heard and not through.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The script's gatehouse in loam over a stair shaft to the halls, with a hollow a level lower north-east of the gate. */
function gatehouse(seed: string): { w: TestWorld; state: FortressState; loam: number; hollow: number } {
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
  // The hollow, a level lower: a ramp up to the ground, open to the sky.
  const hollow = w.index(sx + 2, sy - 6, Z - 1);
  w.carve(w.index(sx + 2, sy - 6, Z), TileKind.Open, 0);
  w.carve(hollow, TileKind.Ramp, loam);
  w.map.setFlag(hollow, TileFlag.Outdoor, true);
  // A drift north off the shaft a level down, and old stairs at its end, which the tunnels break into.
  for (let y = sy - 4; y <= sy - 1; y += 1) w.carve(w.index(sx, y, Z - 1), TileKind.Floor, loam);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
  } as unknown as FortressState;
  return { w, state, loam, hollow };
}

describe('T-907 the three-year script walls up a tunnel\'s floors under the soil', () => {
  it('walls a walled tunnel\'s floor in front of its wall, under the ground beside a hollow', () => {
    const { w, state, loam, hollow } = gatehouse('t907-walled');
    // Day 485's tunnel: west from the hollow through two floors of soil, then south into the drift's end.
    const front = w.index(sx + 1, sy - 6, Z - 1);
    const near = w.index(sx + 1, sy - 5, Z - 1);
    const bend = w.index(sx, sy - 5, Z - 1);
    const into = w.index(sx, sy - 4, Z - 1);
    for (const t of [front, near, bend]) w.carve(t, TileKind.Floor, loam);
    w.step(1);
    expect(w.reachable(hollow, front), 'the front floor stands in the outside\'s region').toBe(true);
    state.tunnels = [{ tile: bend, into, route: [hollow, front, near, bend, into], walled: false }];
    expect(leftoverFloors(w, state)).toEqual([front, near, bend].sort((a, b) => a - b));
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    const typeAt = (t: number): string | undefined => buildings.get(buildings.at(t))?.typeId;
    expect(state.tunnels[0]!.sealed, 'the tunnel is walled at its floor nearest the fortress').toBe(true);
    expect(typeAt(bend)).toBe('wall');
    expect(typeAt(near), 'its floor in front of the wall').toBe('wall');
    expect(typeAt(front), 'its floor beside the hollow, under the ground').toBe('wall');
    // The hollow's open ground and the drift the tunnel broke into are left.
    expect(buildings.at(hollow)).toBe(0);
    expect(buildings.at(into)).toBe(0);
    expect(leftoverFloors(w, state), 'nothing is left to wall').toEqual([]);
  });

  it('walls a heard tunnel\'s dug floors and stops at the first tile of its plan not dug', () => {
    const { w, state, loam, hollow } = gatehouse('t907-heard');
    const dug = w.index(sx + 1, sy - 6, Z - 1);
    const undug = w.index(sx + 1, sy - 5, Z - 1);
    // A tile of the plan past the undug one that the fortress dug since: not the tunnel's.
    const later = w.index(sx + 1, sy - 4, Z - 1);
    const into = w.index(sx, sy - 4, Z - 1);
    w.carve(dug, TileKind.Floor, loam);
    w.carve(later, TileKind.Floor, loam);
    // And one dug floor open to the sky, which is ground like the hollow's.
    const open = w.index(sx + 3, sy - 6, Z - 1);
    w.carve(open, TileKind.Floor, loam);
    w.map.setFlag(open, TileFlag.Outdoor, true);
    w.step(1);
    state.heardTunnels = [[hollow, dug, undug, later, into], [hollow, open, into]];
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(buildings.at(dug))?.typeId).toBe('wall');
    expect(buildings.at(later)).toBe(0);
    expect(buildings.at(open)).toBe(0);
    expect(buildings.at(into)).toBe(0);
  });
});
