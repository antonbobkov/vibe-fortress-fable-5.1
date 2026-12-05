import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, innerLineBuilt, innerRingTiles, type FortressState } from '../scenarios/three_years_fortress';
import { STATUE_CORNERS } from '../scenarios/three_years_builder_whims';
import { LANTERN_CORNERS } from '../scenarios/three_years_making_do';

/**
 * T-895: on `three-years-p4-2` (shift 0) the Thane's statue stood in the hearth hall's north-west
 * corner and the cistern's well column, open while the cistern was unfilled, in its south-west one:
 * the two tiles where the second line's way round comes into the hall. With the line locked for the
 * raid of day 320 the hearth hall was a place of its own; the 21 living fled there, the script read
 * them as shut out of the halls, and the hospital's chest stood out of every dwarf's reach
 * (container.no-work-tile). The statue goes in an east corner of the hearth hall and the lantern in a
 * west corner of the dining hall, so that whichever corner the well takes, the halls behind the
 * locked line stay one place.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;
/** The hearth hall's corners, where the cistern's well may stand (three_years_cistern.ts). */
const WELL_CORNERS = [[8, 8], [8, 4], [13, 8], [13, 4]] as const;

function halls(seed: string, well: readonly [number, number]): { w: TestWorld; state: FortressState } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  // The script's gatehouse and halls, as T-518's test builds them.
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(cx, cy + 4, HALL_Z, 5, 5);
  w.digRoom(cx + 8, cy + 4, HALL_Z, 6, 5);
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
  w.build('hearth', w.index(cx + 10, cy + 6, HALL_Z));
  for (const t of innerRingTiles(w, { cx, cy, hallZ: HALL_Z })) w.carve(t, TileKind.Floor);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false,
  } as unknown as FortressState;
  // The second line: its four doors, finished at once as their builder would.
  checkFortressDefense(w, state);
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  for (const id of state.innerDoorIds ?? []) if (id !== 0 && w.readers.of<BuildingsReader>('14').get(id)?.state !== 'built') system.completeNow(id, 0, 0);
  checkFortressDefense(w, state);
  // Later: the cistern's well column, channelled from the hall's floor, before the well stands over it.
  const wellTile = w.index(cx + well[0], cy + well[1], HALL_Z);
  w.carve(wellTile, TileKind.Open);
  // The Thane's statues and lantern in every corner the script may give them.
  for (const [dx, dy] of STATUE_CORNERS) if (w.index(cx + dx, cy + dy, HALL_Z) !== wellTile) w.build('statue', w.index(cx + dx, cy + dy, HALL_Z), 'granite');
  for (const [dx, dy] of LANTERN_CORNERS) w.build('lantern', w.index(cx + dx, cy + dy, HALL_Z), 'glass');
  w.step(1);
  return { w, state };
}

describe('T-895 the halls behind the locked second line stay one place', () => {
  it('keeps the statues out of the hearth hall\'s corners by the way round, and the lanterns out of the dining hall\'s', () => {
    for (const [dx] of STATUE_CORNERS) expect(dx, 'an east corner of the hearth hall').toBe(13);
    for (const [dx] of LANTERN_CORNERS) expect(dx, 'a west corner of the dining hall').toBe(0);
    expect(STATUE_CORNERS.length + LANTERN_CORNERS.length).toBe(4);
  });

  for (const well of WELL_CORNERS) {
    it(`with the well column open at (${well[0]}, ${well[1]}) and every statue and lantern placed`, () => {
      const { w, state } = halls(`t895-${well[0]}-${well[1]}`, well);
      expect(innerLineBuilt(w, state)).toBe(true);
      expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
      w.step(ALERT_LOCK_GRACE_TICKS + 30);
      const hearthHall = w.index(cx + 12, cy + 6, HALL_Z);
      expect(w.reachable(w.index(sx, sy, HALL_Z), hearthHall), 'the stair\'s foot is shut off').toBe(false);
      expect(w.reachable(w.index(cx + 2, cy + 5, HALL_Z), hearthHall), 'the dining hall reaches the hearth hall').toBe(true);
      expect(w.reachable(w.index(sx, sy + 6, HALL_Z), hearthHall), 'the south corridor reaches the hearth hall').toBe(true);
      expect(w.reachable(w.index(sx, sy - 5, HALL_Z), w.index(cx + 2, cy + 5, HALL_Z)), 'the north corridor reaches the dining hall').toBe(true);
    });
  }
});
