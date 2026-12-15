// Probe (not for master): the crowd counts at the wagon, hour by hour from a start.
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';
const [save, from, every, n] = process.argv.slice(2).map((v, i) => (i === 0 ? v : Number(v)));
const s = await server(plugins);
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-pt12-look/screens.ts');
  const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
  const counts = [];
  const r = await sc.screen({ save, steps: from, centre: { x: 48, y: 47, z: 31 }, mapZoom: 2, flags: { counts } });
  const g = r.game;
  for (let k = 0; k < n; k += 1) {
    counts.length = 0;
    g.host.step(every);
    g.centerOn(48, 47, 31);
    shot.renderSettled(g);
    const cal = g.host.readers.calendar;
    console.log(`tick ${cal.tick} day ${Math.floor(cal.tick / 1200) + 1} h${cal.hour}: ${[...new Set(counts)].join(' | ')}`);
  }
} finally { await s.close(); }
