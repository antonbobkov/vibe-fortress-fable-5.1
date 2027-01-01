/** NOT FOR MASTER: where the labels go on and a fortress walker does not: node edge.mjs <save> <x,y,z>. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const g = (await loadGame(readFileSync(process.argv[2] as string))).game;
const m = g.world.map; const graph = (g.movement as any).pathing.graph; const e = g.world.entities;
const xyz = (t: number): string => `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`;
const [x, y, z] = (process.argv[3] as string).split(',').map(Number);
const mover = { faction: 'fortress', opensDoors: true };
const flood = (from: number, mv: object): Set<number> => { const s = new Set([from]); for (const t of s) graph.forEachEdge(t, 'walker', (to: number) => { s.add(to); }, mv); return s; };
const from = m.index(x as number, y as number, z as number);
const ours = flood(from, mover); const free = flood(from, {});
console.log(`day ${g.tick / 1200 + 1} from ${xyz(from)}: a dwarf reaches ${ours.size}, the labels ${free.size}; zones`, [...(g.world.readers.of<any>('03').fuseZones?.() ?? [])].length);
const types = g.registry.table<{ id: string }>('buildings');
for (const t of ours) graph.forEachEdge(t, 'walker', (to: number) => {
  if (ours.has(to)) return;
  const b = e.with(C.Building).filter((id) => (e.get(id, C.Building) as any).footprint?.includes(to)).map((id) => { const c = e.get(id, C.Building) as any; return `${types.byIndex(c.type)?.id} ${JSON.stringify(c).slice(0, 300)} mech ${JSON.stringify(g.world.readers.of<any>('14').mechanismState?.(id))}`; });
  console.log(`${xyz(t)} -> ${xyz(to)} kind ${m.kindAt(to)} flags ${m.flagsAt(to)} passable none ${graph.passable(to, 'walker', {})} ours ${graph.passable(to, 'walker', mover)} building ${b.join(' | ')}`);
}, {});
