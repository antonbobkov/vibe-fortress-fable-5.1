/** What a browser does with the game's keys and wheel, and whether the sound starts: what each engine answers, side by side. */

import { mkdirSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { call, ENGINES, inAll, NAMES, open, OUT } from './engines';

/** The site's own build, which has sound (a test build has none): served by `playwright.browsers.config.ts`. */
const WITH_SOUND = 'http://127.0.0.1:5176/';
/** Keys that one browser or another acts on by itself. */
const KEYS = ['/', "'", 'Backspace', 'Tab', 'Space', 'F1', 'F3', 'F5', 'F6', 'F7', 'F9', 'F12', 'Control+z', 'Control+s', 'Control+m', 'Control+Shift+M',
  'Control+a', 'Control+f', 'Control+g', 'Control+ArrowUp', 'Control+ArrowLeft', 'ArrowDown', 'PageDown', 'Home', 'End', '?'];

mkdirSync(OUT, { recursive: true });

test('the keys a browser takes for itself', async () => {
  test.setTimeout(300_000);
  const seen = await inAll(async (browser) => {
    const out: Record<string, boolean | string | null> = {};
    for (const key of KEYS) {
      const { page } = await open(browser, '?start=flat-test&display=glyphs');
      await page.locator('canvas#screen').click();
      await page.evaluate(() => {
        window.addEventListener('keydown', (event) => { (window as unknown as { kept: boolean }).kept = event.defaultPrevented; });
      });
      await page.keyboard.press(key);
      // A key may be the browser's for leaving the page.
      out[key] = await page.evaluate(() => (window as unknown as { kept?: boolean }).kept ?? null).catch(() => `LEFT THE PAGE for ${page.url()}`);
      await page.context().close();
    }
    return out;
  });
  for (const key of KEYS) console.log(`${key}: ${NAMES.map((name) => `${name} ${String(seen[name][key])}`).join(', ')}`);
  writeFileSync(`${OUT}/keys.json`, JSON.stringify(seen, null, 1));
});

test('the wheel', async () => {
  const seen = await inAll(async (browser) => {
    const out: Record<string, unknown> = {};
    for (const display of ['glyphs', 'graphics']) {
      const { page } = await open(browser, `?start=flat-test&display=${display}`);
      await page.evaluate(() => {
        window.addEventListener('wheel', (event) => { (window as unknown as { turned: unknown }).turned = [event.deltaX, event.deltaY, event.ctrlKey, event.shiftKey, event.defaultPrevented]; });
      });
      await page.mouse.move(600, 400);
      const look = (): Promise<unknown> => call(page, 'const v = h.isoView(); const u = h.readers.ui; return { z: v ? v.z : u.z, zoom: v ? v.zoom : null, camY: u.camY, centre: v ? [v.centre.x, v.centre.y] : null, cols: h.cells().cols, event: window.turned };');
      const rows: unknown[] = [await look()];
      for (const held of [null, 'Shift', 'Control'] as const) {
        if (held !== null) await page.keyboard.down(held);
        await page.mouse.wheel(0, 100);
        await page.waitForTimeout(300);
        if (held !== null) await page.keyboard.up(held);
        rows.push([held ?? 'plain', await look()]);
      }
      out[display] = rows;
      await page.context().close();
    }
    return out;
  });
  for (const name of NAMES) console.log(`wheel in ${name}: ${JSON.stringify(seen[name])}`);
});

test('the sound starts with the first key', async () => {
  test.setTimeout(300_000);
  const heard = await inAll(async (_browser, name) => {
    const browser = await ENGINES[name].launch();
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()); });
    await page.addInitScript(() => {
      const w = window as unknown as { sound: { ctx: AudioContext; ear: AnalyserNode }[]; AudioContext: typeof AudioContext };
      w.sound = [];
      const Real = w.AudioContext;
      w.AudioContext = class extends Real {
        constructor(options?: AudioContextOptions) {
          super(options);
          w.sound.push({ ctx: this, ear: super.createAnalyser() });
        }
      };
      const connect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => unknown;
      AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
        const mine = w.sound.find((s) => s.ctx === this.context);
        if (mine !== undefined && args[0] === mine.ctx.destination) connect.call(this, mine.ear);
        return connect.apply(this, args);
      } as typeof AudioNode.prototype.connect;
    });
    const look = (): Promise<unknown> => page.evaluate(() => {
      const { sound } = window as unknown as { sound: { ctx: AudioContext; ear: AnalyserNode }[] };
      return sound.map(({ ctx, ear }) => {
        const wave = new Float32Array(ear.fftSize);
        ear.getFloatTimeDomainData(wave);
        return { state: ctx.state, at: Math.round(ctx.currentTime * 10) / 10, rate: ctx.sampleRate, peak: Math.max(...wave.map(Math.abs)) };
      });
    });
    await page.goto(`${WITH_SOUND}?playground=meadow&display=glyphs`);
    await page.waitForTimeout(4000);
    const rows: unknown[] = [await look()];
    await page.keyboard.press('ArrowRight');
    for (let k = 0; k < 12; k += 1) {
      await page.waitForTimeout(1000);
      if (k % 3 === 2) rows.push(await look());
      // Firefox counts a letter, Enter, Space or a click as the player's, not an arrow: a letter half way through.
      if (k === 5) await page.keyboard.press('k');
    }
    await browser.close();
    return { rows, errors };
  });
  for (const name of NAMES) console.log(`sound in ${name}: ${JSON.stringify(heard[name])}`);
  writeFileSync(`${OUT}/sound.json`, JSON.stringify(heard, null, 1));
});
