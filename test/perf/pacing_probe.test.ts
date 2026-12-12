/**
 * The pace of a dwarf's day: how long a dwarf goes between sleeps and between meals and drinks, how
 * much of that stretch is work, and what share of its time goes to sleep, eating, drinking, the
 * other needs and work. Plays the three-year fixture's first year (or the homestead year) with every
 * tick watched, from day `PACE_FROM` to day `PACE_DAYS`, and prints one `PACE` line per seed.
 * A measurement, not a gate: it runs only with `PACE_PROBE=1`, e.g.
 *   PACE_PROBE=1 PACE_SEEDS=three-years,three-years-p0-2 PACE_OUT=out/pace npx vitest run -c vitest.perf.config.ts test/perf/pacing_probe.test.ts
 *   PACE_PROBE=1 PACE_SEEDS=homestead npx vitest run -c vitest.perf.config.ts test/perf/pacing_probe.test.ts
 *
 * Buckets, by the dwarf's activity plan and brain each tick: `sleep` (a rest errand, the walk to bed
 * included), `eat` (hunger), `drink` (thirst), `leisure` (social, comfort, joy, a hall sit), `work`
 * (behaviour `work`: a job, hauling included), `other` (idle, duty, flight, a patient). A stretch
 * between sleeps runs from the end of one rest errand to the start of the next; a stretch between
 * meals (or drinks) the same for hunger (thirst); a stretch between body needs from the end of any
 * sleep, meal or drink errand to the start of the next of any of them. Each stretch counts its work
 * ticks.
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { ActivityPlan } from '@systems/dwarves/state';
import type { TestWorld } from '../scenarios/test-world';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld,
} from '../scenarios/three_years_fortress';
import { homesteadYearWorld, runHomesteadYear } from '../scenarios/homestead_year_fortress';

const RUN = process.env['PACE_PROBE'] === '1';
const SEEDS = (process.env['PACE_SEEDS'] ?? 'three-years,three-years-p0-2,three-years-p0-3').split(',');
const OUT = process.env['PACE_OUT'] ?? 'out/pace';
const DAYS = Number(process.env['PACE_DAYS'] ?? 112);
const FROM = Number(process.env['PACE_FROM'] ?? 28);

type Bucket = 'sleep' | 'eat' | 'drink' | 'leisure' | 'work' | 'other';
type Kind = 'sleep' | 'eat' | 'drink' | 'body';
const KINDS: readonly Kind[] = ['sleep', 'eat', 'drink', 'body'];

interface Track {
  errand: Bucket | null;
  /** Tick the last errand of each kind ended, or -1. */
  lastEnd: Record<Kind, number>;
  /** Work ticks since the last errand of each kind ended. */
  workSince: Record<Kind, number>;
}

const med = (a: number[]): number => { if (a.length === 0) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]!; };
const mean = (a: number[]): number => a.length === 0 ? 0 : a.reduce((s, x) => s + x, 0) / a.length;
const r1 = (x: number): number => Math.round(x * 10) / 10;
const r2 = (x: number): number => Math.round(x * 100) / 100;
const hours = (ticks: number): number => r1(ticks / TICKS_PER_HOUR);

function bucketOf(plan: ActivityPlan | undefined, behavior: string | undefined): Bucket {
  if (plan !== undefined) {
    if (plan.need === 'rest') return 'sleep';
    if (plan.need === 'hunger') return 'eat';
    if (plan.need === 'thirst') return 'drink';
    return 'leisure';
  }
  return behavior === 'work' ? 'work' : 'other';
}

function measure(seed: string): void {
  const homestead = seed === 'homestead';
  let w: TestWorld;
  let play: (until: number) => void;
  if (homestead) {
    w = homesteadYearWorld();
    play = () => { try { runHomesteadYear(w); } catch (e) { console.log(`PACE homestead script stopped: ${String(e).slice(0, 200)}`); } };
  } else {
    const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? 0);
    w = threeYearsWorld(seed, peril);
    const state = setupThreeYearsFortress(w);
    play = (until) => {
      while (w.tick < until) {
        playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, until - w.tick));
        checkFortressWorkOrders(w, state); checkFortressRooms(w, state); checkFortressCaveFarm(w, state); checkFortressDefense(w, state);
      }
    };
  }
  const ent = w.game.world.entities;
  const plans = (w.game.world.scheduler.byId('10') as unknown as { activities: { plans: Map<number, ActivityPlan> } }).activities.plans;
  const from = FROM * TICKS_PER_DAY;
  const end = DAYS * TICKS_PER_DAY;
  const tracks = new Map<number, Track>();
  const share: Record<Bucket, number> = { sleep: 0, eat: 0, drink: 0, leisure: 0, work: 0, other: 0 };
  const starts: Record<Bucket, number> = { sleep: 0, eat: 0, drink: 0, leisure: 0, work: 0, other: 0 };
  const gaps: Record<Kind, number[]> = { sleep: [], eat: [], drink: [], body: [] };
  const gapWork: Record<Kind, number[]> = { sleep: [], eat: [], drink: [], body: [] };
  let sleepUse = 0;
  /** Dwarf-ticks on any need errand in its `use` phase (in bed, eating, drinking, sitting, talking). */
  let needUse = 0;
  let meals = 0;
  let drinks = 0;
  w.game.world.onEvents((events) => {
    if (w.tick < from || w.tick > end) return;
    for (const e of events) {
      if (e.type === 'MealEaten') meals += 1;
      else if (e.type === 'DrankAlcohol' || e.type === 'DrankWater' || e.type === 'DrankFromPlant') drinks += 1;
    }
  });
  let dwarfTicks = 0;
  const watch = (): void => {
    if (w.tick < from || w.tick > end) return;
    for (const id of ent.with(C.Labors)) {
      if (ent.get(id, C.Creature)?.faction !== 'fortress') continue;
      const plan = plans.get(id);
      const b = bucketOf(plan, ent.get(id, C.Brain)?.behavior);
      dwarfTicks += 1;
      share[b] += 1;
      if (b === 'sleep' && plan?.phase === 'use') sleepUse += 1;
      if (plan !== undefined && plan.phase === 'use') needUse += 1;
      let t = tracks.get(id);
      if (t === undefined) {
        t = { errand: null, lastEnd: { sleep: -1, eat: -1, drink: -1, body: -1 }, workSince: { sleep: 0, eat: 0, drink: 0, body: 0 } };
        tracks.set(id, t);
      }
      const errand = b === 'work' || b === 'other' ? null : b;
      if (errand !== t.errand) {
        // The errand that ended closes its stretches; the one that starts opens a gap.
        const ended = t.errand;
        if (ended === 'sleep' || ended === 'eat' || ended === 'drink') {
          t.lastEnd[ended] = w.tick; t.workSince[ended] = 0;
          t.lastEnd.body = w.tick; t.workSince.body = 0;
        }
        if (errand !== null) starts[errand] += 1;
        if (errand === 'sleep' || errand === 'eat' || errand === 'drink') {
          for (const k of [errand, 'body'] as const) {
            if (t.lastEnd[k] >= 0) { gaps[k].push(w.tick - t.lastEnd[k]); gapWork[k].push(t.workSince[k]); }
            t.lastEnd[k] = -1;
          }
        }
        t.errand = errand;
      }
      if (b === 'work') for (const k of KINDS) t.workSince[k] += 1;
    }
  };
  const original = w.game.world.step.bind(w.game.world);
  w.game.world.step = () => { original(); watch(); };
  play(end);
  const dwarfDays = dwarfTicks / TICKS_PER_DAY;
  const pct = (n: number): number => r1(100 * n / Math.max(1, dwarfTicks));
  const stretch = (k: Kind): Record<string, number> => ({
    n: gaps[k].length,
    medianHours: hours(med(gaps[k])), meanHours: hours(mean(gaps[k])),
    workMedianHours: hours(med(gapWork[k])), workMeanHours: hours(mean(gapWork[k])),
  });
  const summary = {
    seed, from: FROM, days: DAYS, dwarfDays: r1(dwarfDays),
    share: { sleep: pct(share.sleep), sleepInBed: pct(sleepUse), eat: pct(share.eat), drink: pct(share.drink), leisure: pct(share.leisure), work: pct(share.work), other: pct(share.other),
      needsInUse: pct(needUse), needsInTravel: pct(share.sleep + share.eat + share.drink + share.leisure - needUse) },
    consumedPerDwarfDay: { meals: r2(meals / dwarfDays), drinks: r2(drinks / dwarfDays) },
    errandsPerDwarfDay: { sleep: r2(starts.sleep / dwarfDays), eat: r2(starts.eat / dwarfDays), drink: r2(starts.drink / dwarfDays), leisure: r2(starts.leisure / dwarfDays) },
    betweenSleeps: stretch('sleep'), betweenMeals: stretch('eat'), betweenDrinks: stretch('drink'), betweenBodyNeeds: stretch('body'),
  };
  console.log(`PACE ${JSON.stringify(summary)}`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${seed}.json`, `${JSON.stringify(summary, null, 1)}\n`);
}

describe.skipIf(!RUN)('pacing probe', () => {
  it.each(SEEDS)('measures %s', (seed) => { measure(seed); });
});
