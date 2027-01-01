/** NOT FOR MASTER: the two sides and what stands between them: node gate.mjs saves... */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
for (const f of process.argv.slice(2)) {
  const g = (await loadGame(readFileSync(f))).game; const m = g.world.map; const graph = (g.movement as any).pathing.graph; const e = g.world.entities;
  const xyz = (t: number): string => `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`;
  const flood = (from: number, mv: object): Set<number> => { const s = new Set([from]); for (const t of s) graph.forEachEdge(t, 'walker', (to: number) => { s.add(to); }, mv); return s; };
  const us = { faction: 'fortress', opensDoors: true };
  const a = flood(m.index(37, 18, 26), us); let out = -1; for (let i = m.tileCount - 1; i >= 0 && out < 0; i -= 1) if (m.hasFlag(i, 512 as never) && graph.passable(i, 'walker', us) && !a.has(i) && flood(i, us).size > 500) out = i;
  const all = flood(m.index(37, 18, 26), {});
  const row: string[] = [];
  const types = g.registry.table<{ id: string }>('buildings');
  if (out >= 0) { const b = flood(out, us);
    for (const id of e.with(C.Building)) { const c = e.get(id, C.Building) as any; for (const t of c.footprint ?? []) { const n = [...m.neighbors8(t)].filter((x) => x >= 0); if (n.some((x) => a.has(x)) && n.some((x) => b.has(x))) { const r = types.byIndex(c.type)?.id; row.push(`${r} ${xyz(t)} ${c.state} ${JSON.stringify(g.world.readers.of<any>('14').mechanismState?.(id) ?? c.mode ?? '')}`); } } }
    for (const t of [...b]) for (const n of m.neighbors8(t)) if (n >= 0 && !a.has(n) && !b.has(n) && [...m.neighbors8(n)].some((x) => a.has(x))) row.push(`kind ${m.kindAt(n)} ${xyz(n)}${graph.hooks.forbidden(n) ? ' forbidden' : ''}`);
  }
  const posts = e.with(C.Labors).filter((id) => { const p = e.get(id, C.Position); return p !== undefined && !a.has(m.index(p.x, p.y, p.z)); });
  console.log(f.slice(-13, -9), (g.world.fortress as any).alert, 'hall', a.size, 'labels', all.size, 'out joined by labels', out >= 0 && all.has(out), 'dwarves not in the hall', posts.length, [...new Set(row)].slice(0, 12).join(' ; '));
}
