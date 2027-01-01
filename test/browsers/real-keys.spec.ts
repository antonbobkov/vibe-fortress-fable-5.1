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
    await browser.close();
  }
});
