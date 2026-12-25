// what an old hall's dwarves do with a day, and what they can (not for master)
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
const saves = await server.ssrLoadModule('/src/app/game-save.ts');
const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
const { C } = await server.ssrLoadModule('/src/core/components.ts');
const reg = contentRegistry();
const DAYS = Number(process.env.DAYS ?? 3);
for (const f of process.argv.slice(2)) {
  const loaded = await saves.loadGame(new Uint8Array(readFileSync(f)), { registry: reg });
  const game = loaded.game; const w = game.world, e = w.entities;
  console.log('==', f.split('/').pop(), Object.getOwnPropertyNames(Object.getPrototypeOf(game)).join(' ').slice(0, 300));
  const dwarf = reg.table('creatures').index('dwarf');
  const D = () => e.with(C.Creature, C.Position).filter((id) => e.get(id, C.Creature).species === dwarf && e.get(id, C.Creature).faction === 'fortress');
  const best = {}; const skills = reg.table('skills');
  for (const id of D()) { const s = e.get(id, C.Skills)?.level ?? {};  for (const k of Object.keys(s)) if (s[k] > 0) (best[skills.idOf(Number(k))] ??= []).push(s[k]); }
  console.log(Object.entries(best).map(([k, v]) => `${k}: ${v.sort((a, b) => b - a).slice(0, 8).join(',')}`).join(' | '));
  const n = {}; let all = 0; const idleAt = []; 
  for (let t = 0; t < DAYS * 1200; t++) { (game.step ?? game.tick).call(game); if (t % 10 === 0) { let idle = 0; for (const id of D()) { const b = e.get(id, C.DwarfBrain ?? C.Brain)?.behavior ?? '?'; n[b] = (n[b] ?? 0) + 1; all++; if (b === 'idle') idle++; } idleAt.push(idle); } }
  console.log(Object.entries(n).map(([k, v]) => `${k} ${(100 * v / all).toFixed(1)}%`).join(', '), 'dwarves', D().length, 'mean idle', (idleAt.reduce((a, b) => a + b, 0) / idleAt.length).toFixed(1), 'min', Math.min(...idleAt), 'max', Math.max(...idleAt));
}
await server.close();
