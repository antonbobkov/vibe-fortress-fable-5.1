/**
 * T-881: a conscious patient whose hunger or thirst is critical eats or drinks for itself and rests
 * again (10 § Behavior selection, step 3): care jobs (`feed_patient`, `water_patient`) need another
 * dwarf with the hauling labor, so a lone patient, or one in a fortress whose haulers are all patients,
 * rested through its hunger to starvation. Its activity says where it rests: "Resting in hospital"
 * only on its bed in a hospital.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { awaitsBandage } from '@systems/health/wounds';
import { TestWorld } from '../../scenarios/test-world';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** A lone dwarf at (20, 20) with a broken bone and no splint in the fortress: a patient until it heals. */
function lonePatient(seed: string, setup: (w: TestWorld) => void = () => {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  setup(w);
  const hurt = w.spawnDwarf({ at: w.index(20, 20, Z) });
  for (const need of NEEDS) w.setNeed(hurt, need, 0);
  w.game.world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: 'torso', damageType: 'fracture', amount: 5 });
  w.until(() => w.game.world.entities.get(hurt, C.Brain)?.behavior === 'patient', 20);
  expect(w.game.world.entities.get(hurt, C.Patient)).toBeDefined();
  const brain = () => w.game.world.entities.get(hurt, C.Brain)!;
  const eaten = () => w.events('MealEaten').filter((e) => e['id'] === hurt).length;
  return { w, hurt, brain, eaten };
}

describe('T-881 a patient nobody feeds serves its own critical hunger and thirst', () => {
  it('a lone patient with no bed eats food in reach at a critical hunger, then rests where it lies again', () => {
    const { w, hurt, brain, eaten } = lonePatient('t881-lone-hunger');
    expect(w.game.world.entities.get(hurt, C.Patient)?.bedId).toBe(0);
    expect(brain()).toMatchObject({ behavior: 'patient', activity: 'Resting where it lies' });
    w.spawnItem('easy_meal', 'dimcap', w.index(26, 20, Z));
    w.setNeed(hurt, 'hunger', 99);
    w.step(1);
    expect(brain()).toMatchObject({ behavior: 'need', activity: 'hunger' });
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    w.until(() => eaten() === 1, 600);
    expect(w.game.world.entities.get(hurt, C.Needs)!.hunger).toBeLessThan(85);
    w.until(() => brain().behavior === 'patient', 50);
    expect(brain().activity).toBe('Resting where it lies');
    expect(w.game.world.entities.get(hurt, C.Patient)).toBeDefined();
  });

  it('drinks at a critical thirst', () => {
    const { w, hurt, brain } = lonePatient('t881-lone-thirst');
    w.spawnItem('drink', 'ale', w.index(14, 20, Z));
    w.setNeed(hurt, 'thirst', 99);
    w.until(() => w.events('DrankAlcohol').some((e) => e['id'] === hurt), 600);
    expect(w.game.world.entities.get(hurt, C.Needs)!.thirst).toBeLessThan(85);
    w.until(() => brain().behavior === 'patient', 50);
  });

  it('looks again each hour: food that comes after the need turned critical is found', () => {
    const { w, hurt, brain, eaten } = lonePatient('t881-hourly');
    w.setNeed(hurt, 'hunger', 99);
    w.step(10);
    expect(brain().behavior).toBe('patient');
    w.spawnItem('easy_meal', 'dimcap', w.index(24, 20, Z));
    w.until(() => eaten() === 1, 300);
  });

  it('below the critical mark it stays in its rest, for the care jobs to feed it', () => {
    const { w, hurt, brain, eaten } = lonePatient('t881-want');
    w.spawnItem('easy_meal', 'dimcap', w.index(22, 20, Z));
    w.setNeed(hurt, 'hunger', 70);
    w.step(200);
    expect(brain().behavior).toBe('patient');
    expect(eaten()).toBe(0);
  });

  it('stays where it lies while 17 holds it there for a bandage', () => {
    const w = new TestWorld({ seed: 't881-bandage', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const hurt = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const medic = w.spawnDwarf({ at: w.index(60, 60, Z) });
    for (const id of [hurt, medic]) for (const need of NEEDS) w.setNeed(id, need, 0);
    w.setLabor(hurt, 'medicine', false);
    w.setLabor(medic, 'medicine', true);
    w.spawnItem('cloth', 'flax_cloth', w.index(62, 60, Z));
    w.spawnItem('easy_meal', 'dimcap', w.index(22, 20, Z));
    w.game.world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: 'torso', damageType: 'edge', amount: 15 });
    w.step(2);
    w.setNeed(hurt, 'hunger', 99);
    let held = 0;
    for (let t = 0; t < 40; t += 1) {
      w.step(1);
      if (!awaitsBandage(w.readers, hurt, w.game.world.calendar.tick)) continue;
      held += 1;
      expect(w.game.world.entities.get(hurt, C.Brain)).toMatchObject({ behavior: 'patient', activity: 'Resting where it lies' });
    }
    expect(held).toBeGreaterThan(0);
  });
});

describe('T-881 a patient\'s activity says where it rests', () => {
  it('a bed outside a hospital: "Going to a bed", then "Resting in bed"', () => {
    const { w, hurt, brain } = lonePatient('t881-bed', (tw) => { tw.build('bed', tw.index(26, 20, Z), 'oak'); });
    expect(w.game.world.entities.get(hurt, C.Patient)?.bedId).not.toBe(0);
    w.dwarves.interruptFlags.add(hurt);
    w.step(1);
    expect(brain()).toMatchObject({ behavior: 'patient', activity: 'Going to a bed' });
    w.until(() => brain().activity === 'Resting in bed', 200);
    expect(w.game.movement.tileOf(hurt)).toBe(w.index(26, 20, Z));
  });

  it('a hospital bed: "Going to the hospital", then "Resting in hospital", and back there after a meal', () => {
    const { w, hurt, brain, eaten } = lonePatient('t881-hospital', (tw) => {
      tw.build('bed', tw.index(26, 20, Z), 'oak');
      tw.build('chest', tw.index(27, 20, Z), 'oak');
      tw.zone('hospital', [tw.index(26, 20, Z), tw.index(27, 20, Z)]);
    });
    expect(w.game.world.entities.get(hurt, C.Patient)?.hospitalZoneId).not.toBe(0);
    w.dwarves.interruptFlags.add(hurt);
    w.step(1);
    expect(brain()).toMatchObject({ behavior: 'patient', activity: 'Going to the hospital' });
    w.until(() => brain().activity === 'Resting in hospital', 200);
    w.spawnItem('easy_meal', 'dimcap', w.index(20, 20, Z));
    w.setNeed(hurt, 'hunger', 99);
    w.until(() => eaten() === 1, 600);
    w.until(() => brain().activity === 'Resting in hospital', 300);
    expect(w.game.movement.tileOf(hurt)).toBe(w.index(26, 20, Z));
  });
});
