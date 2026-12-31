/** NOT FOR MASTER: node item.mjs <save> <from> <ticks> <item id>: where a thing goes, and by which jobs. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', from = '0', n = '30', whoArg = '0'] = process.argv.slice(2); const it = Number(whoArg);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const m = g.world.map;
const xyz = (t: number): string => (t < 0 ? '-' : `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`);
const s13 = g.world.scheduler.byId('13') as any; const store = s13.store ?? s13.core?.store ?? s13.stockpiles; const r13 = g.world.readers.of<any>('13'); const r14 = g.world.readers.of<any>('14');
console.log(Object.keys(s13).join(' '));
for (const h of r14.zonesOfType('hospital')) { const z = r14.zone(h); console.log('hospital', h, JSON.stringify(z.settings), 'tiles', z.tiles.length, xyz(z.tiles[0]), 'holds', store ? JSON.stringify(store.containersIn(h, 'chest').map((c: number) => [c, xyz(s13.core.tileOf(c)), s13.core.container(c)?.contents.length])) : '?'); }
let last = '';
for (let k = 0; k < Number(from) + Number(n); k += 1) {
  g.step(1); if (k < Number(from)) continue;
  const i = e.get(it, C.Item) as any; if (i === undefined) { console.log(k, 'gone'); break; }
  const t = r13.tileOf(it); const j = (g.world.services.jobs as any).byKey(`haul:${it}`);
  const line = `at ${xyz(t)} pile ${store?.stockpileAt(t)} in ${i.containerId} by ${i.carriedBy} flags ${i.flags} reserved ${i.reservedBy} owner ${i.owner ?? 0} | ${j ? `${j.id} ${j.state} ${JSON.stringify(j.data)} ${j.workerId}` : ''}`;
  if (line !== last) console.log(k, line); last = line;
}
