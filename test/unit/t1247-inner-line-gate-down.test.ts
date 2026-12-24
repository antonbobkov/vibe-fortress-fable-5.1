import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, innerRingTiles, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-1247: on `three-years-p4-5` at shift 100 (studies on, run 49731734186) a goblin charge took the
 * gate's north door and the walls beside it on day 283; the look at the all-clear found wolves and
 * locked the second line outright (`endLook`). The script kept the line only while both gate doors
 * were placed, and the north door waited on its walls, which nobody behind the locked line could
 * reach: the line stayed locked to the end of Year 3, the walls planned, and the fortress starved
 * behind it (meals 773 to 0). Once the gate has stood, the line is kept while a gate door is down.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The script's gatehouse, its gate stood and its second line built at the stair's foot. */
function gatehouse(seed: string): { w: TestWorld; state: FortressState; north: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 6, sy - 2, HALL_Z, 5, 5);
  w.digRoom(sx + 2, sy - 2, HALL_Z, 6, 5);
  w.digRoom(sx - 1, sy, HALL_Z, 1, 1);
  w.digRoom(sx + 1, sy, HALL_Z, 1, 1);
  w.digRoom(sx, sy - 6, HALL_Z, 1, 6);
  w.digRoom(sx, sy + 1, HALL_Z, 1, 8);
  for (let y = sy - 8; y <= sy + 10; y += 1) for (let x = sx - 8; x <= sx + 9; x += 1) w.discover(w.index(x, y, HALL_Z));
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const south = w.build('door', w.index(sx, sy + 1, Z));
  const north = w.build('door', w.index(sx, sy - 1, Z));
  w.build('hearth', w.index(sx + 4, sy, HALL_Z));
  w.spawnDwarf({ at: w.index(sx + 3, sy, HALL_Z) });
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
  } as unknown as FortressState;
  for (const t of innerRingTiles(w, state)) w.carve(t, TileKind.Floor);
  checkFortressDefense(w, state);
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  for (const id of state.innerDoorIds ?? []) if (id !== 0) system.completeNow(id, 0, 0);
  checkFortressDefense(w, state);
  return { w, state, north };
}

function innerModes(w: TestWorld, state: FortressState): (string | undefined)[] {
  const buildings = w.readers.of<BuildingsReader>('14');
  return (state.innerDoorIds ?? []).map((id) => buildings.get(id)?.mode);
}

describe('T-1247 the second line with a gate door down', () => {
  it('a line the look locked is set back to lock on the alert in the calm while the north door is gone', () => {
    const { w, state, north } = gatehouse('t1247-line');
    expect(state.economy.phases.has('gate stood')).toBe(true);
    expect(innerModes(w, state)).toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
    // The look at the all-clear found something with nobody in front of the line: locked outright.
    for (const id of state.innerDoorIds ?? []) {
      expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'locked' }).ok).toBe(true);
    }
    // A charge takes the north door and the walls beside it.
    const buildings = w.readers.of<BuildingsReader>('14');
    for (const t of [w.index(sx - 1, sy - 1, Z), w.index(sx + 1, sy - 1, Z)]) w.game.world.entities.destroy(buildings.at(t));
    w.game.world.entities.destroy(north);
    w.step(1);
    expect(w.game.world.fortress.alert).toBe('calm');
    checkFortressDefense(w, state);
    expect(state.gateDoorPlaced2).toBe(false);
    expect(innerModes(w, state), 'the builders can go up to the gate').toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
  });
});
