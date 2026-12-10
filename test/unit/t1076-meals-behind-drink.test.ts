import { describe, expect, it } from 'vitest';
import { drinkStock, DRINK_PER_PLANT, lavishStock, stillsWantPlants, surfaceCrops } from '../scenarios/three_years_economy';

describe('T-1076 the three-year script leaves the stills their plants', () => {
  it('51 dwarves with 277 drinks and 94 brewable plants: the stills want the plants', () => {
    // `three-years-p4-1` at shift 0, day 304: the stills wanted (825 - 277) / 5 = 110 plants.
    expect(drinkStock(51)).toBe(825);
    expect(Math.ceil((825 - 277) / DRINK_PER_PLANT)).toBe(110);
    expect(stillsWantPlants(51, 277, 94)).toBe(true);
    expect(stillsWantPlants(51, 277, 110)).toBe(false);
    expect(stillsWantPlants(51, 213, 331)).toBe(false);
    expect(stillsWantPlants(51, 825, 0)).toBe(false);
  });

  it('the kitchens keep 14 days of meals while the stills want the plants, 42 otherwise', () => {
    expect(lavishStock(51, true)).toBe(Math.ceil(51 * 0.48 * 14));
    expect(lavishStock(51, false)).toBe(999);
    expect(lavishStock(20, false)).toBe(Math.ceil(20 * 0.48 * 42));
    for (let population = 1; population <= 120; population += 1) {
      for (const short of [true, false]) {
        expect(lavishStock(population, short)).toBeGreaterThanOrEqual(120);
        expect(lavishStock(population, short)).toBeLessThanOrEqual(999);
      }
      expect(lavishStock(population, true)).toBeLessThanOrEqual(lavishStock(population, false));
    }
  });

  it('a surface plot tries the brew crops first while the stills want the plants', () => {
    const brewable = (sp: string): boolean => sp === 'barley' || sp === 'strawberry';
    const spring = ['turnip', 'strawberry', 'barley', 'cabbage'];
    expect(surfaceCrops(spring, brewable, false)).toEqual(spring);
    expect(surfaceCrops(spring, brewable, true)).toEqual(['strawberry', 'barley', 'turnip', 'cabbage']);
    expect(surfaceCrops(['turnip', 'cabbage', 'pumpkin'], brewable, true)).toEqual(['turnip', 'cabbage', 'pumpkin']);
  });
});
