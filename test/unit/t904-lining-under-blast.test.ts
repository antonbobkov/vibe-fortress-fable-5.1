import { describe, expect, it } from 'vitest';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import type { TerrainSystem } from '@systems/terrain';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-904: on `three-years-p4-1` at peril 4 (T-893's watch, run 47572154803) the raid of day 349 blew
 * the north gate door with a powder charge, and the 3 × 3 × 3 cube opened the paved ground over the
 * coal drifts off the gate's shaft a level down (a construction with no wall under it opens, 03 §
 * Blasting). The lining's walls beside those drifts that came down in the raid were never walled
 * again: the drifts lay under the sky, and the lining's search of dug tiles in front of the line
 * stopped at tiles under the sky. Now it goes on through a tile it found before, and lays a built
 * floor on the open ground over each one under the sky.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

describe('T-904 the three-year script lines the soil under ground a blast opened', () => {
  it('walls the lining again beside a drift a blast opened to the sky, and floors the ground over it', () => {
    const w = new TestWorld({ seed: 't904-blast', registry: contentRegistry() });
    const materials = w.game.registry.table('materials');
    const loam = materials.index('loam');
    const granite = materials.index('granite');
    for (let z = Z - 2; z <= Z - 1; z += 1) for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
      w.carve(w.index(x, y, z), TileKind.Wall, loam);
      w.discover(w.index(x, y, z));
    }
    for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) w.discover(w.index(x, y, Z));
    w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
    for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown, z >= Z - 2 ? loam : undefined);
    w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
    w.digRoom(sx - 3, sy - 2, HALL_Z, 3, 5);
    for (let y = sy - 4; y <= sy + 4; y += 1) for (let x = sx - 6; x <= sx + 6; x += 1) w.discover(w.index(x, y, HALL_Z));
    // Coal drifts a level down, north of the shaft and under the gate's west and east walls.
    const drift: number[] = [];
    for (const [dx, dy] of [[-1, 0], [1, 0], [-1, -1], [0, -1], [1, -1], [-1, -2], [0, -2], [1, -2]] as const) {
      const t = w.index(sx + dx, sy + dy, Z - 1);
      w.carve(t, TileKind.Floor, loam);
      drift.push(t);
    }
    for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
      w.build('wall', w.index(x, y, Z));
    }
    const south = w.build('door', w.index(sx, sy + 1, Z));
    const north = w.build('door', w.index(sx, sy - 1, Z));
    w.build('hearth', w.index(sx - 2, sy, HALL_Z));
    // The lining's wall beside the drift's north-east corner, and the gate's ground over the drift a built floor.
    const lining = w.index(sx + 1, sy - 3, Z - 1);
    w.carve(lining, TileKind.Floor, loam);
    w.build('wall', lining, 'granite');
    const ground = [w.index(sx - 1, sy - 2, Z), w.index(sx + 1, sy - 2, Z)];
    // (A pavement on natural ground would leave that ground: 03 § Tile transitions. A floor built over a hole goes.)
    for (const t of ground) { w.carve(t, TileKind.Open); w.build('floor', t, 'granite'); }
    w.step(1);
    const state = {
      cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls', 'gate stood']), specialists: {} },
      gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
      squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
      strongSquad: true, gallery: null, soilLining: true, soilDug: [lining], tunnels: [],
    } as unknown as FortressState;
    // The lining looks round the drift before the raid.
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.get(buildings.at(lining))?.typeId, 'the lining\'s wall stands').toBe('wall');

    // The raid's charge at the north door: the cube stands on the gate's level and opens the built
    // ground and the gate's walls over the drift.
    const terrain = w.game.world.scheduler.byId('03') as TerrainSystem;
    terrain.core.blast({ centre: w.index(sx, sy - 1, Z), shape: { kind: 'cube' }, strength: 1, cause: 'hostile', byId: 0 }, ctxOf(w));
    w.step(1);
    for (const t of ground) expect(w.map.kindAt(t), 'the built ground over the drift is open').toBe(TileKind.Open);
    expect(w.map.hasFlag(w.index(sx + 1, sy - 2, Z - 1), TileFlag.Outdoor), 'the drift lies under the sky').toBe(true);
    // And in the raid the lining's wall comes down to a floor of its stone.
    w.game.world.services.terrain!.setKind(lining, TileKind.Floor, granite);
    w.step(1);
    expect(buildings.at(lining)).toBe(0);

    delete state.soilLinedDay;
    checkFortressDefense(w, state);
    expect(buildings.get(buildings.at(lining))?.typeId, 'the lining\'s wall is placed again').toBe('wall');
    for (const t of ground) expect(buildings.get(buildings.at(t))?.typeId, `the ground at (${w.map.xOf(t) - sx}, ${w.map.yOf(t) - sy}) is laid again`).toBe('floor');
    // The gate's own walls are left to their upkeep, not floored.
    expect(buildings.get(buildings.at(w.index(sx + 1, sy, Z)))?.typeId).not.toBe('floor');
  });
});
