/**
 * T-957 E2E `graphics-panels`: in graphics mode every panel opens by its key and closes with `Esc`,
 * drawn by the graphical interface's painter, with no console error (24 § Graphical interface; the
 * keys are the glyph mode's, `panels-open-and-close`). Settings and the game menu are drawn too.
 */

import { expect, test } from '@playwright/test';
import { screenOf, textOf, type Hook } from './helpers';

interface PanelHook extends Hook {
  display(): string;
  readers: { ui: { panel: string | null; sidebar: boolean } };
  host: { world: { registrations: { panels: readonly { id: string; title: string; hotkey: string }[] } } };
}

const UI_PANELS = [
  { id: 'designate', title: 'Designate', hotkey: 'd' },
  { id: 'look', title: 'Tile (', hotkey: 'k' },
  { id: 'log', title: 'Log', hotkey: 'a' },
];

test('T-957 graphics-panels', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/?start=flat-test&display=graphics');
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => screenOf(page)).toBe('fortress');
  await page.locator('canvas#screen').click();
  expect(await page.evaluate(() => (window as unknown as { __deepholm: PanelHook }).__deepholm.display())).toBe('graphics');

  const panels = await page.evaluate(() => (window as unknown as { __deepholm: PanelHook }).__deepholm.host.world.registrations.panels.map((p) => ({ ...p })));
  const all = [...UI_PANELS, ...panels.filter((p) => !UI_PANELS.some((u) => u.id === p.id))];
  expect(all.map((p) => p.id)).toEqual(expect.arrayContaining(['build', 'zones', 'stocks', 'units', 'jobs', 'labors']));
  const panel = async (): Promise<string | null> => page.evaluate(() => (window as unknown as { __deepholm: PanelHook }).__deepholm.readers.ui.panel);
  for (const p of all) {
    await page.keyboard.press(p.hotkey);
    await expect.poll(panel).toBe(p.id);
    await expect.poll(() => textOf(page)).toContain(p.title);
    if (p.id === 'units') await page.screenshot({ path: await page.evaluate(() => (window as unknown as { __deepholm: PanelHook }).__deepholm.screenshotName('graphics-panels-units')) });
    if (p.id === 'designate') await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect.poll(panel).toBeNull();
  }

  // The game menu and Settings, drawn as panels with buttons and rows.
  await page.keyboard.press('Escape');
  await expect.poll(() => screenOf(page)).not.toBe('fortress');
  await page.screenshot({ path: await page.evaluate(() => (window as unknown as { __deepholm: PanelHook }).__deepholm.screenshotName('graphics-panels-menu')) });
  await page.keyboard.press('Escape');
  await expect.poll(() => screenOf(page)).toBe('fortress');
  expect(await page.evaluate(() => (window as unknown as { __deepholm: PanelHook }).__deepholm.display())).toBe('graphics');
  expect(errors).toEqual([]);
});
