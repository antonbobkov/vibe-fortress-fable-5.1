/** NOT FOR MASTER: node walk.mjs <save> <mode> <from> <ticks> <who>: who sends a creature where, by the callers of walkTo. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', mode = 'plain', from = '0', n = '6', whoArg = '0'] = process.argv.slice(2); const who = Number(whoArg);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const m = g.world.map;
const xyz = (t: number): string => (t < 0 ? '-' : `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`); let last = ''; let k = 0;
const send = (c: object): any => g.world.applyCommand(c as never);
const mv = g.world.services.movement as any; const old = mv.walkTo.bind(mv);
mv.walkTo = (id: number, t: number, ...a: unknown[]) => { const r = old(id, t, ...a); if (id === who && k >= Number(from)) { const line = `${xyz(t)} ${r} ${new Error().stack!.split('\n').slice(2, 6).map((l) => l.trim().replace(/^at /, '').replace(/\(.*\/([^/]+)\)$/, '$1')).join(' < ')}`; const p = e.get(who, C.Position) as any; const h = e.get(who, C.Hostile) as any; if (line !== last) console.log(k, `at ${p.x},${p.y},${p.z}`, h ? `${h.role} ${h.behaviorState}` : '', line); last = line; } return r; };
for (; k < Number(from) + Number(n); k += 1) {
  if (mode !== 'plain' && k === 100) send({ type: 'SetAlert', level: 'hearth' });
  if ((mode === 'hearth' && k === 1300) || (mode === 'keep' && k === 700)) send({ type: 'SetAlert', level: 'calm' });
  g.step(1);
}
