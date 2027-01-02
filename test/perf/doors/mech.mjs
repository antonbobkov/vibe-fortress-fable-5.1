/** NOT FOR MASTER: node mech.mjs <folder of P_LOOK> <folder of the fights>: those outside as the first door gave up, and those inside, in the arm that locked and the one that waited. */
import { readdirSync, readFileSync } from 'node:fs';
const load = (dir, f) => { for (const x of readdirSync(dir, { recursive: true }).map(String)) if (/probe-.*\.jsonl$/.test(x)) for (const l of readFileSync(`${dir}/${x}`, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (!r.failed) f(r); } };
const key = (r) => [r.set, r.state, r.way, r.luck].join('|');
const look = new Map(); load(process.argv[2], (r) => { if (r.out1 !== undefined) look.set(key(r), r); });
const arms = new Map(); load(process.argv[3], (r) => arms.set(`${key(r)}|${r.arm}`, r));
const iv = (by) => { const v = [...by.values()]; const o = []; let s = 11; const c = () => (s = s * 48271 % 2147483647) / 2147483647; for (let i = 0; i < 4000; i += 1) { let a = 0; let n = 0; for (let j = 0; j < v.length; j += 1) { const e = v[Math.floor(c() * v.length)]; a += e[0]; n += e[1]; } o.push(n === 0 ? 0 : a / n); } o.sort((a, b) => a - b); return `${o[100].toFixed(3)} to ${o[3899].toFixed(3)}`; };
const other = process.argv[4] ?? 'foe'; const old = process.argv[5] ?? 'base';
for (const set of ['states', 'forced']) {
  const T = new Map(); let fights = 0; const size = [];
  const put = (k, state, w, l) => { if (!T.has(k)) T.set(k, { n: 0, w: 0, l: 0, by: new Map() }); const t = T.get(k); t.n += 1; t.w += w; t.l += l; if (!t.by.has(state)) t.by.set(state, [0, 0]); const b = t.by.get(state); b[0] += l - w; b[1] += 1; };
  for (const [k, r] of look) {
    if (!k.startsWith(set) || r.firstGave < 0) continue; const b = arms.get(`${k}|${old}`); const f = arms.get(`${k}|${other}`); if (!b || !f) continue; fights += 1;
    const db = new Map(b.dead.filter((d) => d[0] > r.firstGave).map((d) => [d[4], d])); const df = new Map(f.dead.filter((d) => d[0] > r.firstGave).map((d) => [d[4], d]));
    const out = new Map(r.out1.map((o) => [o.id, o])); let n = 0;
    for (const [id, g] of r.all) { const o = out.get(id); const w = db.has(id) ? 1 : 0; const l = df.has(id) ? 1 : 0; const who = g === 's' ? 'soldiers' : 'others';
      if (o === undefined) { put(`inside ${who}`, r.state, w, l); continue; }
      if (g === 's' && o.duty === 1) { put('outside soldiers on duty', r.state, w, l); continue; }
      n += 1; put(`outside ${who}`, r.state, w, l); if (g !== 's') { put(`  steps to the door ${o.far <= 5 ? 'a 1-5' : o.far <= 10 ? 'b 6-10' : o.far <= 20 ? 'c 11-20' : o.far <= 40 ? 'd 21-40' : 'e over 40'}`, r.state, w, l); put(`  foe from him ${o.foe <= 3 ? 'a 0-3' : o.foe <= 8 ? 'b 4-8' : o.foe <= 15 ? 'c 9-15' : 'd over 15'}`, r.state, w, l); put(`  foe from the door ${o.door <= 5 ? 'a 0-5' : 'b 6-10'}`, r.state, w, l); put(`  ${o.up ? 'up' : 'senseless'}`, r.state, w, l); put(`  he was at ${o.doing}`, r.state, w, l); } }
    size.push(n);
  }
  console.log(`\n${set}: ${fights} fights; outside and off duty a fight ${(size.reduce((a, b) => a + b, 0) / Math.max(1, size.length)).toFixed(2)}; fights with none ${size.filter((x) => x === 0).length}`);
  for (const [k, t] of [...T].sort((a, b) => a[0].trim().localeCompare(b[0].trim()))) console.log(`${k.padEnd(34)} n ${String(t.n).padStart(6)}  died: door waits ${String(t.w).padStart(4)} (${(100 * t.w / t.n).toFixed(1)}%)  door locks ${String(t.l).padStart(4)} (${(100 * t.l / t.n).toFixed(1)}%)  change ${((t.l - t.w) / t.n).toFixed(3)} (${iv(t.by)})`);
}
