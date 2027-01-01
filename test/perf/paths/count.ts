/** NOT FOR MASTER: how much longer than need be are the ways given out: node count.mjs <save> <ticks> <out.jsonl> <side>. Changes nothing of the game. */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { Pathfinder } from '@core/pathfinding';

const [path = '', ticksArg = '3600', out = '', side = ''] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game;
const e = g.world.entities; const m = g.world.map; const reader = g.world.readers.pathing;
const P = Pathfinder.prototype as any;
const kindOf = (id: number): string => (e.has(id, C.Labors) ? 'dwarf' : e.get(id, C.Hostile) !== undefined ? 'hostile' : e.has(id, C.Tame) ? 'tame' : 'wild');
type Row = Record<string, number>;
const rows: Record<string, Row> = {};
const plus = (kind: string, k: string, n = 1): void => { const r = (rows[kind] ??= {}); r[k] = (r[k] ?? 0) + n; };
const xyz = (t: number): string => `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`;
type Live = { r: any; kind: string; best: number; over: number; step: number; began: boolean };
const live = new Map<number, Live>();
const worst: [number, string][] = [];
let busy = false; let splice = 0; let splices = 0;
const edge = P.searchImmediate;
/** What a way costs to walk, in thousandths of a step. */
const costOf = (pf: any, from: number, way: readonly number[], r: any): number => {
  let at = from; let c = 0;
  for (const t of way) { let least = Infinity; pf.graph.forEachEdge(at, r.cls, (to: number, step: number) => { if (to === t && step < least) least = step; }, r.mover); c += least; at = t; }
  return c;
};
const best = (pf: any, from: number, r: any): number[] | null => { busy = true; const w = edge.call(pf, from, r.to, r.cls, 400000, r.mover); busy = false; return w; };
P.searchImmediate = function (...a: unknown[]) {
  if (busy) return edge.apply(this, a);
  const t = performance.now(); const w = edge.apply(this, a); splice += performance.now() - t; splices += 1; return w;
};
const succeed = P.succeed;
P.succeed = function (r: any, way: number[], store = true) {
  const kind = kindOf(r.entity); const hit = !store;
  succeed.call(this, r, way, store);
  if (way.length === 0) { plus(kind, 'empty'); return; }
  const n = way.length; const k = hit ? 'hit' : 'search';
  plus(kind, k); plus(kind, `${k}Steps`, n);
  const guess = r.cls === 'flier' ? -1 : reader.wayLength(r.from, r.to, r.cls);
  if (guess >= 0 && n > guess * 1.5 && n > guess + 10) { plus(kind, `${k}LongByRegions`); plus(kind, `${k}LongByRegionsSteps`, n - guess); }
  if (!hit) return;
  const w = best(this, r.from, r);
  if (w === null) { plus(kind, 'noBest'); return; }
  const over = (costOf(this, r.from, way, r) - costOf(this, r.from, w, r)) / 1000;
  plus(kind, 'hitBest', w.length); plus(kind, 'over', over);
  if (over > 0.01) plus(kind, 'overAny'); if (over >= 3) plus(kind, 'over3'); if (over >= 10) { plus(kind, 'over10'); plus(kind, 'over10Steps', over); }
  if (n > w.length * 1.5 && n > w.length + 10) { plus(kind, 'long'); plus(kind, 'longSteps', over); if (!(guess >= 0 && n > guess * 1.5 && n > guess + 10)) plus(kind, 'longMissedByRegions'); }
  else if (guess >= 0 && n > guess * 1.5 && n > guess + 10) plus(kind, 'regionsWrong');
  if (over >= 3) { worst.push([Math.round(over), `${kind} ${r.urgency} ${xyz(r.from)} to ${xyz(r.to)} t${g.tick} ${n} for ${w.length} guess ${guess}`]); worst.sort((a, b) => b[0] - a[0]); worst.length = Math.min(worst.length, 12); }
  if (over > 0.01) live.set(r.id, { r, kind, best: costOf(this, r.from, w, r), over, step: 0, began: false });
};
const fail = P.fail;
P.fail = function (r: any, why: string) { plus(kindOf(r.entity), `fail_${why}`); return fail.call(this, r, why); };
const pf = (g as any).pathing?.pathfinder ?? (g.movement as any).pathing.pathfinder;
/** What was walked of a way that is too long: the steps lost are those walked and those still to go, less those there were. */
const close = (id: number, l: Live): void => {
  live.delete(id); if (l.step === 0) return;
  const at = l.r.path0[l.step - 1] as number;
  const rest = at === l.r.to ? [] : best(pf, at, l.r);
  if (rest === null) { plus(l.kind, 'lostUnknown'); return; }
  const raw = (costOf(pf, l.r.from, l.r.path0.slice(0, l.step), l.r) + costOf(pf, at, rest, l.r) - l.best) / 1000;
  // The ground changes its price meanwhile (snow, water, a web): never less than nothing, nor more than the way was too long.
  const lost = Math.min(Math.max(raw, 0), l.over); if (Math.abs(raw - lost) > 0.5) plus(l.kind, 'priceMoved');
  plus(l.kind, 'lostWalks'); plus(l.kind, 'lost', lost); if (lost >= 10) { plus(l.kind, 'lost10'); plus(l.kind, 'lost10Steps', lost); }
};
const places = new Map<number, number>();
const began = performance.now();
for (let k = 0; k < Number(ticksArg); k += 1) {
  const before = new Map([...live].map(([id, l]) => [id, l]));
  g.step(1);
  for (const [, l] of live) l.r.path0 ??= l.r.path.slice();
  for (const [id, l] of before.size > 0 ? [...live] : []) {
    const mo = e.get(l.r.entity, C.Motion); const p = e.get(l.r.entity, C.Position);
    if (mo?.pathId === id) { l.began = true; l.step = mo.stepIndex; continue; }
    if (!before.has(id)) continue;
    if (!l.began && pf.byId.has(id)) continue;
    if (p !== undefined) { const at = l.r.path0.indexOf(m.index(p.x, p.y, p.z), Math.max(0, l.step - 1)); if (at >= 0 && at - l.step < 4) l.step = at + 1; }
    close(id, l);
  }
  for (const id of e.with(C.Position)) {
    if (!e.has(id, C.Creature)) continue;
    const p = e.get(id, C.Position)!; const at = m.index(p.x, p.y, p.z); const was = places.get(id);
    if (was !== undefined && was !== at) plus(kindOf(id), 'steps'); places.set(id, at);
  }
}
for (const [id, l] of [...live]) close(id, l);
const ms = performance.now() - began;
const dwarves = e.with(C.Labors).length;
appendFileSync(out, `${JSON.stringify({ save: basename(path), side, ticks: Number(ticksArg), dwarves, ms, splices, splice, rows, worst, hash: g.hash() })}\n`);
