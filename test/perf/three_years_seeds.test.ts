import { checkInvariants, watchInvariants, type Finding } from '../scenarios/invariants';
import { threeYearsMeasurements } from '../scenarios/three_years_measurements';
/**
 * 20-seed sweep across three regions (peril 0, 2, 4) for T-M8-06 (DECISIONS D-204).
 *
 * Runs the full 3-year fortress simulation across 20 seeds:
 * - 7 seeds at Peril 0 (serene_vale peaceful baseline)
 * - 7 seeds at Peril 2 (moderate danger: ambushes in Y1, raids in Y2-Y3)
 * - 6 seeds at Peril 4 (high danger: early thieves/raids, sieges in Y2)
 *
 * Placed in the performance tier (test:perf) as year_one_seeds is, keeping the standard
 * scenario suite runtime reasonable while verifying balance and deterministic guarantees.
 */

import { describe, it, expect } from 'vitest';
import { DAYS_PER_YEAR, TICKS_PER_DAY, POPULATION_CAP_DEFAULT, MOOD_MIN } from '@core/constants';
import { C } from '@core/components';
import { NEED_PRESSURE_CAP, MOOD_NEEDS_MET_FLOOR } from '@systems/morale/mood';
import { WAVE_MAX } from '@systems/immigration/constants';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import { deathCounts } from '../scenarios/death-counts';
import { PartyWatch, type PartyFigures } from '../scenarios/party-watch';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { EMBARK_SIZE } from './three_years_sweep';
import {
  playThreeYears,
  setupThreeYearsFortress,
  checkFortressWorkOrders,
  checkFortressRooms,
  checkFortressCaveFarm,
  checkFortressDefense,
  threeYearsWorld,
  fortressWitnesses,
  squadRecord,
  type SquadRecord,
} from '../scenarios/three_years_fortress';
import { command, scriptRecord } from '../scenarios/script-commands';
import { CrowdWatch, type CrowdFigures } from '../scenarios/crowd-watch';
import { StuckJobTrace } from './stuck-job-trace';
import { WatchState } from './watch-state';
import { TimberWatch, type TimberFigures } from './timber_watch';
import { DressingsWatch, type DressingsFigures } from './dressings_watch';
import { DepotWatch, type DepotFigures } from './depot_watch';
import { StudyWatch, type StudyFigures } from './study_watch';
import { DeadWatch, type DeadFigures } from './dead_watch';
import { SiegeFlierWatch, type SiegeFlierFigures } from './siege_flier_watch';
import { MonsterWatch, withoutMonsters, type MonsterFigures } from './monster_watch';
import { RulesWatch, type RulesFigures } from './rules_watch';
import { RaidHabit, type RaidFigures, type Raider } from './raid_habit';

export interface SeedConfig {
  readonly seed: string;
  readonly peril: number;
}

export const THREE_YEARS_20_SEEDS: readonly SeedConfig[] = [
  // 7 seeds at Peril 0
  { seed: 'three-years-p0-1', peril: 0 },
  { seed: 'three-years-p0-2', peril: 0 },
  { seed: 'three-years-p0-3', peril: 0 },
  { seed: 'three-years-p0-4', peril: 0 },
  { seed: 'three-years-p0-5', peril: 0 },
  { seed: 'three-years-p0-6', peril: 0 },
  { seed: 'three-years-p0-7', peril: 0 },
  // 7 seeds at Peril 2
  { seed: 'three-years-p2-1', peril: 2 },
  { seed: 'three-years-p2-2', peril: 2 },
  { seed: 'three-years-p2-3', peril: 2 },
  { seed: 'three-years-p2-4', peril: 2 },
  { seed: 'three-years-p2-5', peril: 2 },
  { seed: 'three-years-p2-6', peril: 2 },
  { seed: 'three-years-p2-7', peril: 2 },
  // 6 seeds at Peril 4
  { seed: 'three-years-p4-1', peril: 4 },
  { seed: 'three-years-p4-2', peril: 4 },
  { seed: 'three-years-p4-3', peril: 4 },
  { seed: 'three-years-p4-4', peril: 4 },
  { seed: 'three-years-p4-5', peril: 4 },
  { seed: 'three-years-p4-6', peril: 4 },
] as const;

/**
 * T-513: the ticks played before the opening; measure.yml's `sweep` suite runs one job per seed and
 * shift, and `three_years_sweep_verdict.test.ts` judges the pooled sweeps. 0 is the sweep's own sample.
 */
const SWEEP_SHIFT = Number(process.env['THREE_YEARS_SHIFT'] ?? '0');

const survival: { seed: string; peril: number; y1Pop: number; y3Pop: number; needDeaths: number }[] = [];

export interface ThreeYearsSeedResult {
  readonly seed: string;
  readonly peril: number;
  readonly y1Pop: number;
  readonly y2Pop: number;
  readonly y3Pop: number;
  readonly y1Wealth: number;
  readonly y2Wealth: number;
  readonly y3Wealth: number;
  readonly dwarfDeaths: number;
  readonly tameDeaths: number;
  readonly wavesCount: number;
  readonly totalImmigrants: number;
  readonly nonGuaranteedWaves: number;
  readonly raidsCount: number;
  readonly mealsEaten: number;
  readonly drinksDrunk: number;
  readonly drinksAlcohol: number;
  readonly drinksWater: number;
  readonly extinctDay: number | null;
  readonly avgMood: string;
  readonly minMood: number;
  readonly maxMood: number;
  readonly moodBreakdown?: Record<string, number>;
  readonly deathsList: readonly { day: number; cause: string; killerId?: number }[];
  readonly raidsList: readonly { day: number; kind: string; size: number; partyId: number; outcome?: string }[];
  readonly hallSpirit: { y1: number; y2: number; y3: number };
  readonly renown: { y1: number; y2: number; y3: number };
  /** T-823: what the siege breakers did, by day: a lock picked (`picked`, `wrong`), heard (`heard:<by>`), a door broken by a ram. */
  readonly breakerLog: readonly { day: number; what: string; partyId: number }[];
  readonly mealsPerDwarfDay: string;
  readonly drinksPerDwarfDay: string;
  readonly parties: PartyFigures;
  /** The Thane's whims: each row drawn, how often, and the seasons judged met and missed (10 § The Thane's whim). */
  readonly whims?: { readonly set: Record<string, number>; readonly met: number; readonly missed: number };
  /** Sulks by kind (15 § Sulks). */
  readonly sulks?: Record<string, number>;
  readonly crowds: { readonly doors: CrowdFigures; readonly hall: CrowdFigures; readonly stations: CrowdFigures; readonly fighting: CrowdFigures };
  /** T-601, T-603: the strongest squad the fortress fielded, how its sprung ambushes were answered and what they cost, and when it cleared each bar. */
  readonly squad: SquadRecord;
  /** T-894: the timber plan's run and the felling beyond it (`timber_watch.ts`). */
  readonly timber?: TimberFigures;
  /** T-901: the bandages and cloth the parties carried off, and where they lay (`dressings_watch.ts`). */
  readonly dressings?: DressingsFigures;
  /** T-906: the haulers' backlog and the goods left lying at the trade depot (`depot_watch.ts`). */
  readonly depot?: DepotFigures;
  /** T-1229: the workshops and recipes worked out and brought, and what the trials cost (`study_watch.ts`). */
  readonly studies?: StudyFigures;
  /** The 2026-12-22 features check: the ladders, the catapult and the fliers (`siege_flier_watch.ts`). */
  readonly siegeFliers?: SiegeFlierFigures;
  /** T-1495: the moods, the mourning, the lingerers, the mist nights and the raisings (`dead_watch.ts`). */
  readonly dead?: DeadFigures;
  /** T-1574: the dangerous arrivals, the killers, what the habits took, the rats and the great beasts (`monster_watch.ts`), and the wall time played. */
  readonly monsters?: MonsterFigures & { readonly ms: number };
  /** The newest-rules sweep of 2026-12-25: newcomers, the dead, idle time, standing jobs, stores and ghosts (`rules_watch.ts`). */
  readonly rules?: RulesFigures;
  /** The hall's own raids (`raid_habit.ts`), with `THREE_YEARS_RAIDS`; then the last figures are of `THREE_YEARS_YEARS`. */
  readonly raidsOut?: RaidFigures;
}

/** `observe`: a read-only look at the world as it is made (a trace of a seed, T-1399); it must not change it. */
export function runThreeYearsSeed(seed: string, peril: number, shift = SWEEP_SHIFT, observe?: (w: ReturnType<typeof threeYearsWorld>) => void): ThreeYearsSeedResult {
  const w = threeYearsWorld(seed, peril);
  // T-1574: `DEEPHOLM_MONSTERS=0` plays the same code without the later animals, the rats and the great beasts.
  if (process.env['DEEPHOLM_MONSTERS'] === '0') withoutMonsters(w.game);
  observe?.(w);
  const startedAt = Date.now();
  const monsterWatch = new MonsterWatch(w.game);
  // T-1229: from the arrival, so the party's brought workshops are seen.
  const studyWatch = new StudyWatch(w);
  const siegeFlierWatch = new SiegeFlierWatch(w);
  const rulesWatch = new RulesWatch(w);
  // Kept (T-334): the T-176 invariants hold in every state of the game, whatever the order of jobs.
  // T-513: a finding is kept, with its tick, and asserted once the seed's figures are written, so a
  // fortress that breaks one still counts in the sweep's verdict as what it was.
  const invariantFindings: Finding[] = [];
  let raidHabit: RaidHabit | null = null as RaidHabit | null;
  // T-855: a job found stuck is traced where it stands (journal only).
  const stuck = new StuckJobTrace(w, seed);
  const keepFindings = (findings: Finding[]): void => {
    stuck.findings(findings);
    const fresh = findings.filter((f) => !invariantFindings.some((g) => g.inv === f.inv && g.cls === f.cls));
    if (raidHabit !== null && fresh.some((f) => f.inv === 'item.carrier-dead')) console.log(`[three_years_dead_hand] ${seed} t${w.tick}\n${raidHabit.trace()}`);
    invariantFindings.push(...fresh);
  };
  const watched = peril === 2 || peril === 4 || process.env['THREE_YEARS_INVARIANTS'] === 'all';
  const stopInvariants = watched ? watchInvariants(w.game, keepFindings) : () => {};
  // T-513: the same code a few ticks later plays another timeline; the bootstrap ends on day 20 as before.
  if (shift > 0) w.step(shift);
  const state = setupThreeYearsFortress(w);

  // Advance bootstrap period (20 days)
  const totalTicksBootstrap = 20 * TICKS_PER_DAY;
  while (w.tick < totalTicksBootstrap) {
    playThreeYears(w, state, Math.min(100, totalTicksBootstrap - w.tick));
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
  }

  // Tracking
  const waves: { day: number; count: number; guaranteed: boolean }[] = [];
  const raids: { day: number; kind: string; size: number; partyId: number; outcome?: string }[] = [];
  const deathsList: { day: number; cause: string; killerId?: number }[] = [];
  let mealsEaten = 0;
  let drinksDrunk = 0;
  let drinksAlcohol = 0;
  let drinksWater = 0;
  const whimsSet: Record<string, number> = {};
  let whimsMet = 0;
  let whimsMissed = 0;
  const sulks: Record<string, number> = {};
  const breakerLog: { day: number; what: string; partyId: number }[] = [];

  const dwarfSpecies = w.game.registry.table('creatures').index('dwarf');
  const partyWatch = new PartyWatch(w);

  // T-803: the masterworks made, and the day of the first.
  let masterworks = 0;
  let firstMasterworkDay: number | null = null;
  // `THREE_YEARS_WATCH` (comma-separated entity ids): a trace, every event naming one of them.
  const watch = new Set((process.env['THREE_YEARS_WATCH'] ?? '').split(',').filter((x) => x !== '').map(Number));
  const unsub = w.game.world.onEvents((events) => {
    const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    for (const e of events) {
      if (watch.size > 0 && Object.values(e).some((v) => typeof v === 'number' && watch.has(v))) console.log(`[watch] t${w.tick} ${JSON.stringify(e).slice(0, 400)}`);
      if (e.type === 'MasterworkCreated') {
        masterworks += 1;
        firstMasterworkDay ??= day;
      } else if (e.type === 'ImmigrantsArrived') {
        waves.push({ day, count: Number(e['count'] ?? 0), guaranteed: e['guaranteed'] === true });
      } else if (e.type === 'RaidArrived') {
        raids.push({ day, kind: String(e['kind'] ?? 'raid'), size: Number(e['size'] ?? 0), partyId: Number(e['partyId'] ?? 0) });
      } else if (e.type === 'LockPicked' || e.type === 'LockPickHeard' || (e.type === 'DoorBroken' && e['by'] === 'ram') ||
        e.type === 'TunnelHeard' || e.type === 'TunnelClose' || e.type === 'TunnelBroke' || e.type.startsWith('Powder')) {
        // T-824: a sapper's tunnel heard (by a dwarf or a miner), heard close, and broken through.
        const what = e.type === 'LockPicked' ? `${e['wrong'] === true ? 'wrong' : 'picked'}:${String(e['material'])}` : e.type === 'LockPickHeard' ? `heard:${String(e['by'])}`
          : e.type === 'TunnelHeard' ? `tunnel-heard:${String(e['by'])}` : e.type === 'TunnelClose' ? `tunnel-close:${String(e['left'])}` : e.type === 'TunnelBroke' ? 'tunnel-broke'
          // T-826: the powder crew's charge: packing begun, lit, blown, gone off early, drowned.
          : e.type.startsWith('Powder') ? `powder-${e.type.slice('Powder'.length).toLowerCase()}:${String(e['kind'])}:${String(e['material'])}` : 'rammed';
        const tile = Number(e['tile'] ?? -1);
        breakerLog.push({ day, what: tile >= 0 ? `${what}@${w.map.xOf(tile)},${w.map.yOf(tile)},${w.map.zOf(tile)}` : what, partyId: Number(e['partyId'] ?? 0) });
      } else if (e.type === 'RaidEnded') {
        const r = raids.find((x) => x.partyId === Number(e['partyId']) && !x.outcome);
        if (r) r.outcome = String(e['outcome']);
      } else if (e.type === 'MealEaten') {
        mealsEaten += 1;
      } else if (e.type === 'DrankAlcohol') {
        drinksAlcohol += 1;
        drinksDrunk += 1;
      } else if (e.type === 'WhimSet') {
        whimsSet[String(e['whimId'])] = (whimsSet[String(e['whimId'])] ?? 0) + 1;
      } else if (e.type === 'WhimJudged') {
        if (e['met'] === true) whimsMet += 1; else whimsMissed += 1;
      } else if (e.type === 'SulkHappened') {
        sulks[String(e['kind'])] = (sulks[String(e['kind'])] ?? 0) + 1;
      } else if (e.type === 'DrankWater') {
        drinksWater += 1;
        drinksDrunk += 1;
      } else if (e.type === 'CreatureDied') {
        if (e['species'] === dwarfSpecies || (e['faction'] === 'fortress' && e['species'] === undefined)) {
          deathsList.push({ day, cause: String(e['cause'] ?? 'unknown'), killerId: Number(e['killerId'] ?? 0) });
        }
      }
    }
  });

  const crowdWatch = new CrowdWatch(w);
  const timberWatch = new TimberWatch(w, state);
  const dressingsWatch = new DressingsWatch(w, state);
  const depotWatch = new DepotWatch(w);
  const deadWatch = new DeadWatch(w);
  const watchState = new WatchState(w, watch);
  const totalTicks = Number(process.env['THREE_YEARS_YEARS'] ?? 3) * DAYS_PER_YEAR * TICKS_PER_DAY;
  const raider = (process.env['THREE_YEARS_RAIDS'] ?? '') as Raider | '';
  raidHabit = raider === '' ? null : new RaidHabit(w, state, raider);
  const year1Tick = DAYS_PER_YEAR * TICKS_PER_DAY;
  const year2Tick = 2 * DAYS_PER_YEAR * TICKS_PER_DAY;

  let y1Wealth = 0;
  let y2Wealth = 0;
  let y3Wealth = 0;
  let y1Pop = 0;
  let y2Pop = 0;
  let y3Pop = 0;
  let y1Spirit = 0;
  let y2Spirit = 0;
  let y3Spirit = 0;
  let y1Renown = 0;
  let y2Renown = 0;
  let y3Renown = 0;
  let extinctDay: number | null = null;

  const items = w.readers.of<ItemsReader>('13');
  const morale = w.readers.of<MoraleReader>('15');
  const threats = w.readers.of<ThreatsReader>('18');

  while (w.tick < totalTicks) {
    const living = w.game.world.entities.with(C.Labors).filter((id) => w.game.world.entities.get(id, C.Creature)?.faction === 'fortress');
    if (w.tick > totalTicksBootstrap && living.length === 0 && extinctDay === null) {
      extinctDay = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    }

    playThreeYears(w, state, Math.min(300, totalTicks - w.tick), () => { crowdWatch.sample(); watchState.sample(); depotWatch.traceLook(); rulesWatch.sample(); });
    timberWatch.sample();
    dressingsWatch.sample();
    depotWatch.sample();
    deadWatch.sample();
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
    raidHabit?.step();
    // The newest-rules sweep: the scripted player leaves its squads on `pursue`; `THREE_YEARS_STANCE=hold` keeps every one on `hold`.
    if (process.env['THREE_YEARS_STANCE'] === 'hold') {
      for (const squadId of w.game.world.entities.with(C.Squad)) {
        if (w.game.world.entities.get(squadId, C.Squad)?.stance !== 'hold') command(w, { type: 'SetSquadStance', squadId, stance: 'hold' });
      }
    }

    if (w.tick === year1Tick) {
      y1Wealth = items.wealth();
      y1Pop = w.game.world.entities.with(C.Labors).filter((id) => w.game.world.entities.get(id, C.Creature)?.faction === 'fortress').length;
      y1Spirit = Math.round(morale.hallSpirit());
      y1Renown = Math.round(threats.renown());
    } else if (w.tick === year2Tick) {
      y2Wealth = items.wealth();
      y2Pop = w.game.world.entities.with(C.Labors).filter((id) => w.game.world.entities.get(id, C.Creature)?.faction === 'fortress').length;
      y2Spirit = Math.round(morale.hallSpirit());
      y2Renown = Math.round(threats.renown());
    }
  }

  unsub();
  timberWatch.stop();
  dressingsWatch.stop();
  depotWatch.stop();
  deadWatch.stop();
  studyWatch.stop();
  siegeFlierWatch.stop();
  monsterWatch.stop();
  rulesWatch.stop();
  raidHabit?.stop();
  stopInvariants();
  stuck.stop();
  if (watched) keepFindings(checkInvariants(w.game));
  console.log(`[three_years_hash] ${JSON.stringify({ seed, peril, tick: w.tick, hash: w.hash() })}`);

  y3Wealth = items.wealth();
  const survivingDwarves = w.game.world.entities.with(C.Labors).filter((id) => w.game.world.entities.get(id, C.Creature)?.faction === 'fortress');
  y3Pop = survivingDwarves.length;
  y3Spirit = Math.round(morale.hallSpirit());
  y3Renown = Math.round(threats.renown());

  const moods: number[] = [];
  const moodBreakdown: Record<string, number> = { Fine: 0, Content: 0, Happy: 0, Unhappy: 0, Miserable: 0, Ecstatic: 0 };
  let minMood = 100;
  let maxMood = 0;
  let sumMood = 0;

  for (const id of survivingDwarves) {
    const m = w.game.world.entities.get(id, C.Mood);
    if (!m) continue;
    const val = m.value;
    moods.push(val);
    if (val < minMood) minMood = val;
    if (val > maxMood) maxMood = val;
    sumMood += val;

    if (val < 20) moodBreakdown['Miserable'] = (moodBreakdown['Miserable'] ?? 0) + 1;
    else if (val < 40) moodBreakdown['Unhappy'] = (moodBreakdown['Unhappy'] ?? 0) + 1;
    else if (val < 60) moodBreakdown['Fine'] = (moodBreakdown['Fine'] ?? 0) + 1;
    else if (val < 75) moodBreakdown['Content'] = (moodBreakdown['Content'] ?? 0) + 1;
    else if (val < 90) moodBreakdown['Happy'] = (moodBreakdown['Happy'] ?? 0) + 1;
    else moodBreakdown['Ecstatic'] = (moodBreakdown['Ecstatic'] ?? 0) + 1;

    // Kept (T-334): the mood floors are the formula of 15 § Mood; no order of jobs goes below them.
    expect(val).toBeGreaterThanOrEqual(MOOD_MIN);
    const needPressure = Math.min(
      NEED_PRESSURE_CAP,
      m.thoughts.reduce((sum, t) => sum + (t.baseValue < 0 ? Math.max(0, -t.baseValue) : 0), 0),
    );
    expect(val).toBeGreaterThanOrEqual(MOOD_NEEDS_MET_FLOOR - needPressure);
  }

  // T-803: the best level of each craft skill among the living at year 3, the masterworks and the raw stone lying about.
  const skillTable = w.game.registry.table('skills');
  const best = (skill: string): number => Math.max(0, ...survivingDwarves.map((id) => w.game.world.entities.get(id, C.Skills)?.level[skillTable.index(skill)] ?? 0));
  const crafts = {
    crafting: best('crafting'), masonry: best('masonry'), carpentry: best('carpentry'), engraving: best('engraving'),
    masterworks, firstMasterworkDay,
    rawStone: items.countAvailable({ type: w.game.registry.table('items').index('raw_stone') }),
    items: w.game.world.entities.with(C.Item).length,
  };

  const deaths = deathCounts(w);
  const avgMood = moods.length > 0 ? (sumMood / moods.length).toFixed(1) : 'extinct';

  const economy = threeYearsMeasurements(w);
  console.log(`[three_years_economy] ${JSON.stringify({ seed, peril, years: economy.years, deathsList, raids, minerals: economy.minerals, fixture: economy.fixture, allDeaths: economy.deaths, allRaids: economy.raids, recipes: economy.recipes, immigration: economy.immigration, caravans: economy.caravans, metalRecipes: economy.metalRecipes, bought: economy.bought, dwarfDays: economy.dwarfTicks / TICKS_PER_DAY, food: economy.meals, alcohol: economy.alcohol, water: economy.water })}`);

  const totalDwarfDays = economy.dwarfTicks / TICKS_PER_DAY;
  mealsEaten = economy.meals;
  drinksAlcohol = economy.alcohol;
  drinksDrunk = economy.alcohol + economy.water;
  const mealsPerDwarfDay = totalDwarfDays > 0 ? (mealsEaten / totalDwarfDays).toFixed(2) : '0';
  const drinksPerDwarfDay = totalDwarfDays > 0 ? (drinksDrunk / totalDwarfDays).toFixed(2) : '0';

  const result = {
    seed,
    peril,
    y1Pop,
    y2Pop,
    y3Pop,
    y1Wealth,
    y2Wealth,
    y3Wealth,
    dwarfDeaths: deaths.dwarf,
    tameDeaths: deaths.tame,
    wavesCount: waves.length,
    totalImmigrants: waves.reduce((sum, w) => sum + w.count, 0),
    nonGuaranteedWaves: waves.filter((w) => !w.guaranteed).length,
    raidsCount: raids.length,
    mealsEaten,
    drinksDrunk,
    drinksAlcohol,
    drinksWater,
    extinctDay,
    avgMood,
    minMood: moods.length > 0 ? minMood : 0,
    maxMood: moods.length > 0 ? maxMood : 0,
    moodBreakdown,
    deathsList,
    raidsList: raids.map(({ day, kind, size, partyId, outcome }) => ({ day, kind, size, partyId, outcome: outcome ?? 'active' })),
    hallSpirit: { y1: y1Spirit, y2: y2Spirit, y3: y3Spirit },
    renown: { y1: y1Renown, y2: y2Renown, y3: y3Renown },
    breakerLog,
    mealsPerDwarfDay,
    drinksPerDwarfDay,
    crowds: { doors: crowdWatch.doors, hall: crowdWatch.hall, stations: crowdWatch.stations, fighting: crowdWatch.fighting },
    parties: partyWatch.figures,
    squad: squadRecord(state),
    crafts,
    whims: { set: whimsSet, met: whimsMet, missed: whimsMissed },
    sulks,
    timber: timberWatch.figures,
    dressings: dressingsWatch.figures,
    depot: depotWatch.figures,
    studies: studyWatch.figures,
    siegeFliers: siegeFlierWatch.figures,
    dead: deadWatch.figures,
    monsters: { ...monsterWatch.figures, ms: Date.now() - startedAt },
    rules: rulesWatch.figures,
    ...(raidHabit === null ? {} : { raidsOut: raidHabit.figures }),
  };
  // Preserve the measurement even when a deterministic guarantee fails.
  console.log(`[three_years_seeds_detail] ${JSON.stringify(result)}`);

  // T-334: each seed is one chaotic sample (testing-strategy.md § What may be a gate). Its dwarf
  // deaths by cause are printed, to the console and to THREE_YEARS_SEEDS_OUT, and not asserted: at
  // peril 0 a wild animal can kill a dwarf, and which dwarf it meets follows the job timeline (12
  // bleeding deaths after fights in five of the seven seeds of 2026-10-12).
  const figures = { seed, peril, dwarfDeaths: economy.deaths.filter((d) => d.species === 'dwarf').length, byCause: economy.dwarfDeathsByCause(), y3Pop };
  console.log(`[three_years_seeds_deaths] ${JSON.stringify(figures)}`);
  const out = process.env['THREE_YEARS_SEEDS_OUT'] ?? '.vite/three-years-seeds';
  mkdirSync(out, { recursive: true });
  // The file's set rule reads these. They come before the seed's assertions, so a seed that fails one
  // is still counted as what it was. The on-demand sweep (.github/workflows/measure.yml) reads the file.
  const needDeaths = economy.needDeaths();
  const runtimeCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const invariants = invariantFindings.map((f) => `${f.inv} (${f.cls}) from tick ${f.firstTick}: ${f.samples[0] ?? ''}`);
  writeFileSync(`${out}/${seed}.json`, JSON.stringify({ shift, runtimeCommit, figures, result, needDeaths, invariants }, null, 2) + '\n');
  survival.push({ seed, peril, y1Pop, y3Pop, needDeaths });
  console.log(`[three_years_seeds_set] ${JSON.stringify({ seed, peril, y1Pop, y3Pop, grew: y3Pop > EMBARK_SIZE, needDeaths })}`);
  expect(invariants, `T-176 ${seed} invariants`).toEqual([]);
  // T-156: a living fortress did what the script exists to exercise (the gate, the halls, the
  // bedrooms, the squad; at perils 2 and 4 an alert raised and lowered, and a trade).
  console.log(`[three_years_seeds_script] ${JSON.stringify({ seed, accepted: Object.fromEntries(scriptRecord(w).accepted), rejected: Object.fromEntries(scriptRecord(w).rejected) })}`);
  if (y3Pop > 0) expect(fortressWitnesses(w, state, peril), `${seed} T-156 witnesses`).toEqual([]);
  // Kept: rules of 21 Immigration, whatever the order of jobs.
  expect(y3Pop, `${seed} population within POPULATION_CAP_DEFAULT`).toBeLessThanOrEqual(POPULATION_CAP_DEFAULT);
  for (const wave of waves) {
    expect(wave.count, `${seed} wave size within WAVE_MAX`).toBeLessThanOrEqual(WAVE_MAX);
  }

  return result;
}

describe('T-M8-06 perf: three_years_seeds', () => {
  it.each(THREE_YEARS_20_SEEDS)('runs $seed (peril $peril) across 3 years', ({ seed, peril }) => {
    const res = runThreeYearsSeed(seed, peril);
    const line = `[three_years_seeds] ${res.seed} (peril ${res.peril}): pop=${res.y3Pop} (Y1:${res.y1Pop}, Y2:${res.y2Pop}), wealth=${res.y3Wealth} (Y1:${res.y1Wealth}, Y2:${res.y2Wealth}), deaths(dwarf=${res.dwarfDeaths}, tame=${res.tameDeaths}), waves=${res.wavesCount} (+${res.totalImmigrants} dw), raids=${res.raidsCount}, meals=${res.mealsEaten}, drinks=${res.drinksDrunk}, moodAvg=${res.avgMood}, extinct=${res.extinctDay ?? 'none'}`;
    console.log(line);
  });

  // Runs last, over the seeds that reached their end of the file. A seed stopped early by an invariant
  // fails on its own and counts here as neither alive nor grown. T-513: one sweep's set figures turn
  // on the timeline (a peril-0 seed starving in one shift and not the next), so the set rule is judged
  // over the pooled shifted sweeps (three_years_sweep_verdict.test.ts) and printed here.
  it('as a set: prints how many fortresses are alive at year 1, and how many peril-0 fortresses grow and are fed', () => {
    const alive = survival.filter((row) => row.y1Pop > 0);
    const peril0 = survival.filter((row) => row.peril === 0);
    const grown = peril0.filter((row) => row.y3Pop > EMBARK_SIZE);
    const dead = survival.filter((row) => row.y1Pop <= 0).map((row) => row.seed);
    const small = peril0.filter((row) => row.y3Pop <= EMBARK_SIZE).map((row) => row.seed);
    const hungry = peril0.filter((row) => row.needDeaths > 0).map((row) => `${row.seed}: ${row.needDeaths}`);
    console.log(`[three_years_seeds_set] ${JSON.stringify({ seeds: survival.length, alive: alive.length, grown: grown.length, dead, small, hungry })}`);
    expect(survival.length, 'seeds that reached the end of the file').toBeGreaterThan(0);
  });
});
