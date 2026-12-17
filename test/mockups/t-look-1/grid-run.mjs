import { server } from './vite.mjs';
const s = await server([]);
try {
  const m = await s.ssrLoadModule('/test/mockups/t-look-1/probe.ts');
  console.log(await m.lightGrid('test/mockups/t-look-1/pt16-spring26.deepholm', 26, 18, 6, 36, 22));
} finally { await s.close(); }
