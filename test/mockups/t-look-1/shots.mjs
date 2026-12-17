// `node <this dir>/shots.mjs <outDir> <label>` (not for master): the before and after screenshots of
// T-1280, T-1283 and T-1286, drawn by the game of the worktree it is run from (its cwd: the Vite
// root), at 1920 x 1080, graphics first, then the glyph-mode check. Run from the mock-ups worktree
// (master's source, no switches on) for "before" and from the task branch's for "after".
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2];
const label = process.argv[3];
const SPRING = resolve(here, 'pt16-spring26.deepholm');
const AUTUMN = resolve(here, 'pt16-autumn.deepholm');
const WINTER = resolve(here, 'pt16-winter.deepholm');
const HALL = { x: 27, y: 14, z: 26 };
const SCENES = {
  'T-1280-look': { save: SPRING, centre: HALL, mapZoom: 2, keys: ['k'], clicks: [{ x: 29, y: 13 }] },
  'T-1280-orders': { save: SPRING, centre: HALL, mapZoom: 2, keys: ['o'] },
  'T-1283-hearth3': { save: SPRING, centre: HALL, mapZoom: 3 },
  'T-1283-hearth2': { save: SPRING, centre: HALL, mapZoom: 2 },
  'T-1283-shops2': { save: SPRING, centre: { x: 8, y: 19, z: 25 }, mapZoom: 2 },
  'T-1286-autumn': { save: AUTUMN, centre: { x: 24, y: 24, z: 32 }, mapZoom: 2 },
  'T-1286-winter': { save: WINTER, centre: { x: 24, y: 24, z: 32 }, mapZoom: 2 },
  'T-1286-summer-meadow': { save: 'playground:meadow', seasons: 1, hours: 12, mapZoom: 2 },
  'glyphs-look': { save: SPRING, centre: HALL, mapZoom: 2, keys: ['k'], clicks: [{ x: 29, y: 13 }], display: 'glyphs' },
  'glyphs-hall': { save: SPRING, centre: HALL, mapZoom: 2, display: 'glyphs' },
  'glyphs-winter': { save: WINTER, centre: { x: 24, y: 24, z: 32 }, mapZoom: 2, display: 'glyphs' },
};

mkdirSync(outDir, { recursive: true });
const s = await server([]);
try {
  const sc = await s.ssrLoadModule(`/@fs/${resolve(here, 'screens.ts').replace(/\\/g, '/')}`);
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));
  for (const [name, scene] of Object.entries(SCENES)) {
    if (process.env.SCENE !== undefined && !name.startsWith(process.env.SCENE)) continue;
    const t0 = Date.now();
    const r = await sc.screen({ ...scene, steps: 0, flags: {} });
    writeFileSync(`${outDir}/${name}-${label}.png`, png(r.picture));
    console.log(`${name}-${label}.png`, r.game.host.readers.calendar.seasonName, `${Date.now() - t0} ms`);
  }
} finally {
  await s.close();
}
process.exit(0);
