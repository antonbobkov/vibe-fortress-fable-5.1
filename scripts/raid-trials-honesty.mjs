/** T-1652: what the send screen would have said of each order of `test/perf/t1652_honesty.test.ts`, beside how its real fights went. */
import { readFileSync } from 'node:fs';

const orders = process.argv.slice(2).flatMap((file) => readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))).sort((a, b) => a.o - b.o);
const share = (fights, end) => fights.filter((f) => f[0] === end).length / fights.length;
const sets = (fights, n) => Array.from({ length: Math.floor(fights.length / n) }, (_, k) => fights.slice(k * n, (k + 1) * n));
const pct = (x) => `${(100 * x).toFixed(1)}%`;
const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

// The highest rate that shows `lost` or fewer in `run` one time in twenty: `lossAtMost` of src/core/reckoning.ts.
function atMost(lost, run) {
  if (lost >= run) return 1;
  let [low, high] = [0, 1];
  for (let step = 0; step < 40; step += 1) {
    const p = (low + high) / 2;
    let term = (1 - p) ** run;
    let sum = term;
    for (let k = 1; k <= lost; k += 1) { term *= ((run - k + 1) / k) * (p / (1 - p)); sum += term; }
    if (sum > 0.05) low = p; else high = p;
  }
  return high;
}

console.log('order | real won, turned, lost | trials won, turned, lost | down usual, most in 1000 | z of won | ms a fight');
let chi = 0;
for (const o of orders) {
  const ends = ['w', 't', 'l'];
  const z = ((a, b, n, m) => { const p = (a * n + b * m) / (n + m); return p === 0 || p === 1 ? 0 : (a - b) / Math.sqrt(p * (1 - p) * (1 / n + 1 / m)); })(share(o.real, 'w'), share(o.trial, 'w'), o.real.length, o.trial.length);
  chi += z * z;
  const down = o.real.map((f) => f[1]).sort((a, b) => a - b);
  console.log(`${o.name} (${['third', 'first', 'half', 'never'][o.turn]}) | ${ends.map((e) => pct(share(o.real, e))).join(', ')} | ${ends.map((e) => pct(share(o.trial, e))).join(', ')} | ${down[Math.floor(down.length / 2)]}, ${down.at(-1)} | ${z.toFixed(1)} | ${o.cpu}`);
}
console.log(`\ntrials against real fights: sum of z² ${chi.toFixed(1)} over ${orders.length} orders`);

// An order that always ends the same way flatters any count, so those in doubt are counted apart too.
const doubt = orders.filter((o) => share(o.real, 'w') > 0.01 && share(o.real, 'w') < 0.99);
for (const [name, some] of [['all', orders], ['in doubt', doubt]]) for (const n of [12, 16, 24, 48]) {
  const all = some.flatMap((o) => sets(o.trial, n).map((set) => ({ o, lost: set.filter((f) => f[0] === 'l').length, won: set.filter((f) => f[0] === 'w').length, most: Math.max(...set.map((f) => f[1])), mostGone: Math.max(...set.map((f) => f[2])) })));
  const near = all.filter((s) => Math.abs(s.won / n - share(s.o.real, 'w')) <= 2 / 12).length / all.length;
  const clean = all.filter((s) => s.lost === 0);
  const covered = all.filter((s) => share(s.o.real, 'l') <= atMost(s.lost, n)).length / all.length;
  const allWon = all.filter((s) => s.won === n);
  console.log(`\n${n} trials, ${name}: ${some.length} orders, ${all.length} screens`);
  console.log(`  won within two in twelve of the truth: ${pct(near)}`);
  console.log(`  no trial lost: ${clean.length} screens; really lost ${pct(mean(clean.map((s) => share(s.o.real, 'l'))))} on average, ${pct(Math.max(0, ...clean.map((s) => share(s.o.real, 'l'))))} at most; one in 20 or worse on ${pct(clean.filter((s) => share(s.o.real, 'l') >= 0.05).length / Math.max(1, clean.length))} of them`);
  console.log(`  all won: ${allWon.length} screens; really not won ${pct(mean(allWon.map((s) => 1 - share(s.o.real, 'w'))))} on average, ${pct(Math.max(0, ...allWon.map((s) => 1 - share(s.o.real, 'w'))))} at most`);
  console.log(`  "one in so many may be lost" holds: ${pct(covered)}`);
  console.log(`  more struck down than in the worst trial: ${pct(mean(all.map((s) => s.o.real.filter((f) => f[1] > s.most).length / s.o.real.length)))} of real fights, more not home: ${pct(mean(all.map((s) => s.o.real.filter((f) => f[2] > s.mostGone).length / s.o.real.length)))}`);
  for (const [from, to] of [[0, 0], [0.001, 0.1], [0.1, 0.34], [0.34, 0.67], [0.67, 0.999], [1, 1]]) {
    const shown = all.filter((s) => s.lost / n >= from && s.lost / n <= to && !(from > 0 && s.lost / n === from && from !== 1));
    if (shown.length > 0) console.log(`  shown lost ${pct(mean(shown.map((s) => s.lost / n)))} (${shown.length} screens): really lost ${pct(mean(shown.map((s) => share(s.o.real, 'l'))))}`);
  }
}
