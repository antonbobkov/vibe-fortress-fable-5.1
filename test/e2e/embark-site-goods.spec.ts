/**
 * E2E `embark-site-goods` (T-550): on the world map, an alpine site's region panel says what the
 * site has and what is scarce there, after the Wildlife row, both in the text colour
 * (`02-systems/02-embark-and-loadout.md` § What a site has and lacks;
 * `ui-screens/menus-and-world.md` § World map). The scarce line is the list the merchants charge
 * the scarcity price for.
 */

import { test, expect } from '@playwright/test';
import { generateWorld, moveCursorTo, screenOf, textOf, type Hook } from './helpers';

interface RegionLike {
  id: number;
  biome: string;
  river: unknown;
  lake: boolean;
  traits: readonly string[];
}

interface MapHook extends Hook {
  readers: { world: { size(): number; regions(): readonly RegionLike[] } | null };
}

test('embark-site-goods', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await generateWorld(page, 'e2e-alpine');

  // The first alpine region with no river, lake or volcano glass.
  const target = await page.evaluate(() => {
    const world = (window as unknown as { __deepholm: MapHook }).__deepholm.readers.world;
    if (world === null) throw new Error('no world');
    const r = world.regions().find((x) => x.biome === 'alpine' && x.river === null && !x.lake && !x.traits.includes('glasslands'));
    if (r === undefined) throw new Error('no alpine region');
    return r.id;
  });

  await moveCursorTo(page, target);
  await expect.poll(() => textOf(page)).toContain('Alpine');

  // The two rows follow Wildlife; on a short window the panel scrolls to them.
  if (!(await textOf(page)).includes('Scarce here (dear from caravans):')) await page.keyboard.press('PageDown');
  const text = await textOf(page);
  expect(text).toContain('This site has: stone, lichen,');
  // The label fills its row at 1280 x 800, so the list starts on the next: read the panel's rows as one line.
  const panel = text.split('\n').map((line) => (line.split('│')[1] ?? '').trim()).join(' ').replace(/\s+/g, ' ');
  expect(panel).toContain('Scarce here (dear from caravans): wood, soil, clay,');
  const rows = text.split('\n');
  const wildlife = rows.findIndex((line) => line.includes('Wildlife'));
  const has = rows.findIndex((line) => line.includes('This site has:'));
  const lacks = rows.findIndex((line) => line.includes('Scarce here (dear from caravans):'));
  if (wildlife >= 0) expect(wildlife).toBeLessThan(has);
  expect(has).toBeLessThan(lacks);

  // The scarce line is drawn in the text colour, as the has line is; the alert colour is the missing essentials'.
  const colours = await page.evaluate(() => {
    const hook = (window as unknown as { __deepholm: Hook }).__deepholm;
    const cells = hook.cells();
    const lines = hook.text();
    const at = (needle: string): number | undefined => {
      const row = lines.findIndex((line) => line.includes(needle));
      const col = (lines[row] ?? '').indexOf(needle);
      return cells.fg[row * cells.cols + col];
    };
    return { has: at('This site has:'), lacks: at('Scarce here (dear from caravans):'), alert: at('No surface soil') };
  });
  expect(colours.lacks).toBe(colours.has);
  if (colours.alert !== undefined) expect(colours.lacks).not.toBe(colours.alert);

  expect(await screenOf(page)).toBe('world_map');
  expect(errors).toEqual([]);
});
