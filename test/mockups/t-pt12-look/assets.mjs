// `node test/mockups/t-pt12-look/assets.mjs <mockupDir> <assetDir>` (not for master): the page's
// pictures, WebP, from the mock-ups' PNGs: each screen at 1280 x 720, each crop at its own size.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const [src, dst] = process.argv.slice(2);
mkdirSync(dst, { recursive: true });
const jobs = [];
const full = (name) => jobs.push({ in: join(src, `${name}.png`), out: join(dst, `${name}.webp`), scale: 2 / 3, quality: 0.72 });
const crop = (name) => jobs.push({ in: join(src, `${name}-crop.png`), out: join(dst, `${name}-crop.webp`), quality: 0.85 });
for (const o of ['now', 'A', 'B', 'C', 'D']) { full(`hill-z1-${o}`); crop(`hill-z1-${o}`); crop(`hill-z2-${o}`); }
for (const o of ['now', 'A', 'B', 'C']) { full(`puddles-z2-${o}`); crop(`puddles-z2-${o}`); crop(`puddles-z1-${o}`); }
for (const o of ['now', 'A', 'B']) { full(`wagon-eve4-${o}`); crop(`wagon-eve4-${o}`); crop(`wagon-night4-${o}`); crop(`wagon-eve2-${o}`); }
full('wagonday-h12-now');
for (const h of ['h8', 'h12', 'h15']) crop(`wagonday-${h}-now`);
for (const o of ['now', 'A', 'B', 'C', 'D']) { for (const p of ['dig', 'build', 'workshop']) full(`panel-${p}-${o}`); crop(`panel-dig-${o}`); }
const list = join(src, 'assets-jobs.json');
writeFileSync(list, JSON.stringify(jobs));
execFileSync('node', ['test/mockups/t-pt12-look/imgtool.mjs', list], { stdio: 'inherit' });
