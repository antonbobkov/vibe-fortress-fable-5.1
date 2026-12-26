/**
 * 18 § Great beasts, The schedule: when a great beast is due, what holds the date back, the draws, the
 * warning, and what the player may know of it all. Every draw is on a stream of its own, so the raids of a
 * seed come on the days they always did.
 */

import { dayIndexOf, seasonOf } from '@core/calendar';
import { C, type BeastTook } from '@core/components';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { GameEvent } from '@core/events';
import { TileKind, type Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { Edge, EntityId, Tick } from '@core/types';
import type { WeatherReader } from '@systems/weather/reader';
import { MARKED, markDwarf } from './beast-marked';
import { byNight, duskOf } from './beast-nights';
import { BEAST_HERD_TICKS, BEAST_RENOWN_MIN, FIRST_ROLL_DAYS, ROBBED_BEAST_DAYS } from './constants';
import { isAtEdge } from './ai';
import { findEdgeTiles } from './parties';
import { risingRows } from './risings';
import { earliestTickFromRow, type ThreatScheduleRow } from './schedule';

/** The kind in `threatSchedules`, a party's purpose, and its member's role. */
export const BEAST_KIND = 'beast';
/** Its own stream: nothing else draws on it. */
export const BEAST_STREAM = '18.beasts';

/** A row of `greatBeasts` (`creatures.md` § Great beasts, Visits). */
export interface GreatBeastRow {
  readonly id: string;
  readonly species: string;
  readonly biomes: readonly string[];
  readonly peril: number;
  readonly weight: number;
  readonly seasons: readonly number[];
  readonly warningDays: number;
  readonly stayDays: number;
  readonly aim: string;
  readonly perDay: number;
  readonly sated: readonly { readonly what: string; readonly count: number }[];
  readonly livestock?: { readonly perDay: number; readonly maxSize: number; readonly fromDay: number; readonly wild?: true };
  readonly burnsPerDay?: number;
  readonly breaks?: { readonly perDay: number; readonly wooden?: true };
  /** The rules of its own: `dives`, `sows`, `catches`, `chills`, `nights`, `stone`. */
  readonly manner?: readonly string[];
  readonly asleep?: string;
  readonly sack?: { readonly count: number; readonly min: number; readonly max: number };
}

/** One visit that has ended, as the hall remembers it. */
export interface BeastVisitRecord {
  readonly species: string;
  /** The tick it ended. */
  readonly tick: Tick;
  readonly outcome: string;
  readonly took: readonly BeastTook[];
  /** The hall's own raid slew it in its lair. Absent: it was here. */
  readonly abroad?: true;
}

/** 18 § State: the great beasts' schedule. Absent before the first day a beast could be due, and for good at peril 0. */
export interface BeastState {
  /** The next due date. */
  nextTick: Tick;
  /** No date is taken up before this: the rest after a visit. Absent: none. */
  restUntil?: Tick;
  /** The beast that came last. Absent: none has. */
  last?: string;
  /** The season, counted from the first, that last had or announced a siege or a rising. Absent: none. */
  held?: number;
  /** The beast warned of and not yet come. */
  coming?: { species: string; edge: Edge; arrivalTick: Tick; /** The dwarf it wants, for one that wants one. */ marked?: EntityId; markedName?: string };
  /** The visits that have ended, oldest first. Absent: none. */
  visits?: BeastVisitRecord[];
  /** § A lair robbed: the beast that woke to it, and the day from which it is on its way. */
  robbed?: { readonly species: string; readonly place: string; readonly due: Tick };
}

/** What the schedule reads of the hall and its region. */
export interface BeastHall {
  readonly peril: number;
  readonly biome: string;
  readonly traits: readonly string[];
  readonly renown: number;
  /** A siege is warned of and has not come. */
  readonly siegeComing: boolean;
  /** The beast whose lair a raid of the hall's is on its way to or from: it is not on its way here (27). */
  readonly abroad?: string;
}

export function greatBeastRows(registry: Registry): readonly GreatBeastRow[] {
  return registry.derived<readonly GreatBeastRow[]>('greatBeasts');
}

export function greatBeastRow(registry: Registry, id: string): GreatBeastRow | undefined {
  return greatBeastRows(registry).find((r) => r.id === id);
}

/** The schedule row of the region's own peril, never the schedule peril's; null where none ever comes. */
export function beastSchedule(registry: Registry, peril: number, traits: readonly string[]): ThreatScheduleRow | null {
  if (traits.includes('serene_vale')) return null;
  const row = registry.derived<readonly ThreatScheduleRow[]>('threatSchedules').find((r) => r.kind === BEAST_KIND && r.peril === peril);
  return row === undefined || row.earliest === null ? null : row;
}

/** `min(max, base + floor(renown × perRenown))` in thousandths; 0 below `BEAST_RENOWN_MIN`. */
export function beastChance(row: ThreatScheduleRow, renown: number): number {
  if (renown < BEAST_RENOWN_MIN) return 0;
  return Math.max(0, Math.min(row.max, row.base + Math.floor((renown * row.perRenown) / 1000)));
}

/** The beasts a region can send, in row order: its biome's, at its peril; with a season, only those that come in it. */
export function beastsOf(registry: Registry, biome: string, peril: number, season?: number): readonly GreatBeastRow[] {
  return greatBeastRows(registry).filter((r) => r.biomes.includes(biome) && r.peril <= peril && (season === undefined || r.seasons.includes(season)));
}

/** The weighted draw over the rows in their order; the last visitor is left out while another remains. */
export function drawBeast(rows: readonly GreatBeastRow[], last: string | undefined, rng: RngStream): GreatBeastRow | null {
  const others = rows.filter((r) => r.id !== last);
  const pool = others.length > 0 ? others : rows;
  const total = pool.reduce((sum, r) => sum + r.weight, 0);
  if (total <= 0) return null;
  let at = rng.int(0, total - 1);
  for (const row of pool) {
    if (at < row.weight) return row;
    at -= row.weight;
  }
  return null;
}

/** Seasons since the first. */
export function seasonCount(tick: Tick): number {
  return Math.floor(dayIndexOf(tick) / DAYS_PER_SEASON);
}

/** An event that takes a season from the great beasts: a siege warned of or come, or a rising of the dead. */
export function takesSeason(event: GameEvent): boolean {
  if (event.type === 'ThreatWarning' || event.type === 'RaidArrived') return event['kind'] === 'siege';
  return event.type === 'RestlessRose' || event.type === 'RevenantRose' || event.type === 'MistGathering';
}

/** The dead of this region rise every night of this season (18 § Party composition, the dead who rise). */
function deadOfSeason(registry: Registry, traits: readonly string[], season: number): boolean {
  return risingRows(registry).some((r) => traits.includes(r.trait) && r.when.season === season);
}

/** A great beast is on the map. */
export function beastHere(entities: EntityStore): boolean {
  return entities.with(C.Party).some((id) => {
    const p = entities.get(id, C.Party);
    return p?.purpose === BEAST_KIND && p.state !== 'gone';
  });
}

/** Whether anything holds a due date back today; the date then waits, and is not rolled again. */
export function beastHeld(state: BeastState, hall: BeastHall, tick: Tick, registry: Registry, entities: EntityStore): boolean {
  return state.coming !== undefined || beastHere(entities) || tick < (state.restUntil ?? 0) || hall.siegeComing ||
    state.held === seasonCount(tick) || deadOfSeason(registry, hall.traits, seasonOf(tick));
}

/** The map's land edges, those with ground a beast could come in on, in the order n, e, s, w. */
function landEdges(map: Map3D): Edge[] {
  return (['n', 'e', 's', 'w'] as const).filter((edge) => findEdgeTiles(map, edge, 1).some((t) => isAtEdge(t, edge, map) && map.kindAt(t) === TileKind.Floor));
}

/**
 * Once a day (`DayPassed`). The state starts on the first day of the row's `earliest`, or on the first day of a
 * later save that has none, with a first date rolled as every kind's is. On a due date nothing holds back, in this
 * order: the chance, the beast, the edge, and always the days to the next date. A chance of 0 draws only the last.
 */
export function beastDay(state: BeastState | null, hall: BeastHall, ctx: TickContext): BeastState | null {
  const row = beastSchedule(ctx.registry, hall.peril, hall.traits);
  if (row === null) return state;
  const { tick } = ctx;
  if (state?.robbed !== undefined && tick >= state.robbed.due && hall.abroad === undefined && !beastHeld({ ...state, restUntil: 0 }, hall, tick, ctx.registry, ctx.world.entities)) {
    const { species } = state.robbed;
    delete state.robbed;
    const beast = greatBeastRow(ctx.registry, species);
    if (beast !== undefined) onItsWay(state, beast, ctx, ctx.world.rngFor(BEAST_STREAM));
    return state;
  }
  const earliest = earliestTickFromRow(row.earliest);
  if (tick < earliest) return state;
  const rng = ctx.world.rngFor(BEAST_STREAM);
  const [min, max] = row.intervalDays;
  state ??= { nextTick: dayIndexOf(tick) * TICKS_PER_DAY + rng.int(1, Math.min(min, FIRST_ROLL_DAYS)) * TICKS_PER_DAY };
  if (tick < state.nextTick || beastHeld(state, hall, tick, ctx.registry, ctx.world.entities)) return state;
  const chance = beastChance(row, hall.renown);
  if (chance > 0 && rng.int(0, 999) < chance) {
    const beast = drawBeast(beastsOf(ctx.registry, hall.biome, hall.peril, seasonOf(tick)).filter((r) => r.species !== hall.abroad), state.last, rng);
    if (beast !== null) onItsWay(state, beast, ctx, rng);
  }
  state.nextTick = tick + rng.int(min, max) * TICKS_PER_DAY;
  return state;
}

/** One has been seen, and by which edge it will come. */
function onItsWay(state: BeastState, beast: GreatBeastRow, ctx: TickContext, rng: RngStream): void {
  const { tick } = ctx;
  const edges = landEdges(ctx.world.map);
  const mark = beast.aim === MARKED ? markDwarf(ctx) : undefined;
  if (edges.length === 0 || mark === null) return;
  const edge = edges[rng.int(0, edges.length - 1)] as Edge;
  const seen = ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').visibilityModifier() : 100;
  const lead = Math.floor((beast.warningDays * TICKS_PER_DAY * seen) / 100);
  state.coming = { species: beast.id, edge, arrivalTick: byNight(beast) ? duskOf(ctx, tick + lead) : tick + lead + 1, ...(mark === undefined ? {} : { marked: mark.id, markedName: mark.name }) };
  ctx.emit({
    type: 'ThreatWarning', kind: BEAST_KIND, civ: BEAST_KIND, sizeBand: 'few', edge, species: beast.id, breakers: [], ...(mark === undefined ? {} : { marked: mark.id, name: mark.name }),
  });
}

/**
 * § A lair robbed: a raid of the hall's comes home from a great beast's lair (27's `PlaceSacked`). One that was slain there
 * comes no more, as if it had been slain here; one that woke while they carried off its heap comes for it.
 */
export function beastAbroad(
  state: BeastState, raid: { readonly species: string; readonly tick: Tick; readonly slain: boolean; readonly robbed: boolean; /** It was not at home. */ readonly out?: boolean; readonly place: string }, hall: BeastHall, ctx: TickContext,
): void {
  const { species, tick, slain, robbed, place } = raid;
  if (slain) {
    if (state.coming?.species === species) delete state.coming;
    if (state.robbed?.species === species) delete state.robbed;
    beastVisitOver(state, { species, tick, outcome: 'slain', took: [], abroad: true }, hall, ctx.registry);
  } else if (robbed && beastSchedule(ctx.registry, hall.peril, hall.traits) !== null) {
    state.robbed = { species, place, due: tick + ctx.world.rngFor(BEAST_STREAM).int(...ROBBED_BEAST_DAYS) * TICKS_PER_DAY };
    ctx.emit({ type: 'BeastRobbed', species, place, ...(raid.out === true ? { out: true } : {}) });
  }
}

/** The state of a hall whose first date no day has rolled yet: that date is the first day one could be due. */
export function firstBeastState(ctx: TickContext, hall: BeastHall): BeastState {
  const row = beastSchedule(ctx.registry, hall.peril, hall.traits);
  return { nextTick: Math.max(ctx.tick, row === null ? 0 : earliestTickFromRow(row.earliest)) };
}

/** A visit has ended: the rest begins, and no date falls inside it. */
export function beastVisitOver(state: BeastState, visit: BeastVisitRecord, hall: Pick<BeastHall, 'peril' | 'traits'>, registry: Registry): void {
  const rest = Number(beastSchedule(registry, hall.peril, hall.traits)?.extra?.['restDays'] ?? 0) * TICKS_PER_DAY;
  state.restUntil = visit.tick + rest;
  state.nextTick = Math.max(state.nextTick, state.restUntil);
  state.last = visit.species;
  (state.visits ??= []).push(visit);
}

/** Whether a beast that takes animals (`livestock`) is on the map, or due within `BEAST_HERD_TICKS`. */
export function beastAfterHerd(state: BeastState | null, entities: EntityStore, tick: Tick, registry: Registry): boolean {
  const hunts = (species: string): boolean => greatBeastRow(registry, species)?.livestock !== undefined;
  const coming = state?.coming;
  if (coming !== undefined && coming.arrivalTick - tick <= BEAST_HERD_TICKS && hunts(coming.species)) return true;
  return entities.with(C.Party).some((id) => {
    const P = entities.get(id, C.Party);
    return P?.beast !== undefined && P.state !== 'gone' && hunts(P.beast.species);
  });
}

/** What the player may know of the great beasts (18 § Player-facing behavior): never a date. */
export interface BeastOutlook {
  /** The first season and year one may come (year 1 is the first); null for a region none comes to. */
  readonly from: { readonly season: number; readonly year: number } | null;
  /** It is not that season yet. */
  readonly early: boolean;
  /** The chance at a due date by today's renown, in thousandths. */
  readonly chance: number;
  /** About how many years lie between two visits at today's renown, at least 1; 0 with no chance. */
  readonly years: number;
  /** The rest after the last visit runs. */
  readonly resting: boolean;
  /** The beasts the region can send, in their order. */
  readonly sends: readonly string[];
  readonly coming: { readonly species: string; readonly edge: Edge; readonly arrivalTick: Tick; readonly marked?: EntityId; readonly markedName?: string } | null;
  /** One that was robbed in its lair and has yet to set out; null: none. */
  readonly robbed: string | null;
  /** The visits that have ended, oldest first. */
  readonly visits: readonly BeastVisitRecord[];
}

/** `(rest + (1000 / chance − 1) × mean interval) / 112`, to the nearest year. */
export function beastYears(row: ThreatScheduleRow, chance: number): number {
  if (chance <= 0) return 0;
  const mean = (row.intervalDays[0] + row.intervalDays[1]) / 2;
  const rest = Number(row.extra?.['restDays'] ?? 0);
  return Math.max(1, Math.round((rest + (1000 / chance - 1) * mean) / DAYS_PER_YEAR));
}

export function beastOutlook(state: BeastState | null, hall: Omit<BeastHall, 'siegeComing'>, tick: Tick, registry: Registry): BeastOutlook {
  const row = beastSchedule(registry, hall.peril, hall.traits);
  const chance = row === null ? 0 : beastChance(row, hall.renown);
  return {
    from: row === null || row.earliest === null ? null : { season: row.earliest.season, year: row.earliest.year },
    early: row !== null && tick < earliestTickFromRow(row.earliest),
    chance,
    years: row === null ? 0 : beastYears(row, chance),
    resting: tick < (state?.restUntil ?? 0),
    sends: row === null ? [] : beastsOf(registry, hall.biome, hall.peril).map((r) => r.id),
    robbed: state?.robbed?.species ?? null,
    coming: state?.coming === undefined ? null : { ...state.coming },
    visits: state?.visits ?? [],
  };
}
