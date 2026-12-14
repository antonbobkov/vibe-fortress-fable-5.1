// `node test/mockups/t1187/run.mjs [outDir] [options...]`: the T-1187 mock-ups (where the goods
// go a step darker: the reference fortress's carpet of goods lies mostly off its stockpiles, and
// play-test 11's coal on a stockpile is near black), one Vite server an option, whose transforms
// (`look.mjs`) are the whole of the option:
//   Now  option A, T-1182 as built: goods on stockpile tiles at 0.66.
//   B    every loose item at 0.66, wherever it lies.
//   C    stockpile tiles and heaps (more than one thing, or a pile) at 0.66.
//   D    A, with dark goods (coal) not shaded and given a lit rim, as a dark creature has.
// Scenes, all drawn by the game (`scenes.ts`): the reference fortress (test/fixtures) at 8 a.m. at
// zoom 1 (workshops and their stockpile patches) and zoom 2 (a patch; the goods by the farms, on no
// stockpile), a patch at 9 p.m. at zoom 2; and play-test 11's scripted `pt11-a` on day 90 (copied
// under saves/), its workshop hall's stockpile with coal at zooms 2 and 3. Stills and sheet.png go to
// outDir. Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';
import { look } from './look.mjs';

const outDir = process.argv[2] ?? 'out/t-gfx-looks-shots/t1187';
const only = process.argv.slice(3);
const REF = 'test/fixtures/reference-fortress.deepholm';
const SHOP = 'test/mockups/t1187/saves/pt11-a-day90.deepholm';
const W = 640;
const H = 400;

// The reference fortress stands at 8 a.m.; 650 ticks on is 9 p.m. (50 ticks an hour). The day-90
// save stands at 1 a.m.; 500 ticks on is 11 a.m. (underground, its hall draws the same at any hour).
const SCENES = {
  shops1: { file: REF, skip: 0, centre: [52, 78, 27], zoom: 1, w: W, h: H },
  patch2: { file: REF, skip: 0, centre: [43, 77, 27], zoom: 2, w: W, h: H },
  farms2: { file: REF, skip: 0, centre: [25, 9, 27], zoom: 2, w: W, h: H },
  patch2night: { file: REF, skip: 650, centre: [43, 77, 27], zoom: 2, w: W, h: H },
  coal2: { file: SHOP, skip: 500, centre: [12, 20, 26], zoom: 2, w: W, h: H },
  coal3: { file: SHOP, skip: 500, centre: [10, 19, 26], zoom: 3, w: W, h: H },
};

function server(plugins) {
  return createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins });
}

const OPTIONS = { now: [], B: [look('B')], C: [look('C')], D: [look('D')] };

mkdirSync(outDir, { recursive: true });
const shots = {};
const hours = {};
let tools = null;
for (const [name, plugins] of Object.entries(OPTIONS)) {
  if (only.length > 0 && !only.includes(name)) continue;
  const s = await server(plugins);
  try {
    const scenes = await s.ssrLoadModule('/test/mockups/t1187/scenes.ts');
    const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
    const deflate = (d) => deflateSync(d, { level: 9 });
    if (tools === null) tools = { encode: (p) => shot.encodePng(p, deflate), sheet: await s.ssrLoadModule('/test/mockups/t1187/sheet.ts') };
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
  { key: 'now', title: 'Now (A: stockpiles only)', tone: 0xc8e0c0, lines: ['Goods on a stockpile tile at 0.66;', 'goods lying elsewhere as bright as ever.'] },
  { key: 'B', title: 'B: every loose item', tone: 0xf0c060, lines: ['Every item on the floor at 0.66,', 'stored or dropped.'] },
  { key: 'C', title: 'C: stockpiles and heaps', tone: 0xf0c060, lines: ['Stockpile tiles and tiles of more than', 'one thing (or a pile) at 0.66.'] },
  { key: 'D', title: 'D: A, dark goods rimmed (pick)', tone: 0xf0c060, lines: ['As A; coal and the like not shaded,', 'with a lit rim wherever they lie.'] },
];
const hourOf = (id) => (hours[id] === undefined ? '' : `, ${hours[id]}:00`);
const ROWS = [
  { key: 'shops1', title: `Ref. fortress, shops (z1${hourOf('shops1')})` },
  { key: 'patch2', title: `Ref., a stockpile patch (z2${hourOf('patch2')})` },
  { key: 'farms2', title: `Ref., goods by the farms (z2${hourOf('farms2')})` },
  { key: 'patch2night', title: `Ref., the patch by night (z2${hourOf('patch2night')})` },
  { key: 'coal2', title: `pt11-a day 90, coal (z2${hourOf('coal2')})` },
  { key: 'coal3', title: `pt11-a day 90, coal (z3${hourOf('coal3')})` },
];
if (only.length === 0) {
  const picture = tools.sheet.sheet(
    'T-1187 mock-ups: where the goods go a step darker (graphics mode)',
    [
      'Every picture is drawn by the game; B, C, D are Vite transforms of the items layer',
      '(test/mockups/t1187 on branch t1187-mockups). Rows 1-4: test/fixtures/reference-fortress;',
      'rows 5-6: play-test 11\'s pt11-a on day 90, coal (black discs) on the stockpile, top left.',
    ],
    COLUMNS, ROWS, shots, [], 0, 0,
  );
  writeFileSync(join(outDir, 'sheet.png'), tools.encode(picture));
  console.log('wrote', join(outDir, 'sheet.png'), `${picture.width}x${picture.height}`);
}
