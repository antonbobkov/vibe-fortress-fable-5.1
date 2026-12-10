import { describe, expect, it } from 'vitest';
import { drinkStock, DRINK_PER_PLANT, lavishStock } from '../scenarios/three_years_economy';

describe('T-1076 the three-year script holds its kitchens while the stills want the plants', () => {
  it('51 dwarves with 277 drinks and 94 brewable plants keep 21 days of meals, not 999', () => {
    // `three-years-p4-1` at shift 0, day 304: the stills wanted (825 - 277) / 5 = 110 plants.
    expect(drinkStock(51)).toBe(825);
    expect(Math.ceil((825 - 277) / DRINK_PER_PLANT)).toBe(110);
    expect(lavishStock(51, 277, 94)).toBe(Math.ceil(51 * 0.48 * 21));
    expect(lavishStock(51, 277, 94)).toBe(515);
  });

  it('with the plants the stills want in stock, or the drink at its order, the kitchens keep their 42 days', () => {
    expect(lavishStock(51, 277, 110)).toBe(999);
    expect(lavishStock(51, 213, 331)).toBe(999);
    expect(lavishStock(51, 825, 0)).toBe(999);
    expect(lavishStock(20, 100, 200)).toBe(Math.ceil(20 * 0.48 * 42));
  });

  it('never under the 120 meals of a small fortress, nor over what an order holds', () => {
    for (let population = 1; population <= 120; population += 1) {
      for (const [drink, plants] of [[0, 0], [0, 1000], [999, 0]] as const) {
        const meals = lavishStock(population, drink, plants);
        expect(meals).toBeGreaterThanOrEqual(120);
        expect(meals).toBeLessThanOrEqual(999);
      }
      expect(lavishStock(population, 0, 0)).toBeLessThanOrEqual(lavishStock(population, 0, 1000));
    }
  });
});
