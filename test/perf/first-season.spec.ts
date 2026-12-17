/**
 * T-1319: the game's frames in its first season, as a new player has them (performance-budget.md
 * § Rendering budget): the release build (the test build, `vite preview`) in graphics mode at
 * 1920 × 1080, play-test 22's world and site (Widerun, a grassland by a brook) embarked with the
 * Balanced preset, a stair shaft and a 20 × 7 hall dug six levels below the wagon, the trees round it
 * chopped and a grass fire lit near it, the game at 4× at zoom 1, the whole fortress in view. The
 * page times every animation frame, and the sim's ticks, over a minute at the surface and one at the
 * hall's level; each window's 95th percentile is held under `FIRST_SEASON_P95_MS`. Run by
 * measure.yml's `graphics` suite (`playwright.perf.config.ts`); with `GRAPHICS_TRACE` set, Chromium is
 * traced (with `GRAPHICS_PROFILE`, V8's CPU profile too) and the long frames' events and functions are
 * reported. With `GRAPHICS_FRAME_OUT` set, the figures are written beside it (`-first-season.json`).
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { TileKind } from '../../src/core/map3d';
import { embarkNow, findEmbarkableRegion, generateWorld, moveCursorTo, screenOf, textOf } from '../e2e/helpers';
import { eventsIn, marked, profileIn, type TraceEvent } from './first-season-trace';

/** The release build's server (`playwright.perf.config.ts`). */
const RELEASE = 'http://127.0.0.1:5177';
/** A frame the page marks on its timeline, ms. */
const LONG_FRAME_MS = 50;
/** Each window's length, ms of wall time. */
const WINDOW_MS = Number(process.env['FIRST_SEASON_WINDOW_MS'] ?? 60_000);
/** The embark site, by its region's name. */
const SITE = process.env['FIRST_SEASON_SITE'] ?? 'Widerun';
/** The hall's depth below the surface, levels. */
const DEPTH = Number(process.env['FIRST_SEASON_DEPTH'] ?? 6);
/** The grass fire: this many burnable tiles near the wagon set alight, one in `FIRE_SPACING` along each ring. */
const FIRES = Number(process.env['FIRST_SEASON_FIRE'] ?? 12);
const FIRE_SPACING = Number(process.env['FIRST_SEASON_FIRE_SPACING'] ?? 7);
/** Each window's 95th percentile frame is held under this, ms: two frames at 60 Hz. */
const FIRST_SEASON_P95_MS = 33;

interface WindowTimes {
  readonly name: string;
  readonly frames: number;
  readonly median: number;
  readonly p95: number;
  readonly max: number;
  readonly over33: number;
  readonly over100: number;
  readonly ticksPerSecond: number;
  /** The frames over 100 ms, in order, ms. */
  readonly long: readonly number[];
}

async function call<T>(page: Page, body: string): Promise<T> {
  return page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
}

const pct = (sorted: readonly number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] as number;

/** Time the page's animation frames and the sim's ticks for `ms` of wall time. */
async function timeWindow(page: Page, name: string, ms: number): Promise<WindowTimes> {
  const r = await page.evaluate(
    ({ ms, name, long }) =>
      new Promise<{ frames: number[]; ticks: number }>((resolve) => {
        const h = (window as unknown as { __deepholm: { readers: { calendar: { tick: number } }; setSpeed(speed: number): void } }).__deepholm;
        const frames: number[] = [];
        const tick0 = h.readers.calendar.tick;
        const start = performance.now();
        let prev = start;
        const loop = (): void => {
          const now = performance.now();
          const d = now - prev;
          frames.push(d);
          if (d > long) performance.measure(`long frame: ${name} ${frames.length}`, { start: prev, end: now });
          prev = now;
          // A danger pauses the game (the grass fire does): the player runs it on at once.
          if (frames.length % 30 === 0) h.setSpeed(4);
          if (now - start >= ms) resolve({ frames, ticks: h.readers.calendar.tick - tick0 });
          else requestAnimationFrame(loop);
        };
        requestAnimationFrame(() => {
          prev = performance.now();
          requestAnimationFrame(loop);
        });
      }),
    { ms, name, long: LONG_FRAME_MS },
  );
  const s = [...r.frames].sort((a, b) => a - b);
  const total = r.frames.reduce((a, b) => a + b, 0);
  return {
    name,
    frames: r.frames.length,
    median: pct(s, 0.5),
    p95: pct(s, 0.95),
    max: s[s.length - 1] ?? 0,
    over33: r.frames.filter((f) => f > 33.4).length,
    over100: r.frames.filter((f) => f > 100).length,
    ticksPerSecond: (r.ticks * 1000) / total,
    long: r.frames.filter((f) => f > 100).map((f) => Math.round(f)),
  };
}

test('T-1319 the first season in graphics, digging and chopping at 4×', async ({ page, browser }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await generateWorld(page, 'deep-pt22-1', `${RELEASE}/?display=graphics`);
  // Play-test 22's site, Widerun (a grassland by a brook under a hill), by its name.
  const site = await call<number>(page, `const r = h.readers.world.regions().find((x) => x.name === ${JSON.stringify(SITE)}); return r === undefined ? -1 : r.id;`);
  if (site >= 0) await moveCursorTo(page, site);
  if (!(await textOf(page)).includes('Wealth')) await findEmbarkableRegion(page);
  await expect.poll(() => textOf(page)).toContain('Wealth');
  await page.keyboard.press('Enter');
  await expect.poll(() => screenOf(page)).toBe('embark');
  await page.keyboard.press('p');
  await expect.poll(() => textOf(page)).toContain('Balanced');
  await page.keyboard.press('Enter');
  await embarkNow(page);
  await expect.poll(() => screenOf(page), { timeout: 120_000 }).toBe('fortress');
  expect(await call<string>(page, 'return h.display();')).toBe('graphics');

  // A newcomer's first orders: a stair shaft beside the wagon, a 20 × 7 hall at its foot, the trees within 16 tiles chopped.
  const plan = await call<{ stair: number[]; hall: number; chop: number; zoom: number; z: number }>(
    page,
    `
    const map = h.readers.map;
    const wagon = h.host.headless.arrival.wagon;
    let found = null;
    for (let r = 3; r <= 14 && found === null; r += 1) {
      for (let y = wagon.y - r; y <= wagon.y + r && found === null; y += 1) for (let x = wagon.x - r; x <= wagon.x + r && found === null; x += 1) {
        if (Math.max(Math.abs(x - wagon.x), Math.abs(y - wagon.y)) !== r || x < 3 || y < 5 || x > map.w - 24 || y > map.h - 6) continue;
        const z = map.columnSurfaceZ(x, y);
        if (map.kindAt(map.index(x, y, z)) !== ${TileKind.Floor}) continue;
        const hall = [];
        for (let dy = -3; dy <= 3; dy += 1) for (let dx = 1; dx <= 20; dx += 1) {
          const t = map.index(x + dx, y + dy, z - ${DEPTH});
          if (map.kindAt(t) === ${TileKind.Wall}) hall.push(t);
        }
        if (hall.length < 120) continue;
        found = { x, y, z, hall };
      }
    }
    if (found === null) throw new Error('no place for the hall');
    h.submit({ type: 'DesignateStairwell', x: found.x, y: found.y, zTop: found.z, zBottom: found.z - ${DEPTH}, priority: 4 });
    h.submit({ type: 'Designate', kind: 'dig', priority: 4, tiles: found.hall });
    const chop = [];
    for (let y = wagon.y - 16; y <= wagon.y + 16; y += 1) for (let x = wagon.x - 16; x <= wagon.x + 16; x += 1) {
      if (!map.inBounds(x, y, 0)) continue;
      const z = map.columnSurfaceZ(x, y);
      const t = map.index(x, y, z);
      if (map.kindAt(t) === ${TileKind.Tree}) chop.push(t);
    }
    if (chop.length > 0) h.submit({ type: 'Designate', kind: 'chop', priority: 4, tiles: chop });
    h.setSpeed(4);
    const v = h.isoView();
    return { stair: [found.x, found.y, found.z], hall: found.hall.length, chop: chop.length, zoom: v.zoom, z: v.z };
    `,
  );
  // The whole fortress in view: zoom 1 (the `Auto` zoom of the map at 1920 × 1080 is 2).
  for (let k = 0; k < 4 && (await call<number>(page, 'return h.isoView().zoom;')) > 1; k += 1) await page.keyboard.press('Control+ArrowDown');
  plan.zoom = await call<number>(page, 'return h.isoView().zoom;');
  console.log(`first season at ${SITE} (region ${site}): stair at ${plan.stair.join(',')}, ${plan.hall} hall tiles to dig, ${plan.chop} trees to chop; the view at z ${plan.z}, zoom ${plan.zoom}`);

  const trace = (process.env['GRAPHICS_TRACE'] ?? '') !== '';
  const profile = (process.env['GRAPHICS_PROFILE'] ?? '') !== '';
  if (trace || profile) await browser.startTracing(page, { categories: ['blink.user_timing', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'disabled-by-default-v8.gc', 'gpu', 'cc', ...(profile ? ['disabled-by-default-v8.cpu_profiler'] : [])] });
  // A grass fire, as play-test 22 had in its first spring.
  const lit = await call<number>(page, `
    const g = h.host.headless; const at = g.arrival.wagon; const map = g.map;
    const fire = g.world.scheduler.byId('05').fire;
    let n = 0;
    for (let r = 3; r <= 30 && n < ${FIRES}; r += 1) for (let dy = -r; dy <= r && n < ${FIRES}; dy += 1) for (let dx = -r; dx <= r && n < ${FIRES}; dx += 1) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || (dx + dy) % ${FIRE_SPACING} !== 0 || !map.inBounds(at.x + dx, at.y + dy, at.z)) continue;
      const i = map.index(at.x + dx, at.y + dy, at.z);
      if (fire.burnableTile(i)) { fire.pendingIgnite.add(i); n += 1; }
    }
    return n;`);
  // Keys pressed before the windows (a panel open, as a player has one): FIRST_SEASON_KEYS, space-separated.
  for (const k of (process.env['FIRST_SEASON_KEYS'] ?? '').split(' ').filter((x) => x !== '')) await page.keyboard.press(k);
  const windows: WindowTimes[] = [];
  windows.push(await timeWindow(page, 'surface', WINDOW_MS));
  // The hall's level.
  for (let k = 0; k < DEPTH; k += 1) await page.keyboard.press('<');
  windows.push(await timeWindow(page, 'hall', WINDOW_MS));
  const state = await call<{ day: number; z: number }>(page, 'return { day: h.readers.calendar.dayOfYear, z: h.isoView().z };');
  for (const w of windows) {
    console.log(`  ${w.name}: ${w.frames} frames, median ${w.median.toFixed(1)} / p95 ${w.p95.toFixed(1)} / max ${w.max.toFixed(0)} ms; over 33 ms ${w.over33}, over 100 ms ${w.over100}; ${w.ticksPerSecond.toFixed(1)} ticks a second${w.long.length === 0 ? '' : `; the frames over 100 ms: ${w.long.join(', ')}`}`);
  }
  console.log(`  ${lit} tiles set alight; at the end: day ${state.day} of the year, the view at z ${state.z}`);
  if (trace || profile) {
    const events = (JSON.parse((await browser.stopTracing()).toString('utf8')) as { traceEvents: TraceEvent[] }).traceEvents;
    const spans = marked(events, 'long frame: ');
    console.log(eventsIn(events, spans).join('\n'));
    if (profile) {
      console.log(profileIn(events, spans, 'the long frames').join('\n'));
      const longest = [...spans].sort((a, b) => b.t1 - b.t0 - (a.t1 - a.t0)).slice(0, 3);
      for (const s of longest) console.log(profileIn(events, [s], `${s.name} (${((s.t1 - s.t0) / 1000).toFixed(0)} ms)`, 15).join('\n'));
    }
  }
  const out = process.env['GRAPHICS_FRAME_OUT'];
  if (out !== undefined && out !== '') {
    const path = out.replace(/\.json$/, '-first-season.json');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify({ plan, windows }, null, 2)}\n`, 'utf8');
  }
  expect(errors).toEqual([]);
  for (const w of windows) expect(w.p95, `the ${w.name} window's 95th percentile frame`).toBeLessThan(FIRST_SEASON_P95_MS);
});
