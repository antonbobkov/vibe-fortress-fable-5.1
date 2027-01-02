/**
 * NOT FOR MASTER: node scripts/five-steps.mjs <folder> <base>: judges T-1947 at five steps by the rule in its task file, written before the run.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
const [dir, base] = process.argv.slice(2);
const files = readdirSync(dir, { recursive: true }).map(String);
const mean = (l) => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length);
let state = 1; const chance = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
const draws = (n, of) => { const d = Array.from({ length: 10000 }, () => of(Array.from({ length: n }, () => Math.floor(chance() * n)))).sort((a, b) => a - b); return [d[250], d[9749]]; };
const f = (x, k = 2) => (x > 0 ? '+' : '') + x.toFixed(k);

const halls = new Map();
for (const file of files) {
  const m = /^bot_three-years-(.+)_(\d)_(\d+)_(\w+)\.json$/.exec(basename(file)); if (m === null) continue;
  const h = JSON.parse(readFileSync(join(dir, file), 'utf8')); if (!halls.has(m[1])) halls.set(m[1], {});
  halls.get(m[1])[m[4] === 'new' ? 'five' : m[4].startsWith(base) ? 'base' : 'x'] = h;
}
const pairs = [...halls].filter(([, h]) => h.five && h.base && !h.five.failed && !h.base.failed).sort();
console.log(`halls: ${pairs.length} whole pairs of ${halls.size}; failed: ${[...halls].filter(([, h]) => h.five?.failed || h.base?.failed).map(([s]) => s).join(' ') || 'none'}`);
const FIG = [['all dead', (h) => h.deaths.length], ['not soldiers', (h) => h.deaths.filter((d) => !d[3]).length], ['soldiers', (h) => h.deaths.filter((d) => d[3]).length], ['living at the end', (h) => h.years.at(-1)?.pop ?? 0]];
const trimmed = {};
for (const [name, of] of FIG) {
  const d = pairs.map(([, h]) => of(h.five) - of(h.base)); const s = d.slice().sort((a, b) => a - b); trimmed[name] = mean(s.slice(1, -1));
  const [lo, hi] = draws(d.length, (p) => mean(p.map((i) => d[i])));
  console.log(`  ${name}: ${pairs.reduce((a, [, h]) => a + of(h.base), 0)} -> ${pairs.reduce((a, [, h]) => a + of(h.five), 0)}; trimmed mean ${f(trimmed[name])} (left out ${s[0]} and ${s.at(-1)}); plain mean ${f(mean(d))} (${f(lo)} to ${f(hi)}); ${pairs.map(([n], i) => `${n}:${d[i]}`).join(' ')}`);
}
for (const arm of ['base', 'five']) console.log(`  ${arm}: doors that gave up ${pairs.reduce((a, [, h]) => a + (h[arm].events.AlertDoorGaveUp ?? []).reduce((x, y) => x + (y ?? 0), 0), 0)}; halls with nobody left ${pairs.filter(([, h]) => (h[arm].years.at(-1)?.pop ?? 0) === 0).length}`);

const rows = new Map(); let failed = 0;
for (const file of files) if (/^fights_.*\.jsonl$/.test(basename(file))) for (const line of readFileSync(join(dir, file), 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(line); if (r.failed) { failed += 1; continue; }
  const k = `${r.state}|${r.way}|${r.luck}`; if (!rows.has(k)) rows.set(k, {}); rows.get(k)[r.tree === 'new' ? 'five' : 'base'] = r;
}
const all = [...rows.values()].filter((p) => p.five && p.base); const acted = all.filter((p) => p.five.gave.length > 0);
console.log(`fights: ${all.length} pairs from ${new Set(all.map((p) => p.base.state)).size} saves, ${failed} failed; a door gave up in ${acted.length}, from ${new Set(acted.map((p) => p.base.state)).size} saves of ${new Set(acted.map((p) => p.base.hall)).size} halls; fights without it that differ all the same: ${all.filter((p) => p.five.gave.length === 0 && p.five.hash !== p.base.hash).length}`);
const WHO = [['not soldiers', (r) => r.dead.filter((d) => !d[2]).length], ['soldiers', (r) => r.dead.filter((d) => d[2]).length], ['all dead', (r) => r.n]];
const change = (list, of) => {
  const by = new Map(); for (const p of list) { const h = by.get(p.base.hall) ?? [0, 0]; h[0] += of(p.five) - of(p.base); h[1] += 1; by.set(p.base.hall, h); }
  const v = [...by.values()]; const at = (ix) => { let [a, n] = [0, 0]; for (const i of ix) { a += v[i][0]; n += v[i][1]; } return a / n; };
  return [at(v.map((_, i) => i)), ...draws(v.length, at)];
};
let upper = Infinity;
for (const [what, list] of [['a door gave up', acted], ['every fight', all], ['gave up, script', acted.filter((p) => p.five.way === 'script')], ['gave up, hearth', acted.filter((p) => p.five.way === 'hearth')]]) if (list.length > 0) for (const [name, of] of WHO) {
  const [m, lo, hi] = change(list, of); if (what === 'a door gave up' && name === 'not soldiers') upper = hi;
  console.log(`  ${what} (${list.length}), ${name}: ${list.reduce((a, p) => a + of(p.base), 0)} -> ${list.reduce((a, p) => a + of(p.five), 0)}, ${f(m, 3)} (${f(lo, 3)} to ${f(hi, 3)})`);
}
const one = pairs.length === 24 && trimmed['all dead'] <= 0 && trimmed['not soldiers'] < 1; const two = acted.length >= 300 && upper < 0.03;
console.log(`\n1. halls: ${one ? 'holds' : 'FAILS'} (all ${f(trimmed['all dead'])}, asks 0 or less; not soldiers ${f(trimmed['not soldiers'])}, asks less than +1.0)\n2. fights: ${two ? 'holds' : 'FAILS'} (${acted.length} fights, asks 300; upper end ${f(upper, 3)}, asks less than +0.03)\n=> ${one && two ? 'KEPT' : 'NOT KEPT'}`);
