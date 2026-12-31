/**
 * NOT FOR MASTER: errands begun and dropped: node probe.mjs <save> <mode plain|hearth|keep> <ticks> <out.jsonl> <side>
 * hearth: a day of the alarm from tick 100, then calm. keep: every cavern with a beast about is kept out of, with a half day of the alarm.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { Activities } from '@systems/dwarves/activities';
import { JobBoard } from '@systems/jobs/board';
const [path = '', mode = 'plain', ticksArg = '3600', out = '', side = ''] = process.argv.slice(2);
const map = new SourceMap(JSON.parse(readFileSync(`${process.argv[1]}.map`, 'utf8')));
const g = (await loadGame(readFileSync(path))).game;
const e = g.world.entities; const m = g.world.map;
const send = (c: object): { ok: boolean } => g.world.applyCommand(c as never) as { ok: boolean };
const QUICK = 10; const AGAIN = 300; // ticks: a quick drop, and how soon the same errand begun again is the same story
Error.stackTraceLimit = 14;
const names = new Map<string, string>();
const SKIP = /probe\.ts|board\.ts:.*(freeWorker|withContext|remove)|node:/;
/** Who asked for it: the three nearest callers in the source. */
function caller(): string {
  const o = {} as { stack: string }; Error.captureStackTrace(o, caller);
  const known = names.get(o.stack); if (known !== undefined) return known;
  const frames: string[] = [];
  for (const line of o.stack.split('\n').slice(1)) {
    const p = /at (?:new )?(\S+)?.*?:(\d+):(\d+)\)?$/.exec(line); if (p === null) continue;
    const at = map.findEntry(Number(p[2]) - 1, Number(p[3]) - 1) as { originalSource?: string; originalLine?: number };
    const s = `${basename(at.originalSource ?? '?')}:${(at.originalLine ?? -1) + 1} ${(p[1] ?? '').split('.').at(-1)}`;
    if (!SKIP.test(s)) frames.push(s);
  }
  const r = frames.slice(0, 3).join(' < '); names.set(o.stack, r); return r;
}
type Errand = { who: number; kind: string; key: string; from: number; to: number; t0: number; gain: number };
type Group = { kind: string; reason: string; drops: number; quick: number; repeats: number; ticks: number; who: Set<number>; eg: string[] };
const groups = new Map<string, Group>(); const count = new Map<string, number>();
const plus = (k: string, n = 1): void => { count.set(k, (count.get(k) ?? 0) + n); };
const tileOf = (id: number): number => { const p = e.get(id, C.Position); return p === undefined ? -1 : m.index(p.x, p.y, p.z); };
const xyz = (t: number): string => (t < 0 ? '-' : `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`);
let tick = g.world.calendar.tick; const start0 = tick;
/** The chains: by dwarf and errand, and by job whoever is at it. */
type Chain = { n: number; ticks: number; last: number; who: Set<number>; first: number; reasons: Map<string, number>; gain: number; kind: string; eg: string };
const chains = new Map<string, Chain>(); const closed: Chain[] = [];
const link = (key: string, x: Errand, reason: string): void => {
  let c = chains.get(key);
  if (c !== undefined && x.t0 - c.last > AGAIN) { closed.push(c); c = undefined; }
  if (c === undefined) chains.set(key, (c = { n: 0, ticks: 0, last: x.t0, who: new Set(), first: x.t0, reasons: new Map(), gain: 0, kind: x.kind, eg: `${x.who} ${xyz(x.from)} to ${xyz(x.to)} t${x.t0 - start0}` }));
  c.n += 1; c.ticks += tick - x.t0 + Math.min(QUICK, x.t0 - c.last); c.last = tick; c.who.add(x.who); c.gain += x.gain; c.reasons.set(reason, (c.reasons.get(reason) ?? 0) + 1);
};
const done = (key: string): void => { const c = chains.get(key); if (c !== undefined) { closed.push(c); chains.delete(key); } };
const drop = (x: Errand, reason: string): void => {
  const k = `${x.kind}|${reason}`; let r = groups.get(k);
  if (r === undefined) groups.set(k, (r = { kind: x.kind, reason, drops: 0, quick: 0, repeats: 0, ticks: 0, who: new Set(), eg: [] }));
  r.drops += 1; r.ticks += tick - x.t0; r.who.add(x.who); if (tick - x.t0 <= QUICK) r.quick += 1;
  if (r.eg.length < 3) r.eg.push(`${x.who} ${xyz(x.from)} to ${xyz(x.to)} t${x.t0 - start0}+${tick - x.t0}`);
  link(`${x.who}|${x.key}`, x, reason); if (x.kind.startsWith('job')) link(x.key, x, reason);
};
const need = new Map<number, Errand & { plan: object }>(); const job = new Map<number, Errand & { progress: number }>();
const A = Activities.prototype as any; const B = JobBoard.prototype as any;
const cancel = A.cancel;
A.cancel = function (ctx: any, id: number) {
  const p = this.plans.get(id); const x = need.get(id);
  if (p !== undefined) {
    const r = caller();
    if (x?.plan === p) { need.delete(id); drop(x, r); }
    else if (r.includes('leaveShelterForNeed')) plus('floor of the shelter looked at');
    else drop({ who: id, kind: `need:${p.need}`, key: `need:${p.need}`, from: tileOf(id), to: p.target, t0: tick, gain: 0 }, r);
  }
  return cancel.call(this, ctx, id);
};
const jobErrand = (b: any, id: number, j: any): Errand & { progress: number } => ({ who: id, kind: `job:${b.typeId(j)}`, key: `job:${j.key}`, from: tileOf(id), to: b.anchorTile(j), t0: tick, gain: 0, progress: j.progress });
const claim = B.claim;
let claiming = false;
B.claim = function (id: number, j: any) {
  const x = jobErrand(this, id, j); claiming = true; const r = claim.call(this, id, j); claiming = false;
  plus(`claim ${r}`); if (r) job.set(id, x); else drop(x, `not taken: ${j.blockedReason ?? j.state}`);
  return r;
};
/** Why one who is told there is work gets none: the tests that turn down the jobs of his labors that he walks to. */
const assignOne = B.assignOne; const refused = new Map<string, { n: number; who: Set<number>; eg: string }>();
B.assignOne = function (id: number) {
  const was = this.hasWork(id); const r = assignOne.call(this, id);
  if (r !== 0 || !was || !this.hasWork(id)) return r;
  const why = new Set<string>(); const t = this.workerTile(id);
  const tests: [string, (j: any) => boolean][] = [['keptOut', (j) => this.keptOut(j)], ['careCutOff', (j) => this.careCutOff(j, id)], ['digger', (j) => this.keptForDigger(j.id, id)], ['sheltered', (j) => this.shelteredFrom(j, id)],
    ['heldByParty', (j) => this.heldByParty(j, id)], ['nearFire', (j) => this.nearFire(j, id)], ['underFire', (j) => this.underFire(j, id)], ['standsUp', (j) => !this.standsUp(j, id)], ['toolElsewhere', (j) => this.toolHeldElsewhere(j, id, this.jobLabor(j))],
    ['otherWeapon', (j) => j.tool === 'ranged' && this.items.wieldsOtherWeapon?.(id) === true], ['noStand', (j) => !this.hasReachableStand(j, id)], ['leftToWhoFetches', (j) => this.leftToWhoFetches(j, id)]];
  for (const jid of this.ids) {
    const j = this.jobs.get(jid); if (j.state !== 'open' || this.jobLabor(j) === 0 || !this.meantFor(j, id)) continue;
    if (!this.standTiles(j).some((s: number) => this.readers.pathing.labelOf(s, 'walker') === this.readers.pathing.labelOf(t, 'walker'))) continue;
    const by = tests.find(([, f]) => f(j)); why.add(`${this.typeId(j)}:${by?.[0] ?? 'taken by none?'}`);
  }
  const k = [...why].map((x) => x.split(':')[1]).filter((x, n, a) => a.indexOf(x) === n).sort().join('+') || 'none seen';
  let e0 = refused.get(k); if (e0 === undefined) refused.set(k, (e0 = { n: 0, who: new Set(), eg: `${id} at ${xyz(t)} t${tick - start0}: ${[...why].slice(0, 6).join(' ')}` })); e0.n += 1; e0.who.add(id);
  return r;
};
const free = B.freeWorker;
B.freeWorker = function (j: any, d: boolean) {
  const id = j.workerId; const x = job.get(id);
  if (!claiming && id !== 0 && x !== undefined) { job.delete(id); x.gain = j.progress - x.progress; drop(x, caller()); }
  return free.call(this, j, d);
};
const block = B.block;
B.block = function (j: any, reason: string) { plus(`blocked ${reason}`); return block.call(this, j, reason); };
/** What is hauled again and again. */
const hauled = new Map<number, string[]>();
const finish = B.finish;
B.finish = function (j: any) {
  for (const [id, x] of job) if (x.key === `job:${j.key}`) { job.delete(id); done(`${id}|${x.key}`); done(x.key); }
  plus('jobs done');
  for (const input of j.inputs) for (const it of input.delivered) { const l = hauled.get(it) ?? []; l.push(`${this.typeId(j)}@${xyz(tileOf(it) >= 0 ? tileOf(it) : this.anchorTile(j))}`); hauled.set(it, l); }
  return finish.call(this, j);
};
/** The ends of walks that change to and fro. */
type Goals = { n: number; seen: Map<number, number>; last: number; from: number; since: number };
const goals = new Map<number, Goals>();
const mover = g.movement as any; const walkTo = mover.walkTo.bind(mover);
mover.walkTo = (id: number, t: number, ...rest: unknown[]) => {
  let s = goals.get(id); if (s === undefined) goals.set(id, (s = { n: 0, seen: new Map(), last: t, from: tileOf(id), since: tick }));
  if (s.last !== t) { s.n += 1; s.last = t; } s.seen.set(t, (s.seen.get(t) ?? 0) + 1);
  return walkTo(id, t, ...rest);
};
const label = (id: number): string => {
  const b = e.get(id, C.Brain); if (b !== undefined && e.has(id, C.Labors)) return `${b.behavior}:${b.activity}`;
  const h = e.get(id, C.Hostile); const row = g.registry.table<{ id: string }>('creatures').byIndex((e.get(id, C.Creature) as any)?.species ?? 0)?.id ?? '?';
  return h !== undefined ? `${h.partyId === 0 ? h.role : 'party'} ${row} ${h.behaviorState}` : `${e.has(id, C.Tame) ? 'tame' : 'wild'} ${row}`;
};
type Flip = { run: { l: string; n: number }[]; now: string; n: number; from: number; busy: boolean };
const flips = new Map<number, Flip>(); const loops = new Map<string, { runs: number; ticks: number; who: Set<number>; eg: string[] }>();
const add = (k: string, who: number, ticks: number, eg: string): void => { let r = loops.get(k); if (r === undefined) loops.set(k, (r = { runs: 0, ticks: 0, who: new Set(), eg: [] })); r.runs += 1; r.ticks += ticks; r.who.add(who); if (r.eg.length < 3) r.eg.push(eg); };
const closeRun = (id: number, f: Flip): void => {
  const kinds = [...new Set(f.run.map((r) => r.l))].sort();
  if (f.run.length >= 6 && kinds.length <= 4 && !f.busy) { const t = f.run.reduce((s, r) => s + r.n, 0); add(`flips: ${kinds.join(' / ')}`, id, t, `${id} at ${xyz(tileOf(id))} t${tick - start0 - t} x${f.run.length} in ${t}`); }
  f.run = []; f.busy = false;
};
/** Steps taken without getting anywhere: over each hundred ticks, twenty steps or more on five tiles or fewer. */
const paces = new Map<number, { steps: number; tiles: Set<number>; at: number }>();
const ends = new Set<number>();
const done0 = new Set(['MealEaten', 'DrankWater', 'DrankAlcohol', 'DrankFromPlant', 'Slept', 'Talked', 'Sat', 'HearthVisited', 'JobCompleted']);
const queue = g.world.events as any; const emit = queue.emit.bind(queue);
queue.emit = (ev: any) => { if (done0.has(ev.type)) ends.add(ev.id ?? ev.workerId); return emit(ev); };
const abouts = g.world.readers.has('18') ? g.world.readers.of<any>('18') : null;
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
let alarms = 0; let kept = 0; let dwarfTicks = 0; let failed = 0;
const was = (g.world.fortress as any).alert;
const began = performance.now();
for (let k = 0; k < Number(ticksArg); k += 1) {
  if (mode !== 'plain' && k === 100) { if (send({ type: 'SetAlert', level: 'hearth' }).ok) alarms += 1; }
  if ((mode === 'hearth' && k === 1300) || (mode === 'keep' && k === 700)) send({ type: 'SetAlert', level: 'calm' });
  if (mode === 'keep' && k % 50 === 10) for (const c of [1, 2, 3]) if (abouts?.aboutInCavern?.(c).length > 0 && !abouts.keptOutOf().includes(c) && send({ type: 'KeepOutOfCavern', cavern: c, on: true }).ok) kept += 1;
  if (mode === 'shut' && k === 10) shutUp();
  ends.clear();
  try { g.step(1); } catch (x) { failed += 1; console.log('THROWN', String(x)); break; }
  tick = g.world.calendar.tick;
  const plans = (g.world.scheduler.byId('10') as any).activities?.plans as Map<number, any> | undefined;
  for (const id of e.with(C.Position)) {
    if (!e.alive(id) || !e.has(id, C.Creature)) continue;
    const dwarf = e.has(id, C.Labors);
    if (dwarf) {
      dwarfTicks += 1;
      const p = plans?.get(id); const x = need.get(id);
      if (x !== undefined && x.plan !== p) { need.delete(id); done(`${id}|${x.key}`); ends.add(id); plus(`need done ${x.kind}`); }
      if (p !== undefined && need.get(id) === undefined) need.set(id, { who: id, kind: `need:${p.need}`, key: `need:${p.need}`, from: tileOf(id), to: p.target, t0: tick - 1, gain: 0, plan: p });
    }
    const l = label(id); let f = flips.get(id);
    if (f === undefined) flips.set(id, (f = { run: [], now: l, n: 0, from: tileOf(id), busy: false }));
    if (ends.has(id)) f.busy = true;
    if (f.now === l) { f.n += 1; if (f.n > QUICK && f.run.length > 0) closeRun(id, f); if (f.n > QUICK) f.busy = false; } else { if (f.n <= QUICK) f.run.push({ l: f.now, n: f.n }); else closeRun(id, f); f.now = l; f.n = 1; }
    const at = tileOf(id); let s = paces.get(id); if (s === undefined) paces.set(id, (s = { steps: 0, tiles: new Set([at]), at }));
    if (s.at !== at) { s.steps += 1; s.at = at; s.tiles.add(at); }
  }
  if (k % 100 === 99) {
    for (const [id, s] of paces) if (s.steps >= 20 && s.tiles.size <= 5) add(`paces: ${label(id)}`, id, 100, `${id} at ${xyz(s.at)} t${tick - start0 - 100}: ${s.steps} steps on ${s.tiles.size} tiles`);
    for (const [id, s] of goals) if (s.n >= 8 && s.seen.size <= 4 && !/^wild|cavern_monster .* (wander|lair)/.test(label(id))) add(`goals to and fro: ${label(id)}`, id, 100, `${id} at ${xyz(tileOf(id))} t${tick - start0 - 100}: ${s.n} changes of ${s.seen.size} goals ${[...s.seen.keys()].map(xyz).join(' | ')}`);
    paces.clear(); goals.clear();
  }
}
for (const [id, f] of flips) { if (f.n <= QUICK) f.run.push({ l: f.now, n: f.n }); closeRun(id, f); }
closed.push(...chains.values());
// A chain by dwarf and by job tells the same story: the by-job one only where more than one had the job.
const top = (r: Map<string, number>): string => [...r].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
const story = closed.filter((c) => c.n >= 3 && c.gain <= 0);
const row = {
  side, save: basename(path, '.deepholm'), mode, ticks: tick - start0, dwarfTicks, dwarves: e.with(C.Labors).length, alert: was, shut, alarms, kept, failed, ms: Math.round(performance.now() - began),
  count: Object.fromEntries(count), refused: [...refused].map(([k, r]) => ({ k, runs: r.n, ticks: r.n, who: r.who.size, eg: [r.eg] })).sort((a, b) => b.ticks - a.ticks),
  groups: [...groups.values()].map((r) => ({ ...r, who: r.who.size })).sort((a, b) => b.ticks - a.ticks || b.drops - a.drops),
  chains: story.map((c) => ({ kind: c.kind, reason: top(c.reasons), n: c.n, ticks: c.ticks, who: c.who.size, span: c.last - c.first, eg: c.eg })).sort((a, b) => b.ticks - a.ticks).slice(0, 400),
  loops: [...loops].map(([k, r]) => ({ k, runs: r.runs, ticks: r.ticks, who: r.who.size, eg: r.eg })).sort((a, b) => b.ticks - a.ticks),
  hauled: [...hauled].filter(([, l]) => l.length >= 3).map(([id, l]) => ({ id, type: g.registry.table<{ id: string }>('items').byIndex((e.get(id, C.Item) as any)?.type ?? 0)?.id ?? '?', n: l.length, l: l.slice(0, 8) })).sort((a, b) => b.n - a.n).slice(0, 60),
};
appendFileSync(out, `${JSON.stringify(row)}\n`);
console.log(side, row.save, mode, 'dwarves', row.dwarves, 'ms/tick', (row.ms / row.ticks).toFixed(1), 'chains', story.length, 'loops', row.loops.length);
