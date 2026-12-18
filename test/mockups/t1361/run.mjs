// `node test/mockups/t1361/run.mjs [outDir] [only...]` (not for master): T-1361's options drawn by
// the game at 1920 x 1080, graphics then glyphs, on play-test 26's desert (Crackmoor) and wetland
// (Mirereach) of seed deep-8980-1, each a new fortress at its arrival. Writes <site>-<option>-<display>.png
// and list.json. Mock-up code: nothing here changes the game.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';
import { plugins } from './patches.mjs';

const outDir = process.argv[2] ?? 'out/t-biome-fixes-shots/t1361';
const only = process.argv.slice(3);

export const SHOTS = {
  desert: {
    site: 'Crackmoor',
    centre: { x: 48, y: 48, z: 29 },
    options: {
      now: {},
      A: { desert: 'bare' },
      B: { desert: 'sand' },
      C: { desert: 'tufts' },
    },
  },
  wetland: {
    site: 'Mirereach',
    // The wagon's tile of the map as it is now, one level up: most of the site's ground is at z28.
    centre: { x: 50, y: 45, z: 28 },
    options: {
      now: {},
      A: { pools: 0.1, poolLevel: 3 },
      B: { pools: 0.1, poolLevel: 3, wetRadius: 2 },
      C: { pools: 0.1, poolLevel: 3, wetRadius: 2, bog: true },
    },
  },
};

const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins });
mkdirSync(outDir, { recursive: true });
const list = [];
try {
  const sc = await server.ssrLoadModule('/test/mockups/t1361/screens.ts');
  const shotMod = await server.ssrLoadModule('/src/app/screenshot.ts');
  const png = (p) => shotMod.encodePng(p, (d) => deflateSync(d, { level: 6 }));
  for (const [key, s] of Object.entries(SHOTS)) {
    for (const [opt, flags] of Object.entries(s.options)) {
      for (const display of ['graphics', 'glyphs']) {
        for (const zoom of display === 'graphics' ? [1, 2] : [undefined]) {
          const name = `${key}-${opt}-${display}${zoom === undefined ? '' : `-z${zoom}`}`;
          if (only.length > 0 && !only.some((o) => name.startsWith(o))) continue;
          const t0 = Date.now();
          const r = await sc.shot({ site: s.site, display, flags, mapZoom: zoom, centre: s.centre });
          writeFileSync(`${outDir}/${name}.png`, png(r.picture));
          list.push({ name, site: s.site, option: opt, display, zoom, flags, ...r.info });
          console.log(`${name}: ${JSON.stringify(r.info)} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        }
      }
    }
  }
} finally {
  await server.close();
}
writeFileSync(`${outDir}/list${only.length > 0 ? '-part' : ''}.json`, JSON.stringify(list, null, 1));
