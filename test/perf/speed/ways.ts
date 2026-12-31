/** NOT FOR MASTER: how far the searches for one place go: node ways.mjs <save> <first tick> <ticks> */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { Activities } from '@systems/dwarves/activities';
import { WayRoundFoe } from '@systems/dwarves/foe-ground';
const [path = '', first = '101', span = '1'] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game;
const send = (c: object): unknown => g.world.applyCommand(c as never);
let on = false; const lines: string[] = []; const starts = new Map<string, number>();
const p = g.world.readers.pathing;
const flood = (from: number, foe: ReadonlySet<number>): number => {
  const seen = new Set([from]); const q = [from];
  for (let k = 0; k < q.length; k += 1) for (const [to] of p.edges(q[k]!, 'walker', { faction: 'fortress' })) if (!seen.has(to) && !foe.has(to)) { seen.add(to); q.push(to); }
  return seen.size;
};
const W = WayRoundFoe.prototype as any; const was = W.nearest;
W.nearest = function (choices: number[]) {
  const t = performance.now(); const r = was.call(this, choices); const ms = performance.now() - t;
  if (on && lines.length < 60) lines.push(`nearest of ${choices.length} from ${this.from} to ${choices[0]}: ${r}, ${ms.toFixed(2)} ms, label ${p.labelSize(this.from, 'walker')}, foe ground ${this.foe.size}, to passable ${p.passable(choices[0]!, 'walker', { faction: 'fortress' })}, from ${p.passable(this.from, 'walker', { faction: 'fortress' })}, round from ${flood(this.from, this.foe)} round to ${flood(choices[0]!, this.foe)}, wayWrites ${g.world.map.wayWrites}`);
  return r;
};
const A = Activities.prototype as any; const start = A.start;
A.start = function (...a: any[]) { const r = start.apply(this, a); if (on) { const k = `dwarf ${a[1]} ${a[2]} ${r} to ${r ? this.plans.get(a[1])?.target : ''} from ${JSON.stringify(g.world.entities.get(a[1], C.Position))}`; starts.set(k, (starts.get(k) ?? 0) + 1); } return r; };
let writes = 0;
for (let k = 0; k < Number(first) + Number(span); k += 1) {
  if (k === 0) send({ type: 'SetAlert', level: 'calm' });
  if (k === 100) send({ type: 'SetAlert', level: 'hearth' });
  on = k >= Number(first); const w = g.world.map.wayWrites; g.step(1); if (on && g.world.map.wayWrites !== w) writes += 1;
}
console.log(path, first, span, 'ticks with a way written', writes); console.log(lines.join('\n'));
console.log([...starts].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v} x ${k}`).join('\n'));
