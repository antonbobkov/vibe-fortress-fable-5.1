// `node test/mockups/t-pt12-look/run.mjs [outDir] [finding...]` (not for master): play-test 12's four
// look findings mocked up, each picture drawn by the game at 1920 x 1080 in graphics mode (the whole
// screen, `screens.ts`) with the options' source patches (`patches.mjs`) switched per picture. The
// scenes come from play-test 12's day-5 save (seed pt12-a, Coldford) played on with this build
// (master after T-1214): day 7 at noon, day 6 at 5 p.m. (five founders asleep in the wagon), day 7 at
// 10 p.m. Writes <finding>-<scene>-<option>.png (the screen) and ...-crop.png (a zoomed crop) and
// list.json. Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';

const outDir = process.argv[2] ?? 'out/t-pt12-look-mockups';
const only = process.argv.slice(3);
const SAVE = 'test/mockups/t-pt12-look/pt12a-d5.deepholm';
// The save stands at 2 a.m. on day 5 (50 ticks an hour).
const NOON7 = 2900;
const EVE6 = 1950;
const NIGHT7 = 3400;

const FINDINGS = {
  hill: {
    options: {
      now: {},
      A: { ghostRamps: true },
      B: { ghostRamps: true, rimRamp: 'soil' },
      C: { ghostRamps: true, rimRamp: 'grass' },
      D: { ghostRamps: true, rimRamp: 'grass', ghostAlpha: 0.7, ghostPlantAlpha: 0.5 },
    },
    scenes: {
      z2: { steps: NOON7, centre: { x: 60, y: 60, z: 31 }, mapZoom: 2, crop: [820, 300, 480, 300, 2] },
      z1: { steps: NOON7, centre: { x: 50, y: 52, z: 31 }, mapZoom: 1, crop: [1150, 40, 600, 400, 1.5] },
    },
  },
  puddles: {
    options: {
      now: {},
      A: { puddleFlat: true },
      B: { puddleOneIn: 24, mudPuddleOneIn: 9 },
      C: { puddleFlat: true, puddleOneIn: 24, mudPuddleOneIn: 9 },
    },
    scenes: {
      z2: { steps: NOON7, centre: { x: 48, y: 47, z: 31 }, mapZoom: 2, crop: [800, 520, 480, 300, 2] },
      z1: { steps: NOON7, centre: { x: 50, y: 52, z: 31 }, mapZoom: 1, crop: [300, 60, 600, 400, 1.5] },
    },
  },
  wagon: {
    options: {
      now: {},
      A: { zMode: 'big' },
      B: { zMode: 'count' },
    },
    scenes: {
      eve4: { steps: EVE6, centre: { x: 48, y: 47, z: 31 }, mapZoom: 4, crop: [760, 300, 440, 330, 2] },
      night4: { steps: NIGHT7, centre: { x: 48, y: 47, z: 31 }, mapZoom: 4, crop: [760, 300, 440, 330, 2] },
      eve2: { steps: EVE6, centre: { x: 48, y: 47, z: 31 }, mapZoom: 2, crop: [830, 380, 260, 180, 3] },
    },
  },
  wagonday: {
    options: { now: {} },
    scenes: {
      h8: { steps: NOON7 - 200, centre: { x: 48, y: 47, z: 31 }, mapZoom: 4, crop: [700, 250, 600, 420, 1] },
      h12: { steps: NOON7, centre: { x: 48, y: 47, z: 31 }, mapZoom: 4, crop: [700, 250, 600, 420, 1] },
      h15: { steps: NOON7 + 150, centre: { x: 48, y: 47, z: 31 }, mapZoom: 4, crop: [700, 250, 600, 420, 1] },
    },
  },
  panel: {
    options: {
      now: {},
      A: { panelCols: 30 },
      B: { panelOver: true },
      C: { uiZoom: 1 },
      D: { uiZoom: 1, panelOver: true },
    },
    scenes: {
      dig: { steps: NOON7, centre: { x: 48, y: 47, z: 31 }, mapZoom: 2, keys: ['d'], rows: 13 },
      build: { steps: NOON7, centre: { x: 48, y: 47, z: 31 }, mapZoom: 2, keys: ['b'], rows: 16 },
      workshop: { steps: NOON7, centre: { x: 48, y: 47, z: 31 }, mapZoom: 2, clicks: [{ x: 49, y: 43 }], rows: null },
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

mkdirSync(outDir, { recursive: true });
const s = await server(plugins);
const list = [];
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-pt12-look/screens.ts');
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));
  for (const [finding, f] of Object.entries(FINDINGS)) {
    if (only.length > 0 && !only.includes(finding)) continue;
    for (const [sceneId, scene] of Object.entries(f.scenes)) {
      for (const [option, flags0] of Object.entries(f.options)) {
        const t0 = Date.now();
        const { uiZoom, ...flags } = flags0;
        const counts = [];
        // The panel laid over the map is as tall as its content; a panel as tall as the view is laid out as now.
        if (flags.panelOver === true) {
          if (scene.rows === null) delete flags.panelOver;
          else flags.panelRows = scene.rows;
        }
        const r = await sc.screen({ save: SAVE, steps: scene.steps, centre: scene.centre, mapZoom: scene.mapZoom, keys: scene.keys, clicks: scene.clicks, uiZoom, flags: { ...flags, counts } });
        const name = `${finding}-${sceneId}-${option}`;
        writeFileSync(`${outDir}/${name}.png`, png(r.picture));
        let cropBox = scene.crop;
        if (finding === 'panel') {
          // The panel's top-left at its own pixels: the text's size.
          const cell = r.game.atlas.cellPx;
          const side = r.game.compositor.layout.sidebar;
          cropBox = [Math.max(0, side.col * cell - 8), 0, 640, 330, 1];
        }
        const [x, y, w, h, k] = cropBox;
        writeFileSync(`${outDir}/${name}-crop.png`, png(scale(crop(r.picture, x, y, w, h), k)));
        list.push({ finding, scene: sceneId, option, hour: r.hour, counts: [...new Set(counts)], crop: cropBox, file: `${name}.png` });
        console.log(`${name}: hour ${r.hour}, ${[...new Set(counts)].join(' | ')} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      }
    }
  }
} finally {
  await s.close();
}
writeFileSync(`${outDir}/list${only.length > 0 ? `-${only.join('-')}` : ''}.json`, JSON.stringify(list, null, 1));
