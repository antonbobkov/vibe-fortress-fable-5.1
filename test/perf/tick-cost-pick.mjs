// NOT FOR MASTER: T-1595. Picks the saves: a seed's three of Year 1 nearest 25 dwarves, its three of Year 3 nearest 80, its two largest raids of years 2 and 3.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const [, , out, first, last, root] = process.argv;
const rows = readFileSync(`${out}/gen.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.kind === 'save');
const pick = (side) => {
  const mine = rows.filter((r) => r.side === side);
  const lines = [];
  for (const seed of [...new Set(mine.map((r) => r.save.replace(/-(d\d+|raid-.*)$/, '')))]) {
    const of = mine.filter((r) => r.save.startsWith(`${seed}-`));
    const day = (r) => Number(/-d(\d+)$/.exec(r.save)?.[1] ?? 0);
    const near = (list, n) => list.sort((a, b) => Math.abs(a.dwarves - n) - Math.abs(b.dwarves - n)).slice(0, 3);
    const raids = of.filter((r) => r.save.includes('-raid-')).sort((a, b) => b.raiders - a.raiders).slice(0, 2);
    lines.push(...near(of.filter((r) => !r.save.includes('raid') && day(r) <= 112), 25), ...near(of.filter((r) => !r.save.includes('raid') && day(r) > 224), 80), ...raids);
  }
  return lines.map((r) => `${out}/saves/${side}/${r.save}.deepholm`);
};
const fixtures = ['siege-late-p4', 'reference-fortress-furniture'].map((n) => `${root}/test/fixtures/${n}.deepholm`).filter(existsSync);
writeFileSync(`${out}/list-old.txt`, [...pick(first), ...fixtures].join('\n') + '\n');
writeFileSync(`${out}/list-new.txt`, last === first ? '' : pick(last).join('\n') + '\n');
