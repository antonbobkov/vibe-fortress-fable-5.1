// `node test/mockups/t1199/run.mjs [outDir] [options...]`: the T-1199 mock-ups (stones on a floor of
// their own rock show only as hollow outlines), one Vite server an option, whose transforms
// (`look.mjs`) are the whole of the option:
//   Now  the game as it is (option C, keep it).
//   A    an item in its floor's own colour drawn a step lighter (times 1.3).
//   B    a soft contact shadow under every loose item.
//   D    A and B together.
// Scenes, all drawn by the game (`scenes.ts`) from saves of play-test 11 (copied under saves/):
// the browser fortress `pt11-a`'s first hall (level 24, sandstone, day 14) at noon at zooms 1, 2
// and 3 and at 11 p.m. at zoom 3 (underground and unlit, it draws the same at both hours), and the
// scripted `pt11-a`'s slate workshop hall on day 90 at zooms 2 and 3 (slate stones on a slate
// floor, and coal on its stockpile). Stills and sheet.png go to outDir.
// Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';
import { look } from './look.mjs';

const outDir = process.argv[2] ?? 'out/t-gfx-looks-shots/t1199';
const only = process.argv.slice(3);
const HALL = 'test/mockups/t1199/saves/pt11a-d14.deepholm';
const SHOP = 'test/mockups/t1199/saves/pt11-a-day90.deepholm';
const W = 640;
const H = 400;

// The hall save stands at 11 p.m.; 650 ticks on it is noon of day 15 (50 ticks an hour).
const SCENES = {
  hall1day: { file: HALL, skip: 650, centre: [53, 8, 24], zoom: 1, w: W, h: H },
  hall2day: { file: HALL, skip: 650, centre: [53, 8, 24], zoom: 2, w: W, h: H },
  hall3day: { file: HALL, skip: 650, centre: [53, 8, 24], zoom: 3, w: W, h: H },
  hall3night: { file: HALL, skip: 0, centre: [53, 8, 24], zoom: 3, w: W, h: H },
  shop2: { file: SHOP, skip: 500, centre: [12, 20, 26], zoom: 2, w: W, h: H },
  shop3: { file: SHOP, skip: 500, centre: [11, 21, 26], zoom: 3, w: W, h: H },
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
    const scenes = await s.ssrLoadModule('/test/mockups/t1199/scenes.ts');
    const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
    const deflate = (d) => deflateSync(d, { level: 9 });
    if (tools === null) tools = { encode: (p) => shot.encodePng(p, deflate), sheet: await s.ssrLoadModule('/test/mockups/t1199/sheet.ts') };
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
  { key: 'now', title: 'Now (C: keep it)', tone: 0xc8e0c0, lines: ['A stone in its floor\'s colour: the fill', 'vanishes, the dark outline is a ring.'] },
  { key: 'A', title: 'A: own-floor items lighter (pick)', tone: 0xf0c060, lines: ['An item in its floor\'s own colour drawn', 'at 1.3 of it: a lit lump on the floor.'] },
  { key: 'B', title: 'B: contact shadow', tone: 0xf0c060, lines: ['A soft dark diamond under every loose', 'item (two at 0.3 alpha), on any floor.'] },
  { key: 'D', title: 'D: A and B', tone: 0xf0c060, lines: ['The lighter stone on its own floor and', 'the shadow under every item.'] },
];
const hourOf = (id) => (hours[id] === undefined ? '' : `, ${hours[id]}:00`);
const ROWS = [
  { key: 'hall1day', title: `First hall, sandstone (z1${hourOf('hall1day')})` },
  { key: 'hall2day', title: `First hall (z2${hourOf('hall2day')})` },
  { key: 'hall3day', title: `First hall (z3${hourOf('hall3day')})` },
  { key: 'hall3night', title: `First hall by night (z3${hourOf('hall3night')})` },
  { key: 'shop2', title: `Slate workshop hall, day 90 (z2${hourOf('shop2')})` },
  { key: 'shop3', title: `Slate workshop hall, day 90 (z3${hourOf('shop3')})` },
];
if (only.length === 0) {
  const picture = tools.sheet.sheet(
    'T-1199 mock-ups: stones on a floor of their own rock (graphics mode, play-test 11 saves)',
    [
      'Every picture is drawn by the game; A, B, D are Vite transforms of the items layer',
      '(test/mockups/t1199 on branch t1199-mockups). Rows 1-4: the browser fortress pt11-a, its first',
      'hall on level 24 (day 14-15; unlit, noon and night draw the same). Rows 5-6: the scripted',
      'pt11-a on day 90, slate stones on slate (and coal on the stockpile, top left: T-1187).',
    ],
    COLUMNS, ROWS, shots, [], 0, 0,
  );
  writeFileSync(join(outDir, 'sheet.png'), tools.encode(picture));
  console.log('wrote', join(outDir, 'sheet.png'), `${picture.width}x${picture.height}`);
}
