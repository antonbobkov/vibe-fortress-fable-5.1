/**
 * Two trees of the long halls side by side (`test/perf/long_halls.test.ts`), by seed: what each year was like, and who died of what.
 *
 *   node scripts/halls-compare.mjs <folder> <tree> <folder> <tree> [seeds, comma-separated] [--years=<n>] [--short]
 *
 * `--years` counts the first n years only, so that halls of six years are set beside halls of nine; `--short` prints the first table alone.
 * In that table a figure is all its halls' together (all the dead over all the years the halls stood), so a hall that fell early counts for what it lived.
 *
 * A folder is what `gh run download` made of a Measure run; a tree is `new` or the start of a commit's id, as its games name it.
 * The change is the mean over the pairs, with the middle 95 of 100 of 10,000 draws of whole halls.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const flags = process.argv.slice(2).filter((x) => x.startsWith('--'));
const [dirA, treeA, dirB, treeB, only = ''] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const FIRST = Number(flags.find((x) => x.startsWith('--years='))?.slice(8) ?? 99);
const DAYS = 112;
if (treeB === undefined) { console.error('usage: node scripts/halls-compare.mjs <folder> <tree> <folder> <tree> [seeds]'); process.exit(1); }

/** The hall as it was after its first years. */
function cut(h) {
  if (h.span <= FIRST) return h;
  const out = { ...h, span: FIRST, deaths: h.deaths.filter(([day]) => day < FIRST * DAYS + 1), raids: h.raids.filter((r) => r.day < FIRST * DAYS + 1), sprung: (h.sprung ?? []).filter((s) => (typeof s === 'number' ? s : s.tick / 1200 + 1) < FIRST * DAYS + 1) };
  for (const key of ['years', 'folkYears', 'madeYears', 'tradeYears', 'jobsYears']) if (h[key] !== undefined) out[key] = h[key].slice(0, FIRST);
  if (h.events?.JobCompleted !== undefined) out.events = { ...h.events, JobCompleted: h.events.JobCompleted.slice(0, FIRST) };
  return out;
}

function load(dir, tree) {
  const halls = new Map();
  for (const file of readdirSync(dir, { recursive: true }).map(String)) {
    const m = /^bot_three-years-(.+)_(\d)_(\d+)_(\w+)\.json$/.exec(basename(file));
    if (m === null || !m[4].startsWith(tree) || (only !== '' && !only.split(',').includes(m[1]))) continue;
    halls.set(m[1], cut({ peril: Number(m[2]), span: Number(m[3]), ...JSON.parse(readFileSync(join(dir, file), 'utf8')) }));
  }
  return halls;
}

const mean = (list) => list.reduce((s, x) => s + x, 0) / Math.max(1, list.length);
let state = 1;
const chance = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
function interval(diffs) {
  const draws = Array.from({ length: 10000 }, () => mean(diffs.map(() => diffs[Math.floor(chance() * diffs.length)]))).sort((a, b) => a - b);
  return [draws[250], draws[9749]];
}
const show = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));

/** Deaths within four days of what came last: an ambush, or a raid or a siege. */
function deathsOf(hall) {
  const comings = [...hall.raids.filter((r) => r.kind === 'raid' || r.kind === 'siege').map((r) => [r.day, 'raid']),
    ...(hall.sprung ?? []).map((s) => [typeof s === 'number' ? s : s.tick / 1200 + 1, 'ambush'])].sort((a, b) => a[0] - b[0]);
  const out = { all: 0, ambush: 0, 'ambush, soldiers': 0, raid: 0, 'raid, soldiers': 0, other: 0 };
  for (const [day, , , soldier] of hall.deaths) {
    const last = comings.filter(([d]) => d <= day && day - d <= 4).at(-1)?.[1] ?? 'other';
    out.all += 1;
    out[last] += 1;
    if (soldier === true && last !== 'other') out[`${last}, soldiers`] += 1;
  }
  return out;
}

const a = load(dirA, treeA), b = load(dirB, treeB);
const seeds = [...a.keys()].filter((s) => b.has(s)).sort();
if (seeds.length === 0) { console.error('no pairs'); process.exit(1); }
console.log(`${seeds.length} pairs: ${seeds.join(' ')}\n`);

const sumOf = (list, of) => (list ?? []).reduce((s, x) => s + of(x ?? {}), 0);
/** The years a hall stood: to its end, or to the day the last of it died. */
const stood = (h) => Math.min(h.span, h.end === undefined ? h.years.length : h.end / (DAYS * 1200));
/** A hall fell when nobody of it is left. */
const fell = (h) => (h.years.at(-1).pop === 0 ? 1 : 0);
const SAMPLES = (DAYS * 1200) / 250;
const grown = (h) => sumOf(h.folkYears, (f) => f.folk ?? 0) / SAMPLES;
const of = (key) => (h) => sumOf(h.folkYears, (f) => f[key] ?? 0) / SAMPLES;
const died = (...causes) => (h) => h.deaths.filter(([, cause]) => causes.includes(cause)).length;
const one = () => 1;
const endOf = (year) => [(h) => (h.years[year - 1]?.wealth ?? 0) / 1000, one];
const SHORT = [
  ['Dead a hall a year', (h) => h.deaths.length, stood], ['Dead a hundred dwarf-years', (h) => h.deaths.length * 100, grown],
  ['in an ambush, a hall a year', (h) => deathsOf(h).ambush, stood], ['in a raid or siege', (h) => deathsOf(h).raid, stood], ['other dead', (h) => deathsOf(h).other, stood],
  ['soldiers among the dead', (h) => h.deaths.filter((d) => d[3] === true).length, stood], ['dead of hunger or thirst', died('starvation', 'thirst'), stood],
  ['Halls that fell, in 100', (h) => fell(h) * 100, one], ['Dwarves at the end', (h) => h.years.at(-1).pop, one],
  ['Things made a dwarf a year', (h) => sumOf(h.madeYears, (m) => Object.values(m).flat().reduce((s, x) => s + x, 0)), grown],
  ['Jobs done a dwarf a year, no hauls', (h) => jobs(h, (k) => !/^haul_/.test(k)), grown], ['Hauls a dwarf a year', (h) => jobs(h, (k) => /^haul_/.test(k)), grown],
  ['At work, %', (h) => of('at work')(h) * 100, grown], ['Idle, %', (h) => of('at idle')(h) * 100, grown],
  ['Critically hungry, %', (h) => of('hungry')(h) * 100, grown], ['Critically thirsty, %', (h) => of('thirsty')(h) * 100, grown],
  ['Mood', of('mood'), grown], ['Pain', of('pain'), grown],
  ['Wealth in Year 3, thousands', ...endOf(3)], ['Wealth in Year 6', ...endOf(6)], ['Wealth in Year 9', ...endOf(9)],
  ['Meals in store at the end', (h) => Object.entries(h.years.at(-1).stock ?? {}).reduce((x, [type, n]) => x + (/_meal$/.test(type) ? n : 0), 0), one],
  ['Drink in store at the end', (h) => h.years.at(-1).stock?.drink ?? 0, one],
  ['Ambushes a hall a year', (h) => (h.sprung ?? []).length, stood], ['Raids and sieges', (h) => h.raids.filter((r) => r.kind === 'raid' || r.kind === 'siege').length, stood],
  ['Raiders in them', (h) => h.raids.filter((r) => r.kind === 'raid' || r.kind === 'siege').reduce((s, r) => s + r.size, 0), stood],
];
function short() {
  console.log(`| All ${seeds.length} pairs | ${treeA.slice(0, 9)} | ${treeB.slice(0, 9)} | change (95 in 100) | in percent |\n|---|---|---|---|---|`);
  for (const [name, top, bottom] of SHORT) {
    const rows = seeds.map((s) => [top(a.get(s)), bottom(a.get(s)), top(b.get(s)), bottom(b.get(s))]);
    const at = (list) => { const t = [0, 0, 0, 0]; for (const r of list) for (let k = 0; k < 4; k += 1) t[k] += r[k]; return [t[0] / t[1], t[2] / t[3]]; };
    const [x, y] = at(rows);
    if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) continue;
    const draws = Array.from({ length: 4000 }, () => at(rows.map(() => rows[Math.floor(chance() * rows.length)])));
    const range = (f) => { const d = draws.map(f).sort((p, q) => p - q); return [d[100], d[3899]]; };
    const [low, high] = range(([p, q]) => q - p);
    const [lowP, highP] = range(([p, q]) => (q / p - 1) * 100);
    console.log(`| ${name} | ${show(x)} | ${show(y)} | ${show(y - x)} (${show(low)} to ${show(high)})${low > 0 || high < 0 ? ' *' : ''} | ${((y / x - 1) * 100).toFixed(0)}% (${lowP.toFixed(0)} to ${highP.toFixed(0)}) |`);
  }
  const tens = [0, 10, 20, 30, 40, 50, 60, 70, 80].map((n) => [n, seeds.map((s) => [a.get(s).pace?.[n], b.get(s).pace?.[n]]).filter(([p, q]) => p?.[0] >= 5000 && q?.[0] >= 5000).map(([p, q]) => Math.log((q[1] / q[0]) / (p[1] / p[0])))]);
  console.log('\n| Time a tick, dwarves in the hall | pairs | change (95 in 100) |\n|---|---|---|');
  for (const [n, logs] of tens) if (logs.length > 3) { const [low, high] = interval(logs); const pc = (v) => `${((Math.exp(v) - 1) * 100).toFixed(0)}%`; console.log(`| ${n} to ${n + 9} | ${logs.length} | ${pc(mean(logs))} (${pc(low)} to ${pc(high)}) |`); }
}

const row = (name, of) => {
  const pairs = seeds.map((s) => [of(a.get(s)), of(b.get(s))]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (pairs.length === 0) return;
  const [low, high] = interval(pairs.map(([x, y]) => y - x));
  console.log(`| ${name} | ${show(mean(pairs.map((p) => p[0])))} | ${show(mean(pairs.map((p) => p[1])))} | ${show(mean(pairs.map(([x, y]) => y - x)))} (${show(low)} to ${show(high)}) |`);
};
const jobs = (h, kinds) => sumOf(h.jobsYears, (j) => Object.entries(j).reduce((x, [kind, n]) => x + (kinds(kind) ? n : 0), 0));
short();
if (flags.includes('--short')) process.exit(0);
const years = Math.max(...seeds.map((s) => a.get(s).span));
const head = (title) => console.log(`\n### ${title}\n\n| | ${treeA} | ${treeB} | change (95 in 100) |\n|---|---|---|---|`);

head('Deaths a hall');
for (const key of Object.keys(deathsOf(a.get(seeds[0])))) row(key, (h) => deathsOf(h)[key]);
for (const [name, of] of [
  ['Dwarves', (y) => y.pop], ['Wealth, thousands', (y) => y.wealth / 1000], ['Renown', (y) => y.renown], ['Tick, ms', (y) => y.ms], ['Save, KB', (y) => y.packed / 1000],
]) {
  head(name);
  for (let y = 0; y < years; y += 1) row(`Year ${y + 1}`, (h) => (h.years[y] === undefined ? NaN : of(h.years[y])));
}
const share = (key) => (h) => (h.folkYears === undefined ? NaN : mean(h.folkYears.map((f) => (f[key] ?? 0) / f.folk)));
head('Grown dwarves, all years');
for (const key of ['mood', 'pain', 'in pain', 'in much pain', 'in pain, no wound', 'at work', 'at need', 'at idle', 'at duty', 'at patient', 'at social']) row(key, share(key));
const sum = (list, of) => (list === undefined ? NaN : list.reduce((s, x) => s + of(x ?? {}), 0));
head('Goods and trade, all years');
row('Traded away, thousands', (h) => sum(h.tradeYears, (t) => (t.given ?? 0) / 1000));
row('Bought, thousands', (h) => sum(h.tradeYears, (t) => (t.taken ?? 0) / 1000));
row('Things crafted', (h) => sum(h.madeYears, (m) => Object.values(m).flat().reduce((s, x) => s + x, 0)));
row('Masterworks crafted', (h) => sum(h.madeYears, (m) => Object.values(m).reduce((s, q) => s + (q[5] ?? 0), 0)));
row('Jobs done', (h) => sum(h.events.JobCompleted, (x) => (typeof x === 'number' ? x : 0)));
const HAULS = /^haul_/;
const DIGS = new Set(['dig', 'channel', 'carve_stairs', 'carve_ramp']);
head('Jobs, all years');
row('hauls', (h) => jobs(h, (k) => HAULS.test(k)));
row('all other jobs', (h) => jobs(h, (k) => !HAULS.test(k)));
row('tiles dug', (h) => jobs(h, (k) => DIGS.has(k)));
for (const kind of [...new Set(seeds.flatMap((s) => [a.get(s), b.get(s)].flatMap((h) => (h.jobsYears ?? []).flatMap((j) => Object.keys(j ?? {})))))].sort()) row(kind, (h) => jobs(h, (k) => k === kind));
const doing = [...new Set(seeds.flatMap((s) => [a.get(s), b.get(s)].flatMap((h) => (h.folkYears ?? []).flatMap((f) => Object.keys(f ?? {})))))].filter((k) => k.startsWith('doing '));
head('What the grown do at work, share of all their time');
for (const key of doing.sort()) row(key.slice(6), share(key));
for (const [name, key] of [['Idle', 'at idle'], ['At work', 'at work']]) {
  head(`${name}, share of the grown`);
  for (let y = 0; y < years; y += 1) row(`Year ${y + 1}`, (h) => (h.folkYears?.[y] === undefined ? NaN : (h.folkYears[y][key] ?? 0) / h.folkYears[y].folk));
}
const units = (y, of) => (y.stock === undefined ? NaN : Object.entries(y.stock).reduce((x, [type, n]) => x + (of(type) ? n : 0), 0));
for (const [name, of] of [['Meals in store', (y) => units(y, (t) => /_meal$/.test(t))], ['Drink in store', (y) => units(y, (t) => t === 'drink')],
  ['Loose things, no stone', (y) => y.loose?.other ?? NaN], ['Loose stones', (y) => y.loose?.stone ?? NaN], ['Rotten things', (y) => units(y, (t) => t === 'rotten')]]) {
  head(name);
  for (let y = 0; y < years; y += 1) row(`Year ${y + 1}`, (h) => (h.years[y] === undefined ? NaN : of(h.years[y])));
}
const last = (h) => h.years.at(-1).worth;
head('Wealth at the end, thousands');
const types = new Map();
for (const s of seeds) for (const h of [a.get(s), b.get(s)]) for (const [type, [made, other]] of Object.entries(last(h)?.types ?? {})) types.set(type, (types.get(type) ?? 0) + made + other);
row('made here', (h) => Object.values(last(h)?.types ?? { x: [NaN] }).reduce((x, t) => x + t[0], 0) / 1000);
row('from elsewhere', (h) => Object.values(last(h)?.types ?? { x: [0, NaN] }).reduce((x, t) => x + t[1], 0) / 1000);
for (const [type] of [...types].sort((x, y) => y[1] - x[1]).slice(0, 16)) row(type, (h) => (last(h) === undefined ? NaN : mean([last(h).types[type]?.[0] ?? 0, last(h).types[type]?.[1] ?? 0]) * 2 / 1000));
console.log('\n### Each hall\n\n| Hall | dead | end | broken rules | partings | open at a raid |\n|---|---|---|---|---|---|');
for (const s of seeds) {
  const of = (f) => `${f(a.get(s))}, ${f(b.get(s))}`;
  console.log(`| ${s} | ${of((h) => h.deaths.length)} | ${of((h) => h.failed?.slice(0, 80) ?? h.years.at(-1).pop)} | ${of((h) => h.findings.length)} | ${of((h) => (h.shadows ?? []).filter((x) => !x.equal).length)} | ${of((h) => h.raids.filter((r) => (r.kind === 'raid' || r.kind === 'siege') && r.way != null).length)} |`);
}
