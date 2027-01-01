/** The built page in Firefox and in WebKit, Safari's engine: the menu, a new world, a hall in graphics, and a raid's trial fights on threads of their own. */

import { expect, test } from '@playwright/test';
import { type Hook, screenOf, textOf } from './helpers';
import { records, trials } from './trial-fights';

const SITE = 'http://127.0.0.1:5175/';

test('the menu comes up, the game starts and the trial fights have their threads', async ({ page, browserName }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${SITE}?display=graphics`);
  await page.waitForSelector('canvas#front');
  await page.keyboard.press('n');
  await page.waitForFunction(() => (window as unknown as { __deepholm?: Hook }).__deepholm?.screen() === 'world_gen');
  await page.keyboard.press('g');
  await expect.poll(() => textOf(page), { timeout: 30_000 }).toContain('Stage: fauna');

  await page.goto(`${SITE}?start=flat-test&display=graphics`);
  await page.waitForFunction(() => window.__deepholm !== undefined);
  expect(await screenOf(page)).toBe('fortress');
  await page.screenshot({ path: `reports/screenshots/${browserName}-hall.png` });

  await page.goto('/?start=flat-test&display=glyphs');
  const { cave } = await records(page, ['cave']);
  // Left while the game's code is still on its way, the page asks whether the site is there (`app/parts.ts`), and WebKit
  // calls that question, cut short, an error of the page.
  await page.waitForFunction(() => window.__deepholm !== undefined);
  if (cave === undefined) throw new Error('no record');
  await page.goto(`${SITE}?start=flat-test&display=glyphs`);
  const run = await trials(page, cave, 2);
  expect(run.threaded).toBe(true);
  expect(run.digests).toHaveLength(2);
  expect(errors).toEqual([]);
});
