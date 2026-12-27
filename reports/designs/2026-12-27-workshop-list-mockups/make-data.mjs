#!/usr/bin/env node
// Fills the data block of ../2026-12-27-workshop-list-mockups.html (T-1829) from the game itself: it
// opens four workshops (one of a fresh embark, three of the play-tests' saves), brings in or uses up a
// material, and writes down what the Workshop panel lists: each recipe's words, whether it can be
// made, its pictures, its category, the studies, and the order the panel has today.
//
//   node reports/designs/2026-12-27-workshop-list-mockups/make-data.mjs <folder of play-test 59's saves>

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const page = join(here, '../2026-12-27-workshop-list-mockups.html');
const saves = process.argv[2];
if (saves === undefined) throw new Error('name the folder of the saves');
const CELL = 14;
const EXTRA = '►◄▲▼·←↑→↓─│•●○»⇧';

const SHOPS = [
  { key: 'mason', save: null, type: 'mason', tab: 'Mason\'s, new hall', hall: 'a new hall, its first days',
    out: { label: 'stone', items: ['raw_stone'] }, in: { label: 'bones', items: [['bone_pile', 'bone', 6]] } },
  { key: 'craft', save: 'H1-helped-deepsilver-picks', type: 'craftdwarf', tab: 'Craftsdwarf\'s, middle hall', hall: 'a grown hall that still has things to research',
    out: { label: 'bones', items: ['bone_pile'] }, in: { label: 'reeds', items: [['reed', 'reed', 12]] } },
  { key: 'kitchen', save: 'c22-sp7y9', type: 'kitchen', tab: 'Kitchen, rich hall', hall: 'a rich hall, Year 9',
    out: { label: 'fat', items: ['fat'] }, in: { label: 'raw fish and nitre', items: [['raw_fish', null, 10], ['nitre', null, 4]] } },
  { key: 'smelter', save: 'c22-sp7y9', type: 'smelter', tab: 'Smelter, rich hall', hall: 'the same rich hall',
    out: { label: 'iron bars', items: ['bar'], material: 'iron' }, in: { label: 'iron and copper ore', items: [['ore', 'hematite', 8], ['ore', 'malachite', 8]] } },
];

const server = await createServer({
  root, configFile: join(root, 'vite.config.ts'), logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});
const load = (path) => server.ssrLoadModule(path);

try {
  await load('/src/app/graphics-kit.ts');
  const { loadContent } = await load('/src/content/loader.ts');
  const { Game } = await load('/src/app/game.ts');
  const { encodePng } = await load('/src/app/screenshot.ts');
  const { fontMasks, RasterCanvas, rasterCanvasFactory } = await load('/test/unit/ui/graphical/raster-canvas.ts');
  const { studiesFortress } = await load('/test/golden/iso/t1226-site.ts');
  const { C } = await load('/src/core/components.ts');
  const orders = await load('/src/ui/panels/orders.ts');
  const { buildingIcon } = await load('/src/ui/panels/building.ts');
  const { Palette } = await load('/src/render/palette.ts');
  const { guiThemeOf } = await load('/src/ui/graphical/theme.ts');
  const { fitIcon, stonePixels } = await load('/src/ui/graphical/widgets.ts');
  const { glyphChars, layoutSheet } = await load('/src/render/atlas.ts');
  const { fontGlyphMasks } = await load('/src/render/font-masks.ts');
  const { SpriteAtlas } = await load('/src/render/sprites/atlas.ts');
  const { tintRaster } = await load('/src/render/sprites/tint.ts');

  const registry = loadContent();
  const masks = fontMasks(registry);
  const palette = new Palette(registry);
  const theme = guiThemeOf(palette);

  // ---------- pictures ----------
  const chars = glyphChars(registry);
  const fontBytes = new Uint8Array(readFileSync(join(root, 'src/assets/unscii-8.ttf')));
  const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(fontBytes, chars) });
  const sheet = [];
  const placed = new Map();
  /** A picture's place on the sheet: its sprite in its palette colour, fitted to `side` cells as the painter does. */
  const pic = (icon, side) => {
    const name = `${icon.sprite}|${icon.fg}|${side}`;
    if (placed.has(name)) return placed.get(name);
    const sprite = atlas.resolve(icon.sprite);
    const ref = atlas.frame(sprite, 'idle', 0, 0);
    let picture;
    // As the painter: a picture in greys takes its colour, and keeps its greys in the value colour ("any wood").
    if (sprite.tint !== 'none' && palette.color(icon.fg) !== theme.value) {
      picture = tintRaster(atlas.layerPixels(ref), palette.color(icon.fg));
      for (const layer of [ref.accent, ref.glow]) if (layer !== undefined) picture.draw(atlas.layerPixels(layer), 0, 0);
    } else picture = atlas.pixels(ref);
    sheet.push(fitIcon(picture, side * CELL, side * CELL, CELL / 16));
    placed.set(name, sheet.length - 1);
    return sheet.length - 1;
  };

  // ---------- the workshops ----------
  const open = async (shop, used, brought) => {
    const canvas = new RasterCanvas(1, 1, masks);
    const g = new Game({ canvas, seed: 'whistlereach', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080 });
    g.startDisplay('graphics');
    if (shop.save === null) { await g.start({ embark: 'default' }); studiesFortress(g); }
    else g.enterLoaded(await g.host.load(new Uint8Array(readFileSync(join(saves, `${shop.save}.deepholm`)))));
    g.startDisplay('graphics');
    const readers = g.host.readers;
    const buildings = readers.of('14');
    const id = [...readers.entities.with(C.Workshop)].find((x) => buildings.get(x)?.state === 'built' && buildings.get(x).typeId === shop.type);
    const items = registry.table('items');
    const materials = registry.table('materials');
    const services = g.host.world.services;
    if (used) {
      const types = shop.out.items.map((x) => items.index(x));
      const all = [...readers.entities.with(C.Item)].filter((x) => {
        const it = readers.entities.get(x, C.Item);
        return types.includes(it.type) && (shop.out.material === undefined || it.material === materials.index(shop.out.material));
      });
      for (const x of all) if (readers.entities.get(x, C.Item) !== undefined) services.items.destroy(x, 'consumed');
      console.log(`${shop.key}: used up ${all.length} ${shop.out.label}`);
    }
    if (brought) {
      const at = buildings.get(id).footprint[0];
      for (const [item, named, count] of shop.in.items) {
        const material = named ?? (materials.has(item) ? item : materials.ids().find((m) => /trout/.test(m) && !/oil|bone/.test(m)));
        services.spawn.item(items.index(item), materials.index(material), at, count, 1);
      }
    }
    if (used || brought) g.host.step(1);
    return { g, canvas, id };
  };

  const shops = [];
  for (const shop of SHOPS) {
    const recipes = {};
    const studies = {};
    const states = [];
    let head = null;
    for (const [used, brought] of [[false, false], [true, false], [false, true], [true, true]]) {
      const { g, canvas, id } = await open(shop, used, brought);
      const panel = g.fortress.orders;
      const ctx = g.fortress.ctx;
      const reader = g.host.readers.of('12');
      const now = [];
      const state = { recipes: {}, studies: {}, now };
      for (const row of panel.workshopGroups(ctx, id)) {
        if ('heading' in row) { now.push({ h: row.heading }); continue; }
        const r = row.recipe;
        const run = reader.isRunnable(r.id, id);
        const card = orders.recipeCard(ctx, r, run.runnable, '', '', 30);
        recipes[r.id] ??= {
          name: orders.oreGives(ctx, r), sort: r.name, group: now.findLast((x) => x.h !== undefined).h,
          pic: pic(card.icons[0].icon, 2), pic1: pic(card.icons[0].icon, 1),
          in: r.inputs.map((input, k) => [pic(card.icons[k + 1].icon, 2), input.count]),
          tip: card.tooltip.replace(/^ · /, ''),
        };
        state.recipes[r.id] = run.runnable ? 1 : orders.chainNote(ctx, r, run.reason);
        now.push({ r: r.id });
      }
      const list = panel.workshopStudies(ctx, id);
      if (list.length > 0) now.push({ h: 'Research' });
      for (const s of list) {
        const size = s.view.size;
        const icon = orders.studyIcon(ctx, s.row);
        const card = orders.recipeCard(ctx, s.trial, s.runnable, '', '', 30, icon);
        studies[s.row.id] ??= { name: s.row.name, size, pic: pic(icon, 2), pic1: pic(icon, 1), in: s.trial.inputs.map((input, k) => [pic(card.icons[k + 1].icon, 2), input.count]), tip: card.tooltip.replace(/^ · /, '') };
        // The words of the panel's row (`studyGroupRows`), read off the panel's own drawing below when it cannot start.
        state.studies[s.row.id] = { can: s.runnable, note: s.runnable ? '' : s.after !== null ? `· after ${s.after.name}` : orders.chainNote(ctx, s.trial, s.reason).replace(/(: | \().*$/, ''), about: orders.studyExplain(ctx, s) };
        now.push({ s: s.row.id });
      }
      states.push(state);
      if (head === null) {
        const w = g.host.readers.entities.get(id, C.Workshop);
        head = { name: g.host.readers.of('14').get(id).typeId, worker: ctx.strings.get('ui.workshop.worker', { name: w.assignedWorker === 0 ? panel.anyWorker(ctx, id) : '?' }), studying: reader.studying() };
        head.name = `${registry.table('buildings').byId(shop.type).name} #1`;
        head.name = head.name.charAt(0).toUpperCase() + head.name.slice(1);
        head.pic = pic(buildingIcon(registry, shop.type), 1);
        g.fortress.openBuilding(id); g.render();
        writeFileSync(join(root, `out/scratch/real-${shop.key}.png`), encodePng(canvas.picture(), (d) => deflateSync(d)));
      }
    }
    shops.push({ key: shop.key, tab: shop.tab, hall: shop.hall, out: shop.out.label, in: shop.in.label, ...head, recipes, studies, states });
    const n = (s) => Object.values(s.recipes).filter((x) => x === 1).length;
    console.log(shop.key, states.map((s) => `${n(s)}/${Object.keys(s.recipes).length}`).join('  '));
  }
  const lock = pic({ sprite: 'icon:ui/lock', fg: 'text_dim' }, 1);
  const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
  const data = { shops, lock, theme: Object.fromEntries(Object.entries(theme).map(([k, v]) => [k, hex(v)])) };

  // ---------- the sheet: each picture in a square of two cells; and the panels' stone ----------
  const box = 2 * CELL;
  const across = 16;
  const width = across * box;
  const height = Math.ceil(sheet.length / across) * box;
  const pixels = Buffer.alloc(width * height * 4);
  sheet.forEach((r, k) => {
    const x0 = (k % across) * box;
    const y0 = Math.floor(k / across) * box;
    for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) {
      const { c, a } = r.get(x, y);
      const at = ((y0 + y) * width + x0 + x) * 4;
      pixels[at] = (c >> 16) & 255; pixels[at + 1] = (c >> 8) & 255; pixels[at + 2] = c & 255; pixels[at + 3] = a <= 1 ? Math.round(a * 255) : a;
    }
  });
  const stone = Buffer.from(stonePixels(theme.stone, 256, 8 * CELL, 1));

  // ---------- the font: the game's letters as they are laid out in a cell of 14 px ----------
  const wanted = [...Array.from({ length: 95 }, (_, k) => String.fromCharCode(32 + k)), ...EXTRA];
  const missing = wanted.filter((c) => c !== ' ' && !chars.includes(c));
  if (missing.length > 0) console.log(`not in the game's glyph set, left out: ${missing.join(' ')}`);
  const drawn = wanted.filter((c) => c === ' ' || chars.includes(c));
  const strip = layoutSheet(fontGlyphMasks(fontBytes, drawn), drawn, CELL, 0xffffff, true);
  const font = woff(drawn, drawn.map((_, g) => (x, y) => strip[(y * drawn.length * CELL + g * CELL + x) * 4 + 3] > 0));

  const block = [
    `const DATA = ${JSON.stringify(data)};`,
    `const SHEET = 'data:image/png;base64,${png(width, height, pixels).toString('base64')}';`,
    `const STONE = 'data:image/png;base64,${png(256, 8 * CELL, stone).toString('base64')}';`,
    `const FONT = 'data:font/woff;base64,${font.toString('base64')}';`,
  ].join('\n');
  const html = readFileSync(page, 'utf8');
  const next = html.replace(/(<script id="data">\n)[\s\S]*?(<\/script>)/, (_, a, b) => `${a}// Written by make-data.mjs from the game. Do not edit by hand.\n${block}\n${b}`);
  if (next === html && !html.includes(block)) throw new Error('the page has no <script id="data"> block');
  writeFileSync(page, next);
  console.log(`${sheet.length} pictures, ${drawn.length} letters; data ${Math.round(block.length / 1024)} KB`);
} finally {
  await server.close();
}

// ---------- files ----------

function crc32(bytes) {
  let c = ~0;
  for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}

function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (type, body) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0); out.write(type, 4, 'latin1'); body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** A WOFF of square glyphs, each lit pixel run of its bitmap a rectangle: pixel-exact at 14 px and its multiples. */
function woff(letters, bitmaps) {
  const U = 64;
  const EM = CELL * U;
  const buf = (size, fill) => { const b = Buffer.alloc(size); fill(b); return b; };
  const outlines = bitmaps.map((lit) => {
    const rects = [];
    for (let y = 0; y < CELL; y += 1) for (let x = 0; x < CELL; x += 1) {
      if (!lit(x, y)) continue;
      const x0 = x;
      while (x < CELL && lit(x, y)) x += 1;
      const above = rects.find((r) => r.x0 === x0 && r.x1 === x && r.y1 === y);
      if (above !== undefined) above.y1 = y + 1;
      else rects.push({ x0, x1: x, y0: y, y1: y + 1 });
    }
    return rects;
  });
  const glyph = (rects) => {
    if (rects.length === 0) return Buffer.alloc(0);
    const points = rects.flatMap((r) => [[r.x0, CELL - r.y0], [r.x1, CELL - r.y0], [r.x1, CELL - r.y1], [r.x0, CELL - r.y1]].map(([x, y]) => [x * U, y * U]));
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const n = points.length;
    const size = 10 + rects.length * 2 + 2 + n + n * 4;
    return buf(size + (size % 2), (b) => {
      b.writeInt16BE(rects.length, 0);
      b.writeInt16BE(Math.min(...xs), 2); b.writeInt16BE(Math.min(...ys), 4); b.writeInt16BE(Math.max(...xs), 6); b.writeInt16BE(Math.max(...ys), 8);
      let at = 10;
      rects.forEach((_, k) => { b.writeUInt16BE(k * 4 + 3, at); at += 2; });
      b.writeUInt16BE(0, at); at += 2;
      for (let k = 0; k < n; k += 1) b[at + k] = 1;
      at += n;
      for (const list of [xs, ys]) { let was = 0; for (const v of list) { b.writeInt16BE(v - was, at); at += 2; was = v; } }
    });
  };
  const order = letters.map((c, k) => ({ code: c.codePointAt(0), k })).sort((a, b) => a.code - b.code);
  const glyphs = [Buffer.alloc(0), ...order.map(({ k }) => glyph(outlines[k]))];
  const count = glyphs.length;
  const loca = buf((count + 1) * 4, (b) => { let at = 0; glyphs.forEach((g, k) => { b.writeUInt32BE(at, k * 4); at += g.length; }); b.writeUInt32BE(at, count * 4); });
  const segs = order.map(({ code }, k) => ({ code, delta: (k + 1 - code) & 0xffff }));
  segs.push({ code: 0xffff, delta: 1 });
  const cmapLength = 16 + segs.length * 8;
  const cmap = buf(12 + cmapLength, (b) => {
    b.writeUInt16BE(1, 2); b.writeUInt16BE(3, 4); b.writeUInt16BE(1, 6); b.writeUInt32BE(12, 8);
    const n = segs.length;
    const e = Math.floor(Math.log2(n));
    [4, cmapLength, 0, n * 2, 2 ** (e + 1), e, n * 2 - 2 ** (e + 1)].forEach((v, k) => b.writeUInt16BE(v, 12 + k * 2));
    segs.forEach((s, k) => {
      b.writeUInt16BE(s.code, 26 + k * 2);
      b.writeUInt16BE(s.code, 28 + n * 2 + k * 2);
      b.writeUInt16BE(s.delta, 28 + n * 4 + k * 2);
    });
  });
  const points = Math.max(...outlines.map((r) => r.length)) * 4;
  const contours = points / 4;
  const utf16 = (s) => { const b = Buffer.from(s, 'utf16le'); return b.swap16(); };
  const names = [[1, 'Deepholm Mock'], [2, 'Regular'], [3, 'Deepholm Mock'], [4, 'Deepholm Mock'], [6, 'DeepholmMock']].map(([id, s]) => [id, utf16(s)]);
  const tables = {
    'OS/2': buf(96, (b) => {
      b.writeUInt16BE(4, 0); b.writeInt16BE(EM, 2); b.writeUInt16BE(400, 4); b.writeUInt16BE(5, 6);
      b.write('NONE', 58, 'latin1'); b.writeUInt16BE(0x40, 62); b.writeUInt16BE(32, 64); b.writeUInt16BE(0xffff, 66);
      b.writeInt16BE(EM, 68); b.writeInt16BE(0, 70); b.writeInt16BE(0, 72); b.writeUInt16BE(EM, 74); b.writeUInt16BE(0, 76);
      b.writeUInt32BE(1, 78); b.writeInt16BE(EM / 2, 86); b.writeInt16BE(EM, 88); b.writeUInt16BE(0, 90); b.writeUInt16BE(32, 92); b.writeUInt16BE(1, 94);
    }),
    cmap,
    glyf: Buffer.concat(glyphs),
    head: buf(54, (b) => {
      b.writeUInt32BE(0x10000, 0); b.writeUInt32BE(0x10000, 4); b.writeUInt32BE(0x5f0f3cf5, 12); b.writeUInt16BE(3, 16); b.writeUInt16BE(EM, 18);
      b.writeInt16BE(EM, 40); b.writeInt16BE(EM, 42); b.writeUInt16BE(8, 46); b.writeInt16BE(2, 48); b.writeInt16BE(1, 50);
    }),
    hhea: buf(36, (b) => { b.writeUInt32BE(0x10000, 0); b.writeInt16BE(EM, 4); b.writeUInt16BE(EM, 10); b.writeInt16BE(EM, 16); b.writeInt16BE(1, 18); b.writeUInt16BE(count, 34); }),
    hmtx: buf(count * 4, (b) => { [[], ...order.map(({ k }) => outlines[k])].forEach((rects, k) => { b.writeUInt16BE(EM, k * 4); b.writeInt16BE(rects.length === 0 ? 0 : Math.min(...rects.map((r) => r.x0)) * U, k * 4 + 2); }); }),
    loca,
    maxp: buf(32, (b) => { b.writeUInt32BE(0x10000, 0); b.writeUInt16BE(count, 4); b.writeUInt16BE(points, 6); b.writeUInt16BE(contours, 8); b.writeUInt16BE(2, 14); }),
    name: buf(6 + names.length * 12 + names.reduce((n, [, s]) => n + s.length, 0), (b) => {
      b.writeUInt16BE(names.length, 2); b.writeUInt16BE(6 + names.length * 12, 4);
      let at = 0;
      names.forEach(([id, s], k) => { [3, 1, 0x409, id, s.length, at].forEach((v, j) => b.writeUInt16BE(v, 6 + k * 12 + j * 2)); s.copy(b, 6 + names.length * 12 + at); at += s.length; });
    }),
    post: buf(32, (b) => { b.writeUInt32BE(0x30000, 0); b.writeUInt32BE(1, 12); }),
  };
  const sum = (b) => { let s = 0; for (let k = 0; k < b.length; k += 4) { let w = 0; for (let j = 0; j < 4; j += 1) w = w * 256 + (b[k + j] ?? 0); s = (s + w) >>> 0; } return s; };
  const tags = Object.keys(tables).sort((a, b) => (a < b ? -1 : 1));
  const pad = (n) => (n + 3) & ~3;
  // The whole font's checksum, over the plain file a decoder rebuilds.
  const e = Math.floor(Math.log2(tags.length));
  let total = 0;
  const directory = buf(12 + tags.length * 16, (b) => {
    b.writeUInt32BE(0x10000, 0); b.writeUInt16BE(tags.length, 4); b.writeUInt16BE(2 ** (e + 4), 6); b.writeUInt16BE(e, 8); b.writeUInt16BE(tags.length * 16 - 2 ** (e + 4), 10);
    let at = b.length;
    tags.forEach((t, k) => { b.write(t, 12 + k * 16, 'latin1'); b.writeUInt32BE(sum(tables[t]), 16 + k * 16); b.writeUInt32BE(at, 20 + k * 16); b.writeUInt32BE(tables[t].length, 24 + k * 16); at += pad(tables[t].length); });
    total = at;
  });
  const sums = Object.fromEntries(tags.map((t) => [t, sum(tables[t])]));
  tables.head.writeUInt32BE((0xb1b0afba - tags.reduce((s, t) => (s + sums[t]) >>> 0, sum(directory))) >>> 0, 8);
  const packed = tags.map((t) => { const z = deflateSync(tables[t], { level: 9 }); return z.length < tables[t].length ? z : tables[t]; });
  const head = Buffer.alloc(44 + tags.length * 20);
  let at = head.length;
  tags.forEach((t, k) => {
    head.write(t, 44 + k * 20, 'latin1');
    [at, packed[k].length, tables[t].length, sums[t]].forEach((v, j) => head.writeUInt32BE(v, 48 + k * 20 + j * 4));
    at += pad(packed[k].length);
  });
  head.write('wOFF', 0, 'latin1'); head.writeUInt32BE(0x10000, 4); head.writeUInt32BE(at, 8); head.writeUInt16BE(tags.length, 12); head.writeUInt32BE(total, 16); head.writeUInt16BE(1, 20);
  return Buffer.concat([head, ...packed.map((p) => Buffer.concat([p, Buffer.alloc(pad(p.length) - p.length)]))]);
}
