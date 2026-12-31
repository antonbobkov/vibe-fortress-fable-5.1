/**
 * T-1901: what the art costs a player who opens the page (performance-budget.md § Rendering budget), run by measure.yml's
 * `graphics` suite in the release build (the test build, `vite preview`), graphics mode, 1920 × 1080, a grown fortress the
 * newest save. The page is opened, and Continue chosen:
 *
 * - `at once`: as soon as the menu is up, with the browser's cache empty and full, from a disk and on a line of 1 MB a second;
 * - `after a while`: when the menu has been looked at for `LOOKED_MS`.
 *
 * Each time: when the menu was up, from the choice to the hall's first picture, the art's part of it (`spriteAtlas().ms`),
 * the longest stop of the page before and after that picture, and the frames of the `AFTER_MS` that follow, in which the
 * camera is turned round and three levels are gone down and up: the art drawn in each, and how many were long.
 * And in a hall played in glyphs, `F6` pressed for graphics the first time: how long until the picture, and the longest stop.
 * With `ART_START_OUT` set, the figures are written there.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { focusMenu, screenOf } from '../e2e/helpers';

const URL = 'http://127.0.0.1:5177';
const FIXTURE = process.env['ART_START_FIXTURE'] ?? 'reference-fortress.deepholm';
const RUNS = Number(process.env['ART_START_RUNS'] ?? 5);
const LOOKED_MS = 6000;
const AFTER_MS = 6000;
/** The art drawn from the game being ready to the hall's first picture, at most, and in one frame once it is up, ms (performance-budget.md § Rendering budget). */
const ART_FIRST_PICTURE_MS = 150;
const ART_FRAME_WORST_MS = 16;

interface Seen {
  menu: number;
  ready: number;
  chosen: number;
  picture: number;
  /** The art drawn when the game was ready, at the first picture and at the end, and when all of it was, ms. */
  artReady: number;
  artPicture: number;
  artEnd: number;
  whole: number;
  frames: { readonly at: number; readonly took: number; readonly art: number }[];
  stops: { readonly at: number; readonly took: number }[];
}

/** The page's own watch, there before its scripts: it presses `c` when the menu is up (or `wait` ms later). */
function watch(wait: number): void {
  const seen: Seen = { menu: 0, ready: 0, chosen: 0, picture: 0, artReady: 0, artPicture: 0, artEnd: 0, whole: 0, frames: [], stops: [] };
  const w = window as unknown as { __seen: Seen; __deepholm?: { screen(): string; spriteAtlas(): { ms: number; whole?: boolean } | null; isoView(): unknown } };
  w.__seen = seen;
  new PerformanceObserver((list) => { for (const e of list.getEntries()) seen.stops.push({ at: e.startTime, took: e.duration }); }).observe({ type: 'longtask', buffered: true });
  let front = 0;
  let last = performance.now();
  let art = 0;
  const loop = (): void => {
    requestAnimationFrame(loop);
    const h = w.__deepholm;
    const began = performance.now();
    if (seen.menu === 0 && document.querySelector('canvas#front') !== null) {
      front += 1;
      if (front === 3) seen.menu = began;
    }
    if (seen.menu > 0 && seen.chosen === 0 && began >= seen.menu + wait) {
      seen.chosen = began;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
    }
    if (h !== undefined) {
      const stats = h.spriteAtlas();
      const ms = stats === null ? 0 : stats.ms;
      if (seen.ready === 0) { seen.ready = began; seen.artReady = ms; }
      if (stats?.whole === true && seen.whole === 0) seen.whole = began;
      if (seen.picture > 0) seen.frames.push({ at: began, took: began - last, art: ms - art });
      else if (h.screen() === 'fortress') { seen.picture = began; seen.artPicture = ms; }
      art = ms;
      seen.artEnd = ms;
    }
    last = began;
  };
  requestAnimationFrame(loop);
}

/** The fortress in the page's own storage, the newest save. */
async function keep(page: Page): Promise<void> {
  await page.goto(`${URL}/?display=graphics`);
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => screenOf(page)).toBe('main_menu');
  await focusMenu(page);
  await page.keyboard.press('l');
  await expect.poll(() => screenOf(page)).toBe('load');
  const chooser = page.waitForEvent('filechooser');
  await page.evaluate("window.__deepholm.key('i')");
  await (await chooser).setFiles(resolve('test/fixtures', FIXTURE));
  await expect.poll(() => page.evaluate('window.__deepholm.text().filter((l) => l.includes(" · ")).length')).toBeGreaterThan(0);
  await page.evaluate('window.__deepholm.settled()');
}

const middle = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
const most = (xs: readonly number[]): number => Math.max(0, ...xs);

interface Case { readonly name: string; readonly cached: boolean; readonly slow: boolean; readonly wait: number }
const CASES: readonly Case[] = [
  { name: 'at once, nothing cached', cached: false, slow: false, wait: 0 },
  { name: 'at once, cached', cached: true, slow: false, wait: 0 },
  { name: 'at once, nothing cached, 1 MB/s', cached: false, slow: true, wait: 0 },
  { name: 'after a while, cached', cached: true, slow: false, wait: LOOKED_MS },
];

/** `F6` in a hall played in glyphs: ms to the first frame drawn in graphics, and the longest stop of the page until a second after it. */
test('T-1901 graphics wanted for the first time, in a hall played in glyphs', async ({ browser }) => {
  test.setTimeout(600_000);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await keep(await context.newPage());
  const times: number[] = [];
  const stops: number[] = [];
  for (let k = 0; k < RUNS; k += 1) {
    const page = await context.newPage();
    await page.addInitScript(watch, 1000);
    await page.goto(`${URL}/?display=glyphs`);
    await page.waitForFunction(() => (window as unknown as { __seen: Seen }).__seen.picture > 0, undefined, { timeout: 60_000 });
    await page.waitForTimeout(2000);
    const got = await page.evaluate(() => new Promise<{ took: number; stop: number }>((done) => {
      const w = window as unknown as { __seen: Seen; __deepholm: { display(): string } };
      const from = performance.now();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F6', bubbles: true }));
      const loop = (): void => {
        if (w.__deepholm.display() !== 'graphics') { requestAnimationFrame(loop); return; }
        const took = performance.now() - from;
        setTimeout(() => done({ took, stop: Math.max(0, ...w.__seen.stops.filter((s) => s.at >= from).map((s) => s.took)) }), 1000);
      };
      requestAnimationFrame(loop);
    }));
    times.push(got.took);
    stops.push(got.stop);
    await page.close();
  }
  console.log(`F6 from glyphs, the first time: the picture in ${middle(times).toFixed(0)} ms (${times.map((x) => x.toFixed(0)).join(', ')}); the longest stop ${middle(stops).toFixed(0)} ms (${stops.map((x) => x.toFixed(0)).join(', ')})`);
});

test('T-1901 the art at the start, as a player has it', async ({ browser }) => {
  test.setTimeout(1_200_000);
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await keep(await context.newPage());
  const errors: string[] = [];
  const all: { readonly name: string; readonly runs: Seen[] }[] = [];
  for (const c of CASES) {
    const runs: Seen[] = [];
    for (let k = 0; k < RUNS; k += 1) {
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      if (!c.cached) await cdp.send('Network.clearBrowserCache');
      if (c.slow) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 1_000_000, uploadThroughput: 1_000_000 });
      await page.addInitScript(watch, c.wait);
      await page.goto(`${URL}/?display=graphics`);
      await page.waitForFunction(() => (window as unknown as { __seen: Seen }).__seen.picture > 0, undefined, { timeout: 60_000 });
      const began = Date.now();
      await page.waitForTimeout(400);
      for (let k = 0; k < 4; k += 1) { await page.keyboard.press('Control+ArrowRight'); await page.waitForTimeout(500); }
      for (const key of ['<', '<', '<', '>', '>', '>']) { await page.keyboard.press(key); await page.waitForTimeout(400); }
      await page.waitForTimeout(Math.max(0, AFTER_MS - (Date.now() - began)));
      runs.push(await page.evaluate(() => (window as unknown as { __seen: Seen }).__seen));
      await page.close();
    }
    all.push({ name: c.name, runs });
  }
  const f = (n: number): string => n.toFixed(0);
  for (const { name, runs } of all) {
    const after = runs.flatMap((r) => r.frames);
    console.log(`${name}: menu up ${f(middle(runs.map((r) => r.menu)))} ms; Continue to the hall's picture ${f(middle(runs.map((r) => r.picture - r.chosen)))} ms (${runs.map((r) => f(r.picture - r.chosen)).join(', ')}); the game ready at ${f(middle(runs.map((r) => r.ready)))} ms; `
      + `art drawn when ready ${f(middle(runs.map((r) => r.artReady)))}, at the picture ${f(middle(runs.map((r) => r.artPicture)))}, in all ${f(middle(runs.map((r) => r.artEnd)))} ms; all drawn ${f(middle(runs.map((r) => (r.whole > 0 ? r.whole - r.picture : NaN))))} ms after the picture; `
      + `longest stop before the picture ${f(middle(runs.map((r) => most(r.stops.filter((s) => s.at < r.picture).map((s) => s.took)))))} ms, after it ${f(middle(runs.map((r) => most(r.stops.filter((s) => s.at >= r.picture).map((s) => s.took)))))} ms; `
      + `after it ${after.length} frames, ${after.filter((x) => x.took > 33.4).length} over 33 ms, ${after.filter((x) => x.took > 50).length} over 50; art in a frame at most ${most(after.map((x) => x.art)).toFixed(1)} ms, over 8 ms in ${after.filter((x) => x.art > 8).length}`);
  }
  const out = process.env['ART_START_OUT'];
  if (out !== undefined && out !== '') {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(all)}\n`, 'utf8');
  }
  expect(errors).toEqual([]);
  if ((process.env['ART_START_JUDGE'] ?? '1') === '0') return;
  for (const { name, runs } of all) {
    // A player who has looked at the menu waited for none of it: it was drawn meanwhile.
    if (name.startsWith('at once')) expect(middle(runs.map((r) => r.artPicture - r.artReady)), `${name}: the art drawn for the first picture`).toBeLessThanOrEqual(ART_FIRST_PICTURE_MS);
    expect(middle(runs.map((r) => most(r.frames.map((x) => x.art)))), `${name}: the art drawn in one frame`).toBeLessThanOrEqual(ART_FRAME_WORST_MS);
  }
});
