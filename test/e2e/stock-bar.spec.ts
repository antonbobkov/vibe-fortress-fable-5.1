/**
 * E2E T-1193: the stock bar across the top of the map view (24 § Fortress screen layout) counts the
 * key stocks, and a click on it opens Stocks, in glyph mode and in graphics mode; a pointer on it
 * has no map hover.
 */

import { expect, test, type Page } from '@playwright/test';
import { call, openFortress, watchErrors } from './graphics-helpers';

/** The bar's text: the map view's top row. */
async function barText(page: Page): Promise<string> {
  return call<string>(page, 'const rows = h.text(); return rows[0] ?? "";');
}

/** A click on the bar's cell `col`, in page px. */
async function clickBar(page: Page, col: number): Promise<void> {
  const box = await page.locator('canvas#screen').boundingBox();
  if (box === null) throw new Error('no canvas box');
  const at = await call<{ x: number; y: number }>(page, `return h.cellCenter(${col}, 0);`);
  await page.mouse.move(box.x + at.x, box.y + at.y);
  // On the bar the pointer is off the map: the hover line (the screen's last row) is blank, no cursor being shown.
  await expect.poll(() => call<string>(page, 'const rows = h.text(); return (rows[rows.length - 1] ?? "").trim();')).toBe('');
  await page.mouse.click(box.x + at.x, box.y + at.y);
}

for (const display of ['glyphs', 'graphics'] as const) {
  test(`T-1193 the stock bar counts the key stocks and opens Stocks (${display})`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await openFortress(page, `/?start=flat-test&embark=default${display === 'graphics' ? '&display=graphics' : ''}`);
    expect(await call<string>(page, 'return h.display();')).toBe(display);
    const bar = await barText(page);
    for (const word of ['Food', 'Drink', 'Wood', 'Stone', 'Metal', 'Cloth', 'Ammo']) expect(bar).toMatch(new RegExp(`${word} [\\d,]+`));
    // A new fortress's wagon brings food and drink.
    expect(Number((/Food ([\d,]+)/.exec(bar)?.[1] ?? '0').replace(/,/g, ''))).toBeGreaterThan(0);
    expect(await call<string | null>(page, 'return h.readers.ui.panel;')).toBeNull();
    await clickBar(page, 12);
    await expect.poll(() => call<string | null>(page, 'return h.readers.ui.panel;')).toBe('stocks');
    await page.screenshot({ path: await call<string>(page, `return h.screenshotName("t1193-stock-bar-${display}");`) });
    expect(errors).toEqual([]);
  });
}
