/** 21 Immigration: seasonal evaluation and staggered arrivals. */
import { C } from '@core/components';
import { SEASON_NAMES, seasonOf, yearOf } from '@core/calendar';
import type { Command, CommandResult } from '@core/commands';
import { OK, reject } from '@core/commands';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EventType } from '@core/event-types';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { World } from '@core/world';
import type { LocalMapSpec } from '@systems/embark/spec';
import { arrivalTame } from '@systems/embark';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import { dwarfComponents } from '@systems/dwarves/rules/components';
import { LIKES_STREAM } from '@systems/dwarves/rules/likes';
import { equipStartingClothes } from '@systems/dwarves/clothing';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { MoraleReader } from '@systems/morale/reader';
import type { ItemsReader } from '@systems/items/reader';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import { findEdgeTiles } from '@systems/threats/parties';
import { ARRIVAL_SPREAD } from '@systems/threats/constants';
import { AMMO_FETCH } from '@systems/foraging/constants';
import { clearWayIn, huntersAbout } from './way-in';
import { giveTrades } from './trades';
import { ARRIVAL_INTERVAL_TICKS, FEAST_WORD_PERMILLE, FEAST_WORD_SIZE, FEAST_WORD_SPIRIT, HUNTER_WAIT_DAYS, HUNTERS, IMMIGRATION_PERMILLE, IMMIGRATION_SPIRIT_MIN, KIN_POPULATION, POPULATION_CAP_MAX, POPULATION_CAP_MIN, REP_PERMILLE_PER_POINT, ROOM_WORD, ROOM_WORD_HALLS, TOOL_STOCK_MIN, WAVE_MAX, WAVE_SHUT_OUT_TICKS, WAVE_WAIT_DAYS, WAVE_WAITS_FOR, WEALTH_PER_WAVE, IMMIGRANT_TOOL_METAL } from './constants';
import type { HeardRoom, ImmigrationReader, WealthBar } from './reader';
import type { ImmigrationStateV1, PendingWave, PlannedImmigrant } from './state';
import { GUEST_ASKS, Guests } from './guests';
import { Traveller } from './traveller';
import { coverage, guaranteedSize, planWave, seasonRoll, waveSize } from './waves';

export * from './constants';
export * from './waves';
export type { ImmigrationReader } from './reader';
export type { ImmigrationStateV1 } from './state';
export type { GuestKind, GuestPart, GuestView } from './guests';
export type { TravellerView } from './traveller';

/** `ImmigrantsWaiting.kind` of a wave that finds no way in (§ Arrival). */
const NO_WAY = 'no_way';

/** `28`: every `GuestLine.line` and `GuestGone.end`, each with a line of the log. */
const GUEST_LINES = ['waits', 'rider_waits', 'asks', 'sat_up', 'soon', 'late', 'arrived', 'left'] as const;
const GUEST_ENDS = ['declined', 'no_word', 'refused', 'unanswered', 'sent', 'hungry', 'unseen', 'lesson', 'sold', 'caught', 'robbed', 'sat', 'stayed', 'took', 'without', 'bones', 'earth', 'great', 'fair', 'poor', 'fought', 'turned_back', 'bereft'] as const;

export class ImmigrationSystem extends BaseSystem<ImmigrationStateV1> {
  readonly id = '21';
  readonly order = 21;
  override readonly ownsCommands = ['SetPopulationCap', 'AnswerTraveller', 'AnswerGuest'] as const;
  override readonly subscribes: readonly EventType[] = ['SeasonChanged', 'DayPassed', 'RaidArrived', 'AmbushSprung', 'RaidEnded', 'HourPassed', 'CreatureDied', ...GUEST_ASKS.filter((type) => !['RaidArrived', 'AmbushSprung', 'RaidEnded'].includes(type))];
  private rng!: RngStream;
  private wavesSoFarState = 0;
  private guaranteedDone: [boolean, boolean] = [false, false];
  private lastWaveState: { tick: number; count: number } | null = null;
  private deferredUntilTick = 0;
  private deferredSeason = -1;
  private deferredYear = 0;
  private lastSkip: string | null = null;
  /** The wealth and the bar at the last skip, when it was for wealth (§ Player-facing behavior). */
  private lastSkipWealthState: WealthBar | null = null;
  private pending: PendingWave | null = null;
  private raidOngoing = false;
  private readerRef!: ImmigrationReader;
  /** § The traveller snowed in. */
  readonly traveller: Traveller;
  /** `28`: who else comes to the door. */
  readonly guests: Guests;

  constructor(private readonly spec: LocalMapSpec | null = null) {
    super();
    this.traveller = new Traveller(spec, (ctx) => this.danger(ctx) !== null);
    // A traveller is one of those who come to the door: no other while one is here, nor soon after.
    this.guests = new Guests(spec, (ctx) => this.danger(ctx) !== null, () => this.traveller.here());
  }

  override init(ctx: InitContext): void {
    this.rng = ctx.rng;
    this.readerRef = {
      cap: () => ctx.world.fortress.populationCap,
      wavesSoFar: () => this.wavesSoFarState,
      lastWave: () => this.lastWaveState && { ...this.lastWaveState },
      eligibility: (at) => {
        const next = at ?? this.upcoming(ctx);
        return this.eligibility(ctx, next.season, next.year);
      },
      waiting: () => {
        const wave = this.pending;
        const kind = (wave?.waitSince === undefined ? null : this.danger(ctx)) ?? (wave?.shutOutTold === true && wave.shutOutSince !== undefined ? NO_WAY : null);
        if (wave === null) return null;
        const count = wave.planned.length - wave.nextIndex;
        if (kind !== null) return { count, kind };
        const { hunted } = wave;
        return hunted === undefined || hunted.over === true ? null : { count, kind: HUNTERS, species: hunted.species, n: hunted.n };
      },
      nextEvaluation: () => SEASON_NAMES[(seasonOf(ctx.world.calendar.tick) + 1) % SEASON_NAMES.length] ?? 'spring',
      lastSkipReason: () => this.lastSkip,
      wealthBar: () => {
        const next = this.upcoming(ctx);
        return this.wealthBar(ctx, next.season, next.year);
      },
      heardOf: () => this.heardOf(ctx),
      feastWord: () => {
        const next = this.upcoming(ctx);
        return ctx.readers.of<DwarvesReader>('10').feastWord(next.season, next.year);
      },
      spiritAsked: () => {
        const next = this.upcoming(ctx);
        return this.spiritAsked(ctx, next.season, next.year);
      },
      waveToCome: () => {
        const next = this.upcoming(ctx);
        const { eligible, guaranteed } = this.eligibility(ctx, next.season, next.year);
        if (!eligible || guaranteed) return null;
        return this.sizeOf(ctx, next.season, ctx.readers.of<DwarvesReader>('10').feastWord(next.season, next.year));
      },
      lastSkipWealth: () => this.lastSkipWealthState && { ...this.lastSkipWealthState },
      traveller: () => this.traveller.view(ctx),
      guest: () => this.guests.view(ctx),
      supperGuests: () => this.guests.supperGuests(),
      supperAt: () => this.guests.supperAt(ctx.world.calendar.tick),
    };
    ctx.register.announcement('ImmigrantsArrived', { severity: 'alert', stringKey: 'announce.immigrants_arrived' });
    ctx.register.announcement('ImmigrationSkipped', { severity: 'note', stringKey: 'announce.immigration_skipped' });
    ctx.register.announcement('ImmigrantsWaiting', { severity: 'alert', stringKey: 'announce.immigrants_waiting_bandits', oneOf: { field: 'kind', values: ['bandits'] } });
    ctx.register.announcement('ImmigrantsWaiting', { severity: 'alert', stringKey: 'announce.immigrants_shut_out', oneOf: { field: 'kind', values: [NO_WAY] } });
    ctx.register.announcement('ImmigrantsWaiting', { severity: 'alert', stringKey: 'announce.immigrants_hunted', oneOf: { field: 'kind', values: [HUNTERS] } });
    ctx.register.announcement('ImmigrantsWaiting', { severity: 'alert', stringKey: 'announce.immigrants_waiting' });
    // § The traveller snowed in: the knock is an alert, the rest are notes; one who stays is told as the arrival they are.
    ctx.register.announcement('TravellerOffered', { severity: 'alert', stringKey: 'announce.traveller.offered' });
    ctx.register.announcement('TravellerLetIn', { severity: 'note', stringKey: 'announce.traveller.let_in' });
    for (const reason of ['refused', 'unanswered', 'sent', 'hungry']) ctx.register.announcement('TravellerLeft', { severity: 'note', stringKey: `announce.traveller.left.${reason}`, oneOf: { field: 'reason', values: [reason] } });
    for (const flaw of ['thirsty', 'same_tale']) ctx.register.announcement('TravellerFlaw', { severity: 'note', stringKey: `announce.traveller.flaw.${flaw}`, oneOf: { field: 'flaw', values: [flaw] } });
    for (const pay of ['tale', 'mark']) ctx.register.announcement('TravellerPaid', { severity: 'alert', stringKey: `announce.traveller.${pay}`, oneOf: { field: 'pay', values: [pay] } });
    for (const guest of [true, false]) ctx.register.announcement('TravellerDied', { severity: 'note', stringKey: `announce.traveller.died.${guest ? 'guest' : 'gone'}`, oneOf: { field: 'guest', values: [guest] } });
    for (const fate of ['home', 'snow']) ctx.register.announcement('TravellerWord', { severity: 'note', stringKey: `announce.traveller.word.${fate}`, oneOf: { field: 'fate', values: [fate] } });
    // 28: who comes is an alert, and so is what a Thane's evening came to; the rest are notes.
    for (const kind of ['maker', 'kin', 'mother', 'thane']) {
      ctx.register.announcement('GuestCame', { severity: 'alert', stringKey: `announce.guest.came.${kind}`, oneOf: { field: 'kind', values: [kind] } });
      ctx.register.announcement('GuestLetIn', { severity: 'note', stringKey: `announce.guest.let_in.${kind}`, oneOf: { field: 'kind', values: [kind] } });
    }
    for (const line of GUEST_LINES) ctx.register.announcement('GuestLine', { severity: ['arrived', 'waits', 'rider_waits'].includes(line) ? 'alert' : 'note', stringKey: `announce.guest.${line}`, oneOf: { field: 'line', values: [line] } });
    for (const grade of ['great', 'fair', 'poor']) ctx.register.announcement('GuestFeast', { severity: 'alert', stringKey: `announce.guest.feast.${grade}`, oneOf: { field: 'grade', values: [grade] } });
    for (const end of GUEST_ENDS) ctx.register.announcement('GuestGone', { severity: end === 'robbed' ? 'alert' : 'note', stringKey: `announce.guest.gone.${end}`, oneOf: { field: 'end', values: [end] } });
    ctx.register.announcement('GuestDied', { severity: 'alert', stringKey: 'announce.guest.died' });
  }

  override reader(): ImmigrationReader { return this.readerRef; }

  /** The kind of a battle on the map: a raid, a siege, bandits, or an ambush that has sprung (a hidden one nobody knows of); null for none. */
  private battle(ctx: InitContext): string | null {
    const threats = ctx.readers.of<ThreatsReader>('18');
    for (const id of threats.activeParties()) {
      const p = threats.party(id);
      if (p !== undefined && (WAVE_WAITS_FOR.includes(p.purpose) || (p.purpose === 'ambush' && p.ambushSprung === true))) return p.purpose;
    }
    return null;
  }

  /** What newcomers wait for (§ Arrival): a battle on the map, or a party the hall was warned of and that is still to come. */
  private danger(ctx: InitContext): string | null {
    return this.battle(ctx) ?? ctx.readers.of<ThreatsReader>('18').coming().find((c) => WAVE_WAITS_FOR.includes(c.kind))?.kind ?? null;
  }

  /** § Arrival: whether the next of the wave waits now. A wave of which nobody has come yet says so, once; none waits more than `WAVE_WAIT_DAYS`. */
  private waits(ctx: TickContext, wave: PendingWave): boolean {
    const kind = this.danger(ctx);
    if (kind === null && !(this.raidOngoing && wave.nextIndex > 0)) return false;
    if (wave.waitSince === undefined) {
      wave.waitSince = ctx.tick;
      if (wave.nextIndex === 0 && kind !== null) ctx.emit({ type: 'ImmigrantsWaiting', count: wave.planned.length, kind });
    }
    return ctx.tick - wave.waitSince < WAVE_WAIT_DAYS * TICKS_PER_DAY;
  }

  /**
   * § Arrival, Hunters on the way: whether the next of the wave waits for what hunts dwarves near the way in; it looks each hour,
   * and says so once. With another way clear of them the wave comes by that one, and after `HUNTER_WAIT_DAYS` by its own.
   */
  private waitsForHunters(ctx: TickContext, wave: PendingWave): boolean {
    const member = wave.planned[wave.nextIndex];
    if (wave.hunted !== undefined) wave.hunted = { ...wave.hunted, over: true };
    if (member === undefined || (wave.hunted !== undefined && ctx.tick - wave.hunted.since >= HUNTER_WAIT_DAYS * TICKS_PER_DAY)) return false;
    const hunters = huntersAbout(ctx);
    if (hunters.length === 0) return false;
    const found = clearWayIn(ctx, hunters, this.anchors(ctx), this.spec?.civEdges.mountainhome ?? 'n', wave.planned.length);
    if (found === null) return false;
    if ('tiles' in found) {
      if (!found.tiles.includes(member.tile)) member.tile = found.tiles[wave.nextIndex % found.tiles.length] as number;
      return false;
    }
    // The kind there is most of near it, the first of them on a tie.
    const kinds = new Map<number, number>();
    for (const id of found.near) {
      const species = ctx.world.entities.get(id, C.Creature)?.species ?? 0;
      kinds.set(species, (kinds.get(species) ?? 0) + 1);
    }
    const [species, n] = [...kinds].sort((a, b) => b[1] - a[1])[0] as [number, number];
    const told = wave.hunted !== undefined;
    wave.hunted = { since: wave.hunted?.since ?? ctx.tick, species, n };
    if (!told) ctx.emit({ type: 'ImmigrantsWaiting', count: wave.planned.length - wave.nextIndex, kind: HUNTERS, species, n, days: HUNTER_WAIT_DAYS });
    return true;
  }

  /** The evaluation to come: a deferred one, or the next season's (21 § Reader). */
  private upcoming(ctx: InitContext): { season: number; year: number } {
    if (this.deferredUntilTick > 0) return { season: this.deferredSeason, year: this.deferredYear };
    const tick = ctx.world.calendar.tick;
    const season = (seasonOf(tick) + 1) % SEASON_NAMES.length;
    return { season, year: yearOf(tick) + (season === 0 ? 1 : 0) };
  }

  /** Whether the evaluation of `season` in `year` brings one of Year 1's guaranteed waves still to come. */
  private guaranteedWave(season: number, year: number): boolean {
    return year === 1 && ((season === 1 && !this.guaranteedDone[0]) || (season === 2 && !this.guaranteedDone[1]));
  }

  private eligibility(ctx: InitContext, season: number, year: number): { eligible: boolean; reasons: string[]; guaranteed: boolean } {
    const population = ctx.readers.of<DwarvesReader>('10').population();
    if (population === 0) return { eligible: false, reasons: ['no_population'], guaranteed: false };
    const cap = ctx.world.fortress.populationCap;
    if (cap <= population) return { eligible: false, reasons: ['cap'], guaranteed: false };
    if (this.guaranteedWave(season, year)) return { eligible: true, reasons: [], guaranteed: true };
    const reasons: string[] = [];
    // A hall that has lost its own (below a founding party) calls its kin whatever its spirit: grief
    // after a lost fight must not shut the gate on the help that would end it (no death spirals).
    if (population >= KIN_POPULATION && ctx.readers.of<MoraleReader>('15').hallSpirit() < this.spiritAsked(ctx, season, year)) reasons.push('spirit');
    const bar = this.wealthBar(ctx, season, year);
    if (bar.wealth < bar.need) reasons.push('wealth');
    if (season === 3 && (this.spec?.temper ?? 0) >= 2) reasons.push('winter');
    return { eligible: reasons.length === 0, reasons, guaranteed: false };
  }

  /** § Evaluation: the hall spirit that the evaluation of `season` in `year` asks. */
  private spiritAsked(ctx: InitContext, season: number, year: number): number {
    return IMMIGRATION_SPIRIT_MIN - (ctx.readers.of<DwarvesReader>('10').feastWord(season, year) ? FEAST_WORD_SPIRIT : 0);
  }

  private evaluate(ctx: TickContext, season: number, year: number): void {
    if (this.pending !== null) {
      // A blocked or staggered arrival retains its plan; evaluate again once it can finish.
      this.deferredUntilTick = ctx.tick + TICKS_PER_DAY;
      this.deferredSeason = season;
      this.deferredYear = year;
      return;
    }
    if (ctx.readers.of<DwarvesReader>('10').population() === 0) return;
    this.deferredUntilTick = 0;
    this.raidOngoing = this.battle(ctx) !== null;
    const eligible = this.eligibility(ctx, season, year);
    if (!eligible.eligible) {
      this.skip(ctx, eligible.reasons[0] ?? 'cap', season, year);
      return;
    }
    const population = ctx.readers.of<DwarvesReader>('10').population();
    const remaining = ctx.world.fortress.populationCap - population;
    const guaranteedIndex = year === 1 && season === 1 && !this.guaranteedDone[0] ? 0
      : year === 1 && season === 2 && !this.guaranteedDone[1] ? 1 : -1;
    let size: number;
    let feast = false;
    if (guaranteedIndex >= 0) {
      size = guaranteedSize(this.rng, remaining);
      if (guaranteedIndex === 0) this.guaranteedDone[0] = true;
      else this.guaranteedDone[1] = true;
    } else {
      const rep = ctx.world.fortress.reputation.mountainhome ?? 0;
      // Word of a great midwinter feast (10): a likelier wave in spring, and a larger one.
      feast = ctx.readers.of<DwarvesReader>('10').feastWord(season, year);
      if (seasonRoll(ctx.world.seed, year, season) >= IMMIGRATION_PERMILLE + rep * REP_PERMILLE_PER_POINT + (feast ? FEAST_WORD_PERMILLE : 0)) { this.skip(ctx, 'luck', season, year); return; }
      size = this.sizeOf(ctx, season, feast);
    }
    if (size <= 0) { this.skip(ctx, 'cap', season, year); return; }
    this.startWave(ctx, size, guaranteedIndex >= 0, feast);
  }

  /** § Wave size: how many a wave that is no guaranteed one brings, in `season` and with or without word of a great feast. */
  private sizeOf(ctx: InitContext, season: number, feast: boolean): number {
    const population = ctx.readers.of<DwarvesReader>('10').population();
    const remaining = ctx.world.fortress.populationCap - population;
    let size = waveSize(ctx.readers.of<ItemsReader>('13').wealth(), ctx.readers.of<MoraleReader>('15').hallSpiritTier(), ctx.world.fortress.reputation.mountainhome ?? 0, remaining, season === 3);
    if (feast) size = Math.min(remaining, WAVE_MAX, size + FEAST_WORD_SIZE);
    // The kin make a hall below a founding party up to one.
    if (population < KIN_POPULATION) size = Math.max(size, Math.min(KIN_POPULATION - population, remaining));
    return size;
  }

  /** § Evaluation, Word of a fine room: the best dining hall, the best hearth hall and the best room of any other kind, each when it is Grand or Royal; the finest first. */
  private heardOf(ctx: InitContext): HeardRoom[] {
    if (!ctx.readers.has('14')) return [];
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const tiers = ctx.registry.table<{ id: string; tier: number }>('roomTiers');
    const tierIds = tiers.ids().slice().sort((a, b) => (tiers.byId(a)?.tier ?? 0) - (tiers.byId(b)?.tier ?? 0));
    const best = new Map<string, { room: HeardRoom; score: number }>();
    const types = ctx.registry.table<{ id: string; room: boolean }>('zoneTypes');
    for (const type of types.ids()) {
      if (types.byId(type)?.room !== true) continue;
      const kind = ROOM_WORD_HALLS.includes(type) ? type : '';
      for (const zoneId of buildings.zonesOfType(type)) {
        const room = buildings.room(zoneId);
        const tier = tierIds[room?.tier ?? 0] ?? '';
        const less = ROOM_WORD[tier] ?? 0;
        if (room === undefined || !room.requirementsMet || less === 0 || room.score <= (best.get(kind)?.score ?? 0)) continue;
        best.set(kind, { room: { zoneId, type, tier, less }, score: room.score });
      }
    }
    return Array.from(best.values()).sort((a, b) => b.score - a.score || a.room.zoneId - b.room.zoneId).map((b) => b.room);
  }

  /**
   * The fortress's wealth (13's, as Stocks shows it) and what the evaluation of `season` in `year` asks: `WEALTH_PER_WAVE ×
   * wavesSoFar` less what word of its fine rooms takes off, or nothing for one of Year 1's guaranteed waves and in the spring after a great midwinter feast.
   */
  private wealthBar(ctx: InitContext, season: number, year: number): WealthBar {
    const asksNone = this.guaranteedWave(season, year) || ctx.readers.of<DwarvesReader>('10').feastWord(season, year);
    return { wealth: ctx.readers.of<ItemsReader>('13').wealth(), need: asksNone ? 0 : Math.max(0, WEALTH_PER_WAVE * this.wavesSoFarState - this.heardOf(ctx).reduce((sum, r) => sum + r.less, 0)) };
  }

  private skip(ctx: TickContext, reason: string, season: number, year: number): void {
    this.lastSkip = reason;
    if (reason === 'wealth') {
      // The figures as they were at the skip, for its line and the panel's last skip.
      const bar = this.wealthBar(ctx, season, year);
      this.lastSkipWealthState = { wealth: Math.round(bar.wealth), need: bar.need };
      ctx.emit({ type: 'ImmigrationSkipped', reason, wealth: this.lastSkipWealthState.wealth, need: bar.need });
      return;
    }
    this.lastSkipWealthState = null;
    if (reason === 'spirit') {
      // Rounded down: a spirit short of the bar never reads as the bar.
      ctx.emit({ type: 'ImmigrationSkipped', reason, spirit: Math.floor(ctx.readers.of<MoraleReader>('15').hallSpirit()), asked: this.spiritAsked(ctx, season, year) });
      return;
    }
    ctx.emit({ type: 'ImmigrationSkipped', reason });
  }

  private startWave(ctx: TickContext, size: number, guaranteed: boolean, feast: boolean): void {
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    const adultSkills = dwarves.adults().map((id) => Object.fromEntries(
      ctx.registry.table('skills').ids().map((skill) => [skill, dwarves.skill(id, skill)]),
    ));
    const covered = coverage(ctx.registry, adultSkills);
    const taken = new Set(dwarves.list().map((id) => ctx.world.entities.get(id, C.Creature)?.name ?? ''));
    const planned = planWave(ctx.registry, this.rng, size, covered, taken);
    const edge = this.spec?.civEdges.mountainhome ?? 'n';
    const tiles = findEdgeTiles(ctx.world.map, edge, planned.length);
    for (let i = 0; i < planned.length; i += 1) (planned[i] as PlannedImmigrant).tile = tiles[i] as number;
    // The cousins of the first year come to their kin, whatever stands there.
    const heard = guaranteed ? undefined : this.heardOf(ctx)[0];
    this.pending = { planned, ids: [], nextIndex: 0, nextSpawnTick: ctx.tick, guaranteed, ...(feast ? { feast: true as const } : {}),
      ...(heard === undefined ? {} : { heard: { zoneId: heard.zoneId, type: heard.type, tier: heard.tier } }) };
    this.wavesSoFarState += 1;
    this.lastSkip = null;
    this.lastSkipWealthState = null;
    this.comeOn(ctx, this.pending);
  }

  /** The next of the wave comes, unless it waits; a wave that waited for a hall where nobody lives any more turns back. */
  private comeOn(ctx: TickContext, wave: PendingWave): void {
    if (this.waits(ctx, wave)) wave.nextSpawnTick = ctx.tick + ARRIVAL_INTERVAL_TICKS;
    else if (wave.nextIndex === 0 && ctx.readers.of<DwarvesReader>('10').population() === 0) this.pending = null;
    else if (this.waitsForHunters(ctx, wave)) wave.nextSpawnTick = ctx.tick + TICKS_PER_HOUR;
    else this.spawnNext(ctx);
  }

  private materialFor(ctx: TickContext, itemType: string): number {
    const types = ctx.registry.table<{ id: string; materials: string[] | string }>('items');
    const materials = ctx.registry.table<{ id: string; class: string }>('materials');
    const allowed = types.byId(itemType)?.materials;
    const choices = Array.isArray(allowed) ? allowed : typeof allowed === 'string' ? [allowed] : [];
    const material = materials.ids().find((id) => choices.includes(id) || choices.includes(materials.byId(id)?.class ?? ''));
    return material ? materials.index(material) : 0;
  }

  private equipTool(ctx: TickContext, id: EntityId, member: PlannedImmigrant): void {
    const tool = member.profession === 'miner' ? 'pick' : member.profession === 'woodcutter_carpenter' ? 'axe'
      : member.profession === 'hunter' ? 'crossbow' : '';
    if (!tool || ctx.readers.of<ItemsReader>('13').count(tool) >= TOOL_STOCK_MIN) return;
    // A pick or an axe is iron, the ordinary tool; a crossbow is of the first compatible material.
    const materials = ctx.registry.table('materials');
    const material = (tool === 'pick' || tool === 'axe') && materials.has(IMMIGRANT_TOOL_METAL) ? materials.index(IMMIGRANT_TOOL_METAL) : this.materialFor(ctx, tool);
    if (!material) return;
    const itemId = ctx.spawn.item(ctx.registry.table('items').index(tool), material, member.tile);
    ctx.world.services.items?.attachToCarrier(itemId, id);
    const equipment = ctx.world.entities.get(id, C.Equipment);
    if (equipment) ctx.world.entities.add(id, C.Equipment, { ...equipment, weapon: itemId });
    if (tool === 'crossbow') {
      const boltMaterial = this.materialFor(ctx, 'bolt');
      if (boltMaterial) {
        const bolts = ctx.spawn.item(ctx.registry.table('items').index('bolt'), boltMaterial, member.tile, AMMO_FETCH);
        ctx.world.services.items?.attachToCarrier(bolts, id);
        const current = ctx.world.entities.get(id, C.Equipment);
        if (current) ctx.world.entities.add(id, C.Equipment, { ...current, quiver: bolts });
      }
    }
  }

  /** Where newcomers walk to: the hearth hall, else the wagon, else one of the residents. */
  private anchors(ctx: TickContext): number[] {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const anchors = buildings.hearthHallTiles();
    if (anchors.length === 0) {
      const wagon = buildings.get(buildings.wagon());
      if (wagon !== undefined) anchors.push(wagon.origin);
      else {
        // Without an arrival anchor, join the existing residents.
        const resident = ctx.readers.of<DwarvesReader>('10').list()[0];
        const at = resident === undefined ? -1 : ctx.world.services.movement?.tileOf(resident) ?? -1;
        if (at >= 0) anchors.push(at);
      }
    }
    return anchors;
  }

  private spawnNext(ctx: TickContext): void {
    const wave = this.pending;
    if (!wave) return;
    const member = wave.planned[wave.nextIndex];
    if (!member) return;
    const anchors = this.anchors(ctx);
    const accepts = (tile: number): boolean => ctx.readers.pathing.passable(tile, 'walker') &&
      anchors.some((anchor) => ctx.readers.pathing.reachable(tile, anchor, 'walker'));
    // A saved planned tile is a preference, not permission to spawn on an isolated island.
    if (!accepts(member.tile)) {
      const edge = this.spec?.civEdges.mountainhome ?? 'n';
      const tiles = findEdgeTiles(ctx.world.map, edge, wave.planned.length, ARRIVAL_SPREAD, accepts);
      if (tiles.length === 0) {
        wave.shutOutSince ??= ctx.tick;
        if (wave.shutOutTold !== true && ctx.tick - wave.shutOutSince >= WAVE_SHUT_OUT_TICKS) {
          wave.shutOutTold = true;
          ctx.emit({ type: 'ImmigrantsWaiting', count: wave.planned.length - wave.nextIndex, kind: NO_WAY });
        }
        wave.nextSpawnTick = ctx.tick + ARRIVAL_INTERVAL_TICKS;
        return;
      }
      member.tile = tiles[wave.nextIndex % tiles.length] as number;
    }
    delete wave.shutOutSince;
    const record = member.record;
    const id = ctx.spawn.creature(ctx.registry.table('creatures').index('dwarf'), member.tile, 'fortress', {
      name: record.name, sex: record.sex, ageTicks: record.ageYears * TICKS_PER_YEAR,
      child: record.ageYears < ADULT_AGE_YEARS,
      dwarf: dwarfComponents(record, ctx.registry, ctx.world.rngFor('10'), 'none', ctx.world.rngFor(LIKES_STREAM)),
    });
    equipStartingClothes(ctx.world as World, id, member.tile);
    this.equipTool(ctx, id, member);
    // § Arrival: who never shot a bow does not hunt until the player says so.
    const levels = ctx.world.entities.get(id, C.Skills)?.level;
    const shoots = ['crossbow', 'bow'].some((skill) => (levels?.[ctx.registry.table('skills').index(skill)] ?? 0) > 0);
    if (member.profession !== 'hunter' && !shoots) ctx.jobs.setLabor?.(id, 'hunting', false);
    giveTrades(ctx, id, wave.ids);
    wave.ids.push(id);
    if (member.spouseIndex >= 0 && member.spouseIndex < wave.ids.length) {
      const spouse = wave.ids[member.spouseIndex] as EntityId;
      for (const [a, b] of [[id, spouse], [spouse, id]] as const) {
        const relationships = ctx.world.entities.get(a, C.Relationships);
        if (relationships) ctx.world.entities.add(a, C.Relationships, { ...relationships, spouse: b, friends: [...relationships.friends, b] });
      }
    }
    if (member.pet) {
      const pet = ctx.spawn.creature(ctx.registry.table('creatures').index(member.pet), member.tile, 'fortress');
      ctx.world.entities.add(pet, C.Tame, { ...arrivalTame('none'), petOf: id });
      const relationships = ctx.world.entities.get(id, C.Relationships);
      if (relationships) ctx.world.entities.add(id, C.Relationships, { ...relationships, pets: [...relationships.pets, pet] });
    }
    wave.nextIndex += 1;
    if (wave.nextIndex < wave.planned.length) {
      wave.nextSpawnTick = ctx.tick + ARRIVAL_INTERVAL_TICKS;
      return;
    }
    this.lastWaveState = { tick: ctx.tick, count: wave.ids.length };
    ctx.emit({ type: 'ImmigrantsArrived', ids: wave.ids.slice(), count: wave.ids.length,
      children: wave.planned.filter((entry) => entry.record.ageYears < ADULT_AGE_YEARS).length, guaranteed: wave.guaranteed, ...(wave.feast === true ? { feast: true } : {}),
      ...(wave.heard === undefined ? {} : { heard: wave.heard.type, heardTier: wave.heard.tier, zoneId: wave.heard.zoneId }) });
    this.pending = null;
  }

  override tick(ctx: TickContext): void {
    this.traveller.tick(ctx);
    this.guests.tick(ctx);
    if (this.pending === null || ctx.tick < this.pending.nextSpawnTick) return;
    this.comeOn(ctx, this.pending);
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'HourPassed') { this.traveller.hour(ctx, event['hour'] as number); this.guests.hour(ctx, event['hour'] as number); return; }
    if (event.type === 'CreatureDied') { this.traveller.died(ctx, event['id'] as EntityId); this.guests.died(ctx, event['id'] as EntityId, String(event['name'] ?? '')); return; }
    if (event.type === 'DayPassed') this.traveller.day(ctx);
    if (GUEST_ASKS.includes(event.type)) this.guests.asked(ctx.tick);
    if (event.type === 'RaidArrived' || event.type === 'AmbushSprung' || event.type === 'RaidEnded') this.guests.stirred(ctx.tick);
    if (event.type === 'RaidArrived' || event.type === 'AmbushSprung') this.raidOngoing = true;
    else if (event.type === 'RaidEnded') this.raidOngoing = this.battle(ctx) !== null;
    else if (event.type === 'SeasonChanged') this.evaluate(ctx, event['season'] as number, event['year'] as number);
    else if (event.type === 'DayPassed' && this.deferredUntilTick > 0 && ctx.tick >= this.deferredUntilTick) this.evaluate(ctx, this.deferredSeason, this.deferredYear);
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    if (cmd.type === 'AnswerTraveller') return this.traveller.answer(cmd, ctx);
    if (cmd.type === 'AnswerGuest') return this.guests.answer(cmd, ctx);
    if (cmd.type !== 'SetPopulationCap') return reject('not_found');
    const n = cmd['n'];
    if (!Number.isInteger(n)) return reject('bad_setting');
    if ((n as number) < POPULATION_CAP_MIN || (n as number) > POPULATION_CAP_MAX) return reject('out_of_range');
    ctx.world.fortress.populationCap = n as number;
    return OK;
  }

  serialize(): ImmigrationStateV1 {
    return { stateVersion: 1, wavesSoFar: this.wavesSoFarState, guaranteedDone: [...this.guaranteedDone],
      lastWave: this.lastWaveState && { ...this.lastWaveState }, deferredUntilTick: this.deferredUntilTick,
      deferredSeason: this.deferredSeason, deferredYear: this.deferredYear, lastSkipReason: this.lastSkip,
      ...(this.lastSkipWealthState === null ? {} : { lastSkipWealth: { ...this.lastSkipWealthState } }),
      pending: this.pending && structuredClone(this.pending), raidOngoing: this.raidOngoing, ...this.traveller.serialize(), ...this.guests.serialize(), rng: this.rng.state() };
  }

  deserialize(state: ImmigrationStateV1, ctx: InitContext): void {
    if (!this.readerRef) this.init(ctx);
    this.wavesSoFarState = state.wavesSoFar;
    this.guaranteedDone = [...state.guaranteedDone];
    this.lastWaveState = state.lastWave && { ...state.lastWave };
    this.deferredUntilTick = state.deferredUntilTick;
    this.deferredSeason = state.deferredSeason;
    this.deferredYear = state.deferredYear;
    this.lastSkip = state.lastSkipReason;
    this.lastSkipWealthState = state.lastSkipWealth ? { ...state.lastSkipWealth } : null;
    this.pending = state.pending && structuredClone(state.pending);
    this.raidOngoing = state.raidOngoing ?? false;
    this.traveller.restore(state.traveller);
    this.guests.restore(state.guests);
    this.rng.setState(state.rng);
  }
}
