/** 21 § The traveller snowed in, *In the counts*: a guest who eats at the table is in every count of days of food and drink, till spring. */
import { describe, expect, it } from 'vitest';
import type { ImmigrationReader } from '@systems/immigration';
import { guestTakes } from '@systems/immigration/reader';
import { foodLasts } from '@ui/announcements';
import { drinkWords, lowStocks } from '@ui/drink-low';
import { foodNeed } from '@ui/messages';
import { Strings } from '@ui/strings';
import { answer, hall, seedOf, travellerOf, wait } from './snowed-in-hall';

const { registry } = hall('guest-registry').w.game;
const SEED = seedOf(registry, (who) => who.flaw === undefined);

describe('a guest in the counts of food and drink', () => {
  it('shortens the days, and is named with the dwarves', () => {
    const h = hall(SEED, { meals: 12, drinks: 5 });
    const { w } = h;
    const env = { readers: w.readers, registry, strings: new Strings(registry) };
    wait(h, () => travellerOf(w) !== null, 15);
    // Three dwarves: 12 meals are 16 days, 5 drinks five days, a season is 21 meals.
    expect(foodLasts(w.readers)).toBeCloseTo(16);
    expect(foodNeed(env)).toBe(21);
    expect(lowStocks(w.readers).drink).toBeNull();
    answer(w, 'yes');
    w.step(2);
    const { days } = w.readers.of<ImmigrationReader>('21').traveller()!;
    expect(guestTakes(w.readers, 'meals', 5)).toBe(5);
    expect(guestTakes(w.readers, 'meals', 1000)).toBe(days);
    expect(foodNeed(env)).toBe(21 + days);
    // A meal a day for the guest and three quarters of one for the three.
    expect(foodLasts(w.readers)).toBeCloseTo(12 / 1.75);
    const low = lowStocks(w.readers).drink;
    expect(low).not.toBeNull();
    expect(drinkWords(env, low!).text).toContain('Drink is running low: 5 left, about 3 days for 3 dwarves and a guest.');
  });
});
