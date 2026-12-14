// Probe (mock-up helper, not for master): how much mud lies in each save, on outdoor grass (wet
// grass, where the puddles show) and on other floors, by level, with the hour and a centre.
// node test/mockups/t1198/probe.mjs <save>... [--skip N] [--every N --steps K]
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const opt = (name, d) => { const k = args.indexOf(name); if (k < 0) return d; const v = Number(args[k + 1]); args.splice(k, 2); return v; };
const skip = opt('--skip', 0);
const every = opt('--every', 0);
const steps = opt('--steps', 1);
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const saves = await server.ssrLoadModule('/src/app/game-save.ts');
  const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
  const { hourOf } = await server.ssrLoadModule('/src/core/calendar.ts');
  const { TileFlag, TileKind } = await server.ssrLoadModule('/src/core/map3d.ts');
  const reg = contentRegistry();
  for (const file of args) {
    const { game } = await saves.loadGame(new Uint8Array(readFileSync(file)), { registry: reg, now: () => 0 });
    if (skip > 0) game.step(skip);
    for (let s = 0; s < Math.max(1, every > 0 ? steps : 1); s += 1) {
      if (s > 0) game.step(every);
      const m = game.map;
      const byZ = new Map();
      for (let i = 0; i < m.w * m.h * m.d; i += 1) {
        const f = m.flagsAt(i);
        if ((f & TileFlag.Mud) === 0 || m.kindAt(i) !== TileKind.Floor) continue;
        const z = Math.floor(i / (m.w * m.h));
        const r = i % (m.w * m.h);
        const b = byZ.get(z) ?? { wet: 0, other: 0, otherOut: 0, sx: 0, sy: 0, ox: [], };
        if ((f & TileFlag.Grass) !== 0 && (f & TileFlag.Outdoor) !== 0) { b.wet += 1; b.sx += r % m.w; b.sy += Math.floor(r / m.w); }
        else { b.other += 1; if ((f & TileFlag.Outdoor) !== 0) b.otherOut += 1; if (b.ox.length < 6) b.ox.push(`${r % m.w},${Math.floor(r / m.w)}`); }
        byZ.set(z, b);
      }
      const rows = [...byZ.entries()].map(([z, b]) => `z${z}: wet ${b.wet}${b.wet ? ` @${Math.round(b.sx / b.wet)},${Math.round(b.sy / b.wet)}` : ''} other ${b.other} (out ${b.otherOut}) ${b.ox.join(' ')}`);
      console.log(file.split('/').pop(), 'tick', game.tick, 'hour', hourOf(game.tick), 'map', m.w, m.h, m.d, '|', rows.join(' | ') || 'no mud');
    }
  }
} finally { await server.close(); }
