/**
 * NOT FOR MASTER: the world's hash every 50 ticks over drills of the alarm: node drill.mjs <save> <ticks> <plain|doors> <needs: 0|1> <out file>
 * An alarm of 300 to 700 ticks, again and again; with `needs` each fifth dwarf is made thirsty and each seventh hungry (past the want, past
 * the mark, critical in turn) as each alarm sounds. Also counted: what the errands for drink and food were, with a foe about and without.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { worldHash } from '@app/headless';
import { C } from '@core/components';
import { Activities } from '@systems/dwarves/activities';
const [path = '', ticks = '3000', mode = 'plain', needs = '0', out = '', side = ''] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game;
const send = (c: object): unknown => g.world.applyCommand(c as never);
const e = g.world.entities;
if (mode === 'doors') {
  const table = g.registry.table<{ id: string; tags: readonly string[] }>('buildings');
  for (const id of e.with(C.Building)) { const b = e.get(id, C.Building) as any; if (b.state === 'built' && table.byIndex(b.type)?.tags.includes('door')) send({ type: 'SetDoorMode', buildingId: id, mode: 'lock_on_alert' }); }
}
const did = new Map<string, number>(); const A = Activities.prototype as any; const start = A.start;
A.start = function (ctx: any, id: number, need: string, ...rest: any[]) {
  const r = start.call(this, ctx, id, need, ...rest);
  if (need === 'hunger' || need === 'thirst') { const k = `${need}${this.foeGround(ctx) !== null ? ' foe' : ''}${r ? ' goes' : ' none'}`; did.set(k, (did.get(k) ?? 0) + 1); }
  return r;
};
const hashes: string[] = []; let alarms = 0;
for (let k = 0; k < Number(ticks); k += 1) {
  if (k === 0) send({ type: 'SetAlert', level: 'calm' });
  const phase = k % 1000;
  if (phase === 100) {
    if (needs === '1') e.with(C.Labors).forEach((id: number, n: number) => {
      const now = e.get(id, C.Needs) as any; if (now === undefined) return;
      const level = [54, 62, 70, 90][(n + alarms) % 4]!;
      if (n % 5 === 0) e.add(id, C.Needs, { ...now, thirst: level }); else if (n % 7 === 0) e.add(id, C.Needs, { ...now, hunger: level });
    });
    send({ type: 'SetAlert', level: 'hearth' }); alarms += 1;
  }
  if (phase === 400 + 300 * (alarms % 2)) send({ type: 'SetAlert', level: 'calm' });
  g.step(1);
  if (k % 50 === 49) hashes.push(worldHash(g).slice(0, 12));
}
const row = { save: basename(path, '.deepholm'), mode, needs, alarms, hostile: e.with(C.Hostile).length, dwarves: e.with(C.Labors).length, did: Object.fromEntries(did), hashes };
appendFileSync(out, `${JSON.stringify({ side, ...row })}\n`);
console.log(side, row.save, mode, needs, 'alarms', alarms, 'last', hashes.at(-1), JSON.stringify(row.did));
