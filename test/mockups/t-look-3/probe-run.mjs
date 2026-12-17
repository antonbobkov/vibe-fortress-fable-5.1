import { server } from './vite.mjs';
const s = await server([]);
try {
  const m = await s.ssrLoadModule('/test/mockups/t-look-3/probe3.ts');
  console.log(JSON.stringify(await m.magma()));
} finally { await s.close(); }
process.exit(0);
