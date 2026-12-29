/**
 * 10 Dwarves: the system. `02-systems/10-dwarves.md` § Skills and experience, § Behavior selection
 * (steps 7 and 9), § Movement, § Titles (commands), § State, § Interfaces; `algorithms/creature-
 * brains.md` § Dwarf brain. Needs, activities, relationships and the other behaviors join in M4.
 */

import { C, type Needs } from '@core/components';
import { ATTRIBUTE_BASELINE, DAYS_PER_SEASON, NEED_MAX, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext, type ThoughtSource, type WorldLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { calledUp, CARRIED_ACTIVITY, chilled, hasHostileInSight, onWatch, tickDwarf, UNCONSCIOUS_ACTIVITY, WATCH_TICKS, type BrainHost } from './brain';
import type { CombatReader } from '@systems/combat/reader';
import type { HealthReader } from '@systems/health/reader';
import type { JobsReader } from '@systems/jobs';
import { makeReader, type DwarvesReader } from './reader';
import { dwarfSpeed, heavyCarry, jobXp } from './rules/skills';
import { grantXp } from './skills';
import { fallIn, fallWater, type FallWater } from '@systems/fluids/falls';
import type { FluidsReader } from '@systems/fluids/reader';
import type { TerrainReader } from '@systems/terrain/reader';
import { movementEffects, type MoveFacts } from './movement-effects';
import { beastSleeps, hidesOn, letsLie, sleepersGround } from './sleeping-beast';
import type { DwarvesStateV1, ThreatMemory, TitleName } from './state';
import { TileFlag } from '@core/map3d';
import type { WeatherReader } from '@systems/weather';
import { dayOfSeasonOf, seasonOf, yearOf } from '@core/calendar';
import type { ItemsReader } from '@systems/items';
import { borneArtEffects } from '@systems/items/item-effects';
import type { BuildingsReader } from '@systems/buildings';
import { CRITICAL, NEED_NAMES, advanceNeeds, crossed, firstCritical, pastHoldMark, raiseNeed, type NeedName } from './needs';
import { ADULT_AGE_YEARS, DEHYDRATE_DAYS, EMBERS_PACE_PERCENT, FALL_LOOK_TICKS, GIVE_UP_TICKS, GRUDGE_DAYS, MIST_JOY, MIST_THOUGHT_COOLDOWN, WARM_SPRING_JOY, SLEEP_NEED_MIN, STARVE_DAYS, TALK_FADE_DAYS, THREAT_RADIUS, TIPSY_SLOW_PERCENT, VIEW_AGAIN_DAYS, WISH_AGAIN_TICKS, WISH_DAY, WISH_REMIND_DAYS } from './constants';
import { fadeGrudges, fadeTies } from './ties';
import { Activities, hallStand, wagonStand, drinkingWater } from './activities';
import { watchPyre } from './pyre-watch';
import { Mourning } from './mourning';
import { bitingCold, wagonOutOfCold } from './shelter';
import { wentAstray } from '@systems/combat/factions';
import { SMOKE_RADIUS } from '@systems/materials/constants';
import { TALLOW_SMOKE_PERMILLE } from '@systems/buildings/constants';
import { SMOKEHOUSE_HUNGER } from '@systems/workshops/constants';
import { SMOKEHOUSE_RECIPES, dwarvesNear } from '@systems/morale/thoughts';
import { WHIMS_STREAM, whimBed, whimFacts, whimMade, whimMet, whimPieces, whimProgress, whimRows, whimsToDraw, whimNear, whimNearer, type Whim, type WhimBed, type WhimFacts, type WhimRow } from './whims';
import { Embers } from './embers';
import { HarvestEvening } from './harvest';
import { Midwinter, type FeastGrade } from './midwinter';
import type { WhimView } from './reader';
import type { HallMoment } from '@systems/legend';
import { habitThoughts, keepCompany } from './habits';
import { Inspirations } from './inspiration';
import { Lingerers } from './lingering';

export { makeReader, type DwarvesReader, type WhimView } from './reader';
export { GRAVE_WISH, heldBack, LINGERER_SPECIES, type BodyState } from './lingering';
export { habitOf, nightsOf } from './habits';
export type { HarvestView, HarvestWantId, HarvestWantView } from './harvest';
export type { MidwinterView, SetAside } from './midwinter';
export { INSPIRED_JOB, MAKING_SKILLS, places, type InspirationMark, type InspirationView, type InspireKept, type InspireNeedView } from './inspiration';
export { CARRIED_ACTIVITY, COMING_UP_ACTIVITY, WAITING_BELOW_ACTIVITY, HOLDING_WOUND_ACTIVITY, FIGHTING_ACTIVITY, FLEEING_ACTIVITY, HIDING_ACTIVITY, NO_JOB, RETREAT_ACTIVITY, select, tickDwarf, UNCONSCIOUS_ACTIVITY, type BrainHost } from './brain';
export { grantXp } from './skills';
export {
  advanceNeeds,
  crossed,
  WANT,
  CRITICAL,
  NEED_NAMES,
  HUNGER_PER_HOUR,
  THIRST_PER_HOUR,
  REST_AWAKE_PER_HOUR,
  REST_ASLEEP_PER_HOUR,
  SOCIAL_PER_HOUR,
  COMFORT_PER_HOUR,
  PURPOSE_IDLE_PER_HOUR,
  PURPOSE_WORK_PER_HOUR,
  JOY_PER_HOUR,
  type NeedName,
} from './needs';
export { equipStartingClothes, isUnclothed } from './clothing';
export * from './rules/skills';
export { dwarfComponents, freshBrain, SLEEP_START_MAX, SLEEP_START_MIN, type DwarfComponents } from './rules/components';
export { drawLikes, likesItem, LIKES_STREAM, type LikeDef } from './rules/likes';
export type { TitleName } from './state';

export const DWARVES_ID = '10';

const TITLES: readonly TitleName[] = ['thane', 'warden', 'broker', 'chief_medic'];

/** `RenameDwarf`: 1–24 characters. */
export const DWARF_NAME_MAX = 24;

interface SpeciesRow {
  readonly speed: number;
  readonly size: number;
}

/** The season of the winter wishes (`seasonOf`). */
const WINTER = 3;

interface JobTypeRow {
  readonly id: string;
  readonly name: string;
  readonly skill: string | null;
  readonly xp: number;
}

export class DwarvesSystem extends BaseSystem<DwarvesStateV1> {
  readonly id = DWARVES_ID;
  readonly order = 10;
  override readonly subscribes: readonly EventType[] = ['HourPassed', 'DayPassed', 'YearPassed', 'JobCompleted', 'CreatureDied', 'CreatureUnconscious', 'PatientAdmitted', 'PatientDischarged', 'EntitiesMoved', 'SulkHappened', 'ThreatNearby', 'AttackResolved',
    'AlertChanged', 'BuildingStateChanged', 'ItemCrafted', 'MasterworkCreated', 'ArtifactMade', 'SeasonChanged', 'TrainingSession', 'CorpseCreated', 'ItemDestroyed', 'Buried', 'Sat', 'SquadOrderIssued', 'GuestLine', 'GuestFeast', 'GuestGone', 'ItemCreated', 'CropHarvested', 'CavernKeptOut'];
  override readonly ownsCommands: readonly CommandType[] = ['AssignTitle', 'RenameDwarf', 'SetSchedule', 'AnswerInspiration', 'AnswerMidwinter', 'AnswerHarvest'];

  private world: WorldLike | null = null;
  private rng: RngStream | null = null;
  private readerRef: DwarvesReader | null = null;
  private host: BrainHost | null = null;
  private readersRef: InitContext['readers'] | null = null;
  private registryRef: InitContext['registry'] | null = null;
  private titles: Record<TitleName, EntityId> = { thane: 0, warden: 0, broker: 0, chief_medic: 0 };
  private titlesSeeded = false;
  private populationCached = 0;
  private children: EntityId[] = [];
  /** The wagon tile of the arrival, the idle anchor until there is a hearth hall (D-057). */
  wagonTile: TileIndex = -1;
  /** The wagon's stand-in out of the cold, found once a tick (§ Behavior selection, step 9); derived, not saved. */
  private wagonWarmth: { tick: number; tile: TileIndex } | undefined;
  readonly interruptFlags = new Set<EntityId>();
  readonly shutOut = new Set<EntityId>();
  private shelterRevision = -1;
  private connectivityRevision = (): number => -1;
  private shelterRestored = false;
  private shelterCheckPending = false;
  readonly threatened = new Map<EntityId, ThreatMemory>();
  /** § Behavior selection: a dwarf that gave up a fight it could not win ignores that hostile until `until` (saved). */
  readonly gaveUp = new Map<EntityId, { hostileId: EntityId; until: number }>();
  /** § *Let it lie*: the beasts somebody was told to let lie (saved). */
  private readonly toldAsleep = new Set<EntityId>();
  readonly hungerMaxSince = new Map<EntityId, number>();
  readonly thirstMaxSince = new Map<EntityId, number>();
  readonly starvingAnnounced = new Map<EntityId, number>();
  readonly activities = new Activities();
  /** `10` § Mourning: the wake to hold and the graves visited. */
  readonly mourning = new Mourning(this.activities, (id) => this.minded(id)?.hostileId ?? 0);

  /** `10` § The midwinter feast. */
  readonly midwinter = new Midwinter(this.activities, this.mourning);
  /** `10` § The harvest evening. */
  readonly harvest = new HarvestEvening(this.midwinter, this.mourning);
  /** `14` § Carry the hearth: the walk of the embers. */
  readonly embers = new Embers(this.activities, this.mourning);
  /** `10` § The lingering. */
  readonly lingerers = new Lingerers();
  readonly idleAnnounced = new Set<EntityId>();
  readonly sawMasterworks = new Set<string>();
  /** `10` § Movement: a fortress dwarf has stood in the `starfall` crater (saved; absent while false). */
  craterEntered = false;
  /** `10` § The Thane's whim: the whim of the season, judged at the next `SeasonChanged` (saved; absent: none). */
  whim: Whim | null = null;
  /** `10` § The Thane's whim: the season turned and its wish is drawn on `WISH_DAY` (saved; absent: none is due). */
  private whimDue: { id?: string; missed?: true } | null = null;
  /** `10` § The Thane's whim: the wishes of the seasons before, oldest first: the row and the tick it was set (saved; those older than `WISH_AGAIN_TICKS` go at the next draw). */
  private wished: [string, number][] = [];
  /** `10` § The Thane's whim, A missed wish: the row, the tick it was missed and how near the fortress was then (saved). */
  private missedWishes: [string, number, number][] = [];

  /** `10` § Inspiration. */
  readonly inspirations = new Inspirations();

  hasInterrupt(id: EntityId): boolean { return this.interruptFlags.has(id); }
  takeInterrupt(id: EntityId): boolean { return this.interruptFlags.delete(id); }

  /** Whether the dwarf still ignores this hostile after giving up a fight with it; a lapsed record is forgotten. */
  private ignores(id: EntityId, hostileId: EntityId, tick: number): boolean {
    const record = this.gaveUp.get(id);
    if (record === undefined) return false;
    if (tick >= record.until) { this.gaveUp.delete(id); return false; }
    return record.hostileId === hostileId;
  }

  /** The hostile a dwarf remembers, but for a sleeping beast it lets lie (§ *Let it lie*). */
  private minded(id: EntityId): ThreatMemory | undefined {
    const memory = this.threatened.get(id);
    return this.world !== null && letsLie(this.world.entities, memory) ? undefined : memory;
  }

  /** The ground the hall's ways lead round for the beasts that are let lie (22 § Costs); null while there is none. */
  sleepersGround(): ReadonlySet<TileIndex> | null {
    return this.world === null || this.threatened.size === 0 ? null : sleepersGround(this.world.entities, this.world.map, this.threatened.values());
  }

  /** § *Let it lie*: a dwarf about to hide; true when it goes about instead. The first to do so by a beast is told of. */
  private letLie(ctx: TickContext, id: EntityId): boolean {
    const memory = this.threatened.get(id);
    if (memory === undefined) return false;
    const next = hidesOn(ctx.world.entities, memory, ctx.tick);
    this.threatened.set(id, next);
    if (!letsLie(ctx.world.entities, next)) return false;
    if (!this.toldAsleep.has(next.hostileId)) {
      this.toldAsleep.add(next.hostileId);
      ctx.emit({ type: 'BeastLetLie', dwarfId: id, id: next.hostileId, species: ctx.registry.table('creatures').idOf(ctx.world.entities.get(next.hostileId, C.Creature)?.species ?? 0) });
    }
    return true;
  }

  private threatTile(id: EntityId): TileIndex {
    const world = this.world;
    const memory = this.minded(id);
    if (world === null || memory === undefined || !world.entities.alive(memory.hostileId)) return -1;
    const pos = world.entities.get(memory.hostileId, C.Position);
    if (pos === undefined) return -1;
    const tile = memory.tile ?? world.map.index(pos.x, pos.y, pos.z);
    return pos.z === world.map.zOf(tile) && Math.max(Math.abs(pos.x - world.map.xOf(tile)), Math.abs(pos.y - world.map.yOf(tile))) <= THREAT_RADIUS ? tile : -1;
  }

  /**
   * `10` § Behavior selection: a fleeing civilian hit in melee by a wild animal or a cavern monster
   * that is hunting it, at least as fast as itself, is caught; from then on it fights that attacker
   * instead of fleeing. An animal defending its ground (`defendFrom` set, `08` § Wild behavior) and a
   * hostile of a party do not catch it. A soldier off duty is caught by any hit in melee, flight or
   * no flight, and fights with the gear it carries.
   */
  private caughtFleeing(ctx: TickContext, attacker: EntityId, id: EntityId, outcome: unknown): void {
    const entities = ctx.world.entities;
    if (outcome !== 'hit' || !entities.alive(attacker) || !entities.alive(id)) return;
    const soldier = entities.get(id, C.Soldier);
    if (soldier?.onDuty === true) return;
    if (soldier === undefined && entities.get(id, C.Brain)?.behavior !== 'flee') return;
    if (entities.get(id, C.Creature)?.faction !== 'fortress') return;
    if (this.ignores(id, attacker, ctx.tick)) return;
    const mine = entities.get(id, C.Position);
    const theirs = entities.get(attacker, C.Position);
    if (mine === undefined || theirs === undefined || mine.z !== theirs.z ||
      Math.max(Math.abs(mine.x - theirs.x), Math.abs(mine.y - theirs.y)) > 1) return;
    if (soldier === undefined) {
      if ((entities.get(attacker, C.Motion)?.speed ?? 0) < (entities.get(id, C.Motion)?.speed ?? 0)) return;
      // A hunt, or the attack a hunt led to; a defence keeps `defendFrom` (creature-brains.md).
      const wild = entities.get(attacker, C.Wild);
      const hunting = wild !== undefined && (wild.state === 'hunt' || (wild.state === 'attack' && wild.defendFrom === undefined));
      if (!hunting && entities.get(attacker, C.Hostile)?.role !== 'cavern_monster') return;
    }
    this.threatened.set(id, { hostileId: attacker, tick: ctx.tick, tile: ctx.world.map.index(theirs.x, theirs.y, theirs.z), caught: true });
    this.interruptFlags.add(id);
  }

  /** The embark Thane is written by the spawn API before 10's first tick. */
  private seedTitles(): void {
    if (this.titlesSeeded || this.world === null) return;
    for (const id of this.world.entities.with(C.Title)) {
      const title = this.world.entities.get(id, C.Title)?.title;
      if (title !== undefined && title !== 'none') this.titles[title] = id;
    }
    this.titlesSeeded = true;
  }

  private refreshTitleCache(id: EntityId): void {
    if (this.world === null || !this.world.entities.alive(id)) return;
    const title = TITLES.find((name) => this.titles[name] === id) ?? 'none';
    this.world.entities.add(id, C.Title, { title });
  }

  /** The full title set; the singular `Title` component is a display cache (D-121). */
  titlesOf(id: EntityId): TitleName[] {
    this.seedTitles();
    return TITLES.filter((name) => this.titles[name] === id);
  }

  /**
   * 12 § Smoke, salt and the smokehouse: a smokehouse's batch done makes every dwarf within
   * `SMOKE_RADIUS` of it but its worker `SMOKEHOUSE_HUNGER` hungrier (15 gives `smelled_smokehouse`).
   */
  private smelledSmokehouse(event: GameEvent, ctx: TickContext): void {
    if (!SMOKEHOUSE_RECIPES.includes(String(event['recipeId']))) return;
    const footprint = ctx.readers.of<BuildingsReader>('14').get(Number(event['workshopId']))?.footprint ?? [];
    const centre = footprint[4] ?? footprint[0];
    if (centre === undefined) return;
    for (const id of dwarvesNear(ctx, centre, SMOKE_RADIUS)) {
      if (id === event['crafterId']) continue;
      const before = ctx.world.entities.get(id, C.Needs);
      if (before === undefined) continue;
      const after: Needs = { ...before, hunger: Math.min(NEED_MAX, before.hunger + SMOKEHOUSE_HUNGER) };
      ctx.world.entities.add(id, C.Needs, after);
      this.recordCrossings(id, before, after, (e) => ctx.emit(e));
      this.updateMaxSince(id, after, ctx.tick);
    }
  }

  /**
   * `10` § The Thane's whim: each hour, a whim the fortress has met is judged met (`WhimJudged`; 15
   * gives everyone `thane_pleased`) and stays so for its season, whatever is eaten or sold after.
   */
  private whimHour(ctx: TickContext, by: { readonly itemId?: EntityId; readonly byId?: EntityId } = {}): void {
    if (this.whim === null || this.whim.met === true) return;
    const row = whimRows(ctx.registry).find((r) => r.id === this.whim?.id);
    this.seedTitles();
    const thane = this.titles.thane !== 0 && ctx.world.entities.alive(this.titles.thane) ? this.titles.thane : 0;
    if (row === undefined || !whimMet(ctx.readers, ctx.registry, row, thane, this.whim)) return;
    this.whim = { ...this.whim, met: true };
    ctx.emit({ type: 'WhimJudged', thaneId: thane, whimId: row.id, met: true, ...by });
  }

  /**
   * `10` § The Thane's whim: what is made while a `stock` whim stands counts for it, whatever becomes of
   * it (a bed built at once, a meal eaten hot), and a masterwork cut into the stone is one of anything's.
   */
  private whimWork(event: GameEvent, ctx: TickContext): void {
    if (this.whim === null || this.whim.met === true) return;
    const row = whimRows(ctx.registry).find((r) => r.id === this.whim?.id);
    if (row === undefined || row.kind !== 'stock') return;
    const engraved = event.type === 'MasterworkCreated';
    if (engraved && (event['itemId'] !== 0 || row.item !== 'any')) return;
    const itemId = event['itemId'] as EntityId;
    const item = engraved ? undefined : ctx.world.entities.get(itemId, C.Item);
    const units = engraved ? 1 : item === undefined ? 0 : whimMade(ctx.registry, row, item);
    if (units === 0) return;
    this.whim = { ...this.whim, made: (this.whim.made ?? 0) + units };
    const byId = (event['crafterId'] ?? event['makerId']) as EntityId;
    this.whimHour(ctx, row.item === 'any' && !engraved ? { itemId, byId } : {});
  }

  /** `DayPassed`: the season's wish and idea come on days of their own after its first (`10` § The Thane's whim, § Inspiration). */
  private newSeason(event: GameEvent, ctx: TickContext): void {
    const day = Number(event['dayOfSeason'] ?? dayOfSeasonOf(ctx.tick));
    if (day >= WISH_DAY) this.seasonWhim(ctx);
    this.inspirations.day(ctx, day);
  }

  /** `10` § The Thane's whim: on `SeasonChanged`, the whim of the season ending is judged; the next is due on `WISH_DAY`, and a miss is told then. */
  private seasonTurned(ctx: TickContext): void {
    this.whimHour(ctx);
    if (this.whim !== null) this.wished.push([this.whim.id, this.whim.setTick]);
    if (this.whim !== null) this.rememberWish(ctx, this.whim);
    this.whimDue = this.whim === null ? {} : { id: this.whim.id, ...(this.whim.met === true ? {} : { missed: true as const }) };
    this.whim = null;
  }

  /** `10` § The Thane's whim, A missed wish: a wish judged missed is kept with how near it was; one met is a miss no more. */
  private rememberWish(ctx: TickContext, whim: Whim): void {
    const row = whimRows(ctx.registry).find((r) => r.id === whim.id);
    this.missedWishes = this.missedWishes.filter(([id]) => id !== whim.id);
    if (whim.met === true || row === undefined) return;
    this.missedWishes.push([whim.id, ctx.tick, whimNear(ctx.readers, ctx.registry, row, whimFacts(this.reader(), ctx.world.entities), this.titles.thane)]);
  }

  /** `10` § The Thane's whim, A missed wish: the rows missed that are no nearer; one of no quality is let off after `WISH_AGAIN_TICKS`. */
  private stuckWishes(ctx: TickContext, facts: WhimFacts, thane: EntityId): Set<string> {
    const rows = new Map(whimRows(ctx.registry).map((row) => [row.id, row]));
    this.missedWishes = this.missedWishes.filter(([id, tick]) => rows.has(id) && (rows.get(id)?.quality !== undefined || ctx.tick - tick < WISH_AGAIN_TICKS));
    return new Set(this.missedWishes.filter(([id, , near]) => !whimNearer(ctx.readers, ctx.registry, rows.get(id) as WhimRow, facts, thane, near, (item) => ctx.world.entities.get(item, C.Item))).map(([id]) => id));
  }

  /** `10` § The Thane's whim: the wishes the hall met for those who were Thane before this one, as its moments tell it. */
  private gotBefore(ctx: TickContext, thane: EntityId): string[] {
    const moments = ctx.readers.has('24') ? ctx.readers.of<{ moments?(): readonly HallMoment[] }>('24').moments?.() ?? [] : [];
    const name = ctx.world.entities.get(thane, C.Creature)?.name;
    const since = moments.filter((m) => m.k === 'thane' && m.who === name).at(-1)?.t;
    if (since === undefined) return [];
    return moments.filter((m) => m.k === 'whim' && m.t < since).flatMap((m) => m.what ?? []);
  }

  /**
   * `10` § The Thane's whim: on `WISH_DAY`, a whim missed last season is told (`WhimJudged`; 15 gives the Thane alone
   * `thane_grumbled`), then, if the fortress has a Thane, one possible whim is drawn on `WHIMS_STREAM` (`WhimSet`): not the whim
   * just judged while another is possible, and never the whim just judged not met (no whim when it
   * was the only one possible). A `tier` whim keeps the tier wished for.
   */
  private seasonWhim(ctx: TickContext): void {
    if (this.whimDue === null) return;
    this.seedTitles();
    const thane = this.titles.thane !== 0 && ctx.world.entities.alive(this.titles.thane) ? this.titles.thane : 0;
    const previous = this.whimDue.id ?? null;
    const missed = this.whimDue.missed === true;
    this.whimDue = null;
    if (missed) ctx.emit({ type: 'WhimJudged', thaneId: thane, whimId: previous, met: false });
    if (thane === 0) return;
    this.wished = this.wished.filter(([, tick]) => ctx.tick - tick < WISH_AGAIN_TICKS);
    const when = { winter: seasonOf(ctx.tick) === WINTER, first: yearOf(ctx.tick) === 1 };
    const facts = whimFacts(this.reader(), ctx.world.entities);
    const stuck = this.stuckWishes(ctx, facts, thane);
    const recent = new Set([...this.wished.map((w) => w[0]), ...this.gotBefore(ctx, thane)]);
    const possible = whimsToDraw(ctx.readers, ctx.registry, facts, thane, when, { id: previous, missed }, recent, stuck);
    if (possible.length === 0) {
      // Wishes that would be possible but were missed and are no nearer: the Thane names the last of them, and wishes for nothing.
      const held = stuck.size === 0 || (when.winter && when.first) ? [] : whimsToDraw(ctx.readers, ctx.registry, facts, thane, when, { id: null, missed: false }).map((row) => row.id);
      const last = this.missedWishes.slice().reverse().find(([id]) => stuck.has(id) && held.includes(id));
      if (last !== undefined) ctx.emit({ type: 'WhimNone', thaneId: thane, whimId: last[0] });
      return;
    }
    const row = possible[ctx.world.rngFor(WHIMS_STREAM).int(0, possible.length - 1)] as (typeof possible)[number];
    const target = row.kind === 'tier' ? whimProgress(ctx.readers, ctx.registry, row, thane).count : undefined;
    this.whim = { id: row.id, setTick: ctx.tick, ...(target === undefined ? {} : { target }) };
    ctx.emit({ type: 'WhimSet', thaneId: thane, whimId: row.id });
  }

  /** `10` § The Thane's whim: `WISH_REMIND_DAYS` before winter ends, the Thane says again what it still waits for. */
  private winterWhim(ctx: TickContext): void {
    if (seasonOf(ctx.tick) !== WINTER || dayOfSeasonOf(ctx.tick) !== DAYS_PER_SEASON - WISH_REMIND_DAYS + 1) return;
    const view = this.whimView();
    if (view !== null && !view.met && this.titles.thane !== 0) ctx.emit({ type: 'WhimWaiting', thaneId: this.titles.thane, whimId: view.id, daysLeft: WISH_REMIND_DAYS });
  }

  /** The whim of the season, how much of it there is now and whether it is met (the units panel's Thane line), or null. */
  private whimView(): WhimView | null {
    const world = this.world;
    if (this.whim === null || world === null || this.readersRef === null || this.registryRef === null) return null;
    const row = whimRows(this.registryRef).find((r) => r.id === this.whim?.id);
    if (row === undefined) return null;
    this.seedTitles();
    const { have, count, made } = whimProgress(this.readersRef, this.registryRef, row, this.titles.thane, this.whim);
    const done = this.whim.met === true;
    return { id: row.id, text: row.text, met: done || (count > 0 && have >= count), kind: row.kind, count, have, ...(made === true ? { made } : {}), ...(row.kind === 'room' ? { pieces: whimPieces(this.readersRef, this.registryRef, row, this.titles.thane) } : {}), ...(done ? { done } : {}) };
  }

  /** The bed the season's wish waits for (`10` § The Thane's whim, *A bed made up first*), or null when none does. */
  private whimBedView(): WhimBed | null {
    if (this.whim === null || this.whim.met === true || this.readersRef === null || this.registryRef === null) return null;
    const row = whimRows(this.registryRef).find((r) => r.id === this.whim?.id);
    if (row?.bedding === undefined) return null;
    this.seedTitles();
    return whimBed(this.readersRef, this.registryRef, row, this.titles.thane);
  }

  /** TestWorld's direct setup helper uses the same crossing rule as an hourly update. */
  setNeed(id: EntityId, name: NeedName, value: number): void {
    if (this.world === null) throw new Error('10 dwarves: used before init');
    const before = this.world.entities.get(id, C.Needs);
    if (before === undefined || !Number.isFinite(value)) throw new Error(`setNeed: invalid dwarf or value ${id}`);
    const after: Needs = { ...before, [name]: Math.max(0, Math.min(NEED_MAX, value)) };
    this.world.entities.add(id, C.Needs, after);
    this.recordCrossings(id, before, after, (event) => this.world?.emit(event));
    this.updateMaxSince(id, after, this.world.calendar.tick);
  }

  private recordCrossings(id: EntityId, before: Needs, after: Needs, emit: (event: GameEvent) => void): void {
    const change = crossed(before, after);
    if (change.want.length > 0 || change.critical.length > 0) this.interruptFlags.add(id);
    for (const need of change.critical) emit({ type: 'NeedCritical', id, need });
  }

  private updateMaxSince(id: EntityId, n: Needs, tick: number): void {
    for (const [name, map] of [['hunger', this.hungerMaxSince], ['thirst', this.thirstMaxSince]] as const) {
      if (n[name] >= NEED_MAX) {
        if (!map.has(id)) map.set(id, tick);
      } else map.delete(id);
    }
  }

  private hourly(ctx: TickContext, hour: number): void {
    const entities = ctx.world.entities;
    const thirstPercent = ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').thirstModifier() : 100;
    const day = Math.floor(ctx.tick / TICKS_PER_DAY);
    for (const id of this.reader().list()) {
      const before = entities.get(id, C.Needs);
      if (before === undefined) continue;
      this.countCold(ctx, id);
      const brain = entities.get(id, C.Brain);
      const schedule = entities.get(id, C.Schedule);
      const end = entities.get(id, C.Attributes)?.end ?? 50;
      // 10 § Sleeping: the sleep errand, the walk to bed included (rest falls from setting off), and not
      // only lying asleep (core's `liesAsleep`, which a dwarf on its way to bed is not).
      const sleepErrand = brain?.behavior === 'need' && brain.activity === 'sleep';
      const working = brain?.behavior === 'work' && (entities.get(id, C.Worker)?.jobId ?? 0) !== 0;
      let after = advanceNeeds(before, end, thirstPercent, sleepErrand, working, sleepErrand ? this.activities.restPercent(ctx, id) : 100);
      // 25 § Enchantments in combat: an artifact the dwarf bears that makes it thirst.
      for (const e of borneArtEffects(entities, ctx.registry, id)) if (e.kind === 'need_percent') after = raiseNeed(before, after, e.need ?? '', e.value);
      entities.add(id, C.Needs, after);
      this.recordCrossings(id, before, after, (e) => ctx.emit(e));
      // 10 § Sleeping: a dwarf on the sleep errand whose hunger or thirst is further over its critical mark than any
      // other need wakes (or turns back on its way to bed) to eat or drink (the brain abandons the sleep for the critical need, rest kept), when it
      // can reach something to eat or drink. With nothing to serve it, it sleeps on: woken each hour for a
      // meal it cannot have, a dwarf locked in with the drink outside never got its rest (T-883).
      if (sleepErrand && after.rest > 0) {
        const first = firstCritical(after);
        if ((first === 'hunger' || first === 'thirst') && this.activities.canServe(ctx, id, first)) this.interruptFlags.add(id);
      }
      if (schedule?.sleepStartHour === hour && after.rest > SLEEP_NEED_MIN) this.interruptFlags.add(id);
      // 10 § Behavior selection, steps 2 and 5: an order holds a soldier's want back, and a shelter a
      // civilian's rest, hunger and thirst, only to its hold mark. Past it the dwarf selects again each
      // hour, so it serves the need once something can serve it (a sheltering dwarf's hunger or thirst,
      // T-1178, only when something it may reach serves it, as the search costs a path each).
      if ((brain?.behavior === 'duty' && NEED_NAMES.some((name) => pastHoldMark(after, name))) ||
        (brain?.behavior === 'retreat' && (pastHoldMark(after, 'rest') ||
          (['hunger', 'thirst'] as const).some((name) => pastHoldMark(after, name) && this.activities.canServe(ctx, id, name))))) {
        this.interruptFlags.add(id);
      }
      // T-1176: a soldier stands a watch of `WATCH_HOURS` at most. One on duty whose watch has not begun (an
      // order given after the alert) or has run out selects again, to start it or to be relieved.
      if (brain?.behavior === 'duty' && (brain.watchSince === undefined || ctx.tick - brain.watchSince >= WATCH_TICKS) && onWatch(ctx, id)) {
        this.interruptFlags.add(id);
      }
      // 16 § Squads, up for a raid: one of a squad that rests by turns looks each hour whether it is its turn.
      if (brain?.behavior === 'duty' && (brain.raid === 'turns' || brain.inside === 'turns')) this.interruptFlags.add(id);
      // T-1178: a civilian's stretch in shelter is as long as a watch. One whose stretch has run out selects
      // again, to serve its wants or take a turn, or to begin a new stretch where it is.
      if (brain?.behavior === 'retreat' && brain.shelterSince !== undefined && ctx.tick - brain.shelterSince >= WATCH_TICKS) {
        this.interruptFlags.add(id);
      }
      // 10 § Behavior selection, step 3: a resting patient at a critical hunger or thirst looks for food
      // or drink again each hour, so food that comes within reach after the need crossed its mark is found.
      if (brain?.behavior === 'patient' && (after.hunger >= (CRITICAL.hunger as number) || after.thirst >= (CRITICAL.thirst as number))) {
        this.interruptFlags.add(id);
      }
      this.updateMaxSince(id, after, ctx.tick);
      this.announceStarving(id, after, day, (e) => ctx.emit(e));
    }
    this.tallowSmoke(ctx);
  }

  /**
   * § Behavior selection, step 7, *Warming up*: one more hour out in a cold that bites, or none; the
   * hour a civilian at work is chilled, it selects again.
   */
  private countCold(ctx: TickContext, id: EntityId): void {
    const entities = ctx.world.entities;
    const brain = entities.get(id, C.Brain);
    if (brain === undefined) return;
    if (!bitingCold(ctx.world.map, ctx.readers, ctx.world.services.movement?.tileOf(id) ?? -1)) {
      if (brain.coldHours === undefined) return;
      const warm = { ...brain };
      delete warm.coldHours;
      entities.add(id, C.Brain, warm);
      return;
    }
    const cold = { ...brain, coldHours: (brain.coldHours ?? 0) + 1 };
    entities.add(id, C.Brain, cold);
    if (cold.behavior === 'work' && chilled(cold)) this.interruptFlags.add(id);
  }

  /**
   * 14 § Candle stands and lanterns, Tallow smokes: each dwarf standing on a tile lit only by stands
   * burning tallow gets `smoky_hall` at `TALLOW_SMOKE_PERMILLE`, on this stream; the draw is made only
   * for such a dwarf, so a fortress with no tallow stand draws nothing new.
   */
  private tallowSmoke(ctx: TickContext): void {
    if (!ctx.readers.has('14')) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    if (buildings.byType('candle_stand').length === 0) return;
    const map = ctx.world.map;
    for (const id of this.reader().list()) {
      const p = ctx.world.entities.get(id, C.Position);
      if (p === undefined) continue;
      const tile = map.index(p.x, p.y, p.z);
      if (!buildings.tallowSmokeAt(tile)) continue;
      if (this.stream.chance(TALLOW_SMOKE_PERMILLE)) ctx.emit({ type: 'SmokyFuelBurned', workshopId: 0, tile, dwarfId: id });
    }
  }

  private announceStarving(id: EntityId, n: Needs, day: number, emit: (e: GameEvent) => void): void {
    if (this.starvingAnnounced.get(id) === day) return;
    for (const name of ['hunger', 'thirst'] as const) {
      if (n[name] >= NEED_MAX) {
        this.starvingAnnounced.set(id, day);
        emit({ type: 'Starving', id, need: name });
        break;
      }
    }
  }

  private daily(ctx: TickContext): void {
    // `10` § Relationships: every `TALK_FADE_DAYS` days each closeness falls by one (T-1264).
    if (Math.floor(ctx.tick / TICKS_PER_DAY) % TALK_FADE_DAYS === 0) fadeTies(ctx.world.entities, this.everybody());
    // `10` § Relationships: grudges fade after `GRUDGE_DAYS` (T-1411).
    fadeGrudges(ctx.world.entities, this.everybody(), ctx.tick);
    for (const id of this.reader().list()) {
      const brain = ctx.world.entities.get(id, C.Brain);
      const pos = ctx.world.entities.get(id, C.Position);
      if (brain !== undefined && pos !== undefined) {
        const tile = ctx.world.map.index(pos.x, pos.y, pos.z);
        ctx.world.entities.add(id, C.Brain, { ...brain,
          daysUnderground: ctx.world.map.hasFlag(tile, TileFlag.Outdoor) ? 0 : brain.daysUnderground + 1 });
      }
      const n = ctx.world.entities.get(id, C.Needs);
      if (n === undefined) continue;
      this.announceStarving(id, n, Math.floor(ctx.tick / TICKS_PER_DAY), (e) => ctx.emit(e));
      const hungry = this.hungerMaxSince.get(id);
      const thirsty = this.thirstMaxSince.get(id);
      // 10 § Eating and drinking: the damage names its need, hunger when both have run their time.
      const starved = hungry !== undefined && ctx.tick - hungry >= STARVE_DAYS * TICKS_PER_DAY;
      const parched = thirsty !== undefined && ctx.tick - thirsty >= DEHYDRATE_DAYS * TICKS_PER_DAY;
      if (starved || parched) ctx.emit({ type: 'Starvation', id, need: starved ? 'hunger' : 'thirst' });
    }
  }

  /** A birthday is counted at each year boundary; children gain the adult labor grid at 12. */
  private yearly(ctx: TickContext): void {
    const entities = ctx.world.entities;
    const laborCount = ctx.registry.table('labors').size;
    for (const id of this.everybody()) {
      const creature = entities.get(id, C.Creature);
      if (creature === undefined) continue;
      const ageTicks = creature.ageTicks + TICKS_PER_YEAR;
      entities.add(id, C.Creature, { ...creature, ageTicks });
      if (creature.ageTicks >= ADULT_AGE_YEARS * TICKS_PER_YEAR || ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR) continue;
      const labors = entities.get(id, C.Labors);
      if (labors !== undefined) {
        const enabled = new Uint8Array((laborCount >> 3) + 1);
        for (let labor = 1; labor <= laborCount; labor += 1) enabled[labor >> 3] = (enabled[labor >> 3] as number) | (1 << (labor & 7));
        entities.add(id, C.Labors, { enabled });
      }
      ctx.emit({ type: 'DwarfBecameAdult', id });
    }
    this.children = this.reader().children();
  }

  override init(ctx: InitContext): void {
    this.world = ctx.world;
    this.connectivityRevision = () => ctx.readers.pathing.connectivityRevision();
    this.rng = ctx.rng;
    this.readersRef = ctx.readers;
    this.registryRef = ctx.registry;
    this.readerRef = makeReader(ctx.world.entities, ctx.registry, () => { this.seedTitles(); return this.titles; },
      (id) => {
        const mood = ctx.readers.has('15') ? ctx.readers.of<{ productivity(id: EntityId): number }>('15').productivity(id) : 100;
        const health = ctx.readers.has('17') ? ctx.readers.of<{ productivityModifier(id: EntityId): number }>('17').productivityModifier(id) : 100;
        const rate = Math.floor((mood * health) / 100);
        // `10` § Tipsy: a tipsy dwarf works `TIPSY_SLOW_PERCENT` slower.
        return this.activities.isTipsy(id, ctx.world.calendar.tick) ? Math.floor((rate * (100 - TIPSY_SLOW_PERCENT)) / 100) : rate;
      }, (id) => ctx.world.entities.get(id, C.Soldier)?.onDuty ? -1 : this.threatTile(id), (bedId) => {
        if (bedId === 0) return 0;
        let holder = 0;
        for (const [id, plan] of this.activities.plans) {
          if (plan.need === 'rest' && plan.itemId === bedId && ctx.world.entities.alive(id) &&
              ctx.world.entities.get(id, C.Brain)?.behavior === 'need' && (holder === 0 || id < holder)) holder = id;
        }
        return holder;
      }, () => ctx.world.calendar.tick, (id) => this.activities.isTipsy(id, ctx.world.calendar.tick), () => this.whimView(),
      () => ctx.world.fortress.alert !== 'hearth' ? [] : Array.from(this.shutOut).filter((id) => ctx.world.entities.alive(id)).sort((a, b) => a - b),
      (id) => ctx.world.fortress.alert === 'hearth' && this.shutOut.has(id), () => this.wagonTile,
      (id) => {
        // § Player-facing behavior: a dwarf that is down does not think, so its brain's word is stale.
        if (!ctx.readers.has('17') || ctx.readers.of<HealthReader>('17').isConscious(id)) return null;
        return ctx.readers.has('11') && ctx.readers.of<JobsReader>('11').carrierOf(id) !== 0 ? CARRIED_ACTIVITY : UNCONSCIOUS_ACTIVITY;
      },
      (id) => (ctx.world.entities.get(id, C.Soldier)?.onDuty || this.threatTile(id) < 0 ? 0 : this.minded(id)?.hostileId ?? 0),
      { lingerers: () => this.lingerers.list(ctx), bodyState: (dwarfId) => this.lingerers.bodyState(ctx, dwarfId), nightWatch: () => this.lingerers.watch(ctx), fallen: (corpseId) => this.lingerers.fallen(ctx, corpseId),
        inspirations: () => this.inspirations.views(), hasIdeaNamed: (name) => this.inspirations.all.some((i) => i.design.name === name), inspired: () => this.inspirations.marks(), restingMakers: () => this.inspirations.resting(), keptByInspirations: () => this.inspirations.kept(), inspiredJob: (benchId) => this.inspirations.jobAt(benchId),
        midwinter: () => this.midwinter.view(ctx.world.entities, ctx.registry, ctx.readers, this.reader(), ctx.world.calendar.tick), feasting: () => this.midwinter.feasting(), feastWord: (season, year) => this.midwinter.word(season, year),
        harvest: () => this.harvest.view(ctx, this.reader(), ctx.world.calendar.tick), harvestFire: () => this.harvest.fire(), goodSeed: (kind) => this.harvest.goodSeed(kind, ctx.world.calendar.tick),
        guestTable: (n, evening) => this.midwinter.guestTable(ctx.world.entities, ctx.registry, ctx.readers, this.reader(), n, ctx.world.calendar.tick, evening),
        setAside: () => this.midwinter.setAside(ctx.world.entities, ctx.registry, ctx.readers, ctx.world.calendar.tick, () => this.reader()),
        embers: () => this.embers.view(), drinkingWater: (from) => drinkingWater(ctx, from) },
      () => this.whimBedView());
    this.inspirations.init(ctx);
    const jobTypes = ctx.registry.table<JobTypeRow>('jobTypes');
    // § Behavior selection, step 9: the hearth hall tile nearest the dwarf, else the wagon (or its stand-in out of the cold).
    const idleGoal = (id: EntityId): TileIndex => {
      if (!ctx.readers.has('14')) return this.wagonTile;
      const from = ctx.world.services.movement?.tileOf(id) ?? -1;
      if (from < 0) return this.wagonTile;
      // § Behavior selection, step 9, Out of the cold: the wagon's stand-in, found once a tick.
      const wagon = (): TileIndex => {
        const tick = ctx.world.calendar.tick;
        const warmth = this.wagonWarmth?.tick === tick ? this.wagonWarmth : { tick, tile: wagonOutOfCold(ctx.world.map, ctx.readers, this.wagonTile) };
        this.wagonWarmth = warmth;
        const tile = warmth.tile;
        return tile !== this.wagonTile && ctx.readers.pathing.reachable(from, tile, 'walker') ? tile : this.wagonTile;
      };
      const map = ctx.world.map;
      const hall = ctx.readers.of<BuildingsReader>('14').hearthHallTiles()
        .filter((tile) => ctx.readers.pathing.passable(tile, 'walker') && ctx.readers.pathing.reachable(from, tile, 'walker'));
      hall.sort((a, b) => Math.max(Math.abs(map.xOf(from) - map.xOf(a)), Math.abs(map.yOf(from) - map.yOf(a)))
        - Math.max(Math.abs(map.xOf(from) - map.xOf(b)), Math.abs(map.yOf(from) - map.yOf(b))) || a - b);
      return hall[0] ?? wagon();
    };
    this.activities.satWith = (tick, id, dead, at) => { if (!this.lingerers.satWith(tick, id, dead, at)) this.mourning.satWith(tick, id, dead, at); };
    this.host = {
      get hasJobs(): boolean {
        return ctx.readers.has('11');
      },
      idleGoal,
      // § Behavior selection, step 9: a stand tile of its own in the hearth hall, else round the wagon when the wagon is the goal.
      idleStand: (id) => {
        const hall = hallStand(ctx, id);
        if (hall >= 0) return hall;
        const goal = idleGoal(id);
        return goal >= 0 && goal === this.wagonTile ? wagonStand(ctx, id, goal) : -1;
      },
      jobName: (id) => {
        if (!ctx.readers.has('11')) return '';
        const t = ctx.readers.of<{ forWorker(id: EntityId): { type: number } | undefined }>('11').forWorker(id);
        return t === undefined ? '' : (jobTypes.byIndex(t.type)?.name ?? '');
      },
      activities: this.activities,
      visitGrave: (tick, id, b, safeTarget) => this.lingerers.visit(tick, id, b, safeTarget, this.activities) || this.mourning.visit(tick, id, b, safeTarget),
      watchPyre: (tick, id, b, safeTarget) => watchPyre(tick, id, b, safeTarget, this.activities),
      sitWithLingerer: (tick, id, b, safeTarget) => this.lingerers.callFor(tick, id) !== undefined && !hasHostileInSight(tick, id) && this.lingerers.visit(tick, id, b, safeTarget, this.activities),
      feast: (tick, id, b) => tick.tick < this.midwinter.until && !hasHostileInSight(tick, id) && this.midwinter.choose(tick, id, b, this.reader()),
      dayOff: (id) => ctx.readers.has('15') && ctx.readers.of<{ dayOff(id: EntityId): boolean }>('15').dayOff(id),
      takeInterrupt: (id) => this.takeInterrupt(id),
      dwarfIds: () => this.reader().list(),
      idleAnnounced: (id) => this.idleAnnounced.has(id),
      markIdle: (id) => { this.idleAnnounced.add(id); },
      clearIdle: (id) => { this.idleAnnounced.delete(id); },
      threatOf: (id) => this.minded(id)?.hostileId ?? 0,
      threatTile: (id) => this.threatTile(id),
      clearThreat: (id) => { if (!letsLie(ctx.world.entities, this.threatened.get(id))) this.threatened.delete(id); },
      letLie: (tick, id) => this.letLie(tick, id),
      caught: (id) => this.threatened.get(id)?.caught === true,
      release: (id) => {
        const memory = this.threatened.get(id);
        if (memory?.caught !== true) return;
        const { caught: _caught, ...rest } = memory;
        this.threatened.set(id, rest);
      },
      giveUp: (id, hostileId, tick) => { this.gaveUp.set(id, { hostileId, until: tick + GIVE_UP_TICKS }); },
      setCombatTarget: (id, targetId) => { ctx.world.services.combat?.setTarget(id, targetId); },
      watchShelter: (id, shutOut) => { if (shutOut) this.shutOut.add(id); else this.shutOut.delete(id); },
    };
    ctx.register.panel({ id: 'units', title: 'Units', hotkey: 'u' });
    ctx.register.inspector('creature', { id: 'dwarf', order: 10 });
    // `10` § Registrations: "announcements: starving (alert), passed out (note), title assigned
    // (note), came of age (note), legendary (note)"; 17 owns "passed out" (`CreatureUnconscious`),
    // whose severity its own document gives (D-201).
    ctx.register.announcement('BeastLetLie', { severity: 'note', stringKey: 'announce.beast_let_lie' });
    // 16 § Squads, a foe inside the doors: what the first of them left.
    ctx.register.announcement('SoldierCalled', { severity: 'note', stringKey: 'announce.soldier_called', keyField: 'from' });
    ctx.register.announcement('WentPastBeast', { severity: 'alert', stringKey: 'announce.went_past_beast', keyField: 'need' });
    ctx.register.announcement('Starving', { severity: 'alert', stringKey: 'announce.starving' });
    ctx.register.announcement('TitleAssigned', { severity: 'note', stringKey: 'announce.title_assigned', atLeast: { field: 'dwarfId', value: 1 } });
    ctx.register.announcement('TitleAssigned', { severity: 'note', stringKey: 'announce.title_vacated', atLeast: { field: 'previousId', value: 1 } });
    ctx.register.announcement('DwarfBecameAdult', { severity: 'note', stringKey: 'announce.came_of_age' });
    ctx.register.announcement('LegendaryReached', { severity: 'note', stringKey: 'announce.legendary', oneOf: { field: 'first', values: [true] } });
    // `10` § Movement: the first dwarf in a `starfall` crater makes a note, once a fortress.
    ctx.register.announcement('CraterEntered', { severity: 'note', stringKey: 'announce.crater_entered', oneOf: { field: 'first', values: [true] } });
    // `10` § Movement: the first dwarf in each boneyard's ribs makes a note.
    ctx.register.announcement('RibsEntered', { severity: 'note', stringKey: 'announce.ribs_entered' });
    // `10` § The Thane's whim: the wish and its judgement are notes.
    ctx.register.announcement('WhimSet', { severity: 'note', stringKey: 'announce.thane_whim' });
    ctx.register.announcement('WhimJudged', { severity: 'note', stringKey: 'announce.thane_whim_met', oneOf: { field: 'met', values: [true] } });
    ctx.register.announcement('WhimJudged', { severity: 'note', stringKey: 'announce.thane_whim_missed', oneOf: { field: 'met', values: [false] } });
    ctx.register.announcement('WhimNone', { severity: 'note', stringKey: 'announce.thane_whim_none' });
    ctx.register.announcement('WhimWaiting', { severity: 'note', stringKey: 'announce.thane_whim_waiting' });
    // `10` § The midwinter feast: the offer is an alert, and how it went (T-1637).
    ctx.register.announcement('MidwinterOffered', { severity: 'alert', stringKey: 'announce.midwinter.offered' });
    ctx.register.announcement('MidwinterCalled', { severity: 'alert', stringKey: 'announce.midwinter.called' });
    for (const over of [false, true]) ctx.register.announcement('MidwinterPutOff', { severity: 'note', stringKey: over ? 'announce.midwinter.over' : 'announce.midwinter.waits', oneOf: { field: 'over', values: [over] } });
    for (const grade of ['great', 'fair', 'poor']) ctx.register.announcement('MidwinterFeast', { severity: 'alert', stringKey: `announce.midwinter.${grade}`, oneOf: { field: 'grade', values: [grade] } });
    // `10` § The harvest evening: the offer and the evening are alerts, the rest notes.
    ctx.register.announcement('HarvestOffered', { severity: 'alert', stringKey: 'announce.harvest.offered' });
    ctx.register.announcement('HarvestPlace', { severity: 'note', stringKey: 'announce.harvest.place' });
    ctx.register.announcement('HarvestBrought', { severity: 'note', stringKey: 'announce.harvest.brought', keyField: 'want', oneOf: { field: 'want', values: ['crop', 'brew', 'roast', 'fish', 'yard', 'wood'] } });
    ctx.register.announcement('HarvestPassed', { severity: 'note', stringKey: 'announce.harvest.passed' });
    ctx.register.announcement('HarvestCalled', { severity: 'alert', stringKey: 'announce.harvest.called', keyField: 'where', oneOf: { field: 'where', values: ['fire', 'hearth'] } });
    ctx.register.announcement('HarvestEvening', { severity: 'alert', stringKey: 'announce.harvest.evening', keyField: 'grade', oneOf: { field: 'grade', values: ['full', 'some', 'bare'] } });
    ctx.register.announcement('HarvestLine', { severity: 'note', stringKey: 'announce.harvest.line', keyField: 'line', oneOf: { field: 'line', values: ['tale', 'scene', 'morning'] } });
    // `10` § Mourning: the wake and the Night of Names are notes.
    ctx.register.announcement('WakeHeld', { severity: 'note', stringKey: 'announce.wake' });
    // `14` § Carry the hearth: the embers lifted, and laid.
    ctx.register.announcement('EmbersLifted', { severity: 'note', stringKey: 'announce.embers_lifted', keyField: 'walk' });
    ctx.register.announcement('HearthMoved', { severity: 'alert', stringKey: 'announce.hearth_moved', keyField: 'way' });
    ctx.register.announcement('NamesRead', { severity: 'note', stringKey: 'announce.names_read' });
    // `10` § Behavior selection: a civilian giving up a fight it cannot win is a note of the Combat tab (16 § Combat log).
    ctx.register.announcement('FightGivenUp', { severity: 'note', stringKey: 'announce.fight_given_up', category: 'combat' });
    // `10` § The lingering: who has not left, the first sighting and the going.
    ctx.register.announcement('Lingered', { severity: 'alert', stringKey: 'announce.lingered', oneOf: { field: 'body', values: ['present'] } });
    ctx.register.announcement('Lingered', { severity: 'alert', stringKey: 'announce.lingered.lost', oneOf: { field: 'body', values: ['lost'] } });
    ctx.register.announcement('LingererSeen', { severity: 'note', stringKey: 'announce.lingerer_seen', oneOf: { field: 'first', values: [true] } });
    ctx.register.announcement('LaidToRest', { severity: 'note', stringKey: 'announce.laid_to_rest.a_grave' });
    ctx.register.announcement('LingererWeek', { severity: 'note', stringKey: 'announce.lingerer_week.stands' });
    ctx.register.announcement('HabitDone', { severity: 'note', stringKey: 'announce.habit.sits_with_the_last', oneOf: { field: 'tell', values: ['sits_with_the_last'] } });
    ctx.register.announcement('WishChanged', { severity: 'note', stringKey: 'announce.wish_changed' });
    ctx.register.announcement('HabitDone', { severity: 'note', stringKey: 'announce.habit.puts_away', oneOf: { field: 'tell', values: ['puts_away'] } });
    ctx.register.announcement('HabitDone', { severity: 'note', stringKey: 'announce.habit.takes_its_share', oneOf: { field: 'tell', values: ['takes_its_share'] } });
    // `10` § Inspiration: the offer and the finished work are alerts, the rest notes.
    ctx.register.announcement('InspirationOffered', { severity: 'alert', stringKey: 'announce.inspiration.offered' });
    for (const state of ['offered', 'held']) ctx.register.announcement('InspirationWaiting', { severity: 'note', stringKey: `announce.inspiration.waiting.${state}`, oneOf: { field: 'state', values: [state] } });
    ctx.register.announcement('InspirationReady', { severity: 'note', stringKey: 'announce.inspiration.ready' });
    for (const why of ['unanswered', 'unmade', 'maker_gone']) ctx.register.announcement('InspirationLapsed', { severity: 'note', stringKey: `announce.inspiration.lapsed.${why}`, oneOf: { field: 'why', values: [why] } });
    ctx.register.announcement('ArtifactMade', { severity: 'alert', stringKey: 'announce.artifact.made' });
    // `15` § Thoughts: relationship-dependent triggers are facts of 10, not inferred from event ids.
    const source: ThoughtSource = {
      on: ['CreatureDied', 'Buried', 'LingererSeen', 'LaidToRest', 'HabitDone'],
      trigger: (event, tick) => {
        const dead = Number(event['dwarfId'] ?? event['id'] ?? 0);
        const all = this.reader().list().filter((id) => id !== dead);
        if (event.type === 'CreatureDied') {
          const dwarf = event['species'] === tick.registry.table('creatures').index('dwarf');
          return dwarf ? all.filter((id) => this.reader().isFriend(id, dead))
            .map((id) => ({ thoughtId: 'friend_died', id }))
            : all.filter((id) => tick.world.entities.get(id, C.Relationships)?.pets.includes(dead) === true)
              .map((id) => ({ thoughtId: 'pet_died', id }));
        }
        if (event.type === 'LingererSeen') {
          const by = Number(event['byId']);
          return all.includes(by) ? [{ thoughtId: this.reader().isFriend(by, dead) ? 'saw_my_friend_again' : 'saw_a_lingerer', id: by }] : [];
        }
        if (event.type === 'HabitDone') return habitThoughts(tick, String(event['habit']), Number(event['tile']), Number(event['byId'] ?? 0), all);
        const friends = all.filter((id) => this.reader().isFriend(id, dead));
        if (event.type === 'LaidToRest') return friends.map((id) => ({ thoughtId: 'friend_at_rest', id }));
        return friends.flatMap((id) => event['coffinId'] === 0
          ? [{ thoughtId: 'buried_friend', id }, { thoughtId: 'memorial_placed', id }]
          : [{ thoughtId: 'buried_friend', id }]);
      },
    };
    ctx.register.thoughtSource(source);
  }

  /** The random stream of 10, for the components it writes at spawn (D-057). */
  get stream(): RngStream {
    if (this.rng === null) throw new Error('10 dwarves: used before init');
    return this.rng;
  }

  override tick(ctx: TickContext): void {
    const revision = ctx.readers.pathing.connectivityRevision();
    if (revision !== this.shelterRevision || this.shelterCheckPending) {
      this.shelterRevision = revision;
      // Loading rebuilds labels once; replay only a check that was pending in the saved game.
      if (!this.shelterRestored || this.shelterCheckPending) this.checkShelters(ctx);
    }
    this.shelterRestored = false;
    this.shelterCheckPending = false;
    this.seedTitles();
    const reader = this.reader();
    const entities = ctx.world.entities;
    const species = ctx.registry.table<SpeciesRow & { id: string }>('creatures');
    const movement = ctx.world.services.movement;
    const dwarves = reader.list();
    this.activities.soberUp(ctx.tick, (id) => entities.alive(id));
    this.activities.passingTalks(ctx, dwarves);
    // § Mourning, The Night of Names: the dead that linger hear who is named, and they are not.
    if (this.mourning.tick(ctx, reader, () => this.lingerers.unnamed(ctx))) this.lingerers.quietSince = ctx.tick;
    this.embers.tick(ctx);
    this.midwinter.tick(ctx, reader);
    for (const id of dwarves) {
      // `10` § Movement: species speed × (50 + Agility) / 100 (wounds and carrying from M4/M6).
      const creature = entities.get(id, C.Creature);
      const attrs = entities.get(id, C.Attributes);
      if (movement !== null && creature !== undefined && attrs !== undefined) {
        const base = species.byIndex(creature.species)?.speed ?? 0;
        const carried = entities.get(id, C.Worker)?.carrying ?? 0;
        const corpseWeight = entities.get(carried, C.Corpse)?.weight ?? 0;
        const carryPercent = heavyCarry(corpseWeight, species.byIndex(creature.species)?.size ?? 0, attrs.str) ? 50 : 100;
        const healthPercent = ctx.readers.has('17') ? ctx.readers.of<{ speedModifier(id: EntityId): number }>('17').speedModifier(id) : 100;
        const armorPercent = ctx.readers.has('16') && typeof ctx.readers.of<{ armorSpeedModifier?(id: EntityId): number }>('16').armorSpeedModifier === 'function'
          ? (ctx.readers.of<{ armorSpeedModifier(id: EntityId): number }>('16').armorSpeedModifier(id) ?? 100)
          : 100;
        const woundPercent = Math.floor((healthPercent * armorPercent) / 100);
        // `10` § Tipsy: a tipsy dwarf walks `TIPSY_SLOW_PERCENT` slower.
        const tipsyPercent = this.activities.isTipsy(id, ctx.tick) ? 100 - TIPSY_SLOW_PERCENT : 100;
        const speed = dwarfSpeed(base, attrs.agi, Math.floor((woundPercent * tipsyPercent) / 100), carryPercent);
        // 14 § Carry the hearth: those who walk with the fire keep one pace.
        movement.setSpeed(id, this.embers.walks(id) ? Math.min(speed, dwarfSpeed(base, ATTRIBUTE_BASELINE, EMBERS_PACE_PERCENT)) : speed);
      }
      tickDwarf(this.host as BrainHost, ctx, id);
    }
    if (ctx.tick % FALL_LOOK_TICKS === 0) {
      this.watchFalls(ctx, dwarves);
      this.watchView(ctx, dwarves);
    }
    this.recount(dwarves);
    ctx.world.fortress.populationCached = this.populationCached;
  }

  /**
   * `10` § Needs, joy: a fall that runs in a dining or hearth hall, or in a niche that opens on it, is seen by those who
   * eat, sit or stand idle there, as the mist is felt by one who steps into it, and once with it in a cooldown.
   */
  private watchFalls(ctx: TickContext, dwarves: readonly EntityId[]): void {
    const { readers } = ctx;
    if (!readers.has('04') || !readers.has('14')) return;
    const fluids = readers.of<FluidsReader>('04');
    if (fluids.mistyTiles().length === 0) return;
    const map = ctx.world.map;
    const entities = ctx.world.entities;
    const b14 = readers.of<BuildingsReader>('14');
    const falls = new Map<EntityId, TileIndex>();
    for (const zone of [...b14.zonesOfType('dining_hall'), ...b14.zonesOfType('hearth_hall')]) {
      const at = fallIn(map, b14.zone(zone)?.tiles ?? [], (t) => fluids.inFall(t));
      if (at >= 0) falls.set(zone, at);
    }
    if (falls.size === 0) return;
    const waters = new Map<TileIndex, FallWater>();
    for (const id of dwarves) {
      const brain = entities.get(id, C.Brain);
      const pos = entities.get(id, C.Position);
      if (brain === undefined || pos === undefined || (brain.lastMistTick !== 0 && ctx.tick - brain.lastMistTick < MIST_THOUGHT_COOLDOWN)) continue;
      const at = b14.zonesAt(map.index(pos.x, pos.y, pos.z)).map((zone) => falls.get(zone) ?? -1).find((t) => t >= 0);
      const ease = at === undefined ? null : this.activities.atEase(ctx, id);
      if (at === undefined || ease === null) continue;
      // Of those who stand about, every other one has a line of its own (15).
      const doing = ease === 'stood' && id % 2 !== 0 ? 'stared' : ease;
      const water = waters.get(at) ?? fallWater(map, at);
      waters.set(at, water);
      ctx.emit({ type: 'FallWatched', id, water, doing });
      entities.add(id, C.Brain, { ...brain, lastMistTick: ctx.tick });
      const needs = entities.get(id, C.Needs);
      if (needs !== undefined) entities.add(id, C.Needs, { ...needs, joy: Math.max(0, needs.joy - MIST_JOY) });
    }
  }

  /**
   * `10` § Needs, joy: a dining or hearth hall that stands open to a cavern, or looks into it through slits or glass
   * (03 § The view over a cavern), gives those who eat or idle there a thought, once a season each.
   */
  private watchView(ctx: TickContext, dwarves: readonly EntityId[]): void {
    const { readers } = ctx;
    if (!readers.has('03') || !readers.has('14')) return;
    const terrain = readers.of<TerrainReader>('03');
    if (![1, 2, 3].some((cavern) => terrain.cavernBreached(cavern))) return;
    const map = ctx.world.map;
    const entities = ctx.world.entities;
    const b14 = readers.of<BuildingsReader>('14');
    const halls = new Set([...b14.zonesOfType('dining_hall'), ...b14.zonesOfType('hearth_hall')]);
    // What each hall looks out on, worked out when somebody is there to see it.
    const views = new Map<EntityId, 'none' | 'deep' | 'grove'>();
    for (const id of dwarves) {
      const brain = entities.get(id, C.Brain);
      const pos = entities.get(id, C.Position);
      if (brain === undefined || pos === undefined || (brain.viewSeen !== undefined && ctx.tick - brain.viewSeen < VIEW_AGAIN_DAYS * TICKS_PER_DAY)) continue;
      const hall = b14.zonesAt(map.index(pos.x, pos.y, pos.z)).find((zone) => halls.has(zone));
      const ease = hall === undefined ? null : this.activities.atEase(ctx, id);
      if (hall === undefined || ease === null) continue;
      let view = views.get(hall);
      if (view === undefined) {
        const tiles = b14.zone(hall)?.tiles ?? [];
        const inside = new Set(tiles);
        const out = new Set(tiles.flatMap((t) => map.neighbors8(t)).filter((t) => !inside.has(t)).map((t) => terrain.outlook(t)).filter((t) => t >= 0));
        view = out.size === 0 ? 'none' : Array.from(out).some((t) => terrain.groveInSight(t)) ? 'grove' : 'deep';
        views.set(hall, view);
      }
      if (view === 'none') continue;
      ctx.emit({ type: 'ViewWatched', id, doing: ease === 'ate' ? 'ate' : 'idled', grove: view === 'grove' });
      entities.add(id, C.Brain, { ...brain, viewSeen: ctx.tick });
    }
  }

  /** Those at home and those away with a raid (27): years, ties and grudges pass for all of them. */
  private everybody(): EntityId[] {
    return [...this.reader().list(), ...this.reader().away()].sort((a, b) => a - b);
  }

  private recount(dwarves: readonly EntityId[]): void {
    const reader = this.reader();
    const away = reader.away();
    this.populationCached = dwarves.length + away.length;
    this.children = dwarves.filter((id) => reader.isChild(id));
    for (const title of TITLES) if (this.titles[title] !== 0 && !dwarves.includes(this.titles[title]) && !away.includes(this.titles[title])) this.titles[title] = 0;
  }

  /** `JobCompleted` → experience: `xp = jobDef.xp × (100 + Wits) / 150` to the job's skill. */
  private checkShelters(ctx: TickContext): void {
    if (ctx.world.fortress.alert !== 'hearth' || !ctx.readers.has('19')) return;
    const defense = ctx.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19');
    for (const id of Array.from(this.shutOut).sort((a, b) => a - b)) {
      if (defense.retreatTile(id) >= 0) this.interruptFlags.add(id);
    }
  }

  /** § The lingering: each hour of the night, a soldier in training that a lingerer waits for selects again. */
  private callFromTraining(ctx: TickContext): void {
    if (!ctx.readers.has('16')) return;
    const combat = ctx.readers.of<CombatReader>('16');
    for (const id of this.lingerers.awaited(ctx)) {
      if (ctx.world.entities.get(id, C.Brain)?.behavior === 'duty' && combat.onlyTrains(id)) this.interruptFlags.add(id);
    }
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'HourPassed') {
      this.hourly(ctx, event['hour'] as number);
      const wake = this.harvest.wakeWaits();
      this.mourning.hour(ctx, event['hour'] as number, this.reader());
      this.lingerers.hour(ctx, event['hour'] as number, this.reader().list());
      if (this.mourning.reading?.since === ctx.tick) this.lingerers.hearNames(ctx, () => this.activities.hearthside(ctx, 0));
      this.callFromTraining(ctx);
      this.whimHour(ctx);
      this.midwinter.hour(ctx, event['hour'] as number, this.reader());
      this.harvest.hour(ctx, event['hour'] as number, this.reader(), wake);
      this.embers.hour(ctx, event['hour'] as number, this.reader());
      return;
    }
    if (event.type === 'DayPassed') { this.daily(ctx); this.newSeason(event, ctx); this.winterWhim(ctx); this.midwinter.day(ctx, this.reader()); this.harvest.offer(ctx, this.reader()); return; }
    if (event.type === 'ItemCreated') { this.harvest.created(event, ctx); return; }
    if (event.type === 'CropHarvested') { this.harvest.harvested(event, ctx.tick); return; }
    if (event.type === 'YearPassed') { this.yearly(ctx); return; }
    if (event.type === 'SeasonChanged') { this.seasonTurned(ctx); this.inspirations.season(ctx); return; }
    if (event.type === 'SulkHappened') {
      const id = event['id'];
      if (typeof id !== 'number') return;
      if (event['kind'] === 'argue' && typeof event['partnerId'] === 'number') {
        for (const [a, b] of [[id, event['partnerId']] as [EntityId, EntityId], [event['partnerId'], id] as [EntityId, EntityId]]) {
          const rel = ctx.world.entities.get(a, C.Relationships);
          if (rel !== undefined) ctx.world.entities.add(a, C.Relationships, { ...rel,
            grudges: [...rel.grudges.filter((g) => g.id !== b), { id: b, untilTick: ctx.tick + GRUDGE_DAYS * TICKS_PER_DAY }] });
        }
      }
      if (event['kind'] === 'weep' && typeof event['targetTile'] === 'number') {
        const brain = ctx.world.entities.get(id, C.Brain);
        if (brain !== undefined) {
          this.activities.cancel(ctx, id);
          ctx.world.services.movement?.stopWalking(id);
          ctx.world.entities.add(id, C.Brain, { ...brain, behavior: 'idle',
            behaviorUntil: ctx.tick + TICKS_PER_DAY, targetTile: event['targetTile'] });
        }
      }
      return;
    }
    if (event.type === 'SquadOrderIssued') {
      // § Behavior selection, step 5 (T-1599): a squad sent to kill at Calm chooses afresh, to eat and drink first or to set out on a watch of its own.
      const squad = ctx.world.entities.get(event['squadId'] as EntityId, C.Squad);
      if (squad === undefined || ctx.world.fortress.alert !== 'calm' || squad.orders.filter((o) => o.kind === 'kill').length !== 1 || squad.orders[0]?.kind !== 'kill') return;
      for (const id of squad.members) {
        const brain = ctx.world.entities.get(id, C.Brain);
        if (brain === undefined || ctx.world.entities.get(id, C.Soldier)?.onDuty !== true) continue;
        const { watchSince: _since, watchLeft: _left, ...rest } = brain;
        ctx.world.entities.add(id, C.Brain, rest);
        this.interruptFlags.add(id);
      }
      return;
    }
    if (event.type === 'ThreatNearby') {
      const id = event['id'] as EntityId;
      const hostileId = event['hostileId'] as EntityId;
      const soldier = ctx.world.entities.get(id, C.Soldier);
      // § Behavior selection: a dwarf that gave up a fight it could not win ignores that hostile for a while.
      if ((!soldier || !soldier.onDuty) && !this.ignores(id, hostileId, ctx.tick)) {
        const pos = ctx.world.entities.get(hostileId, C.Position);
        const held = this.threatened.get(id);
        const asleep = held?.hostileId === hostileId && beastSleeps(ctx.world.entities, hostileId) ? held : undefined;
        const memory: ThreatMemory = { hostileId, tick: ctx.tick, ...(pos === undefined ? {} : { tile: ctx.world.map.index(pos.x, pos.y, pos.z) }),
          ...(asleep?.asleepSince === undefined ? {} : { asleepSince: asleep.asleepSince }), ...(asleep?.letLie === undefined ? {} : { letLie: asleep.letLie }) };
        // A caught civilian keeps its attacker in mind while the attacker lives.
        if (held?.caught === true && ctx.world.entities.alive(held.hostileId)) {
          if (held.hostileId === hostileId) this.threatened.set(id, { ...memory, caught: true });
        } else this.threatened.set(id, memory);
        this.interruptFlags.add(id);
      }
      return;
    }
    if (event.type === 'AttackResolved') {
      // 16 § Ranged resolution: a comrade's or a guest's missile gone astray catches nobody.
      if (!wentAstray(ctx.world.entities, event)) this.caughtFleeing(ctx, event['attackerId'] as EntityId, event['defenderId'] as EntityId, event['outcome']);
      return;
    }
    if (event.type === 'AlertChanged') {
      this.shutOut.clear();
      for (const dwarfId of this.reader().list()) {
        this.interruptFlags.add(dwarfId);
        if (ctx.world.fortress.alert === 'hearth' && ctx.readers.has('19') &&
            !ctx.world.entities.get(dwarfId, C.Soldier)?.onDuty &&
            ctx.readers.of<{ retreatTile(id: EntityId): TileIndex }>('19').retreatTile(dwarfId) < 0) {
          this.shutOut.add(dwarfId);
        }
      }
      return;
    }
    if (event.type === 'CavernKeptOut') {
      for (const dwarfId of this.reader().list()) if (calledUp(ctx, dwarfId)) this.interruptFlags.add(dwarfId);
      return;
    }
    if (event.type === 'BuildingStateChanged') { this.checkShelters(ctx); return; }
    if (event.type === 'ItemCrafted') { this.lingerers.crafted(event, ctx); this.smelledSmokehouse(event, ctx); this.whimWork(event, ctx); return; }
    if (event.type === 'ArtifactMade') this.lingerers.crafted(event, ctx);
    if (event.type === 'ArtifactMade' || event.type === 'MasterworkCreated') { this.whimWork(event, ctx); return; }
    if (event.type === 'TrainingSession') {
      // `10` § Social, comfort, joy: a sparring pair's session is a talk between the two.
      const members = event['members'];
      if (Array.isArray(members) && members.length === 2) this.activities.sparred(ctx, members[0] as EntityId, members[1] as EntityId);
      return;
    }
    if (event.type === 'PatientAdmitted' || event.type === 'PatientDischarged') {
      this.interruptFlags.add(event['id'] as EntityId);
      return;
    }
    if (event.type === 'CreatureUnconscious') {
      this.activities.cancel(ctx, event['id'] as EntityId);
      return;
    }
    if (event.type === 'Sat') { keepCompany(ctx, this.lingerers.list(ctx), event['id'] as EntityId); return; }
    if (event.type === 'ItemDestroyed') { this.lingerers.bodyGone(event['id'] as EntityId, String(event['reason'] ?? ''), ctx); return; }
    if (event.type === 'CorpseCreated') { this.lingerers.corpse(event['id'] as EntityId, event['creatureId'] as EntityId, ctx); return; }
    if (event.type === 'Buried') {
      this.mourning.buried(event['dwarfId'] as EntityId, event['coffinId'] as EntityId);
      this.lingerers.buried(event['dwarfId'] as EntityId, ctx, event['home'] === true ? 'kin' : 'grave');
      return;
    }
    // 28: kin who sit with one of the dead, a feast for guests, and a maker's lesson.
    if (event.type === 'GuestLine') { if (event['line'] === 'sat_up') this.lingerers.buried(Number(event['dead']), ctx, 'kin', false); return; }
    if (event.type === 'GuestFeast') { this.midwinter.host(ctx, Number(event['guests']), event['grade'] as FeastGrade, this.reader()); return; }
    if (event.type === 'GuestGone') { if (event['end'] === 'lesson' && Number(event['pupil'] ?? 0) !== 0) this.inspirations.moved(Number(event['pupil']), ctx); return; }
    if (event.type === 'CreatureDied') {
      const id = event['id'] as EntityId;
      this.seedTitles();
      this.lingerers.died(event, ctx, TITLES.find((title) => this.titles[title] === id));
      this.lingerers.creatureDied(event, ctx);
      if (ctx.world.entities.has(id, C.Worker)) {
        ctx.jobs.workerDied?.(id, typeof event['tile'] === 'number' ? event['tile'] : undefined);
      }
      this.threatened.delete(id);
      this.toldAsleep.delete(id);
      this.gaveUp.delete(id);
      for (const dwarfId of this.reader().list()) {
        if (this.threatened.get(dwarfId)?.hostileId === id) this.threatened.delete(dwarfId);
        if (this.gaveUp.get(dwarfId)?.hostileId === id) this.gaveUp.delete(dwarfId);
      }
      // § Titles: a holder's death vacates each title it held, as a vacate does, with the event.
      for (const title of TITLES) {
        if (this.titles[title] !== id) continue;
        this.titles[title] = 0;
        ctx.emit({ type: 'TitleAssigned', dwarfId: 0, title, previousId: id });
      }
      this.activities.cancel(ctx, id);
      this.activities.forget(id);
      this.mourning.forget(id);
      this.inspirations.gone(id, ctx);
      this.idleAnnounced.delete(id);
      this.interruptFlags.delete(id);
      this.shutOut.delete(id);
      this.hungerMaxSince.delete(id);
      this.thirstMaxSince.delete(id);
      this.starvingAnnounced.delete(id);
      if (ctx.world.entities.alive(id) && ctx.world.entities.has(id, C.Attributes)) {
        ctx.world.entities.destroy(id);
      }
      return;
    }
    if (event.type === 'EntitiesMoved') {
      this.moved(event['moves'] as readonly (readonly [EntityId, TileIndex, TileIndex])[], ctx);
      return;
    }
    if (event.type !== 'JobCompleted') return;
    const workerId = event['workerId'] as EntityId;
    const entities = ctx.world.entities;
    if (!entities.alive(workerId) || !entities.has(workerId, C.Brain)) return;
    const row = ctx.registry.table<JobTypeRow>('jobTypes').byId(event['jobType'] as string);
    if (row === undefined || row.skill === null || row.xp <= 0) return;
    // 14 § Beds: laying a pallet (a build of labor `hauling`) trains no skill.
    if (row.id === 'build' && ctx.readers.has('14')) {
      const b14 = ctx.readers.of<BuildingsReader>('14');
      const typeId = b14.get(event['target'] as EntityId)?.typeId;
      if (typeId !== undefined && b14.types().find((type) => type.id === typeId)?.labor === 'hauling') return;
    }
    const wits = entities.get(workerId, C.Attributes)?.wit ?? 0;
    grantXp(entities, ctx.registry, workerId, row.skill, jobXp(row.xp, wits), (e) => ctx.emit(e));
  }

  /** `10` § Movement: the events of dwarves entering tiles this tick (T-M3-07, D-102). */
  private moved(moves: readonly (readonly [EntityId, TileIndex, TileIndex])[], ctx: TickContext): void {
    const entities = ctx.world.entities;
    const readers = ctx.readers;
    const map = ctx.world.map;
    const fluids = readers.has('04') ? readers.of<{ isMisty(i: TileIndex): boolean }>('04') : null;
    const materials = readers.has('05') ? readers.of<{ isWarmSpring(i: TileIndex): boolean }>('05') : null;
    const terrain = readers.has('03')
      ? readers.of<{ isCrater?(i: TileIndex): boolean; boneyardAt?(i: TileIndex): number; boneyardEntered?(b: number): boolean }>('03')
      : null;
    // The boneyards whose ribs a dwarf entered in this batch: 03 marks its record on the event, next tick.
    const ribs = new Set<number>();
    const weather = readers.has('06') ? readers.of<{ state(): string }>('06') : null;
    const items = readers.has('13') ? readers.of<ItemsReader>('13') : null;
    const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
    const facts: MoveFacts = {
      isMisty: (i) => fluids?.isMisty(i) === true,
      nearSpring: (i) => {
        if (materials === null || !map.validIndex(i)) return false;
        const x = map.xOf(i);
        const y = map.yOf(i);
        const z = map.zOf(i);
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (map.inBounds(x + dx, y + dy, z) && materials.isWarmSpring(map.index(x + dx, y + dy, z))) return true;
          }
        }
        return false;
      },
      isOutdoor: (i) => map.validIndex(i) && map.hasFlag(i, TileFlag.Outdoor),
      weather: () => weather?.state() ?? null,
    };
    for (const [id, from, to] of moves) {
      if (to < 0 || !entities.alive(id)) continue;
      const brain = entities.get(id, C.Brain);
      // One carried past (17's `carry_patient`) knows nothing of it.
      if (brain === undefined || entities.get(id, C.Body)?.conscious === false) continue;
      const next = movementEffects(id, from, to, ctx.tick, brain, facts, (e) => {
        ctx.emit(e);
        // `10` § Needs, joy: a step into mist and a step beside a warm spring relieve joy (T-1403).
        const relief = e.type === 'DwarfFeltMist' ? MIST_JOY : e.type === 'DwarfNearSpring' ? WARM_SPRING_JOY : 0;
        const needs = relief > 0 ? entities.get(id, C.Needs) : undefined;
        if (needs !== undefined) entities.add(id, C.Needs, { ...needs, joy: Math.max(0, needs.joy - relief) });
      });
      if (next !== brain) entities.add(id, C.Brain, next);
      // `10` § Movement: stepping into the `starfall` crater from outside it; the first of the
      // fortress is a note (15's `saw_the_star` keeps itself from repeating while it lasts).
      if (terrain?.isCrater?.(to) === true && (from < 0 || terrain.isCrater?.(from) !== true)) {
        ctx.emit({ type: 'CraterEntered', id, first: !this.craterEntered });
        this.craterEntered = true;
      }
      // `10` § Movement: the first fortress dwarf to stand in a boneyard's ribs, once a boneyard.
      const boneyard = terrain?.boneyardAt?.(to) ?? -1;
      if (boneyard >= 0 && !ribs.has(boneyard) && terrain?.boneyardEntered?.(boneyard) !== true) {
        ribs.add(boneyard);
        ctx.emit({ type: 'RibsEntered', id, boneyard });
      }
      if (items !== null && buildings !== null) {
        const oldRooms = new Set(buildings.zonesAt(from).filter((zone) => buildings.room(zone) !== undefined));
        const entered = buildings.zonesAt(to).filter((zone) => buildings.room(zone) !== undefined && !oldRooms.has(zone));
        const seen = new Set<EntityId>();
        for (const zoneId of entered) for (const tile of buildings.zone(zoneId)?.tiles ?? []) {
          for (const itemId of items.at(tile)) {
            const item = items.get(itemId);
            if (item?.quality === 5 && item.crafterId !== id) seen.add(itemId);
          }
          const building = buildings.get(buildings.at(tile));
          const linked = building === undefined ? undefined : items.get(building.itemId);
          if (building?.state === 'built' && linked?.quality === 5 && linked.crafterId !== id) seen.add(building.itemId);
        }
        for (const itemId of Array.from(seen).sort((a, b) => a - b)) {
          const key = `${id}:${itemId}`;
          if (this.sawMasterworks.has(key)) continue;
          this.sawMasterworks.add(key);
          ctx.emit({ type: 'SawMasterwork', id, itemId });
          const needs = entities.get(id, C.Needs);
          if (needs !== undefined) entities.add(id, C.Needs, { ...needs, joy: Math.max(0, needs.joy - 10) });
        }
      }
    }
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    this.seedTitles();
    const entities = ctx.world.entities;
    const reader = this.reader();
    const dwarfId = cmd['dwarfId'];
    if (cmd.type === 'AnswerMidwinter') return this.midwinter.answer(cmd, ctx);
    if (cmd.type === 'AnswerHarvest') return this.harvest.answer(cmd, ctx);
    if (cmd.type === 'AnswerInspiration') return this.inspirations.answer(cmd, ctx);
    const isDwarf = (id: unknown): id is EntityId => typeof id === 'number' && entities.alive(id) && entities.has(id, C.Brain);
    if (cmd.type === 'AssignTitle') {
      const title = cmd['title'];
      if (typeof title !== 'string' || !(TITLES as readonly string[]).includes(title)) return reject('not_found');
      if (dwarfId === 0) {
        const holder = this.titles[title as TitleName];
        this.titles[title as TitleName] = 0;
        if (holder !== 0) this.refreshTitleCache(holder);
        ctx.emit({ type: 'TitleAssigned', dwarfId: 0, title, previousId: holder });
        return OK;
      }
      if (!isDwarf(dwarfId)) return reject('not_found');
      if (reader.isChild(dwarfId)) return reject('not_adult');
      // One holder per title: the previous holder is vacated.
      const previous = this.titles[title as TitleName];
      this.titles[title as TitleName] = dwarfId;
      if (previous !== 0 && previous !== dwarfId) this.refreshTitleCache(previous);
      this.refreshTitleCache(dwarfId);
      ctx.emit({ type: 'TitleAssigned', dwarfId, title, previousId: previous === dwarfId ? 0 : previous });
      return OK;
    }
    if (cmd.type === 'RenameDwarf') {
      const name = cmd['name'];
      if (!isDwarf(dwarfId)) return reject('not_found');
      if (typeof name !== 'string' || name.length < 1 || name.length > DWARF_NAME_MAX) return reject('bad_name');
      const creature = entities.get(dwarfId, C.Creature);
      if (creature === undefined) return reject('not_found');
      entities.add(dwarfId, C.Creature, { ...creature, name });
      return OK;
    }
    if (cmd.type === 'SetSchedule') {
      const hour = cmd['sleepStartHour'];
      if (!isDwarf(dwarfId)) return reject('not_found');
      if (typeof hour !== 'number' || !Number.isInteger(hour) || hour < 0 || hour > 23) return reject('out_of_range');
      const schedule = entities.get(dwarfId, C.Schedule);
      if (schedule === undefined) return reject('not_found');
      entities.add(dwarfId, C.Schedule, { ...schedule, sleepStartHour: hour });
      return OK;
    }
    return reject('not_found');
  }

  override reader(): DwarvesReader {
    if (this.readerRef === null) throw new Error('10 dwarves: reader before init');
    return this.readerRef;
  }

  serialize(): DwarvesStateV1 {
    this.seedTitles();
    const toldAsleep = Array.from(this.toldAsleep).filter((id) => this.world?.entities.alive(id) === true).sort((a, b) => a - b);
    return {
      stateVersion: 1,
      titles: { ...this.titles },
      populationCached: this.populationCached,
      children: this.children.slice(),
      rng: this.stream.state(),
      wagonTile: this.wagonTile,
      interruptFlags: Array.from(this.interruptFlags).sort((a, b) => a - b),
      ...(this.threatened.size > 0 ? { threatened: Array.from(this.threatened).sort((a, b) => a[0] - b[0]) } : {}),
      ...(toldAsleep.length > 0 ? { toldAsleep } : {}),
      ...(this.gaveUp.size > 0 ? { gaveUp: Array.from(this.gaveUp).sort((a, b) => a[0] - b[0]).map(([id, r]): [EntityId, EntityId, number] => [id, r.hostileId, r.until]) } : {}),
      hungerMaxSince: Array.from(this.hungerMaxSince).sort((a, b) => a[0] - b[0]),
      thirstMaxSince: Array.from(this.thirstMaxSince).sort((a, b) => a[0] - b[0]),
      starvingAnnounced: Array.from(this.starvingAnnounced).sort((a, b) => a[0] - b[0]),
      activities: Array.from(this.activities.plans).sort((a, b) => a[0] - b[0]),
      idleAnnounced: Array.from(this.idleAnnounced).sort((a, b) => a - b),
      ...(this.shutOut.size > 0 ? { shutOut: Array.from(this.shutOut).sort((a, b) => a - b) } : {}),
      ...(this.shutOut.size > 0 && (this.shelterCheckPending ||
        (!this.shelterRestored && this.connectivityRevision() !== this.shelterRevision)) ? { shelterCheckPending: true } : {}),
      ...(this.sawMasterworks.size > 0 ? { sawMasterworks: Array.from(this.sawMasterworks).sort()
        .map((key) => key.split(':').map(Number) as [EntityId, EntityId]) } : {}),
      ...(this.craterEntered ? { craterEntered: true } : {}),
      ...(this.whim !== null ? { whim: { ...this.whim } } : {}),
      ...(this.whimDue !== null ? { whimDue: { ...this.whimDue } } : {}),
      ...(this.missedWishes.length > 0 ? { missedWishes: this.missedWishes.map((w) => [...w] as [string, number, number]) } : {}),
      ...(this.wished.length > 0 ? { wished: this.wished.map((w) => [...w] as [string, number]) } : {}),
      ...this.mourning.serialize(),
      ...this.inspirations.serialize(),
      ...this.midwinter.serialize(),
      ...this.harvest.serialize(),
      ...this.embers.serialize(),
      ...(this.lingerers.unlaid.length > 0 ? { unlaid: this.lingerers.serialize() } : {}),
      ...(this.lingerers.quietSince > 0 ? { lingerQuiet: this.lingerers.quietSince } : {}),
      ...(this.activities.serializeRetryUntil().length > 0 ? { needRetryUntil: this.activities.serializeRetryUntil() } : {}),
      ...(this.activities.talks.size > 0 ? { talks: this.activities.serializeTalks() } : {}),
      ...(this.activities.hearthTicks.size > 0 ? { hearthTicks: Array.from(this.activities.hearthTicks).sort((a, b) => a[0] - b[0]) } : {}),
      ...(this.activities.hallRetryUntil.size > 0 ? { hallRetryUntil: Array.from(this.activities.hallRetryUntil).sort((a, b) => a[0] - b[0]) } : {}),
      ...(this.activities.tipsyUntil.size > 0 ? { tipsyUntil: Array.from(this.activities.tipsyUntil).sort((a, b) => a[0] - b[0]) } : {}),
    };
  }

  deserialize(state: DwarvesStateV1, ctx: InitContext): void {
    if (this.world === null) this.init(ctx);
    this.titles = { ...state.titles };
    this.titlesSeeded = true;
    this.populationCached = state.populationCached;
    this.children = state.children.slice();
    this.stream.setState(state.rng);
    this.wagonTile = state.wagonTile;
    this.shutOut.clear();
    for (const id of state.shutOut ?? []) this.shutOut.add(id);
    this.shelterRevision = -1;
    this.shelterRestored = true;
    this.shelterCheckPending = state.shelterCheckPending ?? false;
    this.threatened.clear();
    for (const [id, threat] of state.threatened ?? []) {
      const pos = ctx.world.entities.get(threat.hostileId, C.Position);
      this.threatened.set(id, { ...threat, ...(threat.tile === undefined && pos !== undefined ? { tile: ctx.world.map.index(pos.x, pos.y, pos.z) } : {}) });
    }
    this.toldAsleep.clear();
    for (const id of state.toldAsleep ?? []) this.toldAsleep.add(id);
    this.gaveUp.clear();
    for (const [id, hostileId, until] of state.gaveUp ?? []) this.gaveUp.set(id, { hostileId, until });
    this.interruptFlags.clear();
    for (const id of state.interruptFlags ?? []) this.interruptFlags.add(id);
    this.hungerMaxSince.clear();
    for (const [id, tick] of state.hungerMaxSince ?? []) this.hungerMaxSince.set(id, tick);
    this.thirstMaxSince.clear();
    for (const [id, tick] of state.thirstMaxSince ?? []) this.thirstMaxSince.set(id, tick);
    this.starvingAnnounced.clear();
    for (const [id, day] of state.starvingAnnounced ?? []) this.starvingAnnounced.set(id, day);
    this.activities.plans.clear();
    for (const [id, p] of state.activities ?? []) this.activities.plans.set(id, { ...p });
    this.idleAnnounced.clear();
    for (const id of state.idleAnnounced ?? []) this.idleAnnounced.add(id);
    this.sawMasterworks.clear();
    for (const [id, itemId] of state.sawMasterworks ?? []) this.sawMasterworks.add(`${id}:${itemId}`);
    this.craterEntered = state.craterEntered === true;
    this.inspirations.restore(state);
    this.midwinter.restore(state.midwinter);
    this.harvest.restore(state.harvest);
    this.embers.restore(state.embers);
    this.whim = state.whim === undefined ? null : { ...state.whim };
    this.whimDue = state.whimDue === undefined ? null : { ...state.whimDue };
    this.missedWishes = (state.missedWishes ?? []).map((w) => [...w] as [string, number, number]);
    this.wished = (state.wished ?? []).map((w) => [...w] as [string, number]);
    this.mourning.restore(state.wake ?? [], state.visited ?? [], state.reading);
    this.lingerers.restore(state.unlaid ?? []);
    this.lingerers.quietSince = state.lingerQuiet ?? 0;
    this.activities.retryUntil.clear();
    for (const [id, need, until] of state.needRetryUntil ?? []) {
      this.activities.setRetryUntil(id, need, until);
    }
    this.activities.talks.clear();
    for (const [a, b, until] of state.talks ?? []) {
      this.activities.talks.set(a, { partner: b, until });
      this.activities.talks.set(b, { partner: a, until });
    }
    this.activities.hearthTicks.clear();
    for (const [id, ticks] of state.hearthTicks ?? []) this.activities.hearthTicks.set(id, ticks);
    this.activities.hallRetryUntil.clear();
    for (const [id, until] of state.hallRetryUntil ?? []) this.activities.hallRetryUntil.set(id, until);
    this.activities.tipsyUntil.clear();
    for (const [id, until] of state.tipsyUntil ?? []) this.activities.tipsyUntil.set(id, until);
  }
}
