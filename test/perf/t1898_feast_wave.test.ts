/**
 * T-1898, 21 § Evaluation: what a sure wave in the spring after a great midwinter feast changes. Observation only; not part
 * of `npm test`. `T1898_CASES` names the halls, comma-separated, `seed:peril:years:arm`. Each is the scripted hall, which calls
 * every midwinter feast it is offered and is lent the seats and the meals it lacks, of fine quality after a great one, so that
 * its feasts are great; the ale is its own. `arm`: `sure`, the rule; `draw`, the rule before it, where the draw could still
 * keep the wave away (a chance of 900 in 1,000, and 2 more for each point of reputation). The two arms play the same world, and part only at such a draw.
 * Each hall writes a line to `out/t1898.jsonl`. `T1898_ROLLS=<n>` instead prints the spring draws of the seeds 1 to n of each peril.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1898_feast_wave.test.ts -f max_parallel=8 -f cases='["T1898_CASES=three-years-p2-1:2:3:sure,three-years-p2-1:2:3:draw"]'
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, it } from 'vitest';
import { hourOf } from '@core/calendar';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { IMMIGRATION_PERMILLE, ImmigrationSystem, REP_PERMILLE_PER_POINT, seasonRoll } from '@systems/immigration';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale/reader';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import { TestWorld } from '../scenarios/test-world';
import { watchNeeds } from './need-watch';

const CASES = (process.env['T1898_CASES'] ?? '').split(',').filter((c) => c !== '');
const ROLLS = Number(process.env['T1898_ROLLS'] ?? 0);
/** What word of a great feast added to the chance before. */
const OLD_WORD_PERMILLE = 200;
const LONG = 18_000_000;

interface Inner {
  readonly pending: unknown;
  deferredUntilTick: number;
  eligibility(ctx: TickContext, season: number, year: number): { eligible: boolean; guaranteed: boolean };
  skip(ctx: TickContext, reason: string, season: number, year: number): void;
  evaluate(ctx: TickContext, season: number, year: number): void;
}

/** The springs after a great feast whose draw kept the wave away under the rule before: told to `met`, and kept away while `draw`. */
function withDraw(draw: boolean, met: (year: number) => void): () => void {
  const proto = ImmigrationSystem.prototype as unknown as Inner;
  const { evaluate } = proto;
  proto.evaluate = function old(this: Inner, ctx, season, year): void {
    const rep = ctx.world.fortress.reputation.mountainhome ?? 0;
    const { eligible, guaranteed } = this.eligibility(ctx, season, year);
    const lost = this.pending === null && eligible && !guaranteed && ctx.readers.of<DwarvesReader>('10').feastWord(season, year) &&
      seasonRoll(ctx.world.seed, year, season) >= IMMIGRATION_PERMILLE + rep * REP_PERMILLE_PER_POINT + OLD_WORD_PERMILLE;
    if (lost) met(year);
    if (!lost || !draw) { evaluate.call(this, ctx, season, year); return; }
    this.deferredUntilTick = 0;
    this.skip(ctx, 'luck', season, year);
  };
  return () => { proto.evaluate = evaluate; };
}

/** Lends the hall the seats and the good meals its feast lacks; gives back what puts the seats away again. */
function lend(w: TestWorld): () => void {
  const view = w.readers.of<DwarvesReader>('10').midwinter();
  const buildings = w.readers.of<BuildingsReader>('14');
  if (view === null) return () => {};
  const of = (part: string): { have: number; need: number } => view.parts.find((p) => p.part === part) ?? { have: 0, need: 0 };
  const hearth = buildings.get(buildings.hearth())?.origin ?? 0;
  const spot = Array.from(w.map.neighbors8(hearth)).find((t) => w.readers.pathing.passable(t, 'walker')) ?? hearth;
  // The winter after a great one asks for something more: fine dishes for everyone.
  const meals = view.more !== null && !view.more.met ? view.more.dishes : of('meals');
  for (let left = meals.need - meals.have; left > 0; left -= 10) w.spawnItem('lavish_meal', 'boar_meat', spot, Math.min(10, left), view.more === null ? 1 : 3);
  const seats = of('seats');
  const own = buildings.diningSeats;
  const lent = Array.from({ length: Math.max(0, seats.need - seats.have) }, () => 0 as EntityId);
  (buildings as { diningSeats: () => EntityId[] }).diningSeats = () => [...own.call(buildings), ...lent];
  return () => { (buildings as { diningSeats: () => EntityId[] }).diningSeats = own; };
}

async function play(seed: string, peril: number, years: number, arm: string): Promise<void> {
  const t0 = Date.now();
  mkdirSync('out', { recursive: true });
  const lost: number[] = [];
  const restore = withDraw(arm === 'draw', (year) => { lost.push(year); });
  const w = threeYearsWorld(seed, peril);
  const needs = watchNeeds(w.game, `${seed}-${arm}`);
  const items = w.readers.of<ItemsReader>('13');
  const ent = w.game.world.entities;
  const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const living = (): number => ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length;
  const names = new Set<number>();
  const deaths: { day: number; cause: string }[] = [];
  const waves: Record<string, unknown>[] = [];
  const feasts: Record<string, unknown>[] = [];
  const seasons: Record<string, unknown>[] = [];
  const need = (): { food: number; drink: number; dry: number; hungry: number } => ({ food: Infinity, drink: Infinity, dry: 0, hungry: 0 });
  let least = need();
  let starving = 0;
  let back: (() => void) | undefined;
  let seen = 0;
  w.game.world.onEvents((batch) => {
    for (const e of batch) {
      if (e.type === 'MidwinterFeast') { feasts.push({ day: day(), grade: e['grade'], again: e['again'], came: e['came'], short: e['short'], lent: back !== undefined }); back?.(); back = undefined; }
      if (e.type === 'ImmigrantsArrived') waves.push({ day: day(), count: e['count'], children: e['children'], guaranteed: e['guaranteed'], feast: e['feast'] === true });
      if (e.type === 'ImmigrationSkipped') waves.push({ day: day(), skipped: e['reason'] });
      if (e.type === 'ImmigrantsWaiting') waves.push({ day: day(), waits: e['kind'], count: e['count'] });
      if (e.type === 'Starving') starving += 1;
      if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && !names.has(Number(e['id'])) && w.game.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id === 'dwarf') {
        names.add(Number(e['id']));
        deaths.push({ day: day(), cause: String(e['cause']) });
      }
    }
  });
  const state = setupThreeYearsFortress(w);
  const end = years * DAYS_PER_YEAR * TICKS_PER_DAY;
  const opening = 20 * TICKS_PER_DAY;
  let failed: string | undefined;
  try {
    while (w.tick < end) {
      playThreeYears(w, state, Math.min(w.tick < opening ? Math.min(100, opening - w.tick) : 300, end - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      const view = w.readers.of<DwarvesReader>('10').midwinter();
      if (view?.state === 'offered') w.submit({ type: 'AnswerMidwinter', answer: 'yes' });
      if (back === undefined && view?.state === 'called' && view.days === 0 && hourOf(w.tick) >= 8) back = lend(w);
      const now = Math.floor(w.tick / TICKS_PER_DAY);
      if (now === seen) continue;
      seen = now;
      const drink = items.count('drink');
      const food = ['easy_meal', 'fine_meal', 'lavish_meal', 'plant_food', 'meat', 'fish', 'cheese', 'egg'].reduce((n, type) => n + items.count(type), 0);
      const each = Math.max(1, living());
      least = { food: Math.min(least.food, food / each), drink: Math.min(least.drink, drink / each), dry: least.dry + (drink === 0 ? 1 : 0), hungry: least.hungry + (food === 0 ? 1 : 0) };
      if (now % 28 === 0) {
        seasons.push({ day: now, living: living(), wealth: Math.round(items.wealth()), spirit: Math.round(w.readers.of<MoraleReader>('15').hallSpirit()), cap: w.game.world.fortress.populationCap, starving, ...least });
        least = need();
        starving = 0;
      }
    }
  } catch (error) { failed = error instanceof Error ? error.message : String(error); }
  restore();
  await needs();
  appendFileSync('out/t1898.jsonl', `${JSON.stringify({ seed, peril, years, arm, lost, feasts, waves, seasons, deaths, hash: w.hash(), ...(failed === undefined ? {} : { failed }), ms: Date.now() - t0 })}\n`);
  console.log(`T1898 ${seed}:${arm} lost ${JSON.stringify(lost)} living ${living()} dead ${deaths.length} (${Math.round((Date.now() - t0) / 1000)} s)`);
}

describe('T-1898 a sure wave after a great feast', () => {
  for (const one of CASES) {
    const p = one.split(':');
    it(`plays ${one}`, async () => { await play(p[0]!, Number(p[1]), Number(p[2]), p[3]!); }, LONG);
  }
  it.runIf(ROLLS > 0)('prints the spring draws', () => {
    for (let peril = 0; peril <= 4; peril += 1) for (let n = 1; n <= ROLLS; n += 1) {
      const seed = `three-years-p${peril}-${n}`;
      const { game } = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
      console.log(`ROLL ${seed} ${[2, 3, 4, 5, 6].map((year) => seasonRoll(game.world.seed, year, 0)).join(' ')}`);
    }
  });
  it.skipIf(CASES.length > 0 || ROLLS > 0)('has halls to play', () => { /* T1898_CASES names them. */ });
});
