/**
 * `17` § Permanent injuries: a dwarf who has lost both legs is bedridden: he stays a patient for good, is carried to a bed
 * and is fed there. He was discharged once his wounds had closed, could not take a step to the stores, and starved beside them.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { TestWorld } from '../../scenarios/test-world';

/** One without legs at (20, 40), his wounds long closed; a hospital bed, meals and drink at (40, 40), and two more dwarves. */
function hall(seed: string): { w: TestWorld; legless: EntityId; bed: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const bed = w.index(40, 40, Z);
  w.build('bed', bed, 'oak');
  w.build('chest', w.index(41, 40, Z), 'oak');
  w.zone('hospital', [bed, w.index(41, 40, Z)]);
  w.spawnItem('easy_meal', 'turnip', w.index(38, 42, Z), 60);
  w.spawnItem('drink', 'ale', w.index(38, 43, Z), 90);
  const legless = w.spawnDwarf({ at: w.index(20, 40, Z) });
  w.game.world.entities.get(legless, C.Body)!.permanent.push('lost_left_leg', 'lost_right_leg');
  for (let k = 0; k < 2; k += 1) w.spawnDwarf({ at: w.index(38, 38 + k, Z) });
  return { w, legless, bed };
}

describe('a dwarf who has lost both legs', () => {
  it('is carried to a bed and fed there', () => {
    const { w, legless, bed } = hall('t-bedridden');
    const needs = (): { hunger: number; thirst: number } => w.game.world.entities.get(legless, C.Needs)!;
    let worst = 0;
    for (let t = 0; t < 14 * TICKS_PER_DAY; t += 100) {
      w.step(100);
      expect(w.game.world.entities.alive(legless)).toBe(true);
      worst = Math.max(worst, needs().hunger, needs().thirst);
    }
    expect(worst).toBeLessThan(90);
    expect(w.movement.tileOf(legless)).toBe(bed);
    expect(w.game.world.entities.has(legless, C.Patient)).toBe(true);
    expect(w.readers.of<DwarvesReader>('10').activityText(legless)).toBe('Resting in hospital');
  });

  it('gives up a flight he cannot run once nothing is after him', () => {
    const { w, legless, bed } = hall('t-bedridden-flees');
    const { entities } = w.game.world;
    entities.add(legless, C.Brain, { ...entities.get(legless, C.Brain)!, behavior: 'flee', activity: 'Fleeing', targetTile: w.index(10, 40, Z) });
    w.step(TICKS_PER_DAY);
    expect(entities.get(legless, C.Brain)!.behavior).toBe('patient');
    expect(w.movement.tileOf(legless)).toBe(bed);
  });

  it('is carried on the same after a load', () => {
    const { w, legless, bed } = hall('t-bedridden-load');
    const start = w.movement.tileOf(legless);
    w.until(() => w.movement.tileOf(legless) !== start, 2 * TICKS_PER_DAY);
    expect(w.readers.of<DwarvesReader>('10').activityText(legless)).toBe('Carried to the hospital');
    const { game } = roundTrip(w.game);
    game.step(600);
    w.step(600);
    expect(game.hash()).toBe(w.game.hash());
    expect(w.movement.tileOf(legless)).toBe(bed);
  });
});
