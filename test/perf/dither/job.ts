/** NOT FOR MASTER: node job.mjs <save> <mode> <from> <ticks> <jobType>: every change of the state of the jobs of one type. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', mode = 'plain', from = '0', ticks = '100', type = ''] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game; const send = (c: object): any => g.world.applyCommand(c as never); const b = g.world.services.jobs as any; const m = g.world.map; const xyz = (t: number): string => (t < 0 ? '-' : `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`);
const e = g.world.entities;
/** Mode `shut`: every third door locked, the ground of every fifth door forbidden, every fourth loose thing forbidden, every squad on duty. */
let shut = 0;
const shutUp = (): void => {
  const b = g.world.readers.of<any>('14'); const table = g.registry.table<any>('buildings');
  const doors = e.with(C.Building).filter((id) => { const row = table.byIndex((e.get(id, C.Building) as any).type); return /door/.test(String(row?.id)) && b.mechanismState(id) !== undefined; });
  doors.forEach((id, n) => {
    if (n % 3 === 0 && send({ type: 'SetDoorMode', buildingId: id, mode: 'locked' }).ok) shut += 1;
    if (n % 5 === 1) { if (send({ type: 'SetTraffic', tiles: (e.get(id, C.Building) as any).footprint, mode: 'forbidden' }).ok) shut += 1; }
  });
  e.with(C.Item).filter((id) => { const it = e.get(id, C.Item) as any; return it.carriedBy === 0 && it.containerId === 0; }).forEach((id, n) => { if (n % 4 === 0 && send({ type: 'ForbidItem', itemId: id, on: true }).ok) shut += 1; });
  for (const id of e.with(C.Squad)) if (send({ type: 'SetSquadMode', squadId: id, mode: 'active' }).ok) shut += 1;
};
const last = new Map<number, string>();
for (let k = 0; k < Number(from) + Number(ticks); k += 1) {
  if (mode === 'shut' && k === 10) shutUp();
  if (mode === 'hearth' && k === 100) send({ type: 'SetAlert', level: 'hearth' }); if (mode === 'hearth' && k === 1300) send({ type: 'SetAlert', level: 'calm' });
  g.step(1); if (k < Number(from)) continue; const now = new Set<number>();
  for (const id of b.ids as number[]) { const j = b.jobs.get(id); if (b.typeId(j) !== type) continue; now.add(id); const s = `${j.key} ${j.state} ${j.blockedReason ?? ''} turns ${j.data.turns ?? 0} hits ${j.data.threatHits ?? 0} foe ${j.data.threatHostile ?? 0} retry ${j.retryTick ? j.retryTick - g.world.calendar.tick : 0} p${j.priority}`.replace(/retry -?\d+/, (x) => (last.get(id)?.split(' retry')[0] === '' ? x : x)); const key = s.replace(/ retry -?\d+/, ''); if (last.get(id) !== key) { console.log(k, id, xyz(b.anchorTile(j)), 'worker', j.workerId, s); last.set(id, key); } }
  for (const id of last.keys()) if (!now.has(id)) { console.log(k, id, 'gone'); last.delete(id); }
}
