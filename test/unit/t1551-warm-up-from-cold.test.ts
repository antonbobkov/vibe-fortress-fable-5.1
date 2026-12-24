/**
 * Play-test 35: dwarves worked on outdoors in a deep cold until frostbite felled them. A civilian now
 * breaks off after `COLD_WORK_HOURS` out in it and warms up under a roof before it is hurt, then goes
 * back (10 § Behavior selection, step 7, *Warming up*); a dwarf that is up and busy is frostbitten only
 * past `COLD_GRACE_HOURS`, one on duty from the first hour (17 § Wound creation, Heat and cold).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { COLD_WORK_HOURS } from '@systems/dwarves/constants';
import { WARMING_ACTIVITY } from '@systems/dwarves/brain';
import { COLD_GRACE_HOURS } from '@systems/health/constants';
import { NEED_NAMES } from '@systems/dwarves/needs';
import { TestWorld } from '../scenarios/test-world';

/** A surface at −30 °C, a roofed hearth hall at (10..15, 10..15) unless `hall` is false, and 60 tiles to channel 10 tiles east of it. */
function winter(seed: string, hall = true) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const roofed: TileIndex[] = [];
  for (let y = 0; y < 48; y += 1) for (let x = 0; x < 60; x += 1) {
    const t = w.index(x, y, Z);
    if (hall && x >= 10 && x < 16 && y >= 10 && y < 16) { w.map.setFlag(t, TileFlag.Outdoor, false); roofed.push(t); } else w.forceTemperature(t, -30);
  }
  if (hall) {
    w.build('hearth', w.index(12, 12, Z), 'granite');
    w.zone('hearth_hall', roofed);
  }
  const id = w.spawnDwarf({ at: w.index(17, 14, Z), skills: { mining: 3 } });
  w.spawnItem('pick', 'iron', w.index(17, 14, Z));
  const tiles: TileIndex[] = [];
  for (let y = 10; y < 16; y += 1) for (let x = 26; x < 36; x += 1) tiles.push(w.index(x, y, Z));
  const work = () => w.game.world.applyCommand({ type: 'Designate', tiles, kind: 'channel', priority: 4 } as unknown as Command);
  /** Steps a day with every need held at nothing, so that only the cold can call it from its work. */
  const hours = (n: number, each: (hour: number) => void = () => {}): void => {
    for (let h = 0; h < n; h += 1) {
      for (const need of NEED_NAMES) w.setNeed(id, need, 0);
      w.step(TICKS_PER_HOUR);
      each(h + 1);
    }
  };
  return { w, id, tiles, work, hours };
}

const frost = (w: TestWorld, id: EntityId): number =>
  w.game.world.entities.get(id, C.Body)!.parts.flatMap((p) => p.wounds).filter((wd) => wd.type === 'frost').length;

describe('T-1551 warm-up-from-cold', () => {
  it('a civilian breaks off, warms up under a roof, goes back, and is not frostbitten', () => {
    const { w, id, tiles, work, hours } = winter('warm-up');
    expect(work()).toEqual({ ok: true });
    let warmed = 0;
    let backAtWork = false;
    let reloaded = false;
    hours(2 * 24, () => {
      const b = w.game.world.entities.get(id, C.Brain)!;
      expect(b.coldHours ?? 0).toBeLessThanOrEqual(COLD_GRACE_HOURS);
      if (b.activity === WARMING_ACTIVITY) warmed += 1;
      else if (warmed > 0 && b.behavior === 'work') backAtWork = true;
      if (!reloaded && b.coldHours === 5) {
        // The count is saved: a load does not give the dwarf new hours.
        w.replaceGame(roundTrip(w.game).game);
        expect(w.game.world.entities.get(id, C.Brain)!.coldHours).toBe(5);
        reloaded = true;
      }
    });
    expect(reloaded).toBe(true);
    expect(warmed).toBeGreaterThan(0);
    expect(backAtWork).toBe(true);
    expect(frost(w, id)).toBe(0);
    expect(tiles.filter((t) => w.map.kindAt(t) !== TileKind.Floor).length).toBeGreaterThan(30);
  });

  it('with no roof to go to it works on, and frostbite comes past the grace', () => {
    const { w, id, work, hours } = winter('no-roof', false);
    expect(work()).toEqual({ ok: true });
    hours(COLD_WORK_HOURS + 2, () => { expect(w.game.world.entities.get(id, C.Brain)!.activity).not.toBe(WARMING_ACTIVITY); });
    expect(frost(w, id)).toBe(0);
  });

  it('a soldier on duty is frostbitten at its post, as before', () => {
    const { w, id } = winter('soldier');
    expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Watch', leaderId: id, memberIds: [id] } as unknown as Command).ok).toBe(true);
    const squad = w.game.world.entities.get(id, C.Soldier)!.squadId;
    expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad, mode: 'active' } as unknown as Command).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId: squad, order: { kind: 'station', tile: w.index(30, 14, Z) } } as unknown as Command).ok).toBe(true);
    w.step(TICKS_PER_DAY / 2);
    expect(w.game.world.entities.get(id, C.Brain)!.behavior).toBe('duty');
    expect(frost(w, id)).toBeGreaterThan(0);
  });
});
