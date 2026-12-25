// `node test/mockups/great-work/hall.mjs <save>...`: what an old hall holds (not for master).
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
  console.log('\n==', f.split('/').pop(), map.w, map.h, map.d, 'tick', cal.tick, 'year', cal.year);
  const cs = {}; for (const id of e.with(C.Creature, C.Position)) { const c = e.get(id, C.Creature); const k = `${reg.table('creatures').idOf(c.species)}/${c.faction}`; cs[k] = (cs[k] ?? 0) + 1; }
  console.log(JSON.stringify(cs));
  const its = {}; for (const id of e.with(C.Item)) { const i = e.get(id, C.Item); const t = reg.table('items').byIndex(i.type); let m = ''; try { m = reg.table('materials').idOf(i.material); } catch {} const st = i.installed ? 'INST ' : (i.foreign || i.owner==='x') ? 'FOR ' : ''; const k = `${st}${t.id}:${m}`; its[k] = (its[k] ?? 0) + (i.count ?? i.stack ?? 1); }
  console.log(Object.entries(its).filter(([k]) => /block|stone|bar|gem|log|coal|statue|coffin|slab|cloth|drink|meal|ore|glass|gold|silver|tallow|candle/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 90).map(([k, n]) => `${k} ${n}`).join(', '));
  const bs = {}; for (const id of e.with(C.Building)) { const b = reg.table('buildings').idOf(e.get(id, C.Building).type); (bs[b] ??= []).push(id); }
  console.log(Object.entries(bs).map(([k, v]) => { const p = map.unpack(e.get(v[0], C.Building).origin); return `${k}x${v.length}@${p.x},${p.y},${p.z}`; }).join(' '));
  const b14 = w.readers.of('14');
  const zs = new Map(); for (let i = 0; i < map.w * map.h * map.d; i++) { const z = b14.zoneAt(i); if (z) { const p = map.unpack(i); const q = zs.get(z) ?? { x0: 999, y0: 999, x1: 0, y1: 0, z: p.z, n: 0 }; q.x0 = Math.min(q.x0, p.x); q.x1 = Math.max(q.x1, p.x); q.y0 = Math.min(q.y0, p.y); q.y1 = Math.max(q.y1, p.y); q.n++; zs.set(z, q); } }
  for (const [z, q] of zs) { const r = b14.room?.(z); console.log(' zone', z, b14.zone(z)?.type, q.n, `x${q.x0}-${q.x1} y${q.y0}-${q.y1} z${q.z}`, r ? `tier ${r.tier} score ${r.score}` : ''); }
  const sk = {}; const dwarf = reg.table('creatures').index('dwarf'); let n = 0;
  for (const id of e.with(C.Creature, C.Position)) { const c = e.get(id, C.Creature); if (c.species !== dwarf || c.faction !== 'fortress') continue; n++; const s = e.has(id, C.Skills) ? e.get(id, C.Skills) : null; if (!s) continue; if (n === 1) console.log('skillshape', JSON.stringify(s).slice(0, 300)); }
  try { console.log('renown', JSON.stringify(w.readers.of('18').renown?.())); } catch (x) { console.log(String(x)); }
  console.log('remembered', b14.remembered?.().length);
}
await server.close();
