/**
 * The long session: one tab of the built game played for hours by a script that does what a player does, weighed every ten
 * minutes, and every hour set beside a new tab on the same save (`docs/process/testing-strategy.md` § The long session).
 *
 *   npm run build:test && npm run preview -- --host 127.0.0.1 --port 5177 --strictPort &
 *   LONG=play LONG_SAVE=test/fixtures/old-saves/2026-12-27-great-hall-siege.deepholm node test/perf/long-session.mjs
 *
 * `LONG`           play: the long session; repeat: one action over and over, the tab weighed between; hidden: a tab left in the
 *                  background, and a computer that sleeps; alone: the hall runs on and nothing is attached to the browser, then
 *                  as long with the script attached: what only the second gathers is the measuring's own.
 * `LONG_SAVE`      the hall.                          `LONG_DISPLAY`   graphics (default) or glyphs.
 * `LONG_HOURS`     how long to play (5).              `LONG_LOADS`     1: every ten minutes a load or a way round by the title.
 * `LONG_TIMES`     repeat: how often (200).           `LONG_ACTIONS`   repeat: which (all).
 * `LONG_HOURLY_MIN`, `LONG_WEIGH_MIN`                 minutes between two comparisons (60) and two weighings (10).
 * `LONG_HIDDEN_MIN`, `LONG_ASLEEP_MIN`                hidden: how long (60, 10).
 * `LONG_ALONE_MIN` alone: how long each way (60).      `LONG_SPEED`     alone: the game's speed (4; 0: it stands still).
 * `LONG_IDLE`      1: nobody plays, the hall runs on at 4x. `LONG_AUDIO`     off: without sound.
 * `LONG_SNAPSHOTS` 0: no heap snapshots.              `LONG_CHROME`    a browser of the machine instead of Playwright's.
 *
 * Out: `out/long-<name>.jsonl`, a line for each weighing, and the heaps by owner (`heap-owners.mjs`).
 *
 * A LEAK, as set down before the first run: after equal worlds the old tab holds over 10% more than the new one, or its frame or
 * tick is over 10% slower, and the difference grows from hour to hour.
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const env = (name, other) => (process.env[name] === undefined || process.env[name] === '' ? other : process.env[name]);
const MODE = env('LONG', 'play');
const PLAIN = MODE === 'hidden' || MODE === 'alone';
const SAVE = env('LONG_SAVE', 'test/fixtures/old-saves/2026-12-27-great-hall-siege.deepholm');
const DISPLAY = env('LONG_DISPLAY', 'graphics');
const HOURS = Number(env('LONG_HOURS', '5'));
const IDLE = env('LONG_IDLE', '0') === '1';
const AUDIO = env('LONG_AUDIO', 'on');
const LOADS = env('LONG_LOADS', '0') === '1';
const TIMES = Number(env('LONG_TIMES', '200'));
const ACTIONS = env('LONG_ACTIONS', '').split(/[ ,]+/).filter((a) => a !== '');
const HOURLY_MS = Number(env('LONG_HOURLY_MIN', '60')) * 60_000;
const WEIGH_MS = Number(env('LONG_WEIGH_MIN', '10')) * 60_000;
const SNAPSHOTS = env('LONG_SNAPSHOTS', '1') === '1';
const URL = env('LONG_URL', 'http://127.0.0.1:5177');
const OUT = resolve(env('LONG_OUT', 'out'));
const NAME = env('LONG_NAME', `${MODE}-${DISPLAY}-${basename(SAVE, '.deepholm').replace(/^[\d-]+/, '')}${LOADS ? '-loads' : ''}${IDLE ? '-idle' : ''}${AUDIO === 'on' ? '' : '-silent'}`);
const FILE = `${OUT}/long-${NAME}.jsonl`;
/** The stretch that two tabs are compared on: the game at 4× with the view still, then moving, ms; taken by turns, so many times each. */
const STILL_MS = Number(env('LONG_STILL_MS', '20000'));
const MOVING_MS = Number(env('LONG_MOVING_MS', '10000'));
const TURNS = 4;

mkdirSync(OUT, { recursive: true });
const began = Date.now();
const minute = () => Math.round((Date.now() - began) / 6000) / 10;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const say = (row) => {
  const line = { at: minute(), ...row };
  appendFileSync(FILE, `${JSON.stringify(line)}\n`);
  console.log(JSON.stringify(line));
};
const mb = (bytes) => Math.round((bytes / 1048576) * 10) / 10;

// ---------- a tab ----------

/** In the page before its scripts: each frame's work and the time between two, kept in rings so that the watch itself does not grow. */
function watchFrames() {
  const SIZE = 1 << 15;
  const ring = () => ({ of: new Float32Array(SIZE), n: 0 });
  const m = { work: ring(), gap: ring(), tick: ring(), put: (r, x) => { r.of[r.n % SIZE] = x; r.n += 1; } };
  window.__watch = m;
  const ask = window.requestAnimationFrame.bind(window);
  let last = 0;
  window.requestAnimationFrame = (run) => ask((t) => {
    const a = performance.now();
    run(t);
    m.put(m.work, performance.now() - a);
    if (last !== 0 && t !== last) m.put(m.gap, t - last);
    last = t;
  });
  m.take = () => {
    const out = {};
    for (const name of ['work', 'gap', 'tick']) {
      const r = m[name];
      const s = Array.from(r.of.subarray(0, Math.min(r.n, SIZE))).sort((x, y) => x - y);
      const at = (p) => Math.round((s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0) * 100) / 100;
      out[name] = { n: r.n, mean: Math.round((s.reduce((x, y) => x + y, 0) / Math.max(1, s.length)) * 100) / 100, median: at(0.5), p95: at(0.95), p99: at(0.99), worst: at(1) };
      r.n = 0;
    }
    return out;
  };
}

class Tab {
  constructor(page, cdp, name) {
    this.page = page;
    this.cdp = cdp;
    this.name = name;
    this.errors = [];
    this.counts = {};
    page.on('pageerror', (e) => { if (this.errors.length < 20) { this.errors.push(e.message); say({ tab: name, error: String(e.stack).slice(0, 600) }); } });
  }

  static async open(browser, name) {
    const context = PLAIN ? browser.contexts()[0] : await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    await page.addInitScript(watchFrames);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    const tab = new Tab(page, cdp, name);
    await page.goto(`${URL}/?display=${DISPLAY}&audio=${AUDIO}&motion=on`);
    await page.waitForFunction(() => window.__deepholm !== undefined, undefined, { timeout: 120_000 });
    await tab.until('main_menu');
    await page.evaluate(() => {
      const { host } = window.__deepholm;
      const step = host.step.bind(host);
      const m = window.__watch;
      host.step = (n) => { const a = performance.now(); step(n); m.put(m.tick, performance.now() - a); };
    });
    await page.locator('canvas#screen').click({ position: { x: 4, y: 4 } });
    return tab;
  }

  hook(body) { return this.page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`); }
  key(key) { return this.page.keyboard.press(key); }
  screen() { return this.hook('return h.screen();'); }
  /** The screen and the panel, and whether the hall still stands. */
  state() { return this.hook("const s = h.screen(); const on = h.host.started; return { screen: s, panel: on ? h.readers.ui.panel : null, speed: on ? h.host.speed() : 0, folk: on ? h.dwarves().length : 0, tick: on ? h.readers.calendar.tick : 0, ended: on && h.host.viewOnly };"); }

  async until(screen, ms = 90_000) {
    const end = Date.now() + ms;
    for (;;) {
      const now = await this.screen();
      if (now === screen) return;
      if (Date.now() > end) throw new Error(`${this.name}: ${screen} did not come, ${now} stands`);
      await wait(50);
    }
  }

  /** Back to the bare fortress from wherever the last step left the game. */
  async clear() {
    for (let k = 0; k < 14; k += 1) {
      const { screen, panel } = await this.state();
      if (screen === 'fortress' && panel === null) return true;
      await this.key(screen === 'confirm' ? 'n' : screen === 'game_menu' ? 'r' : 'Escape');
      await wait(60);
    }
    return false;
  }

  /** The game runs on at 4×, as a player has it go on after an alert. */
  async go() {
    const { screen, speed } = await this.state();
    if (screen === 'fortress' && speed !== 4) await this.hook('h.setSpeed(4);');
  }

  async stop() {
    await this.clear();
    await this.hook('h.setSpeed(0);');
  }

  /** The Load screen's import, as a player brings a file. */
  async bring(bytes) {
    if ((await this.screen()) !== 'main_menu') throw new Error('bring: from the title only');
    await this.key('l');
    await this.until('load');
    const chooser = this.page.waitForEvent('filechooser');
    await wait(200);
    await this.hook("h.key('i');");
    await (await chooser).setFiles({ name: 'hall.deepholm', mimeType: 'application/octet-stream', buffer: bytes });
    await wait(1500);
    await this.key('Enter');
    await this.until('fortress');
    await wait(500);
  }

  /** `F5`, and the save's bytes as the store holds them. */
  async save() {
    await this.clear();
    const before = await this.hook('return h.lastSaveId();');
    await this.key('F5');
    for (let k = 0; k < 400 && (await this.hook('return h.lastSaveId();')) === before; k += 1) await wait(50);
    await this.hook('await h.settled();');
  }

  async saved() {
    const text = await this.page.evaluate(async () => {
      const id = window.__deepholm.lastSaveId();
      const db = await new Promise((done, fail) => { const r = indexedDB.open('deepholm'); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
      const row = await new Promise((done, fail) => { const r = db.transaction('saves').objectStore('saves').get(id); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
      db.close();
      return row.blob;
    });
    return Buffer.from(text, 'base64');
  }

  /** `F9`, Yes. */
  async load() {
    await this.clear();
    const mark = await this.mark();
    await this.key('F9');
    await this.until('confirm');
    await this.key('y');
    await this.loaded(mark);
  }

  /** Another game than the one marked runs. */
  mark() { return this.hook('window.__world = new WeakRef(h.host.world); return true;'); }
  async loaded() {
    for (let k = 0; k < 1200; k += 1) {
      if (await this.hook("return h.screen() === 'fortress' && window.__world.deref() !== h.host.world;")) return;
      await wait(50);
    }
    throw new Error(`${this.name}: the save did not load`);
  }

  /** The game menu: Escape puts a tool in hand away first. */
  async menu() {
    for (let k = 0; k < 8; k += 1) {
      await this.clear();
      await this.key('Escape');
      for (let n = 0; n < 20; n += 1) { if ((await this.screen()) === 'game_menu') return; await wait(50); }
    }
    throw new Error(`${this.name}: the game menu did not come: ${JSON.stringify(await this.state())}`);
  }

  /** To the title and into the hall again by Continue. */
  async title() {
    await this.clear();
    await this.mark();
    await this.menu();
    await this.key('Shift+M');
    for (let k = 0; k < 100; k += 1) {
      const s = await this.screen();
      if (s === 'main_menu') break;
      if (s === 'confirm') await this.key('y');
      await wait(50);
    }
    await this.until('main_menu');
    await wait(150);
    await this.key('c');
    await this.loaded();
  }

  // ---------- what a player does ----------

  /** The same place, level and zoom for every measured stretch. */
  async sameView() {
    await this.clear();
    await this.key('Home');
    for (let k = 0; k < 8; k += 1) {
      const zoom = await this.hook('const v = h.isoView(); return v === null ? h.readers.ui.zoom : v.zoom;');
      const want = DISPLAY === 'graphics' ? 1 : 2;
      if (zoom === want) break;
      await this.key(zoom > want ? 'Control+ArrowDown' : 'Control+ArrowUp');
      await wait(120);
    }
    await this.key('Home');
    await this.page.mouse.move(1100, 560);
  }

  async hold(key, ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      await this.page.keyboard.down(key);
      await wait(33);
    }
    await this.page.keyboard.up(key);
  }

  async camera() {
    await this.go();
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) await this.hold(key, 900);
    for (let k = 0; k < 30; k += 1) { await this.page.mouse.move(500 + k * 30, 300 + Math.round(200 * Math.sin(k / 4)) + 150); await wait(25); }
    for (const way of [-1, -1, 1, 1, 1, -1]) { await this.page.keyboard.down('Control'); await this.page.mouse.wheel(0, way * 120); await this.page.keyboard.up('Control'); await wait(250); }
    for (const way of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown']) { await this.key(`Control+${way}`); await wait(250); }
    for (const turn of ['ArrowLeft', 'ArrowRight']) { await this.key(`Control+${turn}`); await wait(500); }
    await this.go();
  }

  async levels(n = 6) {
    for (const key of ['<', '>']) for (let k = 0; k < n; k += 1) { await this.key(key); await wait(150); }
    await this.go();
  }

  /** Every panel by its letter, its rows gone through with the keys and the wheel. */
  async panels() {
    const letters = await this.hook('return h.host.world.registrations.panels.map((p) => [p.id, p.hotkey]);');
    for (const [id, letter] of [...letters, ['help', '?'], ['log', 'a'], ['look', 'k'], ['designate', 'd']]) {
      await this.clear();
      await this.key(letter);
      await wait(200);
      if (['units', 'stocks', 'log', 'help', 'animals'].includes(id)) for (const tab of ['2', '3', '1']) { await this.key(tab); await wait(120); }
      if (id !== 'designate') for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'PageDown', 'PageUp', 'ArrowUp']) { await this.key(key); await wait(50); }
      await this.page.mouse.move(1600, 400);
      await this.page.mouse.wheel(0, 240);
      await this.page.mouse.move(1600, 700);
      await wait(150);
      await this.go();
    }
    await this.clear();
  }

  /** The pages over the map: settings, saves, the far map, the labor manager, and the Look view of what lies about. */
  async pages() {
    for (const key of ['Shift+O', 'Shift+L']) {
      await this.clear();
      await this.key('Escape');
      await wait(150);
      await this.key(key);
      await wait(400);
      for (let k = 0; k < 6; k += 1) { await this.key('ArrowDown'); await wait(50); }
    }
    await this.clear();
    await this.key('r');
    await wait(150);
    await this.key('w');
    await wait(500);
    for (let k = 0; k < 6; k += 1) { await this.key('ArrowDown'); await wait(80); }
    await this.clear();
    await this.key('u');
    await wait(150);
    await this.key('l');
    await wait(400);
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight']) { await this.key(key); await wait(60); }
    await this.clear();
    for (const [x, y] of [[900, 500], [1000, 600], [800, 620], [1100, 450]]) {
      await this.page.mouse.click(x, y);
      await wait(250);
      await this.key('ArrowDown');
      await this.key('Enter');
      await wait(150);
    }
    await this.clear();
    await this.go();
  }

  /** Dig marked over a box and taken back. */
  async mark3() {
    await this.clear();
    await this.key('d');
    await wait(120);
    await this.page.mouse.move(700, 400);
    await this.page.mouse.down();
    await this.page.mouse.move(820, 480, { steps: 4 });
    await this.page.mouse.up();
    await wait(200);
    await this.key('Escape');
    await this.key('Escape');
    await this.key('Control+z');
    await wait(150);
    await this.clear();
  }

  async round() {
    await this.go();
    await this.camera();
    await this.levels();
    await this.mark3();
    await this.panels();
    await this.pages();
    await this.sameView();
    await this.go();
    await wait(8000);
    await this.go();
  }

  // ---------- its weight ----------

  async weigh(pid) {
    for (let k = 0; k < 3; k += 1) { await this.cdp.send('HeapProfiler.collectGarbage'); await wait(250); }
    const use = await this.cdp.send('Runtime.getHeapUsage');
    const metrics = Object.fromEntries((await this.cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    const count = async (name, sum = 'this.length') => {
      const proto = await this.cdp.send('Runtime.evaluate', { expression: `typeof ${name} === 'undefined' ? null : ${name}.prototype`, objectGroup: 'weigh' });
      if (proto.result.objectId === undefined) return 0;
      const { objects } = await this.cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId, objectGroup: 'weigh' });
      const { result } = await this.cdp.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: `function () { return ${sum}; }`, returnByValue: true });
      return result.value;
    };
    const pixels = 'this.reduce((t, c) => t + (c.width ?? 0) * (c.height ?? 0) * 4, 0)';
    const row = {
      heap: mb(use.usedSize), buffers: mb(use.backingStorageSize ?? 0), dom: mb(use.embedderHeapUsedSize ?? 0), all: mb(use.usedSize + (use.backingStorageSize ?? 0)),
      nodes: metrics['Nodes'], listeners: metrics['JSEventListeners'],
      canvases: await count('HTMLCanvasElement'), canvasMB: mb(await count('HTMLCanvasElement', pixels)), offscreen: await count('OffscreenCanvas'), bitmaps: await count('ImageBitmap'),
      audio: await count('AudioNode'), samples: await count('AudioBuffer'), workers: await count('Worker'),
    };
    await this.cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'weigh' });
    if (pid !== undefined) try { row.rss = mb(Number(/RssAnon:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1]) * 1024); } catch { /* No such file on this machine. */ }
    return row;
  }

  async snapshot(file) {
    if (!SNAPSHOTS) return;
    const path = `${OUT}/${file}.heapsnapshot`;
    const fd = openSync(path, 'w');
    const take = ({ chunk }) => writeSync(fd, chunk);
    this.cdp.on('HeapProfiler.addHeapSnapshotChunk', take);
    await this.cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    this.cdp.off('HeapProfiler.addHeapSnapshotChunk', take);
    closeSync(fd);
    execFileSync('node', ['--max-old-space-size=6000', 'test/perf/heap-owners.mjs', path, `${OUT}/owners-${NAME}-${file}.json`, '8000'], { stdio: 'inherit' });
    rmSync(path);
  }

  /** The store: how many saves, how much of the disk, and how long the list of them takes. */
  store() {
    return this.page.evaluate(async () => {
      const { usage } = await navigator.storage.estimate();
      const db = await new Promise((done, fail) => { const r = indexedDB.open('deepholm'); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
      const all = (ask) => new Promise((done, fail) => { const r = ask(db.transaction('saves').objectStore('saves')); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
      const saves = (await all((s) => s.getAllKeys())).length;
      const t = performance.now();
      const rows = await all((s) => s.getAll());
      const listMs = Math.round(performance.now() - t);
      const newest = rows.reduce((a, b) => ((a?.writtenAt ?? 0) > (b.writtenAt ?? 0) ? a : b), null);
      db.close();
      return { saves, storeMB: Math.round((usage ?? 0) / 104857.6) / 10, listMs, saveKB: Math.round(((newest?.blob.length ?? 0) * 3) / 4 / 1024) };
    });
  }

  take() { return this.page.evaluate(() => window.__watch.take()); }

  /** Where the time of a stretch at 4x goes: each function's own ms a thousand ticks, by its place in the built file. */
  async profile() {
    await this.sameView();
    await this.go();
    await wait(1500);
    await this.cdp.send('Profiler.enable');
    await this.cdp.send('Profiler.setSamplingInterval', { interval: 250 });
    const from = (await this.state()).tick;
    await this.cdp.send('Profiler.start');
    for (let k = 0; k < 20; k += 1) { await wait(1000); await this.go(); }
    const { profile } = await this.cdp.send('Profiler.stop');
    const ticks = (await this.state()).tick - from;
    await this.cdp.send('Profiler.disable');
    await this.stop();
    const place = new Map(profile.nodes.map(({ id, callFrame: f }) => [id, `${f.functionName} ${f.url.split('/').pop()}:${f.lineNumber + 1}:${f.columnNumber}`]));
    const own = {};
    profile.samples.forEach((id, k) => { const at = place.get(id); own[at] = (own[at] ?? 0) + (profile.timeDeltas[k] ?? 0) / ticks; });
    return { ticks, own: Object.fromEntries(Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, 1500).map(([k, v]) => [k, Math.round(v * 10) / 10])) };
  }

  /** The compared stretch: the view still, then moving. */
  async stretch() {
    await this.sameView();
    await this.go();
    await wait(1500);
    await this.take();
    const until = Date.now() + STILL_MS;
    while (Date.now() < until) { await wait(1000); await this.go(); }
    const still = await this.take();
    for (let k = 0; k < MOVING_MS / 2000; k += 1) { await this.hold('ArrowRight', 1000); await this.hold('ArrowLeft', 1000); await this.go(); }
    const moving = await this.take();
    await this.stop();
    return { still, moving };
  }
}

// ---------- the browser ----------

const chrome = env('LONG_CHROME', '');
/**
 * A browser as a player has it: Playwright tells every page of its own that it is in sight, so a tab behind another would never know
 * that it is hidden.
 */
let child = null;
async function plain() {
  if (child === null) child = spawn(chrome === '' ? chromium.executablePath() : chrome, ['--headless=new', '--no-sandbox', '--remote-debugging-port=9337', `--user-data-dir=${mkdtempSync(`${OUT}/profile-`)}`, '--window-size=1920,1080', ...args, 'about:blank'], { stdio: 'ignore' });
  for (let k = 0; ; k += 1) {
    try { return await chromium.connectOverCDP('http://127.0.0.1:9337', { noDefaults: true }); } catch (error) { if (k > 60) throw error; }
    await wait(500);
  }
}
const args = ['--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--no-first-run'];
/** The whole browser without a window, not the small one: it has tabs that can be hidden. */
let browser = PLAIN ? await plain() : await chromium.launch({ headless: true, args, ...(chrome === '' ? { channel: 'chromium' } : { executablePath: chrome }) });
let root = await browser.newBrowserCDPSession();
const processes = async () => (await root.send('SystemInfo.getProcessInfo')).processInfo;
const rssOf = (pid) => { try { return mb(Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1]) * 1024); } catch { return null; } };
/** The process that draws a tab opened just now: the renderer that was not there before. */
async function opened(name) {
  const before = new Set((await processes()).filter((p) => p.type === 'renderer').map((p) => p.id));
  const tab = await Tab.open(browser, name);
  const fresh = (await processes()).filter((p) => p.type === 'renderer' && !before.has(p.id));
  // The one that has worked the most is the page's own.
  tab.pid = fresh.sort((a, b) => b.cpuTime - a.cpuTime)[0]?.id;
  return tab;
}
/** What Chrome's own allocators hold for a process, MB: the part of its memory that no heap snapshot knows of. */
async function allocators(pid) {
  const events = [];
  const take = ({ value }) => { events.push(...value); };
  root.on('Tracing.dataCollected', take);
  const done = new Promise((ok) => { root.once('Tracing.tracingComplete', ok); });
  await root.send('Tracing.start', { traceConfig: { includedCategories: ['disabled-by-default-memory-infra'], excludedCategories: ['*'], memoryDumpConfig: { triggers: [] } } });
  await root.send('Tracing.requestMemoryDump', { levelOfDetail: 'detailed' });
  await root.send('Tracing.end');
  await done;
  root.off('Tracing.dataCollected', take);
  const out = {};
  for (const e of events) if (e.ph === 'v' && e.pid === pid) for (const [name, { attrs }] of Object.entries(e.args?.dumps?.allocators ?? {})) {
    const size = mb(parseInt(attrs?.size?.value ?? '0', 16));
    if (size >= 1 && name.split('/').length <= 3 && !/0x[0-9a-f]{6}|global\/|__[0-9a-f]{8}/i.test(name)) out[name] = size;
  }
  return out;
}
const gpu = async () => rssOf((await processes()).find((p) => p.type === 'GPU')?.id);

const mean = (rows, pick) => Math.round((rows.reduce((t, r) => t + pick(r), 0) / rows.length) * 100) / 100;
const pooled = (rows) => ({
  tickMs: mean(rows, (r) => r.still.tick.mean), tickMedian: mean(rows, (r) => r.still.tick.median), tickP99: mean(rows, (r) => r.still.tick.p99),
  frame: mean(rows, (r) => r.still.work.mean), frameMedian: mean(rows, (r) => r.still.work.median), frameP99: mean(rows, (r) => r.still.work.p99),
  movingFrame: mean(rows, (r) => r.moving.work.mean), movingP99: mean(rows, (r) => r.moving.work.p99), gapMedian: mean(rows, (r) => r.moving.gap.median), ticks: rows.reduce((t, r) => t + r.still.tick.n, 0),
});

/** The old tab and a new one on the same save, the same round played in both, weighed and timed by turns. */
async function beside(old, hour, reload, pictures) {
  await old.stop();
  await old.save();
  const bytes = await old.saved();
  const fresh = await opened('new');
  await fresh.bring(bytes);
  if (reload) await old.load();
  const tabs = [['old', old], ['new', fresh]];
  for (const [, tab] of tabs) { await tab.round(); await tab.stop(); }
  const rows = { old: [], new: [] };
  for (let k = 0; k < TURNS; k += 1) for (const [name, tab] of k % 2 === 0 ? tabs : [...tabs].reverse()) rows[name].push(await tab.stretch());
  const out = {};
  for (const [name, tab] of tabs) {
    const { tick, folk } = await tab.state();
    out[name] = { tick, folk, ...(await tab.weigh(tab.pid)), ...pooled(rows[name]) };
    say({ allocators: name, beside: hour, ...(await allocators(tab.pid)) });
  }
  say({ beside: hour, reload, save: Math.round(bytes.length / 1024), ...out });
  if (hour !== 0) writeFileSync(`${OUT}/profile-${NAME}-h${hour}${reload ? '-loaded' : ''}.json`, JSON.stringify({ old: await old.profile(), new: await fresh.profile() }));
  if (pictures) for (const [name, tab] of tabs) await tab.snapshot(`h${hour}${reload ? '-loaded' : ''}-${name}`);
  await fresh.page.context().close();
}

async function play() {
  const start = readFileSync(SAVE);
  const tab = await opened('old');
  await tab.bring(start);
  const first = await tab.state();
  say({ hall: basename(SAVE), display: await tab.hook('return h.display();'), folk: first.folk, tick: first.tick, loads: LOADS });
  await tab.round();
  await tab.save();
  let whole = await tab.saved();
  await beside(tab, 0, false, false);
  const end = began + HOURS * 3_600_000;
  let nextWeigh = Date.now() + WEIGH_MS;
  let nextHour = Date.now() + HOURLY_MS;
  let nextLoad = Date.now() + WEIGH_MS / 2;
  let rounds = 0;
  let done = 0;
  let hour = 0;
  let byTitle = false;
  await tab.take();
  let lost = 0;
  let fell = 0;
  while (Date.now() < end) {
    try {
      if (IDLE) for (let k = 0; k < 30; k += 1) { await tab.go(); await wait(1000); }
      else await tab.round();
      lost = 0;
    } catch (error) {
      say({ stumbled: String(error).slice(0, 300) });
      lost += 1;
      if (lost > 5) throw error;
      await tab.clear();
    }
    rounds += 1;
    const now = await tab.state();
    if (now.ended || now.folk < first.folk / 2) {
      // The hall has fallen or nearly: a player goes back to the last save in which it stood.
      say({ fallen: now.folk, tick: now.tick });
      await tab.menu();
      await tab.key('Shift+M');
      for (let k = 0; k < 100 && (await tab.screen()) !== 'main_menu'; k += 1) { if ((await tab.screen()) === 'confirm') await tab.key('y'); await wait(50); }
      // A save on the eve of its fall falls again: then from the start.
      if (Date.now() - fell < 15 * 60_000) whole = start;
      fell = Date.now();
      await tab.bring(whole);
    }
    if (LOADS && Date.now() >= nextLoad) {
      nextLoad = Date.now() + WEIGH_MS;
      try {
        await tab.save();
        if (byTitle) await tab.title(); else await tab.load();
        byTitle = !byTitle;
        await tab.key('F6'); await wait(1500); await tab.key('F6'); await wait(1500);
      } catch (error) { say({ stumbled: String(error).slice(0, 300) }); }
    }
    if (Date.now() >= nextWeigh) {
      nextWeigh = Date.now() + WEIGH_MS;
      const speed = await tab.take();
      await tab.stop();
      const at = await tab.state();
      say({ weigh: minute(), rounds, tick: at.tick, days: Math.round((at.tick - done) / 1200), folk: at.folk, ...(await tab.weigh(tab.pid)), gpu: await gpu(), ...(await tab.store()), ticks: speed.tick, work: speed.work, gap: speed.gap });
      say({ allocators: 'old', weigh: minute(), ...(await allocators(tab.pid)) });
      done = at.tick;
      await tab.save();
      if (at.folk >= first.folk * 0.7) whole = await tab.saved();
      await tab.take();
    }
    if (Date.now() >= nextHour) {
      nextHour = Date.now() + HOURLY_MS;
      hour += 1;
      await beside(tab, hour, false, false);
      await tab.take();
    }
  }
  await beside(tab, 'end', false, true);
  if ((await tab.state()).ended) return;
  await beside(tab, 'end', true, true);
}

// ---------- one action over and over ----------

const ACTS = {
  panels: { per: 20, of: async (tab) => { await tab.panels(); } },
  pages: { per: 8, of: async (tab) => { await tab.pages(); } },
  level: { per: 2, of: async (tab) => { await tab.key('<'); await wait(90); await tab.key('>'); await wait(90); } },
  zoom: { per: 2, of: async (tab) => { await tab.key('Control+ArrowUp'); await wait(120); await tab.key('Control+ArrowDown'); await wait(120); } },
  turn: { per: 2, of: async (tab) => { await tab.key('Control+ArrowLeft'); await wait(120); await tab.key('Control+ArrowRight'); await wait(120); } },
  undo: { per: 1, of: async (tab) => { await tab.mark3(); } },
  display: { per: 2, of: async (tab) => { await tab.key('F6'); await wait(300); await tab.key('F6'); await wait(300); } },
  resize: { per: 2, of: async (tab) => { for (const [width, height] of [[1700, 950], [1920, 1080]]) { await tab.page.setViewportSize({ width, height }); await wait(200); } } },
  load: { per: 1, of: async (tab) => { await tab.load(); await wait(200); } },
  title: { per: 1, of: async (tab) => { await tab.title(); await wait(200); } },
  save: { per: 1, of: async (tab) => { await tab.hook('h.step(1);'); await tab.save(); } },
};

async function repeat() {
  const tab = await opened('tab');
  await tab.bring(readFileSync(SAVE));
  await tab.round();
  await tab.stop();
  await tab.save();
  for (const name of ACTIONS.length > 0 ? ACTIONS : Object.keys(ACTS)) {
    const { per, of } = ACTS[name];
    const runs = Math.max(2, Math.ceil(TIMES / per));
    await tab.stop();
    await tab.sameView();
    // What the first times leave is a cache filled; what the later ones leave is a leak.
    const rows = [];
    const t = Date.now();
    for (let part = 0; part < 4; part += 1) {
      for (let k = 0; k < (part === 0 ? Math.max(2, Math.ceil(runs / 5)) : Math.ceil(runs / 2)); k += 1) {
        await of(tab);
        await tab.hook('if (h.host.started) h.setSpeed(0);');
      }
      await tab.stop();
      await tab.sameView();
      await wait(6000);
      rows.push(await tab.weigh(tab.pid));
      if (part === 1 || part === 3) await tab.snapshot(`${name}-${part}`);
    }
    const store = await tab.store();
    const half = Math.ceil(runs / 2) * per;
    const grown = (field) => rows.slice(1).map((r, k) => Math.round((r[field] - rows[k][field]) * 10) / 10);
    say({ action: name, times: half * 2 + half, seconds: Math.round((Date.now() - t) / 1000), kbEach: Math.round(((rows[3].all - rows[1].all) * 1024 * 10) / (2 * half)) / 10,
      grown: Object.fromEntries(['heap', 'buffers', 'dom', 'nodes', 'listeners', 'canvases', 'canvasMB', 'audio', 'workers', 'rss'].map((f) => [f, grown(f)])), last: rows[3], ...store });
  }
}

// ---------- a tab out of sight, a computer asleep ----------

async function hidden() {
  const tab = await opened('tab');
  await tab.bring(readFileSync(SAVE));
  await tab.sameView();
  const look = () => tab.hook("return { hidden: document.hidden, tick: h.readers.calendar.tick, speed: h.host.speed(), slow: h.host.loadSheddingActive, now: Math.round(performance.now() / 1000), frames: window.__watch.work.n };");
  const watched = async (name, ms, parts) => {
    for (let k = 0; k <= parts; k += 1) {
      const row = await look();
      say({ [name]: k, ...row });
      if (k < parts) await wait(ms / parts);
    }
  };
  await tab.hook('h.setSpeed(4);');
  await watched('seen', 20_000, 4);
  await tab.take();
  const other = await tab.page.context().newPage();
  await other.goto('about:blank');
  await other.bringToFront();
  await wait(500);
  say({ away: true, ...(await look()) });
  await watched('hidden', Number(env('LONG_HIDDEN_MIN', '60')) * 60_000, 6);
  say({ stillAway: true, ...(await tab.weigh(tab.pid)) });
  await tab.take();
  await tab.page.bringToFront();
  await wait(50);
  await watched('back', 12_000, 24);
  say({ backFrames: await tab.take() });
  // A computer that sleeps: every process of the browser stands still, the page stays in sight, and the clock goes on.
  const all = (await processes()).map((p) => p.id);
  await tab.hook('h.setSpeed(4);');
  await wait(3000);
  say({ beforeSleep: true, ...(await look()) });
  for (const pid of all) process.kill(pid, 'SIGSTOP');
  await wait(Number(env('LONG_ASLEEP_MIN', '10')) * 60_000);
  for (const pid of all.reverse()) process.kill(pid, 'SIGCONT');
  await watched('woken', 12_000, 24);
  say({ wokenFrames: await tab.take() });
}

/** What a tab gathers that nobody looks into, and what it gathers while the script is attached. */
async function alone() {
  const speed = Number(env('LONG_SPEED', '4'));
  const ms = Number(env('LONG_ALONE_MIN', '60')) * 60_000;
  const anon = (pid) => mb(Number(/RssAnon:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1]) * 1024);
  for (const attached of [false, true]) {
    let tab = await opened(attached ? 'attached' : 'alone');
    await tab.bring(readFileSync(SAVE));
    await tab.sameView();
    await tab.hook(`window.__keep = setInterval(() => { if (h.screen() === 'fortress' && h.host.speed() !== ${speed}) h.setSpeed(${speed}); }, 1000); return true;`);
    await wait(60_000);
    // The one renderer at work: a tab of a plain browser may begin in a process that was there before it.
    tab.pid = (await processes()).filter((p) => p.type === 'renderer').sort((a, b) => b.cpuTime - a.cpuTime)[0].id;
    const weighed = async (when) => {
      say({ [attached ? 'attached' : 'alone']: when, speed, ...(await tab.state()), ...(await tab.weigh(tab.pid)) });
      say({ allocators: attached ? 'attached' : 'alone', when, ...(await allocators(tab.pid)) });
    };
    await weighed('before');
    const { pid } = tab;
    const end = Date.now() + ms;
    if (!attached) await browser.close();
    for (let next = Date.now(); Date.now() < end; await wait(1000)) {
      if (attached) await tab.state();
      if (Date.now() >= next) { next += ms / 6; say({ attached, rss: anon(pid) }); }
    }
    if (!attached) {
      browser = await plain();
      root = await browser.newBrowserCDPSession();
      const page = browser.contexts()[0].pages().find((p) => p.url().startsWith(URL));
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Performance.enable');
      tab = new Tab(page, cdp, 'alone');
      tab.pid = pid;
    }
    await weighed('after');
    await tab.page.close();
  }
}

try {
  if (MODE === 'play') await play();
  else if (MODE === 'alone') await alone();
  else if (MODE === 'repeat') await repeat();
  else if (MODE === 'hidden') await hidden();
  else throw new Error(`LONG=${MODE}?`);
  say({ done: true });
} finally {
  await browser.close();
  child?.kill();
}
