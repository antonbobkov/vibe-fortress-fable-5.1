#!/usr/bin/env node
// Fills the data block of ../2026-12-23-embark-selection-mocks.html from the game's own content and
// code (T-1496): the skills offered at embark, the catalog with its groups, prices and limits, the
// presets, the budget and point rules, an example party, the palette, the pictures and the font.
//
//   node reports/designs/2026-12-23-embark-selection-mocks/make-data.mjs
//
// Nothing in that block is typed by hand: change the content, run this again. As
// `scripts/sprites-sheet.mjs`, it asks Vite to load the TypeScript sources.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const page = join(here, '../2026-12-23-embark-selection-mocks.html');

/** The world, the region's name and its climate of the example: any would do. */
const SEED = 'e2e-find';
const REGION = { name: 'Whistlereach', peril: 1, tempC: 10 };
const CELL = 14;
/** Every character the page may write in the game's font. */
const EXTRA = '►◄▲▼☼·←↑→↓─│•√';

const server = await createServer({
  root,
  configFile: join(root, 'vite.config.ts'),
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});
const load = (path) => server.ssrLoadModule(path);

try {
  for (const f of readdirSync(join(root, 'src/render/sprites/art')).filter((n) => n.endsWith('.ts')).sort()) await load(`/src/render/sprites/art/${f}`);
  const { contentRegistry } = await load('/src/content/loader.ts');
  const constants = await load('/src/core/constants.ts');
  const embark = await load('/src/systems/embark/index.ts');
  const { bringsOf, startingWorkshops } = await load('/src/systems/workshops/index.ts');
  const { CRAFT_KNOWN_LEVEL } = await load('/src/systems/workshops/constants.ts');
  const { conditionHolds, SUPPLY_CATEGORIES } = await load('/src/ui/screens/embark.ts');
  const { linePicture } = await load('/src/ui/screens/embark_lists.ts');
  const { Palette } = await load('/src/render/palette.ts');
  const { guiThemeOf } = await load('/src/ui/graphical/theme.ts');
  const { fitIcon } = await load('/src/ui/graphical/widgets.ts');
  const { portraitRaster, PORTRAIT_DWARF_SPECIES } = await load('/src/ui/graphical/portraits.ts');
  const { appearanceOf } = await load('/src/render/sprites/appearance.ts');
  const { glyphChars, layoutSheet } = await load('/src/render/atlas.ts');
  const { fontGlyphMasks } = await load('/src/render/font-masks.ts');
  const { SpriteAtlas } = await load('/src/render/sprites/atlas.ts');
  const { tintRaster } = await load('/src/render/sprites/tint.ts');

  const registry = contentRegistry();
  const palette = new Palette(registry);
  const theme = guiThemeOf(palette);
  const rows = (table) => registry.table(table).ids().map((id) => registry.table(table).byId(id));

  // ---------- pictures ----------
  const chars = glyphChars(registry);
  const fontBytes = new Uint8Array(readFileSync(join(root, 'src/assets/unscii-8.ttf')));
  const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(fontBytes, chars) });
  const sheet = [];
  const place = (raster) => { sheet.push(raster); return sheet.length - 1; };
  /** A sprite fitted to a square of cells, tinted by a palette colour when it is drawn in greys, as the painter does. */
  const icon = (key, colour, side) => {
    const sprite = atlas.resolve(key);
    const ref = atlas.frame(sprite, 'idle', 0, 0);
    let picture;
    if (sprite.tint !== 'none') {
      picture = tintRaster(atlas.layerPixels(ref), colour);
      for (const layer of [ref.accent, ref.glow]) if (layer !== undefined) picture.draw(atlas.layerPixels(layer), 0, 0);
    } else picture = atlas.pixels(ref);
    return place(fitIcon(picture, side, side, CELL / 16));
  };
  const both = (key, colour) => [icon(key, colour, CELL), icon(key, colour, 2 * CELL)];

  // ---------- rules and rows ----------
  const buildings = registry.table('buildings');
  const byTable = (a, b) => buildings.index(a) - buildings.index(b);
  const skills = rows('skills').filter((s) => s.embark !== false).sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({
    id: s.id,
    name: s.name,
    // The axe's row carries a remark after its title.
    job: (s.profession ?? s.name).replace(/ civilian title.*/, ''),
    brings: bringsOf(registry, s.id, CRAFT_KNOWN_LEVEL).sort(byTable),
    pic: both(`icon:skill/${s.id}`, theme.text),
  }));
  const workshops = Object.fromEntries([...new Set(skills.flatMap((s) => s.brings))].sort(byTable).map((id) => [id, { name: buildings.byId(id).name, pic: icon(`building:${id}`, theme.text, CELL) }]));
  const groups = [...SUPPLY_CATEGORIES, 'animals'];
  const items = rows('embarkCatalog').map((r) => {
    const picture = linePicture(registry, r);
    return {
      id: r.id,
      name: r.entry.charAt(0).toUpperCase() + r.entry.slice(1),
      group: r.category,
      price: r.price,
      max: r.max,
      ...(r.note === undefined ? {} : { note: r.note }),
      ...(conditionHolds(r.condition, REGION.tempC) ? {} : { unavailable: r.condition }),
      pic: both(picture.sprite, palette.color(picture.color)),
    };
  }).sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group));
  const session = new embark.EmbarkSession(registry, SEED, REGION.peril);
  const attributes = ['str', 'agi', 'tou', 'end', 'wil', 'wit', 'cha'];
  const traits = registry.table('personality');
  const party = session.party.map((d) => {
    const look = { kind: 'dwarf', appearance: appearanceOf(d.name, PORTRAIT_DWARF_SPECIES), child: false, helm: null };
    const portrait = (side) => place(portraitRaster(look, side, side, theme, { rim: side > CELL, unit: CELL / 16 }));
    return {
      name: d.name, sex: d.sex === 0 ? 'Male' : 'Female', age: d.ageYears,
      attributes: Object.fromEntries(attributes.map((a) => [a, d.attributes[a]])),
      traits: d.personality.map((p) => traits.byId(p).name),
      pic: [portrait(CELL), portrait(2 * CELL)],
    };
  });
  const presets = rows('embarkPresets').map((p) => ({ id: p.id, name: p.name, skills: p.skills, supplies: p.supplies, total: embark.suppliesTotal(registry, p.supplies) }));

  const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
  const data = {
    rules: {
      points: constants.EMBARK_SKILL_POINTS_PER_DWARF,
      skillMax: constants.EMBARK_SKILL_MAX_PER_SKILL,
      budget: session.budget(),
      attributeMax: constants.ATTRIBUTE_MAX,
      known: CRAFT_KNOWN_LEVEL,
    },
    region: REGION.name,
    fortress: session.fortressName,
    starts: startingWorkshops(registry).map((id) => buildings.byId(id).name),
    groups, skills, workshops, items, party, presets,
    theme: Object.fromEntries(Object.entries(theme).map(([k, v]) => [k, hex(v)])),
  };

  // ---------- the sheet: each picture in a square of two cells ----------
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

  // ---------- the font: the game's letters as they are laid out in a cell of 14 px ----------
  const wanted = [...Array.from({ length: 95 }, (_, k) => String.fromCharCode(32 + k)), ...EXTRA];
  const missing = wanted.filter((c) => c !== ' ' && !chars.includes(c));
  if (missing.length > 0) console.log(`not in the game's glyph set, left out: ${missing.join(' ')}`);
  const drawn = wanted.filter((c) => c === ' ' || chars.includes(c));
  const masks = fontGlyphMasks(fontBytes, drawn);
  const strip = layoutSheet(masks, drawn, CELL, 0xffffff, true);
  const bitmaps = drawn.map((_, g) => (x, y) => strip[(y * drawn.length * CELL + g * CELL + x) * 4 + 3] > 0);
  const font = woff(drawn, bitmaps);

  const block = [
    `const DATA = ${JSON.stringify(data)};`,
    `const SHEET = 'data:image/png;base64,${png(width, height, pixels).toString('base64')}';`,
    `const FONT = 'data:font/woff;base64,${font.toString('base64')}';`,
  ].join('\n');
  const html = readFileSync(page, 'utf8');
  const next = html.replace(/(<script id="data">\n)[\s\S]*?(<\/script>)/, (_, open, close) => `${open}// Written by make-data.mjs from the game's content. Do not edit by hand.\n${block}\n${close}`);
  if (next === html && !html.includes(block)) throw new Error('the page has no <script id="data"> block');
  writeFileSync(page, next);
  console.log(`${skills.length} skills, ${items.length} catalog entries, ${presets.length} presets, ${sheet.length} pictures, ${drawn.length} letters; data ${Math.round(block.length / 1024)} KB`);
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
