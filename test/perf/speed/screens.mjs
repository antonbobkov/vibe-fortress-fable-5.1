/**
 * What each panel and screen costs in a played hall: the longest key, the frame, and what the open panel
 * adds to a running game's frame. The real game (a test build) in headless Chrome at 1920 x 1080, driven
 * by keys and the pointer as a player drives it, on a save of the player's own.
 *
 *   npx vite build --mode test --minify false --outDir <dist>
 *   node test/perf/slow-screens.mjs <dist> <save.deepholm> <out.json> [graphics|glyphs]
 *
 * ONLY=units,jobs  only the cases whose names start so
 * PROFILE=1        prints the dearest functions of each case (own time, and with what they call), and
 *                  PROFILE=drawSidebar those under that function only, over the running frames alone
 * TEXTS=<file>     writes the screen's text after every key, to compare two builds: the texts are the same
 *                  for the same save and the same code, for every case loads the save again
 * CHROME=<path>    the browser (default /usr/bin/google-chrome)
 *
 * A key's time is the key handled and the frame it owes drawn, as the main thread's own processor time: the
 * GPU process's work and the waits for it are not in it, nor is another program's share of the machine.
 * Every case is played PASSES times (default 3) from the same save, and each key and frame counts at its
 * quickest. A running frame is one drawn after two ticks; what the panel adds is that less the same frame
 * with no panel open. The simulation does not run by itself here (speed 0): the script steps it, so two
 * runs see the same worlds.
 */
import http from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from '@playwright/test';

const [dist, save, outFile, mode = 'graphics'] = process.argv.slice(2);
const ONLY = (process.env.ONLY ?? '').split(',').filter((s) => s !== '');
const PROFILE = process.env.PROFILE ?? '';
const RUN_FRAMES = Number(process.env.RUN_FRAMES ?? 16);
const PASSES = PROFILE !== '' ? 1 : Number(process.env.PASSES ?? 3);
const LONG_KEY_MS = 50;

const repeat = (key, n) => Array.from({ length: n }, () => key);
const DOWN = repeat('ArrowDown', 6);
const LIST = [...DOWN, 'ArrowUp', 'PageDown', 'PageUp'];
const typed = (word) => ['/', ...word, 'Enter'];

/**
 * The cases: `open` brings the screen up, `keys` are timed. A key is a key's name, `^s` with Ctrl, `+x` with
 * Shift; `tile:<what>` walks Look's cursor to a tile (the fullest, or a building of a type), and `building`
 * opens the building there. `run: false` is a screen that stops the game.
 */
const CASES = [
  { name: 'map', open: [], keys: ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', '<', '<', '>', '>', '^ArrowDown', '^ArrowUp', '^ArrowRight', '^ArrowLeft', 'Home'] },
  { name: 'dwarves in sight', open: ['u', '1', 'c', 'Escape'], keys: ['ArrowRight', 'ArrowLeft'] },
  { name: 'raids', open: ['r'], keys: [...LIST, 'g', 'g'] },
  { name: 'far map', open: ['r', 'w'], keys: ['ArrowDown', 'ArrowDown', 'ArrowUp'], run: false },
  { name: 'send', open: ['r', 'ArrowDown', 'Enter'], keys: ['ArrowDown', 'ArrowDown', 'ArrowUp'], run: false },
  { name: 'tale', open: ['r', 't'], keys: [' ', ' ', 'ArrowRight', 'ArrowLeft'], run: false },
  { name: 'units', open: ['u', '1'], keys: [...LIST, ' ', '*', '*', 'i', 'i', 'w', 'w', ']', '[', 'v', 'v', 'f', 'c'] },
  { name: 'units title', open: ['u', '1', 't'], keys: ['ArrowDown', 'ArrowDown'] },
  { name: 'units squad', open: ['u', '1', ' ', 'm'], keys: ['ArrowDown', 'ArrowDown'] },
  { name: 'units filter', open: ['u', '1'], keys: typed('min') },
  { name: 'units all', open: ['u', '2'], keys: [...LIST, 'g', 'g', 'g', 'g', 'g', ...LIST, 'c'] },
  { name: 'dwarf view', open: ['u', '1', 'Enter'], keys: ['PageDown', 'PageDown', 'PageUp', 'Tab', 'Tab', '+Tab', 'f', 'f', 'c', 'h', 'Backspace'] },
  { name: 'labors', open: ['l'], keys: [...DOWN, 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'a', 'a'] },
  { name: 'labor manager', open: ['l', 'Enter'], keys: [...DOWN, 'ArrowRight', 'ArrowRight', 'PageDown', 'PageUp', ' ', '*', '*', 'Enter', 'Enter', '+', '-', 'm', 'End', 'Home', 'i', 'i'] },
  { name: 'labor templates', open: ['l', 'Enter', 't'], keys: ['ArrowDown', 'ArrowDown', 'ArrowUp'] },
  { name: 'jobs', open: ['j'], keys: [...LIST, 'l', 'l', 'l', 's', 's', 's', 's', 'Tab', 'ArrowDown', 'Tab', 'p', 'Enter'] },
  { name: 'jobs filter', open: ['j'], keys: typed('haul') },
  { name: 'orders', open: ['o'], keys: [...LIST, '+', '-', 'm', 'm', 'p', 'f', 'Escape'] },
  { name: 'orders material', open: ['o', 'f'], keys: ['ArrowDown', 'ArrowDown', 'ArrowDown'] },
  { name: 'orders add', open: ['o', 'n'], keys: [...LIST, 'b', 'e', 'd', 'Backspace', 'Backspace', 'Backspace', 'Tab', 'ArrowDown', 'Enter'] },
  { name: 'stocks', open: ['s'], keys: [...DOWN, 'Enter', ...DOWN, 'Enter', ...DOWN, 'Enter', ...DOWN, 'ArrowUp', 'PageDown', 'PageUp', 'f', 'f'] },
  { name: 'stocks filter', open: ['s'], keys: typed('oak') },
  { name: 'stocks artifacts', open: ['s', '2'], keys: ['ArrowDown', 'ArrowDown', 'ArrowUp', '1'] },
  { name: 'stocks depot', open: ['s', 't'], keys: [...DOWN, ' ', 'ArrowDown', ' ', 'Enter', 'ArrowUp', ...typed('o')] },
  { name: 'military', open: ['m'], keys: [...DOWN, 'ArrowUp', 'i', 'i', 'j', 'j', 'm', 'm', '2', '1'] },
  { name: 'military members', open: ['m', 'a'], keys: [...DOWN, ' ', '*', '*'] },
  { name: 'military leader', open: ['m', 'l'], keys: ['ArrowDown', 'ArrowDown'] },
  { name: 'military weapon', open: ['m', 'w'], keys: ['ArrowDown', 'ArrowDown', 'ArrowDown'] },
  { name: 'military armor', open: ['m', 'g'], keys: ['ArrowDown', 'ArrowDown', 'ArrowDown'] },
  { name: 'military barracks', open: ['m', 'b'], keys: ['ArrowDown', 'ArrowDown'] },
  { name: 'military station', open: ['m', 's'], keys: ['ArrowRight', 'ArrowDown'] },
  { name: 'military kill', open: ['m', '+k'], keys: ['ArrowRight', 'ArrowDown'] },
  { name: 'threats', open: ['t'], keys: [...LIST, 'Tab', 'Enter', 'ArrowDown', 'PageDown', 'Backspace'] },
  { name: 'animals', open: ['n'], keys: [...LIST, 'c', 'Escape'] },
  { name: 'animals pasture', open: ['n', 'p'], keys: ['ArrowDown', 'ArrowDown'] },
  { name: 'animals wild', open: ['n', '2'], keys: [...LIST, 'h', 'h', 'Enter'] },
  { name: 'bestiary', open: ['n', '3'], keys: [...LIST, 'Enter'] },
  { name: 'zones', open: ['z'], keys: ['Tab', 'Tab', 'Tab', '+Tab', 'PageDown', 'PageUp', ...typed('st')] },
  { name: 'zone settings', open: ['z', 'Tab', 'Enter'], keys: [...DOWN, 'PageDown', 'PageUp', 'g', 'ArrowDown', 'ArrowDown', 'Enter', 'q', 'ArrowDown', 'v', 'Escape'] },
  { name: 'zone stockpile', open: ['z', ...typed('stockpile'), 'Tab', 'Enter'], keys: ['g', ...DOWN, 'Enter', 'ArrowDown', ' ', ' ', 'q', 'ArrowDown', '+', '-', 'v', 'ArrowDown', 'Escape', 'p', 'ArrowDown', 'Escape'] },
  { name: 'zone bedroom', open: ['z', ...typed('bedroom'), 'Tab', 'Enter'], keys: ['o', 'ArrowDown', 'ArrowDown', 'Escape'] },
  { name: 'zone farm', open: ['z', ...typed('farm'), 'Tab', 'Enter'], keys: ['ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown', 'Backspace'] },
  { name: 'zone pasture', open: ['z', ...typed('pasture'), 'Tab', 'Enter'], keys: ['PageDown', 'PageUp'] },
  { name: 'zone drawing', open: ['z', 's'], keys: ['ArrowRight', '+ArrowRight', 'Enter', '+ArrowRight', '+ArrowDown', 'ArrowRight', 'ArrowDown', 'Enter'] },
  { name: 'designate', open: ['d'], keys: ['c', 'w', 'r', 's', 'e', 't', 'g', '+k', '+k', 'f', 'd', '+', '-', 'ArrowRight', 'Enter', '+ArrowRight', '+ArrowDown', 'Enter'] },
  { name: 'build menus', open: ['b'], keys: ['c', ...DOWN, 'f', ...LIST, 'w', ...DOWN, 'm', ...DOWN, 't', ...DOWN, 's', ...DOWN] },
  { name: 'build placing', open: ['b', 'w', 'Enter'], keys: ['ArrowRight', 'ArrowDown', '+ArrowRight', 'r', 'x', 'x', 'Backspace'] },
  { name: 'build walls', open: ['b', 'c', 'Enter'], keys: ['ArrowRight', '+Enter', '+ArrowRight', '+ArrowDown', 'ArrowRight', 'x', 'x'] },
  { name: 'civilizations', open: ['c'], keys: ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'a', ...DOWN, 'Escape'] },
  { name: 'depot', open: ['c', 'd'], keys: [...DOWN, 'ArrowUp'] },
  { name: 'trade', open: ['c', 'd', 'broker'], keys: [...LIST, '+', 'a', '-', 'Tab', ...DOWN, '+', '-', 'Home'], run: false },
  { name: 'population', open: ['p'], keys: ['+', '-'] },
  { name: 'mood', open: ['e'], keys: [...LIST, 's', 's', 'Enter', 'ArrowDown', 'Backspace'] },
  { name: 'log', open: ['a'], keys: [...LIST, '2', '3', '1', 'PageDown', 'PageDown', ...typed('oak'), 'Enter'] },
  { name: 'look at the fullest tile', open: ['tile:full'], keys: ['PageDown', 'PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft'] },
  { name: 'item view', open: ['tile:full', 'Enter'], keys: ['PageDown', 'h', 'Backspace', 'c'] },
  { name: 'building', open: ['tile:wagon|chest', 'building'], keys: [...DOWN, 'PageDown'] },
  { name: 'workshop', open: ['tile:mason|forge|kitchen|smelter', 'building'], keys: [...DOWN, 'ArrowUp', 'f', 'Escape', 'w', 'w', 'o'] },
  { name: 'overlays', open: ['f'], keys: ['ArrowDown', 'Enter', 'Enter', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter'] },
  { name: 'calendar', open: ['y'], keys: ['PageDown', 'PageUp'] },
  { name: 'help', open: ['?'], keys: [...LIST, '2', 'PageDown', '3', '1'] },
  { name: 'debug', open: ['F12'], keys: ['ArrowDown', 'PageDown', 'h'] },
  { name: 'game menu', open: ['Escape'], keys: ['ArrowDown', 'ArrowDown', 'ArrowUp'], run: false },
  { name: 'settings', open: ['Escape', '+o'], keys: [...LIST, 'Tab', 'ArrowDown', 'Tab', 'ArrowDown', 'ArrowDown'], run: false },
  { name: 'save menu', open: ['^s'], keys: ['ArrowDown', 'ArrowDown', 'ArrowUp'], run: false },
  { name: 'load', open: ['Escape', '+l'], keys: ['ArrowDown', 'ArrowDown', 'ArrowUp'], run: false },
  { name: 'dialog', open: ['F9'], keys: ['ArrowDown', 'ArrowRight'], run: false },
];

/** The screens outside a running fortress, one after another in one walk from the fortress: it is retired, and a new world made to the embark. */
const OUTER = [
  { name: 'outer legend', open: ['Escape', '+x', 'y', 'screen:legend'], keys: [...LIST] },
  { name: 'outer main menu', open: ['Escape', 'screen:main_menu'], keys: [...DOWN, 'ArrowUp'] },
  { name: 'outer legends', open: ['g', 'screen:legend'], keys: ['ArrowDown', 'Enter', ...LIST, 'Escape'] },
  { name: 'outer new world', open: ['Escape', 'screen:main_menu', 'n', 'screen:world_gen', ...Array(20).fill('Backspace'), '7', 'Enter', 'g', 'until:100%'], keys: [] },
  { name: 'outer world map', open: ['Enter', 'screen:world_map'], keys: [...DOWN, 'ArrowRight', 'ArrowRight', '+ArrowDown', '+ArrowRight', 'ArrowUp'] },
  { name: 'outer embark', open: ['Enter', 'screen:embark'], keys: [...DOWN, 'Tab', ...DOWN, '2', ...LIST, '+', '-', '3', ...DOWN, '+', '-', 'p', 'ArrowDown', 'Escape', '1'] },
].map((c) => ({ ...c, run: false, outer: true }));

/** Runs in the page: the keys, the pointer, the clicks, the tiles, and the timing. */
function pageSide() {
  const h = window.__deepholm;
  const canvas = document.getElementById('screen');
  const settle = () => void h.readers.ui; // draws the frame an input owes
  /** A turn for the browser to show what was drawn: without it the canvas's work piles up and a later frame waits for all of it. */
  const turn = () => new Promise((done) => { window.__realFrame(() => setTimeout(done, 0)); });
  const press = (key) => {
    const name = key.length > 1 && (key[0] === '^' || key[0] === '+') ? key.slice(1) : key;
    const init = { key: key[0] === '+' && name.length === 1 ? name.toUpperCase() : name, ctrlKey: key !== name && key[0] === '^', shiftKey: key !== name && key[0] === '+', bubbles: true, cancelable: true };
    window.dispatchEvent(new KeyboardEvent('keydown', init));
    window.dispatchEvent(new KeyboardEvent('keyup', init));
    settle();
  };
  const mouse = (type, p, button = 0) => {
    const box = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent(type, { clientX: p.x + box.left, clientY: p.y + box.top, button, buttons: type === 'mousedown' ? 1 : 0, bubbles: true, cancelable: true }));
  };
  /** The tile with the most goods. */
  const fullest = () => {
    const n = new Map();
    for (const id of h.readers.items.ofTypes(Array.from({ length: 2000 }, (_, k) => k))) { const t = h.readers.items.tileOf(id); if (t >= 0) n.set(t, 0); }
    for (const t of n.keys()) n.set(t, h.readers.items.at(t).length);
    return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? -1;
  };
  /** The first tile of the first building of one of these types (`mason|carpenter`). */
  const buildingTile = (names) => {
    for (const type of names.split('|')) {
      const id = h.readers.buildings.byType(type)[0];
      if (id !== undefined) return h.readers.buildings.get(id).footprint[0];
    }
    return -1;
  };
  const walk = (tile) => {
    const m = h.readers.map;
    const at = m.unpack(tile);
    press('k');
    for (let k = 0; k < 80 && h.readers.ui.z !== at.z; k += 1) press(h.readers.ui.z > at.z ? '<' : '>');
    for (let k = 0; k < 400; k += 1) {
      const c = h.readers.ui.cursor;
      const dx = at.x - c.x;
      const dy = at.y - c.y;
      if (dx === 0 && dy === 0) return true;
      const far = Math.abs(dx) >= 10 || Math.abs(dy) >= 10;
      const alongX = Math.abs(dx) >= Math.abs(dy);
      press(`${far ? '+' : ''}${alongX ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp'}`);
    }
    return false;
  };
  window.__slow = { h, turn, press, mouse, fullest, buildingTile, walk, settle };
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((q, r) => {
  const file = join(dist, decodeURIComponent((q.url ?? '/').split('?')[0]).replace(/\/$/, '/index.html'));
  if (!existsSync(file)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  r.end(readFileSync(file));
});
await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const errors = [];
// Between the frames the script draws, the game's own frame loop only loads the machine: once the fortress runs it is held.
await page.addInitScript(() => {
  const real = window.requestAnimationFrame.bind(window);
  window.__realFrame = real;
  const again = (cb) => real((t) => { if (window.__hold === true) setTimeout(() => again(cb), 200); else cb(t); });
  window.requestAnimationFrame = again;
  // The game's clocks stand still too, and move as the script says: a line that shows for some seconds shows in both of two runs.
  let at = 0;
  window.__pass = (ms) => { at += ms; };
  for (const [clock, now] of [[performance, performance.now.bind(performance)], [Date, Date.now.bind(Date)]]) {
    let held = null;
    clock.now = () => { if (window.__hold !== true) return now(); held ??= Math.floor(now()); return held + at; };
  }
});
page.on('pageerror', (e) => errors.push(e.message));
const run = (body) => page.evaluate(`(async () => { const s = window.__slow; const h = window.__deepholm; ${body} })()`);
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const until = async (body, what) => {
  for (let k = 0; k < 200; k += 1) { if (await run(`return ${body};`)) return; await wait(100); }
  throw new Error(`waited for ${what}`);
};

await page.goto(`http://127.0.0.1:${server.address().port}/?display=${mode}`);
await page.waitForFunction(() => window.__deepholm !== undefined);
await until("h.screen() === 'main_menu'", 'the main menu');
await run(`(${pageSide.toString()})();`);
await page.keyboard.press('l');
await until("h.screen() === 'load'", 'the load screen');
const chooser = page.waitForEvent('filechooser');
await run("h.key('i');");
await (await chooser).setFiles(save);
await until("h.text().some((l) => l.includes(' · '))", 'the save in the list');
await wait(500);
await page.keyboard.press('Enter');
await until("h.screen() === 'fortress'", 'the fortress');
await run("h.setSpeed(0); s.press('F5'); await h.settled(); window.__hold = true;");

/** The save loaded again, so that a case never sees what another did. */
async function fresh() {
  // Out of whatever the case left open (a field that takes letters, a chooser, a screen), then the question.
  const asked = await run("h.setSpeed(0); for (let k = 0; k < 12; k += 1) { if (h.screen() === 'fortress') s.press('F9'); if (h.screen() === 'confirm' && h.text().join('').includes('quick')) return true; s.press('Escape'); await s.turn(); } return false;");
  if (!asked) throw new Error(`no question to load again: ${await run('return h.screen() + " " + h.readers.ui.panel;')}`);
  await run("s.press('y');");
  await wait(150);
  await run('await h.settled();');
  await until("h.screen() === 'fortress'", 'the fortress again');
  await run('h.setSpeed(0); s.mouse("mousemove", { x: 1100, y: 600 }); for (let k = 0; k < 6; k += 1) h.step(0);');
}

const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 500 });

/** The dearest functions of a profile: own time, then with what they call (each once however deep). */
function dearest(profile, rows = 22) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const own = new Map();
  const all = new Map();
  const name = (n) => `${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber + 1}`;
  profile.samples.forEach((id, k) => {
    if (PROFILE !== '1') {
      let at = id;
      while (at !== undefined && byId.get(at).callFrame.functionName !== PROFILE) at = parent.get(at);
      if (at === undefined) return;
    }
    const ms = (profile.timeDeltas[k] ?? 0) / 1000;
    const leaf = name(byId.get(id));
    own.set(leaf, (own.get(leaf) ?? 0) + ms);
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const f = name(byId.get(at));
      if (!seen.has(f)) { seen.add(f); all.set(f, (all.get(f) ?? 0) + ms); }
    }
  });
  const top = (m) => [...m].filter(([n]) => !/^\((root|program|idle)\)/.test(n)).sort((a, b) => b[1] - a[1]).slice(0, rows).map(([n, ms]) => `${ms.toFixed(0)} ${n}`);
  return { own: top(own), all: top(all) };
}

const results = [];
const texts = {};
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
/** What the page's main thread worked on `body`, ms: its own processor time, so neither the GPU process nor another program's share counts. */
async function cost(body) {
  const at = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'ThreadTime').value * 1000;
  const from = await at();
  await run(body);
  const ms = (await at()) - from;
  await run('window.__pass(100); await s.turn();');
  return ms;
}
/** The cost of `n` frames, each after `before`. */
async function frames(n, before) {
  const list = [];
  for (let k = 0; k < n; k += 1) { if (before !== undefined) await run(before(k)); list.push(await cost('h.step(0);')); }
  return list;
}
const TICKS = () => 'h.host.step(2);';
const point = (k) => `s.mouse("mousemove", { x: ${k % 2 === 0 ? 300 + k * 60 : 1700 - k * 6}, y: ${160 + k * 45} });`;

/** One playing of a case from the save: the time of each key, of the frames still, under the pointer and running, and the texts. */
async function play(c) {
  const seen = [];
  const keep = async (key) => { seen.push(`== ${key} [${await run('return h.screen();')}]\n${(await run('return h.text();')).map((l) => l.trimEnd()).join('\n')}`); };
  const step = async (key) => {
    if (key.startsWith('tile:')) {
      const what = JSON.stringify(key.slice(5));
      if (!(await run(`const tile = ${what} === 'full' ? s.fullest() : s.buildingTile(${what}); return tile >= 0 && s.walk(tile);`))) throw new Error(`no way to ${key}`);
      return null;
    }
    if (key === 'broker') {
      // The trade opens once the broker stands at the depot.
      if (!(await run("for (let k = 0; k < 200; k += 1) { s.press('t'); if (h.screen() !== 'fortress') return true; if (h.readers.ui.panel !== 'depot') return false; h.host.step(25); await s.turn(); } return false;"))) throw new Error('no trade here');
      return null;
    }
    if (key.startsWith('screen:') || key.startsWith('until:')) {
      const what = JSON.stringify(key.slice(key.indexOf(':') + 1));
      await run('window.__hold = false;');
      await until(key.startsWith('screen:') ? `h.screen() === ${what}` : `h.text().some((l) => l.includes(${what}))`, key);
      await wait(500);
      await run('await h.settled(); window.__hold = true; await s.turn();');
      return null;
    }
    if (key === 'building') {
      if (!(await run("for (const n of '123456789') { s.press(n); if (/^(workshop|building|depot)$/.test(h.readers.ui.panel)) return true; s.press('Backspace'); } return false;"))) throw new Error('no building there');
      return null;
    }
    return cost(`s.press(${JSON.stringify(key)});`);
  };
  if (c.outer !== true) await fresh();
  if (PROFILE === '1') await cdp.send('Profiler.start');
  try {
    const keys = [];
    for (const key of c.open) { const ms = await step(key); if (ms !== null) keys.push([`open ${key}`, ms]); await keep(`open ${key}`); }
    const only = PROFILE !== '' && PROFILE !== '1';
    const still = await frames(only ? 1 : 8);
    const moves = [];
    for (let k = 0; k < (only ? 1 : 12); k += 1) moves.push(await cost(`${point(k)} h.step(0);`));
    await run('s.mouse("mousemove", { x: 1100, y: 600 }); h.step(0);');
    if (only) await cdp.send('Profiler.start');
    const running = c.run === false ? await frames(PROFILE === '' ? 0 : RUN_FRAMES) : await frames(RUN_FRAMES, TICKS);
    if (only) return { keys, still, moves, running, seen, profile: dearest((await cdp.send('Profiler.stop')).profile) };
    if (running.length > 0) await keep('running');
    for (const key of c.keys) { keys.push([key, await step(key)]); await keep(key); }
    return { keys, still, moves, running, seen, profile: PROFILE !== '' ? dearest((await cdp.send('Profiler.stop')).profile) : null };
  } catch (e) {
    if (PROFILE !== '') await cdp.send('Profiler.stop');
    throw e;
  }
}
/** Each entry at its quickest over the passes. */
const quickest = (lists) => lists[0].map((_, k) => Math.min(...lists.map((l) => l[k])));

/** The running game's frame with no panel open, over the same ticks from the save as each case's: at the start, after a round to warm up, and again at the end. */
const plains = [];
const bare = async () => { await fresh(); plains.push(await frames(RUN_FRAMES, TICKS)); };
await bare();
await bare();
plains.shift();

async function measure(c) {
  const row = { name: c.name };
  try {
    const passes = [];
    for (let k = 0; k < (c.outer === true ? 1 : PASSES); k += 1) passes.push(await play(c));
    const [first] = passes;
    texts[c.name] = first.seen;
    row.same = passes.every((p) => p.seen.join() === first.seen.join());
    const ms = quickest(passes.map((p) => p.keys.map(([, t]) => t)));
    row.keys = first.keys.map(([key], k) => [key, ms[k]]);
    row.worst = [...row.keys].sort((a, b) => b[1] - a[1])[0];
    row.keyMedian = median(ms);
    row.over = ms.filter((t) => t > LONG_KEY_MS).length;
    row.still = median(quickest(passes.map((p) => p.still)));
    row.move = Math.max(...quickest(passes.map((p) => p.moves)));
    if (c.run !== false) {
      const running = quickest(passes.map((p) => p.running));
      row.running = median(running);
      row.runningMax = Math.max(...running);
    }
    if (PROFILE !== '') row.profile = first.profile;
  } catch (e) {
    row.error = String(e.message ?? e).split('\n')[0];
  }
  results.push(row);
  const n = (x) => (x === undefined ? '-' : x.toFixed(1));
  console.log(`${c.name.padEnd(26)} key max ${n(row.worst?.[1])} (${row.worst?.[0]}) med ${n(row.keyMedian)} over ${row.over}/${row.keys?.length} | still ${n(row.still)} move ${n(row.move)} | running ${n(row.running)} max ${n(row.runningMax)}${row.same === false ? ' (texts differ between passes)' : ''}${row.error ? `  ERROR ${row.error}` : ''}`);
  if (row.profile) console.log(`   own: ${row.profile.own.join(' | ')}\n   with calls: ${row.profile.all.join(' | ')}`);
}
const chosen = (c) => ONLY.length === 0 || ONLY.some((o) => c.name.startsWith(o));
for (const c of CASES.filter(chosen)) await measure(c);
for (let k = 0; k < PASSES; k += 1) await bare();
const plain = median(quickest(plains));
// Last, for they leave the fortress: all or none, each goes on from the one before.
if (OUTER.some(chosen)) { await fresh(); for (const c of OUTER) await measure(c); }
console.log(`no panel open: running frame ${plain.toFixed(1)} ms`);
for (const row of results) if (row.running !== undefined) row.adds = row.running - plain;
writeFileSync(outFile, `${JSON.stringify({ save, mode, plain, errors, results }, null, 1)}\n`);
if (process.env.TEXTS) writeFileSync(process.env.TEXTS, Object.entries(texts).map(([k, v]) => `######## ${k}\n${v.join('\n')}`).join('\n'));
if (errors.length > 0) console.log('page errors:', errors.slice(0, 5));
await browser.close();
server.close();
