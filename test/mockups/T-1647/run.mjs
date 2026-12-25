// `node test/mockups/T-1647/run.mjs <outDir> [<scene> ...]` (great-work, not for master): the pictures of the
// named scenes of scenes.ts as PNGs. The saves are play-test saves kept in the main checkout's out/ (SAVES=).
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const [outDir, ...names] = process.argv.slice(2);
globalThis.__SAVES = process.env.SAVES ?? `${process.cwd()}/../../../out`;
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
let bad = 0;
try {
  const mock = await server.ssrLoadModule('/test/mockups/T-1647/mock.ts');
  const { SCENES } = await server.ssrLoadModule('/test/mockups/T-1647/scenes.ts');
  mkdirSync(outDir, { recursive: true });
  for (const n of names.length > 0 ? names : Object.keys(SCENES)) {
    try {
      mock.reset();
      let k = 0;
      await SCENES[n]((name, picture) => { k += 1; writeFileSync(`${outDir}/${n}-${name}.png`, mock.png(picture, (d) => deflateSync(d, { level: 6 }))); });
      console.log(n, k);
    } catch (e) { bad = 1; console.error(n, e); }
  }
} finally { await server.close(); }
process.exit(bad);
