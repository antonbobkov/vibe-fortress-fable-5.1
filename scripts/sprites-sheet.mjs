#!/usr/bin/env node
// `npm run sprites:sheet -- [key prefix] [--scale N] [--out FILE] [--test-sprites]`: a contact sheet of the sprite atlas.
//
// The graphical mode's sprites are drawn by code (23 § Graphical mode › The sprite atlas). This
// builds the atlas as the game does, with every art module under `src/render/sprites/art/`, and
// writes one PNG of every sprite whose key starts with the prefix: the registered sprites, and the
// rows of the four main tables (creatures, items, buildings, plants) as they resolve through their
// fallback chains, each with its key, every animation frame in each of the four facings (the glyph
// fallback has one). Material-tinted pictures are shown in `gray`; a row with a colour of its own
// in that colour. It then prints the coverage: how many rows of the four tables have art of their
// own, shared art, the generic item, or only their glyph.
//
// A plain Node script cannot import the TypeScript sources (D-028), so this one asks Vite to load
// them, as `screenshot.mjs` does. `--test-sprites` adds the few sprites the unit tests draw
// (`test/unit/render/sprites/test-sprites.ts`), to look at the raster's primitives. The PNG goes to `out/sprites/<prefix>.png` (`all.png` without one).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const BACKGROUND = 0x1c1a18;
const CELL = 0x2a2723;
const LABEL = 0xd8d0c0;
const VIA = 0x8a8478;
const ROWS_PER_COLUMN = 64;
const FACINGS = [0, 1, 2, 3];

function parse(argv) {
  const out = { prefix: '' };
  for (let k = 0; k < argv.length; k += 1) {
    const a = argv[k];
    const next = () => {
      const v = argv[k + 1];
      if (v === undefined) throw new Error(`${a} needs a value`);
      k += 1;
      return v;
    };
    if (a === '--scale') {
      out.scale = Number(next());
      if (!Number.isInteger(out.scale) || out.scale < 1) throw new Error('--scale needs a whole number of 1 or more');
    } else if (a === '--out') out.out = next();
    else if (a === '--test-sprites') out.testSprites = true;
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else out.prefix = a;
  }
  return out;
}

export async function main(argv) {
  let opts;
  try {
    opts = parse(argv.slice(2));
  } catch (error) {
    console.error(String(error instanceof Error ? error.message : error));
    console.error('usage: npm run sprites:sheet -- [key prefix] [--scale N] [--out file.png] [--test-sprites]');
    return 2;
  }
  const server = await createServer({
    root,
    configFile: join(root, 'vite.config.ts'),
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const artDir = join(root, 'src/render/sprites/art');
    let art = [];
    try {
      art = readdirSync(artDir).filter((f) => f.endsWith('.ts')).sort();
    } catch {
      art = [];
    }
    for (const f of art) await server.ssrLoadModule(`/src/render/sprites/art/${f}`);
    if (opts.testSprites) {
      const { SPRITES: game } = await server.ssrLoadModule('/src/render/sprites/registry.ts');
      const test = await server.ssrLoadModule('/test/unit/render/sprites/test-sprites.ts');
      for (const def of [test.QUADRUPED, test.MELEE, test.CUT_WALL]) game.define(def);
    }
    const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
    const { Palette } = await server.ssrLoadModule('/src/render/palette.ts');
    const { glyphChars } = await server.ssrLoadModule('/src/render/atlas.ts');
    const { fontGlyphMasks } = await server.ssrLoadModule('/src/render/font-masks.ts');
    const { SpriteAtlas } = await server.ssrLoadModule('/src/render/sprites/atlas.ts');
    const { SPRITES } = await server.ssrLoadModule('/src/render/sprites/registry.ts');
    const { Raster } = await server.ssrLoadModule('/src/render/sprites/raster.ts');
    const { TintCache } = await server.ssrLoadModule('/src/render/sprites/tint.ts');
    const { encodePng } = await server.ssrLoadModule('/src/app/screenshot.ts');
    const { ISO_FRAME_MS } = await server.ssrLoadModule('/src/render/constants.ts');

    const registry = contentRegistry();
    const palette = new Palette(registry);
    const chars = glyphChars(registry);
    const masks = fontGlyphMasks(new Uint8Array(readFileSync(join(root, 'src/assets/unscii-8.ttf'))), chars);
    const atlas = SpriteAtlas.build(registry, palette, null, { masks });
    const tints = new TintCache(null, 4096);
    const material = palette.color('gray');
    const scale = opts.scale ?? 2;

    // The entries: registered keys under the prefix, then the content rows under it.
    const keys = [];
    const seen = new Set();
    for (const def of SPRITES.all()) if (def.key.startsWith(opts.prefix)) { keys.push(def.key); seen.add(def.key); }
    for (const key of atlas.keys.all()) if (key.startsWith(opts.prefix) && !seen.has(key)) keys.push(key);

    const entries = keys.map((key) => {
      const s = atlas.resolve(key);
      const label = s.coverage === 'own' ? key : `${key} -> ${s.via ?? `glyph ${chars[s.glyph]}`}`;
      const frames = [];
      if (s.def === null) frames.push(atlas.frame(s, 'idle', 0, 0));
      else {
        for (const anim of Object.keys(s.def.frames).sort()) {
          for (let f = 0; f < s.def.frames[anim]; f += 1) {
            const facings = FACINGS.filter((facing) => s.def.facings === 2 || facing < 2);
            for (const facing of facings) frames.push(atlas.frame(s, anim, f * ISO_FRAME_MS, facing));
          }
        }
      }
      const color = s.tint === 'none' ? null : s.fg ?? material;
      // A tinted frame, with its accent and glow layers over it in their own colours.
      const tinted = (ref) => {
        const r = tints.raster(atlas.tintSource(ref), color);
        if (ref.accent === undefined && ref.glow === undefined) return r;
        const out = r.crop(0, 0, r.width, r.height);
        for (const layer of [ref.accent, ref.glow]) if (layer !== undefined) out.draw(atlas.layerPixels(layer), 0, 0);
        return out;
      };
      const pictures = frames.map((ref) => (color === null ? atlas.pixels(ref) : tinted(ref)).scaled(scale));
      return { label, own: s.coverage === 'own', pictures };
    });

    const design = 8;
    const labelCols = Math.min(40, entries.reduce((n, e) => Math.max(n, Array.from(e.label).length), 1));
    const labelW = labelCols * design + 8;
    const heightOf = (e) => Math.max(design, ...e.pictures.map((p) => p.height)) + 6;
    const widthOf = (e) => labelW + e.pictures.reduce((n, p) => n + p.width + 4, 0) + 4;
    const columns = [];
    for (let i = 0; i < entries.length; i += ROWS_PER_COLUMN) columns.push(entries.slice(i, i + ROWS_PER_COLUMN));
    const colW = columns.map((col) => col.reduce((n, e) => Math.max(n, widthOf(e)), 0));
    const colH = columns.map((col) => col.reduce((n, e) => n + heightOf(e), 0));
    const width = Math.max(1, colW.reduce((n, w) => n + w + 8, 8));
    const height = Math.max(1, colH.reduce((n, h) => Math.max(n, h), 0) + 16);
    const sheet = new Raster(width, height);
    sheet.rect(0, 0, width, height, BACKGROUND);

    const text = (s, x, y, color) => {
      Array.from(s).slice(0, labelCols).forEach((ch, k) => {
        const mask = masks[chars.indexOf(ch)];
        if (mask === undefined) return;
        for (let j = 0; j < design; j += 1) for (let i = 0; i < design; i += 1) if (mask[j * design + i] === 1) sheet.set(x + k * design + i, y + j, color);
      });
    };
    let x = 8;
    columns.forEach((col, c) => {
      let y = 8;
      for (const e of col) {
        const h = heightOf(e);
        text(e.label, x, y + Math.floor((h - design) / 2), e.own ? LABEL : VIA);
        let px = x + labelW;
        for (const p of e.pictures) {
          sheet.rect(px - 1, y, p.width + 2, h - 2, CELL);
          sheet.draw(p, px, y + (h - 2 - p.height));
          px += p.width + 4;
        }
        y += h;
      }
      x += colW[c] + 8;
    });

    const rgb = new Uint8Array(width * height * 3);
    for (let i = 0; i < width * height; i += 1) for (let k = 0; k < 3; k += 1) rgb[i * 3 + k] = sheet.data[i * 4 + k];
    const png = encodePng({ width, height, rgb }, (data) => deflateSync(data, { level: 9 }));
    const name = opts.prefix === '' ? 'all' : opts.prefix.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const out = opts.out ?? join('out', 'sprites', `${name}.png`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, png);

    console.log(`${out}: ${entries.length} sprites, ${entries.reduce((n, e) => n + e.pictures.length, 0)} frames, ${width} x ${height} px, ${png.length} bytes`);
    console.log(`atlas: ${atlas.stats.frames} frames on ${atlas.stats.pages} page(s), ${(atlas.stats.bytes / 1048576).toFixed(1)} MB, built in ${atlas.stats.ms.toFixed(0)} ms; ${SPRITES.size} registered sprites from ${art.length} art module(s)`);
    const cov = atlas.coverage();
    console.log('coverage      rows   own  shared  generic  glyph');
    for (const ns of Object.keys(cov)) {
      const r = cov[ns];
      const rows = r.own + r.shared + r.generic + r.glyph;
      console.log(`${ns.padEnd(12)} ${String(rows).padStart(5)} ${String(r.own).padStart(5)} ${String(r.shared).padStart(7)} ${String(r.generic).padStart(8)} ${String(r.glyph).padStart(6)}`);
    }
    return 0;
  } finally {
    await server.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv).then((code) => process.exit(code), (error) => {
    console.error(error);
    process.exit(1);
  });
}
