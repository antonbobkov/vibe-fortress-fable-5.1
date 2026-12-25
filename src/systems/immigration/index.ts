/** 21 Immigration: seasonal evaluation and staggered arrivals. */
import { C } from '@core/components';
import { SEASON_NAMES, seasonOf, yearOf } from '@core/calendar';
import type { Command, CommandResult } from '@core/commands';
import { OK, reject } from '@core/commands';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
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
import { ARRIVAL_INTERVAL_TICKS, FEAST_WORD_PERMILLE, FEAST_WORD_SIZE, IMMIGRATION_PERMILLE, IMMIGRATION_SPIRIT_MIN, KIN_POPULATION, POPULATION_CAP_MAX, POPULATION_CAP_MIN, REP_PERMILLE_PER_POINT, TOOL_STOCK_MIN, WAVE_MAX, WEALTH_PER_WAVE, IMMIGRANT_TOOL_METAL } from './constants';
import type { ImmigrationReader, WealthBar } from './reader';
import type { ImmigrationStateV1, PendingWave, PlannedImmigrant } from './state';
import { Traveller } from './traveller';
import { coverage, guaranteedSize, planWave, seasonRoll, waveSize } from './waves';

export * from './constants';
export * from './waves';
export type { ImmigrationReader } from './reader';
export type { ImmigrationStateV1 } from './state';
export type { TravellerView } from './traveller';

export class ImmigrationSystem extends BaseSystem<ImmigrationStateV1> {
  readonly id = '21';
  readonly order = 21;
  override readonly ownsCommands = ['SetPopulationCap', 'AnswerTraveller'] as const;
  override readonly subscribes: readonly EventType[] = ['SeasonChanged', 'DayPassed', 'RaidArrived', 'AmbushSprung', 'RaidEnded', 'HourPassed', 'CreatureDied'];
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

  constructor(private readonly spec: LocalMapSpec | null = null) {
    super();
    this.traveller = new Traveller(spec, (ctx) => this.raidActive(ctx));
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
      nextEvaluation: () => SEASON_NAMES[(seasonOf(ctx.world.calendar.tick) + 1) % SEASON_NAMES.length] ?? 'spring',
      lastSkipReason: () => this.lastSkip,
      wealthBar: () => {
        // Year 1's guaranteed waves ask no wealth.
        const next = this.upcoming(ctx);
        const bar = this.wealthBar(ctx);
        return this.guaranteedWave(next.season, next.year) ? { ...bar, need: 0 } : bar;
      },
      lastSkipWealth: () => this.lastSkipWealthState && { ...this.lastSkipWealthState },
      traveller: () => this.traveller.view(ctx),
    };
    ctx.register.announcement('ImmigrantsArrived', { severity: 'alert', stringKey: 'announce.immigrants_arrived' });
    ctx.register.announcement('ImmigrationSkipped', { severity: 'note', stringKey: 'announce.immigration_skipped' });
    // § The traveller snowed in: the knock is an alert, the rest are notes; one who stays is told as the arrival they are.
    ctx.register.announcement('TravellerOffered', { severity: 'alert', stringKey: 'announce.traveller.offered' });
    ctx.register.announcement('TravellerLetIn', { severity: 'note', stringKey: 'announce.traveller.let_in' });
    for (const reason of ['refused', 'unanswered', 'sent', 'hungry']) ctx.register.announcement('TravellerLeft', { severity: 'note', stringKey: `announce.traveller.left.${reason}`, oneOf: { field: 'reason', values: [reason] } });
    for (const flaw of ['thirsty', 'same_tale']) ctx.register.announcement('TravellerFlaw', { severity: 'note', stringKey: `announce.traveller.flaw.${flaw}`, oneOf: { field: 'flaw', values: [flaw] } });
    for (const pay of ['tale', 'mark']) ctx.register.announcement('TravellerPaid', { severity: 'alert', stringKey: `announce.traveller.${pay}`, oneOf: { field: 'pay', values: [pay] } });
    for (const guest of [true, false]) ctx.register.announcement('TravellerDied', { severity: 'note', stringKey: `announce.traveller.died.${guest ? 'guest' : 'gone'}`, oneOf: { field: 'guest', values: [guest] } });
    for (const fate of ['home', 'snow']) ctx.register.announcement('TravellerWord', { severity: 'note', stringKey: `announce.traveller.word.${fate}`, oneOf: { field: 'fate', values: [fate] } });
  }

  override reader(): ImmigrationReader { return this.readerRef; }

  /** A battle on the map: a raid, a siege, or an ambush that has sprung (a hidden one nobody knows of). */
  private raidActive(ctx: InitContext): boolean {
    const threats = ctx.readers.of<ThreatsReader>('18');
    return threats.activeParties().some((id) => {
      const p = threats.party(id);
      return p?.purpose === 'raid' || p?.purpose === 'siege' || (p?.purpose === 'ambush' && p.ambushSprung === true);
    });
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
    if (this.raidActive(ctx)) return { eligible: false, reasons: ['raid'], guaranteed: false };
    const cap = ctx.world.fortress.populationCap;
    if (cap <= population) return { eligible: false, reasons: ['cap'], guaranteed: false };
    if (this.guaranteedWave(season, year)) return { eligible: true, reasons: [], guaranteed: true };
    const reasons: string[] = [];
    // A hall that has lost its own (below a founding party) calls its kin whatever its spirit: grief
    // after a lost fight must not shut the gate on the help that would end it (no death spirals).
    if (population >= KIN_POPULATION && ctx.readers.of<MoraleReader>('15').hallSpirit() < IMMIGRATION_SPIRIT_MIN) reasons.push('spirit');
    const bar = this.wealthBar(ctx);
    if (bar.wealth < bar.need) reasons.push('wealth');
    if (season === 3 && (this.spec?.temper ?? 0) >= 2) reasons.push('winter');
    return { eligible: reasons.length === 0, reasons, guaranteed: false };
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
    if (this.raidActive(ctx)) {
      this.raidOngoing = true;
      this.deferredUntilTick = ctx.tick + TICKS_PER_DAY;
      this.deferredSeason = season;
      this.deferredYear = year;
      return;
    }
    this.deferredUntilTick = 0;
    this.raidOngoing = false;
    const eligible = this.eligibility(ctx, season, year);
    if (!eligible.eligible) {
      this.skip(ctx, eligible.reasons[0] ?? 'cap');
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
      if (seasonRoll(ctx.world.seed, year, season) >= IMMIGRATION_PERMILLE + rep * REP_PERMILLE_PER_POINT + (feast ? FEAST_WORD_PERMILLE : 0)) { this.skip(ctx, 'luck'); return; }
      const morale = ctx.readers.of<MoraleReader>('15');
      size = waveSize(ctx.readers.of<ItemsReader>('13').wealth(), morale.hallSpiritTier(), rep, remaining, season === 3);
      if (feast) size = Math.min(remaining, WAVE_MAX, size + FEAST_WORD_SIZE);
      // The kin make a hall below a founding party up to one.
      if (population < KIN_POPULATION) size = Math.max(size, Math.min(KIN_POPULATION - population, remaining));
    }
    if (size <= 0) { this.skip(ctx, 'cap'); return; }
    this.startWave(ctx, size, guaranteedIndex >= 0, feast);
  }

  /** The fortress's wealth (13's, as Stocks shows it) and what the next wave asks: `WEALTH_PER_WAVE × wavesSoFar`. */
  private wealthBar(ctx: InitContext): WealthBar {
    return { wealth: ctx.readers.of<ItemsReader>('13').wealth(), need: WEALTH_PER_WAVE * this.wavesSoFarState };
  }

  private skip(ctx: TickContext, reason: string): void {
    this.lastSkip = reason;
    if (reason === 'wealth') {
      // The figures as they were at the skip, for its line and the panel's last skip.
      const bar = this.wealthBar(ctx);
      this.lastSkipWealthState = { wealth: Math.round(bar.wealth), need: bar.need };
      ctx.emit({ type: 'ImmigrationSkipped', reason, wealth: this.lastSkipWealthState.wealth, need: bar.need });
      return;
    }
    this.lastSkipWealthState = null;
    if (reason === 'spirit') {
      // Rounded down: a spirit short of the bar never reads as the bar.
      ctx.emit({ type: 'ImmigrationSkipped', reason, spirit: Math.floor(ctx.readers.of<MoraleReader>('15').hallSpirit()) });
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
    this.pending = { planned, ids: [], nextIndex: 0, nextSpawnTick: ctx.tick, guaranteed, ...(feast ? { feast: true as const } : {}) };
    this.wavesSoFarState += 1;
    this.lastSkip = null;
    this.lastSkipWealthState = null;
    this.spawnNext(ctx);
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

  private spawnNext(ctx: TickContext): void {
    const wave = this.pending;
    if (!wave) return;
    const member = wave.planned[wave.nextIndex];
    if (!member) return;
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
    const accepts = (tile: number): boolean => ctx.readers.pathing.passable(tile, 'walker') &&
      anchors.some((anchor) => ctx.readers.pathing.reachable(tile, anchor, 'walker'));
    // A saved planned tile is a preference, not permission to spawn on an isolated island.
    if (!accepts(member.tile)) {
      const edge = this.spec?.civEdges.mountainhome ?? 'n';
      const tiles = findEdgeTiles(ctx.world.map, edge, wave.planned.length, ARRIVAL_SPREAD, accepts);
      if (tiles.length === 0) {
        wave.nextSpawnTick = ctx.tick + ARRIVAL_INTERVAL_TICKS;
        return;
      }
      member.tile = tiles[wave.nextIndex % tiles.length] as number;
    }
    const record = member.record;
    const id = ctx.spawn.creature(ctx.registry.table('creatures').index('dwarf'), member.tile, 'fortress', {
      name: record.name, sex: record.sex, ageTicks: record.ageYears * TICKS_PER_YEAR,
      child: record.ageYears < ADULT_AGE_YEARS,
      dwarf: dwarfComponents(record, ctx.registry, ctx.world.rngFor('10'), 'none', ctx.world.rngFor(LIKES_STREAM)),
    });
    equipStartingClothes(ctx.world as World, id, member.tile);
    this.equipTool(ctx, id, member);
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
      children: wave.planned.filter((entry) => entry.record.ageYears < ADULT_AGE_YEARS).length, guaranteed: wave.guaranteed, ...(wave.feast === true ? { feast: true } : {}) });
    this.pending = null;
  }

  override tick(ctx: TickContext): void {
    this.traveller.tick(ctx);
    if (this.pending === null || this.raidOngoing || ctx.tick < this.pending.nextSpawnTick) return;
    this.spawnNext(ctx);
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'HourPassed') { this.traveller.hour(ctx, event['hour'] as number); return; }
    if (event.type === 'CreatureDied') { this.traveller.died(ctx, event['id'] as EntityId); return; }
    if (event.type === 'DayPassed') this.traveller.day(ctx);
    if (event.type === 'RaidArrived' || event.type === 'AmbushSprung') this.raidOngoing = true;
    else if (event.type === 'RaidEnded') this.raidOngoing = this.raidActive(ctx);
    else if (event.type === 'SeasonChanged') this.evaluate(ctx, event['season'] as number, event['year'] as number);
    else if (event.type === 'DayPassed' && this.deferredUntilTick > 0 && ctx.tick >= this.deferredUntilTick) this.evaluate(ctx, this.deferredSeason, this.deferredYear);
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    if (cmd.type === 'AnswerTraveller') return this.traveller.answer(cmd, ctx);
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
      pending: this.pending && structuredClone(this.pending), raidOngoing: this.raidOngoing, ...this.traveller.serialize(), rng: this.rng.state() };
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
    this.rng.setState(state.rng);
  }
}
