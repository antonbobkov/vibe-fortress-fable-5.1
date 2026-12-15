// Quick still (not for master): node try.mjs <save> <steps> <x,y,z|-> <mapZoom> <out.png> [keys...] [--flags=json]
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { server } from './vite.mjs';
const [save, steps, c, zoom, out, ...rest] = process.argv.slice(2);
const flags = JSON.parse((rest.find((a) => a.startsWith('--flags=')) ?? '--flags={}').slice(8));
const keys = rest.filter((a) => !a.startsWith('--'));
const clicks = (rest.find((a) => a.startsWith('--click=')) ?? '').slice(8).split(';').filter(Boolean).map((p) => (([x, y]) => ({ x, y }))(p.split(',').map(Number)));
const uiZoom = rest.find((a) => a.startsWith('--ui=')) ? Number(rest.find((a) => a.startsWith('--ui=')).slice(5)) : undefined;
const s = await server((await import('./patches.mjs')).plugins);
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-pt12-look/screens.ts');
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const centre = c === '-' ? undefined : (([x, y, z]) => ({ x, y, z }))(c.split(',').map(Number));
  const r = await sc.screen({ save, steps: Number(steps), centre, mapZoom: Number(zoom), keys, flags, clicks, uiZoom });
  writeFileSync(out, shot.encodePng(r.picture, (d) => deflateSync(d, { level: 6 })));
  console.log(out, `day ${r.day} hour ${r.hour}`);
} finally { await s.close(); }
