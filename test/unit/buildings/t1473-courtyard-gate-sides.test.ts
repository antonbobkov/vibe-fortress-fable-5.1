/**
 * T-1473 (play-test 31, Pinegate): a walled courtyard on the surface holds the stair down to the hall, and its one
 * gate is in the east wall; the hall's hearth lies a level-and-more down and east of the gate. The gate's inner side
 * was taken as the side toward the hearth's x, the open hillside, so with every dwarf in the hall a Hearth alert
 * said "Every dwarf is outside the locked gate", and a dwarf out on the hillside did not hold the gate open while
 * one in the courtyard did. The inner side is now the side the hearth reaches with the alert's doors shut.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { ALERT_LOCK_GRACE_TICKS, ALERT_OUTSIDE_CLEAR_TICKS } from '@systems/defense/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { EntityId } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';
import { HALL_Z, Z } from '../../scenarios/three_years_fortress';

/** The courtyard's walls x20..23, y17..25; its gate in the east wall; the stair top inside; the hearth a hall below, east of the gate. */
const GATE = [23, 21] as const;
const STAIR = [22, 23] as const;
const HEARTH = [31, 24] as const;
const HILLSIDE = [27, 21] as const;
const COURTYARD = [21, 19] as const;

function courtyard(seed: string): { w: TestWorld; door: EntityId; dwarves: EntityId[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  for (let y = 17; y <= 25; y += 1) for (let x = 20; x <= 23; x += 1) {
    if ((x === 20 || x === 23 || y === 17 || y === 25) && !(x === GATE[0] && y === GATE[1])) w.build('wall', w.index(x, y, Z));
  }
  const [sx, sy] = STAIR;
  w.digRoom(22, 20, HALL_Z, 11, 7);
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  for (let y = 19; y <= 27; y += 1) for (let x = 21; x <= 34; x += 1) w.discover(w.index(x, y, HALL_Z));
  const door = w.build('door', w.index(GATE[0], GATE[1], Z), 'oak');
  w.build('hearth', w.index(HEARTH[0], HEARTH[1], HALL_Z), 'granite');
  expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
  w.step(1);
  const dwarves = w.game.world.entities.with(C.Labors).slice();
  expect(dwarves.length).toBeGreaterThan(1);
  dwarves.forEach((id, k) => {
    w.game.world.entities.remove(id, C.Brain);
    expect(w.game.movement.teleport(id, w.index(24 + (k % 6), 22 + (k % 3), HALL_Z))).toBe(true);
  });
  w.step(1);
  expect(w.reachable(w.index(COURTYARD[0], COURTYARD[1], Z), w.index(HEARTH[0] - 1, HEARTH[1], HALL_Z))).toBe(true);
  return { w, door, dwarves };
}

const locked = (w: TestWorld, door: EntityId): boolean => w.readers.of<BuildingsReader>('14').mechanismState(door) === 'locked';

describe('T-1473 a courtyard gate with the hearth a level down beyond its far side', () => {
  it('locks with every dwarf in the hall and does not say the fortress is shut out', () => {
    const { w, door } = courtyard('t1473-all-in');
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS + 30);
    expect(locked(w, door)).toBe(true);
    w.step(200);
    expect(w.events('FortressShutOut')).toHaveLength(0);
  });

  it('waits for a dwarf out on the hillside, and the rest inside are not shut out', () => {
    const { w, door, dwarves } = courtyard('t1473-one-out');
    expect(w.game.movement.teleport(dwarves[0] as EntityId, w.index(HILLSIDE[0], HILLSIDE[1], Z))).toBe(true);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS * 5);
    expect(locked(w, door), 'the gate is held open for the dwarf on the hillside').toBe(false);
    w.step(ALERT_LOCK_GRACE_TICKS);
    expect(locked(w, door)).toBe(true);
    w.step(100);
    expect(w.events('FortressShutOut')).toHaveLength(0);
  });

  it('does not wait for a dwarf in the courtyard, inside the gate', () => {
    const { w, door, dwarves } = courtyard('t1473-courtyard');
    expect(w.game.movement.teleport(dwarves[0] as EntityId, w.index(COURTYARD[0], COURTYARD[1], Z))).toBe(true);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS + 30);
    expect(locked(w, door), 'the gate locks: the courtyard is inside it').toBe(true);
    w.step(100);
    expect(w.events('FortressShutOut')).toHaveLength(0);
  });

  it('with an inner door across the courtyard, takes the courtyard for the gate\'s inside and the inner door\'s outside', () => {
    const { w, door, dwarves } = courtyard('t1473-airlock');
    // A wall across the courtyard south of the gate, with a door: the gate and it make an airlock round the stair top.
    w.build('wall', w.index(22, 22, Z));
    const inner = w.build('door', w.index(21, 22, Z), 'oak');
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: inner, mode: 'lock_on_alert' }).ok).toBe(true);
    expect(w.game.movement.teleport(dwarves[0] as EntityId, w.index(COURTYARD[0], COURTYARD[1], Z))).toBe(true);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS * 5);
    expect(locked(w, door), 'the gate locks: the dwarf in the vestibule is inside it').toBe(true);
    expect(locked(w, inner), 'the inner door waits for the dwarf in the vestibule').toBe(false);
    w.step(ALERT_LOCK_GRACE_TICKS);
    expect(locked(w, inner)).toBe(true);
    w.step(100);
    expect(w.events('FortressShutOut')).toHaveLength(0);
  });

  it('says the fortress is shut out once every dwarf is out on the hillside', () => {
    const { w, door, dwarves } = courtyard('t1473-all-out');
    dwarves.forEach((id, k) => expect(w.game.movement.teleport(id, w.index(HILLSIDE[0] + (k % 4), HILLSIDE[1] + (k % 3), Z))).toBe(true));
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS * 5);
    expect(locked(w, door)).toBe(false);
    expect(w.events('FortressShutOut')).toHaveLength(0);
    w.step(ALERT_LOCK_GRACE_TICKS);
    expect(locked(w, door)).toBe(true);
    expect(w.events('FortressShutOut')).toHaveLength(1);
    expect(w.events('FortressShutOut')[0]).toMatchObject({ id: door, doors: [door] });
  });
});
