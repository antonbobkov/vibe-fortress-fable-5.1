import { server } from './vite.mjs';
const s = await server([]);
try {
  const m = await s.ssrLoadModule('/test/mockups/t-1233-look/probe.ts');
  for (const f of process.argv.slice(2)) console.log(f + '\n' + await m.probe(f));
} finally { await s.close(); }
