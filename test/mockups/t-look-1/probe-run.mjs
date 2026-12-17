import { server } from './vite.mjs';
const s = await server([]);
try {
  const m = await s.ssrLoadModule('/test/mockups/t-look-1/probe.ts');
  console.log(await m.probe(process.argv[2], Number(process.argv[3] ?? 0)));
} finally { await s.close(); }
