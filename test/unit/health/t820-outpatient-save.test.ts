/**
 * T-820: a save of dwarves discharged with uncleaned cuts, their cleaning waiting, loads into a world
 * that plays the day's infection rolls as the saved one does. year_one at shift 500 parted on the day
 * turn after a load, one world infecting a dwarf the other did not: the daily rolls went over the
 * wounded in the order they were wounded, which a save does not keep (it holds them by id), and the
 * health system's floor sleepers (whose wounds roll at double the chance that day), last attackers
 * and patients' hospital tiers were not saved. The rolls now go in id order, and the three are saved.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { HealthSystem } from '@systems/health';
import type { JobBoard } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';
import { expectSameWorld } from '../../same-world';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;
const LIMBS = ['torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'];

function discharged(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const world = w.game.world;
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const patient = w.spawnDwarf({ at: w.index(10, 10, Z) });
  const medic = w.spawnDwarf({ at: w.index(40, 40, Z), skills: { medicine: 20 } });
  const second = w.spawnDwarf({ at: w.index(12, 10, Z) });
  for (const l of labors) {
    w.setLabor(patient, l, false);
    w.setLabor(second, l, false);
    w.setLabor(medic, l, l === 'medicine');
  }
  // No bucket and no honey: the cuts' cleaning is made and waits for one.
  for (const id of [patient, medic, second]) for (const need of NEEDS) w.setNeed(id, need, 0);
  // The higher id is wounded first, so the order they were wounded in is not their id order.
  for (const id of [second, patient]) for (const part of LIMBS) {
    world.emit({ type: 'DamageDealt', defenderId: id, attackerId: medic, part, damageType: 'edge', amount: 5 });
  }
  w.until(() => !world.entities.has(patient, C.Patient) && !world.entities.has(second, C.Patient), 400);
  w.step(10);
  return { w, world, patient, board: world.services.jobs as JobBoard };
}

describe('T-820 dwarves discharged with uncleaned cuts save and load', () => {
  it.each(['t820-save-a', 't820-save-b'])('the loaded world plays the day turn as the played one (%s)', (seed) => {
    const a = discharged(seed);
    expect(a.board.byKey(`clean_wound:${a.patient}`), 'the cleaning is asked out of admission').toBeDefined();
    // The dwarf slept on the floor on the day before its wounds' second infection roll.
    a.w.step(2 * TICKS_PER_DAY - 100 - a.w.tick);
    a.world.emit({ type: 'Slept', id: a.patient, onFloor: true, outdoors: true, ownBed: false });
    a.w.step(1);
    const loaded = roundTrip(a.w.game).game;
    expect(loaded.hash()).toBe(a.w.hash());
    const health = (game: typeof loaded) => (game.world.scheduler.byId('17') as HealthSystem).serialize();
    expect(health(loaded)).toEqual(health(a.w.game));
    expect(health(a.w.game).floorSleepers).toContain(a.patient);
    for (let tick = 0; tick < 300; tick += 1) {
      a.w.step(1);
      loaded.step(1);
      expectSameWorld(loaded, a.w, `tick ${a.w.tick}`);
    }
  });
});
