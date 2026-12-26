import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { DwarvesReader } from '@systems/dwarves';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, Z } from '../scenarios/three_years_fortress';

/**
 * T-NEW (defence-shut-out-at-alert): a `hearth` alert raised on the tick 14 looks at its doors (every
 * 10 ticks) locked every `lock_on_alert` door at once, before its `AlertChanged` was handled and its
 * grace begun: 14's tick comes before the tick's events, and a door with no grace yet was taken for one
 * whose lock waits only on its doorway. The dwarves outdoors were shut out with the alert a day ahead of
 * the raid: on `defence-year-6` at cadence 25 (T-1203) every alert fell on that tick, the gate locked on
 * five dwarves hauling, planting and chopping on the surface, and the raid cut them down as they fled
 * to the map's edges. The doors now wait their grace (19 § Hearth alert retreat) whatever the tick.
 */
const sx = 46;
const sy = 46;

/** The script's gatehouse (a stair from the surface to the halls, walled, a door north and south), a hearth hall below, a dwarf out south. */
function gate(seed: string): { w: TestWorld; outside: number } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 6, sy - 2, HALL_Z, 5, 5);
  w.digRoom(sx - 1, sy, HALL_Z, 1, 1);
  for (let y = sy - 4; y <= sy + 4; y += 1) for (let x = sx - 8; x <= sx + 2; x += 1) w.discover(w.index(x, y, HALL_Z));
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const south = w.build('door', w.index(sx, sy + 1, Z));
  const north = w.build('door', w.index(sx, sy - 1, Z));
  for (const id of [south, north]) expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'lock_on_alert' }).ok).toBe(true);
  w.build('hearth', w.index(sx - 4, sy, HALL_Z), 'granite');
  const outside = w.spawnDwarf({ at: w.index(sx, sy + 12, Z) });
  w.step(1);
  return { w, outside };
}

describe('T-NEW a hearth alert raised on the doors\' tick waits its grace', () => {
  it('leaves the gate open to a dwarf outside on every tick of the door cadence', () => {
    const { w } = gate('alert-door-grace-phases');
    const doorTile = w.index(sx, sy + 1, Z);
    for (let phase = 0; phase < 10; phase += 1) {
      expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
      w.step(2);
      expect(w.readers.pathing.passable(doorTile, 'walker', { faction: 'fortress' }), `the gate stands open at tick ${w.tick} (phase ${phase})`).toBe(true);
      expect(w.readers.of<DwarvesReader>('10').unsheltered(), `the dwarf outside has a shelter at tick ${w.tick}`).toEqual([]);
      expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' }).ok).toBe(true);
      w.step(1);
    }
  });

  it('lets a dwarf outdoors at the alert walk in before the gate locks behind it', () => {
    const { w, outside } = gate('alert-door-grace-walk');
    // The alert falls on 14's tick (cadence 10, phase 9).
    while (w.tick % 10 !== 9) w.step(1);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    const doorTile = w.index(sx, sy + 1, Z);
    let lockedAt = -1;
    for (let t = 0; t < 600; t += 1) {
      w.step(1);
      if (lockedAt < 0 && !w.readers.pathing.passable(doorTile, 'walker', { faction: 'fortress' })) lockedAt = w.tick;
      if (lockedAt >= 0 && w.tick - lockedAt > 20) break;
    }
    const pos = w.game.world.entities.get(outside, C.Position);
    expect(lockedAt, 'the gate locks once the dwarf is in').toBeGreaterThan(0);
    expect(pos?.z, 'the dwarf is below, behind the gate').toBeLessThan(Z);
    expect(w.game.world.entities.get(outside, C.Brain)?.behavior).toBe('retreat');
  });

  it('waits it in a save made in the pause the alert was raised in, too (review of daily life)', () => {
    const { w } = gate('alert-door-grace-save');
    const doorTile = w.index(sx, sy + 1, Z);
    while (w.tick % 10 !== 9) w.step(1);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    const loaded = roundTrip(w.game).game;
    loaded.step(2);
    w.step(2);
    expect(loaded.world.readers.pathing.passable(doorTile, 'walker', { faction: 'fortress' })).toBe(true);
    expect(loaded.hash()).toBe(w.game.hash());
  });
});
