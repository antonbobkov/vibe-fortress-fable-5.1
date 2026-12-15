/**
 * T-967 `graphics-switch`: switching the display mid-game (23 § Graphical mode › The mode, › Camera;
 * 24 § Graphical interface › Switching). In graphics mode, on `flat-test` with the default embark,
 * the view is panned and taken a level up and a panel is opened; `F6` switches to glyphs with the same centre tile in the middle of the map,
 * the same level, the same panel and the same world hash, and `F6` again comes back to graphics on
 * the same centre and level, the panel still open. Screenshots of both sides are saved.
 */

import { expect, test } from '@playwright/test';
import { call, isoState, mapCells, openFortress, shot, watchErrors } from './graphics-helpers';

interface Glyph { camX: number; camY: number; z: number; panel: string | null }

test('T-967 graphics-switch', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openFortress(page, '/?start=flat-test&embark=default&display=graphics');
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  await page.locator('canvas#screen').click();
  await call(page, 'h.step(20);');

  // On the wagon; then a pan, a level up, and the log panel open (the sidebar takes part of the map rect).
  await page.keyboard.press('Home');
  const start = await isoState(page);
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key);
  await page.keyboard.press('>');
  await expect.poll(async () => (await isoState(page)).z).toBe(start.z + 1);
  await page.keyboard.press('a');
  await expect.poll(() => call<string | null>(page, 'return h.readers.ui.panel;')).toBe('log');
  const view = await isoState(page);
  expect(view.centre).not.toEqual(start.centre);
  const rect = await mapCells(page);
  const hash = await call<string>(page, 'return h.hash();');
  await shot(page, 'graphics-switch');

  // To glyphs: the centre tile is the middle of the glyph map, the level and the panel stay.
  await page.keyboard.press('F6');
  await expect.poll(() => call<string>(page, 'return h.display();')).toBe('glyphs');
  const glyph = await call<Glyph>(page, 'const u = h.readers.ui; return { camX: u.camX, camY: u.camY, z: u.z, panel: u.panel };');
  expect(glyph.z).toBe(view.z);
  expect(glyph.panel).toBe('log');
  // The log panel lay over the full-width map in graphics mode (T-1222); in glyph mode it stands
  // beside the map, which is the rest of the width.
  const glyphCols = (await call<{ cols: number }>(page, 'return h.cells();')).cols - 36;
  expect(rect.cols).toBe(glyphCols + 36);
  expect(glyph.camX + Math.floor(glyphCols / 2)).toBe(view.centre.x);
  expect(glyph.camY + Math.floor(rect.rows / 2)).toBe(view.centre.y);
  expect(await call<string>(page, 'return h.hash();')).toBe(hash);
  expect(await call<unknown>(page, 'return h.isoView();')).toBeNull();
  await shot(page, 'graphics-switch-glyphs');

  // Back to graphics: the same centre and level, the panel open.
  await page.keyboard.press('F6');
  await expect.poll(() => call<string>(page, 'return h.display();')).toBe('graphics');
  const back = await isoState(page);
  expect(back.centre).toEqual(view.centre);
  expect(back.z).toBe(view.z);
  expect(await call<string | null>(page, 'return h.readers.ui.panel;')).toBe('log');
  expect(await call<string>(page, 'return h.hash();')).toBe(hash);
  expect(errors).toEqual([]);
});
