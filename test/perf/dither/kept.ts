/** NOT FOR MASTER: node kept.mjs <save> <from> <ticks>: open jobs that lie on ground that is kept out of. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
const [path = '', from = '0', n = '1'] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game; const m = g.world.map; const xyz = (t: number): string => (t < 0 ? '-' : `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`);
for (let k = 0; k < Number(from) + Number(n); k += 1) { g.step(1); if (k < Number(from) || k % 25 !== 0) continue; const b = g.world.services.jobs as any;
  for (const id of b.ids) { const j = b.jobs.get(id); if (j.state === 'open' && b.keptOut(j)) console.log(k, id, b.typeId(j), j.key, xyz(b.anchorTile(j)), 'made', g.world.calendar.tick - j.createdTick, JSON.stringify(j.data), 'caverns', JSON.stringify(g.world.readers.of<any>('18').keptOutOf()), 'reason', b.keptReason(j)); } }
