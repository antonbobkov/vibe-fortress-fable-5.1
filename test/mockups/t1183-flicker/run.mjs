// `node test/mockups/t1183-flicker/run.mjs [outDir] [only]`: T-1183 option C as a mock-up (NOT FOR
// MASTER): the game's own fire light (option A, as built: warm pools, no underground shade) with a
// gentle per-source flicker, recorded as APNG clips next to the same clip without it.
//
// The game draws every frame: a save loaded headless, played, and drawn each tick by the iso
// renderer through the raster backend (`src/app/record.ts`'s `recordClip`, as `npm run record`).
// One Vite transform of `src/render/iso/fire-light.ts`, active only while `globalThis.__flicker` is
// set (the "flicker" clips):
//   - `combine` scales each source's flood by `__flicker.scale(seed)`: its own wobble, two sines at
//     3-5 Hz with phases and rates from a hash of the source's first tile, +-FLICKER of its strength
//     (so its reach wobbles a little too, as the smooth fall to its edge is scaled), never above 1;
//   - `FireLight.update` treats every frame as one whose light may have moved (the floods kept, only
//     combined again), so the chunks whose tiles' light moved are marked and built again: what a
//     real flicker through the cached layers would cost. `__flicker.marked` counts those chunks.
// Mock-up code: nothing here changes the game.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const outDir = process.argv[2] ?? '../../../out/t1183-flicker-shots';
const only = process.argv[3] ?? null;

/** How far a source's strength wobbles each way, and its two rates' range in Hz. */
const FLICKER = 0.15;
const HZ = [3, 5];

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`mock-up: not found in ${file}: ${from}`);
  return code.replace(from, to);
}

const hook = {
  name: 'mockup-t1183-flicker',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replace(/\\/g, '/').endsWith('src/render/iso/fire-light.ts')) return null;
    let c = code;
    c = swap(c, '    const base = f.z * plane;\n', '    const base = f.z * plane;\n    const __s: number = (globalThis as any).__flicker?.scale(f.tiles[0]) ?? 1;\n', 'fire-light.ts');
    c = swap(c, '(1 - (f.light[k] as number));', '(1 - Math.min(1, (f.light[k] as number) * __s));', 'fire-light.ts');
    c = swap(c, '    this.plane = map.w * map.h;\n', '    this.plane = map.w * map.h;\n    if ((globalThis as any).__flicker !== undefined) {\n      (globalThis as any).__flicker.tick();\n      this.staleCandles = true;\n      this.sourcesKey = \'\\u0000\';\n    }\n', 'fire-light.ts');
    c = swap(c, '        marks.markRedraw(cx, cy, z);\n', '        marks.markRedraw(cx, cy, z);\n        (globalThis as any).__flicker?.mark();\n', 'fire-light.ts');
    return c;
  },
};

/** A tile's hash, 0 ... 1, for a source's phases and rates. */
function hash(n, salt) {
  let h = (n * 374761393 + salt * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The flicker hook: the clip's clock (a frame's worth a build), each source's wobble by its first tile. */
function flicker(frameMs) {
  let t = 0;
  let first = true;
  const hook = {
    marked: 0,
    perFrame: [],
    tick() {
      if (!first) t += frameMs / 1000;
      first = false;
      hook.perFrame.push(0);
    },
    mark() {
      hook.marked += 1;
      hook.perFrame[hook.perFrame.length - 1] += 1;
    },
    scale(seed) {
      const f1 = HZ[0] + (HZ[1] - HZ[0]) * hash(seed, 1);
      const f2 = HZ[0] + (HZ[1] - HZ[0]) * hash(seed, 2);
      const p1 = 2 * Math.PI * hash(seed, 3);
      const p2 = 2 * Math.PI * hash(seed, 4);
      const w = 0.6 * Math.sin(2 * Math.PI * f1 * t + p1) + 0.4 * Math.sin(2 * Math.PI * f2 * t + p2);
      return 1 + FLICKER * w;
    },
  };
  return hook;
}

const P = '../../../out/t1112-pt4/a/perf/gfx-pt4/three-years-p4-1-day150.deepholm';
/** The clips: the day-150 hearth hall (hearth, candle stand) at zoom 2 and the workshop hall (forge, smelter, kiln, kitchen, wood furnace) at zoom 1, at 1 a.m. and 8 a.m. */
const SCENES = {
  'hearth-z2-night': { skip: 50, zoom: 2, centre: { x: 29, y: 10, z: 26 } },
  'hearth-z2-day': { skip: 400, zoom: 2, centre: { x: 29, y: 10, z: 26 } },
  'shops-z1-night': { skip: 50, zoom: 1, centre: { x: 13, y: 15, z: 25 } },
  'shops-z1-day': { skip: 400, zoom: 1, centre: { x: 13, y: 15, z: 25 } },
};
const W = 1920;
const H = 1080;
const FPS = 20;
const SECONDS = 4;

mkdirSync(outDir, { recursive: true });
const s = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins: [hook] });
try {
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const rec = await s.ssrLoadModule('/src/app/record.ts');
  const { encodeApng, quantize } = await s.ssrLoadModule('/src/app/apng.ts');
  const saves = await s.ssrLoadModule('/src/app/game-save.ts');
  const { contentRegistry } = await s.ssrLoadModule('/src/content/loader.ts');
  const registry = contentRegistry();
  const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
  const atlas = shot.isoSpriteAtlas(registry, shot.gameGlyphMasks(font, registry));
  const deflate = (d) => deflateSync(d, { level: 9 });
  const frames = FPS * SECONDS;
  for (const [name, scene] of Object.entries(SCENES)) {
    if (only !== null && !only.split(',').includes(name)) continue;
    const halves = {};
    for (const variant of ['steady', 'flicker']) {
      const { game } = await saves.loadGame(new Uint8Array(readFileSync(P)), { registry, now: () => 0 });
      game.step(scene.skip);
      const g = globalThis;
      const fl = variant === 'flicker' ? flicker(1000 / FPS) : null;
      if (fl === null) delete g.__flicker;
      else g.__flicker = fl;
      const stamps = [];
      const crop = [];
      const t0 = performance.now();
      const pictures = rec.recordClip(game, registry, atlas, { ticks: frames - 1, every: 1, fps: FPS, zoom: scene.zoom, turn: 0, w: W, h: H, centre: scene.centre }, (p) => {
        stamps.push(performance.now());
        // The middle half of the picture, for the side-by-side clip.
        const half = new Uint8Array((W / 2) * H * 3);
        for (let y = 0; y < H; y += 1) half.set(p.rgb.subarray((y * W + W / 4) * 3, (y * W + (3 * W) / 4) * 3), y * (W / 2) * 3);
        crop.push(half);
      });
      delete g.__flicker;
      const gaps = stamps.slice(2).map((t, k) => t - (stamps[k + 1] ?? t));
      const mean = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
      halves[variant] = crop;
      const q = quantize(pictures, 255);
      const out = join(outDir, `${name}-${variant}.png`);
      const apng = encodeApng(q, { fps: FPS }, deflate);
      writeFileSync(out, apng.bytes);
      writeFileSync(join(outDir, `${name}-${variant}-000.png`), shot.encodePng(pictures[0], deflate));
      const chunks = fl === null ? '' : `, chunks built again a frame: mean ${(fl.marked / Math.max(1, fl.perFrame.length)).toFixed(1)}, max ${Math.max(...fl.perFrame)}`;
      console.log(`${out}: ${pictures.length} frames, ${apng.bytes.length} bytes, tick ${game.tick}, hour ${game.world.calendar.hour ?? '?'}, ${(performance.now() - t0).toFixed(0)} ms in all, a frame (tick + build + raster) mean ${mean.toFixed(1)} ms${chunks}`);
    }
    // Side by side: the middle half of each, A steady on the left, A with flicker on the right, a 2 px line between.
    const both = [];
    for (let k = 0; k < frames; k += 1) {
      const rgb = new Uint8Array(W * H * 3);
      const a = halves.steady[k];
      const b = halves.flicker[k];
      for (let y = 0; y < H; y += 1) {
        rgb.set(a.subarray(y * (W / 2) * 3, (y + 1) * (W / 2) * 3), y * W * 3);
        rgb.set(b.subarray(y * (W / 2) * 3, (y + 1) * (W / 2) * 3), (y * W + W / 2) * 3);
        for (let x = W / 2 - 1; x <= W / 2; x += 1) rgb.set([255, 255, 255], (y * W + x) * 3);
      }
      both.push({ width: W, height: H, rgb });
    }
    const out = join(outDir, `${name}-side-by-side.png`);
    const apng = encodeApng(quantize(both, 255), { fps: FPS }, deflate);
    writeFileSync(out, apng.bytes);
    console.log(`${out}: steady left, flicker right, ${apng.bytes.length} bytes`);
  }
} finally { await s.close(); }
