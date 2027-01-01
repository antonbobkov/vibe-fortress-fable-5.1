/** NOT FOR MASTER: node speed.mjs <save> <mode> <ticks> <out> <side> <pass>: ms of each tick, of all and of systems 10 and 11, and the world hash at the end. `hearth`: the alert from tick 20. */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { worldHash } from '@app/headless';
const [path = '', mode = 'plain', n = '1000', out = '', side = '', pass = '0'] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game; const t: number[] = []; const own = { '10': 0, '11': 0 } as Record<string, number>; const part: Record<string, number[]> = { '10': [], '11': [] };
for (const id of ['10', '11']) { const s = g.world.scheduler.byId(id) as any; const tick = s.tick.bind(s); s.tick = (c: unknown) => { const a = performance.now(); tick(c); own[id]! += performance.now() - a; }; }
for (let k = 0; k < Number(n); k += 1) {
  if (mode === 'hearth' && k === 20) g.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
  own['10'] = 0; own['11'] = 0; const a = performance.now(); g.step(1); t.push(+(performance.now() - a).toFixed(3)); for (const id of ['10', '11']) part[id]!.push(+own[id]!.toFixed(3));
}
appendFileSync(out, `${JSON.stringify({ side, save: basename(path, '.deepholm'), mode, pass: Number(pass), hash: worldHash(g), t, s10: part['10'], s11: part['11'] })}\n`);
