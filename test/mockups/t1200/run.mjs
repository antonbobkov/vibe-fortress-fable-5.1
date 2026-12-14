// `node test/mockups/t1200/run.mjs [outDir] [options...]`: the T-1200 mock-ups (a dwarf asleep
// behind the wagon shows through it as a blue-rimmed grey pill), one Vite server an option, whose
// transforms (`look.mjs`) are the whole of the option:
//   Now  the game as it is (option C, keep it).
//   A    the hidden sleeper drawn through the wagon as itself, see-through, with its whole `z`.
//   B    no silhouette for a sleeper or a fallen creature.
//   D    no silhouette for a sleeper, only its whole `z` over the wagon.
// Scenes, all drawn by the game (`scenes.ts`) from saves copied under saves/: play-test 11's
// scripted `pt11-a` on day 3 at its wagon at 11 a.m. (zooms 1, 2, 4) and at 10 p.m. (zooms 2, 4),
// and play-test 10's scripted fortress on day 36 at noon (zoom 4, two sleepers in the wagon).
// Stills and sheet.png go to outDir. Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';
import { look } from './look.mjs';

const outDir = process.argv[2] ?? 'out/t-gfx-looks-shots/t1200';
const only = process.argv.slice(3);
const DAY3 = 'test/mockups/t1200/saves/pt11-a-day3.deepholm';
const D36 = 'test/mockups/t1200/saves/three-years-p4-1-thief-d36.deepholm';
const W = 640;
const H = 400;

// The day-3 save stands at 1 a.m. (50 ticks an hour): 500 ticks on is 11 a.m., the play-test's clip;
// 1050 is 10 p.m., when four of the founders sleep round the wagon, three of them behind it.
const SCENES = {
  noon1: { file: DAY3, skip: 500, centre: null, zoom: 1, w: W, h: H },
  noon2: { file: DAY3, skip: 500, centre: null, zoom: 2, w: W, h: H },
  noon4: { file: DAY3, skip: 500, centre: null, zoom: 4, w: W, h: H },
  night2: { file: DAY3, skip: 1050, centre: null, zoom: 2, w: W, h: H },
  night4: { file: DAY3, skip: 1050, centre: null, zoom: 4, w: W, h: H },
  d36z4: { file: D36, skip: 600, centre: null, zoom: 4, w: W, h: H },
};

function server(plugins) {
  return createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins });
}

const OPTIONS = { now: [], A: [look('A')], B: [look('B')], D: [look('D')] };

mkdirSync(outDir, { recursive: true });
const shots = {};
const hours = {};
let tools = null;
for (const [name, plugins] of Object.entries(OPTIONS)) {
  if (only.length > 0 && !only.includes(name)) continue;
  const s = await server(plugins);
  try {
    const scenes = await s.ssrLoadModule('/test/mockups/t1200/scenes.ts');
    const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
    const deflate = (d) => deflateSync(d, { level: 9 });
    if (tools === null) tools = { encode: (p) => shot.encodePng(p, deflate), sheet: await s.ssrLoadModule('/test/mockups/t1200/sheet.ts') };
    for (const [id, spec] of Object.entries(SCENES)) {
      const t0 = Date.now();
      const { picture, hour } = await scenes.still(spec);
      writeFileSync(join(outDir, `${name}-${id}.png`), tools.encode(picture));
      shots[`${name}-${id}`] = picture;
      hours[id] = hour;
      console.log(`${name} ${id}: hour ${hour}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
  } finally {
    await s.close();
  }
}

const COLUMNS = [
  { key: 'now', title: 'Now (C: keep it)', tone: 0xc8e0c0, lines: ['The hidden sleeper: a flat grey pill with', 'a blue rim; its `z` behind the wagon.'] },
  { key: 'A', title: 'A: see-through sleeper', tone: 0xf0c060, lines: ['The hidden part drawn as itself at 0.8,', 'rim as now, its whole `z` over the wagon.'] },
  { key: 'B', title: 'B: no silhouette', tone: 0xf0c060, lines: ['A sleeper or a fallen creature hidden', 'behind a picture is not drawn through.'] },
  { key: 'D', title: 'D: only the `z` (pick)', tone: 0xf0c060, lines: ['No body drawn through the wagon; the', 'sleeper\'s whole `z` over it.'] },
];
const hourOf = (id) => (hours[id] === undefined ? '' : `, ${hours[id]}:00`);
const ROWS = [
  { key: 'noon1', title: `Day 3, the wagon (z1${hourOf('noon1')})` },
  { key: 'noon2', title: `Day 3, the wagon (z2${hourOf('noon2')})` },
  { key: 'noon4', title: `Day 3, the wagon (z4${hourOf('noon4')})` },
  { key: 'night2', title: `Day 3, 10 p.m. (z2${hourOf('night2')})` },
  { key: 'night4', title: `Day 3, 10 p.m. (z4${hourOf('night4')})` },
  { key: 'd36z4', title: `PT10 day 36, two asleep (z4${hourOf('d36z4')})` },
];
if (only.length === 0) {
  const picture = tools.sheet.sheet(
    'T-1200 mock-ups: a dwarf asleep behind the wagon (graphics mode, play-test saves)',
    [
      'Every picture is drawn by the game; A, B, D are Vite transforms of the creatures layer and the',
      'raster backend\'s silhouette (test/mockups/t1200 on branch t1200-mockups). Rows 1-5: the scripted',
      'pt11-a on day 3 (play-test 11, finding 7). Row 6: play-test 10\'s scripted fortress, day 36.',
    ],
    COLUMNS, ROWS, shots, [], 0, 0,
  );
  writeFileSync(join(outDir, 'sheet.png'), tools.encode(picture));
  console.log('wrote', join(outDir, 'sheet.png'), `${picture.width}x${picture.height}`);
}
