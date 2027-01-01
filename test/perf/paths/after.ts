/** NOT FOR MASTER: a save played on, no script, by several rolls of chance: node after.mjs <save> <ticks> <out> <side>. */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', ticks = '12000', out = '', side = ''] = process.argv.slice(2);
for (let roll = 0; roll < 8; roll += 1) {
  const g = (await loadGame(readFileSync(path))).game;
  for (let k = 0; k < roll; k += 1) for (const id of ['16', '18'] as const) g.world.rngFor(id).int(0, 99);
  let done = 0; let away = 0; let dead = 0; const blocked = new Set<string>();
  g.world.onEvents((b: readonly any[]) => { for (const e of b) { if (e.type === 'JobCompleted') done += 1; if (e.type === 'JobBlocked' && e.reason === 'unreachable') away += 1; if (e.type === 'CreatureDied' && e.faction === 'fortress') dead += 1; } });
  const t = performance.now(); g.step(Number(ticks));
  void blocked;
  appendFileSync(out, `${JSON.stringify({ save: basename(path), side, roll, done, away, dead, ms: (performance.now() - t) / Number(ticks), dwarves: g.world.entities.with(C.Labors).length, hash: g.hash() })}\n`);
}
