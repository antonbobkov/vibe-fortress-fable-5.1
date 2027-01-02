/**
 * Two trees of the fights fought again (`test/perf/fights_again.test.ts`) side by side: who died of the same raids, sieges and ambushes.
 *
 *   node scripts/fights-compare.mjs <folder> <tree> <tree>
 *
 * A fight is paired by its state, way and turn of chance. The change is a fight's, with the middle 95 of 100 of 4,000 draws of whole halls.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [dir, treeA, treeB] = process.argv.slice(2);
if (treeB === undefined) { console.error('usage: node scripts/fights-compare.mjs <folder> <tree> <tree>'); process.exit(1); }

const arms = new Map();
let failed = 0;
for (const file of readdirSync(dir, { recursive: true }).map(String)) {
  if (!/^fights_.*\.jsonl$/.test(basename(file))) continue;
  for (const line of readFileSync(join(dir, file), 'utf8').split('\n').filter((x) => x !== '')) {
    const row = JSON.parse(line);
    if (row.failed !== undefined) { failed += 1; console.log(`failed: ${row.tree.slice(0, 9)} ${row.state} ${row.way} ${row.luck}: ${row.failed.slice(0, 160)}`); continue; }
    const key = `${row.state}|${row.way}|${row.luck}`;
    if (!arms.has(key)) arms.set(key, {});
    if (row.tree.startsWith(treeA)) arms.get(key).a = row;
    if (row.tree.startsWith(treeB)) arms.get(key).b = row;
  }
}
const pairs = [...arms.values()].filter((p) => p.a !== undefined && p.b !== undefined);
console.log(`${pairs.length} pairs of fights, ${new Set(pairs.map((p) => p.a.state)).size} states, ${new Set(pairs.map((p) => p.a.hall)).size} halls, ${failed} failed\n`);

let state = 1;
const chance = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
function change(list, of) {
  const halls = new Map();
  for (const p of list) { const h = halls.get(p.a.hall) ?? [0, 0]; h[0] += of(p.b) - of(p.a); h[1] += 1; halls.set(p.a.hall, h); }
  const all = [...halls.values()];
  const at = (hs) => { let [d, n] = [0, 0]; for (const h of hs) { d += h[0]; n += h[1]; } return d / n; };
  const draws = Array.from({ length: 4000 }, () => at(all.map(() => all[Math.floor(chance() * all.length)]))).sort((x, y) => x - y);
  const r = (x) => x.toFixed(2);
  return `${r(at(all))} (${r(draws[100])} to ${r(draws[3899])})${draws[100] > 0 || draws[3899] < 0 ? ' *' : ''}`;
}
const mean = (list, of) => (list.reduce((s, x) => s + of(x), 0) / list.length).toFixed(2);
const FIGURES = [['dead', (r) => r.n], ['soldiers', (r) => r.dead.filter((d) => d[2]).length], ['others', (r) => r.dead.filter((d) => !d[2]).length],
  ['dead outdoors', (r) => r.dead.filter((d) => d[3]).length], ['foes killed', (r) => r.foes], ['doors broken', (r) => r.broken],
  ['ten dead or more, in 100', (r) => (r.n >= 10 ? 100 : 0)], ['half the hall, in 100', (r) => (r.n * 2 >= r.folk ? 100 : 0)]];
const ways = [...new Set(pairs.map((p) => p.a.way))];
const kinds = ['ambush', 'raid', 'siege'];
const groups = [['all', () => true], ...ways.map((w) => [`way: ${w}`, (p) => p.a.way === w]), ...kinds.map((k) => [`kind: ${k}`, (p) => p.a.kind === k]),
  ...ways.flatMap((w) => kinds.map((k) => [`${w}, ${k}`, (p) => p.a.way === w && p.a.kind === k]))];
for (const [name, want] of groups) {
  const list = pairs.filter(want);
  if (list.length === 0) continue;
  console.log(`### ${name}: ${list.length} fights, ${list.filter((p) => p.a.hash === p.b.hash).length} the same to the last hash\n\n| A fight | ${treeA.slice(0, 9)} | ${treeB.slice(0, 9)} | change (95 in 100) |\n|---|---|---|---|`);
  for (const [what, of] of FIGURES) console.log(`| ${what} | ${mean(list, (p) => of(p.a))} | ${mean(list, (p) => of(p.b))} | ${change(list, of)} |`);
  console.log('');
}
