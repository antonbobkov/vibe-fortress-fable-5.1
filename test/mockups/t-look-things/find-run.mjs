// `node test/mockups/t-look-things/find-run.mjs <save>` (not for master)
import { server } from './vite.mjs';
const s = await server([]);
try {
  const m = await s.ssrLoadModule('/test/mockups/t-look-things/find.ts');
  console.log(await m.find(process.argv[2]));
} finally { await s.close(); }
