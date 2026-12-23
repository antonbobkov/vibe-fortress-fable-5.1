// `node test/mockups/T-1481/run.mjs <outDir> <scene> [<scene> ...]` (T-1481, not for master): the pictures of
// the named scenes of scenes.ts as PNGs. The two saves are play-test saves kept in the main checkout's out/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const [outDir, ...names] = process.argv.slice(2);
const OUT = process.env.SAVES ?? '../../../out';
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
let bad = 0;
try {
  const mock = await server.ssrLoadModule('/test/mockups/T-1481/mock.ts');
  const { SCENES } = await server.ssrLoadModule('/test/mockups/T-1481/scenes.ts');
  await server.ssrLoadModule('/test/mockups/T-1481/panels.ts');
  mock.start(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')));
  const saves = {
    taiga: () => new Uint8Array(readFileSync(`${OUT}/t-playtest-30-shots/saves/peril-au2-y1-before-gloam.deepholm`)),
    forest: () => new Uint8Array(readFileSync(`${OUT}/t-playtest-29-shots/saves/default-au10-y2.deepholm`)),
  };
  mkdirSync(outDir, { recursive: true });
  const deflate = (d) => deflateSync(d, { level: 6 });
  for (const n of names.length > 0 ? names : Object.keys(SCENES)) {
    try {
      mock.reset();
      let k = 0;
      await SCENES[n](saves, (name, picture) => { k += 1; writeFileSync(`${outDir}/${n}-${name}.png`, mock.png(picture, deflate)); });
      console.log(n, k);
    } catch (e) { bad = 1; console.error(n, e); }
  }
} finally { await server.close(); }
process.exit(bad);
