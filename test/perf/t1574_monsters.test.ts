/**
 * T-1574: the monsters batch measured. Observation only; not part of `npm test`. `T1574` names the part and
 * `T1574_CASES` its cases, comma-separated; every case writes a line to `out/t1574-<part>.jsonl`.
 *
 *  - `biomes` (`biome:n:peril:monsters`): the wildlife instrument's careful year in any biome, with no armed party and
 *    the dwarves kept fed and watered, so that what kills is an animal: the dangerous arrivals and the deaths. With
 *    `monsters` 0 the later animals and the rats stay away, and what comes is what came before the batch.
 *  - `years` (`seed:peril:biome:years[:0]`; the 0: without the monsters): the scripted hall played on for `years`: every great beast, what it took, and
 *    the hall at the end of each year. The script shelters at a beast's warning, strikes at none and asks for none.
 *  - `visits` (`seed:peril:from`): the scripted hall from day `from` on under one great beast after another, all eight, each let
 *    be by a script that gives no warning's alert and no order, with no armed party about: what a visit costs a hall nobody answers for.
 *  - `trace` (`seed:peril:biome:from:to`): the same hall to day `to`, with every blow at or by a great beast, every death
 *    and every alert of the days from `from` in the log.
 *  - `feast` (`seed:peril:arm`): the scripted hall to the end of its second autumn. `none`: the offer is let go. `yes`: it is called, with
 *    what the hall has. `great`: called, and lent the seats and the good meals it lacks for the evening; the ale is its own.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1574_monsters.test.ts -f cases='["T1574=years T1574_CASES=three-years-p2-1:2:temperate_hills:8"]'
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import type { HeadlessGame } from '@app/headless';
import { hourOf } from '@core/calendar';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat/reader';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import { beastState } from '../scenarios/beast-arena';
import type { TestWorld } from '../scenarios/test-world';
import { MonsterWatch, withoutMonsters } from './monster_watch';
import { playWildlifeYear } from './wildlife_year_fixture';

const PART = process.env['T1574'] ?? '';
const CASES = (process.env['T1574_CASES'] ?? '').split(',').filter((c) => c !== '');
const write = (row: unknown): void => {
  mkdirSync('out', { recursive: true });
  appendFileSync(`out/t1574-${PART}.jsonl`, `${JSON.stringify(row)}\n`);
};
const LONG = 18_000_000;

/** No raid, siege, ambush, bandit or thief is ever due. */
function noParties(game: HeadlessGame): void {
  const schedule = (game.world.scheduler.byId('18') as unknown as { schedule: Map<string, { nextTick: number; earliestTick: number }> }).schedule;
  for (const row of schedule.values()) row.nextTick = Number.MAX_SAFE_INTEGER;
}

function biomeYear(biome: string, n: number, peril: number, monsters: boolean): void {
  let watch: MonsterWatch | undefined;
  const t0 = Date.now();
  let days = 0;
  try {
    const y = playWildlifeYear(`wildlife-${biome}-${n}`, biome, {
      peril, lenient: true,
      prepare: (game) => { if (!monsters) withoutMonsters(game); watch = new MonsterWatch(game); },
      observe: (game) => {
        days = Math.floor(game.tick / TICKS_PER_DAY);
        noParties(game);
        const dwarves = game.world.scheduler.byId('10') as unknown as { setNeed(id: number, need: string, value: number): void };
        for (const id of game.world.entities.with(C.Needs)) if (game.world.entities.get(id, C.Creature)?.faction === 'fortress') { dwarves.setNeed(id, 'hunger', 0); dwarves.setNeed(id, 'thirst', 0); }
      },
    });
    write({ biome, n, peril, monsters, living: y.living, came: y.arrivals, livestockLost: y.livestockLost, days, ...watch?.figures, ms: Date.now() - t0 });
  } catch (error) {
    write({ biome, n, peril, monsters, days, failed: String((error as Error).message).slice(0, 200), ...watch?.figures });
  }
}

function hall(w: TestWorld): Record<string, unknown> {
  const items = w.readers.of<ItemsReader>('13');
  const ent = w.game.world.entities;
  return {
    day: Math.floor(w.tick / TICKS_PER_DAY), living: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
    wealth: Math.round(items.wealth()), renown: Math.round(w.readers.of<ThreatsReader>('18').renown()), spirit: Math.round(w.readers.of<MoraleReader>('15').hallSpirit()),
    drink: items.count('drink'), meals: items.count('easy_meal') + items.count('fine_meal') + items.count('lavish_meal'), plants: items.count('plant_food'),
  };
}

/** The scripted hall, `days` long; `look` is called after every step of the script. */
function play(w: TestWorld, days: number, look: () => void): void {
  const state = setupThreeYearsFortress(w);
  const end = days * TICKS_PER_DAY;
  const opening = 20 * TICKS_PER_DAY;
  while (w.tick < end) {
    playThreeYears(w, state, Math.min(w.tick < opening ? Math.min(100, opening - w.tick) : 300, end - w.tick));
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
    look();
  }
}

function years(seed: string, peril: number, biome: string, n: number, monsters: boolean): void {
  const w = threeYearsWorld(seed, peril, undefined, undefined, undefined, biome);
  if (!monsters) withoutMonsters(w.game);
  const watch = new MonsterWatch(w.game);
  const t0 = Date.now();
  const rows: Record<string, unknown>[] = [];
  const raids: { day: number; kind: string; size: number }[] = [];
  w.game.world.onEvents((batch) => { for (const e of batch) if (e.type === 'RaidArrived') raids.push({ day: Math.floor(w.tick / TICKS_PER_DAY) + 1, kind: String(e['kind']), size: Number(e['size']) }); });
  let failed: string | undefined;
  let last = 0;
  try {
    play(w, n * DAYS_PER_YEAR, () => {
      const season = Math.floor(w.tick / (TICKS_PER_DAY * DAYS_PER_YEAR / 4));
      if (season === last) return;
      last = season;
      rows.push(hall(w));
      console.log(`${seed} p${peril} ${biome} ${JSON.stringify(rows[rows.length - 1])} beasts ${watch.figures.beasts.length} (${Math.round((Date.now() - t0) / 1000)} s)`);
    });
  } catch (error) { failed = String((error as Error).message).slice(0, 300); }
  write({ seed, peril, biome, years: n, monsters, rows, raids, ...(failed === undefined ? {} : { failed, at: Math.floor(w.tick / TICKS_PER_DAY) }), ...watch.figures, ms: Date.now() - t0 });
}

const VISITS = ['iron_boar', 'hill_giant', 'dawn_troll', 'roc', 'hoard_drake', 'old_root', 'rime_wyrm', 'black_hound'];

function visits(seed: string, peril: number, from: number): void {
  const w = threeYearsWorld(seed, peril);
  const watch = new MonsterWatch(w.game);
  const ent = w.game.world.entities;
  const t0 = Date.now();
  let hits = 0;
  let engagedBy = '';
  let now: { species: string; before: Record<string, unknown>; seen: number } | undefined;
  let k = 0;
  let due = 0;
  w.game.world.onEvents((batch) => {
    for (const e of batch) {
      if (e.type === 'AttackResolved' && e['outcome'] === 'hit' && ent.get(Number(e['attackerId']), C.Creature)?.faction === 'hostile:beast' && ent.has(Number(e['defenderId']), C.Labors)) hits += 1;
      if (e.type === 'BeastEngaged') engagedBy = `${ent.has(Number(e['by']), C.Soldier) ? 'soldier' : Number(e['by']) === 0 ? 'trap' : 'other'}`;
    }
  });
  play(w, from + 72, () => {
    const day = Math.floor(w.tick / TICKS_PER_DAY);
    if (day < from) return;
    noParties(w.game);
    const system = beastState(w);
    const on = ent.with(C.Party).some((id) => ent.get(id, C.Party)?.beast !== undefined && ent.get(id, C.Party)?.state !== 'gone');
    if (now !== undefined && !on && system.beasts?.coming === undefined) {
      const beast = watch.figures.beasts[now.seen];
      // The wounded of one visit may die in the days after it.
      if (due === 0) due = w.tick + 2 * TICKS_PER_DAY;
      if (w.tick < due) return;
      write({ seed, peril, day, ...now, ...beast, hits, engagedBy, after: hall(w) });
      now = undefined;
      due = 0;
      hits = 0;
      engagedBy = '';
    }
    if (now !== undefined || on || k >= VISITS.length) return;
    const species = VISITS[k] as string;
    const nights = species === 'dawn_troll' || species === 'black_hound';
    system.beasts = { nextTick: Number.MAX_SAFE_INTEGER, coming: { species, edge: (['n', 'e', 's', 'w'] as const)[k % 4] as 'n', arrivalTick: nights ? (day + 1) * TICKS_PER_DAY + 19 * TICKS_PER_HOUR : w.tick + 100 } };
    now = { species, before: hall(w), seen: watch.figures.beasts.length };
    // It comes unwarned; the watch enters a visit at its warning.
    watch.figures.beasts.push({ species, warned: day, renown: 0, took: {}, broke: 0, dwarves: 0 });
    k += 1;
  });
  console.log(`[visits] ${seed} ${k} beasts, ${Math.round((Date.now() - t0) / 1000)} s`);
}

function trace(seed: string, peril: number, biome: string, from: number, to: number): void {
  const w = threeYearsWorld(seed, peril, undefined, undefined, undefined, biome);
  const ent = w.game.world.entities;
  const creatures = w.game.registry.table<{ id: string }>('creatures');
  const at = (id: number): string => {
    const q = ent.get(id, C.Position);
    return q === undefined ? '-' : `${q.x},${q.y},${q.z}${w.map.hasFlag(w.index(q.x, q.y, q.z), TileFlag.Outdoor) ? '' : ' in'}`;
  };
  const squads = (): Set<number> => new Set(w.readers.of<CombatReader>('16').squads().flatMap((sq) => sq.members));
  const who = (id: number): string => {
    const c = ent.get(id, C.Creature);
    const doing = ent.get(id, C.Brain);
    return `${creatures.byIndex(c?.species ?? -1)?.id ?? '?'} ${id}${squads().has(id) ? ' soldier' : ''} ${doing === undefined ? '' : `${doing.behavior}/${doing.activity}`} @${at(id)}`;
  };
  const great = (id: number): boolean => ent.get(id, C.Creature)?.faction === 'hostile:beast';
  const party = (id: number): string => {
    const p = ent.get(ent.get(id, C.Hostile)?.partyId ?? 0, C.Party);
    return `${p?.state ?? '-'} target ${w.game.world.services.combat?.targetOf(id as EntityId) ?? 0} engaged ${p?.beast?.engaged ?? '-'}`;
  };
  w.game.world.onEvents((batch) => {
    const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    if (day < from) return;
    for (const e of batch) {
      const say = (text: string): void => { console.log(`[trace] d${day} t${w.tick} ${e.type} ${text}`); };
      if (e.type === 'AttackResolved') {
        const a = Number(e['attackerId']);
        const d = Number(e['defenderId']);
        if (great(a)) say(`${String(e['outcome'])} ${String(e['amount'])}: beast at ${who(d)}; ${party(a)}`);
        else if (great(d)) say(`${String(e['outcome'])} ${String(e['amount'])}: ${who(a)} at the beast @${at(d)}; ${party(d)}`);
      } else if (e.type === 'CreatureDied' && e['faction'] === 'fortress') say(`${who(Number(e['id']))} ${String(e['cause'])} killer ${Number(e['killerId'] ?? 0)}`);
      else if (e.type === 'BeastEngaged') say(`by ${who(Number(e['by']))}; ${party(Number(e['id']))}`);
      else if (e.type.startsWith('Beast') || e.type === 'AlertChanged' || e.type === 'DoorBroken' || e.type === 'ThreatWarning' || e.type === 'SquadOrderIssued' || e.type === 'OutdoorWrecked' || e.type === 'BuildingRemoved') say(JSON.stringify(e).slice(0, 300));
    }
  });
  // Each morning, the stills: their orders, what holds them and the hour's job.
  const shop = w.game.registry.table<{ id: string }>('buildings');
  const recipes = w.game.registry.table<{ id: string }>('recipes');
  w.game.world.onEvents((batch) => {
    if (!batch.some((e) => e.type === 'DayPassed') || Math.floor(w.tick / TICKS_PER_DAY) + 1 < from) return;
    for (const id of ent.with(C.Workshop)) {
      const b = ent.get(id, C.Building);
      if (b === undefined || shop.byIndex(b.type)?.id !== 'still') continue;
      const { orders, ...rest } = ent.get(id, C.Workshop)!;
      console.log(`[trace] d${Math.floor(w.tick / TICKS_PER_DAY) + 1} still ${id} ${b.state} ${JSON.stringify(rest)} ${JSON.stringify(orders.map((o) => ({ ...o, recipe: recipes.byIndex(o.recipe)?.id })))}`);
    }
  });
  play(w, to, () => {});
  write({ seed, peril, biome, to, ...hall(w) });
}

/** Lends the hall the seats and the good meals its feast lacks; gives back what puts the seats away again. */
function lend(w: TestWorld): () => void {
  const view = w.readers.of<DwarvesReader>('10').midwinter();
  const buildings = w.readers.of<BuildingsReader>('14');
  if (view === null) return () => {};
  const of = (part: string): { have: number; need: number } => view.parts.find((p) => p.part === part) ?? { have: 0, need: 0 };
  const meals = of('meals');
  const hearth = buildings.get(buildings.hearth())?.origin ?? 0;
  const spot = Array.from(w.map.neighbors8(hearth)).find((t) => w.readers.pathing.passable(t, 'walker')) ?? hearth;
  for (let left = meals.need - meals.have; left > 0; left -= 10) w.spawnItem('lavish_meal', 'boar_meat', spot, Math.min(10, left));
  const seats = of('seats');
  const own = buildings.diningSeats;
  const lent = Array.from({ length: Math.max(0, seats.need - seats.have) }, () => 0 as EntityId);
  (buildings as { diningSeats: () => EntityId[] }).diningSeats = () => [...own.call(buildings), ...lent];
  return () => { (buildings as { diningSeats: () => EntityId[] }).diningSeats = own; };
}

function feast(seed: string, peril: number, arm: string): void {
  const w = threeYearsWorld(seed, peril);
  const watch = new MonsterWatch(w.game);
  const t0 = Date.now();
  const waves: Record<string, unknown>[] = [];
  const rows: Record<string, unknown>[] = [];
  let said: unknown;
  let dry = 0;
  let days = 0;
  let back: (() => void) | undefined;
  let seen = 0;
  w.game.world.onEvents((batch) => {
    for (const e of batch) {
      const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
      if (e.type === 'MidwinterFeast') { said = { day, grade: e['grade'], came: e['came'], ale: e['ale'], meals: e['meals'], short: e['short'], lent: back !== undefined }; back?.(); back = undefined; }
      if (e.type === 'ImmigrantsArrived') waves.push({ day, count: e['count'], children: e['children'], guaranteed: e['guaranteed'], feast: e['feast'] === true });
      if (e.type === 'ImmigrationSkipped') waves.push({ day, skipped: e['reason'] });
    }
  });
  play(w, 2 * DAYS_PER_YEAR - 28, () => {
    const day = Math.floor(w.tick / TICKS_PER_DAY);
    if (arm !== 'none' && day < DAYS_PER_YEAR && w.readers.of<DwarvesReader>('10').midwinter()?.state === 'offered') w.submit({ type: 'AnswerMidwinter', answer: 'yes' });
    const view = w.readers.of<DwarvesReader>('10').midwinter();
    if (arm === 'great' && back === undefined && view?.state === 'called' && view.days === 0 && hourOf(w.tick) >= 8) back = lend(w);
    if (day === seen) return;
    seen = day;
    if (day < 84) return;
    days += 1;
    const row = hall(w);
    if (Number(row['drink']) === 0) dry += 1;
    if (day % 7 === 0) rows.push(row);
  });
  write({ seed, peril, arm, feast: said, waves, rows, daysDry: dry, daysSeen: days, dwarves: watch.figures.dwarves, ms: Date.now() - t0 });
}

describe('T-1574 the monsters batch measured', () => {
  for (const one of CASES) {
    const p = one.split(':');
    it.runIf(PART === 'biomes')(`biomes ${one}`, () => biomeYear(p[0]!, Number(p[1]), Number(p[2]), p[3] !== '0'), LONG);
    it.runIf(PART === 'years')(`years ${one}`, () => years(p[0]!, Number(p[1]), p[2]!, Number(p[3]), p[4] !== '0'), LONG);
    it.runIf(PART === 'visits')(`visits ${one}`, () => visits(p[0]!, Number(p[1]), Number(p[2])), LONG);
    it.runIf(PART === 'trace')(`trace ${one}`, () => trace(p[0]!, Number(p[1]), p[2]!, Number(p[3]), Number(p[4])), LONG);
    it.runIf(PART === 'feast')(`feast ${one}`, () => feast(p[0]!, Number(p[1]), p[2]!), LONG);
  }
  it.skipIf(CASES.length > 0)('has cases to play', () => { /* T1574 and T1574_CASES name them. */ });
});
