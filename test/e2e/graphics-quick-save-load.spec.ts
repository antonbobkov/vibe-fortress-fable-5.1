/**
 * T-967 `graphics-quick-save-load`: `quick-save-load` in graphics mode (23 § Graphical mode › Camera,
 * › Save, replay and determinism). `F5` then `F9` restores the world hash; the load opens on the
 * centre and the level the save was made on, at turn 0. The same steps played in glyph mode reach
 * the same hash: the graphical mode is presentation only.
 */

import { expect, test } from '@playwright/test';
import { call, isoState, openFortress, shot, watchErrors } from './graphics-helpers';

test('T-967 graphics-quick-save-load', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openFortress(page, '/?start=flat-test&embark=default&display=graphics');
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  await page.locator('canvas#screen').click();

  await call(page, 'h.step(40);');
  const saved = await call<string>(page, 'return h.hash();');
  expect(saved.length).toBe(16);
  // The view moved and turned before the save: the save keeps the centre and the level.
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('>');
  await page.keyboard.press('Control+ArrowRight');
  await expect.poll(async () => (await isoState(page)).turn).toBe(1);
  const view = await isoState(page);

  await page.keyboard.press('F5');
  await expect.poll(() => call<string | null>(page, 'await h.settled(); return h.lastSaveId();')).toMatch(/^manual-\d+$/);
  await call(page, 'h.step(60);');
  expect(await call<string>(page, 'return h.hash();')).not.toBe(saved);
  // Elsewhere before the load.
  await page.keyboard.press('<');
  await page.keyboard.press('ArrowLeft');

  await page.keyboard.press('F9');
  await expect.poll(() => call<string>(page, 'return h.screen();')).toBe('confirm');
  await page.keyboard.press('y');
  await expect.poll(() => call<string>(page, 'return h.hash();')).toBe(saved);
  expect(await call<string>(page, 'return h.screen();')).toBe('fortress');
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  const loaded = await isoState(page);
  expect(loaded.centre).toEqual(view.centre);
  expect(loaded.z).toBe(view.z);
  expect(loaded.turn).toBe(0);
  await shot(page, 'graphics-quick-save-load');

  // The same steps in glyph mode: the same world.
  await openFortress(page, '/?start=flat-test&embark=default');
  expect(await call<string>(page, 'return h.display();')).toBe('glyphs');
  await page.locator('canvas#screen').click();
  await call(page, 'h.step(40);');
  expect(await call<string>(page, 'return h.hash();')).toBe(saved);
  expect(errors).toEqual([]);
});
