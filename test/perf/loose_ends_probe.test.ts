/**
 * Four loose ends measured in the sweep's own games (t-loose-ends, 2026-12-24; the fifth, bat roosts, needs no
 * game). Everything here only reads. What counts as a problem was written before the first run:
 *
 * 1. *Build jobs that loop.* A stint is one worker's hold on a build job, from its claim until it is done or let
 *    go; a wasted stint brought no input to the site and did no work. A problem: a job that goes from `working`
 *    back to `travelling` more than twice; or wasted stints that cost more than 3% of the hours dwarves spend on
 *    build jobs; or one cause that costs more than 24 dwarf-hours a game.
 *    (Seen in the first run and looked at since: `waits`, finished walls held by whoever stands on their tile.)
 * 2. *Long walls.* While `LINE_MIN` or more constructions stand unbuilt: who could build, and what they do. A
 *    problem: dwarves with the labor idle or at leisure for more than 10% of their time while a job of the line is open
 *    and nobody holds it; or the work itself under a third of a wall's dwarf-hours (then it is hauling).
 * 3. *Social need.* Its level by the hour, by the size of the hall. A problem: halls of 7 to 12 with the need at 75 (the
 *    mark that sends a dwarf to the hall) or more for over 10% of dwarf-hours, and over twice the share of halls of 25 and more.
 * 5. *New animals.* A problem: any fall in a well's or a brook's use that ends in a dwarf at thirst 85 with a dam
 *    standing; a hostile or a dangerous animal on a dam whose banks no other way joins; a mean tick with a passage on the map over 1.5
 *    times the same game's days around it, or over 10 ms; more than one dwarf in ten games' first two years killed by wargs or
 *    trodden dead, in halls of peril 2 (peril 4 is meant to be hard).
 *
 * `LE_RUNS=<seed>@<shift>[@<biome>[@<days>]],…` plays them, `LE_JOBS` (default 4) at a time, each in a process of its own:
 * `-f suite=perf -f file=test/perf/loose_ends_probe.test.ts -f perf_env="LE_RUNS=three-years-p2-1@0"`. The figures go to
 * `out/loose-ends.jsonl`. `LE_WALL=<day>` orders a line of `WALL_LINE` walls under the sky near the hearth on that day, at
 * the default priority or `LE_WALL_PRIORITY`, for the second question. `LE_HERD=1` lets the saiga in near dwarves.
 * `LE_OLD_WAIT=1` leaves a builder waiting on the site of another's wall, as before 14's rule for it, for a pair. Not part of `npm test`.
 */

import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';
import type { AnimalsSystem } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsSystem } from '@systems/jobs';
import type { TestWorld } from '../scenarios/test-world';
import { LooseEndsWatch } from './loose_ends_watch';

const RUNS = (process.env['LE_RUNS'] ?? '').split(',').filter((x) => x !== '');
const ONE = process.env['LE_ONE'];

const WALL_DAY = Number(process.env['LE_WALL'] ?? '0');
const WALL_PRIORITY = Number(process.env['LE_WALL_PRIORITY'] ?? '5');
const WALL_LINE = 30;

/** The nearest straight run of `WALL_LINE` outdoor tiles to the hearth (or the wagon) that take a wall, ordered as one line. */
function orderLine(w: TestWorld): number {
  const b = w.readers.of<BuildingsReader>('14');
  const home = b.get(b.byTag('hearth')[0] ?? 0) ?? b.get(b.byType('wagon')[0] ?? 0);
  if (home === undefined) return 0;
  const { map } = w;
  const [hx, hy] = [map.xOf(home.origin), map.yOf(home.origin)];
  const fits = (x: number, y: number): number => {
    const z = map.columnSurfaceZ(x, y);
    const t = z < 0 ? -1 : map.index(x, y, z);
    return t >= 0 && b.ghost('wall', t, 0).reason === null && w.readers.pathing.labelOf(t, 'walker') !== 0 ? t : -1;
  };
  let best: number[] = [];
  let bestScore = -Infinity;
  for (let y = 2; y < map.h - 2; y += 1) {
    let run: number[] = [];
    for (let x = 2; x < map.w - 1; x += 1) {
      const t = x < map.w - 2 ? fits(x, y) : -1;
      if (t >= 0) { run.push(t); if (run.length > WALL_LINE) run.shift(); }
      if (t >= 0 && run.length < Math.max(12, best.length)) continue;
      const score = run.length * 100 - Math.abs(y - hy) - Math.abs(x - run.length / 2 - hx);
      if (run.length >= 12 && score > bestScore) { bestScore = score; best = run.slice(); }
      if (t < 0) run = [];
    }
  }
  for (const origin of best) w.submit({ type: 'PlaceBuilding', buildingType: 'wall', origin, orientation: 0, materialChoice: 0, priority: WALL_PRIORITY });
  return best.length;
}

/**
 * A herd comes in 25 tiles or more from any dwarf. No edge of the sweep's 48 × 48 map is that far from the hall (22
 * passages due, none came), and every edge of the game's own 96 × 96 is. So here the herd may come in anywhere.
 */
function letHerdsIn(w: TestWorld): void {
  const { passages } = w.game.world.scheduler.byId('08') as AnimalsSystem;
  const { daily } = passages;
  passages.daily = (host, ...rest) => { daily.call(passages, Object.create(host, { dwarfTiles: { value: () => [] } }) as typeof host, ...rest); };
}

/** 14's builders wait on the sites of one another's walls again. The producers are there from the first tick on. */
function waitAsBefore(w: TestWorld): void {
  const minding = (w.game.world.scheduler.byId('11') as JobsSystem).board.producers.filter((p) => p.waitsOff !== undefined);
  if (minding.length === 0) throw new Error('LE_OLD_WAIT: no producer has waitsOff');
  for (const p of minding) p.waitsOff = () => false;
}

function play(run: string): void {
  const [seed = '', shift = '0', biome = 'temperate_forest', days = String(3 * DAYS_PER_YEAR)] = run.split('@');
  const peril = Number(/-p(\d)/.exec(seed)?.[1] ?? '0');
  const w = threeYearsWorld(seed, peril, undefined, undefined, undefined, biome);
  const watch = new LooseEndsWatch(w);
  if (process.env['LE_HERD'] === '1') letHerdsIn(w);
  const t0 = Date.now();
  let failed = '';
  let line = 0;
  try {
    if (Number(shift) > 0) w.step(Number(shift));
    const state = setupThreeYearsFortress(w);
    if (process.env['LE_OLD_WAIT'] === '1') waitAsBefore(w);
    const total = Number(days) * TICKS_PER_DAY;
    while (w.tick < total) {
      playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, total - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      if (WALL_DAY > 0 && line === 0 && w.tick >= WALL_DAY * TICKS_PER_DAY) line = orderLine(w);
      if (watch.dwarves() === 0) break;
    }
  } catch (e) {
    failed = String((e as Error).stack ?? e).slice(0, 600);
  }
  mkdirSync('out', { recursive: true });
  appendFileSync('out/loose-ends.jsonl', JSON.stringify({ run, seed, peril, shift, biome, days: w.tick / TICKS_PER_DAY, failed, wallLine: line, seconds: Math.round((Date.now() - t0) / 1000), ...watch.figures() }) + '\n');
}

describe('loose ends', () => {
  it.runIf(ONE !== undefined)('one game', () => { play(ONE ?? ''); }, 14_400_000);

  it.runIf(ONE === undefined && RUNS.length > 0)('the games of LE_RUNS', async () => {
    const queue = RUNS.slice();
    const bad: string[] = [];
    const lane = async (): Promise<void> => {
      for (let run = queue.shift(); run !== undefined; run = queue.shift()) {
        const mine = run;
        const code = await new Promise<number>((done) => {
          const p = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/loose_ends_probe.test.ts'], { env: { ...process.env, LE_ONE: mine }, stdio: 'ignore' });
          p.on('close', (c) => { done(c ?? 1); });
        });
        if (code !== 0) bad.push(mine);
      }
    };
    await Promise.all(Array.from({ length: Number(process.env['LE_JOBS'] ?? '4') }, lane));
    expect(bad).toEqual([]);
  }, 17_000_000);
});
