// `node zoom.mjs dir name x y w h scale opt...` (not for master): the same region of each option's screen, scaled, side by side.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const [dir, name, x, y, w, h, s, ...opts] = process.argv.slice(2);
const jobs = opts.map((o) => ({ in: `${dir}/${name}-${o}.png`, out: `${dir}/zz-${name}-${o}.png`, x: +x, y: +y, w: +w, h: +h, scale: +s }));
writeFileSync(`${dir}/zz-jobs.json`, JSON.stringify(jobs));
execFileSync('node', ['test/mockups/t-look-things/imgtool.mjs', `${dir}/zz-jobs.json`], { stdio: 'inherit' });
execFileSync('node', ['test/mockups/t-look-things/sheet.mjs', `${dir}/zz-${name}.png`, String(Math.min(3, opts.length)), ...opts.map((o) => `${o}=${dir}/zz-${name}-${o}.png`)], { stdio: 'inherit' });
