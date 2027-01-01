/** NOT FOR MASTER: who blocks jobs as unreachable, and why: node blocked.mjs <save> <ticks>. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { Pathfinder } from '@core/pathfinding';
import { JobBoard } from '@systems/jobs/board';
const [path = '', ticks = '1200'] = process.argv.slice(2);
const g = (await loadGame(readFileSync(path))).game;
const e = g.world.entities; const m = g.world.map; const pathing = g.world.readers.pathing;
const xyz = (t: number): string => (t < 0 || t === undefined ? '-' : `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}`);
const board = (g.world.scheduler.byId('11') as any).board; const B = JobBoard.prototype as any;
const tally = (title: string, rows: Iterable<string>, n = 25): void => { const c = new Map<string, number>(); for (const r of rows) c.set(r, (c.get(r) ?? 0) + 1); console.log(`-- ${title}`); for (const [k, v] of [...c].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`${String(v).padStart(6)}  ${k}`); };
const look = (): void => {
  const jobs = [...board.jobs.values()] as any[];
  tally(`t${g.tick} alert ${(g.world.fortress as any).alert}: jobs`, jobs.map((j) => `${j.state} ${j.blockedReason ?? ''}`));
  tally('blocked unreachable', jobs.filter((j) => j.blockedReason === 'unreachable' && j.state === 'blocked').map((j) => `${board.typeId(j)} problem now ${board.openProblem(j)} failedWalk ${j.failedWalk === true} path ${board.workers().some((w: number) => board.hasReachableStand(j, w))}`));
  tally('workers', board.workers().map((w: number) => `label ${pathing.labelOf(board.workerTile(w), 'walker')} pocket ${board.pocketOf(board.workerTile(w))} ${e.get(w, C.Brain)?.behavior}/${e.get(w, C.Brain)?.activity} down ${board.isDown(w)}`));
};
look();
const un: string[] = []; const fails: string[] = []; const opened: string[] = [];
const unclaim = B.unclaim;
B.unclaim = function (j: any, reason: string, to: any, item: any) {
  if (reason === 'unreachable') un.push(`${this.typeId(j)} by ${j.workerId} at ${xyz(this.workerTile(j.workerId))} to ${to === null ? 'null' : xyz(to ?? -1)} ${item ? 'item' : ''} apart ${to > 0 ? this.labelsApart(j.workerId, to) : '-'} state ${j.state}`);
  return unclaim.call(this, j, reason, to, item);
};
const P = Pathfinder.prototype as any; const fail = P.fail;
P.fail = function (r: any, why: string) {
  if (e.has(r.entity, C.Labors)) fails.push(`${why} ${r.urgency} ${r.entity} ${xyz(r.from)} to ${xyz(r.to)} expanded ${r.expanded} labels ${pathing.reachable(r.from, r.to, r.cls)} far ${r.far} past ${r.pastBeasts} passableTo ${pathing.passable(r.to, r.cls, r.mover)}`);
  return fail.call(this, r, why);
};
g.world.onEvents((b: readonly any[]) => { for (const x of b) if (x.type === 'JobUnblocked') opened.push(`${x.jobType}`); });
for (let k = 0; k < Number(ticks); k += 1) g.step(1);
tally('unclaimed as unreachable', un); tally('failed ways of dwarves', fails); tally('opened again', opened);
look();
