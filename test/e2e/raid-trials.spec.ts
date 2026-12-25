/** T-1652: the trial fights run on threads of their own in the dev server and in the built site, and without them where there are none. */

import { expect, test } from '@playwright/test';
import { records, subfolder, trials } from './trial-fights';

test('T-1652 trial fights beside the game', async ({ page }) => {
  await page.goto('/?start=flat-test');
  await page.waitForFunction(() => window.__deepholm !== undefined);
  const { cave } = await records(page, ['cave']);
  if (cave === undefined) throw new Error('no record');
  const dev = await trials(page, cave, 2);
  expect(dev.threaded).toBe(true);

  const site = await subfolder();
  try {
    const asked: string[] = [];
    page.on('request', (request) => { if (request.url().includes('fight-worker')) asked.push(request.url()); });
    await page.goto(`${site.url}?start=flat-test`);
    await page.waitForFunction(() => window.__deepholm !== undefined);
    // Its file is fetched when the first trial is asked for, not with the page.
    expect(asked).toEqual([]);
    const built = await trials(page, cave, 2);
    expect(built).toMatchObject({ threaded: true, digests: dev.digests });
    expect(asked.length).toBeGreaterThan(0);

    await page.route('**/fight-worker*', (route) => route.abort());
    await page.goto(`${site.url}?start=flat-test`);
    const alone = await trials(page, cave, 2);
    expect(alone).toMatchObject({ threaded: false, digests: dev.digests });
  } finally {
    site.close();
  }
});
