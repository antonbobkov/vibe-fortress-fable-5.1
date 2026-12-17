// Mock-up helper (not for master): play pt16-spring26 on to mid-autumn (noon) and the first day of
// winter (noon), and save each. `node play-on.mjs` (about three minutes).
import { server } from './vite.mjs';
const s = await server([]);
try {
  const m = await s.ssrLoadModule('/test/mockups/t-look-1/probe.ts');
  console.log(await m.playOn('test/mockups/t-look-1/pt16-spring26.deepholm', [
    { ticks: 49729, out: 'test/mockups/t-look-1/pt16-autumn.deepholm' },
    { ticks: 71329, out: 'test/mockups/t-look-1/pt16-winter.deepholm' },
  ]));
} finally { await s.close(); }
