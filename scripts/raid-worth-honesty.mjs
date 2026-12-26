/** T-1654: what the send screen would have said a raid brings home, beside what its real fights brought (`test/perf/t1654_worth_honesty.test.ts`). */
import { readFileSync } from 'node:fs';

const orders = process.argv.slice(2).flatMap((file) => readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))).sort((a, b) => a.o - b.o);
const at = (list, q) => list[Math.min(list.length - 1, Math.floor(list.length * q))] ?? 0;
const pct = (x) => `${Math.round(100 * x)}%`;
const share = (list, test) => list.filter(test).length / Math.max(1, list.length);
console.log('order | won shown, real | dead shown usual, real middle | worth shown | of those that brought something, middle | real 1st tenth, middle, 9th | of a win, middle | within a third, and under half of it');
const all = [];
for (const o of orders) {
  const worth = o.real.map((f) => f[4]).sort((a, b) => a - b);
  const wins = o.real.filter((f) => f[0] === 'w').map((f) => f[4]).sort((a, b) => a - b);
  const gone = o.real.map((f) => f[2]).sort((a, b) => a - b);
  const [first] = o.screens;
  const brought = at(worth.filter((w) => w > 0), 0.5);
  const near = share(worth, (w) => Math.abs(w - first.worth) <= first.worth / 3);
  const short = share(worth, (w) => w * 2 < first.worth);
  all.push({ o, off: Math.abs(first.worth - brought) * 4 > brought, near, short, won: share(o.real, (f) => f[0] === 'w') });
  console.log(`${o.name} | ${o.screens.map((s) => pct(s.won / 48)).join(' ')}, ${pct(share(o.real, (f) => f[0] === 'w'))} | ${first.gone.usual}, ${at(gone, 0.5)} | ${o.screens.map((s) => s.worth).join(' ')} | ${brought} | ${at(worth, 0.1)}, ${at(worth, 0.5)}, ${at(worth, 0.9)} | ${at(wins, 0.5)} | ${pct(near)}, ${pct(short)}`);
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
console.log(`\n${orders.length} orders: within a third of the worth shown ${pct(mean(all.map((x) => x.near)))} of raids, less than half of it ${pct(mean(all.map((x) => x.short)))}`);
console.log(`won within two in twelve of the truth: ${pct(mean(all.flatMap((x) => x.o.screens.map((s) => (Math.abs(s.won / 48 - x.won) <= 1 / 6 ? 1 : 0)))))} of screens`);
console.log(`the worth shown within a quarter of the middle raid that brought something: ${all.filter((x) => !x.off).length} orders`);
