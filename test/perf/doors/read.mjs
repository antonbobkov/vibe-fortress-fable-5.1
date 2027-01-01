/** NOT FOR MASTER: node read.mjs <folder> [--brief]: each arm against another, the same save, way and rolls; the middle 95 of 100 of 10,000 draws of whole saves. */
import { readdirSync, readFileSync } from 'node:fs';
const [dir, brief] = process.argv.slice(2);
const rows = new Map(); let failed = 0;
for (const f of readdirSync(dir, { recursive: true }).map(String)) {
  if (!/probe-.*\.jsonl$/.test(f)) continue;
  for (const l of readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l); if (r.failed) { failed += 1; console.log('FAILED', r.state, r.failed.slice(0, 200)); continue; }
    rows.set([r.set.split(':')[0], r.set, r.state, r.way, r.luck, r.arm].join('|'), r);
  }
}
// A third word: the first round's folder; its fights in which neither rule acted count as no difference.
if (process.argv[3] !== undefined) for (const f of readdirSync(process.argv[3], { recursive: true }).map(String)) {
  if (!/probe-.*\.jsonl$/.test(f)) continue;
  for (const l of readFileSync(`${process.argv[3]}/${f}`, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (r.failed || r.arm !== 'both' && r.arm !== 'base') continue; const k = [r.set.split(':')[0], r.set, r.state, r.way, r.luck, r.arm].join('|'); if (rows.has(k) || rows.has(k.replace(/[a-z]+$/, 'both'))) continue; if (r.arm === 'both' && r.acts.length > 0) { console.log('not played again', k); continue; } if (r.arm === 'both') rows.set(k, r); }
}
console.log('rows', rows.size, 'failed', failed);
const mean = (v) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
let seed = 1; const chance = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const draws = new Map();
const drawsOf = (n) => { if (!draws.has(n)) draws.set(n, Uint16Array.from({ length: n * 10000 }, () => Math.floor(chance() * n))); return draws.get(n); };
function iv(by) {
  const s = Float64Array.from([...by.values()].map((v) => v.reduce((a, b) => a + b, 0))); const c = Float64Array.from([...by.values()].map((v) => v.length)); const n = s.length;
  const m = s.reduce((a, b) => a + b, 0) / c.reduce((a, b) => a + b, 0);
  if (s.every((x) => x === 0)) return [0, 0, 0];
  const d = drawsOf(n); const out = new Float64Array(10000);
  for (let k = 0; k < 10000; k += 1) { let t = 0; let u = 0; for (let j = k * n; j < (k + 1) * n; j += 1) { t += s[d[j]]; u += c[d[j]]; } out[k] = t / u; }
  out.sort(); return [m, out[250], out[9749]];
}
const gets = {
  lost: (r) => r.lost, soldiers: (r) => r.s, adults: (r) => r.a, children: (r) => r.c, heavy: (r) => (r.lost >= 10 || r.lost * 2 >= r.folk ? 1 : 0),
  'sold.bled': (r) => r.dead.filter((d) => d[1] === 's' && d[2] === 'bled_out').length, 'foes past': (r) => r.past ?? 0, 'got past': (r) => ((r.past ?? 0) > 0 ? 1 : 0),
};
const kinds = [['forced', null], ['states', null], ['forced', 'ambush'], ['forced', 'siege'], ['states', 'ambush'], ['states', 'raid'], ['states', 'siege']];
const pairs = [['foe', 'base', 'gave'], ['both', 'carry', 'gave'], ['carry', 'base', 'carry'], ['both', 'foe', 'carry'], ['both', 'base', 'any']];
const hit = (r, what) => { const a = r.acts.map((x) => x[1]); return what === 'gave' ? a.includes('gave') : what === 'carry' ? a.some((x) => x === 'carried' || x === 'walks') : a.length > 0; };
const sg = (x) => (x >= 0 ? '+' : '') + x.toFixed(3);
for (const [st, kind] of kinds) {
  const keys = [...rows.keys()].filter((k) => k.endsWith('|both') && k.startsWith(`${st}|`) && (kind === null || rows.get(k).kind === kind)).map((k) => k.slice(0, -5));
  if (keys.length === 0) continue;
  const no = keys.filter((k) => rows.get(`${k}|both`).acts.length === 0); const same = no.filter((k) => rows.has(`${k}|base`));
  const at = (k, arm) => rows.get(`${k}|${arm}`) ?? (rows.get(`${k}|both`).acts.length === 0 ? rows.get(`${k}|both`) : undefined);
  const save = (k) => k.split('|')[2];
  console.log(`\n=== ${st} ${kind ?? 'all'}: ${keys.length} fights of ${new Set(keys.map(save)).size} saves; no act ${no.length}; checked same ${same.filter((k) => rows.get(`${k}|base`).hash === rows.get(`${k}|both`).hash).length}/${same.length}; dead a fight ${mean(keys.flatMap((k) => at(k, 'base')?.lost ?? [])).toFixed(2)}`);
  for (const [nu, old, what] of pairs) {
    const use = keys.map((k) => [k, at(k, old), at(k, nu)]).filter((u) => u[1] && u[2]);
    const acted = use.filter((u) => hit(u[2], what) || (what !== 'any' && hit(u[1], what)));
    console.log(`-- ${nu} against ${old}: ${use.length} fights, acted in ${acted.length}`);
    for (const [g, get] of Object.entries(gets)) {
      const by = new Map(); for (const [k, a, b] of use) { const s = save(k); if (!by.has(s)) by.set(s, []); by.get(s).push(get(b) - get(a)); }
      const [m, lo, hi] = iv(by); console.log(`   ${g.padEnd(10)} ${sg(m)} (${sg(lo)} to ${sg(hi)})   where acted ${sg(mean(acted.map(([, a, b]) => get(b) - get(a))))} (${mean(acted.map((u) => get(u[1]))).toFixed(2)} -> ${mean(acted.map((u) => get(u[2]))).toFixed(2)})`);
    }
  }
  const br = keys.flatMap((k) => rows.get(`${k}|both`).brought); const n = {}; for (const k of keys) for (const a of rows.get(`${k}|both`).acts) n[a[1]] = (n[a[1]] ?? 0) + 1;
  console.log('   brought', br.length, 'alive at the end', br.filter((b) => b[1] === 1).length, JSON.stringify(n));
}
