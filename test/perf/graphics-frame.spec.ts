/**
 * T-968: the graphical map's frame in Chromium (performance-budget.md § Rendering budget): the
 * draw list built and drawn by the canvas backend onto a 1920 × 1080 canvas, on the reference
 * fortress and the played fixture, by `graphics-frame-page.ts` in a page of the Vite dev server.
 * Run through `playwright.perf.config.ts` (measure.yml's `graphics` suite); with
 * `GRAPHICS_FRAME_OUT` set, the figures are written there as JSON. T-1052: it reports the bytes
 * the map holds beside the times, and holds the atlas's pages and tinted frames to their 64 MB.
 * T-1051: with `GRAPHICS_TRACE` set, Chromium is traced through the cases, and each frame over 8 ms
 * (the page marks it) is reported with the garbage collections of the page's main thread within it.
 * T-1090: with `GRAPHICS_PROFILE` set, V8's CPU profile is sampled in the trace, and the functions
 * the kept frames of the reference fortress at 4× spend their time in are reported. T-1051: a trace
 * also reports the page's garbage collections, minor and major, over the run and within each case's
 * frames; with `GRAPHICS_ALLOC` set, V8's sampling heap profiler runs through each case (the objects
 * collected counted too), and what each case allocated and the functions that allocated the most are
 * reported. T-1115: the game at 4× at zoom 1 too, and with `GRAPHICS_PROFILE` its profile.
 * The frame budget (2026-12-14): every case's frame is printed raw and normalised to the run
 * (`normalisedMs`: × 4.0 / the reference fortress's still frame in the same run), and each fixture
 * ends with the budget's cases against 8 ms on the normalised frame; the JSON has them as `budget`.
 *
 *   npx playwright test -c playwright.perf.config.ts
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test } from '@playwright/test';
import type { PageResult } from './graphics-frame-page';
import { type BudgetCase, budgetRows, FRAME_BUDGET_MS, normalisedMs, STILL_REFERENCE_MS } from './graphics-frame';
import { type BackendBytes, backendTotal, mb } from './graphics-memory';

// T-1194: with GRAPHICS_HALLS set, the played halls too, on their land's level with a hill over it (the hill ghost's paired trial).
const FIXTURES = ['reference-fortress.deepholm', 'played-fortress.deepholm', ...((process.env['GRAPHICS_HALLS'] ?? '') !== '' ? ['played-halls.deepholm'] : [])];

const ms = (n: number): string => n.toFixed(2);
/** The atlas's budget of pages and tinted frames, bytes (performance-budget.md § Rendering budget). */
const ATLAS_MEMORY_BUDGET = 64 * 1024 * 1024;
const backendLine = (label: string, b: BackendBytes): string =>
  `${label}: ${mb(backendTotal(b))} MB = ${b.keptLayers} kept layers ${mb(b.keptLayerBytes)} + base ${mb(b.baseBytes)} + frame ${mb(b.frameBytes)} + ahead ${mb(b.aheadBytes)} + stacks ${mb(b.stackBytes)} + ${b.tintCanvases} tinted canvases ${mb(b.tintCanvasBytes)} + tinted rasters ${mb(b.tintRasterBytes)}`;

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
  readonly id?: string;
  readonly args?: { readonly data?: ProfileData };
}

/** A V8 CPU profile's part in a trace: its start (µs), or a chunk of its call tree and samples. */
interface ProfileData {
  readonly startTime?: number;
  readonly cpuProfile?: { readonly nodes?: readonly { readonly id: number; readonly parent?: number; readonly callFrame: { readonly functionName?: string; readonly url?: string; readonly lineNumber?: number } }[]; readonly samples?: readonly number[] };
  readonly timeDeltas?: readonly number[];
}

/**
 * The functions the page's main thread spent the frames named by `which` in (the page marks every
 * frame), from V8's CPU profile sampled in the trace: their own time and the time under them, ms a
 * frame, the most first.
 */
function profileOf(events: readonly TraceEvent[], which: RegExp): string[] {
  const begun = new Map<string, TraceEvent>();
  const spans: { pid: number; tid: number; t0: number; t1: number }[] = [];
  for (const e of events) {
    if (!e.cat.includes('blink.user_timing') || !e.name.startsWith('frame: ') || !which.test(e.name.slice(7))) continue;
    if (e.ph === 'b') begun.set(e.name, e);
    else if (e.ph === 'e') {
      const b = begun.get(e.name);
      if (b !== undefined) spans.push({ pid: b.pid, tid: b.tid, t0: b.ts, t1: e.ts });
    }
  }
  if (spans.length === 0) return [`  profile of ${which.source}: no frames`];
  const counts = new Map<string, number>();
  for (const e of events) if (e.name === 'Profile' || e.name === 'ProfileChunk') counts.set(`${e.name} ${e.pid === spans[0]?.pid ? 'page' : 'other'} ${e.tid === spans[0]?.tid ? 'main' : 'other'}`, (counts.get(`${e.name} ${e.pid === spans[0]?.pid ? 'page' : 'other'} ${e.tid === spans[0]?.tid ? 'main' : 'other'}`) ?? 0) + 1);
  spans.sort((a, b) => a.t0 - b.t0);
  const { pid, tid } = spans[0] as (typeof spans)[number];
  const names = new Map<string, Map<number, { name: string; parent: number | undefined }>>();
  const clock = new Map<string, number>();
  const own = new Map<string, number>();
  const under = new Map<string, number>();
  // The main thread's profiles: started on it (their chunks come from the sampling thread).
  for (const e of events) if (e.name === 'Profile' && e.pid === pid && e.tid === tid && e.id !== undefined && e.args?.data?.startTime !== undefined) clock.set(e.id, e.args.data.startTime);
  let k = 0;
  for (const e of events) {
    if (e.name !== 'ProfileChunk' || e.pid !== pid || e.id === undefined || !clock.has(e.id)) continue;
    const d = e.args?.data;
    if (d === undefined) continue;
    let nodes = names.get(e.id);
    if (nodes === undefined) names.set(e.id, (nodes = new Map()));
    for (const n of d.cpuProfile?.nodes ?? []) {
      const url = (n.callFrame.url ?? '').split('/').pop()?.split('?')[0] ?? '';
      const fn = n.callFrame.functionName ?? '';
      nodes.set(n.id, { name: `${fn === '' ? '(anonymous)' : fn}${url === '' ? '' : ` ${url}:${(n.callFrame.lineNumber ?? 0) + 1}`}`, parent: n.parent });
    }
    let t = clock.get(e.id) ?? 0;
    const samples = d.cpuProfile?.samples ?? [];
    const deltas = d.timeDeltas ?? [];
    for (let i = 0; i < samples.length; i += 1) {
      const dt = deltas[i] ?? 0;
      t += dt;
      while (k > 0 && (spans[k - 1] as (typeof spans)[number]).t0 > t) k -= 1;
      while (k < spans.length && (spans[k] as (typeof spans)[number]).t1 < t) k += 1;
      const span = spans[k];
      if (span === undefined || span.t0 > t) continue;
      const leaf = nodes.get(samples[i] as number);
      if (leaf === undefined) continue;
      own.set(leaf.name, (own.get(leaf.name) ?? 0) + dt);
      const seen = new Set<string>();
      for (let n: typeof leaf | undefined = leaf; n !== undefined; n = n.parent === undefined ? undefined : nodes.get(n.parent)) {
        if (seen.has(n.name)) continue;
        seen.add(n.name);
        under.set(n.name, (under.get(n.name) ?? 0) + dt);
      }
    }
    clock.set(e.id, t);
  }
  const top = (m: Map<string, number>, count: number): string =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, count)
      .map(([n, us]) => `      ${ms(us / 1000 / spans.length)} ${n}`)
      .join('\n');
  return [`  profile of ${which.source}, ${spans.length} frames (${[...counts].map(([n, c]) => `${n}: ${c}`).join(', ')}), ms a frame; their own time:`, top(own, 30), '    the time under them:', top(under, 40)];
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

/** A collection as Chromium's timeline names it: a scavenge of the young space, or a major mark-compact. */
const MINOR_GC = 'MinorGC';
const MAJOR_GC = 'MajorGC';

/**
 * The garbage collections of the page's main thread: over the whole trace, and within each case's
 * frames (the page marks every frame `frame: <case> <n>`), the minor and the major ones, their
 * number and time (ms), and per frame.
 */
function gcSummary(events: readonly TraceEvent[]): string[] {
  const begun = new Map<string, TraceEvent>();
  const spans: { kase: string; pid: number; tid: number; t0: number; t1: number }[] = [];
  for (const e of events) {
    if (!e.cat.includes('blink.user_timing') || !e.name.startsWith('frame: ')) continue;
    if (e.ph === 'b') begun.set(e.name, e);
    else if (e.ph === 'e') {
      const b = begun.get(e.name);
      if (b !== undefined) spans.push({ kase: e.name.slice(7).replace(/ \d+$/, ''), pid: b.pid, tid: b.tid, t0: b.ts, t1: e.ts });
    }
  }
  if (spans.length === 0) return ['  garbage collections: no frames marked'];
  const { pid, tid } = spans[0] as (typeof spans)[number];
  spans.sort((a, b) => a.t0 - b.t0);
  const gcs = events.filter((e) => e.ph === 'X' && e.dur !== undefined && e.pid === pid && e.tid === tid && (e.name === MINOR_GC || e.name === MAJOR_GC));
  type Count = { frames: number; minor: number; minorMs: number; major: number; majorMs: number };
  const blank = (): Count => ({ frames: 0, minor: 0, minorMs: 0, major: 0, majorMs: 0 });
  const total = blank();
  const byCase = new Map<string, Count>();
  for (const s of spans) {
    let c = byCase.get(s.kase);
    if (c === undefined) byCase.set(s.kase, (c = blank()));
    c.frames += 1;
  }
  const add = (c: Count, e: TraceEvent): void => {
    if (e.name === MINOR_GC) {
      c.minor += 1;
      c.minorMs += (e.dur as number) / 1000;
    } else {
      c.major += 1;
      c.majorMs += (e.dur as number) / 1000;
    }
  };
  let k = 0;
  for (const e of gcs.sort((a, b) => a.ts - b.ts)) {
    add(total, e);
    while (k < spans.length && (spans[k] as (typeof spans)[number]).t1 < e.ts) k += 1;
    const s = spans[k];
    if (s !== undefined && s.t0 <= e.ts) add(byCase.get(s.kase) as Count, e);
  }
  const line = (label: string, c: Count): string =>
    `    ${label}: minor ${c.minor} (${ms(c.minorMs)} ms), major ${c.major} (${ms(c.majorMs)} ms)${c.frames > 0 ? `; in ${c.frames} frames, ${ms((c.minorMs + c.majorMs) / c.frames)} ms a frame` : ''}`;
  return ['  garbage collections of the page (the whole trace, then within each case\'s frames):', line('all', total), ...[...byCase].map(([n, c]) => line(n, c))];
}

/** A node of V8's sampling heap profile. */
interface HeapNode {
  readonly callFrame: { readonly functionName: string; readonly url: string; readonly lineNumber: number };
  readonly selfSize: number;
  readonly children: readonly HeapNode[];
}

/** What V8's sampling heap profiler saw allocated: each case's bytes and its functions', and each function's over every case. */
class Allocations {
  readonly byCase: [string, number, Map<string, number>][] = [];
  readonly byFunction = new Map<string, number>();

  /**
   * Fold one case's profile in (the objects collected counted too). A function is named with its file
   * and line; a built-in (no file: an iterator's `next`, a Map's `set`) with its caller's too.
   */
  add(label: string, head: HeapNode): void {
    let all = 0;
    const own = new Map<string, number>();
    const nameOf = (n: HeapNode): string => {
      const url = n.callFrame.url.split('/').pop()?.split('?')[0] ?? '';
      return `${n.callFrame.functionName === '' ? '(anonymous)' : n.callFrame.functionName}${url === '' ? '' : ` ${url}:${n.callFrame.lineNumber + 1}`}`;
    };
    const walk = (n: HeapNode, caller: string): void => {
      const self = nameOf(n);
      const name = n.callFrame.url === '' ? `${self} < ${caller}` : self;
      own.set(name, (own.get(name) ?? 0) + n.selfSize);
      this.byFunction.set(name, (this.byFunction.get(name) ?? 0) + n.selfSize);
      all += n.selfSize;
      for (const c of n.children) walk(c, n.callFrame.url === '' ? caller : self);
    };
    walk(head, '(root)');
    this.byCase.push([label, all, own]);
  }

  lines(count: number, perCase: number): string[] {
    const top = (m: Map<string, number>, k: number): [string, number][] => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, k);
    return [
      '  allocated, sampled (MB), by case, with its functions that allocated the most:',
      ...this.byCase.flatMap(([l, b, own]) => [`      ${mb(b)} ${l}`, ...top(own, perCase).map(([n, x]) => `          ${mb(x)} ${n}`)]),
      '    by function, over the cases:',
      ...top(this.byFunction, count).map(([n, b]) => `      ${mb(b)} ${n}`),
    ];
  }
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
  const profile = (process.env['GRAPHICS_PROFILE'] ?? '') !== '';
  if (trace || profile) await browser.startTracing(page, { categories: ['blink.user_timing', 'devtools.timeline', 'v8', 'disabled-by-default-v8.gc', ...(profile ? ['disabled-by-default-v8.cpu_profiler'] : [])] });
  // T-1051: with GRAPHICS_ALLOC set, V8's sampling heap profiler through each case (the page marks them), the objects collected counted too: what allocates.
  const alloc = (process.env['GRAPHICS_ALLOC'] ?? '') !== '';
  const cdp = alloc ? await page.context().newCDPSession(page) : null;
  const allocations = new Allocations();
  if (cdp !== null) {
    let current: string | null = null;
    await page.exposeFunction('__graphicsAlloc', async (label: string | null): Promise<void> => {
      if (current !== null) allocations.add(current, ((await cdp.send('HeapProfiler.stopSampling')) as unknown as { profile: { head: HeapNode } }).profile.head);
      current = label;
      if (label !== null) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    });
  }
  const results: PageResult[] = [];
  const budgets: ReturnType<typeof budgetRows>[] = [];
  for (const fixture of FIXTURES) {
    // The page imports the module from the dev server, which compiles it as it does the game's.
    const r = await page.evaluate(async ({ f, url }) => {
      const m = (await import(/* @vite-ignore */ url)) as typeof import('./graphics-frame-page');
      return m.run(f);
    }, { f: fixture, url: '/test/perf/graphics-frame-page.ts' });
    results.push(r);
    // The run's still frame: the reference fortress's, the first fixture's (its median).
    const stillMs = (results[0] as PageResult).still.frame[0];
    const n = (t: number): string => ms(normalisedMs(t, stillMs));
    const nRange = (t: readonly [number, number, number]): string => `${n(t[0])} (${n(t[1])}–${n(t[2])})`;
    const seq = (ts: readonly number[]): string => ts.map((t) => `${ms(t)} [${n(t)}]`).join(', ');
    // T-1160: the first compared frames that differ, their pixels saved beside the log.
    r.differing.forEach((d, k) => {
      console.log(`${r.fixture}: compared frame differs: ${d.at}: ${d.pixels} pixels in x ${d.box[0]}–${d.box[2]}, y ${d.box[1]}–${d.box[3]}${d.ops.map((o) => `\n    ${o}`).join('')}`);
      const file = `out/graphics-differ-${r.fixture.replace(/\W+/g, '-')}-${k}.png`;
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(d.png.slice(d.png.indexOf(',') + 1), 'base64'));
    });
    const line = (label: string, t: PageResult['still'] | null): string =>
      t === null
        ? `${label}: none`
        : `${label}: ${t.differ} pixels differ; frame ${range(t.frame)} ms, normalised ${nRange(t.frame)} = build ${range(t.build)} + draw ${range(t.draw)} (the static layers alone ${range(t.drawStatic)}); ${t.layers} layers, ${t.moving} moving ops; mean parts: ${t.parts}${t.slow.length === 0 ? '' : `; over 8 ms: ${t.slow.join('; ')}`}${t.sim[2] > 0.05 ? `; the world's ticks before it ${range(t.sim)}, with the frame ${range(t.withSim)}` : ''}`;
    const parts = (label: string, ts: readonly number[], ps: readonly string[]): string => [`  ${label}, by frame:`, ...ts.map((t, k) => `    ${k + 1}: ${ms(t)} ms [${n(t)} normalised]: ${ps[k] ?? ''}`)].join('\n');
    const cases: BudgetCase[] = [
      { name: 'still', median: r.still.frame[0] },
      ...(r.moved === null ? [] : [{ name: 'one item moved a tile each frame', median: r.moved.frame[0] }]),
      { name: 'at 4×', median: r.played.frame[0] },
      { name: 'at 4× in a snowfall', median: r.snowfall.frame[0] },
      { name: 'at 4× at zoom 1', median: r.playedZoom1.frame[0] },
      { name: 'at 4× at zoom 4', median: r.playedZoom4.frame[0] },
      { name: 'after a turn', frames: r.turn },
      { name: 'after a level down', frames: r.level },
      { name: 'after a level down from a still view', frames: r.levelStill },
      { name: 'after a level up from a still view', frames: r.levelUpStill },
      { name: 'after a new season', frames: r.season },
    ];
    const budget = budgetRows(cases, stillMs);
    budgets.push(budget);
    const budgetLine = (b: (typeof budget)[number]): string =>
      b.at === 0
        ? `    ${b.name}: median ${ms(b.raw)} ms, normalised ${ms(b.normalised)}: ${b.within ? 'within' : 'over'}`
        : `    ${b.name}: the longest frame ${b.at}, ${ms(b.raw)} ms, normalised ${ms(b.normalised)} (${ms(b.normalised / FRAME_BUDGET_MS)}× the budget); ${b.over} of ${b.of} frames over normalised; the longest after the first ${ms(b.restNormalised)}: ${b.within ? 'within' : 'over'}`;
    console.log(
      [
        `${fixture} (atlas ${ms(r.atlasMs)} ms; a one-pixel read ${ms(r.readMs)} ms, in each draw)`,
        line('  still', r.still),
        line('  one item moved a tile each frame', r.moved),
        line('  at 4× (T-1075)', r.played),
        line('  at 4× in a snowfall (T-1075)', r.snowfall),
        line('  at 4× at zoom 1 (T-1115)', r.playedZoom1),
        line('  at 4× at zoom 4 (T-1090)', r.playedZoom4),
        ...r.changes.map((t) => `  at 4× at zoom 1, ${t.name}, both ways round (half the difference of the two pairs' b less a): frame ${ms(t.by.frame)} ms, build ${ms(t.by.build)}, draw ${ms(t.by.draw)}`),
        ...r.trials.flatMap((t) => [`  at 4× at zoom 1, ${t.name}: b less a frame by frame (median): frame ${ms(t.by.frame)} ms, build ${ms(t.by.build)}, draw ${ms(t.by.draw)}`, line(`  at 4× at zoom 1, ${t.name}: a`, t.a), line(`  at 4× at zoom 1, ${t.name}: b`, t.b)]),
        `  after a turn: ${seq(r.turn)} ms [normalised]; the new view shown from frame ${r.turnShown}`,
        `  after a level down: ${seq(r.level)} ms [normalised]; the new view shown from frame ${r.levelShown}`,
        `  after a level down from a view still 3 s: ${seq(r.levelStill)} ms [normalised]; the new view shown from frame ${r.levelStillShown}`,
        `  after a level up from a view still 3 s: ${seq(r.levelUpStill)} ms [normalised]; the new view shown from frame ${r.levelUpStillShown}`,
        `  after a new season (as after a lighting step): ${seq(r.season)} ms [normalised]; every layer built again from frame ${r.seasonSettled}`,
        `  composed against every layer's own blit: ${r.compared.pixels} pixels differ in ${r.compared.frames} frames (at most by ${r.compared.maxDelta})`,
        `  memory: atlas ${r.memory.atlas.pages} pages, ${mb(r.memory.atlas.pageBytes)} MB of bytes + ${mb(r.memory.atlas.pageCanvasBytes)} MB of canvases`,
        `  ${backendLine('memory, the largest case backend', r.memory.caseMax)}`,
        `  ${backendLine('memory, one backend through every case', r.memory.session)}`,
        `  memory: JS heap ${r.memory.heap === null ? 'not given' : `${mb(r.memory.heap.used)} MB used of ${mb(r.memory.heap.total)} MB`}`,
        parts('after a turn', r.turn, r.turnParts),
        parts('after a level down', r.level, r.levelParts),
        parts('after a level down from a still view', r.levelStill, r.levelStillParts),
        parts('after a level up from a still view', r.levelUpStill, r.levelUpStillParts),
        parts('after a new season', r.season, r.seasonParts),
        `  the budget, ${FRAME_BUDGET_MS} ms on the frame normalised to a still frame of ${ms(STILL_REFERENCE_MS)} ms (this run's: ${ms(stillMs)} ms, the reference fortress's; × ${(STILL_REFERENCE_MS / stillMs).toFixed(3)}):`,
        ...budget.map(budgetLine),
      ].join('\n'),
    );
  }
  if (trace || profile) {
    const events = (JSON.parse((await browser.stopTracing()).toString('utf8')) as { traceEvents: TraceEvent[] }).traceEvents;
    if (trace) console.log([...longFrames(events), ...gcSummary(events)].join('\n'));
    // The kept frames (after the first 20) of the reference fortress at 4×.
    if (profile) console.log(profileOf(events, /^reference-fortress\.deepholm at 4× (2[1-9]|[3-5]\d|60)$/).join('\n'));
    // T-1115: the same at zoom 1.
    if (profile) console.log(profileOf(events, /^reference-fortress\.deepholm at 4× at zoom 1 (2[1-9]|[3-5]\d|60)$/).join('\n'));
    // T-1090: the same at zoom 4, the most zoomed-in view.
    if (profile) console.log(profileOf(events, /^reference-fortress\.deepholm at 4× at zoom 4 (2[1-9]|[3-5]\d|60)$/).join('\n'));
    // T-1051: the frames after a turn that make the held-back view ready and show it (frames 30–60), each on its own when over 8 ms.
    if (profile) console.log(profileOf(events, /^reference-fortress\.deepholm turn (3\d|[45]\d|60)$/).join('\n'));
    if (profile) for (const k of [38, 40]) console.log(profileOf(events, new RegExp(`^reference-fortress\\.deepholm turn ${k}$`)).join('\n'));
  }
  if (cdp !== null) console.log(allocations.lines(60, 15).join('\n'));
  expect(errors).toEqual([]);
  // The frame drawn at zoom 1 and blitted once is the frame drawn op by op, pixel for pixel.
  for (const r of results) expect(r.compared.pixels, r.fixture).toBe(0);
  // The atlas's page canvases, which the backend blits from, and its tinted frames, within their budget.
  for (const r of results) expect(r.memory.atlas.pageCanvasBytes + r.memory.session.tintCanvasBytes + r.memory.session.tintRasterBytes, r.fixture).toBeLessThanOrEqual(ATLAS_MEMORY_BUDGET);
  expect(results.length).toBe(FIXTURES.length);
  const out = process.env['GRAPHICS_FRAME_OUT'];
  if (out !== undefined && out !== '') {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(results.map((r, k) => ({ ...r, budget: budgets[k] })), null, 2)}\n`, 'utf8');
  }
});
