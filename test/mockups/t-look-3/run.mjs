// `node test/mockups/t-look-3/run.mjs <outDir> <scene-prefix...>` (not for master): pictures drawn by
// the game at 1920 x 1080 in graphics mode with the options' switches (OPTIONS=now,A,B…).
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';

const outDir = process.argv[2] ?? 'out/t-look-3-shots/mock';
const only = process.argv.slice(3);
mkdirSync(outDir, { recursive: true });
const s = await server(plugins);
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-look-3/screens.ts');
  const def = await s.ssrLoadModule('/test/mockups/t-look-3/scenes.ts');
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const png = (p) => shot.encodePng(p, (d) => deflateSync(d, { level: 6 }));
  const opts = process.env.OPTIONS?.split(',') ?? null;
  for (const [name, scene] of Object.entries(def.SCENES)) {
    if (only.length > 0 && !only.some((o) => name.startsWith(o))) continue;
    for (const [option, flags] of Object.entries(def.OPTIONS[name.split('-')[0]] ?? { now: {} })) {
      if (opts !== null && !opts.includes(option)) continue;
      const t0 = Date.now();
      const r = await sc.screen({ ...scene, flags });
      const file = `${name}-${option}.png`;
      writeFileSync(`${outDir}/${file}`, png(r.picture));
      const cal = r.game.host.readers.calendar;
      console.log(`${file}: ${cal.seasonName} h${cal.hour} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
  }
} finally {
  await s.close();
}
process.exit(0);
