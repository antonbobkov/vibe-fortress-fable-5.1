import { describe, expect, it } from 'vitest';
import { Designation, TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-922: on `three-years-p4-1` (master `15636ac4`, run 47852971325) two dwarves starved in tunnels'
 * stairs a level under the gate's ground, at (2, −4, −2) on day 298 and (1, −5, −2) on day 341, each
 * on the far side of a wall the script had put in front of a tunnel's wall (T-907): a builder stands
 * on the walkable tile beside the wall nearest it as the crow flies, and that was the stairs of an
 * older tunnel beside it, whose top was filled. The script now forbids a tunnel's inside to the
 * fortress before it seals it, and only with nobody in it, and walls a floor only from a tile a dwarf
 * may stand on outside the inside.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The script's gatehouse in loam over a stair shaft to the halls, with a drift east and north off the shaft two levels down. */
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
  // The drift: east off the shaft two levels down, then north two tiles.
  for (let x = sx + 1; x <= sx + 3; x += 1) w.carve(w.index(x, sy, Z - 2), TileKind.Floor, loam);
  for (let y = sy - 2; y <= sy - 1; y += 1) w.carve(w.index(sx + 2, y, Z - 2), TileKind.Floor, loam);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
  } as unknown as FortressState;
  return { w, state, loam };
}

/** A tunnel cut down from the ground at (x, y) to two levels down, then south through `floors` floors of soil into `into`. */
function tunnel(w: TestWorld, loam: number, x: number, y: number, floors: number, into: number): number[] {
  const route = [w.index(x, y, Z), w.index(x, y, Z - 1), w.index(x, y, Z - 2)];
  w.carve(route[0]!, TileKind.StairsDown, loam);
  w.carve(route[1]!, TileKind.StairsUpDown, loam);
  w.carve(route[2]!, TileKind.StairsUp, loam);
  for (let k = 1; k <= floors; k += 1) {
    const t = w.index(x, y + k, Z - 2);
    w.carve(t, TileKind.Floor, loam);
    route.push(t);
  }
  route.push(into);
  return route;
}

const forbidden = (w: TestWorld, t: number): boolean => !w.readers.pathing.passable(t, 'walker', { faction: 'fortress' });

describe('T-922 the three-year script never shuts a dwarf in a tunnel it seals', () => {
  it('waits to seal a tunnel while a dwarf is in it, then forbids its inside before it seals it', () => {
    const { w, state, loam } = gatehouse('t922-waits');
    const route = tunnel(w, loam, sx + 2, sy - 4, 1, w.index(sx + 2, sy - 2, Z - 2));
    const [top, mid, foot, floor] = route as [number, number, number, number];
    w.step(1);
    const dwarf = w.spawnDwarf({ at: foot });
    w.step(1);
    state.tunnels = [{ tile: floor, into: route[4]!, route, walled: false }];
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(state.tunnels[0]!.walled, 'not walled with a dwarf in it').toBe(false);
    expect(buildings.at(floor)).toBe(0);
    expect(w.map.designationAt(top), 'its top is not channelled').toBe(Designation.None);
    expect(forbidden(w, foot), 'nor its inside forbidden').toBe(false);
    // The dwarf walks out to the ground: the tunnel is sealed, its inside forbidden first.
    expect(w.game.world.services.movement?.teleport(dwarf, w.index(sx + 2, sy - 6, Z))).toBe(true);
    w.step(1);
    checkFortressDefense(w, state);
    expect(state.tunnels[0]!.walled).toBe(true);
    expect(buildings.get(buildings.at(floor))?.typeId, 'walled at its floor nearest the fortress').toBe('wall');
    expect(w.map.designationAt(top), 'its top channelled').toBe(Designation.Channel);
    expect(forbidden(w, mid), 'the stairs under the top are forbidden').toBe(true);
    expect(forbidden(w, foot)).toBe(true);
    expect(forbidden(w, top), 'the top is not: its miner stands on it').toBe(false);
    expect(forbidden(w, route[4]!), 'nor the fortress\'s tile it broke into').toBe(false);
  });

  it('walls a tunnel\'s floors only from a tile outside its inside, never from an older tunnel\'s stairs beside them', () => {
    const { w, state, loam } = gatehouse('t922-side-stairs');
    // Day 231's tunnel, all but one floor stairs, into the drift; day 277's beside it, three floors long,
    // its first floor beside the older tunnel's foot.
    const older = tunnel(w, loam, sx + 2, sy - 4, 1, w.index(sx + 2, sy - 2, Z - 2));
    const newer = tunnel(w, loam, sx + 3, sy - 5, 3, w.index(sx + 3, sy - 1, Z - 2));
    w.step(1);
    state.tunnels = [
      { tile: older[3]!, into: older[4]!, route: older, walled: false },
      { tile: newer[5]!, into: newer[6]!, route: newer, walled: false },
    ];
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    // Their insides, in front of the walls at their floors nearest the drift: the stairs under each top, and the newer one's first two floors.
    const inside = new Set([older[1]!, older[2]!, newer[1]!, newer[2]!, newer[3]!, newer[4]!]);
    const walls: number[] = [];
    for (let y = sy - 8; y <= sy; y += 1) for (let x = sx; x <= sx + 5; x += 1) {
      const t = w.index(x, y, Z - 2);
      if (buildings.get(buildings.at(t))?.typeId === 'wall') walls.push(t);
    }
    expect(walls.length, 'the tunnels are walled').toBeGreaterThan(0);
    for (const t of walls) {
      const stands = w.map.neighbors8(t).filter((n) => buildings.at(n) === 0 && w.readers.pathing.passable(n, 'walker', { faction: 'fortress' }));
      expect(stands.length, `a builder can stand beside the wall at ${w.map.xOf(t) - sx},${w.map.yOf(t) - sy}`).toBeGreaterThan(0);
      expect(stands.filter((n) => inside.has(n)), 'and never inside a tunnel').toEqual([]);
    }
    // The newer tunnel's floor beside the older one's foot, with only the insides beside it, is left: it is shut off with them.
    expect(buildings.at(newer[3]!)).toBe(0);
    for (const t of inside) expect(forbidden(w, t), 'every inside tile is forbidden').toBe(true);
  });

  it('lays no floor over a channelled top while a dwarf stands on the stair under it', () => {
    // T-915's probe of `defence-year-6` at cadence 30 (run 47956896933): on day 59 a floor went over a
    // channelled top with a dwarf on the stair a level under it, who died of thirst there on day 77.
    const { w, state, loam } = gatehouse('t922-under-top');
    const route = tunnel(w, loam, sx + 2, sy - 4, 1, w.index(sx + 2, sy - 2, Z - 2));
    const [top, mid] = route as [number, number];
    w.step(1);
    state.tunnels = [{ tile: route[3]!, into: route[4]!, route, walled: false }];
    checkFortressDefense(w, state);
    expect(w.map.designationAt(top)).toBe(Designation.Channel);
    // The top channelled; a dwarf stands on the stair under it.
    w.map.setDesignation(top, Designation.None, 0);
    w.carve(top, TileKind.Open, 0);
    const dwarf = w.spawnDwarf({ at: mid });
    w.step(1);
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.at(top), 'no floor over him').toBe(0);
    // He is gone: the floor goes on.
    w.game.world.services.movement?.teleport(dwarf, w.index(sx + 2, sy - 6, Z));
    w.step(1);
    checkFortressDefense(w, state);
    expect(buildings.get(buildings.at(top))?.typeId).toBe('floor');
  });

  it('forbids nothing past a tunnel\'s wall, though the tunnel was heard too, so its builder can stand there', () => {
    // On `three-years-p4-1` (this change on `15636ac4`, run 47981534280) day 231's tunnel, heard before
    // it broke through, forbade by its heard route the stair beyond its wall, the wall's only stand
    // tile; the wall was never built and the later tunnels broke into its stairs.
    const { w, state, loam } = gatehouse('t922-heard-through');
    // The tunnel comes up by a stair into the cave farm's level, a level under the ground.
    for (const [x, y] of [[sx + 1, sy], [sx + 1, sy - 1], [sx + 1, sy - 2]] as const) w.carve(w.index(x, y, Z - 1), TileKind.Floor, loam);
    const into = w.index(sx + 2, sy - 2, Z - 1);
    w.carve(into, TileKind.StairsDown, loam);
    const route = tunnel(w, loam, sx + 2, sy - 4, 2, into);
    w.carve(route[4]!, TileKind.StairsUp, loam);
    const builder = w.spawnDwarf({ at: w.index(sx - 2, sy - 1, HALL_Z) });
    for (const name of w.game.registry.table('labors').ids()) w.setLabor(builder, name, name === 'construction' || name === 'masonry');
    w.spawnItem('stone_block', 'granite', w.index(sx - 2, sy + 1, HALL_Z), 5);
    w.step(1);
    state.tunnels = [{ tile: route[3]!, into, route, walled: false }];
    state.heardTunnels = [[...route]];
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    const wall = buildings.at(route[3]!);
    expect(buildings.get(wall)?.typeId, 'walled at its floor nearest the fortress').toBe('wall');
    expect(forbidden(w, route[4]!), 'the stair beyond the wall is not forbidden').toBe(false);
    expect(forbidden(w, route[2]!), 'the stairs in front of it are').toBe(true);
    const jobs = w.readers.of<JobsReader>('11');
    for (let k = 0; k < 40 && buildings.get(wall)?.state !== 'built'; k += 1) {
      w.step(100);
      checkFortressDefense(w, state);
    }
    expect(buildings.get(wall)?.state, `the wall is built (its job ${jobs.byKey(`build:${wall}`)?.state ?? 'gone'})`).toBe('built');
    expect(w.map.kindAt(route[3]!), 'the tunnel is walled off from the cave farm').toBe(TileKind.Wall);
  });
});
