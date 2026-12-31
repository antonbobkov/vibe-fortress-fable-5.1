/** NOT FOR MASTER: node aid.mjs <save> <from> <ticks> <soldier>: what sends a soldier on duty to and fro. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', from = '0', n = '6', whoArg = '0'] = process.argv.slice(2); const who = Number(whoArg);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const m = g.world.map;
const xyz = (t: number): string => (t < 0 ? '-' : `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`); let last = '';
for (let k = 0; k < Number(from) + Number(n); k += 1) {
  g.step(1); if (k < Number(from)) continue;
  const r = g.world.readers.of<any>('16'); const sq = r.squadOf(who); const p = e.get(who, C.Position) as any; const aid = r.aidOf(who);
  const v = aid ? e.get(aid.who ?? aid.id ?? 0, C.Position) as any : null;
  const line = `walks ${xyz(g.movement.walkTarget(who))} aid ${JSON.stringify(aid)} ${v ? `${v.x},${v.y},${v.z}` : ''} squad ${sq.mode} ${sq.stance} st ${sq.station === null ? '-' : xyz(sq.station)} orders ${JSON.stringify(sq.orders)} standBy ${JSON.stringify(sq.standBy)} stairEnd ${JSON.stringify(sq.stairEnd)} members ${sq.members.length}`;
  if (line !== last) console.log(k, `at ${p.x},${p.y},${p.z}`, line); last = line;
}
