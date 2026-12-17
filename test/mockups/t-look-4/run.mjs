// `node test/mockups/t-look-4/run.mjs [outDir] [finding[:scene] ...]` (not for master): T-1302 (the
// glyph map's black strip), T-1303 (the stacked [s] and [x] caps) and T-1307 (bandages) mocked up,
// each picture the whole screen drawn by the game at 1920 x 1080 (`screens.ts`) with the options'
// source patches (`patches.mjs`) switched per picture. Writes <finding>-<scene>-<option>.png and
// ...-crop.png, list.json. Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';

const outDir = process.argv[2] ?? 'out/t-look-4-shots/mockups';
const only = process.argv.slice(3);
const PT16 = 'test/mockups/t-look-4/pt16-spring26.deepholm';

// Each scene: the save, the display, the tile centred, the map zoom, keys, and the crop [x, y, w, h, scale]
// (x, y absolute, or null to crop round the centre).
export const FINDINGS = {
  strip: {
    options: { now: {}, A: { edge: 'A' }, B: { edge: 'B' }, C: { edge: 'C' }, D: { edge: 'D' } },
    scenes: {
      embark: { save: 'new:t-look-4', steps: 200, display: 'glyphs', mapZoom: 1, crop: [960, 0, 960, 760, 1] },
      hall: { save: 'new:t-look-4', steps: 200, display: 'glyphs', mapZoom: 1, keys: ['<', '<', '<', '<', '<'], crop: [960, 0, 960, 760, 1] },
      silver: { save: PT16, steps: 600, display: 'glyphs', mapZoom: 1, centre: { x: 24, y: 20, z: 26 }, crop: [0, 0, 1920, 1080, 0.5] },
    },
  },
  caps: {
    options: { now: {}, A: { caps: 'A' }, B: { caps: 'B' } },
    scenes: {
      units: { save: PT16, steps: 600, display: 'graphics', mapZoom: 2, centre: { x: 24, y: 12, z: 26 }, keys: ['u'], crop: [1160, 0, 760, 220, 1.25] },
      stocks: { save: PT16, steps: 600, display: 'graphics', mapZoom: 2, centre: { x: 24, y: 12, z: 26 }, keys: ['s'], crop: [1160, 0, 760, 220, 1.25] },
      glyphs: { save: PT16, steps: 600, display: 'glyphs', mapZoom: 1, centre: { x: 24, y: 12, z: 26 }, keys: ['u'], crop: [1160, 0, 760, 220, 1.25] },
    },
  },
  bandage: {
    options: { now: {}, A: { bandage: 'A' }, B: { bandage: 'B' } },
    scenes: {
      z1: { save: PT16, steps: 600, display: 'graphics', centre: { x: 25, y: 8, z: 26 }, mapZoom: 1, crop: [null, null, 300, 200, 2.5] },
      z2: { save: PT16, steps: 600, display: 'graphics', centre: { x: 25, y: 8, z: 26 }, mapZoom: 2, crop: [null, null, 440, 300, 1.75] },
      z3: { save: PT16, steps: 600, display: 'graphics', centre: { x: 25, y: 8, z: 26 }, mapZoom: 3, crop: [null, null, 640, 420, 1.25] },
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
  const list = [];
  try {
    const sc = await s.ssrLoadModule('/test/mockups/t-look-4/screens.ts');
    const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
    const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));
    for (const [finding, f] of Object.entries(FINDINGS)) {
      if (only.length > 0 && !only.includes(finding) && !only.some((o) => o.startsWith(`${finding}:`))) continue;
      for (const [sceneId, scene] of Object.entries(f.scenes)) {
        if (only.some((o) => o.startsWith(`${finding}:`)) && !only.includes(`${finding}:${sceneId}`)) continue;
        for (const [option, flags] of Object.entries(f.options)) {
          if (process.env.OPTS !== undefined && !process.env.OPTS.split(',').includes(option)) continue;
          const t0 = Date.now();
          const r = await sc.screen({ ...scene, flags });
          const name = `${finding}-${sceneId}-${option}`;
          writeFileSync(`${outDir}/${name}.png`, png(r.picture));
          const [cx, cy, w, h, k] = scene.crop;
          let x = cx;
          let y = cy;
          if (cx === null) {
            const at = r.game.mapView.screenOf(scene.centre) ?? { x: 960, y: 500 };
            x = Math.max(0, Math.min(1920 - w, Math.round(at.x - w / 2)));
            y = Math.max(0, Math.min(1080 - h, Math.round(at.y - h / 2)));
          }
          writeFileSync(`${outDir}/${name}-crop.png`, png(scale(crop(r.picture, x, y, w, h), k)));
          list.push({ finding, scene: sceneId, option, hour: r.hour, crop: [x, y, w, h, k], cam: [r.game.ui.camX, r.game.ui.camY], file: `${name}.png` });
          console.log(`${name}: hour ${r.hour} cam ${r.game.ui.camX},${r.game.ui.camY} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        }
      }
    }
  } finally {
    await s.close();
  }
  writeFileSync(`${outDir}/list${only.length > 0 ? `-${only.join('-').replace(/:/g, '_')}` : ''}.json`, JSON.stringify(list, null, 1));
}
