// NOT FOR MASTER: a seed's two largest halls in peace in years 1 and 3, and its two largest raids; with the saved fixtures.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const [, , out, root] = process.argv;
const rows = readFileSync(`${out}/gen.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.kind === 'save');
const lines = [];
for (const seed of [...new Set(rows.map((r) => r.save.replace(/-(d\d+|raid-.*)$/, '')))]) {
  const of = rows.filter((r) => r.save.startsWith(`${seed}-`));
  const day = (r) => Number(/-d(\d+)$/.exec(r.save)?.[1] ?? 0);
  const big = (list) => list.sort((a, b) => b.dwarves - a.dwarves).slice(0, 3);
  lines.push(...big(of.filter((r) => day(r) > 0 && day(r) <= 112)).slice(0, 2), ...big(of.filter((r) => day(r) > 224)), ...of.filter((r) => r.save.includes('-raid-')).sort((a, b) => b.raiders - a.raiders).slice(0, 2));
}
const fixtures = ['siege-late-p4', 'reference-fortress-furniture', 'reference-fortress'].map((n) => `${root}/test/fixtures/${n}.deepholm`).filter(existsSync);
writeFileSync(`${out}/list.txt`, [...lines.map((r) => `${out}/saves/${r.save}.deepholm`), ...fixtures].join('\n') + '\n');
