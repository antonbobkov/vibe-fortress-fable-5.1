#!/usr/bin/env node
// T-920: `node tools/mockups/graphical-ui/generate.mjs [--data-only] [--only id,id]`
//
// A mock of a graphical (non-ASCII) interface for Deepholm, drawn from real saves. For each scene:
//   1. the save is loaded headless through the game's own code (src/app/screenshot.ts, via Vite as
//      scripts/screenshot.mjs does) and the screen the game draws today is written as
//      `<id>-before.png`;
//   2. the same screen's panel text and the map's tiles, buildings, items and creatures are read
//      into a scene record (extract.mjs);
//   3. the record is drawn by the mock page (mock.html, mock.css, mock.js: code-drawn pixel art,
//      inline SVG icons, no assets) and Chromium (Playwright) takes `<id>-after.png`.
// The pictures go to docs/mockups/graphical-ui/ (and out/mockups/graphical-ui/ for the pages).
// Nothing in the game is changed or imported into it.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';
import { hostiles, loadModules, mapWindow, minimap, openScene, screenText, stockpileContents } from './extract.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const docsOut = join(root, 'docs', 'mockups', 'graphical-ui');
const workOut = join(root, 'out', 'mockups', 'graphical-ui');

const REF = 'test/fixtures/reference-fortress.deepholm';
const PLAYED = 'test/fixtures/played-fortress.deepholm';

/** The map window the mock draws, in tiles (at 32 px a tile it fills the map area). */
const MAP_COLS = 36;
const MAP_ROWS = 27;

// `captures`: other panels of the same moment, each opened from the save with its own keys, read
// on a tall screen so that nothing scrolls.
const UNITS = { keys: ['u'], clicks: [], keysAfter: [], pick: undefined, clickFree: undefined };
const LOG = { keys: ['a'], clicks: [], keysAfter: [], pick: undefined, clickFree: undefined };
const SCENES = [
  { id: 'fortress', title: 'Fortress view', save: REF, centre: [51, 82], steps: 1500, keys: ['u'], captures: { units: UNITS, log: LOG } },
  { id: 'dwarf', title: 'Dwarf sheet', save: PLAYED, centre: [52, 88], steps: 120, keys: ['u', 'Enter'], tall: true, captures: { units: UNITS, log: LOG } },
  { id: 'workshop', title: 'Workshop', save: REF, centre: [54, 86], steps: 1500, clickFree: [52, 87], pick: /workshop #/, tall: true, captures: { units: UNITS, log: LOG } },
  { id: 'stockpile', title: 'Stockpile', save: REF, centre: [44, 80], steps: 1500, clickFree: [42, 76], pick: /Stockpile #/, tall: true, stockpileAt: [42, 76], captures: { units: UNITS, log: LOG } },
  { id: 'siege', title: 'Raid alert', save: PLAYED, centre: [49, 86], steps: 120, keys: ['t'], tall: true, siege: true, captures: { units: UNITS, log: LOG } },
];

function parseArgs(argv) {
  const out = { dataOnly: false, drawOnly: false, only: null };
  for (let k = 0; k < argv.length; k += 1) {
    if (argv[k] === '--data-only') out.dataOnly = true;
    else if (argv[k] === '--draw-only') out.drawOnly = true;
    else if (argv[k] === '--only') out.only = new Set(String(argv[(k += 1)]).split(','));
  }
  return out;
}

async function extractAll(opts) {
  const server = await createServer({
    root,
    configFile: join(root, 'vite.config.ts'),
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  const records = [];
  try {
    const mods = await loadModules(server);
    const registry = mods.loader.contentRegistry();
    const masks = mods.shot.gameGlyphMasks(new Uint8Array(readFileSync(join(root, 'src/assets/unscii-8.ttf'))), registry);
    for (const base of SCENES) {
      if (opts.only !== null && !opts.only.has(base.id)) continue;
      const scene = { ...base };
      const game = await openScene(mods, registry, root, scene);
      // The hostiles on the scene's level, for the alert screen's list.
      const threats = scene.siege ? hostiles(mods, registry, game).filter((h) => h.z === (scene.z ?? 27)) : [];
      const cells = game.cellBuffer();
      const png = mods.shot.encodePng(mods.shot.rasterize(cells, masks, 2), (d) => deflateSync(d, { level: 9 }));
      mkdirSync(docsOut, { recursive: true });
      writeFileSync(join(docsOut, `${scene.id}-before.png`), png);
      const text = screenText(game);
      const record = {
        id: scene.id,
        title: scene.title,
        save: scene.save,
        tick: game.host.readers.calendar.tick,
        daylight: game.host.readers.calendar.isDaylight,
        text,
        map: mapWindow(mods, registry, game, scene.centre[0], scene.centre[1], scene.z ?? 27, MAP_COLS, MAP_ROWS),
        hostiles: threats,
      };
      if (scene.tall) {
        const tall = await openScene(mods, registry, root, scene, { height: 2400 });
        record.panel = screenText(tall).sidebar;
      }
      for (const [name, keys] of Object.entries(scene.captures ?? {})) {
        const other = await openScene(mods, registry, root, { ...scene, ...keys }, { height: 2400 });
        record[name] = screenText(other).sidebar;
      }
      record.minimap = minimap(game, scene.z ?? 27);
      if (scene.stockpileAt !== undefined) {
        const readers = game.host.readers;
        const zone = readers.of('14').zoneAt(readers.map.index(scene.stockpileAt[0], scene.stockpileAt[1], 27));
        record.contents = stockpileContents(mods, registry, game, zone);
        record.selectedZone = zone;
      }
      records.push(record);
      console.log(`${scene.id}: before written, tick ${record.tick}, ${record.map.creatures.length} creatures in the window`);
    }
  } finally {
    await server.close();
  }
  return records;
}

async function drawAll(records) {
  const { chromium } = await import('@playwright/test');
  const css = readFileSync(join(here, 'mock.css'), 'utf8');
  const js = readFileSync(join(here, 'mock.js'), 'utf8');
  const shell = readFileSync(join(here, 'mock.html'), 'utf8');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
    for (const record of records) {
      const html = shell
        .replace('/*CSS*/', () => css)
        .replace('/*SCENE*/', () => `window.SCENE = ${JSON.stringify(record)};`)
        .replace('/*JS*/', () => js);
      const file = join(workOut, `${record.id}.html`);
      mkdirSync(workOut, { recursive: true });
      writeFileSync(file, html);
      // The fortress page is kept with the pictures: a self-contained page with live hover states.
      if (record.id === 'fortress') writeFileSync(join(docsOut, 'fortress-mock.html'), html);
      await page.goto(`file://${file.replace(/\\/g, '/')}`);
      await page.waitForFunction(() => window.MOCK_READY === true);
      const errors = await page.evaluate(() => window.MOCK_ERRORS ?? []);
      if (errors.length > 0) console.error(`${record.id}:`, errors);
      await page.screenshot({ path: join(docsOut, `${record.id}-after.png`) });
      console.log(`${record.id}: after written`);
    }
  } finally {
    await browser.close();
  }
}

const opts = parseArgs(process.argv.slice(2));
mkdirSync(workOut, { recursive: true });
// `--draw-only` redraws the "after" pictures from the scene records of the last run.
const records = opts.drawOnly
  ? SCENES.filter((s) => opts.only === null || opts.only.has(s.id)).map((s) => JSON.parse(readFileSync(join(workOut, `${s.id}.json`), 'utf8')))
  : await extractAll(opts);
if (!opts.drawOnly) for (const r of records) writeFileSync(join(workOut, `${r.id}.json`), JSON.stringify(r));
if (!opts.dataOnly) await drawAll(records);
