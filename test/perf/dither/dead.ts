/** NOT FOR MASTER: node dead.mjs <save> <mode> <ticks>: who dies, of what, when. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', mode = 'plain', n = '6000'] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const send = (c: object): any => g.world.applyCommand(c as never);
const abouts = g.world.readers.has('18') ? g.world.readers.of<any>('18') : null; let k = 0; const alive = (): number => e.with(C.Labors).length;
g.world.onEvents((ev) => { for (const x of ev as any[]) { if (x.type === 'CreatureDied' && x.faction === 'fortress' || (x.type === 'CreatureDied' && e.get(x.id, C.Labors) !== undefined)) { const s = e.get(x.id, C.Soldier) as any; const kl = x.killerId ? e.get(x.killerId, C.Creature) as any : null; const p = e.get(x.id, C.Position) as any; const b = e.get(x.id, C.Brain) as any; console.log(k, 'died', x.id, x.cause, 'by', kl ? g.registry.table<any>('creatures').byIndex(kl.species).id : x.killerId, s ? `soldier duty ${s.onDuty}` : '', b?.behavior, b?.activity, p ? `${p.x},${p.y},${p.z}` : '', 'alive', alive()); } else if (/Raid|Siege|Party|Alert|Breach|DoorBroken|WallB/.test(x.type)) console.log(k, x.type, JSON.stringify(x).slice(0, 160)); } });
for (; k < Number(n); k += 1) {
  if (mode !== 'plain' && k === 100) send({ type: 'SetAlert', level: 'hearth' });
  if ((mode === 'hearth' && k === 1300) || (mode === 'keep' && k === 700)) send({ type: 'SetAlert', level: 'calm' });
  if (mode === 'keep' && k % 50 === 10) for (const c of [1, 2, 3]) if (abouts?.aboutInCavern?.(c).length > 0 && !abouts.keptOutOf().includes(c)) send({ type: 'KeepOutOfCavern', cavern: c, on: true });
  g.step(1);
}
console.log('alive', alive());
