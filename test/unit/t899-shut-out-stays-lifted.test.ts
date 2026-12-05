import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, innerLineBuilt, innerRingTiles, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-899: the three-year script lifts an alert that has shut every dwarf out of the halls (T-363)
 * and raises it again only once a dwarf has gone behind the line. It read that from depth alone,
 * so a dwarf at the stair's foot, in front of the second line (T-518), counted as below: with a
 * raid on the map the alert was raised, the line locked, the dwarf was shut out, the alert was
 * lifted, and so on every watch (`three-years-p4-2` at shift 0 for days from tick 387,320).
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

describe('T-899 the shut-out alert stays lifted while nobody is behind the line', () => {
  it('lifts it once with the only dwarf at the stair\'s foot and a raid on the map, and does not raise it again', () => {
    const w = new TestWorld({ seed: 't899-foot', registry: contentRegistry() });
    // The gatehouse and halls of T-518's test: a stairwell walled east and west, a lock_on_alert
    // door north and south of it, the dining hall west of the stair's foot and the hearth hall east.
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
    w.step(1);
    const state = {
      cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
      gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
      squadId: 0, answered: '', lastDangerTick: -1, shutOut: false,
    } as unknown as FortressState;

    // The second line, built as T-518's script builds it.
    for (const t of innerRingTiles(w, state)) w.carve(t, TileKind.Floor);
    checkFortressDefense(w, state);
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    for (const id of state.innerDoorIds ?? []) if (id !== 0 && w.readers.of<BuildingsReader>('14').get(id)?.state !== 'built') system.completeNow(id, 0, 0);
    checkFortressDefense(w, state);
    expect(innerLineBuilt(w, state)).toBe(true);

    // The alert is up and the line has locked; the only dwarf is at the stair's foot, in front of it.
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(ALERT_LOCK_GRACE_TICKS + 30);
    const foot = w.index(sx, sy, HALL_Z);
    const dwarf = w.spawnDwarf({ at: foot });
    // A raid on the map, far off on the surface.
    const ent = w.game.world.entities;
    const raider = w.spawnCreature('gloam_warrior', w.index(5, 5, Z), 'hostile:gloam');
    const party = ent.create('party');
    ent.add(party, C.Party, { civ: 'gloam', purpose: 'raid', members: [raider], leaderId: raider, state: 'approach', goalTile: -1, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n' } as never);
    w.step(1);
    expect(w.reachable(foot, w.index(sx + 3, sy, HALL_Z)), 'the line is locked').toBe(false);

    checkFortressDefense(w, state);
    expect(state.shutOut, 'nobody is behind the second line').toBe(true);
    expect(w.game.world.fortress.alert, 'the alert is lifted').toBe('calm');

    // Watch after watch the dwarf stands at the stair's foot (put back there, as one who stays) and
    // the raid stays on the map: the alert stays down.
    for (let watch = 0; watch < 6; watch += 1) {
      w.step(20);
      w.game.movement.teleport(dwarf, foot);
      checkFortressDefense(w, state);
      expect(w.game.world.fortress.alert, `watch ${watch}: the alert stays lifted`).toBe('calm');
      expect(state.shutOut).toBe(true);
    }

    // Once the dwarf has gone in behind the line, the raid raises the alert again (T-363).
    w.game.movement.teleport(dwarf, w.index(sx + 3, sy, HALL_Z));
    w.step(1);
    checkFortressDefense(w, state);
    expect(state.shutOut).toBe(false);
    expect(w.game.world.fortress.alert, 'the alert is raised again with a dwarf behind the line').toBe('hearth');
  });
});
