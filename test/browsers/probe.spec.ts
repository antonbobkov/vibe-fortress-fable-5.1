import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { open } from './engines';
import { webkit } from '@playwright/test';

const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', ttf: 'font/ttf' };
const PARTS = /assets\/(?!index-).*\.js/;
const ONE = /assets\/compositor-.*\.js/;

test('a line that drops', async () => {
  test.setTimeout(900_000);
  execFileSync('npx', ['vite', 'build', '--mode', 'test', '--outDir', 'out/plain'], { env: { ...process.env, NO_PRELOAD: '1' }, stdio: 'ignore' });
  for (const [what, dir, first, cure] of [
    ['as it is', 'dist', PARTS, ''], ['import in a module', 'dist', PARTS, 'import'], ['fetched anew', 'dist', PARTS, 'fetch'], ['fetched anew, both', 'dist', PARTS, 'fetch2'],
    ['only the compositor gone', 'dist', ONE, ''], ['no preload', 'out/plain', PARTS, ''], ['no preload, only the compositor gone', 'out/plain', ONE, ''], ['no preload, compositor gone, fetched anew', 'out/plain', ONE, 'fetch'],
  ] as const) {
    let down: RegExp | null = first;
    const began = Date.now();
    const log = (line: string): void => console.log(`${what} | ${((Date.now() - began) / 1000).toFixed(2)} ${line}`);
    const server = createServer((ask, answer) => {
      const path = (ask.url ?? '/').split('?')[0]!;
      const no = down !== null && down.test(path);
      if (path !== '/') log(`${no ? 'DROPPED' : 'served'} ${ask.url}`);
      if (no) { ask.socket.destroy(); return; }
      const file = `${dir}${path === '/' ? '/index.html' : path}`;
      if (!existsSync(file)) { answer.writeHead(404).end(); return; }
      answer.writeHead(200, { 'content-type': TYPES[file.split('.').pop()!] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(readFileSync(file));
    });
    await new Promise<void>((done) => { server.listen(5190, '127.0.0.1', done); });
    const browser = await webkit.launch();
    const page = await browser.newPage();
    page.on('framenavigated', () => log('NAVIGATED'));
    page.on('console', (message) => log(`console ${message.text().slice(0, 200)}`));
    await page.goto('http://127.0.0.1:5190/');
    await page.waitForSelector('canvas#front');
    await page.waitForTimeout(first === ONE ? 300 : 0);
    log('the whole line goes');
    down = /./;
    await page.waitForTimeout(4000);
    log('the line is back');
    down = null;
    const compositor = `/assets/${execFileSync('ls', [`${dir}/assets`], { encoding: 'utf8' }).split('\n').find((f) => /^compositor.*js$/.test(f))}`;
    const game = `/assets/${execFileSync('ls', [`${dir}/assets`], { encoding: 'utf8' }).split('\n').find((f) => /^game.*js$/.test(f))}`;
    const cured = async (): Promise<void> => {
      if (cure === 'import') await page.addScriptTag({ type: 'module', content: `import('${compositor}').then(() => console.log('in a module: came'), (e) => console.log('in a module: ' + e));` });
      if (cure.startsWith('fetch')) await page.evaluate(async (urls) => { for (const url of urls) await (await fetch(url, { cache: 'reload' })).arrayBuffer(); }, cure === 'fetch' ? [compositor] : [compositor, game]);
    };
    await cured();
    const came = await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined, undefined, { timeout: 25_000 }).then(() => true, () => false);
    log(`THE GAME CAME: ${came}`);
    await browser.close();
    await new Promise((done) => { server.close(done); server.closeAllConnections(); });
  }
});

test('the font', async () => {
  const browser = await webkit.launch();
  const { page } = await open(browser, '?start=flat-test');
  const say = async (what: string): Promise<void> => {
    console.log(`font ${what}: ${JSON.stringify(await page.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d')!;
      const face = [...document.fonts].map((f) => f.status);
      const check = document.fonts.check('16px DeepholmMono');
      ctx.font = '16px DeepholmMono';
      const wide = [ctx.measureText('iiii').width];
      return { face, check, wide, after: [...document.fonts].map((f) => f.status) };
    }))}`);
  };
  await say('at the start');
  await page.keyboard.press('>');
  await say('after a key');
  await page.screenshot({ path: 'out/browsers/probe.png' });
  await say('after a screenshot');
  await page.waitForTimeout(500);
  await say('half a second later');
  await page.addStyleTag({ content: 'p { color: red; }' });
  await say('after a style sheet');
  await page.waitForTimeout(500);
  await say('half a second later');
  await browser.close();
});
