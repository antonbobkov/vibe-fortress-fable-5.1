/**
 * E2E `graphics-mouse-reach` (T-1118): at 1280 × 800 in graphics mode, with the mouse alone, a
 * player opens Stocks through the hotkey strip's `[≡] more` list and turns and zooms the view with
 * the camera bar over the minimap, as `Ctrl+→` and `Ctrl+↑` do.
 */

import { expect, test, type Page } from '@playwright/test';
import { clickText, textOf } from './helpers';
import { call, isoState, openFortress, shot, watchErrors } from './graphics-helpers';

/** Click the camera bar's button whose glyph is `glyph` (`<`, `>`, `-`, `+`). */
async function clickBar(page: Page, glyph: '<' | '>' | '-' | '+'): Promise<void> {
  const at = await call<{ col: number; row: number } | null>(page, `
    const rows = h.text();
    const row = rows.findIndex((l) => /<..>.*-..\\+/.test(l));
    if (row < 0) return null;
    const line = rows[row];
    const col = ${glyph === '<' || glyph === '>' ? `line.indexOf(${JSON.stringify(glyph)})` : `line.lastIndexOf(${JSON.stringify(glyph)})`};
    return { col, row };`);
  expect(at, 'the camera bar is on the screen').not.toBeNull();
  const box = await page.locator('canvas#screen').boundingBox();
  if (box === null || at === null) throw new Error('no canvas');
  const p = await call<{ x: number; y: number }>(page, `return h.cellCenter(${at.col}, ${at.row});`);
  await page.mouse.click(box.x + p.x, box.y + p.y);
}

test('T-1118 graphics-mouse-reach', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openFortress(page, '/?start=flat-test&display=graphics');
  const panel = (): Promise<string | null> => call<string | null>(page, 'return h.readers.ui.panel;');

  // Stocks is off the strip at this width; `[≡] more` lists it.
  expect(await textOf(page)).not.toContain('[s] stocks');
  await clickText(page, '[≡] more');
  await expect.poll(panel).toBe('panels');
  await clickText(page, '[s] Stocks', 4);
  await expect.poll(panel).toBe('stocks');
  await shot(page, 'graphics-mouse-reach-stocks');
  await clickText(page, '[x]', 0);
  await expect.poll(panel).toBeNull();

  // The camera bar turns and zooms the view.
  const before = await isoState(page);
  await clickBar(page, '>');
  await expect.poll(async () => (await isoState(page)).turn).not.toBe(before.turn);
  await clickBar(page, '<');
  await expect.poll(async () => (await isoState(page)).turn).toBe(before.turn);
  await clickBar(page, '+');
  await expect.poll(async () => (await isoState(page)).zoom).toBeGreaterThan(before.zoom);
  await shot(page, 'graphics-mouse-reach-camera');
  expect(errors).toEqual([]);
});
