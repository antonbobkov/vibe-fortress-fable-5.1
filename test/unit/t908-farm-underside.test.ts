import { describe, expect, it } from 'vitest';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, liningLevels, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-908: on `three-years-p4-1` at peril 4 (T-903's probe, run 47652568306) the sappers of days 394
 * and 560 went from the hollow north of the gate down a level through the soil, under the lining's
 * wall beside the cave farm, and cut a stair up into the farm's north row. T-903's paving leaves a
 * plot's floor natural (a plot needs soil), so the script now digs and walls the soil under the
 * farm: its edge, and the tiles with soil below them within the lining's levels, walled from the
 * far end back to the shaft.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;
/** The cave farm, a level down, east of the shaft: five tiles by three. */
const FARM_X0 = sx + 1;
const FARM_X1 = sx + 5;
const FARM_Y0 = sy;
const FARM_Y1 = sy + 2;

/** The script's gatehouse in loam over a stair shaft to the halls, a cave farm off the shaft a level down, and a hollow a level lower north of the gate. */
function gatehouse(seed: string): { w: TestWorld; state: FortressState } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  const materials = w.game.registry.table('materials');
  const loam = materials.index('loam');
  const granite = materials.index('granite');
  for (let z = Z - 2; z <= Z - 1; z += 1) for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
    w.carve(w.index(x, y, z), TileKind.Wall, loam);
    w.discover(w.index(x, y, z));
  }
  // Rock three levels down, but for one tile of loam under the farm's middle row.
  for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
    w.carve(w.index(x, y, Z - 3), TileKind.Wall, x === sx + 4 && y === sy + 1 ? loam : granite);
    w.discover(w.index(x, y, Z - 3));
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
  const hollow = w.index(sx - 2, sy - 6, Z - 1);
  w.carve(w.index(sx - 2, sy - 6, Z), TileKind.Open, 0);
  w.carve(hollow, TileKind.Ramp, loam);
  w.map.setFlag(hollow, TileFlag.Outdoor, true);
  // The cave farm, dug in the loam a level down beside the shaft.
  const farm: number[] = [];
  for (let y = FARM_Y0; y <= FARM_Y1; y += 1) for (let x = FARM_X0; x <= FARM_X1; x += 1) {
    w.carve(w.index(x, y, Z - 1), TileKind.Floor, loam);
    farm.push(w.index(x, y, Z - 1));
  }
  w.step(1);
  const zone = w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'farm_plot', tiles: farm });
  expect(zone.ok, 'the cave farm\'s plot').toBe(true);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
    strongSquad: true, gallery: null, tunnels: [{ tile: -1, into: -1, route: [], walled: true }],
  } as unknown as FortressState;
  return { w, state };
}

describe('T-908 the three-year script walls the soil under the cave farm', () => {
  it('digs the farm\'s underside at its edge and over soil, and walls it from the far end back to the shaft', () => {
    const { w, state } = gatehouse('t908-farm');
    expect(liningLevels(w, state), 'the hollow takes the lining three levels down').toEqual([Z - 1, Z - 2, Z - 3]);
    const buildings = w.readers.of<BuildingsReader>('14');
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    const granite = w.game.registry.table('materials').index('granite');
    const lined = (): void => {
      delete state.soilLinedDay;
      checkFortressDefense(w, state);
    };
    lined();
    const under = (x: number, y: number): number => w.index(x, y, Z - 2);
    const edge: number[] = [];
    for (let y = FARM_Y0; y <= FARM_Y1; y += 1) for (let x = FARM_X0; x <= FARM_X1; x += 1) {
      if (x === FARM_X0 || x === FARM_X1 || y === FARM_Y0 || y === FARM_Y1) edge.push(under(x, y));
    }
    // But for the tile whose open side is the lining's wall south of the shaft: shut once that is built.
    const besideLining = under(FARM_X0, sy + 1);
    const root = under(FARM_X0, sy);
    const overSoil = under(sx + 4, sy + 1);
    const planned = [...edge, overSoil].filter((t) => t !== besideLining);
    // Nothing under the farm is dug while the lining's own walls are still to dig and build.
    expect((state.soilDug ?? []).length).toBeGreaterThan(0);
    for (const t of planned) expect(w.map.designationAt(t), 'held for the lining\'s walls').toBe(Designation.None);
    for (const t of state.soilDug ?? []) {
      w.carve(t, TileKind.Floor);
      w.map.setDesignation(t, Designation.None, 0);
      w.build('wall', t, granite);
    }
    w.step(1);
    lined();
    for (const t of planned) expect(w.map.designationAt(t), `dug under the farm at (${w.map.xOf(t) - sx}, ${w.map.yOf(t) - sy})`).toBe(Designation.Dig);
    // The farm's middle over rock is out of a sapper's reach once its edge is walled, and stays soil.
    for (const x of [sx + 1, sx + 2, sx + 3]) expect(w.map.designationAt(under(x, sy + 1)), `the middle at dx ${x - sx}`).toBe(Designation.None);
    // The tile beside the shaft is the miners' way in, not a lining tile walled at once.
    expect(state.soilDug ?? []).not.toContain(root);

    // Dug out, the tiles are walled one by one from the far end back, each once every farther one
    // beside it is built; a tile of the middle dug as well (here by hand) is walled too, before the
    // way out past it, so that no hole is left shut off with a dwarf in it.
    const hole = under(sx + 2, sy + 1);
    for (const t of planned) {
      w.carve(t, TileKind.Floor);
      w.map.setDesignation(t, Designation.None, 0);
    }
    w.carve(hole, TileKind.Floor);
    planned.push(hole);
    w.step(1);
    const order: number[] = [];
    for (let round = 0; round < 20 && order.length < planned.length; round += 1) {
      lined();
      const placed = planned.filter((t) => buildings.at(t) !== 0 && w.map.kindAt(t) === TileKind.Floor);
      expect(placed.length, `round ${round} places a wall`).toBeGreaterThan(0);
      if (order.length < planned.length - 1) expect(placed, 'the tile beside the shaft is walled last').not.toContain(root);
      for (const t of placed) {
        system.completeNow(buildings.at(t), granite);
        order.push(t);
      }
    }
    expect(order.length).toBe(planned.length);
    expect(order[order.length - 1]).toBe(root);
    for (const t of planned) expect(w.map.kindAt(t) === TileKind.Wall && w.map.hasFlag(t, TileFlag.Constructed)).toBe(true);
    // Looked at again, nothing more is dug or placed.
    lined();
    for (let y = FARM_Y0; y <= FARM_Y1; y += 1) for (let x = FARM_X0; x <= FARM_X1; x += 1) {
      expect(w.map.designationAt(under(x, y))).toBe(Designation.None);
    }
  });
});
