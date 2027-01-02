/** NOT FOR MASTER: the saved fights by how many who are no soldiers stood outside as the first door gave up: the dead in the whole hall with the door that waits, locks at ten steps, and locks at five. */
import { readdirSync, readFileSync } from 'node:fs';
const load = (dir, f) => { for (const x of readdirSync(dir, { recursive: true }).map(String)) if (/probe-.*\.jsonl$/.test(x)) for (const l of readFileSync(`${dir}/${x}`, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (!r.failed) f(r); } };
const key = (r) => [r.set, r.state, r.way, r.luck].join('|'); const look = new Map(); const arms = new Map();
load('out/run4', (r) => { if (r.out1 !== undefined) look.set(key(r), r); }); load('out/all', (r) => arms.set(`${key(r)}|${r.arm}`, r));
for (const set of ['states', 'forced']) { const T = {};
  for (const [k, r] of look) { if (!k.startsWith(set) || r.firstGave < 0) continue; const a = ['carry', 'both', 'five'].map((x) => arms.get(`${k}|${x}`)); if (a.some((x) => !x)) continue; const n = r.out1.filter((o) => o.g !== 's').length; const b = n === 0 ? '0' : n <= 2 ? '1-2' : n <= 5 ? '3-5' : '6 or more'; const t = T[b] ??= { fights: 0, saves: new Set(), all: [0, 0, 0], others: [0, 0, 0] }; t.fights += 1; t.saves.add(r.state); a.forEach((x, i) => { t.all[i] += x.lost; t.others[i] += x.a + x.c; }); }
  for (const b of ['0', '1-2', '3-5', '6 or more']) if (T[b]) console.log(set, 'outside', b, 'fights', T[b].fights, 'saves', T[b].saves.size, 'all dead: waits/ten/five', T[b].all.join(' / '), ' others', T[b].others.join(' / ')); }
