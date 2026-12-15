// `node test/mockups/t-1233-look/run.mjs [outDir] [option...]` (not for master): T-1233's corner
// boxes (camera bar, level gauge, minimap) with a panel laid over the map, each picture drawn by the
// game at 1920 x 1080 in graphics mode (the whole screen, `screens.ts`) with the options' source
// patches (`patches.mjs`) switched per picture. The scenes come from play-test 12's day-29 save
// (seed pt12-a, Coldford: a 42-tile stockpile and a 25-tile barley plot by the wagon), loaded with
// this build: the stockpile's panel (clicked on the map), the farm plot's panel, and Look (a short
// panel). Writes <scene>-<option>.png and list.json. Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';

const outDir = process.argv[2] ?? 'out/t-1233-look-shots';
const only = process.argv.slice(3);
const SAVE = 'test/mockups/t-1233-look/pt12a-d29.deepholm';

export const OPTIONS = {
  now: {},
  A: { boxes: 'stay', panelStops: true },
  B: { boxes: 'stay', panelOverBoxes: true },
  C: { boxes: 'left' },
  D: { boxes: 'stay', cameraLow: true },
};

// The stockpile lies at x 41-47, y 49-54; the barley plot at x 51-56, y 49-54 (z 31). The view is
// centred a little right of each, so the zone lies where the boxes step to now.
const SCENES = {
  stockpile: { centre: { x: 35, y: 39, z: 31 }, mapZoom: 2, keys: ['z', 's'], drags: [{ from: { x: 38, y: 42 }, to: { x: 42, y: 45 } }] },
  farm: { centre: { x: 50, y: 49, z: 31 }, mapZoom: 2, keys: ['z'], clicks: [{ x: 53, y: 54 }], after: ['Enter'] },
  // Stockpile #1 full of goods: its panel lists them (Holds), too tall to lie over the map, so it stands beside it.
  full: { centre: { x: 41, y: 49, z: 31 }, mapZoom: 2, keys: ['z'], clicks: [{ x: 44, y: 54 }] },
  look: { centre: { x: 35, y: 39, z: 31 }, mapZoom: 2, keys: ['k'] },
};

mkdirSync(outDir, { recursive: true });
const s = await server(plugins);
const list = [];
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-1233-look/screens.ts');
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));
  for (const [sceneId, scene] of Object.entries(SCENES)) {
    if (process.env.SCENE !== undefined && process.env.SCENE !== sceneId) continue;
    for (const [option, flags] of Object.entries(OPTIONS)) {
      if (only.length > 0 && !only.includes(option)) continue;
      const t0 = Date.now();
      const info = {};
      const r = await sc.screen({ save: SAVE, steps: 0, centre: scene.centre, mapZoom: scene.mapZoom, keys: scene.keys, clicks: scene.clicks, drags: scene.drags, after: scene.after, flags: { ...flags, info } });
      const name = `${sceneId}-${option}`;
      writeFileSync(`${outDir}/${name}.png`, png(r.picture));
      const lay = r.game.compositor.layout;
      const cell = r.game.atlas.cellPx;
      const row = { scene: sceneId, option, cellPx: cell, map: lay.map, sidebar: lay.sidebar, over: lay.over === true, panel: r.game.ui.panel, ...info, file: `${name}.png` };
      list.push(row);
      console.log(`${name}: ${JSON.stringify(row)} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
  }
} finally {
  await s.close();
}
writeFileSync(`${outDir}/list${only.length > 0 ? `-${only.join('-')}` : ''}.json`, JSON.stringify(list, null, 1));
