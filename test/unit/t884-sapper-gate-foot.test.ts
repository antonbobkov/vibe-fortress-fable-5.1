import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { Designation, TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, innerRingTiles, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-884: at peril 4 on `three-years-p4-4` the sappers' tunnels started on the open ground at the
 * gate's foot and came in one or two levels down beside the stair's shaft, in front of the second
 * line: into the cave strips dug off the cave farm and into a coal drift beside the shaft, none of
 * which the soil lining (T-835) lined. And the squad, posted at the gatehouse stair, was stationed
 * at a heard tunnel's mouth in front of the line while the line still stood unlocked (its walker
 * region was then the halls'), and was locked out there when the raid came through. The three-year
 * script now lines the soil beside every dug tile in front of the line on the two levels under the
 * surface, paves the gate's own ground over soil but for its walls, doors and stair and the tiles
 * outside its doors, and brings the squad in behind the line when a tunnel is heard coming out in
 * front of it, before it breaks through.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** The script's gatehouse in loam, its second line built at the stair's foot, the squad at `soldiersAt`. */
function gatehouse(seed: string, soldiersAt: readonly (readonly [number, number, number])[]): { w: TestWorld; state: FortressState; squadId: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  const loam = w.game.registry.table('materials').index('loam');
  // Loam under the gate's ground, two levels deep.
  for (let z = Z - 2; z <= Z - 1; z += 1) for (let y = sy - 8; y <= sy + 8; y += 1) for (let x = sx - 8; x <= sx + 8; x += 1) {
    w.carve(w.index(x, y, z), TileKind.Wall, loam);
    w.discover(w.index(x, y, z));
  }
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown, z >= Z - 2 ? loam : undefined);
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
  const soldiers = soldiersAt.map(([x, y, z]) => w.spawnDwarf({ at: w.index(x, y, z) }));
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' }).ok).toBe(true);
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: soldiers }).ok).toBe(true);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId, answered: '', lastDangerTick: -1, shutOut: false, caveTiles1: [], caveTiles2: [],
  } as unknown as FortressState;
  // The second line: the way round dug, then its four doors placed and finished.
  for (const t of innerRingTiles(w, state)) w.carve(t, TileKind.Floor);
  checkFortressDefense(w, state);
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  for (const id of state.innerDoorIds ?? []) if (id !== 0) system.completeNow(id, 0, 0);
  return { w, state, squadId };
}

function innerModes(w: TestWorld, state: FortressState): (string | undefined)[] {
  const buildings = w.readers.of<BuildingsReader>('14');
  return (state.innerDoorIds ?? []).map((id) => buildings.get(id)?.mode);
}

describe('T-884 the three-year script against sappers at the gate\'s foot', () => {
  it('brings the squad in behind the second line when a tunnel is heard coming out in front of it', () => {
    // The squad stands at the gatehouse stair, its post for a raid.
    const { w, state, squadId } = gatehouse('t884-pull', [[sx, sy, Z], [sx, sy, Z], [sx, sy, Z]]);
    const ent = w.game.world.entities;
    // A raid at the gate, its sapper heard digging toward the shaft one level down: in front of the line.
    const raider = w.spawnCreature('gloam_warrior', w.index(5, 5, Z), 'hostile:gloam');
    const party = ent.create('party');
    const mouth = w.index(sx, sy, Z - 1);
    const route = [w.index(sx - 2, sy, Z), w.index(sx - 2, sy, Z - 1), w.index(sx - 1, sy, Z - 1), mouth];
    ent.add(party, C.Party, { civ: 'gloam', purpose: 'raid', members: [raider], leaderId: raider, state: 'loiter', goalTile: -1, goalEntity: 0,
      arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n',
      breach: { sapper: { targetId: 0, tile: route[2], stands: [], kind: 'tunnel', plannedTick: w.tick, working: true, route, step: 2, heard: true } } } as never);
    checkFortressDefense(w, state);
    expect(w.game.world.fortress.alert).toBe('hearth');
    checkFortressDefense(w, state);
    const station = w.readers.of<CombatReader>('16').squad(squadId)!.orders.find((o) => o.kind === 'station');
    expect(station?.kind === 'station' ? station.tile : -1, 'the squad is posted behind the line, not at the mouth in the shaft').toBe(w.index(sx, sy + 2, HALL_Z));
    expect(innerModes(w, state), 'the line stands open for the squad at the gatehouse stair').toEqual(['open', 'open', 'open', 'open']);

    // A goblin already in the shaft: the line is not opened for anybody, and is locked outright.
    const locked = ['locked', 'locked', 'locked', 'locked'];
    const inShaft = w.spawnCreature('gloam_warrior', w.index(sx, sy, Z - 2), 'hostile:gloam');
    checkFortressDefense(w, state);
    expect(innerModes(w, state)).toEqual(locked);
    ent.destroy(inShaft);

    // Nobody left in front of the line: it is locked outright, not left to lock on the alert's grace.
    checkFortressDefense(w, state);
    expect(innerModes(w, state)).toEqual(['open', 'open', 'open', 'open']);
    for (const id of w.readers.of<CombatReader>('16').squad(squadId)!.members) w.game.movement.teleport(id, w.index(sx, sy + 2, HALL_Z));
    checkFortressDefense(w, state);
    expect(innerModes(w, state)).toEqual(locked);
    // Through, with its party on the map, the line stays locked; once the party is gone it locks on the alert again.
    ent.get(party, C.Party)!.breach!['sapper']!.broke = true;
    checkFortressDefense(w, state);
    expect(innerModes(w, state)).toEqual(locked);
    ent.get(party, C.Party)!.state = 'gone';
    checkFortressDefense(w, state);
    expect(innerModes(w, state)).toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
  });

  it('lines the soil beside a coal drift off the shaft, and paves the gate\'s ground but for its own tiles and those outside its doors', () => {
    const { w, state } = gatehouse('t884-lining', [[sx + 3, sy, HALL_Z], [sx + 4, sy, HALL_Z], [sx + 5, sy, HALL_Z]]);
    // A coal drift two levels down, west from the shaft; the squad is the strong squad (no gallery
    // site serves here), the alert calm, and a sapper's tunnel has already been walled.
    const loam = w.game.registry.table('materials').index('loam');
    for (let x = sx - 4; x <= sx - 1; x += 1) w.carve(w.index(x, sy, Z - 2), TileKind.Floor, loam);
    w.step(1);
    state.strongSquad = true;
    state.gallery = null;
    state.tunnels = [{ tile: -1, into: -1, route: [], walled: true }];
    checkFortressDefense(w, state);
    expect(w.game.world.fortress.alert).toBe('calm');
    const dig = (x: number, y: number, z: number): boolean => w.map.designationAt(w.index(x, y, z)) === Designation.Dig;
    for (let x = sx - 4; x <= sx - 1; x += 1) {
      expect(dig(x, sy - 1, Z - 2), `the soil north of the drift at x ${x - sx}`).toBe(true);
      expect(dig(x, sy + 1, Z - 2), `the soil south of the drift at x ${x - sx}`).toBe(true);
    }
    expect(dig(sx - 5, sy, Z - 2), 'the soil at the drift\'s end').toBe(true);
    const buildings = w.readers.of<BuildingsReader>('14');
    const typeAt = (x: number, y: number): string | undefined => buildings.get(buildings.at(w.index(x, y, Z)))?.typeId;
    for (const [x, y] of [[sx - 2, sy - 2], [sx - 2, sy], [sx + 2, sy + 1], [sx - 1, sy - 2], [sx + 1, sy + 2]] as const) {
      expect(typeAt(x, y), `the gate's ground at ${x - sx},${y - sy}`).toBe('paved_floor');
    }
    expect(typeAt(sx, sy - 2), 'the tile outside the north door').toBeUndefined();
    expect(typeAt(sx, sy + 2), 'the tile outside the south door').toBeUndefined();
    expect(typeAt(sx - 1, sy), 'a gate wall').toBe('wall');
    // The ground over the drift beyond the gate's, with soil between, is paved too.
    expect(typeAt(sx - 4, sy), 'over the drift').toBe('paved_floor');
  });
  it('walls a tunnel that is all stairs off from the fortress beside its mouth', () => {
    const { w, state } = gatehouse('t884-stairs', [[sx + 3, sy, HALL_Z], [sx + 4, sy, HALL_Z], [sx + 5, sy, HALL_Z]]);
    // A coal drift two levels down; a sapper cut down from the ground to it through the soil, all stairs.
    const loam = w.game.registry.table('materials').index('loam');
    for (let x = sx - 4; x <= sx - 1; x += 1) w.carve(w.index(x, sy, Z - 2), TileKind.Floor, loam);
    const route = [w.index(sx - 3, sy, Z), w.index(sx - 3, sy, Z - 1), w.index(sx - 3, sy, Z - 2)];
    w.carve(route[0]!, TileKind.StairsDown);
    w.carve(route[1]!, TileKind.StairsUpDown, loam);
    w.carve(route[2]!, TileKind.StairsUp, loam);
    w.step(1);
    state.tunnels = [{ tile: route[1]!, into: route[2]!, route, walled: false }];
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    const typeAt = (x: number): string | undefined => buildings.get(buildings.at(w.index(x, sy, Z - 2)))?.typeId;
    expect([typeAt(sx - 4), typeAt(sx - 2)], 'the floors of the drift on both sides of the mouth').toEqual(['wall', 'wall']);
    expect(state.tunnels[0]!.sealed).toBe(true);
  });
});
