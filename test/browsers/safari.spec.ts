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
/** The save, at an address the page may read: Safari's driver cannot answer the picker for a file. */
const SAVE_PORT = 5199;
const SAVE = '2026-12-27-great-hall-siege';

/** The game's own way in, with the picker answered by the save. */
const OPEN = `
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (what, ok) => { for (let k = 0; k < 600; k += 1) { if (await ok()) return; await wait(100); } throw new Error('never: ' + what); };
  await until('the game', () => window.__deepholm !== undefined);
  const h = window.__deepholm;
  await until('the menu', () => h.screen() === 'main_menu');
  const bytes = await (await fetch('http://127.0.0.1:${SAVE_PORT}/')).arrayBuffer();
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

/** The page's first script run once more with an ear at whatever can say that a thing is in an invalid state. */
const WHY = `
  const told = []; const store = [];
  const ear = (proto, name) => { const real = proto[name]; if (typeof real !== 'function') return; proto[name] = function (...args) {
    try { return real.apply(this, args); } catch (e) { told.push([name, String(e), args.map((a) => a && a.tagName ? a.tagName + ' ' + a.width + 'x' + a.height : String(a).slice(0, 60)), String(e.stack || new Error().stack).slice(0, 900)]); throw e; } }; };
  for (const proto of [CanvasRenderingContext2D.prototype, HTMLCanvasElement.prototype, IDBDatabase.prototype, IDBObjectStore.prototype, IDBFactory.prototype, IDBTransaction.prototype, FontFaceSet.prototype, document])
    for (const name of Object.getOwnPropertyNames(proto === document ? Document.prototype : proto)) { const d = Object.getOwnPropertyDescriptor(proto === document ? Document.prototype : proto, name); if (d && typeof d.value === 'function' && name !== 'constructor') ear(proto === document ? Document.prototype : proto, name); }
  const open = indexedDB.open('probe', 1);
  await new Promise((r) => { open.onupgradeneeded = () => { open.result.createObjectStore('s'); store.push('made'); }; open.onsuccess = () => { store.push('open'); r(); }; open.onerror = () => { store.push('failed ' + open.error); r(); }; setTimeout(() => { store.push('late'); r(); }, 5000); });
  try { const tx = open.result.transaction('s', 'readwrite'); tx.objectStore('s').put(1, 'a'); await new Promise((r, no) => { tx.oncomplete = r; tx.onabort = () => no(tx.error); }); store.push('written'); } catch (e) { store.push('' + e); }
  document.body.innerHTML = '<canvas id="screen"></canvas>';
  const from = performance.getEntriesByType('resource').find((e) => /index-.*js$/.test(e.name)).name;
  const late = []; window.addEventListener('unhandledrejection', (e) => late.push(String(e.reason) + ' ' + String(e.reason && e.reason.stack).slice(0, 900)));
  await import(from + '?again').catch((e) => late.push('import ' + e));
  await new Promise((r) => setTimeout(r, 4000));
  return { told, store, late, said: document.body.innerText.slice(0, 300), game: window.__deepholm !== undefined };`;

interface Picture { picture: string; width: number; height: number; ratio: number }

test('Safari itself', async () => {
  test.skip(process.env['SAFARI'] === undefined, 'needs a Mac with its driver allowed (safaridriver --enable)');
  test.setTimeout(1_200_000);
  mkdirSync(`${OUT}/safari`, { recursive: true });
  const files = createServer((_, answer) => { answer.writeHead(200, { 'access-control-allow-origin': '*' }).end(readFileSync(`${SAVES}${SAVE}.deepholm`)); });
  await new Promise<void>((done) => { files.listen(SAVE_PORT, '127.0.0.1', done); });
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
      await ask('POST', `${at}/url`, { url: `${SITE}?display=${display}` });
      for (let k = 0; k < 4; k += 1) console.log(`${display}, the page ${k * 5} s after it was opened: ${JSON.stringify(await safari(LOOK))}`);
      await shot(`${display}-start`);
      if (!await safari<boolean>('return window.__deepholm !== undefined;')) console.log(`why it does not come: ${JSON.stringify(await safari(WHY), null, 1)}`);
      const own = await safari<Picture>(`${OPEN} ${DRAWN}`);
      await shot(display);
      const page = await chromium.newPage({ viewport: { width: own.width, height: own.height }, deviceScaleFactor: own.ratio });
      await page.goto(`${SITE}?display=${display}`);
      const theirs = await page.evaluate<Picture, string>((body) => (new Function(`return (async () => { ${body} })()`) as () => Promise<Picture>)(), `${OPEN} ${DRAWN}`);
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
      }, [theirs.picture, own.picture]);
      console.log(`${display} in Safari at ${own.width} x ${own.height}, ${own.ratio} px to the px: ${by.count} values differ, by ${by.most} of 255 at most`);
      if (by.most > (display === 'graphics' ? 16 : 0)) wrong.push(`${display} looks otherwise`);
      const again = `const h = window.__deepholm; ${PACE}`;
      if (display === 'glyphs') {
        const [one, other] = [await safari<string[]>(`const h = window.__deepholm; ${HASHES}`), await page.evaluate<string[], string>((body) => (new Function(`return (async () => { ${body} })()`) as () => Promise<string[]>)(), `const h = window.__deepholm; ${HASHES}`)];
        const apart = one.findIndex((hash, k) => hash !== other[k]);
        console.log(`the save for two days: ${apart === -1 ? 'the same hashes' : `another from tick ${apart * 50}`}, ${one.at(-1)} and ${other.at(-1)}`);
        if (apart !== -1) wrong.push('another hash');
      }
      console.log(`pace, ${display}, Safari: ${JSON.stringify(await safari(again))}`);
      console.log(`pace, ${display}, Chromium: ${JSON.stringify(await page.evaluate((body) => (new Function(`return (async () => { ${body} })()`) as () => Promise<unknown>)(), again))}`);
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
