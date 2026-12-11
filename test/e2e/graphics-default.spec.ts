/**
 * D-257 `graphics-default`: graphics is the default display (23 § Graphical mode › The mode).
 * `?display=settings` starts a test build as a release build starts: a fresh profile's first screen
 * is drawn in graphics mode; a stored glyph choice starts in glyphs; and with graphics mode's code
 * refused the launch draws glyphs with no page error.
 */

import { expect, test, type Page } from '@playwright/test';
import { call, watchErrors } from './graphics-helpers';

async function openMenu(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => call<string>(page, 'return h.screen();')).toBe('main_menu');
}

test('D-257 a fresh profile starts in graphics, a stored glyph choice is kept', async ({ page }) => {
  const errors = watchErrors(page);
  await openMenu(page, '/?display=settings');
  // The hook is installed after the first frame: the first screen is already graphics.
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  await page.screenshot({ path: await call<string>(page, "return h.screenshotName('graphics-default-first');") });

  // The player chooses glyphs: the choice is stored and the next launch keeps it. (The click, for
  // focus, is in a corner clear of the menu's entries.)
  await page.locator('canvas#screen').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('F6');
  await expect.poll(() => call<string>(page, 'return h.display();')).toBe('glyphs');
  await call(page, 'await h.settled();');
  await openMenu(page, '/?display=settings');
  expect(await call<string>(page, 'return h.display();')).toBe('glyphs');

  // And graphics again, stored too.
  await page.locator('canvas#screen').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('F6');
  await expect.poll(() => call<string>(page, 'return h.display();')).toBe('graphics');
  await call(page, 'await h.settled();');
  await openMenu(page, '/?display=settings');
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  expect(errors).toEqual([]);
});

test('D-257 graphics that cannot load leave a fresh profile in glyphs, with no error', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Graphics mode's code is a module of its own (01-architecture/graphical-mode.md § Loading).
  await page.route(/graphics-kit/, (route) => route.abort());
  await openMenu(page, '/?display=settings');
  expect(await call<string>(page, 'return h.display();')).toBe('glyphs');
  expect((await call<string[]>(page, 'return h.text();')).join('\n')).toContain('New world');
  expect(errors).toEqual([]);
});
