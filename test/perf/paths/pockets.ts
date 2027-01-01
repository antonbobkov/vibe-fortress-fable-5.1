/** NOT FOR MASTER: what the pockets of the forbidden tiles cost: node pockets.mjs <save> <ticks> <out> <side>. */
import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { JobBoard } from '@systems/jobs/board';
const [path = '', ticks = '1200', out = '', side = ''] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game; const B = JobBoard.prototype as any;
const find = B.findPockets; let ms = 0; let n = 0; let cut = 0; let most = 0;
B.findPockets = function () { const t = performance.now(); const r = find.call(this); const d = performance.now() - t; ms += d; most = Math.max(most, d); n += 1; if (r.parts) cut += 1; return r; };
let blocked = 0; let done = 0;
g.world.onEvents((b: readonly any[]) => { for (const e of b) { if (e.type === 'JobBlocked' && e.reason === 'unreachable') blocked += 1; if (e.type === 'JobCompleted') done += 1; } });
const t0 = performance.now(); g.step(Number(ticks)); const all = performance.now() - t0;
const core = g.world.readers.of<any>('03');
const row = { save: basename(path), side, ticks: Number(ticks), forbidden: core.forbiddenTiles().length, finds: n, cut, ms, most, all, perTick: all / Number(ticks), blocked, done, dwarves: g.world.entities.with(C.Labors).length, hash: g.hash() };
appendFileSync(out, `${JSON.stringify(row)}\n`);
