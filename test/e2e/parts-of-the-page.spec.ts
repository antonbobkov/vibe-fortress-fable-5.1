/**
 * T-1714: the main menu is up before the game has come (`01-architecture/architecture-overview.md` § The parts of the
 * page), on the built page, where the parts are files of their own: what is chosen meanwhile is done when it comes,
 * and a part that is gone from the site is said, with a way on that works.
 */

import { expect, test, type Page } from '@playwright/test';
import { screenOf } from './helpers';

test.use({ baseURL: 'http://127.0.0.1:5175' });

const GAME = /assets\/game-[^/]*\.js(\?.*)?$/;
const ready = (page: Page): Promise<unknown> => page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
/** The front's menu is drawn: its canvas lies over the game's. */
const menuUp = async (page: Page): Promise<void> => {
  await page.waitForSelector('canvas#front');
  await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
};

for (const display of ['graphics', 'glyphs'] as const) {
  test(`T-1714 New world, chosen before the game has come, opens when it has (${display})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let come = (): void => {};
    const held = new Promise<void>((done) => { come = done; });
    await page.route(GAME, async (route) => { await held; await route.continue(); });
    await page.goto(`/?display=${display}`);
    await menuUp(page);
    await page.keyboard.press('n');
    await page.screenshot({ path: `reports/screenshots/parts-on-the-way-${display}.png` });
    expect(await page.evaluate(() => (window as unknown as { __deepholm?: unknown }).__deepholm === undefined)).toBe(true);
    come();
    await ready(page);
    await expect.poll(() => screenOf(page)).toBe('world_gen');
    await expect(page.locator('canvas#front')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('T-1714 a line that was gone when the menu came up and is back brings the game', async ({ page }) => {
  await page.route('http://127.0.0.1:5175/**', (route) => (/index-|\.css|\.ttf|\/$/.test(route.request().url()) ? route.continue() : route.abort()));
  await page.goto('/');
  await menuUp(page);
  await page.route('http://127.0.0.1:5175/', (route) => route.abort());
  // Past the first tries: the browser has given the script up.
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => (window as unknown as { __deepholm?: unknown }).__deepholm === undefined)).toBe(true);
  await page.unrouteAll();
  await ready(page);
  await expect.poll(() => screenOf(page)).toBe('main_menu');
});

test('T-1714 a page older than the release on the site says so, and loads again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // A release has replaced every file: the old game is gone, and the page names another script.
  await page.route(GAME, (route) => route.fulfill({ status: 404, body: 'gone' }));
  await page.goto('/');
  await menuUp(page);
  await page.route('http://127.0.0.1:5175/', (route) => route.fulfill({ contentType: 'text/html', body: '<script type="module" src="./assets/index-newer.js"></script>' }));
  const asked = page.waitForResponse('http://127.0.0.1:5175/');
  await asked;
  await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
  await page.screenshot({ path: 'reports/screenshots/parts-newer-release.png' });
  await page.unroute(GAME);
  await page.unroute('http://127.0.0.1:5175/');
  await page.keyboard.press('r');
  await ready(page);
  await expect.poll(() => screenOf(page)).toBe('main_menu');
  expect(errors).toEqual([]);
});
