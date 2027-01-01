/** NOT FOR MASTER: the forbidden tiles of saves. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
for (const f of process.argv.slice(2)) {
  const g = (await loadGame(readFileSync(f))).game; const m = g.world.map; const core = (g.world.scheduler.byId('03') as any)?.core; const graph = (g.movement as any).pathing.graph;
  const t: string[] = []; for (let i = 0; i < m.tileCount; i += 1) if (graph.hooks.forbidden(i)) t.push(`${m.xOf(i)},${m.yOf(i)},${m.zOf(i)}:k${m.kindAt(i)}`);
  console.log(f.slice(-16), (g.world.fortress as any).alert, t.length, t.join(' '));
}
