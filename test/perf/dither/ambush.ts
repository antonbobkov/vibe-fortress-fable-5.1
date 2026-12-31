/** NOT FOR MASTER: node ambush.mjs <save> <mode> <ticks> <out> <side> <seed>: ambushes forced on a save, one a day at most, with other rolls by the seed; who dies. Mode `alarm`: the Hearth alert from 30 ticks after each springs, for 1,000 ticks. */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
const [path = '', mode = 'plain', n = '3600', out = '', side = '', seedArg = '0'] = process.argv.slice(2); const seed = Number(seedArg);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const send = (c: object): any => g.world.applyCommand(c as never);
for (const s of ['16', '18']) { const r = g.world.rngFor(s) as any; for (let k = 0; k < seed; k += 1) r.nextU32(); }
const start = e.with(C.Labors).filter((id) => (e.get(id, C.Creature) as any)?.faction === 'fortress'); const here = new Set(start);
const squads = new Set(e.with(C.Squad).flatMap((s) => (e.get(s, C.Squad) as any).members as number[]));
const threats = g.world.scheduler.byId('18') as any; const edges = ['n', 'e', 's', 'w'];
const dead: unknown[] = []; let sprung = 0; let since = -1; let sprungAt = -1;
g.world.onEvents((ev) => { for (const x of ev as any[]) {
  if (x.type === 'AmbushSprung') { sprung += 1; sprungAt = k; }
  if (x.type === 'CreatureDied' && here.has(x.id)) { const p = x.tile ?? -1; const kl = x.killerId ? (e.get(x.killerId, C.Creature) as any) : null; dead.push([k, x.cause, squads.has(x.id) ? 1 : 0, kl ? g.registry.table<any>('creatures').byIndex(kl.species).id : '', p, was.get(x.id) ?? '', calm.get(x.id) ?? '']); }
} });
const was = new Map<number, string>(); const calm = new Map<number, string>(); const out5: Record<string, number> = {}; const in5: Record<string, number> = {}; let k = 0;
const jobs = g.world.services.jobs as any;
for (; k < Number(n); k += 1) {
  if (k === 5 || k === 1805) threats.pendingArrivals.push({ kind: 'ambush', civ: 'gloam', size: Math.max(4, Math.min(9, Math.round(start.length / 8))), arrivalTick: g.world.calendar.tick + 1, edge: edges[(seed + (k > 5 ? 1 : 0)) % 4], warningEmitted: true, breakers: [] });
  if (mode === 'alarm' && sprungAt >= 0 && k === sprungAt + 30 && send({ type: 'SetAlert', level: 'hearth' }).ok) since = k;
  if (since >= 0 && k === since + 1000) { send({ type: 'SetAlert', level: 'calm' }); since = -1; }
  if (k % 5 === 0) for (const id of start) if (e.alive(id)) { const b = e.get(id, C.Brain) as any; was.set(id, `${b?.behavior}:${b?.activity}`);
    if (squads.has(id)) continue; const p = e.get(id, C.Position) as any; const w = e.get(id, C.Worker) as any; const j = w?.jobId ? jobs.jobs.get(w.jobId) : undefined;
    const what = b?.behavior === 'work' ? `work:${j ? jobs.typeId(j) : 'none'}` : b?.behavior === 'idle' ? 'idle' : `${b?.behavior}:${b?.activity}`; const open = p && g.world.map.hasFlag(g.world.map.index(p.x, p.y, p.z), TileFlag.Outdoor);
    if (b?.behavior !== 'flee' && b?.behavior !== 'patient') calm.set(id, `${what}@${open ? 'out' : 'in'}`);
    if (e.with(C.Hostile).some((h) => (e.get(h, C.Hostile) as any).partyId !== 0 && e.alive(h))) { const t = open ? out5 : in5; t[what] = (t[what] ?? 0) + 1; }
  }
  g.step(1);
}
appendFileSync(out, `${JSON.stringify({ side, save: basename(path, '.deepholm'), mode, seed, start: start.length, sprung, out5, in5, dead, lost: start.filter((id) => !e.alive(id)).length })}\n`);
