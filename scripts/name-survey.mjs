// Throwaway: which raiders stand where in the saves named.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { createServer } from 'vite';
const server = await createServer({ configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
const saves = await server.ssrLoadModule('/src/app/game-save.ts');
const raid = await server.ssrLoadModule('/src/ui/raid-lines.ts');
const nm = await server.ssrLoadModule('/src/ui/creature-name.ts');
const { C } = await server.ssrLoadModule('/src/core/components.ts');
const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
const registry = contentRegistry();
for (const arg of process.argv.slice(2)) {
  const [f, ...st] = arg.split('@');
  const { game } = await saves.loadGame(new Uint8Array(readFileSync(f)), { registry });
  for (const n of [0, ...st.map(Number)]) {
    if (n > 0) game.step(n);
    const r = game.world.readers;
    const ids = raid.raidersShown(r);
    const by = {};
    for (const id of ids) { const p = r.entities.get(id, C.Position); (by['z' + p?.z] ??= {}); const k = nm.creatureNameOf(r, registry, id); ((by['z' + p?.z])[k] ??= []).push(`${p?.x},${p?.y}`); }
    if (process.env.BEASTS) for (const id of r.entities.with(C.Creature, C.Position)) { const k = nm.creatureNameOf(r, registry, id); const p = r.entities.get(id, C.Position); if (new RegExp(process.env.BEASTS).test(k)) console.log(`  beast ${k} ${p.x},${p.y},${p.z}`); }
    console.log(`== ${basename(f)} +${n} tick ${r.calendar.tick}: ${ids.length} raiders`);
    for (const [z, m] of Object.entries(by)) for (const [k, v] of Object.entries(m)) console.log(`  ${z} ${k} x${v.length}: ${v.join(' ')}`);
  }
}
await server.close();
