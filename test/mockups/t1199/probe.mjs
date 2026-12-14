// Probe: where the stones, sleepers and coal lie in a save (mock-up helper, not for master).
// node test/mockups/t1199/probe.mjs <save> [skip] [what: stones|sleep|coal]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
const root = process.cwd();
const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const saves = await server.ssrLoadModule('/src/app/game-save.ts');
  const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
  const { C } = await server.ssrLoadModule('/src/core/components.ts');
  const reg = contentRegistry();
  const { game } = await saves.loadGame(new Uint8Array(readFileSync(process.argv[2])), { registry: reg, now: () => 0 });
  const skip = Number(process.argv[3] ?? 0);
  if (skip > 0) game.step(skip);
  const what = process.argv[4] ?? 'stones';
  const m = game.map;
  const r = game.world.readers;
  console.log('map', m.w, m.h, m.d, 'wagon', JSON.stringify(game.arrival?.wagon), 'tick', game.tick, 'hour', r.calendar?.hour ?? r.time?.hour);
  const items = r.of('13');
  const rows = reg.table('items');
  const mats = reg.table('materials');
  const e = game.world.entities;
  if (what === 'stones' || what === 'coal') {
    const byZ = {};
    for (const id of e.with(C.Item)) {
      const it = e.get(id, C.Item);
      const row = rows.byIndex(it.type);
      if (row === undefined) continue;
      const want = what === 'stones' ? row.category === 'stone' || row.id.includes('stone') || row.id.includes('boulder') : row.id.includes('coal') || row.id.includes('charcoal');
      if (!want) continue;
      const t = items.tileOf(id);
      if (t < 0) continue;
      const u = m.unpack(t);
      const fm = m.materialAt(t);
      const below = u.z > 0 ? m.materialAt(m.index(u.x, u.y, u.z - 1)) : -1;
      const key = `${u.z}`;
      (byZ[key] ??= []).push(`${u.x},${u.y} ${row.id}/${mats.idOf(it.material)} floor ${mats.idOf(fm)}|${mats.idOf(below)} sp${items.stockpileAt(t)}`);
    }
    for (const [z, v] of Object.entries(byZ)) console.log('z', z, v.length, '\n  ' + v.slice(0, 40).join('\n  '));
  } else if (what === 'at') {
    const [z, x0, x1, y0, y1] = process.argv[5].split(',').map(Number);
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
      const t = m.index(x, y, z);
      const here = items.at(t).map((id) => { const it = e.get(id, C.Item); return `${rows.byIndex(it.type)?.id}/${mats.idOf(it.material)}`; });
      if (here.length > 0) console.log(`${x},${y},${z} sp${items.stockpileAt(t)} floor ${mats.idOf(m.materialAt(t))}: ${here.slice(0, 4).join(' ')}${here.length > 4 ? ` +${here.length - 4}` : ''}`);
    }
  } else if (what === 'sp') {
    const box = {};
    for (let z = 0; z < m.d; z += 1) for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) {
      const t = m.index(x, y, z);
      const s = items.stockpileAt(t);
      if (s === 0) continue;
      const b = (box[s] ??= { z, x0: x, x1: x, y0: y, y1: y, n: 0, items: 0 });
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.n += 1;
      b.items += items.at(t).length;
    }
    for (const [s, b] of Object.entries(box)) console.log(s, JSON.stringify(b));
  } else {
    for (const id of e.with(C.Creature, C.Position)) {
      const c = e.get(id, C.Creature);
      const p = e.get(id, C.Position);
      console.log(id, c.name, JSON.stringify(p), 'asleep', c.asleep ?? '?', c.unconscious ?? '');
    }
  }
} finally { await server.close(); }
