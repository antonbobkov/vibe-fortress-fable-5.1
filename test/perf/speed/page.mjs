// NOT FOR MASTER: t-speed. What a player waits for, by the clock, on a quiet machine: node page.mjs <test dist> <out.jsonl> <side> <pass> <saves dir> [own]
import http from 'node:http';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
const [dist, out, side, pass, fixtures, own] = process.argv.slice(2);
const write = (row) => { appendFileSync(out, `${JSON.stringify({ side, pass: Number(pass), ...row })}\n`); console.log(JSON.stringify({ side, ...row }).slice(0, 400)); };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf' };
let asked = [];
const packed = new Map();
const server = http.createServer((q, r) => {
  const file = join(dist, decodeURIComponent((q.url ?? '/').split('?')[0]).replace(/\/$/, '/index.html'));
  if (!existsSync(file)) { r.writeHead(404).end(); return; }
  const raw = readFileSync(file);
  if (!packed.has(file)) packed.set(file, gzipSync(raw));
  const gz = packed.get(file);
  asked.push({ file: file.replace(/^.*\//, '').replace(/-[\w-]{8}\./, '.'), raw: raw.length, gz: gz.length });
  r.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-encoding': 'gzip' });
  r.end(gz);
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
const fresh = async () => (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const frames = (page) => page.evaluate(() => new Promise((d) => requestAnimationFrame(() => setTimeout(d, 0))));
/** A page with every gap between two frames kept while `__watch` stands. */
const watched = async (page) => page.evaluate(() => {
  const w = window; w.__gaps = []; w.__watch = true; let last = performance.now();
  const f = () => { const n = performance.now(); w.__gaps.push(n - last); last = n; if (w.__watch) requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
const gaps = async (page) => page.evaluate(() => { window.__watch = false; const g = window.__gaps.slice(1); const s = [...g].sort((a, b) => a - b); return { n: g.length, median: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)], worst: s.at(-1), over34: g.filter((x) => x > 34).length, over100: g.filter((x) => x > 100).length, longest: s.slice(-6).map(Math.round) }; });
for (const display of ['graphics', 'glyphs']) for (let k = 0; k < 4; k += 1) {
  asked = [];
  const page = await fresh();
  await page.goto(`${url}?display=${display}`);
  await page.waitForFunction(() => window.__deepholm?.screen() === 'main_menu', undefined, { polling: 'raf' });
  const ms = await page.evaluate(() => performance.now());
  if (k > 0) write({ kind: 'cold', display, ms, files: asked, raw: asked.reduce((a, f) => a + f.raw, 0), gz: asked.reduce((a, f) => a + f.gz, 0) });
  await page.context().close();
}
/** A save brought in, opened, and loaded again three times; then the game runs three seconds. */
async function open(page, save) {
  await page.goto(`${url}?display=graphics`);
  await page.waitForFunction(() => window.__deepholm?.screen() === 'main_menu');
  await page.keyboard.press('l');
  await page.waitForFunction(() => window.__deepholm.screen() === 'load');
  const chooser = page.waitForEvent('filechooser');
  await page.evaluate(() => window.__deepholm.key('i'));
  await (await chooser).setFiles(save);
  await page.waitForFunction(() => window.__deepholm.text().some((l) => l.includes(' · ')));
  await page.waitForTimeout(500);
  const until = `new Promise((d) => { const t = performance.now(); const f = () => window.__deepholm.screen() === 'fortress' ? requestAnimationFrame(() => setTimeout(() => d(performance.now() - t), 0)) : requestAnimationFrame(f); f(); })`;
  const times = [];
  times.push(await page.evaluate(`(() => { window.__deepholm.key('Enter'); return ${until}; })()`));
  await page.keyboard.press('F5');
  await page.waitForTimeout(1500);
  for (let k = 0; k < 3; k += 1) {
    await page.keyboard.press('F9');
    await page.waitForFunction(() => window.__deepholm.screen() === 'confirm');
    times.push(await page.evaluate(`(() => { const t = performance.now(); window.__deepholm.key('y'); return new Promise((d) => setTimeout(() => { void window.__deepholm.settled().then(() => requestAnimationFrame(() => setTimeout(() => d(performance.now() - t), 0))); }, 0)); })()`));
    await page.waitForTimeout(300);
  }
  return times;
}
async function run(save, name, speed = 1, ms = 6000) {
  const page = await fresh();
  try {
    const times = await open(page, save);
    await watched(page);
    await page.evaluate((s) => window.__deepholm.setSpeed(s), speed);
    const from = await page.evaluate(() => window.__deepholm.readers.calendar?.tick ?? 0);
    await page.waitForTimeout(ms);
    const g = await gaps(page);
    const to = await page.evaluate(() => window.__deepholm.readers.calendar?.tick ?? 0);
    write({ kind: 'load', save: name, speed, load: times.map(Math.round), ticks: to - from, frames: g });
  } catch (e) { write({ kind: 'load', save: name, error: String(e.message).split('\n')[0] }); }
  await page.context().close();
}
for (const [f, n] of [['reference-fortress', 'reference'], ['reference-fortress-furniture', 'furniture'], ['siege-late-p4', 'siege-late']]) await run(`${fixtures}/${f}.deepholm`, n);
if (own) {
  for (const n of ['peace', 'siege', 'camp-away', 'hold-away', 'hold-mid', 'film']) for (const speed of [1, 4]) await run(`${own}/${n}.deepholm`, n, speed);
  // The send screen: from the key that opens it to the last trial, and the frames meanwhile. Three places: what each is.
  for (const [n, downs] of [['lair', 0], ['hold', 1], ['steading', 2], ['fourth', 3]]) {
    const page = await fresh();
    try {
      await open(page, `${own}/send.deepholm`);
      await page.keyboard.press('r');
      for (let k = 0; k < downs; k += 1) await page.keyboard.press('ArrowDown');
      await frames(page);
      await watched(page);
      const seen = await page.evaluate(() => new Promise((d) => {
        const t = performance.now(); window.__deepholm.key('Enter');
        const marks = {}; let title = '';
        const f = () => {
          const text = window.__deepholm.text(); const at = performance.now() - t;
          title ||= text[1]?.trim() ?? '';
          const line = text.map((l) => /tried the (\w+) (\d+) times( so far)?/.exec(l)).find((m) => m);
          if (line) { marks.first ??= [at, Number(line[2])]; if (Number(line[2]) >= 12) marks.twelve ??= at; if (!line[3]) { marks.all = [at, Number(line[2])]; d({ title, ...marks }); return; } }
          if (at > 120000) { d({ title, ...marks, late: true, text: text.map((l) => l.slice(90).trim()).filter((l) => l).slice(0, 12) }); return; }
          setTimeout(f, 50);
        };
        f();
      }));
      write({ kind: 'trials', place: n, ...seen, frames: await gaps(page) });
    } catch (e) { write({ kind: 'trials', place: n, error: String(e.message).split('\n')[0] }); }
    await page.context().close();
  }
  // A tale with its film, opened three times, and played.
  const page = await fresh();
  await open(page, `${own}/film.deepholm`);
  await page.keyboard.press('r');
  for (let k = 0; k < 3; k += 1) {
    await watched(page);
    const ms = await page.evaluate(() => new Promise((d) => { const t = performance.now(); window.__deepholm.key('t'); requestAnimationFrame(() => setTimeout(() => d(performance.now() - t), 0)); }));
    await page.waitForTimeout(5000);
    write({ kind: 'tale', k, open: ms, screen: await page.evaluate(() => window.__deepholm.screen()), frames: await gaps(page) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  await page.context().close();
}
await browser.close();
server.close();
