/**
 * NOT FOR MASTER: node comrade.mjs <save> <mode> <ticks> <out> <side> <seed>: the ways to a comrade (16 § Squads, To a comrade): begun, come to, and dropped
 * because the foe looked away; and who of those gone for died soon after. Modes: plain; hearth (the alarm for a day from tick 100); active (every squad
 * active and on pursue); ambush (the same, and an ambush forced on days 1 and 3).
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', mode = 'plain', n = '3600', out = '', side = '', seedArg = '0'] = process.argv.slice(2); const seed = Number(seedArg);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const m = g.world.map; const send = (c: object): any => g.world.applyCommand(c as never);
for (const s of ['16', '18']) { const r = g.world.rngFor(s) as any; for (let k = 0; k < seed; k += 1) r.nextU32(); }
const r16 = g.world.readers.of<any>('16'); const threats = g.world.scheduler.byId('18') as any; const edges = ['n', 'e', 's', 'w']; let k = 0;
const tileOf = (id: number): number => { const p = e.get(id, C.Position); return p === undefined ? -1 : m.index(p.x, p.y, p.z); };
const start = e.with(C.Labors).filter((id) => (e.get(id, C.Creature) as any)?.faction === 'fortress'); const here = new Set(start);
type Errand = { who: number; t0: number; from: number };
type Drop = { m: number; who: number; t0: number; t: number; why: string; left: number; walked: number };
const on = new Map<number, Errand>(); const ends: Record<string, number> = {}; const drops: Drop[] = []; const deaths = new Map<number, [number, string]>(); const came = new Map<string, number>(); let dutyTicks = 0; let going = 0;
g.world.onEvents((ev) => { for (const x of ev as any[]) if (x.type === 'CreatureDied' && here.has(x.id)) deaths.set(x.id, [k, String(x.cause)]); });
const way = (a: number, b: number): number => (a < 0 || b < 0 ? -1 : (g.world.readers as any).pathing.wayLength(a, b, 'walker'));
const held = (v: number): boolean => [...new Set([...e.with(C.Hostile), ...e.with(C.Wild)])].some((f) => e.alive(f) && r16.targetOf(f) === v && e.get(f, C.Position) !== undefined);
const all = (): void => { for (const id of e.with(C.Squad)) { send({ type: 'SetSquadMode', squadId: id, mode: 'active' }); send({ type: 'SetSquadStance', squadId: id, stance: 'pursue' }); } };
for (; k < Number(n); k += 1) {
  if ((mode === 'active' || mode === 'ambush') && k === 2) all();
  if (mode === 'ambush' && (k === 5 || k === 1805)) threats.pendingArrivals.push({ kind: 'ambush', civ: 'gloam', size: Math.max(4, Math.min(9, Math.round(start.length / 8))), arrivalTick: g.world.calendar.tick + 1, edge: edges[(seed + (k > 5 ? 1 : 0)) % 4], warningEmitted: true, breakers: [] });
  if (mode === 'hearth' && k === 100) send({ type: 'SetAlert', level: 'hearth' }); if (mode === 'hearth' && k === 1300) send({ type: 'SetAlert', level: 'calm' });
  g.step(1);
  for (const id of e.with(C.Soldier)) {
    const s = e.get(id, C.Soldier) as any; if (s.onDuty === true) dutyTicks += 1;
    const aid = r16.aidOf(id); const now = aid !== null && !aid.few && e.alive(id) ? aid.who as number : 0; const was = on.get(id);
    if (now !== 0) going += 1;
    if (was !== undefined && was.who !== now) {
      on.delete(id); const b = (e.get(id, C.Brain) as any)?.behavior;
      const why = !e.alive(id) ? 'he died' : r16.targetOf(id) !== 0 ? 'a foe of his own' : !e.alive(was.who) ? 'the other died' : !s.onDuty || (b !== 'duty' && b !== undefined) ? `off: ${b}` : aid?.few === true && aid.who === was.who ? 'too few' : (e.get(s.squadId, C.Squad) as any)?.orders.some((o: any) => o.unasked === true) ? 'the squad goes for the beast' : held(was.who) ? (now !== 0 ? 'another nearer' : 'no way or order') : 'let be';
      ends[why] = (ends[why] ?? 0) + 1; if (why === 'a foe of his own') came.set(`${id}|${was.who}`, k);
      if (why === 'let be' || why === 'too few') drops.push({ m: id, who: was.who, t0: was.t0, t: k, why, left: way(tileOf(id), tileOf(was.who)), walked: way(was.from, tileOf(id)) });
    }
    if (now !== 0 && on.get(id) === undefined) on.set(id, { who: now, t0: k, from: tileOf(id) });
  }
}
/** Chains: one soldier's ways to the same comrade, each begun within 300 ticks of the last one's end, until he came. */
const chains: { m: number; who: number; n: number; from: number; to: number; out: number }[] = [];
for (const d of drops) { const c = chains.find((x) => x.m === d.m && x.who === d.who && d.t0 - x.to <= 300 && !((came.get(`${d.m}|${d.who}`) ?? -1) > x.to && (came.get(`${d.m}|${d.who}`) ?? -1) < d.t0)); if (c === undefined) chains.push({ m: d.m, who: d.who, n: 1, from: d.t0, to: d.t, out: d.t - d.t0 }); else { c.n += 1; c.to = d.t; c.out += d.t - d.t0; } }
const lost = [...deaths].flatMap(([who, [t, cause]]) => { const ds = drops.filter((d) => d.who === who && d.t <= t && t - d.t <= 300); return ds.length === 0 ? [] : [{ who, t, cause, by: ds.map((d) => ({ m: d.m, ago: t - d.t, left: d.left, walked: d.walked, took: d.t - d.t0, why: d.why, again: on.has(d.m) || (came.get(`${d.m}|${who}`) ?? -1) > d.t })) }]; });
appendFileSync(out, `${JSON.stringify({ side, save: basename(path, '.deepholm'), mode, seed, start: start.length, soldiers: e.with(C.Soldier).length, dutyTicks, going, ends, chains, lost, dead: [...deaths.values()].map((d) => d[1]) })}\n`);
