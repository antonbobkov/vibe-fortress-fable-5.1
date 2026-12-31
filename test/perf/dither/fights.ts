/** NOT FOR MASTER: node fights.mjs <save> <mode> <ticks> <out> <side> <seed>: the same siege fought again with other rolls, and who dies of it. */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', mode = 'plain', n = '3000', out = '', side = '', seedArg = '0'] = process.argv.slice(2); const seed = Number(seedArg);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const send = (c: object): any => g.world.applyCommand(c as never);
const r = g.world.rngFor('16') as any; for (let k = 0; k < seed; k += 1) r.u32 ? r.u32() : r.next ? r.next() : r.int(0, 9);
const start = e.with(C.Labors).filter((id) => (e.get(id, C.Creature) as any)?.faction === 'fortress'); const dead: Record<string, number> = {}; let soldiers = 0; let foes = 0; const here = new Set(start);
g.world.onEvents((ev) => { for (const x of ev as any[]) if (x.type === 'CreatureDied') { if (here.has(x.id)) { dead[x.cause] = (dead[x.cause] ?? 0) + 1; if (squads.has(x.id)) soldiers += 1; } else if (hostile.has(x.id)) foes += 1; } });
const squads = new Set(e.with(C.Squad).flatMap((s) => (e.get(s, C.Squad) as any).members as number[])); const hostile = new Set(e.with(C.Hostile));
for (let k = 0; k < Number(n); k += 1) {
  if (k % 100 === 0) for (const h of e.with(C.Hostile)) hostile.add(h);
  if (mode === 'hearth' && k === 100) send({ type: 'SetAlert', level: 'hearth' }); if (mode === 'hearth' && k === 1300) send({ type: 'SetAlert', level: 'calm' });
  g.step(1);
}
appendFileSync(out, `${JSON.stringify({ side, save: basename(path, '.deepholm'), mode, seed, start: start.length, dead, soldiers, foes, lost: start.filter((id) => !e.alive(id)).length })}\n`);
