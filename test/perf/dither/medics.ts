/** NOT FOR MASTER: node med.mjs <save> <from> <ticks> <dwarf>: which treatments wait while a drilling soldier flips on and off duty. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', from = '0', n = '6', whoArg = '0'] = process.argv.slice(2); const who = Number(whoArg);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const m = g.world.map;
const T = ['stop_bleeding', 'set_bone', 'suture', 'clean_wound', 'dress_burn', 'wash_patient', 'diagnose', 'give_crutch'];
for (let k = 0; k < Number(from) + Number(n); k += 1) {
  g.step(1); if (k < Number(from)) continue;
  const jobs = g.world.services.jobs as any; const r = g.world.readers.of<any>('11');
  const p = e.get(who, C.Position) as any; const s = e.get(who, C.Soldier) as any; const b = e.get(who, C.Brain) as any;
  const squad = e.with(C.Squad).map((id) => e.get(id, C.Squad) as any).find((q) => q.members.includes(who));
  console.log(k, 'at', p?.x, p?.y, p?.z, b?.behavior, b?.activity, 'onDuty', s?.onDuty, 'squad', squad?.mode, 'orders', squad?.orders.length, 'call', g.world.readers.of<any>('16').insideCall(who), 'hasWork', r.hasWork(who));
  for (const pat of e.with(C.Patient)) for (const t of T) { const j = r.byKey(`${t}:${pat}`); if (j) console.log('   ', t, pat, j.state, j.blockedReason ?? '', 'worker', j.workerId, 'data', JSON.stringify(j.data), 'who may', (jobs as any).mayTake ? '' : ''); }
}
