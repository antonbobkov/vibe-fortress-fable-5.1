/**
 * The keys of a Mac (T-1956) and what Safari is told of the saves (T-1955), in the engines on a Mac: `Cmd` for `Ctrl`, `Ctrl`
 * + click, a pinch as Safari tells of one. Playwright gives the keys to the page, not to macOS: what macOS takes first is not seen.
 */

import { mkdirSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { screenOf, textOf } from '../e2e/helpers';
import { call, inAll, NAMES, open, OUT, SITE } from './engines';

const SAFARI_LINE = 'Safari deletes saves after a week without playing. Export them to keep them.';
/** What is the system's or the browser's, and may not be kept from it. */
const THEIRS = ['w', 'q', 't', 'r', 'l', 'n', 'm', 'h', 'c', 'v', 'x', 'f', 'p', ',', '1', '0', '+', '-', 'Tab'];

const kept = (page: Page, key: string, held: 'metaKey' | 'ctrlKey'): Promise<boolean> => page.evaluate(([name, by]) => {
  const event = new KeyboardEvent('keydown', { key: name as string, [by as string]: true, bubbles: true, cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}, [key, held]);

test('the keys, the click and the pinch of a Mac', async () => {
  test.skip(process.platform !== 'darwin', 'needs a Mac');
  test.setTimeout(300_000);
  mkdirSync(`${OUT}/mac`, { recursive: true });
  const seen = await inAll(async (browser, name) => {
    const { page } = await open(browser, '?start=flat-test&embark=default&display=graphics');
    const look = (): Promise<{ zoom: number; panel: string | null }> => call(page, 'return { zoom: h.isoView().zoom, panel: h.readers.ui.panel };');
    const out: Record<string, unknown> = { platform: await page.evaluate(() => `${navigator.platform} ${navigator.vendor}`) };
    for (const key of THEIRS) if (await kept(page, key, 'metaKey')) out[`took Cmd+${key}`] = true;
    out['after the keys of others'] = [(await look()).panel, await screenOf(page)];

    const zoom = (await look()).zoom;
    await page.keyboard.press('Meta+ArrowDown');
    await page.waitForTimeout(300);
    const out1 = (await look()).zoom;
    await page.keyboard.press('Meta+ArrowUp');
    await page.waitForTimeout(300);
    out['Cmd+down, Cmd+up'] = [out1 < zoom, (await look()).zoom === zoom];

    // Two fingers apart to twice as far as they were, and together again.
    const pinch = (scales: number[]): Promise<boolean> => page.evaluate((list) => {
      let all = true;
      const fire = (type: string, scale: number): void => {
        const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale, clientX: 800, clientY: 500 });
        document.querySelector('canvas#screen')?.dispatchEvent(event);
        all &&= event.defaultPrevented;
      };
      fire('gesturestart', 1);
      for (const scale of list) fire('gesturechange', scale);
      fire('gestureend', list.at(-1) ?? 1);
      return all;
    }, scales);
    out['pinch kept from the page'] = await pinch([0.9, 0.7, 0.6]);
    await page.waitForTimeout(300);
    out['pinch zooms out'] = (await look()).zoom < zoom;
    await pinch([1.2, 1.5]);
    await page.waitForTimeout(300);
    out['and in'] = (await look()).zoom === zoom;

    await page.keyboard.press('Meta+s');
    await expect.poll(() => screenOf(page)).toBe('game_menu');
    await page.screenshot({ path: `${OUT}/mac/cmd-s-${name}.png` });
    await page.keyboard.press('Escape');
    await expect.poll(() => screenOf(page)).toBe('fortress');

    // A right click drops the tool, and so does the left one with Ctrl.
    await page.mouse.move(700, 500);
    await page.keyboard.press('d');
    const arm = async (): Promise<string> => { await page.keyboard.press('d'); await page.waitForTimeout(300); return textOf(page); };
    const armed = await arm();
    await page.mouse.click(700, 500, { button: 'right' });
    await page.waitForTimeout(300);
    const dropped = await textOf(page);
    const again = await arm();
    await page.keyboard.down('Control');
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.up('Control');
    await page.waitForTimeout(300);
    out['Ctrl + click is the right click'] = [dropped !== armed, again === armed, (await textOf(page)) === dropped];

    await page.keyboard.press('Escape');
    await page.keyboard.press('F5');
    await expect.poll(() => call<string | null>(page, 'await h.settled(); return h.lastSaveId();'), { timeout: 30_000 }).toMatch(/^manual-/);
    out['store'] = await page.evaluate(async () => [await navigator.storage.persisted(), (await navigator.permissions.query({ name: 'persistent-storage' as PermissionName }).catch(() => null))?.state ?? null]);
    await page.goto(`${SITE}?display=graphics`);
    await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
    await expect.poll(() => screenOf(page), { timeout: 30_000 }).toBe('main_menu');
    await page.keyboard.press('l');
    await expect.poll(() => screenOf(page)).toBe('load');
    await page.waitForTimeout(500);
    out['Safari\'s line'] = (await textOf(page)).includes(SAFARI_LINE);
    await page.screenshot({ path: `${OUT}/mac/load-${name}.png` });
    return out;
  });
  for (const name of NAMES) console.log(`${name}: ${JSON.stringify(seen[name])}`);
  for (const name of NAMES) {
    expect(seen[name], name).toMatchObject({
      'after the keys of others': [null, 'fortress'], 'Cmd+down, Cmd+up': [true, true], 'pinch kept from the page': true, 'pinch zooms out': true, 'and in': true,
      'Ctrl + click is the right click': [true, true, true], 'Safari\'s line': name === 'webkit',
    });
    expect(Object.keys(seen[name]).filter((what) => what.startsWith('took'))).toEqual([]);
  }
});
