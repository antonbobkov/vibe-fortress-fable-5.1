/**
 * The 2026-12-22 features check: a played fortress saved mid-siege and mid-flight plays on as the
 * unbroken game. Each seed is the sweep's own three-year script (`runThreeYearsSeed`); at the first
 * tick after each of the events below, a load of the game is run beside it for `SAVE_BESIDE` ticks
 * (`save-shadow.ts`: the world hashes equal every tick for 20 ticks and every 100 after), one shadow
 * at a time, each kind once: a ladder raised, a raider over the wall by a ladder, a ladder pushed
 * down, a catapult set and its first stone, a flier's first dive, a roost's colony come. The seed
 * stops once every kind has been seen or at `SAVE_TO_DAY`. Results go to `SAVE_OUT` (JSON).
 * `SAVE_EXTRA`: more event types to save at. `SAVE_SIEGE_DAYS` (comma-separated days): at the start of
 * each, a siege of `SAVE_SIEGE_SIZE` (24) with two ladders and a catapult is put on the threats system's
 * arrivals, unwarned, since the three years' own sieges (year 2) come before the catapult (year 3 at
 * peril 4). Runs with `FEATURES_SAVES=1` and `-t "features 1222 saves"`; `SAVE_RUNS` = `seed@shift;...`.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t_features_1222_saves.test.ts \
 *     -f perf_env="FEATURES_SAVES=1 SAVE_RUNS=three-years-p4-1@0;three-years-p2-1@0 SAVE_OUT=out/saves.json" -f perf_filter="features 1222 saves"
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { TICKS_PER_DAY } from '@core/constants';
import { describeShadow, startShadow, type Shadow, type ShadowResult } from '../scenarios/save-shadow';
import { runThreeYearsSeed } from './three_years_seeds.test';

const RUNS = (process.env['SAVE_RUNS'] ?? 'three-years-p4-1@0').split(';').filter((r) => r !== '').map((r) => {
  const m = /^(.+)@(\d+)$/.exec(r)!;
  return { seed: m[1]!, shift: Number(m[2]) };
});
const BESIDE = Number(process.env['SAVE_BESIDE'] ?? 600);
const TO_DAY = Number(process.env['SAVE_TO_DAY'] ?? 420);
const KINDS: Record<string, (e: Record<string, unknown>) => boolean> = {
  'ladder raised': (e) => e['type'] === 'LadderRaised',
  'over by a ladder': (e) => e['type'] === 'LadderClimbed',
  'ladder pushed': (e) => e['type'] === 'LadderPushed',
  'catapult set': (e) => e['type'] === 'EngineSet',
  'catapult stone': (e) => e['type'] === 'EngineShot',
  'flier dives': (e) => e['type'] === 'FlierSwooped',
  'colony come': (e) => e['type'] === 'AnimalSpawned' && (e['species'] === 'cave_bat' || e['species'] === 'blood_bat'),
};
// `SAVE_EXTRA`: more event types to save at (a smoke test of the probe itself), comma-separated.
for (const type of (process.env['SAVE_EXTRA'] ?? '').split(',').filter((t) => t !== '')) KINDS[type] = (e) => e['type'] === type;

class StopRun extends Error {}

describe('features 1222 saves: a load plays on mid-siege and mid-flight', () => {
  const all: { seed: string; shift: number; day: number; result: Omit<ShadowResult, 'diff' | 'unrestored' | 'unrestoredAfterTick'>; text: string }[] = [];
  for (const run of RUNS) {
    it.runIf(process.env['FEATURES_SAVES'] === '1')(`${run.seed} at shift ${run.shift}`, () => {
      const peril = Number(/-p(\d)-/.exec(run.seed)?.[1] ?? '4');
      const seen = new Set<string>();
      const due: string[] = [];
      try {
        runThreeYearsSeed(run.seed, peril, run.shift, (w) => {
          const world = w.game.world;
          world.onEvents((events) => {
            for (const e of events) {
              for (const [kind, is] of Object.entries(KINDS)) {
                if (seen.has(kind) || !is(e as unknown as Record<string, unknown>)) continue;
                seen.add(kind);
                due.push(kind);
              }
            }
          });
          // A forced siege with ladders and a catapult (the arrival path is the threats system's own).
          const siegeDays = (process.env['SAVE_SIEGE_DAYS'] ?? '').split(',').filter((d) => d !== '').map(Number);
          const threats = world.scheduler.byId('18') as unknown as { pendingArrivals: Record<string, unknown>[]; spec?: { civEdges?: { gloam?: string } } };
          const forced = new Set<number>();
          const forceSieges = (): void => {
            const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
            const at = siegeDays.find((d) => day >= d && !forced.has(d));
            if (at === undefined) return;
            forced.add(at);
            threats.pendingArrivals.push({ kind: 'siege', civ: 'gloam', size: Number(process.env['SAVE_SIEGE_SIZE'] ?? 24), arrivalTick: w.tick + 1,
              edge: threats.spec?.civEdges?.gloam ?? 'n', warningEmitted: true, breakers: ['ladder', 'engine'] });
            console.log(`[features_1222_saves] ${run.seed}@${run.shift} day ${day}: a siege with ladders and a catapult forced`);
          };
          const base = world.step;
          let active: Shadow | null = null;
          world.step = function stepWithShadows(this: typeof world): void {
            // Not while a load runs beside: the shadow would not have it.
            if (active === null) forceSieges();
            if (active === null && due.length > 0) {
              const label = due.shift()!;
              const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
              active = startShadow(w.game, {
                label, ticks: BESIDE, objects: false,
                onDone: (r) => {
                  const text = describeShadow(r);
                  console.log(`[features_1222_saves] ${run.seed}@${run.shift} day ${day}: ${text}`);
                  const { diff: _d, unrestored: _u, unrestoredAfterTick: _a, ...result } = r;
                  all.push({ seed: run.seed, shift: run.shift, day, result, text });
                  active = null;
                },
              });
              // The shadow's step now wraps this one: take this tick through it, so both games step.
              world.step();
              return;
            }
            base.call(world);
            if (active === null && due.length === 0 && (seen.size === Object.keys(KINDS).length || w.tick >= TO_DAY * TICKS_PER_DAY)) throw new StopRun('done');
          };
        });
      } catch (e) {
        if (!(e instanceof StopRun)) throw e;
      }
      console.log(`[features_1222_saves] ${run.seed}@${run.shift}: kinds seen ${[...seen].join(', ') || 'none'}`);
      const out = process.env['SAVE_OUT'];
      if (out !== undefined) {
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, JSON.stringify(all, null, 2) + '\n');
      }
      for (const r of all.filter((x) => x.seed === run.seed && x.shift === run.shift)) {
        expect(r.result.divergedAt, r.text).toBeNull();
        expect(r.result.commandMismatch, r.text).toBeNull();
      }
    });
  }
});
