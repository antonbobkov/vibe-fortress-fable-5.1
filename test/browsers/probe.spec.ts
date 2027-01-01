import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import type { Socket } from 'node:net';
import { test } from '@playwright/test';
import { ENGINES, NAMES, open } from './engines';

const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', ttf: 'font/ttf' };

test('a line that drops', async () => {
  test.setTimeout(400_000);
  for (const how of ['server', 'route'] as const) for (const name of NAMES) {
    let down: RegExp | null = /assets\/(?!index-).*\.js/;
    const began = Date.now();
    const log = (what: string): void => console.log(`${how} ${name} ${((Date.now() - began) / 1000).toFixed(2)} ${what}`);
    const server = createServer((ask, answer) => {
      const path = (ask.url ?? '/').split('?')[0]!;
      const no = how === 'server' && down !== null && down.test(path);
      log(`${no ? 'DROPPED' : 'served'} ${ask.url}`);
      if (no) { (ask.socket as Socket).destroy(); return; }
      const file = `dist${path === '/' ? '/index.html' : path}`;
      if (!existsSync(file)) { answer.writeHead(404).end(); return; }
      answer.writeHead(200, { 'content-type': TYPES[file.split('.').pop()!] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(readFileSync(file));
    });
    await new Promise<void>((done) => { server.listen(5190, '127.0.0.1', done); });
    const browser = await ENGINES[name].launch();
    const page = await browser.newPage();
    page.on('framenavigated', () => log('NAVIGATED'));
    page.on('console', (message) => log(`console ${message.text().slice(0, 200)}`));
    page.on('pageerror', (error) => log(`error ${error.message}`));
    await page.addInitScript(() => { window.addEventListener('unhandledrejection', (event) => console.log('rejected', String(event.reason))); });
    const at = 'http://127.0.0.1:5190/';
    if (how === 'route') await page.route(`${at}**`, (route) => (/index-|\.css|\.ttf|\/$/.test(route.request().url()) ? route.continue() : route.abort()));
    await page.goto(at);
    await page.waitForSelector('canvas#front');
    log('menu up; the line goes');
    down = /./;
    if (how === 'route') await page.route(at, (route) => route.abort());
    await page.waitForTimeout(4000);
    log('the line is back');
    down = null;
    if (how === 'route') await page.unrouteAll();
    const came = await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined, undefined, { timeout: 40_000 }).then(() => true, () => false);
    log(`THE GAME CAME: ${came}`);
    if (!came) {
      const src = await page.evaluate(async () => {
        const out: string[] = [];
        const index = await (await fetch(document.querySelector<HTMLScriptElement>('script[src]')!.src)).text();
        for (const part of new Set(index.match(/(?:game|compositor|graphics-kit)-[\w-]{8}\.js/g) ?? [])) for (const tail of ['', `?p${Math.random()}`]) {
          out.push(`${part}${tail}: ${await import(`${location.origin}/assets/${part}${tail}`).then(() => 'came', (e: unknown) => String(e))}`);
        }
        return out;
      });
      for (const line of src) log(line);
    }
    await browser.close();
    await new Promise((done) => { server.close(done); server.closeAllConnections(); });
  }
});

test('the font', async () => {
  for (const name of NAMES) {
    const browser = await ENGINES[name].launch();
    for (const path of ['?start=flat-test', '']) {
      const { page } = await open(browser, path);
      for (let i = 0; i < 5; i += 1) {
        console.log(`font ${name} ${path} ${i}: ${JSON.stringify(await page.evaluate(() => {
          const ctx = document.createElement('canvas').getContext('2d')!;
          ctx.font = '16px DeepholmMono';
          return { faces: [...document.fonts].map((f) => [f.family, f.status]), check: document.fonts.check('16px DeepholmMono'), status: document.fonts.status, wide: ctx.measureText('iiii').width, sheets: document.styleSheets.length };
        }))}`);
        if (i === 2) await page.keyboard.press('>');
        await page.waitForTimeout(300);
      }
      await page.context().close();
    }
    await browser.close();
  }
});

test('the chooser', async () => {
  test.setTimeout(300_000);
  for (const way of ['waited for', 'kept'] as const) {
    const browser = await ENGINES.chromium.launch();
    for (let n = 0; n < 12; n += 1) {
      const { page } = await open(browser, '');
      let kept = 0;
      if (way === 'kept') page.on('filechooser', () => { kept += 1; });
      await page.evaluate(() => {
        const w = window as unknown as { log: string[] };
        w.log = [];
        const click = HTMLInputElement.prototype.click;
        HTMLInputElement.prototype.click = function (this: HTMLInputElement) { w.log.push(`click active=${String(navigator.userActivation.isActive)}`); this.addEventListener('cancel', () => w.log.push('cancel')); click.call(this); };
        window.addEventListener('keydown', (e) => w.log.push(`key ${e.key}`));
      });
      await page.locator('canvas#screen').click({ position: { x: 4, y: 4 } });
      await page.keyboard.press('l');
      await page.waitForFunction(() => (window as unknown as { __deepholm: { screen(): string } }).__deepholm.screen() === 'load');
      const coming = way === 'waited for' ? page.waitForEvent('filechooser', { timeout: 3000 }).then(() => 1, () => 0) : page.waitForTimeout(1500).then(() => kept);
      await page.keyboard.press('i');
      console.log(`chooser ${way} ${n}: came ${await coming}; ${JSON.stringify(await page.evaluate(() => (window as unknown as { log: string[] }).log))}`);
      await page.context().close();
    }
    await browser.close();
  }
});
