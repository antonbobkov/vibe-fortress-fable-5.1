// `node test/mockups/T-1518/list.mjs <save>`: what a save holds (T-1518, not for master).
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
const saves = await server.ssrLoadModule('/src/app/game-save.ts');
const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
const { C } = await server.ssrLoadModule('/src/core/components.ts');
const reg = contentRegistry();
for (const f of process.argv.slice(2)) {
  const game = (await saves.loadGame(new Uint8Array(readFileSync(f)), { registry: reg })).game;
  const w = game.world, e = w.entities, map = game.map;
  const cal = w.readers.calendar;
  console.log('\n==', f.split('/').pop(), map.w, map.h, map.d, 'tick', cal.tick, 'year', cal.year, 'items', e.with(C.Item).length);
  const cs = {}; for (const id of e.with(C.Creature, C.Position)) { const c = e.get(id, C.Creature); const k = `${reg.table('creatures').idOf(c.species)}/${c.faction}`; cs[k] = (cs[k] ?? 0) + 1; }
  console.log(JSON.stringify(cs));
  const bs = {}; for (const id of e.with(C.Building)) { const b = reg.table('buildings').idOf(e.get(id, C.Building).type); (bs[b] ??= []).push(id); }
  console.log(Object.entries(bs).map(([k, v]) => { const p = map.unpack(e.get(v[0], C.Building).origin); return `${k}x${v.length}@${p.x},${p.y},${p.z}`; }).join(' '));
  const b14 = w.readers.of('14'); const it = w.readers.of('13');
  const sp = new Map(); for (const id of e.with(C.Item, C.Position)) { const p = e.get(id, C.Position); const z = b14.zoneAt(map.index(p.x, p.y, p.z)); if (z) { const s = sp.get(z) ?? { n: 0, types: {}, p }; s.n++; const t = reg.table('items').idOf(e.get(id, C.Item).type); s.types[t] = (s.types[t] ?? 0) + 1; sp.set(z, s); } }
  for (const [z, s] of sp) console.log(' zone', z, b14.zone(z)?.type, b14.zone(z)?.tiles.length, 'items', s.n, 'at', s.p.x, s.p.y, s.p.z, Object.entries(s.types).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, n]) => k + n).join(' '));
  const wp = []; for (const id of e.with(C.Item)) { const i = e.get(id, C.Item); const t = reg.table('items').byIndex(i.type); if (/weapon|armor|shield|tool/.test(t.category)) wp.push(t.id + (i.carriedBy ? '*' : '')); }
  console.log(' gear', wp.join(' ').slice(0, 400));
  for (const p of w.readers.of('18').activeParties?.() ?? []) { const q = w.readers.of('18').party(p); console.log(' party', p, q.kind, q.state, q.members.length); }
}
await server.close();
