/**
 * T-1404: a fine meal relieves joy by `FINE_MEAL_JOY` (10 § Needs, joy row): a meal of fine
 * quality or better, or a fine meal, a lavish meal or a feast's serving of any quality. An easy meal
 * of common quality is no fine meal.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { FINE_MEAL_JOY } from '@systems/dwarves/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** How far joy falls in the tick the dwarf eats a `type` of `quality` (0 poor … 5 masterwork). */
function joyReliefOfMeal(type: string, quality: number): number {
  const w = new TestWorld({ seed: `t1404-${type}-${quality}`, world: 'flat-test', embark: 'none' });
  const id = w.spawnDwarf({ at: w.index(12, 12, Z) });
  w.spawnItem(type, 'dimcap', w.index(13, 12, Z), 1, quality);
  w.setNeed(id, 'hunger', 65);
  w.setNeed(id, 'joy', 50);
  for (let tick = 0; tick < 300; tick += 1) {
    const before = w.game.world.entities.get(id, C.Needs)!.joy;
    w.step(1);
    if (w.events('MealEaten').length > 0) return before - w.game.world.entities.get(id, C.Needs)!.joy;
  }
  throw new Error('no meal eaten');
}

describe('T-1404: a fine meal relieves joy', () => {
  it('an easy meal of common quality relieves none', () => {
    expect(joyReliefOfMeal('easy_meal', 1)).toBeLessThan(1);
  });

  it('an easy meal of fine quality relieves FINE_MEAL_JOY', () => {
    expect(FINE_MEAL_JOY).toBe(20);
    expect(joyReliefOfMeal('easy_meal', 2)).toBeCloseTo(FINE_MEAL_JOY, 0);
  });

  it('a fine meal, a lavish meal and a feast\'s serving of common quality relieve FINE_MEAL_JOY', () => {
    for (const type of ['fine_meal', 'lavish_meal', 'feast']) expect(joyReliefOfMeal(type, 1), type).toBeCloseTo(FINE_MEAL_JOY, 0);
  });
});
