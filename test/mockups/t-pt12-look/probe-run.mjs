import { server } from './vite.mjs';
const s = await server();
try {
  const p = await s.ssrLoadModule('/test/mockups/t-pt12-look/probe.ts');
  console.log(await p.probe(process.argv[2], Number(process.argv[3])));
} finally { await s.close(); }
