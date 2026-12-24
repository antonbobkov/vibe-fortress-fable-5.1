/**
 * T-892: a door that stood `locked`, set to `lock_on_alert` under a `hearth` alert, keeps its lock as
 * the alert's (19 § Hearth alert retreat). Before, `SetDoorMode` started the door's grace again, so a
 * second line locked outright on a siege and set back to lock on the alert stood open for the grace
 * with the raid at its doors (`three-years-p4-5` at peril 4, 19 dead).
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { ALERT_LOCK_GRACE_TICKS, ALERT_OUTSIDE_CLEAR_TICKS } from '@systems/defense/constants';
import type { BuildingsReader } from '@systems/buildings';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function apply(w: TestWorld, cmd: Record<string, unknown>): boolean {
  return (w.game.world.applyCommand(cmd as never) as { ok: boolean }).ok;
}

/** A door in a one-tile gap of a wall line across the map at y = 20, the hearth to the south, a civilian standing outside to the north. */
function doorWorld(seed: string): { w: TestWorld; door: EntityId; t: TileIndex; outside: TileIndex; inside: TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 0; x < w.map.w; x += 1) if (x !== 40) w.game.world.services.terrain.setKind(w.index(x, 20, Z), TileKind.Wall, granite);
  const t = w.index(40, 20, Z);
  const door = w.build('door', t, 'oak');
  w.build('hearth', w.index(40, 28, Z), 'granite');
  const outside = w.index(40, 15, Z);
  const dwarf = w.spawnDwarf({ at: outside });
  w.game.world.entities.remove(dwarf, C.Brain);
  w.step(1);
  return { w, door, t, outside, inside: w.index(40, 25, Z) };
}

describe('T-892 a locked door set to lock on the alert under a hearth alert keeps its lock', () => {
  it('stays shut through the grace with a civilian outside, and opens when the alert returns to calm', () => {
    const { w, door, outside, inside } = doorWorld('t892-keeps');
    const b = w.readers.of<BuildingsReader>('14');
    expect(apply(w, { type: 'SetAlert', level: 'hearth' })).toBe(true);
    expect(apply(w, { type: 'SetDoorMode', buildingId: door, mode: 'locked' })).toBe(true);
    w.step(2);
    expect(w.reachable(outside, inside)).toBe(false);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS);
    expect(apply(w, { type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' })).toBe(true);
    for (let k = 0; k < ALERT_LOCK_GRACE_TICKS + 20; k += 1) {
      w.step(1);
      if (w.reachable(outside, inside)) throw new Error(`the door opened ${k + 1} ticks after it was set to lock on the alert`);
    }
    expect(b.get(door)?.mode).toBe('lock_on_alert');
    expect(b.mechanismState(door)).toBe('locked');
    expect(apply(w, { type: 'SetAlert', level: 'calm' })).toBe(true);
    w.step(2);
    expect(w.reachable(outside, inside)).toBe(true);
  });

  it('a lock that still waits on its doorway is taken by the alert as soon as the doorway is clear', () => {
    const { w, door, t, outside, inside } = doorWorld('t892-doorway');
    const hostile = w.spawnCreature('gloam_warrior', t, 'hostile:gloam');
    w.game.world.entities.remove(hostile, C.Brain);
    expect(apply(w, { type: 'SetAlert', level: 'hearth' })).toBe(true);
    expect(apply(w, { type: 'SetDoorMode', buildingId: door, mode: 'locked' })).toBe(true);
    w.step(12);
    expect(w.reachable(outside, inside)).toBe(true);
    expect(apply(w, { type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' })).toBe(true);
    w.step(12);
    expect(w.reachable(outside, inside)).toBe(true);
    // The goblin steps out north: the door locks on 14's next tick, not at the grace's end.
    expect(w.game.movement.teleport(hostile, w.index(42, 15, Z))).toBe(true);
    w.step(12);
    expect(w.reachable(outside, inside)).toBe(false);
  });

  it('an open door set to lock on the alert under a hearth alert still waits its grace for the civilian outside', () => {
    const { w, door, outside, inside } = doorWorld('t892-open');
    expect(apply(w, { type: 'SetAlert', level: 'hearth' })).toBe(true);
    w.step(2);
    expect(apply(w, { type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' })).toBe(true);
    w.step(ALERT_OUTSIDE_CLEAR_TICKS + 15);
    expect(w.reachable(outside, inside)).toBe(true);
    w.until(() => !w.reachable(outside, inside), ALERT_LOCK_GRACE_TICKS + 20);
    expect(w.reachable(outside, inside)).toBe(false);
  });
});
