// node test/mockups/t-look-4/find-run.mjs (not for master)
import { server } from './vite.mjs';
const s = await server([]);
try { const m = await s.ssrLoadModule('/test/mockups/t-look-4/find.ts'); console.log(await m.find('test/mockups/t-look-4/pt16-spring26.deepholm', Number(process.argv[2] ?? 0))); } finally { await s.close(); }
