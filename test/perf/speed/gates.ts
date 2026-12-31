import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', n = '600'] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game;
g.world.applyCommand({ type: 'SetAlert', level: 'calm' } as never);
for (const id of g.world.entities.with(C.Building)) g.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'lock_on_alert' } as never);
g.step(100);
g.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
const store = (g.world.scheduler.byId('14') as any);
const p = g.world.readers.pathing as any;
let revs = 0, last = p.connectivityRevision(); const locked: number[] = []; let changedPerTen = 0, any = false;
for (let k = 0; k < Number(n); k++) { g.step(1); const r = p.connectivityRevision(); if (r !== last) { revs++; any = true; last = r; } if (k % 10 === 9) { if (any) changedPerTen++; any = false; }
 if (k % 50 === 0) locked.push(g.world.entities.with(C.Building).filter((id) => { const b = g.world.entities.get(id, C.Building) as any; return b.mode === 'lock_on_alert' && b.settings.alertLocked !== true; }).length); }
console.log(path, 'ticks with a new revision', revs, 'of', n, '; tens with one', changedPerTen, 'open doors each hour', locked.join(' '));
