/**
 * What a batch of animal changes does where the sweep does not look (t-raid-cost): the sweep's fortresses all stand in
 * a temperate forest and keep no count of what animals take. BATCH_WATCH=cold plays the wildlife instrument's year in
 * tundra and alpine, BATCH_WATCH=hall the sweep's own three years with the habits' acts and the rats counted. Run it on
 * the base and on the branch: `-f suite=perf -f file=test/perf/batch_watch_probe.test.ts -f perf_filter="batch watch"`.
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { playWildlifeYear } from './wildlife_year_fixture';
import { runThreeYearsSeed } from './three_years_seeds.test';

const MODE = process.env['BATCH_WATCH'] ?? '';
const list = (key: string, fallback: string): string[] => (process.env[key] ?? fallback).split(',');
const write = (row: unknown): void => {
  mkdirSync('out', { recursive: true });
  appendFileSync('out/batch-watch.jsonl', JSON.stringify(row) + '\n');
};

/** The habits' acts by species, act and thing, and the notices of vermin. */
function counter(): { acts: Record<string, number>; see: (e: GameEvent) => void } {
  const acts: Record<string, number> = {};
  const add = (k: string, n = 1): void => { acts[k] = (acts[k] ?? 0) + n; };
  return { acts, see: (e) => {
    const type: string = e.type;
    if (type === 'HabitActed') add(`${String(e['species'])}:${String(e['act'])}:${String(e['itemType'] ?? e['of'] ?? '?')}`, Number(e['count'] ?? 1));
    else if (type === 'VerminSeen' || type === 'VerminKilled') add(`${type}:${String(e['species'])}`);
  } };
}

describe('batch watch', () => {
  for (const biome of list('BATCH_BIOMES', 'tundra,alpine')) for (const n of [1, 2, 3, 4]) for (const shift of list('BATCH_SHIFTS', '0,1,2,3').map(Number)) {
    it.runIf(MODE === 'cold')(`${biome} ${n} at ${shift}`, () => {
      const { acts, see } = counter();
      let on = false;
      const t0 = Date.now();
      const y = playWildlifeYear(`wildlife-${biome}-${n}`, biome, { shift, lenient: true, observe: (game) => {
        // The opening's crops do not grow there, and a first run starved nearly every hall: the dwarves are kept fed, so that the animals and the cold are what is left.
        const dwarves = game.world.scheduler.byId('10') as unknown as { setNeed(id: number, need: string, value: number): void };
        for (const id of game.world.entities.with(C.Needs)) if (game.world.entities.get(id, C.Creature)?.faction === 'fortress') { dwarves.setNeed(id, 'hunger', 0); dwarves.setNeed(id, 'thirst', 0); }
        if (on) return;
        on = true;
        game.world.onEvents((batch) => { for (const e of batch) see(e); });
      } });
      write({ mode: MODE, biome, seed: n, shift, living: y.living, arrivals: y.arrivals, days: y.tick / TICKS_PER_DAY, deaths: y.deaths, livestockLost: y.livestockLost, starving: y.starving, spawns: y.spawns, stocks: y.stocks, acts, ms: Date.now() - t0 });
    }, 1_800_000);
  }
  for (const run of list('BATCH_RUNS', 'three-years-p0-1@0,three-years-p0-3@0,three-years-p0-5@0,three-years-p2-1@0,three-years-p2-4@0')) {
    it.runIf(MODE === 'hall')(`hall ${run}`, () => {
      const [seed, shift] = run.split('@') as [string, string];
      const { acts, see } = counter();
      const rats: number[] = [];
      const t0 = Date.now();
      const r = runThreeYearsSeed(seed, Number(/-p(\d)/.exec(seed)![1]), Number(shift), (w) => {
        const rat = w.game.registry.table<{ id: string }>('creatures').rows.findIndex((row) => row.id === 'rat');
        w.game.world.onEvents((batch) => {
          for (const e of batch) {
            see(e);
            if (e.type === 'DayPassed') rats.push(w.game.world.entities.with(C.Wild).filter((id) => w.game.world.entities.get(id, C.Creature)?.species === rat).length);
          }
        });
      });
      write({ mode: MODE, run, living: r.y3Pop, deaths: r.dwarfDeaths, meals: r.mealsEaten, acts, ratsMean: rats.reduce((a, b) => a + b, 0) / Math.max(1, rats.length), ratsMax: Math.max(0, ...rats), ms: Date.now() - t0 });
    }, 3_600_000);
  }
});
