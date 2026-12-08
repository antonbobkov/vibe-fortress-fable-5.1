/**
 * T-967 `graphics-boot`: `boot` in graphics mode (23 § Graphical mode › The mode). With
 * `?display=graphics` (and the default embark, so the picture has a fortress in it) the page
 * loads, the canvas is there, the map rect is the hole the map painter paints and the interface's
 * cells round it are drawn; the map's pixels are a picture (many colours,
 * not a blank rect); `>` changes the level of the graphics camera and of `readers.ui.z` together.
 * A screenshot is saved and no page error is raised.
 */

import { expect, test } from '@playwright/test';
import { call, colourCount, isoState, mapCells, openFortress, shot, watchErrors } from './graphics-helpers';

test('T-967 graphics-boot', async ({ page }) => {
  const errors = watchErrors(page);
  await openFortress(page, '/?start=flat-test&embark=default&display=graphics');
  const canvas = page.locator('canvas#screen');
  await expect(canvas).toBeVisible();
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');

  // The map rect is a hole in the cells, and the interface's rows below it are written.
  const rect = await mapCells(page);
  expect(rect.cols).toBeGreaterThan(20);
  expect(rect.rows).toBeGreaterThan(10);
  const below = await call<string>(page, `return h.text().slice(${rect.rows}).join('');`);
  expect(below.trim().length).toBeGreaterThan(0);

  // The graphics camera is on the map, and its picture has many colours.
  const before = await isoState(page);
  expect([1, 2, 3, 4]).toContain(before.zoom);
  expect(before.turn).toBe(0);
  expect(before.z).toBe(await call<number>(page, 'return h.readers.ui.z;'));
  const cell = await call<{ x: number; y: number }>(page, 'const a = h.cellCenter(0, 0); const b = h.cellCenter(1, 1); return { x: b.x - a.x, y: b.y - a.y };');
  expect(await colourCount(page, { x: 0, y: 0, w: rect.cols * cell.x, h: rect.rows * cell.y })).toBeGreaterThan(12);

  await canvas.click();
  // On the wagon, and a level up: the surface seen from the air above it.
  await page.keyboard.press('Home');
  const z0 = (await isoState(page)).z;
  await page.keyboard.press('>');
  await expect.poll(async () => (await isoState(page)).z).toBe(z0 + 1);
  expect(await call<number>(page, 'return h.readers.ui.z;')).toBe(z0 + 1);

  await shot(page, 'graphics-boot');
  expect(errors).toEqual([]);
});
