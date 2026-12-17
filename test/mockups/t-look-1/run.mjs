// `node test/mockups/t-look-1/run.mjs [outDir] [task...]` (not for master): the play-test 21 look
// mock-ups, each picture drawn by the game at 1920 x 1080 in graphics mode (the whole screen,
// `screens.ts`) with the options' source hooks (`patches.mjs`, `hooks.ts`) switched per picture.
//
//   T-1280  the interface's text: Look (a dwarf by the hearth), Orders; the status bar in each
//   T-1283  the fire light: the hearth hall at zoom 3 and 2, the workshops at zoom 2
//   T-1286  the grass in its season: Silverstair's surface in autumn and winter, the Meadow
//           playground in summer, autumn and winter
//
// Silverstair is play-test 16's spring save (Day 26 of Spring, Year 4), and the same played on to
// mid-autumn and to the first day of winter by `play-on.mjs`. Writes <task>-<scene>-<option>.png and
// list.json. Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';

const outDir = process.argv[2] ?? 'out/t-look-1-shots/mock';
const only = process.argv.slice(3);
const DIR = 'test/mockups/t-look-1';
const SPRING = `${DIR}/pt16-spring26.deepholm`;
const AUTUMN = `${DIR}/pt16-autumn.deepholm`;
const WINTER = `${DIR}/pt16-winter.deepholm`;

mkdirSync(outDir, { recursive: true });
const s = await server(plugins);
const list = [];
try {
  const h = await s.ssrLoadModule('/test/mockups/t-look-1/hooks.ts');
  const sc = await s.ssrLoadModule('/test/mockups/t-look-1/screens.ts');
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));

  const TINTS = { tint: [null, null, 0xa69a52, 0x9c987e], alpha: [0, 0, 0.45, 0.6] };
  const TASKS = {
    'T-1280': {
      options: { now: {}, A: { lead: true }, B: { lead: true, plate: true } },
      scenes: {
        look: { save: SPRING, centre: { x: 27, y: 14, z: 26 }, mapZoom: 2, keys: ['k'], clicks: [{ x: 29, y: 13 }] },
        orders: { save: SPRING, centre: { x: 27, y: 14, z: 26 }, mapZoom: 2, keys: ['o'] },
      },
    },
    'T-1283': {
      options: { now: {}, A: { floorLight: h.floorLight(false) }, B: { floorLight: h.floorLight(true) } },
      scenes: {
        hearth3: { save: SPRING, centre: { x: 27, y: 14, z: 26 }, mapZoom: 3 },
        hearth2: { save: SPRING, centre: { x: 27, y: 14, z: 26 }, mapZoom: 2 },
        shops2: { save: SPRING, centre: { x: 8, y: 19, z: 25 }, mapZoom: 2 },
      },
    },
    'T-1286': {
      options: {
        now: {},
        A: { grassSeason: h.grassSeason(TINTS) },
        B: { grassSeason: h.grassSeason(TINTS), tufts: h.tufts([0, 0, 0.12, 0.25], [0xb8a868, 0x8a6e48]) },
      },
      scenes: {
        autumn: { save: AUTUMN, centre: { x: 24, y: 24, z: 32 }, mapZoom: 2 },
        winter: { save: WINTER, centre: { x: 24, y: 24, z: 32 }, mapZoom: 2 },
        winter1: { save: WINTER, centre: { x: 24, y: 24, z: 32 }, mapZoom: 1 },
        meadowSummer: { save: 'playground:meadow', seasons: 1, hours: 12, mapZoom: 2 },
        meadowAutumn: { save: 'playground:meadow', seasons: 2, hours: 12, mapZoom: 2 },
        meadowWinter: { save: 'playground:meadow', seasons: 3, hours: 12, mapZoom: 2 },
      },
    },
  };

  for (const [task, def] of Object.entries(TASKS)) {
    if (only.length > 0 && !only.includes(task)) continue;
    for (const [sceneId, scene] of Object.entries(def.scenes)) {
      if (process.env.SCENE !== undefined && process.env.SCENE !== sceneId) continue;
      for (const [option, flags] of Object.entries(def.options)) {
        if (process.env.OPTION !== undefined && process.env.OPTION !== option) continue;
        const t0 = Date.now();
        const r = await sc.screen({ ...scene, steps: 0, flags });
        const name = `${task}-${sceneId}-${option}`;
        writeFileSync(`${outDir}/${name}.png`, png(r.picture));
        const cal = r.game.host.readers.calendar;
        const row = { task, scene: sceneId, option, cellPx: r.game.atlas.cellPx, season: cal.seasonName, hour: cal.hour, panel: r.game.ui.panel, file: `${name}.png` };
        list.push(row);
        console.log(`${name}: ${JSON.stringify(row)} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      }
    }
  }
} finally {
  await s.close();
}
writeFileSync(`${outDir}/list${only.length > 0 ? `-${only.join('-')}` : ''}.json`, JSON.stringify(list, null, 1));
