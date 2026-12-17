// `node test/mockups/t-look-things/run.mjs [outDir] [finding...]` (not for master): play-test 21's
// four look findings (T-1281 brambles, T-1282 clothes, T-1284 engraved walls, T-1285 bars) mocked
// up, each picture drawn by the game at 1920 x 1080 in graphics mode (the whole screen,
// `screens.ts`) with the options' source patches (`patches.mjs`) switched per picture. Scenes:
// Silverstair (play-test 16's spring-26 save, Year 4), and the same jumped to the first day of
// winter for the bare brambles. Writes <finding>-<scene>-<option>.png and ...-crop.png, list.json.
// Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';

const outDir = process.argv[2] ?? 'out/t-look-things-shots/mockups';
const only = process.argv.slice(3);
const SAVE = 'test/mockups/t-look-things/pt16-spring26.deepholm';

// Each scene: the tile centred, the map zoom, and the crop round the centre (w, h, scale).
export const FINDINGS = {
  bramble: {
    options: { now: {}, A: { bramble: 'A' }, B: { bramble: 'B' } },
    scenes: {
      z1: { steps: 3000, centre: { x: 15, y: 8, z: 32 }, mapZoom: 1, crop: [560, 360, 1.5] },
      z2: { steps: 3000, centre: { x: 15, y: 8, z: 32 }, mapZoom: 2, crop: [640, 400, 1] },
      z3: { steps: 3000, centre: { x: 15, y: 8, z: 32 }, mapZoom: 3, crop: [720, 450, 1] },
      w2: { steps: 3000, centre: { x: 15, y: 8, z: 32 }, mapZoom: 2, crop: [640, 400, 1], winter: true },
      w3: { steps: 3000, centre: { x: 15, y: 8, z: 32 }, mapZoom: 3, crop: [720, 450, 1], winter: true },
    },
  },
  clothes: {
    options: { now: {}, A: { clothes: 'A' }, B: { clothes: 'B' } },
    scenes: {
      s1: { steps: 3000, centre: { x: 22, y: 16, z: 32 }, mapZoom: 1, crop: [560, 360, 1.5] },
      s2: { steps: 3000, centre: { x: 22, y: 16, z: 32 }, mapZoom: 2, crop: [640, 400, 1] },
      s3: { steps: 3000, centre: { x: 22, y: 16, z: 32 }, mapZoom: 3, crop: [720, 450, 1] },
      h2: { centre: { x: 26, y: 16, z: 26 }, mapZoom: 2, crop: [640, 400, 1] },
      h3: { centre: { x: 26, y: 16, z: 26 }, mapZoom: 3, crop: [720, 450, 1] },
    },
  },
  doors: {
    options: { now: {}, A: { door: 'A' }, B: { door: 'B' } },
    scenes: {
      g3: { steps: 3000, centre: { x: 24, y: 13, z: 32 }, mapZoom: 3, crop: [720, 450, 1] },
      z1: { centre: { x: 23, y: 16, z: 26 }, mapZoom: 1, crop: [560, 360, 1.5] },
      z2: { centre: { x: 23, y: 16, z: 26 }, mapZoom: 2, crop: [720, 450, 1] },
      z3: { centre: { x: 22, y: 14, z: 26 }, mapZoom: 3, crop: [720, 450, 1] },
    },
  },
  bars: {
    options: { now: {}, A: { bars: 'A' }, B: { bars: 'B' } },
    scenes: {
      z1: { centre: { x: 21, y: 4, z: 26 }, mapZoom: 1, crop: [400, 260, 2], mix: true },
      z2: { centre: { x: 21, y: 4, z: 26 }, mapZoom: 2, crop: [480, 300, 1.5], mix: true },
      z3: { centre: { x: 21, y: 4, z: 26 }, mapZoom: 3, crop: [600, 380, 1.2], mix: true },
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
    const sc = await s.ssrLoadModule('/test/mockups/t-look-things/screens.ts');
    const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
    const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));
    for (const [finding, f] of Object.entries(FINDINGS)) {
      if (only.length > 0 && !only.includes(finding) && !only.some((o) => o.startsWith(`${finding}:`))) continue;
      for (const [sceneId, scene] of Object.entries(f.scenes)) {
        if (only.some((o) => o.startsWith(`${finding}:`)) && !only.includes(`${finding}:${sceneId}`)) continue;
        for (const [option, flags] of Object.entries(f.options)) {
          if (process.env.OPTS !== undefined && !process.env.OPTS.split(',').includes(option)) continue;
          const t0 = Date.now();
          const r = await sc.screen({ save: SAVE, steps: scene.steps ?? 550, centre: scene.centre, mapZoom: scene.mapZoom, winter: scene.winter, mix: scene.mix, flags });
          const name = `${finding}-${sceneId}-${option}`;
          writeFileSync(`${outDir}/${name}.png`, png(r.picture));
          const at = r.game.mapView.screenOf(scene.centre) ?? { x: 960, y: 500 };
          const [w, h, k] = scene.crop;
          const x = Math.max(0, Math.min(1920 - w, Math.round(at.x - w / 2)));
          const y = Math.max(0, Math.min(1080 - h, Math.round(at.y - h / 2)));
          writeFileSync(`${outDir}/${name}-crop.png`, png(scale(crop(r.picture, x, y, w, h), k)));
          list.push({ finding, scene: sceneId, option, hour: r.hour, crop: [x, y, w, h, k], file: `${name}.png` });
          console.log(`${name}: hour ${r.hour} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        }
      }
    }
  } finally {
    await s.close();
  }
  writeFileSync(`${outDir}/list${only.length > 0 ? `-${only.join('-').replace(/:/g, '_')}` : ''}.json`, JSON.stringify(list, null, 1));
}
