/** NOT FOR MASTER: node trace.mjs <save> <mode> <from> <ticks> <who> : one creature, tick by tick. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', mode = 'plain', from = '0', n = '30', whoArg = '0'] = process.argv.slice(2); const who = Number(whoArg);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const m = g.world.map;
const xyz = (t: number): string => (t < 0 ? '-' : `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`);
const send = (c: object): any => g.world.applyCommand(c as never);
const abouts = g.world.readers.has('18') ? g.world.readers.of<any>('18') : null; const c16 = g.world.readers.of<any>('16'); const B = g.world.services.jobs as any;
for (let k = 0; k < Number(from) + Number(n); k += 1) {
  if (mode !== 'plain' && k === 100) send({ type: 'SetAlert', level: 'hearth' });
  if ((mode === 'hearth' && k === 1300) || (mode === 'keep' && k === 700)) send({ type: 'SetAlert', level: 'calm' });
  if (mode === 'keep' && k % 50 === 10) for (const c of [1, 2, 3]) if (abouts?.aboutInCavern?.(c).length > 0 && !abouts.keptOutOf().includes(c)) send({ type: 'KeepOutOfCavern', cavern: c, on: true });
  g.step(1); if (k < Number(from)) continue;
  const b = e.get(who, C.Brain) as any; const p = e.get(who, C.Position) as any; const nd = e.get(who, C.Needs) as any; const w = e.get(who, C.Worker) as any; const s = e.get(who, C.Soldier) as any; const h = e.get(who, C.Hostile) as any;
  const plan = (g.world.scheduler.byId('10') as any).activities.plans.get(who); const j = w?.jobId ? B.jobs.get(w.jobId) : undefined;
  console.log(k, p ? `${p.x},${p.y},${p.z}` : '-', b ? `${b.behavior}:${b.activity} to ${xyz(b.targetTile)} until ${b.behaviorUntil - g.world.calendar.tick}` : '', plan ? `plan ${plan.need}/${plan.phase} ${xyz(plan.target)}` : '', nd ? `h${nd.hunger | 0} t${nd.thirst | 0} r${nd.rest | 0} s${nd.social | 0} c${nd.comfort | 0} j${nd.joy | 0}` : '', j ? `job ${B.typeId(j)} ${j.state} ${xyz(B.anchorTile(j))}` : '', s ? `duty ${s.onDuty} target ${s.targetId}` : '', h ? `${h.role} ${h.behaviorState} party ${h.partyId}` : '',
    b ? `inside ${b.inside ?? '-'} call ${c16.insideCall?.(who)} raid ${b.raid ?? '-'} alert ${c16.alert()} work ${B.hasWork(who)}` : '', `walks ${xyz(g.movement.walkTarget(who))}`);
}
