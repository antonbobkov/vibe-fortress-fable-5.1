/** NOT FOR MASTER: a save played on, no script, by several rolls of chance: node after.mjs <save> <ticks> <out> <side>. */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const [path = '', ticks = '12000', out = '', side = ''] = process.argv.slice(2);
const first = Number(process.env['ROLL'] ?? 0);
for (let roll = first; roll < first + Number(process.env['ROLLS'] ?? 8); roll += 1) {
  const g = (await loadGame(readFileSync(path))).game;
  for (let k = 0; k < roll; k += 1) for (const id of ['16', '18'] as const) g.world.rngFor(id).int(0, 99);
  let done = 0; let away = 0; let dead = 0;
  g.world.onEvents((b: readonly any[]) => { for (const e of b) { if (e.type === 'JobCompleted') done += 1; if (e.type === 'JobBlocked' && e.reason === 'unreachable') away += 1; if (e.type === 'CreatureDied' && e.faction === 'fortress') dead += 1; } });
  const t = performance.now(); let calm = -1;
  // No script: only the alert is called off, as a player does, once no foe is about.
  for (let k = 0; k < Number(ticks); k += 100) {
    g.step(100);
    if (calm < 0 && ![...g.world.entities.with(C.Hostile)].some((id) => g.world.entities.alive(id) && String(g.world.entities.get(id, C.Creature)?.faction).startsWith('hostile') && g.world.entities.get(id, C.Creature)?.faction !== 'hostile:cavern')) { if (g.world.applyCommand({ type: 'SetAlert', level: 'calm' } as never).ok) calm = k; }
  }
  appendFileSync(out, `${JSON.stringify({ save: basename(path), side, roll, calm, done, away, dead, ms: (performance.now() - t) / Number(ticks), dwarves: g.world.entities.with(C.Labors).length, hash: g.hash() })}\n`);
}
