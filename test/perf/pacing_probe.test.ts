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
 *
 * Walks (T-1168): each need errand counts the tiles it walked before its `use` phase (a tile change a
 * tick), its travel ticks, and for a meal or a drink its legs: from where the dwarf stood to the item
 * or water, and from the item to its seat (horizontal Chebyshev + |dz| × 4, 10's `distance`). The
 * `walks` record gives the hours a dwarf-day spent walking to each need and the mean tiles of an
 * errand, and the same for errands started straight from work. The seed `reference` plays the saved
 * reference fortress (`scripted-reference.ts`) instead, from `PACE_FROM` to `PACE_DAYS` days after
 * its load.
 *
 * The `other` bucket's split (T-1213), by the brain's behavior: `idle` (no job: `No job`), `fight` (a
 * civilian's fight, an idle behavior), `flee`, `retreat` (a shelter under the alert), `duty` (a
 * soldier), `patient`, and `rest` (anything else without a plan). Every `IDLE_SAMPLE` ticks each idle
 * dwarf is asked why: a day off, a child, unable to work, still queued for 11's answer, or by the jobs
 * board: an open job it may take now (`jobOpen`), open jobs none of which it may take (`labor`: no
 * labor of its own; `unreachable`: no stand it reaches; `barred`: a tool held elsewhere, a shelter, a
 * threat, a fire, a skill or another worker's job), or no open job at all (`allClaimed`: every job
 * on the board taken, `blockedOnly` / `empty` with none taken). The sample also counts the board's
 * jobs by state (mean jobs a sample), the blocked jobs by type and reason (mean jobs a sample), and
 * the open jobs of its labors the idle passed over, by type (% of them), and for `barred` the first
 * eligibility check each reachable one failed (`barredWhy`, % of the `barred` samples). `work`
 * is split by the job type held, `idleHands` gives the three-year script's tiles waiting for idle hands
 * at the samples with an idle dwarf (mean, and % of those samples with none waiting), and `months` gives the work, idle and duty shares by 28 days.
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { CRITICAL } from '@systems/dwarves/needs';
import type { ActivityPlan } from '@systems/dwarves/state';
import type { ItemsReader } from '@systems/items';
import type { TerrainReader } from '@systems/terrain/reader';
import type { JobBoard } from '@systems/jobs';
import type { TestWorld } from '../scenarios/test-world';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld,
} from '../scenarios/three_years_fortress';
import { homesteadYearWorld, runHomesteadYear } from '../scenarios/homestead_year_fortress';
import { buildScriptedReference } from './scripted-reference';

const RUN = process.env['PACE_PROBE'] === '1';
const SEEDS = (process.env['PACE_SEEDS'] ?? 'three-years,three-years-p0-2,three-years-p0-3').split(',');
const OUT = process.env['PACE_OUT'] ?? 'out/pace';
const DAYS = Number(process.env['PACE_DAYS'] ?? 112);
const FROM = Number(process.env['PACE_FROM'] ?? 28);
/** With `PACE_PATHS=1`, each meal or drink errand also measures, by legal steps, its item and the nearest it could have taken. */
const PATHS = process.env['PACE_PATHS'] === '1';
/** Every this many ticks, each idle dwarf is asked why it is idle (T-1213). */
const IDLE_SAMPLE = 10;

type OtherKind = 'idle' | 'fight' | 'flee' | 'retreat' | 'duty' | 'patient' | 'rest';
type IdleWhy = 'dayOff' | 'child' | 'cannotWork' | 'queued' | 'jobOpen' | 'labor' | 'unreachable' | 'barred' | 'allClaimed' | 'blockedOnly' | 'empty';
const IDLE_WHYS: readonly IdleWhy[] = ['dayOff', 'child', 'cannotWork', 'queued', 'jobOpen', 'labor', 'unreachable', 'barred', 'allClaimed', 'blockedOnly', 'empty'];
const ACTIVE_STATES = new Set(['claimed', 'fetching', 'travelling', 'working', 'completing']);

type Bucket = 'sleep' | 'eat' | 'drink' | 'leisure' | 'work' | 'other';
type Kind = 'sleep' | 'eat' | 'drink' | 'body';
const KINDS: readonly Kind[] = ['sleep', 'eat', 'drink', 'body'];

interface Walk {
  bucket: Bucket; start: number; from: number; item: number; seat: number; tiles: number; ticks: number;
  last: number; fromWork: boolean; critical: boolean; table: boolean;
  /** `PACE_PATHS`: steps to the item taken, to the nearest edible (drinkable) item, to the nearest meal; -1 beyond the search. */
  steps?: [number, number, number];
}

interface Track {
  errand: Bucket | null;
  prev: Bucket;
  walk: Walk | null;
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

function otherKind(behavior: string | undefined, activity: string | undefined): OtherKind {
  if (behavior === 'idle') return activity === 'Fighting' ? 'fight' : 'idle';
  if (behavior === 'flee' || behavior === 'retreat' || behavior === 'duty' || behavior === 'patient') return behavior;
  return 'rest';
}

const tally = (m: Map<string, number>, k: string, n = 1): void => { m.set(k, (m.get(k) ?? 0) + n); };
const top = (m: Map<string, number>, total: number, n = 12): Record<string, number> =>
  Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([k, v]) => [k, r1(100 * v / Math.max(1, total))]));

function measure(seed: string): void {
  const homestead = seed === 'homestead';
  let w: TestWorld;
  let play: (until: number) => void;
  let base = 0;
  /** The three-year script's tiles waiting for idle hands (T-1213, `keepIdleHandsBusy`), or null. */
  let busyWaiting: (() => number) | null = null;
  if (seed === 'reference') {
    w = buildScriptedReference();
    base = w.tick;
    play = (until) => { while (w.tick < until) w.step(Math.min(300, until - w.tick)); };
  } else if (homestead) {
    w = homesteadYearWorld();
    play = () => { try { runHomesteadYear(w); } catch (e) { console.log(`PACE homestead script stopped: ${String(e).slice(0, 200)}`); } };
  } else {
    const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? 0);
    w = threeYearsWorld(seed, peril);
    const state = setupThreeYearsFortress(w);
    const terrain = w.readers.of<TerrainReader>('03');
    busyWaiting = () => (state.economy.busy ?? []).filter((t) => terrain.designationAt(t) !== null).length;
    play = (until) => {
      while (w.tick < until) {
        playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, until - w.tick));
        checkFortressWorkOrders(w, state); checkFortressRooms(w, state); checkFortressCaveFarm(w, state); checkFortressDefense(w, state);
      }
    };
  }
  const ent = w.game.world.entities;
  const plans = (w.game.world.scheduler.byId('10') as unknown as { activities: { plans: Map<number, ActivityPlan> } }).activities.plans;
  const from = base + FROM * TICKS_PER_DAY;
  const end = base + DAYS * TICKS_PER_DAY;
  const map = w.game.world.map;
  const dist = (a: number, b: number): number => a < 0 || b < 0 ? 0
    : Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b))) + Math.abs(map.zOf(a) - map.zOf(b)) * 4;
  const movement = w.game.world.services.movement;
  const walks: Walk[] = [];
  const pathing = w.game.world.readers.pathing;
  const itemsReader = w.game.world.readers.of<ItemsReader>('13');
  const stepsFrom = (start: number): Map<number, number> => {
    const seen = new Map<number, number>([[start, 0]]);
    let frontier = [start];
    while (frontier.length > 0 && seen.size < 30_000) {
      const next: number[] = [];
      for (const at of frontier) for (const [to] of pathing.edges(at, 'walker', { faction: 'fortress' })) {
        if (!seen.has(to)) { seen.set(to, (seen.get(at) as number) + 1); next.push(to); }
      }
      frontier = next;
    }
    return seen;
  };
  const nearestSteps = (dist: Map<number, number>, ids: readonly number[]): number => {
    let best = -1;
    for (const item of ids) {
      const d = dist.get(itemsReader.tileOf(item));
      if (d !== undefined && (best < 0 || d < best)) best = d;
    }
    return best;
  };
  const pathSteps = (from: number, plan: ActivityPlan): [number, number, number] => {
    const dist = stepsFrom(from);
    const filter = plan.need === 'hunger' ? { edible: true } : { drinkable: true };
    const all = itemsReader.findItems(filter, 400, from, 'walker', { reservable: true });
    const meals = plan.need === 'hunger' ? itemsReader.findItems({ edible: true, category: 'food/meal' }, 400, from, 'walker', { reservable: true }) : all;
    return [dist.get(plan.target) ?? -1, nearestSteps(dist, all), nearestSteps(dist, meals)];
  };
  const closeWalk = (t: Track): void => { if (t.walk !== null) walks.push(t.walk); t.walk = null; };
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
  const board = (w.game.world.scheduler.byId('11') as unknown as { board: JobBoard }).board;
  const has = (code: string): boolean => w.game.world.readers.has(code);
  const morale = has('15') ? w.game.world.readers.of<{ dayOff(id: number): boolean }>('15') : null;
  const health = has('17') ? w.game.world.readers.of<{ canWork(id: number): boolean }>('17') : null;
  const other: Record<OtherKind, number> = { idle: 0, fight: 0, flee: 0, retreat: 0, duty: 0, patient: 0, rest: 0 };
  const why: Record<IdleWhy, number> = Object.fromEntries(IDLE_WHYS.map((k) => [k, 0])) as Record<IdleWhy, number>;
  const workByType = new Map<string, number>();
  const passedOver = new Map<string, number>();
  /** For a `barred` idle sample: the first check of 11's eligibility that the reachable open jobs of its labors failed, by type. */
  const barredWhy = new Map<string, number>();
  const priv = board as unknown as {
    avoidedThreatTile(id: number): number; nearFire(job: unknown, id: number): boolean; toolHeldElsewhere(job: unknown, id: number, labor: number): boolean;
  };
  const barredReason = (job: Parameters<JobBoard['jobLabor']>[0], id: number): string => {
    if (board.shelteredFrom(job, id)) return 'shelter';
    const threat = priv.avoidedThreatTile(id);
    if (threat >= 0 && board.avoidsThreat(job, threat)) return 'threat';
    if (priv.nearFire(job, id)) return 'fire';
    const assigned = job.data['assignedWorker'];
    if (typeof assigned === 'number' && assigned !== 0 && assigned !== id) return 'heldForAnother';
    if (job.data['excludeWorker'] === id) return 'excluded';
    const minSkill = job.data['minSkill'];
    if (typeof minSkill === 'number' && board.skillFor(id, job) < minSkill) return 'minSkill';
    if (priv.toolHeldElsewhere(job, id, board.jobLabor(job))) return 'toolHeldElsewhere';
    if (job.tool === 'ranged') return 'ranged';
    return 'eligible';
  };
  const blockedWhy = new Map<string, number>();
  let samples = 0;
  /** Samples with an idle dwarf: the idle hands' tiles waiting, summed, and the samples with none waiting. */
  const busy = { samples: 0, waiting: 0, none: 0 };
  let idleSamples = 0;
  const boardSum = { open: 0, active: 0, blocked: 0, dwarves: 0, idle: 0 };
  /** Per 28 days: dwarf-ticks, work, idle, duty, ticks. */
  const months = new Map<number, [number, number, number, number, number]>();
  const classify = (id: number, openJobs: readonly { job: unknown; type: string }[], active: number, blocked: number): IdleWhy => {
    if (morale?.dayOff(id) === true) return 'dayOff';
    if (health !== null && !health.canWork(id)) return 'cannotWork';
    if (board.isChild(id)) return 'child';
    if (board.isQueued(id)) return 'queued';
    if (board.hasWork(id)) return 'jobOpen';
    if (openJobs.length === 0) return active > 0 ? 'allClaimed' : blocked > 0 ? 'blockedOnly' : 'empty';
    let mine = 0;
    const reached: { job: Parameters<JobBoard['jobLabor']>[0]; type: string }[] = [];
    for (const o of openJobs) {
      const job = o.job as Parameters<JobBoard['jobLabor']>[0];
      if (!board.laborEnabled(id, board.jobLabor(job))) continue;
      mine += 1;
      tally(passedOver, o.type);
      if (board.hasReachableStand(job, id)) reached.push({ job, type: o.type });
    }
    if (mine === 0) return 'labor';
    if (reached.length === 0) return 'unreachable';
    for (const r of reached) tally(barredWhy, `${r.type}:${barredReason(r.job, id)}`);
    return 'barred';
  };
  const sampleIdle = (idle: readonly number[], dwarves: number): void => {
    samples += 1;
    const openJobs: { job: unknown; type: string }[] = [];
    let active = 0;
    let blocked = 0;
    for (const jobId of board.ids) {
      const job = board.jobs.get(jobId);
      if (job === undefined) continue;
      if (job.state === 'open') openJobs.push({ job, type: board.typeId(job) });
      else if (ACTIVE_STATES.has(job.state)) active += 1;
      else if (job.state === 'blocked') { blocked += 1; tally(blockedWhy, `${board.typeId(job)}:${job.blockedReason ?? '?'}`); }
    }
    boardSum.open += openJobs.length; boardSum.active += active; boardSum.blocked += blocked; boardSum.dwarves += dwarves; boardSum.idle += idle.length;
    for (const id of idle) { idleSamples += 1; why[classify(id, openJobs, active, blocked)] += 1; }
    if (idle.length > 0 && busyWaiting !== null) {
      const waiting = busyWaiting();
      busy.samples += 1; busy.waiting += waiting; if (waiting === 0) busy.none += 1;
    }
  };
  const watch = (): void => {
    if (w.tick < from || w.tick > end) return;
    const sampling = w.tick % IDLE_SAMPLE === 0;
    const idleNow: number[] = [];
    let dwarvesNow = 0;
    const month = Math.floor((w.tick - base) / (28 * TICKS_PER_DAY));
    let mo = months.get(month);
    if (mo === undefined) { mo = [0, 0, 0, 0, 0]; months.set(month, mo); }
    mo[4] += 1;
    for (const id of ent.with(C.Labors)) {
      if (ent.get(id, C.Creature)?.faction !== 'fortress') continue;
      const plan = plans.get(id);
      const brain = ent.get(id, C.Brain);
      const b = bucketOf(plan, brain?.behavior);
      dwarfTicks += 1;
      dwarvesNow += 1;
      mo[0] += 1;
      share[b] += 1;
      if (b === 'other') {
        const k = otherKind(brain?.behavior, brain?.activity);
        other[k] += 1;
        if (k === 'idle') { mo[2] += 1; if (sampling) idleNow.push(id); }
        if (k === 'duty') mo[3] += 1;
      } else if (b === 'work') {
        mo[1] += 1;
        const jobId = ent.get(id, C.Worker)?.jobId ?? 0;
        const job = jobId === 0 ? undefined : board.jobs.get(jobId);
        tally(workByType, job === undefined ? '(asking)' : board.typeId(job));
      }
      if (b === 'sleep' && plan?.phase === 'use') sleepUse += 1;
      if (plan !== undefined && plan.phase === 'use') needUse += 1;
      let t = tracks.get(id);
      if (t === undefined) {
        t = { errand: null, prev: 'other', walk: null, lastEnd: { sleep: -1, eat: -1, drink: -1, body: -1 }, workSince: { sleep: 0, eat: 0, drink: 0, body: 0 } };
        tracks.set(id, t);
      }
      const errand = b === 'work' || b === 'other' ? null : b;
      const here = movement?.tileOf(id) ?? -1;
      if (errand !== t.errand) {
        closeWalk(t);
        if (errand !== null && plan !== undefined) {
          const n = ent.get(id, C.Needs);
          const need = plan.need as 'rest' | 'hunger' | 'thirst';
          const mark = CRITICAL[need];
          const critical = n !== undefined && mark !== undefined && n[need] >= mark;
          t.walk = { bucket: errand, start: w.tick, from: here, item: plan.target, seat: -1, tiles: 0, ticks: 0, last: here,
            fromWork: t.prev === 'work', critical, table: false,
            ...(PATHS && (errand === 'eat' || errand === 'drink') ? { steps: pathSteps(here, plan) } : {}) };
        }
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
      if (t.walk !== null && plan !== undefined && plan.phase !== 'use') {
        t.walk.ticks += 1;
        if (here !== t.walk.last) { t.walk.tiles += 1; t.walk.last = here; }
        if (plan.phase === 'seat') { t.walk.seat = plan.target; t.walk.table = true; }
      }
      if (b === 'work') for (const k of KINDS) t.workSince[k] += 1;
      if (errand === null) t.prev = b;
    }
    if (sampling) sampleIdle(idleNow, dwarvesNow);
  };
  const original = w.game.world.step.bind(w.game.world);
  w.game.world.step = () => { original(); watch(); };
  play(end);
  for (const t of tracks.values()) closeWalk(t);
  const dwarfDays = dwarfTicks / TICKS_PER_DAY;
  const walkOf = (list: Walk[]): Record<string, number> => ({
    n: list.length, hoursPerDwarfDay: r2(list.reduce((s2, x) => s2 + x.ticks, 0) / TICKS_PER_HOUR / Math.max(1, dwarfDays)),
    meanTiles: r1(mean(list.map((x) => x.tiles))), medianTiles: med(list.map((x) => x.tiles)),
    p90Tiles: list.length === 0 ? 0 : [...list.map((x) => x.tiles)].sort((a, b2) => a - b2)[Math.floor(list.length * 0.9)]!,
    meanTravelHours: hours(mean(list.map((x) => x.ticks))),
    legToItem: r1(mean(list.map((x) => dist(x.from, x.item)))),
    legToSeat: r1(mean(list.filter((x) => x.table).map((x) => dist(x.item, x.seat)))),
    atTable: r2(list.filter((x) => x.table).length / Math.max(1, list.length)),
    critical: r2(list.filter((x) => x.critical).length / Math.max(1, list.length)),
    ...(PATHS ? (() => {
      const measured = list.filter((x) => x.steps !== undefined && x.steps[0] >= 0);
      return { pathTaken: r1(mean(measured.map((x) => x.steps![0]))),
        pathNearest: r1(mean(measured.map((x) => x.steps![1] >= 0 ? Math.min(x.steps![1], x.steps![0]) : x.steps![0]))),
        pathNearestMeal: r1(mean(measured.map((x) => x.steps![2] >= 0 ? Math.min(x.steps![2], x.steps![0]) : x.steps![0]))),
        nearerThanTaken: measured.filter((x) => x.steps![1] >= 0 && x.steps![1] < x.steps![0]).length };
    })() : {}),
  });
  const walkSummary: Record<string, unknown> = {};
  for (const bucket of ['sleep', 'eat', 'drink', 'leisure'] as const) {
    const list = walks.filter((x) => x.bucket === bucket);
    walkSummary[bucket] = walkOf(list);
    walkSummary[`${bucket}FromWork`] = walkOf(list.filter((x) => x.fromWork && !x.critical));
  }
  walkSummary['allNeedsHoursPerDwarfDay'] = r2(walks.reduce((s2, x) => s2 + x.ticks, 0) / TICKS_PER_HOUR / Math.max(1, dwarfDays));
  const pct = (n: number): number => r1(100 * n / Math.max(1, dwarfTicks));
  const pct2 = (n: number, of: number): number => r1(100 * n / Math.max(1, of));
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
    other: Object.fromEntries((Object.keys(other) as OtherKind[]).map((k) => [k, pct(other[k])])),
    idleWhy: { samples: idleSamples, ...Object.fromEntries(IDLE_WHYS.map((k) => [k, r1(100 * why[k] / Math.max(1, idleSamples))])) },
    board: { open: r1(boardSum.open / Math.max(1, samples)), active: r1(boardSum.active / Math.max(1, samples)), blocked: r1(boardSum.blocked / Math.max(1, samples)),
      dwarves: r1(boardSum.dwarves / Math.max(1, samples)), idle: r1(boardSum.idle / Math.max(1, samples)),
      barredWhy: top(barredWhy, Math.max(1, why.barred), 10),
      blockedWhy: Object.fromEntries([...blockedWhy.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10).map(([k, v]) => [k, r1(v / Math.max(1, samples))])), passedOver: top(passedOver, Math.max(1, why.labor + why.unreachable + why.barred), 10) },
    workByType: top(workByType, share.work, 15),
    idleHands: { waiting: r1(busy.waiting / Math.max(1, busy.samples)), noneWaiting: r1(100 * busy.none / Math.max(1, busy.samples)) },
    months: [...months.entries()].sort((a, b) => a[0] - b[0]).map(([m, [n, wk, idl, duty, ticks]]) => ({ day: m * 28, work: pct2(wk, n), idle: pct2(idl, n), duty: pct2(duty, n), dwarves: r1(n / Math.max(1, ticks)) })),
    walks: walkSummary,
    betweenSleeps: stretch('sleep'), betweenMeals: stretch('eat'), betweenDrinks: stretch('drink'), betweenBodyNeeds: stretch('body'),
  };
  console.log(`PACE ${JSON.stringify(summary)}`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${seed}.json`, `${JSON.stringify(summary, null, 1)}\n`);
}

describe.skipIf(!RUN)('pacing probe', () => {
  it.each(SEEDS)('measures %s', (seed) => { measure(seed); });
});
