/**
 * T-1569: the great beasts measured (18 § Great beasts). Observation only; not part of `npm test`.
 *
 *  - `schedule`: the schedule alone, no world stepped: `T1569_HALLS` (2000) halls a region peril over ten years, with
 *    the raids' and sieges' own schedule beside it so that a siege takes its season, at the renown the measured halls
 *    keep (`T1569_RENOWN`: the renown at the end of years 1 to 4 and after, 20,37,53,66,75), in each of `T1569_BIOMES`
 *    (temperate_hills), with every beast that can come there (T-1574);
 *  - `doors`: a hall of thirty behind a shut door with food, ale and goats left out and nobody striking, `T1569_N`
 *    (24) visits: what is lost;
 *  - `squad`: the same hall with its door open and one squad sent to kill him as he comes (`T1569_SQUADS`, the squads of
 *    `wild-squad-arena.ts`): whether he fled or fell, and the dead.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1569_beasts.test.ts -f perf_env="T1569=schedule,doors,squad"
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import { contentRegistry } from '@content/loader';
import { C, type BeastTook } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { seasonOf } from '@core/calendar';
import { TileKind } from '@core/map3d';
import { RngStream, seedFor } from '@core/rng';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { beastDay, beastVisitOver, greatBeastRow, seasonCount, type BeastState } from '@systems/threats/beast-schedule';
import { applyScheduleStep, initScheduleAtEmbark, nextRenownStep } from '@systems/threats/schedule';
import { beastComes, beastHall, Z } from '../scenarios/beast-arena';
import { fieldSquad, type ArenaSquad } from '../scenarios/wild-squad-arena';

const KINDS = (process.env['T1569'] ?? '').split(',');
const HALLS = Number(process.env['T1569_HALLS'] ?? 2000);
const RENOWN = (process.env['T1569_RENOWN'] ?? '20,37,53,66,75').split(',').map(Number);
const N = Number(process.env['T1569_N'] ?? 24);
const SQUADS = (process.env['T1569_SQUADS'] ?? 'copper,iron3-full,iron5,iron5-skilled,steel5').split(',') as ArenaSquad[];
const OUT = 'out/t1569-beasts.txt';
const BIOMES = (process.env['T1569_BIOMES'] ?? 'temperate_hills').split(',');
const YEARS = 10;

const say = (line: string): void => { mkdirSync('out', { recursive: true }); appendFileSync(OUT, `${line}\n`); console.log(line); };
const mean = (xs: readonly number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const at = (xs: readonly number[], q: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))] ?? 0;
const r1 = (x: number): number => Math.round(x * 10) / 10;

/** The renown of a day, straight between the ends of the years. */
function renownAt(day: number): number {
  const year = day / DAYS_PER_YEAR;
  const k = Math.floor(year);
  const from = k === 0 ? 0 : RENOWN[Math.min(k - 1, RENOWN.length - 1)] as number;
  const to = RENOWN[Math.min(k, RENOWN.length - 1)] as number;
  return Math.round(from + (to - from) * (year - k));
}

function scheduleOfHall(peril: number, seed: string, biome: string): { days: number[]; species: string[]; sieges: number } {
  const registry = contentRegistry();
  const beasts = new RngStream(seedFor(seed, '18.beasts'));
  const raids = new RngStream(seedFor(seed, '18'));
  const entities = { with: () => [], get: () => undefined };
  const map = { w: 4, h: 4, columnSurfaceZ: () => 0, index: (x: number, y: number) => y * 4 + x, kindAt: () => TileKind.Floor, fluidLevelAt: () => 0, validIndex: () => true,
    xOf: (t: number) => t % 4, yOf: (t: number) => Math.floor(t / 4), unpack: (t: number) => ({ x: t % 4, y: Math.floor(t / 4), z: 0 }) };
  let state: BeastState | null = null;
  const schedule = initScheduleAtEmbark(registry, peril, [], raids);
  let step = 0;
  let siegeAt = 0;
  let sieges = 0;
  const days: number[] = [];
  const species: string[] = [];
  let leaves = 0;
  for (let day = 1; day < YEARS * DAYS_PER_YEAR; day += 1) {
    const tick = day * TICKS_PER_DAY;
    const renown = renownAt(day);
    const next = nextRenownStep(peril, [], renown, step);
    if (next !== step) { step = next; applyScheduleStep(schedule, registry, peril + step, [], tick, raids); }
    const siege = schedule.get('siege');
    if (siege !== undefined && siege.earliestTick >= 0 && tick >= siege.nextTick && tick >= siege.earliestTick && !(peril <= 2 && seasonOf(tick) === 3)) {
      sieges += 1;
      siegeAt = tick + TICKS_PER_DAY + 1;
      siege.nextTick = tick + raids.int(siege.intervalMin, siege.intervalMax) * TICKS_PER_DAY;
      if (state !== null) state.held = seasonCount(tick);
    }
    if (siegeAt > 0 && tick >= siegeAt) { siegeAt = 0; if (state !== null) state.held = seasonCount(tick); }
    const ctx = { registry, tick, emit: () => undefined, readers: { has: (id: string) => id === '10', of: () => ({ adults: () => [1], skill: () => 0 }) }, world: { rngFor: () => beasts, entities, map } } as unknown as TickContext;
    if (leaves > 0 && tick >= leaves && state !== null) {
      beastVisitOver(state, { species: species[species.length - 1] ?? '', tick, outcome: 'left', took: [] }, { peril, traits: [] }, registry);
      leaves = 0;
    }
    const before: number = days.length;
    if (leaves === 0) state = beastDay(state, { peril, biome, traits: [], renown, siegeComing: siegeAt > 0 }, ctx);
    if (state?.coming !== undefined && days.length === before) {
      days.push(day);
      species.push(state.coming.species);
      leaves = state.coming.arrivalTick + (greatBeastRow(registry, state.coming.species)?.stayDays ?? 3) * TICKS_PER_DAY;
      delete state.coming;
    }
  }
  return { days, species, sieges };
}

interface Trial {
  outcome: string; days: number; food: number; drink: number; animals: number; dead: number; hurt: number; doors: number; blood: number;
  /** Ticks from the first blow to its end, and from its turning to run. */
  fight: number; ran: number;
}

/** A visit to the hall: behind its shut door, or with `squad` of `wild-squad-arena.ts` before it, sent to kill him as he comes. */
function visit(squad: ArenaSquad | null, seed: number): Trial {
  const { w, door, dwarves } = beastHall({ seed: `t1569-${squad ?? 'doors'}-${seed}`, dwarves: squad === null ? 30 : 12, yard: 90, larder: 90, goats: 4, locked: squad === null });
  if (squad === null) return finish(w, beastComes(w, 'hill_giant').id, door, dwarves);
  const f = fieldSquad(w, squad, 48, 47, Z);
  w.step(50);
  const beast = beastComes(w, 'hill_giant');
  for (const squadId of [f.guard, f.bolts]) if (squadId !== 0) w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: beast.id } });
  return finish(w, beast.id, door, [...dwarves, ...f.soldiers, ...f.casters, ...f.marks]);
}

function finish(w: ReturnType<typeof beastHall>['w'], beast: EntityId, door: EntityId, dwarves: readonly EntityId[]): Trial {
  const ent = w.game.world.entities;
  const from = w.tick;
  let blood = 100;
  let turned = -1;
  let struck = -1;
  for (let k = 0; k < 6 * TICKS_PER_DAY && w.events('BeastLeft').length === 0; k += 1) {
    w.step(1);
    const body = ent.alive(beast) ? ent.get(beast, C.Body) : undefined;
    if (body !== undefined) blood = Math.round((body.blood * 100) / body.maxBlood);
    const visit = ent.get(ent.get(beast, C.Hostile)?.partyId ?? 0, C.Party)?.beast;
    if (struck < 0 && visit?.engaged !== undefined) struck = w.tick;
    if (turned < 0 && visit?.leaving === 'driven_off') turned = w.tick;
  }
  const left = w.events('BeastLeft')[0];
  const took = (left?.['took'] as readonly BeastTook[] | undefined) ?? [];
  const sum = (what: string): number => took.filter((t) => t.what === what).reduce((a, t) => a + t.count, 0);
  const days = (w.tick - from) / TICKS_PER_DAY;
  const dead = dwarves.filter((d) => !ent.alive(d) || ent.has(d, C.Corpse)).length;
  const hurt = new Set(w.events('AttackResolved').filter((e) => e['outcome'] === 'hit' && Number(e['attackerId']) === beast).map((e) => Number(e['defenderId']))).size;
  return { outcome: String(left?.['outcome'] ?? 'timeout'), days, food: sum('food'), drink: sum('drink'), animals: sum('animal'), dead, hurt,
    doors: ent.get(door, C.Building)?.state === 'built' ? 0 : 1, blood, fight: struck < 0 ? 0 : w.tick - struck, ran: turned < 0 ? 0 : w.tick - turned };
}

function report(name: string, trials: readonly Trial[]): void {
  const outcomes = new Map<string, number>();
  for (const t of trials) outcomes.set(t.outcome, (outcomes.get(t.outcome) ?? 0) + 1);
  say(`${name}: n ${trials.length}, ${[...outcomes].map(([k, v]) => `${k} ${v}`).join(', ')}; days ${r1(mean(trials.map((t) => t.days)))}; took food ${r1(mean(trials.map((t) => t.food)))}, drink ${r1(mean(trials.map((t) => t.drink)))}, animals ${r1(mean(trials.map((t) => t.animals)))}; dwarves dead mean ${r1(mean(trials.map((t) => t.dead)))} max ${Math.max(...trials.map((t) => t.dead))}, hit ${r1(mean(trials.map((t) => t.hurt)))}; doors broken ${trials.reduce((a, t) => a + t.doors, 0)}; its blood at the end ${r1(mean(trials.map((t) => t.blood)))}%; ticks from the first blow to its end ${r1(mean(trials.map((t) => t.fight)))}; turned to run ${trials.filter((t) => t.ran > 0).length}, ${r1(mean(trials.filter((t) => t.ran > 0).map((t) => t.ran)))} ticks before the end`);
}

describe('T-1569: great beasts', () => {
  it.runIf(KINDS.includes('schedule'))('the schedule alone', () => {
    for (const scale of [1, 0.6]) {
      const kept = [...RENOWN];
      RENOWN.splice(0, RENOWN.length, ...kept.map((x) => Math.round(x * scale)));
      for (const biome of BIOMES) for (const peril of [1, 2, 3, 4]) {
        const halls = Array.from({ length: HALLS }, (_, k) => scheduleOfHall(peril, `hall-${k}`, biome));
        const first = halls.filter((h) => h.days.length > 0).map((h) => (h.days[0] as number) / DAYS_PER_YEAR + 1);
        const counts = halls.map((h) => h.days.length);
        const gaps = halls.flatMap((h) => h.days.slice(1).map((d, k) => (d - (h.days[k] as number)) / DAYS_PER_YEAR));
        const spread = [0, 1, 2, 3, 4, 5].map((n) => `${n}:${Math.round((100 * counts.filter((c) => (n === 5 ? c >= 5 : c === n)).length) / HALLS)}%`).join(' ');
        const drawn = new Map<string, number>();
        for (const h of halls) for (const s of h.species) drawn.set(s, (drawn.get(s) ?? 0) + 1);
        const all = [...drawn.values()].reduce((a, b) => a + b, 0);
        const which = [...drawn].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${Math.round((100 * n) / all)}%`).join(', ');
        say(`schedule, ${biome}, renown ${RENOWN.join('/')}, peril ${peril}: visits in ${YEARS} years ${r1(mean(counts))} (${spread}); first in Year ${r1(mean(first))} (10% by ${r1(at(first, 0.1))}, half by ${r1(at(first, 0.5))}, 90% by ${r1(at(first, 0.9))}); gap ${r1(mean(gaps))} years (least ${r1(at(gaps, 0))}); sieges ${r1(mean(halls.map((h) => h.sieges)))}; ${which}`);
      }
      RENOWN.splice(0, RENOWN.length, ...kept);
    }
  }, 600_000);

  it.runIf(KINDS.includes('doors'))('behind shut doors', () => {
    report('doors', Array.from({ length: N }, (_, k) => visit(null, k)));
  }, 3_000_000);

  it.runIf(KINDS.includes('squad'))('one squad', () => {
    for (const squad of SQUADS) report(`squad ${squad}`, Array.from({ length: N }, (_, k) => visit(squad, k)));
  }, 3_000_000);
});
