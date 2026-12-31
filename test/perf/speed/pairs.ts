/**
 * NOT FOR MASTER: t-speed-1230. One pass over the ticks from a save, each timed; one JSON line to the file given.
 *   node pairs.mjs <save> <calm|hearth|doors|asis> <ticks> <side> <pass> <out.jsonl>
 * calm: the alert lowered first. hearth: raised at tick 100 and lowered at three quarters. doors: the same, with every door and hatch set to lock on it first.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { gameHeader, gameSections, loadGame } from '@app/game-save';
import { writeSave } from '@app/save-manager';
import { worldHash, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';

const [path = '', mode = 'asis', span = '2000', side = '', pass = '0', out = ''] = process.argv.slice(2);
const TICKS = Number(span);
const now = (): number => performance.now();
const open = async (): Promise<HeadlessGame> => (await loadGame(readFileSync(path), { now })).game;
const send = (g: HeadlessGame, cmd: object): unknown => g.world.applyCommand(cmd as never);
function begin(g: HeadlessGame): number {
  if (mode === 'calm') send(g, { type: 'SetAlert', level: 'calm' });
  let doors = 0;
  if (mode === 'doors' || mode === 'drill') for (const id of g.world.entities.with(C.Building)) {
    const b = g.world.entities.get(id, C.Building);
    if (b === undefined || b.state !== 'built') continue;
    const tags = g.registry.table<{ id: string; tags: readonly string[] }>('buildings').byId((b as unknown as { type: string }).type)?.tags ?? g.registry.table<{ id: string; tags: readonly string[] }>('buildings').byIndex((b as unknown as { type: number }).type)?.tags ?? [];
    if (tags.includes('door')) { send(g, { type: 'SetDoorMode', buildingId: id, mode: 'lock_on_alert' }); doors += 1; }
  }
  return doors;
}
function at(g: HeadlessGame, k: number): void {
  // drill: an alarm of 700 ticks every 1,500, for the hashes.
  if (mode === 'drill') { if (k % 1500 === 100) send(g, { type: 'SetAlert', level: 'hearth' }); if (k % 1500 === 800) send(g, { type: 'SetAlert', level: 'calm' }); return; }
  if (mode !== 'hearth' && mode !== 'doors') return;
  if (k === 0) send(g, { type: 'SetAlert', level: 'calm' });
  if (k === 100) send(g, { type: 'SetAlert', level: 'hearth' });
  if (k === Math.floor(TICKS * 0.75)) send(g, { type: 'SetAlert', level: 'calm' });
}
// Warm: the same world played a little, thrown away.
const warm = await open();
begin(warm);
for (let k = 0; k < Math.min(500, TICKS); k += 1) { at(warm, k); warm.step(1); }

const g = await open();
const doors = begin(g);
let parts = new Map<string, number>();
const add = (key: string, ms: number): void => { parts.set(key, (parts.get(key) ?? 0) + ms); };
for (const system of g.world.scheduler.inOrder()) {
  const tick = system.tick.bind(system);
  const handle = system.handle.bind(system);
  system.tick = (ctx: TickContext): void => { const t = now(); tick(ctx); add(system.id, now() - t); };
  system.handle = (event: GameEvent, ctx: TickContext): void => { const t = now(); handle(event, ctx); add(`${system.id}<${event.type}`, now() - t); };
}
const inner = g.world.connectivityPass;
g.world.connectivityPass = (): void => { const t = now(); inner?.(); add('connectivity', now() - t); };
const count = (): number[] => [g.world.entities.with(C.Labors).length, g.world.entities.with(C.Hostile).length, g.world.entities.count];
const first = count();
const ms: number[] = [];
const sum = new Map<string, number>();
const long: [number, number, string][] = [];
for (let k = 0; k < TICKS; k += 1) {
  at(g, k);
  parts = new Map();
  const t = now();
  g.step(1);
  const took = now() - t;
  ms.push(Math.round(took * 100) / 100);
  for (const [key, v] of parts) sum.set(key, (sum.get(key) ?? 0) + v);
  if (took > 16) long.push([k, Math.round(took * 10) / 10, [...parts].filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([key, v]) => `${key} ${v.toFixed(1)}`).join(', ')]);
  if (k % 50 === 49) await new Promise<void>((done) => { setImmediate(done); });
}
const t0 = now();
const sections = gameSections(g);
const t1 = now();
const file = await writeSave(gameHeader(g, 'auto'), sections);
const save = [t1 - t0, now() - t1, file.byteLength];
const mean = ms.reduce((a, b) => a + b, 0) / TICKS;
appendFileSync(out, `${JSON.stringify({ save: basename(path, '.deepholm'), mode, side, pass: Number(pass), doors, first, last: count(), hash: worldHash(g), start: g.world.calendar.tick - TICKS, mean, ms, sum: Object.fromEntries([...sum].filter(([, v]) => v > TICKS / 200).map(([key, v]) => [key, Math.round((v / TICKS) * 1000) / 1000])), long, saved: save })}\n`);
console.log(`${side} ${pass} ${basename(path)} ${mode}: mean ${mean.toFixed(2)}, longest ${Math.max(...ms).toFixed(1)}, ${doors} doors, ${first.join('/')} to ${count().join('/')}`);
