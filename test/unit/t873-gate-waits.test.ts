import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { C } from '@core/components';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z, checkFortressDefense, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-873: a threat's warning gives a day before its party comes. The three-year script kept the gate's
 * doors `lock_on_alert`, so they locked on the alert's grace on whoever was still out (the wounded of
 * the last fight and their medics, a dwarf asleep on the open ground), and the party killed them the
 * next day. The script now holds the gate open while a warning stands, no party is seen and a dwarf is
 * outside; the doors lock on the alert again once nobody is out or a party comes.
 */
const sx = 46;
const sy = 46;

function gatehouse(seed: string): { w: TestWorld; state: FortressState; south: number; north: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx + 2, sy - 2, HALL_Z, 6, 5);
  w.digRoom(sx + 1, sy, HALL_Z, 1, 1);
  for (let y = sy - 8; y <= sy + 10; y += 1) for (let x = sx - 8; x <= sx + 9; x += 1) w.discover(w.index(x, y, HALL_Z));
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const south = w.build('door', w.index(sx, sy + 1, Z));
  const north = w.build('door', w.index(sx, sy - 1, Z));
  w.build('hearth', w.index(sx + 4, sy, HALL_Z));
  for (let i = 0; i < 3; i += 1) w.spawnDwarf({ at: w.index(sx + 3 + i, sy + 1, HALL_Z) });
  w.step(1);
  const state = {
    cx: sx - 6, cy: sy - 6, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls', 'metal gate']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId: 0, answered: '', lastDangerTick: -1, shutOut: false, warnedUntil: -1, alertSince: -1,
  } as unknown as FortressState;
  return { w, state, south, north };
}

const modes = (w: TestWorld, ...ids: number[]): string[] => ids.map((id) => w.readers.of<BuildingsReader>('14').get(id)?.mode ?? '?');

describe('T-873 the gate waits for its dwarves under a warning', () => {
  it('holds the gate open while a warned party has not come and a dwarf is outside, and locks it on the alert once nobody is out', () => {
    const { w, state, south, north } = gatehouse('t873-wait');
    const out = w.spawnDwarf({ at: w.index(sx - 5, sy + 3, Z) });
    w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
    w.step(1);
    state.warnedUntil = w.tick + 1000;
    checkFortressDefense(w, state);
    expect(modes(w, south, north)).toEqual(['open', 'open']);
    // In through the gate: nobody is out, so the doors lock on the alert again.
    w.game.world.entities.add(out, C.Position, { x: sx + 4, y: sy + 1, z: HALL_Z });
    checkFortressDefense(w, state);
    expect(modes(w, south, north)).toEqual(['lock_on_alert', 'lock_on_alert']);
  });

  it('keeps the doors on the alert with nobody outside, once the warning has run out, and once a party is seen', () => {
    const { w, state, south, north } = gatehouse('t873-party');
    w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
    w.step(1);
    state.warnedUntil = w.tick + 1000;
    checkFortressDefense(w, state);
    expect(modes(w, south, north), 'nobody outside').toEqual(['lock_on_alert', 'lock_on_alert']);
    w.spawnDwarf({ at: w.index(sx - 5, sy + 3, Z) });
    state.warnedUntil = w.tick;
    checkFortressDefense(w, state);
    expect(modes(w, south, north), 'no warning stands').toEqual(['lock_on_alert', 'lock_on_alert']);
    state.warnedUntil = w.tick + 1000;
    const partyId = w.game.world.entities.create('party');
    w.game.world.entities.add(partyId, C.Party, {
      civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
      arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 10, morale: 90,
    });
    checkFortressDefense(w, state);
    expect(modes(w, south, north), 'a raid is on the map').toEqual(['lock_on_alert', 'lock_on_alert']);
  });
});
