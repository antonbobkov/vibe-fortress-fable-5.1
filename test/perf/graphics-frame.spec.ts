/**
 * T-968: the graphical map's frame in Chromium (performance-budget.md § Rendering budget): the
 * draw list built and drawn by the canvas backend onto a 1920 × 1080 canvas, on the reference
 * fortress and the played fixture, by `graphics-frame-page.ts` in a page of the Vite dev server.
 * Run through `playwright.perf.config.ts` (measure.yml's `graphics` suite); with
 * `GRAPHICS_FRAME_OUT` set, the figures are written there as JSON. T-1052: it reports the bytes
 * the map holds beside the times, and holds the atlas's pages and tinted frames to their 64 MB.
 * T-1051: with `GRAPHICS_TRACE` set, Chromium is traced through the cases, and each frame over 8 ms
 * (the page marks it) is reported with the garbage collections of the page's main thread within it.
 *
 *   npx playwright test -c playwright.perf.config.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test } from '@playwright/test';
import type { PageResult } from './graphics-frame-page';
import { type BackendBytes, backendTotal, mb } from './graphics-memory';

const FIXTURES = ['reference-fortress.deepholm', 'played-fortress.deepholm'];

const ms = (n: number): string => n.toFixed(2);
/** The atlas's budget of pages and tinted frames, bytes (performance-budget.md § Rendering budget). */
const ATLAS_MEMORY_BUDGET = 64 * 1024 * 1024;
const backendLine = (label: string, b: BackendBytes): string =>
  `${label}: ${mb(backendTotal(b))} MB = ${b.keptLayers} kept layers ${mb(b.keptLayerBytes)} + base ${mb(b.baseBytes)} + frame ${mb(b.frameBytes)} + ahead ${mb(b.aheadBytes)} + ${b.tintCanvases} tinted canvases ${mb(b.tintCanvasBytes)} + tinted rasters ${mb(b.tintRasterBytes)}`;

const range = (t: readonly [number, number, number]): string => `${ms(t[0])} (${ms(t[1])}–${ms(t[2])})`;

/** A Chromium trace event (µs). */
interface TraceEvent {
  readonly name: string;
  readonly cat: string;
  readonly ph: string;
  readonly ts: number;
  readonly dur?: number;
  readonly pid: number;
  readonly tid: number;
}

/** A garbage collection's trace event, by its name. */
const GC_EVENT = /GC|Scavenge|MarkCompact|Sweep/;

/**
 * Each frame the page marked over 8 ms, with the time the main thread spent in garbage collection
 * within it (the union of its GC events), and the longest other events of the main thread within it.
 */
function longFrames(events: readonly TraceEvent[]): string[] {
  const begun = new Map<string, TraceEvent>();
  const frames: { name: string; pid: number; tid: number; t0: number; t1: number }[] = [];
  for (const e of events) {
    if (!e.cat.includes('blink.user_timing') || !e.name.startsWith('frame over 8 ms')) continue;
    if (e.ph === 'b') begun.set(e.name, e);
    else if (e.ph === 'e') {
      const b = begun.get(e.name);
      if (b !== undefined) frames.push({ name: e.name, pid: b.pid, tid: b.tid, t0: b.ts, t1: e.ts });
    }
  }
  const gcs = events.filter((e) => e.ph === 'X' && e.dur !== undefined && GC_EVENT.test(e.name));
  const out: string[] = [];
  let all = 0;
  let inGc = 0;
  for (const f of frames) {
    const spans = gcs
      .filter((e) => e.pid === f.pid && e.tid === f.tid && e.ts < f.t1 && e.ts + (e.dur as number) > f.t0)
      .map((e) => [Math.max(f.t0, e.ts), Math.min(f.t1, e.ts + (e.dur as number)), e.name] as const)
      .sort((a, b) => a[0] - b[0]);
    let gc = 0;
    let end = -Infinity;
    for (const [a, b] of spans) {
      if (b <= end) continue;
      gc += b - Math.max(a, end);
      end = b;
    }
    const names = [...new Set(spans.map((x) => x[2]))].slice(0, 3).join(', ');
    const others = events
      .filter((e) => e.ph === 'X' && e.dur !== undefined && e.pid === f.pid && e.tid === f.tid && !GC_EVENT.test(e.name) && e.ts < f.t1 && e.ts + (e.dur as number) > f.t0 && (e.ts > f.t0 || e.ts + (e.dur as number) < f.t1))
      .map((e) => [Math.min(f.t1, e.ts + (e.dur as number)) - Math.max(f.t0, e.ts), e.name] as const)
      .sort((a, b) => b[0] - a[0])
      .slice(0, 3)
      .map(([d, n]) => `${n} ${ms(d / 1000)}`)
      .join(', ');
    all += (f.t1 - f.t0) / 1000;
    inGc += gc / 1000;
    out.push(`    ${f.name}: ${ms((f.t1 - f.t0) / 1000)} ms, ${ms(gc / 1000)} ms of it in garbage collection${names === '' ? '' : ` (${names})`}; the longest other events in it: ${others === '' ? 'none' : others}`);
  }
  return [`  frames over 8 ms, traced: ${frames.length}, ${ms(all)} ms, ${ms(inGc)} ms of it in garbage collection`, ...out];
}

test('T-968 graphics frame in the browser', async ({ page, browser }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // T-1051: the page cross-origin isolated, so its clock reads to 5 µs and not to 100 µs.
  await page.route('**/*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' } });
  });
  await page.goto('/');
  const isolated = await page.evaluate(() => globalThis.crossOriginIsolated);
  console.log(`cross-origin isolated: ${isolated}`);
  const trace = (process.env['GRAPHICS_TRACE'] ?? '') !== '';
  if (trace) await browser.startTracing(page, { categories: ['blink.user_timing', 'devtools.timeline', 'v8', 'disabled-by-default-v8.gc'] });
  const results: PageResult[] = [];
  for (const fixture of FIXTURES) {
    // The page imports the module from the dev server, which compiles it as it does the game's.
    const r = await page.evaluate(async ({ f, url }) => {
      const m = (await import(/* @vite-ignore */ url)) as typeof import('./graphics-frame-page');
      return m.run(f);
    }, { f: fixture, url: '/test/perf/graphics-frame-page.ts' });
    results.push(r);
    const line = (label: string, t: PageResult['still'] | null): string =>
      t === null
        ? `${label}: none`
        : `${label}: frame ${range(t.frame)} ms = build ${range(t.build)} + draw ${range(t.draw)} (the static layers alone ${range(t.drawStatic)}); ${t.layers} layers, ${t.moving} moving ops; mean parts: ${t.parts}${t.slow.length === 0 ? '' : `; over 8 ms: ${t.slow.join('; ')}`}`;
    const parts = (label: string, ts: readonly number[], ps: readonly string[]): string => [`  ${label}, by frame:`, ...ts.map((t, k) => `    ${k + 1}: ${ms(t)} ms: ${ps[k] ?? ''}`)].join('\n');
    console.log(
      [
        `${fixture} (atlas ${ms(r.atlasMs)} ms; a one-pixel read ${ms(r.readMs)} ms, in each draw)`,
        line('  still', r.still),
        line('  one item moved a tile each frame', r.moved),
        line('  at 4× (T-1075)', r.played),
        line('  at 4× in a snowfall (T-1075)', r.snowfall),
        `  after a turn: ${r.turn.map(ms).join(', ')} ms; the new view shown from frame ${r.turnShown}`,
        `  after a level down: ${r.level.map(ms).join(', ')} ms; the new view shown from frame ${r.levelShown}`,
        `  after a new season (as after a lighting step): ${r.season.map(ms).join(', ')} ms; every layer built again from frame ${r.seasonSettled}`,
        `  composed against every layer's own blit: ${r.compared.pixels} pixels differ in ${r.compared.frames} frames (at most by ${r.compared.maxDelta})`,
        `  memory: atlas ${r.memory.atlas.pages} pages, ${mb(r.memory.atlas.pageBytes)} MB of bytes + ${mb(r.memory.atlas.pageCanvasBytes)} MB of canvases`,
        `  ${backendLine('memory, the largest case backend', r.memory.caseMax)}`,
        `  ${backendLine('memory, one backend through every case', r.memory.session)}`,
        `  memory: JS heap ${r.memory.heap === null ? 'not given' : `${mb(r.memory.heap.used)} MB used of ${mb(r.memory.heap.total)} MB`}`,
        parts('after a turn', r.turn, r.turnParts),
        parts('after a level down', r.level, r.levelParts),
        parts('after a new season', r.season, r.seasonParts),
      ].join('\n'),
    );
  }
  if (trace) {
    const events = (JSON.parse((await browser.stopTracing()).toString('utf8')) as { traceEvents: TraceEvent[] }).traceEvents;
    console.log(longFrames(events).join('\n'));
  }
  expect(errors).toEqual([]);
  // The frame drawn at zoom 1 and blitted once is the frame drawn op by op, pixel for pixel.
  for (const r of results) expect(r.compared.pixels, r.fixture).toBe(0);
  // The atlas's page canvases, which the backend blits from, and its tinted frames, within their budget.
  for (const r of results) expect(r.memory.atlas.pageCanvasBytes + r.memory.session.tintCanvasBytes + r.memory.session.tintRasterBytes, r.fixture).toBeLessThanOrEqual(ATLAS_MEMORY_BUDGET);
  expect(results.length).toBe(FIXTURES.length);
  const out = process.env['GRAPHICS_FRAME_OUT'];
  if (out !== undefined && out !== '') {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
  }
});
