/** Keys pressed on a keyboard, in a browser with its window open: whether the browser opens something of its own. Needs an X display and xdotool. */

import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';
import { ENGINES, NAMES, OUT, SITE } from './engines';

const run = (command: string, ...args: string[]): string => execFileSync(command, args, { encoding: 'utf8' });

test('what the window shows after a key', async () => {
  test.skip(process.env['REAL_KEYS'] === undefined, 'needs an X display and xdotool');
  test.setTimeout(600_000);
  mkdirSync(`${OUT}/keys`, { recursive: true });
  for (const name of NAMES) {
    const browser = await ENGINES[name].launch({ headless: false });
    const page = await browser.newPage({ viewport: null });
    for (const [what, keys] of [['none', []], ['slash', ['slash', 'b']], ['quote', ['apostrophe', 'b']], ['F7', ['F7']], ['F3', ['F3']], ['ctrl-m', ['ctrl+m']], ['alt', ['Alt_L']], ['F1', ['F1']], ['ctrl-z', ['ctrl+z']], ['F6', ['F6']]] as const) {
      await page.goto(`${SITE}?start=flat-test&display=glyphs`);
      await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
      run('xdotool', 'mousemove', '500', '400', 'click', '1');
      await page.waitForTimeout(300);
      for (const key of keys) run('xdotool', 'key', key);
      await page.waitForTimeout(700);
      run('import', '-window', 'root', `${OUT}/keys/${name}-${what}.png`);
      const has = await page.evaluate(() => [document.hasFocus(), (window as unknown as { __deepholm: { readers: { ui: { panel: string | null } } } }).__deepholm.readers.ui.panel]);
      console.log(`${name} ${what}: the page has the keyboard: ${String(has[0])}, panel ${String(has[1])}`);
      run('xdotool', 'key', 'Escape');
    }
    for (const display of ['glyphs', 'graphics']) {
      await page.goto(`${SITE}?start=flat-test&display=${display}`);
      await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
      await page.evaluate(() => { window.addEventListener('wheel', (event) => { (window as unknown as { turned: unknown }).turned = [event.deltaX, event.deltaY, event.deltaMode, event.shiftKey, event.ctrlKey]; }); });
      run('xdotool', 'mousemove', '500', '400');
      const look = (): Promise<string> => page.evaluate(() => {
        const h = (window as unknown as { __deepholm: { isoView(): { z: number; zoom: number; centre: { x: number; y: number } } | null; readers: { ui: { z: number; camX: number; camY: number } }; cells(): { cols: number } } }).__deepholm;
        const v = h.isoView();
        return JSON.stringify([v?.z ?? h.readers.ui.z, v === null ? [h.readers.ui.camX, h.readers.ui.camY] : [v.centre.x, v.centre.y], v?.zoom ?? h.cells().cols, (window as unknown as { turned: unknown }).turned]);
      });
      const rows = [await look()];
      for (const held of [null, 'shift', 'ctrl']) {
        if (held !== null) run('xdotool', 'keydown', held);
        run('xdotool', 'click', '5');
        await page.waitForTimeout(500);
        if (held !== null) run('xdotool', 'keyup', held);
        rows.push(await look());
      }
      console.log(`${name} wheel, ${display}: as it was, a notch, with Shift, with Ctrl: ${rows.join(' ')}`);
    }
    await browser.close();
  }
});
