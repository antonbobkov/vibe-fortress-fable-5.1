import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-982: on `three-years-p4-3` at shift 0 (T-910's change sweep, `33418bb1`, run 47991490325) a
 * sapper's tunnel, all stairs, came up into the cave farm a level under the gate beside the tile the
 * gate's stair opens onto. The script walled the floors beside the tunnel's mouth (day 302), that
 * tile among them, and the farm with its 300 plants was shut off from the halls: nothing brewed or
 * cooked again, the drink was gone by day 315, and 30 died of thirst and hunger by day 335 (T-982's
 * probe, run 48532427081). Now a floor beside a mouth is walled only where the fortress round it
 * stays joined (`besideWalls`).
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

describe('T-982 the three-year script never walls the fortress apart round a tunnel\'s mouth', () => {
  it('walls the sides of a mouth in the cave farm but not the farm\'s one way to the gate\'s stair', () => {
    const w = new TestWorld({ seed: 't982-farm-door', registry: contentRegistry() });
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
    // The cave farm a level under the gate, east of the shaft: its one way in is its tile beside the stair.
    for (let y = sy - 3; y <= sy + 3; y += 1) for (let x = sx + 1; x <= sx + 6; x += 1) w.carve(w.index(x, y, Z - 1), TileKind.Floor, loam);
    const door = w.index(sx + 1, sy, Z - 1);
    // A tunnel cut down from the ground into the farm's tile east of that one.
    const top = w.index(sx + 2, sy, Z), into = w.index(sx + 2, sy, Z - 1);
    w.carve(top, TileKind.StairsDown, loam);
    w.carve(into, TileKind.StairsUp, loam);
    w.step(1);
    const state = {
      cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
      gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
      squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
      tunnels: [{ tile: into, into, route: [top, into], walled: false }],
    } as unknown as FortressState;
    expect(w.reachable(w.index(sx - 2, sy - 1, HALL_Z), w.index(sx + 5, sy + 2, Z - 1)), 'the farm is reached from the halls').toBe(true);
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(state.tunnels![0]!.walled).toBe(true);
    const wallAt = (t: number): boolean => buildings.get(buildings.at(t))?.typeId === 'wall';
    expect(wallAt(door), 'the farm\'s way to the stair is not walled').toBe(false);
    for (const t of [w.index(sx + 2, sy - 1, Z - 1), w.index(sx + 2, sy + 1, Z - 1), w.index(sx + 3, sy, Z - 1)]) {
      expect(wallAt(t), `the mouth's side at ${w.map.xOf(t) - sx},${w.map.yOf(t) - sy} is walled`).toBe(true);
    }
  });
});
