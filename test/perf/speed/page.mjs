// NOT FOR MASTER: t-speed-1230. The game in Chromium: node page.mjs <test dist> <save> <mode> <ticks> <side> <pass> <out.jsonl>
// mode: "ticks[-hearth|-calm][-m]": each tick with all that the interface hears of it, and a frame after every second one; -hearth raises the alert at tick 60, -m has the Military page open.
//       "season": speed 4 from the save for <ticks> ms, the gaps between frames.
import http from 'node:http';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { chromium } from '@playwright/test';
const [dist, save, mode, span, side, pass, out] = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf' };
const server = http.createServer((q, r) => {
  const file = join(dist, decodeURIComponent((q.url ?? '/').split('?')[0]).replace(/\/$/, '/index.html'));
  if (!existsSync(file)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  r.end(readFileSync(file));
});
await new Promise((d) => server.listen(0, '127.0.0.1', d));
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/?display=graphics`);
await page.waitForFunction(() => window.__deepholm?.screen() === 'main_menu');
await page.keyboard.press('l');
await page.waitForFunction(() => window.__deepholm.screen() === 'load');
const chooser = page.waitForEvent('filechooser');
await page.evaluate(() => window.__deepholm.key('i'));
await (await chooser).setFiles(save);
await page.waitForFunction(() => window.__deepholm.text().some((l) => l.includes(' · ')));
await page.waitForTimeout(500);
await page.evaluate(() => window.__deepholm.key('Enter'));
await page.waitForFunction(() => window.__deepholm.screen() === 'fortress');
await page.evaluate(() => window.__deepholm.setSpeed(0));
await page.waitForTimeout(1500);
let row;
if (mode === 'season') {
  row = await page.evaluate((ms) => new Promise((done) => {
    const h = window.__deepholm; const g = []; const from = h.readers.calendar.tick;
    let last = performance.now(); const start = last;
    h.setSpeed(4);
    const f = () => { const n = performance.now(); g.push([Math.round((n - last) * 10) / 10, h.readers.calendar.tick - from]); last = n; if (n - start < ms) requestAnimationFrame(f); else { const s = g.map((x) => x[0]).sort((a, b) => a - b); done({ frames: g.length, ticks: h.readers.calendar.tick - from, median: s[s.length >> 1], longest: [...g].sort((a, b) => b[0] - a[0]).slice(0, 8), asked: h.screen() }); } };
    requestAnimationFrame(f);
  }), Number(span));
} else {
  if (mode.endsWith('-m')) await page.evaluate(() => window.__deepholm.key('m'));
  row = await page.evaluate(async ([n, hearth, calm]) => {
    const h = window.__deepholm; const ticks = []; const frames = [];
    if (calm || hearth) h.submit({ type: 'SetAlert', level: 'calm' });
    for (let k = 0; k < n; k += 1) {
      if (hearth && k === 60) h.submit({ type: 'SetAlert', level: 'hearth' });
      if (h.screen() !== 'fortress') h.key('Escape');
      let t = performance.now(); h.host.step(1); ticks.push(Math.round((performance.now() - t) * 100) / 100);
      if (k % 2 === 1) { t = performance.now(); h.step(0); frames.push(Math.round((performance.now() - t) * 100) / 100); }
      if (k % 8 === 7) await new Promise((d) => requestAnimationFrame(() => setTimeout(d, 0)));
    }
    return { ticks, frames, screen: h.screen(), hash: h.hash() };
  }, [Number(span), mode.includes('-hearth'), mode.includes('-calm')]);
}
appendFileSync(out, `${JSON.stringify({ save: basename(save, '.deepholm'), mode, side, pass: Number(pass), ...row })}\n`);
const mean = (l) => (l.reduce((a, b) => a + b, 0) / l.length).toFixed(2);
console.log(side, pass, basename(save), mode, row.ticks?.length ? `tick mean ${mean(row.ticks)} longest ${Math.max(...row.ticks)}, frame mean ${mean(row.frames)} longest ${Math.max(...row.frames)}` : JSON.stringify(row));
await browser.close();
server.close();
