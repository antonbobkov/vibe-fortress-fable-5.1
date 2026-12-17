import { server } from './vite.mjs';
const s = await server([]);
try {
  const m = await s.ssrLoadModule('/test/mockups/t-look-3/edge-probe.ts');
  console.log(await m.edge('test/mockups/t-look-3/pt16-spring26.deepholm'));
} finally { await s.close(); }
process.exit(0);
