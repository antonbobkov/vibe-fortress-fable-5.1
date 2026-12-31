import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-1876: on `three-years-p1-1` (`708284a69`, run 52632014901) a tunnel of one stair was walled on day 394 at the
 * hall's tile it broke into and its top channelled on day 395 as a hauler crossed it: he fell onto the stair under it,
 * the wall beside him built two hours before, and starved there on day 414.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The gatehouse's stair shaft in loam, a drift east off it a level under the ground, and a sapper's stair cut down to the drift's end. */
function tunnelAtTheDrift(seed: string): { w: TestWorld; state: FortressState; top: TileIndex; stair: TileIndex; into: TileIndex } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  const loam = w.game.registry.table('materials').index('loam');
  for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
    w.carve(w.index(x, y, Z - 1), TileKind.Wall, loam);
    w.discover(w.index(x, y, Z - 1));
  }
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown, z === Z - 1 ? loam : undefined);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 3, sy - 2, HALL_Z, 3, 5);
  for (let y = sy - 4; y <= sy + 4; y += 1) for (let x = sx - 6; x <= sx + 6; x += 1) w.discover(w.index(x, y, HALL_Z));
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const south = w.build('door', w.index(sx, sy + 1, Z));
  const north = w.build('door', w.index(sx, sy - 1, Z));
  w.build('hearth', w.index(sx - 2, sy, HALL_Z));
  for (let x = sx + 1; x <= sx + 3; x += 1) w.carve(w.index(x, sy, Z - 1), TileKind.Floor, loam);
  const into = w.index(sx + 3, sy, Z - 1);
  const stair = w.index(sx + 4, sy, Z - 1);
  const top = w.index(sx + 4, sy, Z);
  w.carve(stair, TileKind.StairsUp, loam);
  w.carve(top, TileKind.StairsDown, loam);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
    tunnels: [{ tile: stair, into, route: [top, stair, into], walled: false }],
  } as unknown as FortressState;
  return { w, state, top, stair, into };
}

describe('T-1876 the three-year script lets out whoever is shut in a tunnel', () => {
  it('takes the wall down for a hauler who fell in as the top opened, and closes the tunnel again behind him', () => {
    const { w, state, top, stair, into } = tunnelAtTheDrift('t1876-fell');
    const buildings = w.readers.of<BuildingsReader>('14');
    const wallThere = (): string | undefined => buildings.get(buildings.at(into))?.typeId;
    const mason = w.spawnDwarf({ at: w.index(sx - 2, sy - 1, HALL_Z) });
    for (const name of w.game.registry.table('labors').ids()) w.setLabor(mason, name, name === 'construction' || name === 'masonry' || name === 'mining');
    w.spawnItem('stone_block', 'granite', w.index(sx - 2, sy + 1, HALL_Z), 5);
    w.spawnItem('pick', 'iron', w.index(sx - 1, sy + 2, HALL_Z));
    const fallen = w.spawnDwarf({ at: w.index(sx + 4, sy + 4, Z) });
    for (const name of w.game.registry.table('labors').ids()) w.setLabor(fallen, name, false);
    w.step(1);
    checkFortressDefense(w, state);
    expect(wallThere()).toBe('wall');
    expect(w.map.designationAt(top)).toBe(Designation.Channel);
    const built = (): boolean => buildings.get(buildings.at(into))?.state === 'built';
    for (let k = 0; k < 40 && !built(); k += 1) { w.step(100); checkFortressDefense(w, state); }
    expect(built(), 'the wall stands').toBe(true);
    // The channel opens under him.
    w.map.setDesignation(top, Designation.None, 0);
    w.carve(top, TileKind.Open, 0);
    w.map.setFlag(top, TileFlag.Outdoor, true);
    w.game.world.services.movement?.teleport(fallen, stair);
    w.step(1);
    checkFortressDefense(w, state);
    expect(state.lettingOut).toMatchObject({ down: into, pocket: [stair] });
    const where = (): TileIndex => { const p = w.game.world.entities.get(fallen, C.Position)!; return w.index(p.x, p.y, p.z); };
    const hearth = w.index(sx - 3, sy, HALL_Z);
    for (let k = 0; k < 60 && !w.readers.pathing.reachable(where(), hearth, 'walker'); k += 1) { w.step(100); checkFortressDefense(w, state); }
    expect(w.readers.pathing.reachable(where(), hearth, 'walker'), 'he can walk to the hearth').toBe(true);
    for (let k = 0; k < 5; k += 1) checkFortressDefense(w, state);
    expect(wallThere(), 'and nothing goes up again before he is out').toBeUndefined();
    // Nor does the soil's lining, whose tile it is, put it back: in `three-years-p4-1` it did the day after, five times over.
    Object.assign(state, { strongSquad: true, soilLining: true, soilDug: [into], soilLinedDay: -1 });
    checkFortressDefense(w, state);
    expect(wallThere(), 'not by the lining').toBeUndefined();
    delete state.strongSquad;
    w.game.world.services.movement?.teleport(fallen, w.index(sx - 2, sy, HALL_Z));
    w.step(1);
    checkFortressDefense(w, state);
    expect(state.lettingOut).toBeUndefined();
    expect(wallThere(), 'walled anew once he is out').toBe('wall');
    expect(w.readers.pathing.passable(stair, 'walker', { faction: 'fortress' }), 'the stair is forbidden').toBe(false);
    expect(state.tunnels![0]!.walled).toBe(true);
  });

  it('takes down a wall he can step through, not one that lies slantwise, and lays a floor where it stood over open air', () => {
    const { w, state, top, stair, into } = tunnelAtTheDrift('t1876-slant');
    const loam = w.game.registry.table('materials').index('loam');
    const buildings = w.readers.of<BuildingsReader>('14');
    const mason = w.spawnDwarf({ at: w.index(sx + 1, sy, Z - 1) });
    for (const name of w.game.registry.table('labors').ids()) w.setLabor(mason, name, name === 'construction' || name === 'masonry' || name === 'mining');
    w.spawnItem('stone_block', 'granite', w.index(sx - 2, sy + 1, HALL_Z), 5);
    w.spawnItem('pick', 'iron', w.index(sx - 1, sy + 2, HALL_Z));
    // As in `three-years-p4-1` on day 606: a wall over an older digging, and another at its corner.
    w.carve(w.map.below(into), TileKind.Floor, loam);
    w.carve(into, TileKind.Open, 0);
    w.build('wall', into);
    const slant = w.index(sx + 3, sy - 1, Z - 1);
    w.carve(slant, TileKind.Floor, loam);
    w.build('wall', slant);
    w.carve(top, TileKind.Open, 0);
    const fallen = w.spawnDwarf({ at: stair });
    for (const name of w.game.registry.table('labors').ids()) w.setLabor(fallen, name, false);
    state.tunnels = [{ tile: stair, into, route: [top, stair, into], walled: true, sealed: true, insideEnd: 2 }];
    w.step(1);
    checkFortressDefense(w, state);
    expect(state.lettingOut).toMatchObject({ down: into });
    const where = (): TileIndex => { const p = w.game.world.entities.get(fallen, C.Position)!; return w.index(p.x, p.y, p.z); };
    const hearth = w.index(sx - 3, sy, HALL_Z);
    for (let k = 0; k < 80 && !w.readers.pathing.reachable(where(), hearth, 'walker'); k += 1) { w.step(100); checkFortressDefense(w, state); }
    expect(w.readers.pathing.reachable(where(), hearth, 'walker'), 'he can walk to the hearth').toBe(true);
    expect(buildings.get(buildings.at(slant))?.typeId, 'the other stands').toBe('wall');
  });
});

describe('the three-year script lets out whoever its lining of the soil walled in', () => {
  // `three-years-p3-12` (run 52990571504): the lining went up across the mouth of a drift off the shaft on day 305, and the miner in it starved on day 327.
  // `three-years-p3-4` and `three-years-p2-1`: the tile the wall stood on was forbidden before, and nobody stepped on it.
  // `three-years-p4-1` (run 52952259082): the lining under the farm, on day 310.
  it.each([['soilDug', false], ['soilDug', true], ['underFarm', false]] as const)('takes the wall across the drift\'s mouth down while no sapper has come (%s, its tile forbidden: %s)', (lining, forbidden) => {
    const { w, state, top, stair, into } = tunnelAtTheDrift('lining-over-a-drift');
    const loam = w.game.registry.table('materials').index('loam');
    w.carve(top, TileKind.Wall, loam);
    w.carve(stair, TileKind.Wall, loam);
    const mouth = w.index(sx + 1, sy, Z - 1);
    if (forbidden) expect(w.game.world.applyCommand({ type: 'SetTraffic', tiles: [mouth], mode: 'forbidden' } as never)).toEqual({ ok: true });
    w.build('wall', mouth);
    const miner = w.spawnDwarf({ at: into });
    const mason = w.spawnDwarf({ at: w.index(sx - 2, sy - 1, HALL_Z) });
    for (const name of w.game.registry.table('labors').ids()) { w.setLabor(miner, name, false); w.setLabor(mason, name, name === 'construction' || name === 'masonry' || name === 'mining'); }
    w.spawnItem('pick', 'iron', w.index(sx - 1, sy + 2, HALL_Z));
    Object.assign(state, { tunnels: [], [lining]: [mouth] });
    // One more ordered where he stands, as in `three-years-p2-1` on day 970: it would shut him in anew.
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: into } as never)).toMatchObject({ ok: true });
    w.step(1);
    checkFortressDefense(w, state);
    expect(state.lettingOut).toMatchObject({ down: mouth });
    expect(w.readers.of<BuildingsReader>('14').at(into), 'the wall ordered inside').toBe(0);
    const where = (): TileIndex => { const p = w.game.world.entities.get(miner, C.Position)!; return w.index(p.x, p.y, p.z); };
    const hearth = w.index(sx - 3, sy, HALL_Z);
    for (let k = 0; k < 60 && !w.readers.pathing.reachable(where(), hearth, 'walker'); k += 1) { w.step(100); checkFortressDefense(w, state); }
    expect(w.readers.pathing.reachable(where(), hearth, 'walker'), 'he can walk to the hearth').toBe(true);
    expect(w.readers.pathing.passable(mouth, 'walker', { faction: 'fortress' }), 'and may').toBe(true);
  });
});

describe('T-1876 the three-year script closes a way in through a tunnel its keepers are done with', () => {
  it('walls the hall\'s own floor when the tunnel\'s last stair lies beside a hollow\'s ramp', () => {
    const { w, state, top, stair, into } = tunnelAtTheDrift('t1876-hollow');
    const buildings = w.readers.of<BuildingsReader>('14');
    const loam = w.game.registry.table('materials').index('loam');
    // The tunnel came from a level lower and was walled there, behind its last stair; the stair is beside the ramp of a hollow.
    const foot = w.map.below(stair);
    w.carve(top, TileKind.Wall, loam);
    w.carve(stair, TileKind.StairsDown, loam);
    w.carve(foot, TileKind.StairsUp, loam);
    const ramp = w.index(sx + 4, sy + 1, Z - 1);
    w.carve(w.index(sx + 4, sy + 1, Z), TileKind.Open, 0);
    w.carve(ramp, TileKind.Ramp, loam);
    w.map.setFlag(ramp, TileFlag.Outdoor, true);
    const behind = w.index(sx + 5, sy, Z - 2);
    w.carve(behind, TileKind.Floor, loam);
    w.discover(behind);
    w.build('wall', behind);
    state.tunnels = [{ tile: stair, into, route: [w.index(sx + 6, sy, Z - 2), behind, foot, stair, into], walled: true, sealed: true, insideEnd: 1 }];
    w.step(1);
    const ground = w.index(sx, sy + 3, Z);
    // Work of its keepers is left there: it is waited for.
    state.tunnels[0]!.walledAt = w.tick;
    w.map.setDesignation(foot, Designation.Dig, 5);
    checkFortressDefense(w, state);
    expect(buildings.at(into), 'its keepers come first').toBe(0);
    for (let day = 0; day < 6 && buildings.at(into) === 0; day += 1) { checkFortressDefense(w, state); w.step(1200); }
    expect(w.reachable(ground, stair), 'the stair is the outside\'s').toBe(true);
    expect(buildings.get(buildings.at(into))?.typeId, 'the drift is walled where the tunnel broke in').toBe('wall');
    expect(state.openWay?.walls?.map((x) => x.tile), 'and watched, should it shut anybody in').toEqual([into]);
  });

  it('leaves a tunnel\'s stair that is the only way to a room of the hall', () => {
    const { w, state, top, stair, into } = tunnelAtTheDrift('t1876-room');
    const loam = w.game.registry.table('materials').index('loam');
    // Under the stair a room, reached by it alone; the wall of the tunnel's mouth stands.
    w.carve(stair, TileKind.StairsUpDown, loam);
    const foot = w.map.below(stair);
    w.carve(foot, TileKind.StairsUp, loam);
    const room = [1, 2, 3].map((k) => w.index(sx + 4 + k, sy, Z - 2));
    for (const t of room) { w.carve(t, TileKind.Floor, loam); w.discover(t); }
    w.build('wall', into);
    state.tunnels = [{ tile: stair, into, route: [top, stair, into], walled: true, sealed: true, insideEnd: 2 }];
    w.step(1);
    const zone = w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'stockpile', tiles: room } as never);
    expect(zone, JSON.stringify(zone)).toMatchObject({ ok: true });
    checkFortressDefense(w, state);
    expect(w.map.designationAt(top)).toBe(Designation.None);
  });
});
