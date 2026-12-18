/**
 * The game's frames while the player moves the map and changes level, as a player has them
 * (performance-budget.md § Rendering budget): the release build (the test build, `vite preview`) in
 * graphics mode at 1920 × 1080, a grown fortress loaded through the Load screen's import, the game
 * running at normal speed. At each zoom (`PAN_ZOOMS`, default 1 2 3), at the save's level and
 * `PAN_DEPTH` levels below it, the page times every animation frame while:
 *
 * - an arrow key is held (the browser's key repeat, a press every `KEY_REPEAT_MS`), each way in turn;
 * - the map is dragged with the middle button, a step every frame;
 * - one `<` and one `>` are pressed, and then `RAPID_PRESSES` of each in quick succession.
 *
 * Each case's frames are reported (median, 95th percentile, the worst, the count over 33 ms), and the
 * level changes' time from the key to the end of the frame that shows the new level. With
 * `GRAPHICS_TRACE` set, Chromium is traced and each kind of case's main-thread work is reported by
 * event (an animation frame, a key or pointer event, a collection, a paint); with `GRAPHICS_PROFILE`,
 * V8's CPU profile of them too. With `PAN_URL` the page is another server's (the dev server's, whose
 * functions keep their names). `PAN_FIXTURES` names the saves (default the reference fortress).
 * With `GRAPHICS_FRAME_OUT` set, the figures are written beside it (`-pan-and-level.json`). With
 * `GRAPHICS_GPU=swiftshader` (playwright.perf.config.ts) the runners draw through a GPU's path on
 * SwiftShader: there the GPU process, the CPU standing in for a GPU, is the bottleneck (frames of
 * seconds with the main thread idle), so it measures nothing a player's GPU does; the stall of a
 * read of a pixel is held off by `test/unit/render/iso/held-finish.test.ts` instead.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { focusMenu, screenOf } from '../e2e/helpers';
import { marked, profileIn, type Span, type TraceEvent } from './first-season-trace';

/** The release build's server (`playwright.perf.config.ts`). */
const URL = process.env['PAN_URL'] ?? 'http://127.0.0.1:5177';
const FIXTURES = (process.env['PAN_FIXTURES'] ?? 'reference-fortress.deepholm').split(' ').filter((f) => f !== '');
const ZOOMS = (process.env['PAN_ZOOMS'] ?? '1 2 3').split(' ').filter((z) => z !== '').map(Number);
/** The places measured at each zoom: the save's level, and `PAN_DEPTH` below it. */
const PLACES = (process.env['PAN_PLACES'] ?? 'surface underground').split(' ').filter((p) => p !== '');
/** Levels below the save's view for the underground cases. */
const DEPTH = Number(process.env['PAN_DEPTH'] ?? 5);
/** The game's speed while measured. */
const SPEED = Number(process.env['PAN_SPEED'] ?? 1);
/** How long each arrow is held, and the drag lasts, ms. */
const HOLD_MS = Number(process.env['PAN_HOLD_MS'] ?? 2500);
/** A held key's repeat interval, ms (Windows' default repeat is about 30 a second). */
const KEY_REPEAT_MS = 33;
/** How long the frames after a held key's release are timed, for the view to stop, ms. */
const SETTLE_MS = Number(process.env['PAN_SETTLE_MS'] ?? 3000);
/** How long the frames after a level change are timed, ms. */
const AFTER_LEVEL_MS = 1000;
/** Presses in a quick succession of level changes, and the time between them, ms. */
const RAPID_PRESSES = 5;
const RAPID_GAP_MS = 90;
/** A frame the page marks on its timeline, ms. */
const LONG_FRAME_MS = 20;
/**
 * The bounds held: no frame of any case over `PAN_WORST_FRAME_MS`, and every level change's picture
 * within `PAN_LEVEL_PICTURE_MS` of its key. A GPU's stall (a read of a pixel waiting for its queue)
 * made frames of seconds and pictures 8 s late; GitHub's runners draw with no GPU, where the frames
 * keep within 60 ms and the pictures within 600 ms.
 */
const PAN_WORST_FRAME_MS = 500;
const PAN_LEVEL_PICTURE_MS = 1500;

interface CaseTimes {
  readonly name: string;
  readonly kind: string;
  readonly frames: number;
  readonly median: number;
  readonly p95: number;
  readonly max: number;
  readonly over33: number;
  /** Frames over 100 ms: a player feels each as a hitch. */
  readonly over100: number;
  /** The game's ticks a second over the case, and its speed at the end (0 paused). */
  readonly tps: number;
  readonly speed: number;
  /** For a held key: from the key's release to the last frame that still moved the view, ms (0: it stopped at once). */
  readonly settle: number | null;
  /** From each key to the end of the first frame after it drew, ms. */
  readonly shown: readonly number[];
  /** For a level change: from its last key to the first frame that showed the new level's picture (its view no longer held), ms. */
  readonly picture: readonly number[];
}

async function call<T>(page: Page, body: string): Promise<T> {
  return page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
}

const pct = (sorted: readonly number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

/** The page's recorder. */
interface Rec {
  on: boolean;
  name: string;
  frames: number[];
  keys: number[];
  shown: number[];
  levelAt: number | null;
  picture: number[];
  /** The view's centre at the last frame, the time of the last frame that moved it, and when a held key was let go. */
  centre: string;
  lastMove: number;
  upAt: number | null;
  tick0: number;
  t0: number;
}

/** The page's frame recorder: every animation frame's time while a case runs, and each key's time to the next frame's end. */
async function install(page: Page): Promise<void> {
  await page.evaluate((long) => {
    const w = window as unknown as { __rec: Rec };
    const rec: Rec = { on: false, name: '', frames: [], keys: [], shown: [], levelAt: null, picture: [], centre: '', lastMove: 0, upAt: null, tick0: 0, t0: 0 };
    w.__rec = rec;
    const h = (window as unknown as { __deepholm: { isoView(): { z: number; drawnZ: number; centre: { x: number; y: number; z: number } } | null } }).__deepholm;
    let prev = performance.now();
    window.addEventListener('keydown', (e) => {
      if (!rec.on) return;
      // The key's time as the platform gave it: a key that waited behind long frames counts its wait.
      rec.keys.push(Math.min(performance.now(), e.timeStamp));
      if (e.key === '<' || e.key === '>') rec.levelAt = performance.now();
    }, { capture: true });
    const loop = (now: number): void => {
      const t = performance.now();
      if (rec.on) {
        const d = t - prev;
        rec.frames.push(d);
        if (d > long) performance.measure(`long frame: ${rec.name} ${rec.frames.length}`, { start: prev, end: t });
        // The game's frame callback runs before this one (it asked first): the view it drew.
        const v = h.isoView();
        const centre = v === null ? '' : `${v.centre.x.toFixed(2)},${v.centre.y.toFixed(2)}`;
        if (centre !== rec.centre) { rec.centre = centre; rec.lastMove = t; }
        if (rec.levelAt !== null && v !== null && v.drawnZ === v.z && rec.levelAt < now) {
          rec.picture.push(t - rec.levelAt);
          rec.levelAt = null;
        }
        // The frame after a key is drawn by the game's own callback in this frame: its end is past this one's start.
        setTimeout(() => {
          const end = performance.now();
          while (rec.keys.length > 0 && (rec.keys[0] as number) < now) rec.shown.push(end - (rec.keys.shift() as number));
        }, 0);
      }
      prev = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }, LONG_FRAME_MS);
}

async function measure(page: Page, name: string, kind: string, act: () => Promise<void>): Promise<CaseTimes> {
  await page.evaluate(([n, speed]) => {
    // A siege's alerts pause the game (auto-pause): each case starts at the speed asked for again.
    const hook = (window as unknown as { __deepholm: { host: { speed(): number }; setSpeed(s: number): void } }).__deepholm;
    if (hook.host.speed() !== speed) hook.setSpeed(speed);
    const rec = (window as unknown as { __rec: Rec }).__rec;
    rec.name = n;
    rec.frames = [];
    rec.keys = [];
    rec.shown = [];
    rec.levelAt = null;
    rec.picture = [];
    rec.upAt = null;
    rec.lastMove = 0;
    rec.on = true;
    rec.tick0 = (window as unknown as { __deepholm: { readers: { calendar: { tick: number } } } }).__deepholm.readers.calendar.tick;
    rec.t0 = performance.now();
    performance.mark(`case start: ${n}`);
  }, [name, SPEED] as const);
  await act();
  const r = await page.evaluate((n) => {
    const rec = (window as unknown as { __rec: Rec }).__rec;
    rec.on = false;
    performance.measure(`case: ${n}`, `case start: ${n}`);
    const h = (window as unknown as { __deepholm: { readers: { calendar: { tick: number } }; host: { speed(): number } } }).__deepholm;
    const tps = ((h.readers.calendar.tick - rec.tick0) * 1000) / Math.max(1, performance.now() - rec.t0);
    return { tps, speed: h.host.speed(), frames: rec.frames.slice(1), shown: rec.shown.slice(), picture: rec.picture.slice(), settle: rec.upAt === null ? null : Math.max(0, rec.lastMove - rec.upAt) };
  }, name);
  const s = [...r.frames].sort((a, b) => a - b);
  return { name, kind, frames: s.length, median: pct(s, 0.5), p95: pct(s, 0.95), max: s[s.length - 1] ?? 0, over33: s.filter((f) => f > 33.4).length, over100: s.filter((f) => f > 100).length, tps: r.tps, speed: r.speed, settle: r.settle, shown: r.shown, picture: r.picture };
}

async function holdKey(page: Page, key: string, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await page.keyboard.down(key);
    await page.waitForTimeout(KEY_REPEAT_MS);
  }
  await page.keyboard.up(key);
  await page.evaluate(() => { (window as unknown as { __rec: Rec }).__rec.upAt = performance.now(); });
  // The view may still be moving: the frames after the release are timed too.
  await page.waitForTimeout(SETTLE_MS);
}

async function drag(page: Page, ms: number): Promise<void> {
  const [x0, y0] = [960, 560];
  await page.mouse.move(x0, y0);
  await page.mouse.down({ button: 'middle' });
  const start = Date.now();
  for (let k = 0; Date.now() - start < ms; k += 1) {
    // Round a circle of 200 px, a step every frame.
    const a = (k / 120) * Math.PI * 2;
    await page.mouse.move(x0 + Math.cos(a) * 200 - 200, y0 + Math.sin(a) * 200);
    await page.waitForTimeout(16);
  }
  await page.mouse.up({ button: 'middle' });
}

async function zoomTo(page: Page, zoom: number): Promise<number> {
  for (let k = 0; k < 8; k += 1) {
    const z = await call<number>(page, 'return h.isoView().zoom;');
    if (z === zoom) return z;
    await page.keyboard.press(z > zoom ? 'Control+ArrowDown' : 'Control+ArrowUp');
    await page.waitForTimeout(150);
  }
  return call<number>(page, 'return h.isoView().zoom;');
}

async function loadFixture(page: Page, fixture: string): Promise<void> {
  await page.goto(`${URL}/?display=graphics`);
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => screenOf(page)).toBe('main_menu');
  await focusMenu(page);
  await page.keyboard.press('l');
  await expect.poll(() => screenOf(page)).toBe('load');
  const chooser = page.waitForEvent('filechooser');
  await call(page, "h.key('i');");
  await (await chooser).setFiles(resolve('test/fixtures', fixture));
  await expect.poll(() => call<number>(page, 'return h.text().filter((l) => l.includes(" · ")).length;')).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await expect.poll(() => screenOf(page), { timeout: 60_000 }).toBe('fortress');
}

/** Each kind of case's main-thread work in the trace, by event (an animation frame, a key or pointer event by its type), ms a second of the cases. */
function workByKind(events: readonly TraceEvent[], spans: readonly Span[]): string[] {
  if (spans.length === 0) return [];
  const { pid, tid } = spans[0] as Span;
  const sum = new Map<string, number>();
  let all = 0;
  for (const s of spans) all += s.t1 - s.t0;
  for (const e of events) {
    if (e.ph !== 'X' || e.dur === undefined || e.pid !== pid || e.tid !== tid) continue;
    if (!/^(FireAnimationFrame|EventDispatch|MajorGC|MinorGC|V8\.GC.*|Paint|PrePaint|Layout|UpdateLayoutTree|Commit|RunTask|FunctionCall|TimerFire|v8\.callFunction)$/.test(e.name)) continue;
    for (const s of spans) {
      if (s.t0 >= e.ts + e.dur || s.t1 <= e.ts) continue;
      const type = (e.args as { data?: { type?: string } } | undefined)?.data?.type;
      const key = `${e.name}${type === undefined ? '' : ` ${type}`}`;
      sum.set(key, (sum.get(key) ?? 0) + Math.min(e.ts + e.dur, s.t1) - Math.max(e.ts, s.t0));
    }
  }
  return [...sum].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, us]) => `      ${((us / all) * 1000).toFixed(1)} ms/s ${k}`);
}

test('the map moved and the level changed in graphics, as a player does', async ({ page, browser }) => {
  test.setTimeout(1_800_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const all: CaseTimes[] = [];
  const trace = (process.env['GRAPHICS_TRACE'] ?? '') !== '';
  const profile = (process.env['GRAPHICS_PROFILE'] ?? '') !== '';
  for (const fixture of FIXTURES) {
    await loadFixture(page, fixture);
    expect(await call<string>(page, 'return h.display();')).toBe('graphics');
    await install(page);
    const at = await call<{ z: number; zoom: number; day: number; year: number }>(page, `h.setSpeed(${SPEED}); const v = h.isoView(); return { z: v.z, zoom: v.zoom, day: h.readers.calendar.dayOfYear, year: h.readers.calendar.year };`);
    console.log(`${fixture}: year ${at.year} day ${at.day}, the view at z ${at.z}, zoom ${at.zoom}; speed ${SPEED}`);
    // The pointer over the map, as a player's is.
    await page.mouse.move(1100, 600);
    if (trace || profile) await browser.startTracing(page, { categories: ['blink.user_timing', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'disabled-by-default-v8.gc', 'gpu', ...(profile ? ['disabled-by-default-v8.cpu_profiler'] : [])] });
    for (const zoom of ZOOMS) {
      const got = await zoomTo(page, zoom);
      for (const place of PLACES) {
        if (place === 'underground') for (let k = 0; k < DEPTH; k += 1) await page.keyboard.press('<');
        await page.waitForTimeout(1500);
        const tag = `${fixture.replace('.deepholm', '')} zoom ${got} ${place}`;
        for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) all.push(await measure(page, `${tag} hold ${key}`, 'pan by key', () => holdKey(page, key, HOLD_MS)));
        all.push(await measure(page, `${tag} drag`, 'drag', () => drag(page, HOLD_MS)));
        await page.waitForTimeout(500);
        all.push(await measure(page, `${tag} one <`, 'one level', async () => { await page.keyboard.press('<'); await page.waitForTimeout(AFTER_LEVEL_MS); }));
        all.push(await measure(page, `${tag} one >`, 'one level', async () => { await page.keyboard.press('>'); await page.waitForTimeout(AFTER_LEVEL_MS); }));
        all.push(await measure(page, `${tag} ${RAPID_PRESSES} <`, 'rapid levels', async () => {
          for (let k = 0; k < RAPID_PRESSES; k += 1) { await page.keyboard.press('<'); await page.waitForTimeout(RAPID_GAP_MS); }
          await page.waitForTimeout(AFTER_LEVEL_MS);
        }));
        all.push(await measure(page, `${tag} ${RAPID_PRESSES} >`, 'rapid levels', async () => {
          for (let k = 0; k < RAPID_PRESSES; k += 1) { await page.keyboard.press('>'); await page.waitForTimeout(RAPID_GAP_MS); }
          await page.waitForTimeout(AFTER_LEVEL_MS);
        }));
        all.push(await measure(page, `${tag} still`, 'still', () => page.waitForTimeout(HOLD_MS)));
        if (place === 'underground') for (let k = 0; k < DEPTH; k += 1) await page.keyboard.press('>');
      }
    }
    if (trace || profile) {
      const events = (JSON.parse((await browser.stopTracing()).toString('utf8')) as { traceEvents: TraceEvent[] }).traceEvents;
      const cases = marked(events, 'case: ');
      for (const kind of ['pan by key', 'drag', 'one level', 'rapid levels', 'still']) {
        const names = new Set(all.filter((c) => c.kind === kind).map((c) => `case: ${c.name}`));
        const spans = cases.filter((s) => names.has(s.name));
        console.log(`  ${fixture} ${kind}: the main thread's work, ms a second:`);
        console.log(workByKind(events, spans).join('\n'));
        if (profile) console.log(profileIn(events, spans, `${fixture} ${kind}`, 25).join('\n'));
      }
      if (profile) {
        const long = marked(events, 'long frame: ');
        const worst = [...long].sort((a, b) => b.t1 - b.t0 - (a.t1 - a.t0)).slice(0, 3);
        for (const s of worst) console.log(profileIn(events, [s], `${s.name} (${((s.t1 - s.t0) / 1000).toFixed(0)} ms)`, 15).join('\n'));
      }
    }
  }
  for (const c of all) {
    console.log(`  ${c.name}: ${c.frames} frames at ${c.speed}x, ${c.tps.toFixed(0)} ticks/s, median ${c.median.toFixed(1)} / p95 ${c.p95.toFixed(1)} / max ${c.max.toFixed(0)} ms; over 33 ms ${c.over33}, over 100 ms ${c.over100}${c.settle === null ? '' : `; still moving ${c.settle.toFixed(0)} ms after the release`}${c.shown.length === 0 ? '' : `; key to frame ${c.shown.map((x) => x.toFixed(0)).join(', ')} ms`}${c.picture.length === 0 ? '' : `; to the new level's picture ${c.picture.map((x) => x.toFixed(0)).join(', ')} ms`}`);
  }
  for (const kind of ['pan by key', 'drag', 'one level', 'rapid levels', 'still']) {
    const cs = all.filter((c) => c.kind === kind);
    if (cs.length === 0) continue;
    const shown = cs.flatMap((c) => c.shown).sort((a, b) => a - b);
    const picture = cs.flatMap((c) => c.picture).sort((a, b) => a - b);
    const settles = cs.flatMap((c) => (c.settle === null ? [] : [c.settle])).sort((a, b) => a - b);
    console.log(`  ${kind}: p95 of the cases' p95 ${pct(cs.map((c) => c.p95).sort((a, b) => a - b), 0.95).toFixed(1)} ms, worst ${Math.max(...cs.map((c) => c.max)).toFixed(0)} ms, ${cs.reduce((t, c) => t + c.over33, 0)} frames over 33 ms and ${cs.reduce((t, c) => t + c.over100, 0)} over 100 ms of ${cs.reduce((t, c) => t + c.frames, 0)}${settles.length === 0 ? '' : `; still moving after the release median ${pct(settles, 0.5).toFixed(0)}, worst ${(settles[settles.length - 1] ?? 0).toFixed(0)} ms`}${shown.length === 0 ? '' : `; key to frame median ${pct(shown, 0.5).toFixed(0)}, worst ${(shown[shown.length - 1] ?? 0).toFixed(0)} ms`}${picture.length === 0 ? '' : `; to the new level's picture median ${pct(picture, 0.5).toFixed(0)}, worst ${(picture[picture.length - 1] ?? 0).toFixed(0)} ms`}`);
  }
  const out = process.env['GRAPHICS_FRAME_OUT'];
  if (out !== undefined && out !== '') {
    const path = out.replace(/\.json$/, '-pan-and-level.json');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(all, null, 2)}\n`, 'utf8');
  }
  expect(errors).toEqual([]);
  for (const c of all) {
    expect(c.max, `${c.name}: the worst frame`).toBeLessThan(PAN_WORST_FRAME_MS);
    for (const p of c.picture) expect(p, `${c.name}: a level change's picture`).toBeLessThan(PAN_LEVEL_PICTURE_MS);
  }
});
