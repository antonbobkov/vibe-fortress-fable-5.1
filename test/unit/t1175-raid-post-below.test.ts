import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { EntityId } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { CombatReader } from '@systems/combat/reader';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, innerRingTiles, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-1175: under a raid's alert the three-year script stations its melee squads on the gatehouse stair, and
 * the alert locks the gate above them and the second line below: in `three-years-p2-1` at shift 50 (T-1155) a
 * soldier stood twenty hours at a critical thirst there through a four-day alert, while the goblins worked at the
 * gate. A raid whose party has stood on the map a day is now waited for below the line, as a siege is (T-518):
 * the line opens for the squad while no hostile stands in front of it, and the squad goes down to its drink.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** T-518's gatehouse with its second line built, the squad on the gatehouse stair. */
function gatehouse(seed: string): { w: TestWorld; state: FortressState; squadId: number; soldiers: EntityId[] } {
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
  const hall: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx + 2; x <= sx + 7; x += 1) hall.push(w.index(x, y, HALL_Z));
  w.zone('hearth_hall', hall);
  w.spawnItem('drink', 'ale', w.index(sx - 4, sy, HALL_Z), 20);
  const soldiers = [0, 1].map(() => w.spawnDwarf({ at: w.index(sx, sy, Z) }));
  // Civilians in the halls, so the alert does not shut everybody out (the script fills its squad from the adults).
  for (let i = 0; i < 4; i += 1) w.spawnDwarf({ at: w.index(sx + 3 + i, sy + 1, HALL_Z) });
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' }).ok).toBe(true);
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: soldiers }).ok).toBe(true);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId, answered: '', lastDangerTick: -1, shutOut: false,
  } as unknown as FortressState;
  for (const t of innerRingTiles(w, state)) w.carve(t, TileKind.Floor);
  checkFortressDefense(w, state);
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  for (const id of state.innerDoorIds ?? []) if (id !== 0) system.completeNow(id, 0, 0);
  checkFortressDefense(w, state);
  return { w, state, squadId, soldiers };
}

function raid(w: TestWorld, arrived: number): void {
  const ent = w.game.world.entities;
  const raider = w.spawnCreature('gloam_warrior', w.index(5, 5, Z), 'hostile:gloam');
  const party = ent.create('party');
  ent.add(party, C.Party, { civ: 'gloam', purpose: 'raid', members: [raider], leaderId: raider, state: 'loiter', goalTile: -1, goalEntity: 0, arrivedTick: arrived, stateSince: arrived, loot: [], edge: 'n' } as never);
}

const post = (w: TestWorld, squadId: number): number => {
  const station = w.readers.of<CombatReader>('16').squad(squadId)!.orders.find((o) => o.kind === 'station');
  return station?.kind === 'station' ? station.tile : -1;
};

describe('T-1175: a raid that has stood a day outside is waited for below the second line', () => {
  it('posts the squad on the gatehouse stair at first, below the line once the raid has stood a day, and lets it in', () => {
    const { w, state, squadId, soldiers } = gatehouse('t1175-below');
    raid(w, w.tick);
    checkFortressDefense(w, state);
    expect(w.game.world.fortress.alert).toBe('hearth');
    expect(post(w, squadId), 'met at the gate').toBe(w.index(sx, sy, Z));
    w.step(ALERT_LOCK_GRACE_TICKS + 30);
    checkFortressDefense(w, state);
    const buildings = w.readers.of<BuildingsReader>('14');
    const foot = w.index(sx, sy, HALL_Z);
    expect(w.reachable(foot, w.index(sx + 3, sy, HALL_Z)), 'the line is locked on the alert').toBe(false);

    // A day on, the raid still outside: the squad is brought below and the line opens for it.
    const party = w.game.world.entities.with(C.Party)[0]!;
    const p = w.game.world.entities.get(party, C.Party)!;
    w.game.world.entities.add(party, C.Party, { ...p, arrivedTick: w.tick - TICKS_PER_DAY });
    state.lastDangerTick = w.tick;
    checkFortressDefense(w, state);
    expect(post(w, squadId), 'waits below the line').toBe(w.index(sx, sy + 2, HALL_Z));
    // The line is kept before the alert is answered: the next look opens it.
    checkFortressDefense(w, state);
    expect((state.innerDoorIds ?? []).map((id) => buildings.get(id)?.mode), 'the line opens for the squad').toEqual(['open', 'open', 'open', 'open']);
    const down = w.until(() => {
      if (w.tick % 20 === 0) checkFortressDefense(w, state);
      return soldiers.every((id) => w.game.world.entities.get(id, C.Position)!.z === HALL_Z &&
        w.index(w.game.world.entities.get(id, C.Position)!.x, w.game.world.entities.get(id, C.Position)!.y, HALL_Z) !== foot);
    }, 600);
    expect(down, 'the squad is down in the halls').toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 5; i += 1) { w.step(20); checkFortressDefense(w, state); }
    expect((state.innerDoorIds ?? []).map((id) => buildings.get(id)?.mode), 'and locks behind it').toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
    expect(post(w, squadId), 'still below').toBe(w.index(sx, sy + 2, HALL_Z));
  });
});
