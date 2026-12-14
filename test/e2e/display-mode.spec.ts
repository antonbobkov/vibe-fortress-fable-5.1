/**
 * T-929 `display-mode`: the Display setting and its key (23 § Graphical mode › The mode, 24 §
 * Graphical interface › Switching). `?display=graphics` starts a test build in graphics mode, where
 * the map rect is the hole the map painter paints; `F6` goes back to glyphs and the map's cells are
 * there again; the world hash does not move. A test build starts in glyph mode whatever the store
 * says.
 */
import { expect, test, type Page } from '@playwright/test';

const GLYPH_MAP_HOLE = 0xffff;

async function call<T>(page: Page, body: string): Promise<T> {
  return page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
}

/** The share of the map rect's top-left 20 x 10 cells under the stock bar (its row 0, T-1193) that are holes. */
async function holeShare(page: Page): Promise<number> {
  return call<number>(page, `const c = h.cells(); let n = 0; for (let r = 1; r < 11; r += 1) for (let k = 0; k < 20; k += 1) if (c.glyph[r * c.cols + k] === ${GLYPH_MAP_HOLE}) n += 1; return n / 200;`);
}

test('T-929 display-mode', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?start=flat-test&display=graphics');
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => call<string>(page, 'return h.screen();')).toBe('fortress');
  await page.locator('canvas#screen').click();
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');
  await call(page, 'h.step(20);');
  const hash = await call<string>(page, 'return h.hash();');
  const ui = await call<string>(page, 'const u = h.readers.ui; return JSON.stringify([u.camX, u.camY, u.z]);');
  expect(await holeShare(page)).toBe(1);
  // A hole reads as a space.
  expect(await call<string>(page, 'return h.text()[1].slice(0, 20);')).toBe(' '.repeat(20));
  await page.screenshot({ path: await call<string>(page, "return h.screenshotName('display-mode-graphics');") });

  await page.keyboard.press('F6');
  await expect.poll(() => call<string>(page, 'return h.display();')).toBe('glyphs');
  expect(await holeShare(page)).toBe(0);
  expect(await call<string>(page, 'return h.text().join("\\n");')).toContain('Display: glyphs.');
  expect((await call<string>(page, 'return h.text().slice(0, 10).map((l) => l.slice(0, 20)).join("");')).trim()).not.toBe('');
  expect(await call<string>(page, 'return h.hash();')).toBe(hash);
  expect(await call<string>(page, 'const u = h.readers.ui; return JSON.stringify([u.camX, u.camY, u.z]);')).toBe(ui);

  // Graphics again, saved; a test build still starts in glyph mode.
  await page.keyboard.press('F6');
  await expect.poll(() => call<string>(page, 'return h.display();')).toBe('graphics');
  await call(page, 'await h.settled();');
  await page.goto('/?start=flat-test');
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => call<string>(page, 'return h.screen();')).toBe('fortress');
  expect(await call<string>(page, 'return h.display();')).toBe('glyphs');
  expect(errors).toEqual([]);
});
