(globalThis as any).DOOR_ARM = process.env.DOOR_ARM;
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
const [path = '', cmds = '', n = '3000', every = '100'] = process.argv.slice(2);
const { game: g } = await loadGame(readFileSync(path)); const w = g.world; const e = w.entities as any; const map = w.map as any;
const nm = (id: number) => `${e.get(id, C.Creature)?.name || '#' + id}`;
const pos = (id: number) => { const p = e.get(id, C.Position); return p ? `(${p.x},${p.y},z${p.z})${map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor) ? 'o' : 'i'}` : '-'; };
const folk = e.with(C.Labors).filter((id: number) => e.get(id, C.Creature)?.faction === 'fortress'); const names = new Map(folk.map((id: number) => [id, nm(id)])); const last = new Map<number, string>();
const store = Object.values(w.scheduler.byId('14') as any).find((v: any) => typeof v?.alertLayers === 'function') as any;
const jobs = w.services.jobs as any;
let k = 0;
const log = (s: string) => console.log(String(k).padStart(5), s);
w.onEvents((ev: any) => { for (const x of ev) {
  if (x.type === 'CreatureDied' && names.has(x.id)) log(`DIED ${names.get(x.id)} ${x.cause} ${last.get(x.id)}`);
  else if (['AmbushSprung', 'AlertChanged', 'RaidEnded', 'FortressShutOut', 'NoDressing', 'NoMedic', 'PatientAdmitted', 'TreatmentDone', 'AlertDoorGaveUp', 'CarryInBegan','CarryInStopped'].includes(x.type) || (x.type === 'CreatureUnconscious' && names.has(x.id))) log(`${x.type} ${JSON.stringify({ ...x, type: undefined })} ${nm(x.id ?? x.patientId ?? 0)}`);
  else if (x.type === 'BuildingStateChanged' && ['door', 'hatch'].some((t) => w.readers.of<any>('14').byTag(t).includes(x.id))) log(`door ${x.id} ${x.state}`);
} });
for (const id of store.all()) { const b = store.get(id); if (b.mode === 'lock_on_alert' || b.mode === 'locked') { const p = map.unpack(b.origin); console.log('DOOR', id, b.mode, b.state, `(${p.x},${p.y},z${p.z})`, JSON.stringify(b.settings)); } }
const squads = () => e.with(C.Squad).map((s: number) => [s, e.get(s, C.Squad)]);
console.log('alert', w.fortress.alert, 'folk', folk.length, 'squads', JSON.stringify(squads().map(([s, q]: any) => [s, q.name, q.mode, q.stance, q.members.map(nm), q.orders])));
const sched = cmds.split(';').filter(Boolean).map((c) => { const i = c.indexOf(':'); return { at: Number(c.slice(0, i)), cmd: JSON.parse(c.slice(i + 1)) }; });
const state = (id: number) => { const b = e.get(id, C.Body); const br = e.get(id, C.Brain); const bl = b.parts.flatMap((p: any) => p.wounds).filter((x: any) => x.bleed > 0 && !x.bandaged); const j = jobs.byKey?.(`stop_bleeding:${id}`); const c = jobs.byKey?.(`carry_patient:${id}`); return `${nm(id)} ${pos(id)} ${br?.behavior}:${br?.activity} blood ${b.blood}/${b.maxBlood ?? '?'} ${b.conscious ? 'up' : 'DOWN'} bleeds ${bl.map((x: any) => x.bleed + x.severity[0]).join('+')} bind ${j ? j.state + '/' + (j.blockedReason ?? '') + '/' + nm(j.workerId) : '-'} carry ${c ? c.state + '/' + (c.blockedReason ?? '') + '/' + nm(c.workerId) : '-'}${e.get(id, C.Soldier)?.onDuty ? ' duty' : ''}`; };
for (; k < Number(n); k += 1) {
  for (const c of sched) if (c.at === k) log(`CMD ${JSON.stringify(c.cmd)} ${JSON.stringify(w.applyCommand(c.cmd))}`);
  for (const id of folk) if (e.alive(id)) last.set(id, pos(id));
  if (k % Number(every) === 0) {
    const hurt = folk.filter((id: number) => e.alive(id) && e.has(id, C.Patient));
    const foes = e.with(C.Hostile).filter((h: number) => e.alive(h) && e.get(h, C.Hostile).partyId !== 0 && e.has(h, C.Position));
    log(`-- foes ${foes.filter((f: number) => e.get(f, C.Body)?.conscious !== false).map((f: number) => pos(f) + (e.get(f, C.Hostile).stealthed ? 's' : '') + (e.get(f, C.Hostile).nerveLost ? 'f' : '')).join(' ')}; out ${folk.filter((id: number) => e.alive(id) && pos(id).endsWith('o')).map((id: number) => nm(id) + pos(id)).join(' ')}`);
    for (const id of hurt) log(`   ${state(id)}`);
  }
  if (process.env.WHO && k % 10 === 0) for (const id of store.all()) { const b = store.get(id); if (b.mode !== 'lock_on_alert' || b.settings.alertLocked) continue; const f = store.foesNearDoor(id, new Set(), 10); log(`W ${id} waits ${store.outsideDoor(b, true).map((i: number) => nm(i) + pos(i) + (e.get(i, C.Body)?.conscious ? '' : 'X')).join(' ')} foes ${f ? f.steps + 'x' + f.foes : '-'}`); }
  if (process.env.EYE && k % Number(process.env.EYEK ?? 10) === 0) for (const id of folk) if (process.env.EYE.split(',').some((n) => nm(id).startsWith(n))) { const j = jobs.byKey?.(`stop_bleeding:${id}`); const wk = e.get(id, C.Worker); const jj = wk?.jobId ? jobs.jobs.get(wk.jobId) : undefined; log(`E ${nm(id)} ${pos(id)} ${e.get(id, C.Brain)?.behavior} job ${jj ? jobs.typeId(jj) + '/' + jj.state + '>' + nm(jj.target.ref) + ' res ' + JSON.stringify(jj.inputs?.map((i: any) => i.reserved.map((r: number) => { const pp = e.get(r, C.Position); return pp ? pos(r) : 'held'; }))) : '-'} region ${w.readers.pathing.labelOf(map.index(e.get(id, C.Position).x, e.get(id, C.Position).y, e.get(id, C.Position).z), 'walker')}`); }
  if (process.env.CARRY) for (const s of e.with(C.Squad)) { const c = e.get(s, C.Squad).carryIn; if (c) { const b = c.bearerId; log(`CARRY ${nm(c.memberId)} ${pos(c.memberId)} ${e.get(c.memberId, C.Body).conscious ? 'up' : 'DOWN'} ${e.get(c.memberId, C.Brain).behavior} doors ${c.doors} over ${c.over} by ${b ? nm(b) + pos(b) + e.get(b, C.Brain).behavior + ' carrier ' + jobs.carrierOf(c.memberId) + ' ' + JSON.stringify(jobs.byKey('carry_patient:' + c.memberId)?.state) : '-'}`); } }
  g.step(1);
}
console.log('alive', folk.filter((id: number) => e.alive(id)).length);
