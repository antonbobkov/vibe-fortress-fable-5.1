/**
 * T-820: an open wound is cleaned whether its dwarf is admitted or not. A badger's bites give a dwarf
 * four or five light cuts at once; they clot and the dwarf is discharged within a fraction of a day,
 * and a `clean_wound` cleans one wound a job, so the cleaning stopped after the first and the other
 * cuts were rolled for infection every day until they healed (year_one: a dwarf died of it).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { CLOT_TICKS } from '@systems/health';
import type { JobBoard } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

function bitten(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const patient = w.spawnDwarf({ at: w.index(10, 10, Z) });
  for (const l of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(patient, l, false);
  const medic = w.spawnDwarf({ at: w.index(40, 40, Z), skills: { medicine: 20 } });
  for (const l of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(medic, l, l === 'medicine');
  w.spawnItem('cloth', 'flax_cloth', w.index(41, 41, Z), 3);
  w.spawnItem('bucket', 'oak', w.index(42, 41, Z));
  for (const id of [patient, medic]) for (const need of NEEDS) w.setNeed(id, need, 0);
  for (const part of ['torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg']) {
    world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part, damageType: 'edge', amount: 5 });
  }
  w.step(2);
  const cuts = world.entities.get(patient, C.Body)!.parts.flatMap((p) => p.wounds);
  return { w, world, patient, medic, cuts, board: world.services.jobs as JobBoard };
}

describe('T-820 a discharged dwarf has every open wound cleaned', () => {
  it('five light cuts clot and discharge the dwarf; the medic still cleans all five where it is', () => {
    const a = bitten('t820-bites');
    expect(a.cuts).toHaveLength(5);
    expect(a.cuts.every((c) => c.type === 'cut' && c.severity === 'light')).toBe(true);
    expect(a.world.entities.has(a.patient, C.Patient)).toBe(true);
    a.w.until(() => !a.world.entities.has(a.patient, C.Patient), CLOT_TICKS + 100);
    // Discharged before the medic could clean more than one of them.
    expect(a.cuts.filter((c) => c.cleaned).length).toBeLessThan(5);
    const cleanings = () => a.w.events('TreatmentDone').filter((e) => e['patientId'] === a.patient && e['kind'] === 'clean_wound').length;
    a.w.until(() => a.cuts.every((c) => c.cleaned), 4000);
    expect(a.cuts.every((c) => c.cleaned)).toBe(true);
    expect(cleanings()).toBeGreaterThanOrEqual(5);
    // Not readmitted for it, and no cleaning is asked once every cut is clean.
    expect(a.world.entities.has(a.patient, C.Patient)).toBe(false);
    a.w.step(50);
    expect(a.board.byKey(`clean_wound:${a.patient}`)).toBeUndefined();
  });

  it('a discharged dwarf whose cuts are all clean gets no cleaning job', () => {
    const a = bitten('t820-clean');
    for (const c of a.cuts) c.cleaned = true;
    a.w.until(() => !a.world.entities.has(a.patient, C.Patient), CLOT_TICKS + 100);
    a.w.step(50);
    expect(a.board.byKey(`clean_wound:${a.patient}`)).toBeUndefined();
  });
});
