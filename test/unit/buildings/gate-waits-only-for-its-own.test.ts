/**
 * Craghearth, a raid of eight in Autumn of Year 2: the hall's front gate and the door on the stair to its cellar both
 * lock on the alert. The soldiers walked down to their posts in the cellar, and until the cellar's door had locked
 * they counted as outside the front gate too. So it stood open to the end of its grace, the goblins' captain came in,
 * and he killed fourteen behind the locked doors. A dwarf holds open only a door that lies on his way home.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS, ALERT_OUTSIDE_CLEAR_TICKS } from '@systems/defense/constants';
import { TestWorld } from '../../scenarios/test-world';
import { HALL_Z, Z } from '../../scenarios/three_years_fortress';

const CELLAR_Z = HALL_Z - 2;

/**
 * A hall x24..31, y20..26 with its hearth. West: a corridor along y23 with the front gate at x22, and a stair up to the
 * open at x20. East: a corridor with the cellar's door at x33, and a stair down at x35 to a room x35..40.
 */
function hall(seed: string, wayOut = false): { w: TestWorld; gate: EntityId; cellar: EntityId; dwarves: EntityId[]; to: (id: EntityId, x: number, y: number, z: number) => void } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  w.digRoom(24, 20, HALL_Z, 8, 7);
  w.digRoom(20, 23, HALL_Z, 4, 1);
  w.digRoom(32, 23, HALL_Z, 4, 1);
  w.digRoom(35, 21, CELLAR_Z, 6, 5);
  const stair = (x: number, y: number, low: number, high: number): void => {
    w.carve(w.index(x, y, high), high === Z ? TileKind.StairsDown : TileKind.StairsUpDown);
    for (let z = low + 1; z < high; z += 1) w.carve(w.index(x, y, z), TileKind.StairsUpDown);
    w.carve(w.index(x, y, low), TileKind.StairsUp);
  };
  stair(20, 23, HALL_Z, Z);
  stair(35, 23, CELLAR_Z, HALL_Z);
  if (wayOut) stair(40, 23, CELLAR_Z, Z);
  for (const z of [HALL_Z, CELLAR_Z]) for (let y = 19; y <= 27; y += 1) for (let x = 19; x <= 42; x += 1) w.discover(w.index(x, y, z));
  w.build('hearth', w.index(28, 23, HALL_Z), 'granite');
  const [gate, cellar] = [22, 33].map((x) => w.build('door', w.index(x, 23, HALL_Z), 'oak')) as [EntityId, EntityId];
  for (const door of [gate, cellar]) expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
  w.step(1);
  const dwarves = w.game.world.entities.with(C.Labors).slice();
  const to = (id: EntityId, x: number, y: number, z: number): void => { expect(w.game.movement.teleport(id, w.index(x, y, z))).toBe(true); };
  dwarves.forEach((id, k) => {
    w.game.world.entities.remove(id, C.Brain);
    to(id, 25 + (k % 6), 21, HALL_Z);
  });
  w.step(1);
  expect(w.reachable(w.index(38, 23, CELLAR_Z), w.index(20, 20, Z)), 'the cellar and the hillside are joined while both doors stand open').toBe(true);
  return { w, gate, cellar, dwarves, to };
}

const locked = (w: TestWorld, door: EntityId): boolean => w.readers.of<BuildingsReader>('14').mechanismState(door) === 'locked';
const alarm = (w: TestWorld): void => { expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true); };

describe('a door that locks on the alert waits only for those whose way home it is', () => {
  it('the front gate locks while soldiers stand in the cellar, and the cellar\'s door waits for them', () => {
    const { w, gate, cellar, dwarves, to } = hall('gate-cellar');
    to(dwarves[0] as EntityId, 38, 23, CELLAR_Z);
    alarm(w);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS + 30);
    expect(locked(w, gate), 'nobody is outside the front gate').toBe(true);
    expect(locked(w, cellar), 'the cellar\'s door waits for the one in the cellar').toBe(false);
    w.step(ALERT_LOCK_GRACE_TICKS);
    expect(locked(w, cellar)).toBe(true);
  });

  it('the front gate still waits for a dwarf on the hillside, and the cellar\'s door does not', () => {
    const { w, gate, cellar, dwarves, to } = hall('gate-hillside');
    to(dwarves[0] as EntityId, 24, 18, Z);
    alarm(w);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS * 5);
    expect(locked(w, gate)).toBe(false);
    expect(locked(w, cellar)).toBe(true);
    w.step(ALERT_LOCK_GRACE_TICKS);
    expect(locked(w, gate)).toBe(true);
  });

  it('both wait for one in a cellar that has an open way out: he may come home by either', () => {
    const { w, gate, cellar, dwarves, to } = hall('gate-way-out', true);
    to(dwarves[0] as EntityId, 38, 23, CELLAR_Z);
    alarm(w);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS * 5);
    expect(locked(w, gate)).toBe(false);
    expect(locked(w, cellar)).toBe(false);
  });
});
