import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
const saves = await server.ssrLoadModule('/src/app/game-save.ts');
const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
const { C } = await server.ssrLoadModule('/src/core/components.ts');
const reg = contentRegistry();
const game = (await saves.loadGame(new Uint8Array(readFileSync(process.argv[2])), { registry: reg })).game;
const e = game.world.entities, map = game.map;
console.log(Object.keys(game), game.arrival?.wagon, map.w, map.h, map.d, 'tick', game.tick);
for (const id of e.with(C.Building)) { const b = e.get(id, C.Building); console.log('B', id, reg.table('buildings').idOf(b.type), JSON.stringify(map.unpack(b.origin)), b.footprint.length, b.state); }
for (const id of e.with(C.Creature, C.Position)) { const c = e.get(id, C.Creature), p = e.get(id, C.Position); if (c.faction !== 'wild') console.log('C', id, reg.table('creatures').idOf(c.species), c.name, c.faction, p.x, p.y, p.z); }
await server.close();
