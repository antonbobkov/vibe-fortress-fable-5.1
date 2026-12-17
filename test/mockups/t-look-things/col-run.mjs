import { server } from './vite.mjs';
const s = await server([]);
try { const m = await s.ssrLoadModule('/test/mockups/t-look-things/col.ts'); console.log(await m.col(process.argv[2], ...process.argv.slice(3).map(Number))); } finally { await s.close(); }
