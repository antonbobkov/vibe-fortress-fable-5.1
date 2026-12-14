/**
 * E2E T-1204: a new fortress's view opens centred on the wagon (near the map's centre), and a side
 * panel opened over it keeps the wagon in the middle of the map view the panel leaves, not at its
 * edge or under it (23 § Viewport and camera, § Graphical mode › Camera; 24 § Panels). Glyph mode,
 * then the same fortress switched to graphics mode; the panel shut, the view is where it was.
 */

import { expect, test, type Page } from '@playwright/test';
import { embarkNow, findEmbarkableRegion, generateWorld, screenOf, type Hook } from './helpers';
import { call, mapCells } from './graphics-helpers';

interface WagonHook extends Hook {
  readers: {
    ui: { camX: number; camY: number; z: number; panel: string | null };
    map: { w: number; h: number };
    buildings: { wagon(): number; get(id: number): { origin: number } | undefined };
  };
}

/** The wagon's middle tile (its 3 × 3 footprint's centre). */
async function wagonTile(page: Page): Promise<{ x: number; y: number; z: number }> {
  return page.evaluate(() => {
    const h = (window as unknown as { __deepholm: WagonHook }).__deepholm;
    const { map, buildings } = h.readers;
    const origin = buildings.get(buildings.wagon())?.origin;
    if (origin === undefined) throw new Error('no wagon');
    return { x: (origin % map.w) + 1, y: (Math.floor(origin / map.w) % map.h) + 1, z: Math.floor(origin / (map.w * map.h)) };
  });
}

const camera = (page: Page): Promise<{ camX: number; camY: number }> =>
  page.evaluate(() => {
    const u = (window as unknown as { __deepholm: WagonHook }).__deepholm.readers.ui;
    return { camX: u.camX, camY: u.camY };
  });

/** `Esc` until no panel is open (a panel's list first steps back, then the panel shuts). */
async function shutPanel(page: Page): Promise<void> {
  for (let k = 0; k < 4; k += 1) {
    if ((await call<string | null>(page, 'return h.readers.ui.panel;')) === null) return;
    await page.keyboard.press('Escape');
  }
  expect(await call<string | null>(page, 'return h.readers.ui.panel;')).toBeNull();
}

test('T-1204 a panel opened on a new fortress keeps the wagon in the map view it leaves', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await generateWorld(page, 't1204-panel-wagon');
  await findEmbarkableRegion(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => screenOf(page)).toBe('embark');
  await page.keyboard.press('p');
  await page.keyboard.press('Enter');
  await embarkNow(page);
  await expect.poll(() => screenOf(page), { timeout: 60_000 }).toBe('fortress');
  expect(await call<string>(page, 'return h.display();')).toBe('glyphs');
  const wagon = await wagonTile(page);
  const shut = await camera(page);
  const cols = (await call<{ cols: number }>(page, 'return h.cells();')).cols;
  // The view opens centred on the wagon.
  expect(Math.abs(wagon.x - shut.camX - Math.floor(cols / 2))).toBeLessThanOrEqual(1);

  // Glyph mode: Build opens on the right; the wagon is in the middle of the columns it leaves.
  await page.keyboard.press('b');
  await expect.poll(() => call<string | null>(page, 'return h.readers.ui.panel;')).toBe('build');
  const open = await camera(page);
  const mapCols = cols - 36;
  const col = wagon.x - open.camX;
  expect(col, 'the wagon left of the panel').toBeLessThan(mapCols - 2);
  expect(Math.abs(col - Math.floor(mapCols / 2)), 'the wagon in the middle of the map view').toBeLessThanOrEqual(1);
  await shutPanel(page);
  expect(await camera(page), 'shut, the view is where it was').toEqual(shut);

  // Graphics mode, the same fortress: the view keeps the wagon at its centre, and Build keeps it in the
  // middle of the map view it leaves.
  await page.keyboard.press('F6');
  await expect.poll(() => call<string>(page, 'return h.display();'), { timeout: 60_000 }).toBe('graphics');
  // The switch keeps the centre near the wagon (the glyph view's centre, on the graphics grid).
  const centre = await call<{ x: number; y: number; z: number }>(page, 'return h.isoView().centre;');
  expect(Math.abs(centre.x - wagon.x)).toBeLessThanOrEqual(4);
  expect(Math.abs(centre.y - wagon.y)).toBeLessThanOrEqual(4);
  await page.keyboard.press('b');
  await expect.poll(() => call<string | null>(page, 'return h.readers.ui.panel;')).toBe('build');
  await page.waitForTimeout(200);
  const rect = await mapCells(page);
  const cellW = await call<number>(page, 'return h.cellCenter(1, 0).x - h.cellCenter(0, 0).x;');
  const zoom = await call<number>(page, 'return h.isoView().zoom;');
  const middle = (rect.cols * cellW) / 2;
  const at = await call<{ x: number; y: number } | null>(page, `return h.isoView().screenOf(${JSON.stringify(centre)});`);
  expect(at, 'the centre in view with Build open').not.toBeNull();
  expect(Math.abs((at as { x: number }).x - middle), 'the centre in the middle of the map view').toBeLessThanOrEqual(32 * zoom);
  const there = await call<{ x: number; y: number } | null>(page, `return h.isoView().screenOf(${JSON.stringify(wagon)});`);
  expect(there, 'the wagon in view with Build open').not.toBeNull();
  const x = (there as { x: number }).x;
  expect(x, 'the wagon left of the panel').toBeGreaterThan(0);
  expect(x, 'the wagon left of the panel').toBeLessThan(rect.cols * cellW - 64 * zoom);
  expect(Math.abs(x - middle), 'the wagon near the middle of the map view').toBeLessThanOrEqual(8 * 32 * zoom);
  expect(await call<{ x: number; y: number; z: number }>(page, 'return h.isoView().centre;')).toEqual(centre);
  await page.screenshot({ path: await call<string>(page, 'return h.screenshotName("t1204-panel-keeps-wagon");') });
  await shutPanel(page);
  expect(await call<{ x: number; y: number; z: number }>(page, 'return h.isoView().centre;')).toEqual(centre);
  expect(errors).toEqual([]);
});
