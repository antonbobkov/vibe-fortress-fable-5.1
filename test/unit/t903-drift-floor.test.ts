import { describe, expect, it } from 'vitest';
import { TileFlag, TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, liningLevels, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-903: on `three-years-p4-1` at peril 4 (T-893's final probe, run 47592130724) day 485's tunnel
 * dug a floor through the soil a level down beside the hollow north of the gate, and was walled at
 * its other end; that floor stayed the outside's, under the ground's soil, so the soil lining's
 * paving (open ground only) never looked at it, and day 569's sapper cut its stair down from it
 * through the soil into an ore drift's floor three levels under the gate: 18 dead. A stair goes
 * down from a dug tile whatever lies under it and into a natural floor only, so the script now paves
 * the floor of every dug tile in front of the line whose tile above is soil.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The script's gatehouse in loam over a stair shaft to the halls, with an ore drift three levels down and a hollow a level lower north-east of the gate. */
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
  // An ore drift three levels down, north from the shaft, in granite, under the loam two levels down.
  const granite = w.game.registry.table('materials').index('granite');
  for (let y = sy - 6; y <= sy - 1; y += 1) {
    w.carve(w.index(sx, y, Z - 3), TileKind.Floor, granite);
    w.discover(w.index(sx, y, Z - 3));
    for (const dx of [-1, 1]) {
      w.carve(w.index(sx + dx, y, Z - 3), TileKind.Wall, granite);
      w.discover(w.index(sx + dx, y, Z - 3));
    }
  }
  // The hollow, a level lower: a ramp up to the ground, open to the sky.
  const hollow = w.index(sx + 2, sy - 6, Z - 1);
  w.carve(w.index(sx + 2, sy - 6, Z), TileKind.Open, 0);
  w.carve(hollow, TileKind.Ramp, loam);
  w.map.setFlag(hollow, TileFlag.Outdoor, true);
  // An old tunnel's floor dug west from the hollow into the soil, under the ground's soil: no ground.
  w.carve(w.index(sx + 1, sy - 6, Z - 1), TileKind.Floor, loam);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
  } as unknown as FortressState;
  return { w, state, loam };
}

describe('T-903 the three-year script paves a drift\'s floor under the soil', () => {
  it('paves the floor of a dug tile in front of the line whose tile above is soil', () => {
    const { w, state } = gatehouse('t903-drift');
    expect(liningLevels(w, state), 'the hollow takes the lining three levels down').toEqual([Z - 1, Z - 2, Z - 3]);
    state.strongSquad = true;
    state.gallery = null;
    state.tunnels = [{ tile: -1, into: -1, route: [], walled: true }];
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    const typeAt = (x: number, y: number, z: number): string | undefined => buildings.get(buildings.at(w.index(x, y, z)))?.typeId;
    // Every tile of the drift under the soil, the one under the old tunnel's floor's corner among them.
    for (let y = sy - 6; y <= sy - 1; y += 1) expect(typeAt(sx, y, Z - 3), `the drift at dy ${y - sy}`).toBe('paved_floor');
    // The gate's own shaft, a stair, is not paved; the old tunnel's floor (not the lining's) is left.
    expect(buildings.at(w.index(sx, sy, Z - 3))).toBe(0);
    expect(buildings.at(w.index(sx + 1, sy - 6, Z - 1))).toBe(0);
    // Looked at again, nothing is placed twice.
    const id = buildings.at(w.index(sx, sy - 3, Z - 3));
    delete state.soilLinedDay;
    checkFortressDefense(w, state);
    expect(buildings.at(w.index(sx, sy - 3, Z - 3))).toBe(id);
  });

  it('walls a lining tile again whose only dug neighbour is the tile a tunnel broke into', () => {
    const { w, state, loam } = gatehouse('t903-mouth');
    // A drift north off the shaft a level down; a walled tunnel broke into its end from an old stair
    // north of it; the lining's tile between them has come down to a floor of the wall's stone.
    const granite = w.game.registry.table('materials').index('granite');
    const into = w.index(sx, sy - 2, Z - 1);
    const lining = w.index(sx, sy - 3, Z - 1);
    const stair = w.index(sx, sy - 4, Z - 1);
    w.carve(w.index(sx, sy - 1, Z - 1), TileKind.Floor, loam);
    w.carve(into, TileKind.Floor, loam);
    w.carve(lining, TileKind.Floor, granite);
    w.carve(stair, TileKind.StairsUpDown, loam);
    w.step(1);
    state.strongSquad = true;
    state.gallery = null;
    state.soilLining = true;
    state.soilDug = [lining];
    state.tunnels = [{ tile: stair, into, route: [stair, into], walled: true }];
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(buildings.at(lining))?.typeId, 'the lining\'s wall beside the tunnel\'s mouth').toBe('wall');
  });
});
