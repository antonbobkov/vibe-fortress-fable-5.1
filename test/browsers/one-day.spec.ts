/**
 * One old save for a day in all three engines, to the same hash every 50 ticks: the guard of every merge that the game
 * stays the same in Firefox and Safari. `same-game.spec.ts` does it with every save and for longer.
 */

import { expect, test } from '@playwright/test';
import { DAY, EVERY, hashes, importSave, inAll, NEVER, open, parted, SAVES } from './engines';

/** It parted at tick 400 while moods were made with the engines' own power function (`core/power.ts`). */
const SAVE = '2026-12-29-siege-and-caravan';

test('an old save plays a day alike in Chromium, Firefox and WebKit', async () => {
  test.setTimeout(240_000);
  const runs = await inAll(async (browser) => {
    const { page, errors } = await open(browser, '?display=glyphs');
    await importSave(page, `${SAVES}${SAVE}.deepholm`);
    const out = await hashes(page, DAY, EVERY);
    expect(errors).toEqual([]);
    return out;
  });
  expect(runs.chromium).toHaveLength(DAY / EVERY + 1);
  expect(parted(runs)).toEqual(NEVER);
});
