// `node test/mockups/t-ui-1217/run.mjs [outDir] [finding[:scene] ...]` (not for master): T-1325 (lower
// ground) and T-1328 (the front screens at 1080) mocked up, each picture the whole screen drawn by the
// game at 1920 x 1080 (`screens.ts`) with the options' source patches (`patches.mjs`) switched per
// picture. Writes <finding>-<scene>-<option>.png and ...-crop.png. Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins as patches } from './patches.mjs';

// AFTER=1: render the branch's own code (the after shots), copied into the t-ui-1217 worktree, with no patches and one option, `after`.
const AFTER = process.env.AFTER === '1';
const plugins = AFTER ? [] : patches;

const outDir = process.argv[2] ?? 'out/t-ui-1217-shots/mockups';
const only = process.argv.slice(3);
const COLDPOOL = 'world:deep-9646-1:Coldpool';

// Each scene: the save, the display, the tile centred, the map zoom, keys, hover, and the crop [x, y, w, h, scale].
export const FINDINGS = {
  lower: {
    options: { now: {}, A: { below: 'A' }, B: { below: 'B' }, C: { below: 'C' } },
    scenes: {
      arrival: { save: COLDPOOL, mapZoom: 2, crop: [0, 0, 1920, 1080, 0.5] },
      z1: { save: COLDPOOL, mapZoom: 1, crop: [0, 0, 1920, 1080, 0.5] },
      hover: { save: COLDPOOL, mapZoom: 2, hover: { x: 43, y: 60 }, crop: [0, 900, 1920, 180, 1] },
      glyphs: { save: COLDPOOL, display: 'glyphs', hover: { x: 43, y: 60 }, crop: [0, 0, 1920, 1080, 0.5] },
    },
  },
  small: {
    options: { now: {} },
    scenes: {
      filter: { save: 'front:map', keys: ['f', 'Down', 'Down', 'Down'], crop: [0, 0, 1920, 1080, 0.5] },
      filterGlyphs: { save: 'front:map', display: 'glyphs', keys: ['f', 'Down', 'Down', 'Down'], crop: [0, 0, 1920, 1080, 0.5] },
      civ: { save: COLDPOOL, keys: ['c', 'a', 'Escape'], crop: [0, 0, 1920, 1080, 0.5] },
      civGlyphs: { save: COLDPOOL, display: 'glyphs', keys: ['c', 'a', 'Escape'], crop: [0, 0, 1920, 1080, 0.5] },
    },
  },
  front: {
    options: { now: {}, A: { front: 'A' }, B: { front: 'B' } },
    scenes: {
      gen: { save: 'front:gen', crop: [0, 0, 1920, 1080, 0.5] },
      generated: { save: 'front:gen', generated: true, crop: [0, 0, 1920, 1080, 0.5] },
      map: { save: 'front:map', crop: [0, 0, 1920, 1080, 0.5] },
      glyphsGen: { save: 'front:gen', generated: true, display: 'glyphs', crop: [0, 0, 1920, 1080, 0.5] },
      glyphsMap: { save: 'front:map', display: 'glyphs', crop: [0, 0, 1920, 1080, 0.5] },
    },
  },
};

function crop(p, x, y, w, h) {
  const out = new Uint8Array(w * h * 3);
  for (let j = 0; j < h; j += 1) out.set(p.rgb.subarray(((y + j) * p.width + x) * 3, ((y + j) * p.width + x + w) * 3), j * w * 3);
  return { width: w, height: h, rgb: out };
}

function scale(p, s) {
  const w = Math.round(p.width * s);
  const h = Math.round(p.height * s);
  const out = new Uint8Array(w * h * 3);
  for (let j = 0; j < h; j += 1) {
    const sy = Math.min(p.height - 1, Math.floor(j / s));
    for (let i = 0; i < w; i += 1) {
      const sx = Math.min(p.width - 1, Math.floor(i / s));
      out.set(p.rgb.subarray((sy * p.width + sx) * 3, (sy * p.width + sx) * 3 + 3), (j * w + i) * 3);
    }
  }
  return { width: w, height: h, rgb: out };
}

if (process.argv[1]?.endsWith('run.mjs')) {
  mkdirSync(outDir, { recursive: true });
  const s = await server(plugins);
  try {
    const sc = await s.ssrLoadModule('/test/mockups/t-ui-1217/screens.ts');
    const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
    const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));
    for (const [finding, f] of Object.entries(FINDINGS)) {
      if (only.length > 0 && !only.includes(finding) && !only.some((o) => o.startsWith(`${finding}:`))) continue;
      for (const [sceneId, scene] of Object.entries(f.scenes)) {
        if (only.some((o) => o.startsWith(`${finding}:`)) && !only.includes(`${finding}:${sceneId}`)) continue;
        for (const [option, flags] of Object.entries(AFTER ? { after: {} } : f.options)) {
          if (process.env.OPTS !== undefined && !process.env.OPTS.split(',').includes(option)) continue;
          const t0 = Date.now();
          const r = await sc.screen({ ...scene, flags });
          const name = `${finding}-${sceneId}-${option}`;
          writeFileSync(`${outDir}/${name}.png`, png(r.picture));
          const [x, y, w, h, k] = scene.crop;
          writeFileSync(`${outDir}/${name}-crop.png`, png(scale(crop(r.picture, x, y, w, h), k)));
          console.log(`${name}: ${r.info} z ${r.game.ui.z} cam ${r.game.ui.camX},${r.game.ui.camY} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        }
      }
    }
  } finally {
    await s.close();
  }
}
