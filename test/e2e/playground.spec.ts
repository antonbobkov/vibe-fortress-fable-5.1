/**
 * E2E `playground` (`02-systems/24-ui-and-input.md` § Playground): the main menu's Playground
 * opens its menu of sites and starts one, paused, with its status line and `[≡] more`; `?playground=rock` starts
 * one at launch in graphics mode, and the save key says a playground is not saved.
 */

import { expect, test } from '@playwright/test';
import { focusMenu, screenOf, textOf } from './helpers';

test('playground', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const ready = (): Promise<unknown> => page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);

  // From the main menu: Playground, then Meadow and hills.
  await page.goto('/');
  await ready();
  await expect.poll(() => screenOf(page)).toBe('main_menu');
  expect(await textOf(page)).toContain('[p] Playground');
  await focusMenu(page);
  await page.keyboard.press('p');
  await expect.poll(() => screenOf(page)).toBe('playground');
  expect(await textOf(page)).toContain('Inside the rock');
  await page.keyboard.press('m');
  await expect.poll(() => screenOf(page), { timeout: 30_000 }).toBe('fortress');
  // At 80 columns the line gives way to `[≡] more`: its title goes first (24 § Playground).
  await expect.poll(() => textOf(page)).toContain('[Shift+F3] +1 h');
  await expect.poll(() => textOf(page)).toContain('[≡] more');

  // From the page's address, in graphics mode: the rock; F5 saves nothing.
  await page.goto('/?playground=rock&display=graphics');
  await ready();
  await expect.poll(() => screenOf(page), { timeout: 30_000 }).toBe('fortress');
  await page.keyboard.press('F5');
  await expect.poll(() => textOf(page)).toContain('A playground is not saved.');
  expect(errors).toEqual([]);
});
