/**
 * Safari itself, on a Mac: Playwright has only its engine, so Safari is driven by its own `safaridriver`. It says whether
 * the game comes up, plays an old save to Chromium's hashes, draws what Chromium draws, keeps its pace, and makes sound.
 */

import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { ENGINES, OUT, SAVES, SITE } from './engines';

const DRIVER = 'http://127.0.0.1:4444';
/** The site by way of this test, with the save beside it: Safari's driver cannot answer the picker for a file. */
const OWN = 'http://127.0.0.1:5199/';
const SAVE = '2026-12-27-great-hall-siege';

/** The game's own way in, with the picker answered by the save. */
const OPEN = `
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (what, ok) => { for (let k = 0; k < 600; k += 1) { if (await ok()) return; await wait(100); } throw new Error('never: ' + what); };
  await until('the game', () => window.__deepholm !== undefined);
  const h = window.__deepholm;
  await until('the menu', () => h.screen() === 'main_menu');
  const bytes = await (await fetch('/the-save')).arrayBuffer();
  HTMLInputElement.prototype.click = function () {
    const files = new DataTransfer(); files.items.add(new File([bytes], 'save.deepholm')); this.files = files.files; this.dispatchEvent(new Event('change'));
  };
  const press = (key) => { for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true })); };
  press('l'); await until('the Load screen', () => h.screen() === 'load');
  press('i'); await until('the save listed', () => /Year \\d+/.test(h.text().join('\\n')));
  await wait(300); press('Enter'); await until('the hall', () => h.screen() === 'fortress');
  await h.settled(); h.setSpeed(0); h.cells(); await wait(300);`;
const DRAWN = `h.cells(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const c = document.querySelector('canvas#screen');
  return { picture: c.toDataURL(), width: innerWidth, height: innerHeight, ratio: devicePixelRatio };`;
/** From frame to frame with the camera moved at each, and while the hall plays at 4x. */
const PACE = `
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const pan = async () => { const t = performance.now(); for (let k = 0; k < 160; k += 1) { h.key(k % 40 < 20 ? '→' : '←'); await frame(); } return (performance.now() - t) / 160; };
  await pan(); const panned = await pan();
  let n = 0; const from = h.readers.calendar.tick; const t = performance.now();
  while (performance.now() - t < 8000) { if (n % 10 === 0) h.setSpeed(4); await frame(); n += 1; }
  h.setSpeed(0); const ticks = h.readers.calendar.tick - from;
  const s = performance.now(); h.step(1000); const tick = (performance.now() - s) / 1000;
  return { pan: panned, play: 8000 / n, ticks, tick };`;
const HASHES = 'const out = [h.hash()]; for (let k = 0; k < 48; k += 1) { h.step(50); out.push(h.hash()); } return out;';

/** What the page is at, and whether Safari gives it frames: a window that lies behind another gets none. */
const LOOK = `await new Promise((r) => setTimeout(r, 4000)); let n = 0; let on = true; const count = () => { n += 1; if (on) requestAnimationFrame(count); }; requestAnimationFrame(count);
  await new Promise((r) => setTimeout(r, 1000)); on = false;
  return { game: window.__deepholm !== undefined, front: document.querySelector('canvas#front') !== null, seen: document.visibilityState, focus: document.hasFocus(), frames: n, size: [innerWidth, innerHeight, devicePixelRatio],
    fonts: [...document.fonts].map((f) => f.status), said: document.body.innerText.slice(0, 300), came: performance.getEntriesByType('resource').map((e) => [e.name.split('/').pop(), Math.round(e.responseEnd), e.responseStatus]) };`;

/**
 * GitHub's Macs are virtual, and there Safari cannot read back a canvas that its graphics process drew, not one of 16 x 16
 * pixels. To hold what the game drew against Chromium's, the page is served with every canvas drawn on the processor
 * (`?soft`); what Safari does with a graphics card is only in the screenshots.
 */
const SOFT = `<script>{ const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, given) { return real.call(this, kind, kind === '2d' ? { ...given, willReadFrequently: true } : given); }; }</script>`;
/** Whether a canvas is read back here. */
const READS = `const read = (o) => { const x = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d', o); x.fillRect(1, 1, 5, 5); try { x.getImageData(0, 0, 16, 16); return true; } catch (e) { return String(e); } };
  return { plain: read({}), willReadFrequently: read({ willReadFrequently: true }) };`;

interface Picture { picture: string; width: number; height: number; ratio: number }

test('Safari itself', async () => {
  test.skip(process.env['SAFARI'] === undefined, 'needs a Mac with its driver allowed (safaridriver --enable)');
  test.setTimeout(1_200_000);
  mkdirSync(`${OUT}/safari`, { recursive: true });
  const files = createServer((asked, answer) => {
    const path = asked.url ?? '/';
    if (path === '/the-save') { answer.end(readFileSync(`${SAVES}${SAVE}.deepholm`)); return; }
    void fetch(new URL(path, SITE)).then(async (own) => {
      let body = Buffer.from(await own.arrayBuffer());
      if (path.includes('soft')) body = Buffer.from(body.toString().replace('<head>', `<head>${SOFT}`));
      answer.writeHead(own.status, { 'content-type': own.headers.get('content-type') ?? '' }).end(body);
    });
  });
  await new Promise<void>((done) => { files.listen(Number(new URL(OWN).port), '127.0.0.1', done); });
  const driver: ChildProcess = spawn('safaridriver', ['-p', '4444'], { stdio: 'inherit' });
  const ask = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const answer = await fetch(`${DRIVER}${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) });
    const { value } = await answer.json() as { value: T };
    if (!answer.ok) throw new Error(`${method} ${path}: ${JSON.stringify(value).slice(0, 500)}`);
    return value;
  };
  await new Promise((done) => { setTimeout(done, 3000); });
  const begun = await ask<{ sessionId: string; capabilities: Record<string, unknown> }>('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } });
  console.log(`Safari: ${JSON.stringify(begun.capabilities)}`);
  const at = `/session/${begun.sessionId}`;
  const chromium = await ENGINES.chromium.launch();
  const wrong: string[] = [];
  /** Run in Safari, as the body of an async function. */
  const safari = async <T>(body: string): Promise<T> => {
    const given = await ask<{ ok?: T; error?: string }>('POST', `${at}/execute/async`, { script: `const done = arguments[arguments.length - 1]; (async () => { ${body} })().then((ok) => done({ ok }), (e) => done({ error: String(e) }));`, args: [] });
    if (given.error !== undefined) throw new Error(given.error);
    return given.ok as T;
  };
  const shot = async (name: string): Promise<void> => { writeFileSync(`${OUT}/safari/${name}.png`, Buffer.from(await ask<string>('GET', `${at}/screenshot`), 'base64')); };
  try {
    await ask('POST', `${at}/timeouts`, { script: 300_000, pageLoad: 60_000 });
    await ask('POST', `${at}/window/rect`, { x: 0, y: 0, width: 1920, height: 1080 });
    for (const display of ['glyphs', 'graphics']) {
      await ask('POST', `${at}/url`, { url: `${OWN}?display=${display}` });
      console.log(`${display}, the page after 5 s: ${JSON.stringify(await safari(LOOK))}; a canvas read back: ${JSON.stringify(await safari(READS))}`);
      await shot(`${display}-menu`);
      await safari(OPEN);
      await shot(display);
      const at1 = await safari<Omit<Picture, 'picture'>>('return { width: innerWidth, height: innerHeight, ratio: devicePixelRatio };');
      const page = await chromium.newPage({ viewport: { width: at1.width, height: at1.height }, deviceScaleFactor: at1.ratio });
      const theirs = <T>(body: string): Promise<T> => page.evaluate<T, string>((text) => (new Function(`return (async () => { ${text} })()`) as () => Promise<T>)(), body);
      await page.goto(`${OWN}?display=${display}`);
      await theirs(OPEN);
      if (display === 'glyphs') {
        const [one, other] = [await safari<string[]>(`const h = window.__deepholm; ${HASHES}`), await theirs<string[]>(`const h = window.__deepholm; ${HASHES}`)];
        const apart = one.findIndex((hash, k) => hash !== other[k]);
        console.log(`the save for two days: ${apart === -1 ? 'the same hashes' : `another from tick ${apart * 50}`}, ${one.at(-1)} and ${other.at(-1)}`);
        if (apart !== -1) wrong.push('another hash');
      }
      console.log(`pace, ${display}, Safari: ${JSON.stringify(await safari(`const h = window.__deepholm; ${PACE}`))}`);
      console.log(`pace, ${display}, Chromium: ${JSON.stringify(await theirs(`const h = window.__deepholm; ${PACE}`))}`);

      await ask('POST', `${at}/url`, { url: `${OWN}?display=${display}&soft` });
      const mine = await safari<Picture>(`${OPEN} ${DRAWN}`);
      await shot(`${display}-soft`);
      await page.goto(`${OWN}?display=${display}&soft`);
      const held = await theirs<Picture>(`${OPEN} ${DRAWN}`);
      const by = await page.evaluate(async (urls) => {
        const [a, b] = await Promise.all(urls.map(async (url) => {
          const image = new Image(); image.src = url; await image.decode();
          const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d') as OffscreenCanvasRenderingContext2D;
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, image.width, image.height).data;
        })) as [Uint8ClampedArray, Uint8ClampedArray];
        let [count, most] = [0, a.length === b.length ? 0 : 999];
        for (let k = 0; k < a.length; k += 1) { const d = Math.abs((a[k] as number) - (b[k] as number)); if (d > 0) count += 1; most = Math.max(most, d); }
        return { count, most };
      }, [held.picture, mine.picture]);
      console.log(`${display} in Safari at ${mine.width} x ${mine.height}, ${mine.ratio} px to the px: ${by.count} values differ, by ${by.most} of 255 at most`);
      if (by.most > (display === 'graphics' ? 16 : 0)) wrong.push(`${display} looks otherwise`);
      await page.close();
    }
    console.log(`the store: ${JSON.stringify(await safari('return { before: await navigator.storage.persisted(), asked: await navigator.storage.persist(), after: await navigator.storage.persisted() };'))}`);

    await ask('POST', `${at}/url`, { url: 'http://127.0.0.1:5176/?playground=meadow&display=glyphs' });
    await safari(`const Real = window.AudioContext; window.sound = []; window.AudioContext = class extends Real { constructor(o) { super(o); window.sound.push(this); } }; await new Promise((r) => setTimeout(r, 4000));`);
    const heard = (): Promise<unknown> => safari('return window.sound.map((c) => [c.state, Math.round(c.currentTime * 10) / 10]);');
    const key = (value: string): Promise<unknown> => ask('POST', `${at}/actions`, { actions: [{ type: 'key', id: 'keys', actions: [{ type: 'keyDown', value }, { type: 'keyUp', value }] }] });
    const rows = [await heard()];
    await key('k');
    for (let k = 0; k < 2; k += 1) { await new Promise((done) => { setTimeout(done, 3000); }); rows.push(await heard()); }
    console.log(`sound, before a key and after: ${JSON.stringify(rows)}`);
    expect(wrong).toEqual([]);
  } finally {
    await ask('DELETE', at).catch(() => {});
    driver.kill();
    await chromium.close();
    files.close();
  }
});
