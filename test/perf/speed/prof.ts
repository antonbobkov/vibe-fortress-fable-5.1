/** NOT FOR MASTER: the tick after an alarm, looked into: node prof.mjs <save> <loads> <first tick> <ticks> <out dir> */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { Activities } from '@systems/dwarves/activities';
import { WayRoundFoe } from '@systems/dwarves/foe-ground';
const [path = '', loads = '8', first = '101', span = '1', out = 'out'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const s = new Session(); s.connect();
await s.post('Profiler.enable'); await s.post('Profiler.setSamplingInterval', { interval: 100 });
const self = new Map<string, number>(); const total = new Map<string, number>(); const times: number[] = [];
const count = new Map<string, number>(); const spent = new Map<string, number>(); let on = false;
const wrap = (proto: any, name: string, label: (self: any, args: any[], result: any) => string): void => {
  const was = proto[name];
  proto[name] = function (...args: any[]) {
    if (!on) return was.apply(this, args);
    const t = performance.now(); const r = was.apply(this, args); const key = label(this, args, r);
    count.set(key, (count.get(key) ?? 0) + 1); spent.set(key, (spent.get(key) ?? 0) + performance.now() - t); return r;
  };
};
const COUNTED = process.env.COUNT === '1';
if (COUNTED) {
  wrap(Activities.prototype, 'start', (_, a, r) => `start ${a[2]} ${a[6] === undefined ? 'anywhere' : a[6].shared ? 'hall' : a[6].tiles ? 'shelter' : 'test'} ${r}`);
  wrap(Activities.prototype, 'sourceInRaid', (_, a, r) => `raid ${a[3]} critical ${a[6]} ${r === null ? 'none' : r.item === 0 ? 'water' : 'item'}`);
  wrap(WayRoundFoe.prototype, 'nearest', (w, a, r) => `nearest of ${Math.min(a[0].length, 9)} ${r >= 0} far ${w.met > 512}`);
}
// COLD: as `pairs.ts` and a player have it: the world played 500 ticks with one alarm, then the tick looked at once; added up over processes by cold.py.
const COLD = process.env.COLD === '1';
if (COLD) { const g = (await loadGame(readFileSync(path))).game; for (let k = 0; k < 500; k += 1) { if (k === 0 || k === 375) g.world.applyCommand({ type: 'SetAlert', level: 'calm' } as never); if (k === 100) g.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never); g.step(1); } }
for (let n = 0; n < Number(loads); n += 1) {
  const g = (await loadGame(readFileSync(path))).game;
  const send = (c: object): unknown => g.world.applyCommand(c as never);
  for (let k = 0; k < Number(first) + Number(span); k += 1) {
    if (k === 0) send({ type: 'SetAlert', level: 'calm' });
    if (k === 100) send({ type: 'SetAlert', level: 'hearth' });
    if (k === Number(first)) { on = true; await s.post('Profiler.start'); }
    const t = performance.now(); g.step(1); if (k >= Number(first)) times.push(performance.now() - t);
  }
  on = false;
  if (n === 0) console.log('dwarves', g.world.entities.with(C.Labors).length, 'hostile', g.world.entities.with(C.Hostile).length, 'map', g.world.map.w, g.world.map.h, g.world.map.d);
  const { profile } = await s.post('Profiler.stop');
  if (n === 0) { console.log('first load', times.slice(0, 3).join(' ')); }
  if (n < 2 && !COLD) { continue; }
  const byId = new Map(profile.nodes.map((x) => [x.id, x])); const up = new Map<number, number>();
  for (const x of profile.nodes) for (const c of x.children ?? []) up.set(c, x.id);
  const name = (x: any): string => `${x.callFrame.functionName || '(anon)'}:${x.callFrame.lineNumber + 1}`;
  (profile.samples ?? []).forEach((id, i) => {
    const d = (profile.timeDeltas?.[i] ?? 0) / 1000; const x = byId.get(id);
    self.set(name(x), (self.get(name(x)) ?? 0) + d);
    const seen = new Set<string>();
    for (let at: number | undefined = id; at !== undefined; at = up.get(at)) { const k = name(byId.get(at)); if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) ?? 0) + d); } }
  });
}
if (COLD) { appendFileSync(`${out}/cold.jsonl`, `${JSON.stringify({ side: process.env.SIDE, save: basename(path, '.deepholm'), ms: times, self: Object.fromEntries(self), total: Object.fromEntries(total) })}\n`); process.exit(0); }
const N = Number(loads) - 2;
const top = (m: Map<string, number>, k: number): string => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([key, v]) => `  ${(v / N).toFixed(2)} ${key}`).join('\n');
const text = `${basename(path)} ticks ${first}+${span}: ${times.map((t) => t.toFixed(1)).slice(-24).join(' ')}\nSELF ms a load\n${top(self, 45)}\nTOTAL\n${top(total, 90)}\n` +
  (COUNTED ? `COUNTS a load, ms\n${[...count].sort((a, b) => (spent.get(b[0]) ?? 0) - (spent.get(a[0]) ?? 0)).map(([key, v]) => `  ${(v / Number(loads)).toFixed(1)} x ${((spent.get(key) ?? 0) / Number(loads)).toFixed(2)} ms ${key}`).join('\n')}\n` : '');
writeFileSync(`${out}/prof-${basename(path, '.deepholm')}-${first}-${span}${COUNTED ? '-counts' : ''}.txt`, text); console.log(text);
