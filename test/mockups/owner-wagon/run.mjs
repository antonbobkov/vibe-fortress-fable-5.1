// `node test/mockups/owner-wagon/run.mjs [outDir]` (not for master): the arrival wagon, Now and the
// options of `patch.mjs`, each drawn by the game's own iso renderer and sprite atlas (the raster
// backend, as the picture goldens draw it) on play-test 12's Coldford fortress (seed pt12-a) at
// noon on day 5, centred on the wagon: zooms 1, 2 and 3 with the camera unturned, and zoom 3 with
// the camera turned once and twice (the other drawn facings). Writes <option>-<view>.png.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins } from './patch.mjs';

const outDir = process.argv[2] ?? 'out/owner-wagon-mockups';
const SAVE = 'test/mockups/owner-wagon/pt12a-d5.deepholm';
// The save stands at 2 a.m. on day 5 (50 ticks an hour): noon.
const STEPS = 500;
const OPTIONS = (process.env.WAGON_OPTIONS ?? 'now,A,B,C,D').split(',');
const ONLY = process.env.WAGON_VIEWS?.split(',');
const VIEWS0 = [
  { id: 'z1', zoom: 1, turn: 0, w: 320, h: 200 },
  { id: 'z2', zoom: 2, turn: 0, w: 480, h: 300 },
  { id: 'z3', zoom: 3, turn: 0, w: 600, h: 380 },
  { id: 'z3-t1', zoom: 3, turn: 1, w: 600, h: 380 },
  { id: 'z3-t2', zoom: 3, turn: 2, w: 600, h: 380 },
  { id: 'z4', zoom: 4, turn: 0, w: 400, h: 280 },
];
const VIEWS = ONLY === undefined ? VIEWS0 : VIEWS0.filter((v) => ONLY.includes(v.id));

mkdirSync(outDir, { recursive: true });
const s = await server(plugins);
try {
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const saves = await s.ssrLoadModule('/src/app/game-save.ts');
  const { contentRegistry } = await s.ssrLoadModule('/src/content/loader.ts');
  const registry = contentRegistry();
  const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
  const masks = shot.gameGlyphMasks(font, registry);
  const t0 = Date.now();
  const loaded = await saves.loadGame(new Uint8Array(readFileSync(SAVE)), { registry });
  const game = loaded.game;
  game.step(STEPS);
  const readers = game.world.readers;
  const wagon = game.arrival?.wagon;
  if (wagon === undefined) throw new Error('no wagon');
  console.log(`wagon at ${wagon.x},${wagon.y},${wagon.z}, tick ${readers.calendar.tick}, hour ${readers.calendar.hour}`);
  const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 9 }));
  for (const option of OPTIONS) {
    globalThis.__wagon = option;
    const atlas = shot.isoSpriteAtlas(registry, masks);
    for (const v of VIEWS) {
      const view = { x: wagon.x, y: wagon.y, z: wagon.z, turn: v.turn, zoom: v.zoom, w: v.w, h: v.h };
      const pic = shot.isoMapPicture(readers, registry, atlas, view);
      writeFileSync(`${outDir}/${option}-${v.id}.png`, png(pic));
      console.log(`${option}-${v.id} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
  }
} finally {
  await s.close();
}
