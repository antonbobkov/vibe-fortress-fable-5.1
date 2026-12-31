/** 20 Trade and caravans: schedule, cargo, parties, depot arrival and departure. */
import { layInDepot, unmarkSale } from './depot-goods';
import { C, ItemFlag } from '@core/components';
import type { Command, CommandResult } from '@core/commands';
import { OK, reject } from '@core/commands';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { yearOf } from '@core/calendar';
import type { GameEvent } from '@core/events';
import type { EventType } from '@core/event-types';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import type { KeptArtifact } from '@core/artifacts';
import type { Civ, EntityId, TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark/spec';
import { lacksMaterial, siteSignature, type SiteSignature } from '@systems/embark/signatures';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { CombatReader } from '@systems/combat/reader';
import { wentAstray } from '@systems/combat/factions';
import { weaponOf } from '@systems/combat/melee';
import { ARTIFACT_STREAMS } from '@systems/items/artifacts';
import { heldByAll, removeLeavingEquipment, type HeldByAll } from '@systems/items/leaving';
import type { ItemsReader } from '@systems/items/reader';
import type { Job, JobsReader } from '@systems/jobs';
import { grantXp } from '@systems/dwarves/skills';
import { STEP_COST } from '@core/path-constants';
import { OLD_ROOT_REP, SETTLEMENT_REP, REQUEST_AFFORD_MIN, REQUEST_MISREAD_LINES, REQUEST_STREAM, CARAVAN_STAY_DAYS, CARAVAN_LEAVING_WARN_DAYS, CARAVAN_LEAVE_DAYS, CARAVAN_GIVE_UP_DAYS, CARAVAN_GUARD_FIGHT_DAYS, DEPOT_DEFEND_RADIUS, CARAVAN_THINK_TICKS, CARAVAN_BAN_YEARS, CARAVAN_BAN_REP, DEPOT_WAIT_DAYS, REP_DRIFT_FAVOUR_PER_YEAR, REP_DRIFT_GRUDGE_PER_YEAR, REP_NO_DEPOT, REP_ROAD_CLEARED, ROAD_WAIT_DAYS, REP_FORTRESS_KILL, REP_CARAVAN_LOST, REP_STRAY_HIT, REP_STRAY_KILL, DEPOT_HAUL_PRIORITY, TRADE_JOB_PRIORITY, TRADER_AWAY_TICKS, RAIDING, REQUEST_MAX, TRADE_XP, TRADE_XP_VALUE, EXOTIC_CAGED_PREFERENCE, REPUTATION_MIN, REPUTATION_MAX, REP_BANDIT_CAGED, REP_BANDIT_KILLED, FREED_REP, REP_DISLIKED_GOOD, REP_DISLIKED_OFFER_STACKS, STANDING_DAY, BARROW_REP, BARROW_AMENDS, SCARCITY_MARKUP, STAR_STEEL, OIL_STREAM } from './constants';
import { edgeReaches, edgeSurface, spawnCaravan, wayGap, type WayGap } from './caravan';
import { blastingOilGood, generateGoods, misreadOrder, neverSold, rollBlastingOil } from './goods';
import { rollOldWork } from './old-work';
import { arrivalTick, initialSchedule, skipCaravan, TRADE_CIVS, type CaravanSchedule } from './schedule';
import type { TradeReader } from './reader';
import type { ActiveCaravan, OfferLine, ReputationEntry, TradeRequest, TradeSession, TradeStateV1 } from './state';
import { beastValue, giftReputation, marginPercent, mealsTired, merchantPrice, preferencePercent, requiredValue, tradeClass, tradeReputation } from './valuation';

export * from './constants';
export * from './schedule';
export * from './bands';
export * from './goods';
export * from './caravan';
export * from './valuation';
export type { TradeReader } from './reader';
export type { TradeRequest, TradeStateV1 } from './state';

/** § Meals: the category of every cooked meal (13 § Category tree). */
const MEAL_CATEGORY = 'food/meal';

export class TradeSystem extends BaseSystem<TradeStateV1> {
  readonly id = '20';
  readonly order = 20;
  override readonly ownsCommands = ['MoveToDepot', 'RemoveFromDepot', 'TradeOpen', 'TradeOffer', 'TradeCancel', 'SetRequests'] as const;
  override readonly subscribes: readonly EventType[] = ['DayPassed', 'YearPassed', 'BuildingCompleted', 'AttackResolved', 'CreatureDied', 'TitleAssigned', 'BarrowOpened', 'BarrowQuieted', 'BarrowDisturbed', 'BuildingRemoved', 'BeastLeft', 'PlaceSacked', 'StrangerFreed', 'GraveWalkerGone', 'RaidEnded'];
  private rng!: RngStream;
  private scheduleState: TradeStateV1['schedule'] = {};
  private active: ActiveCaravan | null = null;
  private requestsState: Record<string, TradeRequest[]> = { hillfolk: [], wildwood: [], mountainhome: [] };
  private lastBroughtState: Record<string, string[]> = { hillfolk: [], wildwood: [], mountainhome: [] };
  private sessionState: TradeSession | null = null;
  private reputationEntries: ReputationEntry[] = [];
  /** § Requests: the fortress's trades of the last year, to measure what it can afford. */
  private recentTrades: { tick: number; given: number }[] = [];
  /** § Old work: what each people's last caravan took home unsold, to bring once more. */
  private heldArtifact: Partial<Record<Civ, KeptArtifact>> = {};
  /** § Movement step 4: the peoples a caravan of whom froze here: `first` until one has come in furs, then `again` (saved). */
  private furs: Partial<Record<Civ, 'first' | 'again'>> = {};
  private readerRef!: TradeReader;
  // A completion rejected in 10 is retried in 11 after the old job is removed.
  // This flag is cleared in the same atomic tick, before any save can observe it.
  private retryTradeRequest = false;
  /** The retry is for a trader or merchant off the depot (§ The session): the new job retries no more. */
  private retryAway = false;
  /** The reader's gaps (20 § Movement step 6), kept while the connectivity labels stay the same; derived, never saved. */
  private readonly gaps = new Map<string, WayGap | null>();
  private gapsRevision = -1;
  /** What the site has and lacks, read once from the spec: the scarcity price's list. */
  private signature: SiteSignature | null = null;
  /**
   * The items with a `haul_to_depot` job and the depot each goes to, for the reader's count; derived
   * from the job board, never saved: null until read from the board (after a load).
   */
  private hauls: Map<EntityId, EntityId> | null = null;

  constructor(private readonly spec: LocalMapSpec | null = null) { super(); }

  override init(ctx: InitContext): void {
    this.rng = ctx.rng;
    this.scheduleState = initialSchedule(this.rng);
    const fortress = ctx.world.fortress;
    this.readerRef = {
      activeCaravan: () => this.active && ({
        civ: this.active.civ, state: this.active.state, depotId: this.active.depotId, tradeAsked: this.active.tradeAsked === true,
        ...(this.active.state === 'atDepot' && this.merchantsDown(ctx, this.active) ? { merchantsDown: true as const } : {}),
        // A caravan waiting at the edge counts down its wait (§ Movement step 2), one at the depot its stay.
        daysRemaining: this.daysLeft(this.active, ctx.world.calendar.tick),
        ...(this.active.state === 'atDepot' && this.raidOn(ctx) ? { held: true as const } : {}),
        ...(this.active.state === 'waiting' ? { edge: ctx.world.entities.get(this.active.partyId, C.Party)?.edge ?? this.spec?.civEdges[this.active.civ] ?? 'n' } : {}),
      }),
      schedule: () => ({ hillfolk: 'summer', wildwood: 'autumn', mountainhome: 'spring' }),
      nextDue: () => {
        const due = TRADE_CIVS.flatMap((civ) => {
          const tick = this.scheduleState[civ]?.nextArrivalTick ?? 0;
          return tick <= ctx.world.calendar.tick || this.banned(civ, fortress.reputation[civ] ?? 0, yearOf(tick)) ? [] : [{ civ, tick, edge: this.spec?.civEdges[civ] ?? 'n' as const }];
        });
        return due.sort((a, b) => a.tick - b.tick)[0] ?? null;
      },
      dueYear: (civ) => yearOf(this.scheduleState[civ]?.nextArrivalTick ?? ctx.world.calendar.tick),
      isBanned: (civ) => this.banned(civ, fortress.reputation[civ] ?? 0, yearOf(ctx.world.calendar.tick)),
      awayUntil: (civ) => !this.banned(civ, fortress.reputation[civ] ?? 0, yearOf(ctx.world.calendar.tick)) ? 0
        : (fortress.reputation[civ] ?? 0) <= CARAVAN_BAN_REP ? Infinity : (this.scheduleState[civ]?.banUntilYear ?? 0) + 1,
      reputation: (civ) => fortress.reputation[civ] ?? 0,
      reputationLog: (civ) => this.reputationEntries.filter((entry) => entry.civ === civ).map((entry) => ({ ...entry })),
      marginPercent: (civ) => this.margin(ctx, civ),
      valuation: (civ, id) => this.valuation(ctx, civ, id),
      price: (civ, id) => this.price(ctx, civ, id),
      tradeRegard: (price) => this.tradeRegard(ctx, price),
      giftRegard: (value) => giftReputation(value, this.active?.giftedThisCaravan ?? 0),
      isMeal: (id) => this.isMeal(ctx, id),
      mealsTaken: () => this.active?.mealsTaken ?? 0,
      dislikes: (civ, id) => this.dislikes(ctx, civ, id),
      refuses: (id) => this.refuses(ctx, id),
      affordable: () => this.affordable(ctx.world.calendar.tick, false),
      isScarce: (id) => this.parts(ctx, id).some((part) => this.scarcityPercent(ctx, part) !== 100),
      depotItems: () => {
        const ids: EntityId[] = [];
        for (const id of ctx.world.entities.with(C.Item)) {
          const item = ctx.world.entities.get(id, C.Item);
          if (item && (item.flags & ItemFlag.AtDepot) !== 0 && (item.flags & ItemFlag.Merchant) === 0) ids.push(id);
        }
        return ids;
      },
      // § Party: a good packed in a container is offered with it, so only the container is listed.
      // § Party, Old work: the artifact it has to sell heads the list.
      merchantItems: () => {
        const work = this.active?.oldWork?.itemId ?? 0;
        const goods = this.active?.goods.filter((id) => ((ctx.world.entities.get(id, C.Item)?.flags ?? 0) & ItemFlag.Merchant) !== 0 && !this.packed(ctx, id) && this.active?.outlaws?.includes(id) !== true) ?? [];
        return goods.includes(work) ? [work, ...goods.filter((id) => id !== work)] : goods;
      },
      requests: (civ) => (this.requestsState[civ] ?? []).map((r) => ({ ...r })),
      lastBrought: (civ) => (this.lastBroughtState[civ] ?? []).slice(),
      caravanReach: (tiles) => TRADE_CIVS.map((civ) => {
        const edge = this.spec?.civEdges[civ] ?? 'n';
        return { civ, edge, reaches: edgeReaches(ctx.world.map, ctx.readers.pathing, edge, tiles) };
      }),
      caravanGap: (civ, tiles) => {
        const revision = ctx.readers.pathing.connectivityRevision();
        if (revision !== this.gapsRevision) { this.gaps.clear(); this.gapsRevision = revision; }
        // A caravan waiting at its edge is where it stands; another civilization's is anywhere on its edge.
        const a = this.active;
        const waiting = a !== null && a.civ === civ && a.state === 'waiting' ? a.edgeTile : -1;
        const key = `${civ}:${waiting}:${tiles.join(',')}`;
        let gap = this.gaps.get(key);
        if (gap === undefined) {
          const from = waiting >= 0 ? [waiting] : edgeSurface(ctx.world.map, this.spec?.civEdges[civ] ?? 'n');
          gap = wayGap(ctx.world.map, ctx.readers.pathing, from, tiles);
          this.gaps.set(key, gap);
        }
        return gap;
      },
      depotHauls: (depotId) => {
        const jobs = ctx.readers.of<JobsReader>('11');
        if (this.hauls === null) {
          this.hauls = new Map();
          for (const job of jobs.list()) if (job.key.startsWith('depot:')) this.hauls.set(job.target.ref, job.data['depotId'] as EntityId);
        }
        let n = 0;
        for (const [item, depot] of this.hauls) {
          if (jobs.stateByKey(`depot:${item}`) === null) this.hauls.delete(item);
          else if (depot === depotId) n += 1;
        }
        return n;
      },
      sessionOpen: () => this.sessionState !== null,
      session: () => this.sessionState && structuredClone(this.sessionState),
    };
    ctx.register.jobProducer({
      id: 'trade', produce: (tick) => {
        const retry = this.retryTradeRequest;
        const away = this.retryAway;
        this.retryTradeRequest = false;
        this.retryAway = false;
        if (this.active && this.active.state !== 'atDepot') this.cancelTradeJob(tick, this.active.depotId);
        this.keepMerchant(tick);
        this.repairTradeJob(tick, retry, away);
      },
      onComplete: (job, tick) => this.completeJob(job as Job, tick),
      workCentiTicks: (job) => (job as Job).key.startsWith('trade:') ? 100 : undefined,
    });
    ctx.register.announcement('CaravanHeld', { severity: 'alert', stringKey: 'announce.caravan_held' });
    ctx.register.announcement('CaravanTurnedBack', { severity: 'alert', stringKey: 'announce.caravan_passes_shut', oneOf: { field: 'reason', values: ['passes'] } });
    ctx.register.announcement('CaravanTurnedBack', { severity: 'alert', stringKey: 'announce.caravan_turned_back' });
    ctx.register.announcement('BanditsHandedOver', { severity: 'note', stringKey: 'announce.bandits_handed_over' });
    ctx.register.announcement('CaravanArrived', { severity: 'alert', stringKey: 'announce.caravan_arrived_furs', oneOf: { field: 'furs', values: [true] } });
    ctx.register.announcement('CaravanArrived', { severity: 'alert', stringKey: 'announce.caravan_arrived' });
    ctx.register.announcement('CaravanWaiting', { severity: 'alert', stringKey: 'announce.caravan_unreachable', oneOf: { field: 'reason', values: ['unreachable'] } });
    ctx.register.announcement('CaravanWaiting', { severity: 'alert', stringKey: 'announce.caravan_depot_lost', oneOf: { field: 'reason', values: ['depot_lost'] } });
    ctx.register.announcement('CaravanWaiting', { severity: 'alert', stringKey: 'announce.caravan_shut_out', oneOf: { field: 'reason', values: ['shut_out'] } });
    ctx.register.announcement('CaravanWaiting', { severity: 'alert', stringKey: 'announce.caravan_waiting' });
    ctx.register.announcement('CaravanAtDepot', { severity: 'note', stringKey: 'announce.caravan_at_depot' });
    ctx.register.announcement('RequestMisread', { severity: 'note', stringKey: 'announce.request_misread', keyField: 'say' });
    // § Blasting oil: the caravan that arrives a wagon short.
    ctx.register.announcement('CaravanOilLost', { severity: 'note', stringKey: 'announce.oil_wagon_lost' });
    // § Old work: the artifact it has to sell; its people bring one that nobody bought once more.
    ctx.register.announcement('TraderArtifactShown', { severity: 'note', stringKey: 'announce.trader_artifact.last', oneOf: { field: 'last', values: [true] } });
    ctx.register.announcement('TraderArtifactShown', { severity: 'note', stringKey: 'announce.trader_artifact' });
    ctx.register.announcement('CaravanDeparted', { severity: 'note', stringKey: 'announce.caravan_given_up', oneOf: { field: 'reason', values: ['given_up'] } });
    ctx.register.announcement('CaravanDeparted', { severity: 'note', stringKey: 'announce.caravan_departed' });
    ctx.register.announcement('CaravanLost', { severity: 'alert', stringKey: 'announce.caravan_lost' });
    ctx.register.announcement('TradeCompleted', { severity: 'note', stringKey: 'announce.trade_completed.meals', atLeast: { field: 'meals', value: 1 } });
    ctx.register.announcement('TradeCompleted', { severity: 'note', stringKey: 'announce.trade_completed' });
    ctx.register.announcement('TradeMissed', { severity: 'alert', stringKey: 'announce.trade_missed' });
    ctx.register.announcement('CaravanLeaving', { severity: 'alert', stringKey: 'announce.caravan_leaving_waiting', oneOf: { field: 'reason', values: ['waiting'] } });
    ctx.register.announcement('CaravanLeaving', { severity: 'alert', stringKey: 'announce.caravan_leaving_asleep', oneOf: { field: 'reason', values: ['merchants_down'] } });
    ctx.register.announcement('CaravanLeaving', { severity: 'alert', stringKey: 'announce.caravan_leaving_raiders', oneOf: { field: 'reason', values: ['raiders'] } });
    ctx.register.announcement('CaravanLeaving', { severity: 'alert', stringKey: 'announce.caravan_leaving_downed', oneOf: { field: 'reason', values: ['downed'] } });
    ctx.register.announcement('CaravanLeaving', { severity: 'alert', stringKey: 'announce.caravan_leaving_stray', oneOf: { field: 'reason', values: ['stray'] } });
    ctx.register.announcement('CaravanLeaving', { severity: 'alert', stringKey: 'announce.caravan_leaving_robbed', oneOf: { field: 'reason', values: ['robbed'] } });
    ctx.register.announcement('CaravanLeaving', { severity: 'alert', stringKey: 'announce.caravan_leaving' });
    ctx.register.announcement('CaravanHitAstray', { severity: 'alert', stringKey: 'announce.caravan_hit_astray' });
    ctx.register.announcement('DepotGoodsReturned', { severity: 'note', stringKey: 'announce.depot_goods_returned' });
    ctx.register.announcement('StandingFaded', { severity: 'note', stringKey: 'announce.standing_faded' });
    ctx.register.announcement('ReputationChanged', { severity: 'note', stringKey: 'announce.reputation_changed', atMost: { field: 'delta', value: 0 } });
  }

  override reader(): TradeReader { return this.readerRef; }

  /**
   * § Movement, the road held (18 § What an old hall is worth): goblins lie on this people's road, and its caravan stops a day
   * short of the valley. It looks again each day, and after `ROAD_WAIT_DAYS` it turns back and comes next year. True while it does not come.
   */
  private roadHeld(ctx: TickContext, civ: Civ, entry: CaravanSchedule): boolean {
    const threats = ctx.readers.has('18') ? ctx.readers.of<ThreatsReader>('18') : null;
    const held = threats?.activeParties().some((id) => {
      const aim = threats.party(id)?.aim;
      return aim?.kind === 'road' && aim.people === civ;
    }) === true;
    if (!held) { delete entry.heldSince; return false; }
    const edge = this.spec?.civEdges[civ] ?? 'n';
    if (entry.heldSince === undefined) {
      entry.heldSince = ctx.tick;
      ctx.emit({ type: 'CaravanHeld', civ, edge, days: ROAD_WAIT_DAYS });
    }
    if (ctx.tick - entry.heldSince >= ROAD_WAIT_DAYS * TICKS_PER_DAY) {
      delete entry.heldSince;
      entry.nextArrivalTick = arrivalTick(civ, yearOf(ctx.tick) + 1, this.rng);
      ctx.emit({ type: 'CaravanTurnedBack', civ, edge });
    } else entry.nextArrivalTick += TICKS_PER_DAY;
    return true;
  }

  /** § Reputation effects, a road cleared: the hall has driven off those who lay in wait for a people's caravan that can still come. */
  private roadCleared(event: GameEvent, ctx: TickContext): void {
    const aim = ctx.world.entities.get(event['partyId'] as EntityId, C.Party)?.aim;
    if (aim?.kind !== 'road' || (event['outcome'] !== 'repelled' && event['outcome'] !== 'wiped')) return;
    const due = this.scheduleState[aim.people]?.nextArrivalTick ?? 0;
    if (due <= ctx.tick + ROAD_WAIT_DAYS * TICKS_PER_DAY) this.reputation(ctx, aim.people, REP_ROAD_CLEARED, 'road_cleared');
  }

  /** § Reputation effects: on `STANDING_DAY` of spring, the peoples whose standing the turn of the year lowered, in one event. */
  private tellFaded(ctx: TickContext, day: GameEvent): void {
    if (day['season'] !== 0 || day['dayOfSeason'] !== STANDING_DAY) return;
    const since = ctx.tick - STANDING_DAY * TICKS_PER_DAY;
    const civs = TRADE_CIVS.filter((civ) => this.reputationEntries.some((e) => e.civ === civ && e.tick > since && e.reason === 'yearly_drift' && e.delta < 0));
    if (civs.length > 0) ctx.emit({ type: 'StandingFaded', civs });
  }

  private banned(civ: Civ, reputation: number, year: number): boolean {
    return reputation <= CARAVAN_BAN_REP || year <= (this.scheduleState[civ]?.banUntilYear ?? 0);
  }

  private reputation(ctx: TickContext, civ: Civ, delta: number, reason: string, barrow?: number): void {
    const old = ctx.world.fortress.reputation[civ] ?? 0;
    const next = Math.max(REPUTATION_MIN, Math.min(REPUTATION_MAX, old + delta));
    ctx.world.fortress.reputation[civ] = next;
    if (next !== old) {
      this.reputationEntries.push({ tick: ctx.tick, civ, delta: next - old, reason, ...(barrow === undefined ? {} : { barrow }) });
      ctx.emit({ type: 'ReputationChanged', civ, delta: next - old, reason });
    }
  }

  /** The items inside an item container (a barrel's drink, a bag's seed); none for any other item. */
  private contents(ctx: InitContext, id: EntityId): readonly EntityId[] {
    return ctx.world.entities.get(id, C.Container)?.contents ?? [];
  }

  /** An item and what it holds (an item container never goes inside another, 13), as one good is traded. */
  private parts(ctx: InitContext, id: EntityId): EntityId[] {
    return [id, ...this.contents(ctx, id)];
  }

  /** § Party: a good packed in another item (a barrel's drink), which moves and is traded with it. */
  private packed(ctx: InitContext, id: EntityId): boolean {
    const holder = ctx.world.entities.get(id, C.Item)?.containerId ?? 0;
    return holder !== 0 && ctx.world.entities.has(holder, C.Item);
  }

  /** § Valuation: an item's valuation, with what it holds (a barrel of ale is the barrel's and the ale's, each by its own preference). */
  private valuation(ctx: InitContext, civ: Civ, id: EntityId): number {
    return this.parts(ctx, id).reduce((sum, part) => sum + this.ownValuation(ctx, civ, part), 0);
  }

  /** § Meals: a cooked meal of any kind. */
  private isMeal(ctx: InitContext, id: EntityId): boolean {
    const items = ctx.readers.of<ItemsReader>('13');
    const item = items.get(id);
    return item !== undefined && items.categoryOf(item.type).startsWith(MEAL_CATEGORY);
  }

  private ownValuation(ctx: InitContext, civ: Civ, id: EntityId): number {
    const items = ctx.readers.of<ItemsReader>('13');
    const item = items.get(id);
    if (!item) return 0;
    // § Old work: a named thing is worth to every people what it is worth.
    if (item.art !== undefined) return items.value(id);
    // A drink is judged by its material's group (`caravan-goods.md` § Preferences: `drink/spirits`).
    const category = items.categoryOf(item.type) === 'drink' ? items.itemCategory(id) : items.categoryOf(item.type);
    const material = ctx.registry.table<{ id: string; class: string }>('materials').byIndex(item.material);
    const occupant = ctx.world.entities.get(item.occupantId ?? 0, C.Creature);
    const species = occupant ? ctx.registry.table<{ id: string; value: number }>('creatures').byIndex(occupant.species) : undefined;
    const percent = civ === 'mountainhome' && species?.id.startsWith('cave_') ? EXOTIC_CAGED_PREFERENCE
      : preferencePercent(ctx.registry, civ, category, material?.id ?? '', tradeClass(ctx.registry, civ, item.type, material?.class ?? ''), occupant !== undefined);
    const speciesValue = beastValue(species?.value ?? 0, ctx.world.entities.get(item.occupantId ?? 0, C.Tame), ctx.readers.calendar.tick);
    return (items.value(id) + speciesValue) * percent / 100;
  }

  /**
   * 20 § The scarcity price: `SCARCITY_MARKUP` for a merchant good whose material the site lacks,
   * 100 for every other item (the fortress's own goods are valued as before) and for old work.
   */
  private scarcityPercent(ctx: InitContext, id: EntityId): number {
    if (this.spec === null) return 100;
    const item = ctx.world.entities.get(id, C.Item);
    if (item === undefined || item.art !== undefined || (item.flags & ItemFlag.Merchant) === 0) return 100;
    this.signature ??= siteSignature(this.spec, ctx.registry);
    return lacksMaterial(this.signature, ctx.registry, item.material) ? SCARCITY_MARKUP : 100;
  }

  private price(ctx: InitContext, civ: Civ, id: EntityId): number {
    return this.parts(ctx, id).reduce((sum, part) => sum + merchantPrice(this.ownValuation(ctx, civ, part)) * this.scarcityPercent(ctx, part) / 100, 0);
  }

  /** § Reputation effects: what the caravan's goods cost now, old work apart: one costly piece must not make every other trade small. */
  private priceOnOffer(ctx: InitContext, a: ActiveCaravan): number {
    return a.goods.reduce((sum, id) => id === a.oldWork?.itemId || a.outlaws?.includes(id) === true || this.packed(ctx, id) || ((ctx.world.entities.get(id, C.Item)?.flags ?? 0) & ItemFlag.Merchant) === 0
      ? sum : sum + this.price(ctx, a.civ, id), 0);
  }

  /** § Reputation effects: what a trade taking goods of that price would add now: the visit's trades count together. */
  private tradeRegard(ctx: InitContext, taking: number): number {
    const a = this.active;
    if (a === null) return 0;
    const brought = a.broughtPrice ?? a.boughtValue + this.priceOnOffer(ctx, a);
    return Math.max(0, tradeReputation(a.boughtValue + taking, brought) - (a.tradeRegard ?? 0));
  }

  private margin(ctx: InitContext, civ: Civ): number {
    const trader = this.sessionState?.traderId ?? 0;
    const skill = trader ? ctx.readers.of<DwarvesReader>('10').skill(trader, 'trading') : 0;
    return marginPercent(skill, ctx.world.fortress.reputation[civ] ?? 0);
  }

  /**
   * The Broker the trade job is for: alive, with `trading` enabled and not a soldier on duty (a soldier
   * on duty works no job, 10 § Behavior selection step 5); else 0, and any trading dwarf takes it.
   */
  private broker(ctx: InitContext): EntityId {
    const id = ctx.readers.of<DwarvesReader>('10').holder('broker');
    if (!ctx.world.entities.alive(id) || !ctx.readers.of<JobsReader>('11').laborEnabled(id, 'trading')) return 0;
    return ctx.readers.has('16') && ctx.readers.of<CombatReader>('16').onDuty(id) ? 0 : id;
  }

  /** § The session: a good the people take offence at when offered: wood (and a wand) to the Wildwood. */
  private dislikes(ctx: InitContext, civ: Civ, id: EntityId): boolean {
    if (civ !== 'wildwood') return false;
    const item = ctx.readers.of<ItemsReader>('13').get(id);
    if (item === undefined) return false;
    const cls = ctx.registry.table<{ id: string; class: string }>('materials').byIndex(item.material)?.class ?? '';
    return tradeClass(ctx.registry, civ, item.type, cls) === 'wood';
  }

  /** § Old work: a good no merchant takes, as goods or as a gift: an artifact with a `no_trade` effect. */
  private refuses(ctx: InitContext, id: EntityId): boolean {
    return this.parts(ctx, id).some((part) => (ctx.world.services.items?.effect?.(part, 'no_trade') ?? 0) > 0);
  }

  private cancelTradeJob(ctx: TickContext, depotId: EntityId): void {
    const job = ctx.readers.of<JobsReader>('11').byKey(`trade:${depotId}`);
    if (job) ctx.jobs.cancel(job.id, 'target_invalid');
  }

  private repairTradeJob(ctx: TickContext, create = false, retried = false): void {
    const a = this.active;
    if (!a || a.state !== 'atDepot' || this.sessionState) return;
    const jobs = ctx.readers.of<JobsReader>('11');
    const old = jobs.byKey(`trade:${a.depotId}`);
    if (!old && !create && a.tradeAsked !== true) return;
    // § The session: with no merchant awake the request is remembered, and its job made when one wakes.
    if (this.merchantsDown(ctx, a)) {
      a.tradeAsked = true;
      if (old) ctx.jobs.cancel(old.id, 'target_invalid');
      return;
    }
    delete a.tradeAsked;
    const building = ctx.readers.of<BuildingsReader>('14').get(a.depotId);
    const workTile = building ? building.footprint[0] ?? building.origin : -1;
    const broker = this.broker(ctx);
    // § The session: a Broker asleep, or at a need far from the depot, leaves the trade to another trading dwarf.
    const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : null;
    const brokerAway = broker !== 0 && workTile >= 0 && this.away(ctx, broker, workTile) &&
      jobs.workersWithLabor('trading').some((id) => id !== broker && combat?.onDuty(id) !== true);
    const assignedWorker = brokerAway ? 0 : broker;
    const workerGone = old !== undefined && old.workerId !== 0 &&
      (!ctx.world.entities.alive(old.workerId) || !jobs.laborEnabled(old.workerId, 'trading'));
    // A trading dwarf who took the job in place of an away Broker keeps it.
    if (old && old.workerId !== 0 && old.data['brokerAway'] === true && !workerGone) return;
    const invalidWorker = workerGone || (old !== undefined && old.workerId !== 0 && assignedWorker !== 0 && old.workerId !== assignedWorker);
    if (old && old.data['assignedWorker'] === assignedWorker && !invalidWorker) return;
    if (old) ctx.jobs.cancel(old.id, 'target_invalid');
    if (!building) return;
    // § The session: above the depot's hauls, and it calls its dwarf off other work (11 § Assignment).
    ctx.jobs.create(`trade:${a.depotId}`, {
      type: 'trade', priority: old ? old.priority : TRADE_JOB_PRIORITY,
      target: { kind: 'building', ref: a.depotId }, workTile,
      data: { depotId: a.depotId, assignedWorker, summon: true, ...(brokerAway ? { brokerAway: true } : {}), ...(retried ? { retried: true } : {}) },
    });
  }

  /** § The session: the caravan has living merchants, and every one of them lies unconscious. */
  private merchantsDown(ctx: InitContext, a: ActiveCaravan): boolean {
    const living = a.merchants.filter((id) => ctx.world.entities.alive(id));
    return living.length > 0 && living.every((id) => this.down(ctx, id));
  }

  /** § The session: the merchant who trades, awake and inside the depot, the one at its middle first; 0 for none. */
  private merchantAt(ctx: InitContext, a: ActiveCaravan): EntityId {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const footprint = buildings.get(a.depotId)?.footprint ?? [];
    const awake = a.merchants.filter((id) => {
      const at = ctx.world.entities.get(id, C.Position);
      return ctx.world.entities.alive(id) && !this.down(ctx, id) && at !== undefined && footprint.includes(ctx.world.map.index(at.x, at.y, at.z));
    });
    return awake.find((id) => a.destinations[id] === buildings.holderTile(a.depotId)) ?? awake[0] ?? 0;
  }

  /** § The session: a merchant knocked out with the session open leaves it to another, or, with none awake, it closes and is asked for again. */
  private keepMerchant(ctx: TickContext): void {
    const a = this.active;
    const session = this.sessionState;
    if (!a || !session || a.state !== 'atDepot') return;
    // The dwarf who trades has died, or gone raiding: another is sent.
    if (!ctx.world.entities.alive(session.traderId) || ctx.world.entities.has(session.traderId, C.Away)) {
      this.sessionState = null;
      a.tradeAsked = true;
      return;
    }
    if (!this.down(ctx, session.merchantId)) return;
    const other = this.merchantAt(ctx, a);
    if (other !== 0) session.merchantId = other;
    else if (this.merchantsDown(ctx, a)) {
      this.sessionState = null;
      a.tradeAsked = true;
    }
  }

  /**
   * § The session: the Broker is away from the trade when asleep, or at a need (eating, drinking,
   * a break) more than `TRADER_AWAY_TICKS` of walking from the depot.
   */
  private away(ctx: InitContext, id: EntityId, workTile: TileIndex): boolean {
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    const behavior = dwarves.behavior(id);
    if (behavior !== 'need' && behavior !== 'social') return false;
    if (dwarves.activityText(id) === 'sleep') return true;
    const pos = ctx.world.entities.get(id, C.Position);
    const speed = ctx.world.entities.get(id, C.Motion)?.speed ?? 0;
    if (pos === undefined || speed <= 0) return false;
    const map = ctx.world.map;
    const tiles = Math.max(Math.abs(pos.x - map.xOf(workTile)), Math.abs(pos.y - map.yOf(workTile))) + Math.abs(pos.z - map.zOf(workTile));
    return tiles * STEP_COST / speed > TRADER_AWAY_TICKS;
  }

  /**
   * The job's worker may trade: alive, with the labor, and the dwarf the job is for (the eligible
   * Broker, or any trading dwarf when there is none or the job was issued while the Broker was away).
   */
  private eligibleTrader(ctx: InitContext, job: Job): boolean {
    if (!ctx.world.entities.alive(job.workerId) || !ctx.readers.of<JobsReader>('11').laborEnabled(job.workerId, 'trading')) return false;
    if (job.data['brokerAway'] === true) return true;
    const broker = this.broker(ctx);
    return broker === 0 || broker === job.workerId;
  }

  private completeJob(job: Job, ctx: TickContext): void {
    const a = this.active;
    if (job.key.startsWith('depot:')) {
      const depotId = job.data['depotId'] as EntityId;
      if (!ctx.readers.of<BuildingsReader>('14').depots().includes(depotId)) return;
      const id = job.target.ref;
      if (ctx.world.entities.alive(id)) layInDepot(ctx, id, depotId);
      return;
    }
    if (!a || a.state !== 'atDepot' || a.depotId !== job.data['depotId']) return;
    if (!job.key.startsWith('trade:') || this.sessionState !== null) return;
    // A worker who cannot trade is replaced by the dwarf the job is for.
    if (!this.eligibleTrader(ctx, job)) {
      this.retryTradeRequest = true;
      return;
    }
    const buildings = ctx.readers.of<BuildingsReader>('14');
    // § The session: nobody trades with a sleeper; the trader is sent again when one wakes.
    if (this.merchantsDown(ctx, a)) {
      a.tradeAsked = true;
      return;
    }
    const merchantId = this.merchantAt(ctx, a);
    const building = buildings.get(a.depotId);
    const trader = ctx.world.entities.get(job.workerId, C.Position);
    const inside = (pos: { x: number; y: number; z: number } | undefined): boolean =>
      pos !== undefined && building !== undefined && building.footprint.includes(ctx.world.map.index(pos.x, pos.y, pos.z));
    if (!merchantId || !inside(trader)) {
      // § The session: a trader or merchant off the depot has the job re-queued once.
      if (job.data['retried'] !== true) {
        this.retryTradeRequest = true;
        this.retryAway = true;
      }
      return;
    }
    this.sessionState = { depotId: a.depotId, traderId: job.workerId, merchantId, give: [], take: [], woodOffered: [], woodWarning: false };
  }

  private lines(raw: unknown): OfferLine[] | null {
    if (!Array.isArray(raw)) return null;
    const result: OfferLine[] = [];
    const seen = new Set<number>();
    for (const entry of raw) {
      const itemId = typeof entry === 'number' ? entry : entry?.itemId;
      const count = typeof entry === 'number' ? 0 : entry?.count;
      if (!Number.isInteger(itemId) || itemId <= 0 || seen.has(itemId) || (count !== undefined && (!Number.isInteger(count) || count < 0))) return null;
      seen.add(itemId);
      result.push({ itemId, count: count ?? 0 });
    }
    return result;
  }

  private offer(cmd: Command, ctx: TickContext): CommandResult {
    const a = this.active;
    const session = this.sessionState;
    if (!a || !session || a.state !== 'atDepot') return reject('no_session');
    const give = this.lines(cmd['give']);
    const take = this.lines(cmd['take']);
    if (!give || !take || give.length === 0) return reject('precondition_failed');
    const items = ctx.readers.of<ItemsReader>('13');
    const value = (line: OfferLine, merchant: boolean): number => {
      const item = items.get(line.itemId);
      if (!item || item.containerId !== a.depotId || (item.flags & ItemFlag.Merchant) !== (merchant ? ItemFlag.Merchant : 0)) return -1;
      if (!merchant && (item.flags & ItemFlag.AtDepot) === 0) return -1;
      if ((item.flags & (ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned)) !== 0) return -1;
      // § Reputation effects: the outlaws they take home are not for sale.
      if (merchant && a.outlaws?.includes(line.itemId) === true) return -1;
      const count = line.count || item.count;
      if (count > item.count) return -1;
      return this.parts(ctx, line.itemId).reduce((sum, part) => sum +
        this.ownValuation(ctx, a.civ, part) * count / item.count * (merchant ? this.scarcityPercent(ctx, part) / 100 : 1), 0);
    };
    const g = give.map((line) => value(line, false));
    const t = take.map((line) => value(line, true));
    if ([...g, ...t].some((n) => n < 0)) return reject('not_at_depot');
    if (give.some((line) => this.refuses(ctx, line.itemId))) return reject('ill_omened');
    // § Meals: the caravan tires of them past the first `MEALS_FULL_PRICE`.
    const meals = give.flatMap((line, k) => {
      const count = line.count || (items.get(line.itemId)?.count ?? 0);
      return count > 0 && this.isMeal(ctx, line.itemId) ? [{ unit: (g[k] ?? 0) / count, count }] : [];
    });
    const mealCount = meals.reduce((sum, m) => sum + m.count, 0);
    const tired = mealsTired(meals, a.mealsTaken ?? 0);
    const givenValue = g.reduce((sum, n) => sum + n, 0) - tired;
    const receivedValue = t.reduce((sum, n) => sum + merchantPrice(n), 0);
    const required = requiredValue(receivedValue, this.margin(ctx, a.civ));
    session.give = give;
    session.take = take;
    if (a.civ === 'wildwood') {
      // § The session: each disliked good costs once a session, and one offer at most `REP_DISLIKED_OFFER_STACKS` of them.
      let charged = 0;
      for (const line of give) {
        if (this.dislikes(ctx, a.civ, line.itemId) && !session.woodOffered.includes(line.itemId)) {
          session.woodOffered.push(line.itemId);
          session.woodWarning = true;
          if (charged < REP_DISLIKED_OFFER_STACKS) this.reputation(ctx, a.civ, REP_DISLIKED_GOOD, 'wood_offered');
          charged += 1;
        }
      }
    }
    // 20 § Trading: a merchant who sees star steel asks where it came from, once a session.
    if (session.starSteelAsked !== true && give.some((line) => ctx.registry.table('materials').byIndex(items.get(line.itemId)?.material ?? -1)?.id === STAR_STEEL)) {
      session.starSteelAsked = true;
    }
    if (take.length > 0 && givenValue < required) {
      ctx.emit({ type: 'TradeRefused', civ: a.civ, shortfall: Math.ceil(required - givenValue) });
      return OK;
    }
    const transfer = (line: OfferLine, toMerchant: boolean): void => {
      const item = items.get(line.itemId);
      if (!item) return;
      const count = line.count || item.count;
      const id = count < item.count ? ctx.world.services.items?.split(line.itemId, count) ?? 0 : line.itemId;
      if (!id) return;
      ctx.world.services.items?.setFlag(id, ItemFlag.Merchant, toMerchant);
      if (toMerchant) ctx.world.services.items?.setFlag(id, ItemFlag.AtDepot, false);
      if (toMerchant && !a.goods.includes(id)) a.goods.push(id);
      // § Party: what the container holds changes owner with it.
      for (const inner of this.contents(ctx, id)) {
        ctx.world.services.items?.setFlag(inner, ItemFlag.Merchant, toMerchant);
        if (toMerchant && !a.goods.includes(inner)) a.goods.push(inner);
      }
      // § Old work: an artifact, one in a bin too, leaves the hall's list, or comes into it.
      for (const part of this.parts(ctx, id)) {
        if (toMerchant) ctx.world.services.items?.loseArtifact?.(part, take.length === 0 ? 'gifted' : 'sold', a.civ);
        else ctx.world.services.items?.gainArtifact?.(part, 'bought');
      }
      if (!toMerchant && a.oldWork?.itemId === id) delete a.oldWork;
      const beast = items.get(id)?.occupantId ?? 0;
      const occupant = ctx.world.entities.get(beast, C.Creature);
      if (occupant) ctx.world.entities.add(beast, C.Creature, { ...occupant, faction: toMerchant ? `trader:${a.civ}` : this.ownFaction(ctx, beast) });
      // 08 § Cages, Sold: its marks are the old owner's.
      const tame = ctx.world.entities.get(beast, C.Tame);
      if (tame !== undefined && (tame.forSale !== undefined || tame.slaughter || tame.pastureId !== 0)) ctx.world.entities.add(beast, C.Tame, { ...unmarkSale(tame), slaughter: false, pastureId: 0 });
      // § Moving goods to the depot (T-1792): what the hall takes is its ordinary stock from then on, hauled and used at once.
      if (!toMerchant) this.takeBack(ctx, id, a.depotId);
    };
    // § Reputation effects: reckoned before the goods change hands, against what the caravan brought.
    const regard = this.tradeRegard(ctx, receivedValue);
    for (const line of give) transfer(line, true);
    for (const line of take) transfer(line, false);
    if (mealCount > 0) a.mealsTaken = (a.mealsTaken ?? 0) + mealCount;
    if (take.length === 0) {
      const delta = giftReputation(givenValue, a.giftedThisCaravan ?? 0);
      a.giftedThisCaravan = (a.giftedThisCaravan ?? 0) + delta;
      this.reputation(ctx, a.civ, delta, 'gift');
      ctx.emit({ type: 'GiftGiven', civ: a.civ, value: givenValue });
    } else {
      a.boughtValue += receivedValue;
      a.soldValue += givenValue;
      this.recentTrades.push({ tick: ctx.tick, given: givenValue });
      const averageValue = (givenValue + receivedValue) / 2;
      a.tradeRegard = (a.tradeRegard ?? 0) + regard;
      this.reputation(ctx, a.civ, regard, 'trade');
      grantXp(ctx.world.entities, ctx.registry, session.traderId, 'trading', TRADE_XP * (1 + averageValue / TRADE_XP_VALUE), (event) => ctx.emit(event));
      ctx.emit({ type: 'TradeCompleted', civ: a.civ, givenValue, receivedValue, ...(tired > 0 ? { meals: mealCount } : {}) });
    }
    session.give = [];
    session.take = [];
    return OK;
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    const a = this.active;
    if (cmd.type === 'SetRequests') {
      const civ = cmd['civ']; const entries = cmd['entries'];
      if (!TRADE_CIVS.includes(civ as Civ) || !Array.isArray(entries) || entries.length > REQUEST_MAX || entries.some((r) => !r || typeof r.itemType !== 'string' || (!ctx.registry.table('items').has(r.itemType) && !ctx.registry.table('creatures').has(r.itemType)) || (r.material !== undefined && (typeof r.material !== 'string' || !ctx.registry.table('materials').has(r.material))) || ![1, 2, 3].includes(r.priority))) return reject('bad_setting');
      // 20 § Never sold: a request for one is refused; one that stands from better days (deepsilver) stays, and does not hold up the rest.
      const stands = (r: TradeRequest): boolean => this.requestsState[civ as Civ]?.some((was) => was.itemType === r.itemType && was.material === r.material) === true;
      if (entries.some((r) => neverSold(r.itemType, r.material, ctx.world.fortress.reputation[civ as Civ] ?? 0) && !stands(r))) return reject('not_traded');
      this.requestsState[civ as Civ] = entries.map((r) => ({ itemType: r.itemType, ...(r.material ? { material: r.material } : {}), priority: r.priority }));
      return OK;
    }
    if (cmd.type === 'TradeCancel') {
      // § The session: done trading for this visit.
      // A trade asked for before the caravan reached the depot is forgotten (`[t]` again, or Esc on the depot).
      if (!this.sessionState && a?.tradeAsked === true) { delete a.tradeAsked; return OK; }
      if (!this.sessionState) return reject('no_session');
      this.sessionState = null;
      return OK;
    }
    if (cmd.type === 'TradeOffer') return this.offer(cmd, ctx);
    if (cmd.type === 'TradeOpen') {
      // § The session: a trade asked for while the caravan walks to its depot is remembered, and its
      // job is made when the caravan reaches it.
      if (a && (a.state === 'toDepot' || a.state === 'unload') && cmd['depotId'] === a.depotId && ctx.readers.of<BuildingsReader>('14').get(a.depotId)) {
        a.tradeAsked = true;
        return OK;
      }
      if (a?.state === 'stranded') return reject('no_depot');
      if (!a || a.state !== 'atDepot') return reject('no_caravan');
      if (cmd['depotId'] !== a.depotId) return reject('no_depot');
      if (this.sessionState) return OK;
      if (!ctx.readers.of<BuildingsReader>('14').get(a.depotId)) return reject('no_depot');
      this.repairTradeJob(ctx, true);
      return OK;
    }
    if (cmd.type === 'MoveToDepot' || cmd.type === 'RemoveFromDepot') {
      const depotId = typeof cmd['depotId'] === 'number' ? cmd['depotId'] : ctx.readers.of<BuildingsReader>('14').depots()[0];
      if (!depotId || !ctx.readers.of<BuildingsReader>('14').depots().includes(depotId)) return reject('no_depot');
      const ids = cmd['itemIds'];
      if (!Array.isArray(ids) || ids.some((id) => !Number.isInteger(id))) return reject('precondition_failed');
      const items = ctx.readers.of<ItemsReader>('13');
      for (const id of ids) {
        const item = items.get(id);
        // What is forbidden at the depot can still be taken back from it.
        const barred = ItemFlag.Merchant | ItemFlag.Owned | ItemFlag.Installed | (cmd.type === 'MoveToDepot' ? ItemFlag.Forbidden : 0);
        if (!item || (item.flags & barred) !== 0) return reject('not_found');
        if (cmd.type === 'RemoveFromDepot' && ((item.flags & ItemFlag.AtDepot) === 0 || item.containerId !== depotId)) return reject('not_at_depot');
        if (cmd.type === 'MoveToDepot' && (item.flags & ItemFlag.AtDepot) !== 0) return reject('precondition_failed');
      }
      for (const id of ids) {
        if (cmd.type === 'RemoveFromDepot') this.takeBack(ctx, id, depotId);
        else {
          ctx.jobs.create(`depot:${id}`, { type: 'haul_to_depot', priority: DEPOT_HAUL_PRIORITY, target: { kind: 'entity', ref: id }, workTile: ctx.readers.of<BuildingsReader>('14').holderTile(depotId), inputs: [{ filter: { itemId: id }, count: 1, wholeItem: true }], data: { depotId } });
          this.hauls?.set(id, depotId);
        }
      }
      return OK;
    }
    return reject('not_found');
  }

  /** `RemoveFromDepot` of one item, and a thing bought: ordinary stock, dropped at the depot where hauling takes it. */
  private takeBack(ctx: TickContext, id: EntityId, depotId: EntityId): void {
    ctx.world.services.items?.setFlag(id, ItemFlag.AtDepot, false);
    ctx.world.services.items?.dropAt(id, ctx.readers.of<BuildingsReader>('14').holderTile(depotId));
  }

  /**
   * § Moving goods to the depot: a caravan's departure ends the depots' errands. The hauls still
   * waiting are cancelled, and every fortress good at a depot goes back to ordinary stock as
   * `RemoveFromDepot` would take it, with one `DepotGoodsReturned` for each depot that had any.
   */
  private returnDepotGoods(ctx: TickContext): void {
    const jobs = ctx.readers.of<JobsReader>('11');
    for (const job of jobs.list()) if (job.key.startsWith('depot:')) ctx.jobs.cancel(job.id, 'target_invalid');
    const depots = ctx.readers.of<BuildingsReader>('14').depots();
    const returned = new Map<EntityId, EntityId[]>();
    for (const id of ctx.world.entities.with(C.Item)) {
      const item = ctx.world.entities.get(id, C.Item);
      if (!item || (item.flags & (ItemFlag.AtDepot | ItemFlag.Merchant)) !== ItemFlag.AtDepot) continue;
      const depotId = item.containerId ?? 0;
      if (!depots.includes(depotId)) continue;
      const list = returned.get(depotId) ?? [];
      list.push(id);
      returned.set(depotId, list);
    }
    for (const depotId of depots) {
      const ids = returned.get(depotId);
      if (ids === undefined) continue;
      for (const id of ids) this.takeBack(ctx, id, depotId);
      ctx.emit({ type: 'DepotGoodsReturned', depotId, count: ids.length });
    }
  }

  /** § Moving goods to the depot: the fortress's goods of a depot that is gone lie where it stood, ordinary stock again. */
  private freeLooseGoods(ctx: TickContext): void {
    const items = ctx.readers.of<ItemsReader>('13');
    for (const id of ctx.world.entities.with(C.Item)) {
      const item = ctx.world.entities.get(id, C.Item);
      if (item === undefined || (item.flags & (ItemFlag.AtDepot | ItemFlag.Merchant)) !== ItemFlag.AtDepot || ctx.world.entities.has(item.containerId ?? 0, C.Building)) continue;
      ctx.world.services.items?.setFlag(id, ItemFlag.AtDepot, false);
      // Laid down anew where it lies, so that hauling looks at it.
      if (item.containerId === 0 && item.carriedBy === 0 && items.tileOf(id) >= 0) ctx.world.services.items?.dropAt(id, items.tileOf(id));
    }
  }

  private depot(ctx: TickContext, edgeTile: TileIndex): EntityId {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    for (const id of buildings.depots()) {
      const building = buildings.get(id);
      if (!building) continue;
      for (const tile of building.footprint) {
        if (ctx.readers.pathing.reachable(edgeTile, tile, 'walker')) return id;
      }
    }
    return 0;
  }

  /** The tiles around a depot's footprint a walker can stand on and reach from `from`, in footprint order. */
  private ring(ctx: TickContext, footprint: readonly TileIndex[], from: TileIndex): TileIndex[] {
    const map = ctx.world.map;
    const around: TileIndex[] = [];
    for (const tile of footprint) {
      const x = map.xOf(tile);
      const y = map.yOf(tile);
      const z = map.zOf(tile);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
        const nx = x + dx; const ny = y + dy;
        if (!map.inBounds(nx, ny, z)) continue;
        const neighbor = map.index(nx, ny, z);
        if (!footprint.includes(neighbor) && !around.includes(neighbor) && ctx.readers.pathing.passable(neighbor, 'walker') && ctx.readers.pathing.reachable(from, neighbor, 'walker')) around.push(neighbor);
      }
    }
    return around;
  }

  /**
   * 20 § Movement step 3 (T-542): a member whose walk to its place at the depot comes back
   * unreachable, and whose place can no longer be stood on or walked to (a sapling grown into a
   * tree on the ring, a wall built there), takes another: the nearest place of its kind (inside the
   * depot for a merchant, around it for the others) that it can walk to, one no other member is
   * bound for first; else the nearest place of the other kind; else where it stands. The walk waits
   * for every member, so a mule bound for a tile that grew a tree held the caravan for good.
   */
  private redestine(ctx: TickContext, a: ActiveCaravan, id: EntityId): void {
    const at = ctx.world.services.movement?.tileOf(id) ?? -1;
    const building = ctx.readers.of<BuildingsReader>('14').get(a.depotId);
    if (at < 0 || !building) return;
    const pathing = ctx.readers.pathing;
    const current = a.destinations[id];
    if (current !== undefined && pathing.passable(current, 'walker') && pathing.reachable(at, current, 'walker')) return;
    const map = ctx.world.map;
    const distance = (t: TileIndex): number => Math.abs(map.xOf(t) - map.xOf(at)) + Math.abs(map.yOf(t) - map.yOf(at)) + Math.abs(map.zOf(t) - map.zOf(at));
    const taken = new Set<TileIndex>();
    for (const [member, tile] of Object.entries(a.destinations)) if (Number(member) !== id) taken.add(tile);
    const nearest = (tiles: readonly TileIndex[]): TileIndex | undefined => [...tiles].sort((p, q) =>
      Number(taken.has(p)) - Number(taken.has(q)) || distance(p) - distance(q) || p - q)[0];
    const inside = building.footprint.filter((t) => pathing.passable(t, 'walker') && pathing.reachable(at, t, 'walker'));
    const around = this.ring(ctx, building.footprint, at);
    const [own, other] = a.merchants.includes(id) ? [inside, around] : [around, inside];
    a.destinations[id] = nearest(own) ?? nearest(other) ?? at;
  }

  /** § Movement step 3, *Shut out*: no living merchant can walk to a place in the depot or beside it (a gate locked while they were on the road). */
  private shutOut(ctx: TickContext, a: ActiveCaravan): boolean {
    const footprint = ctx.readers.of<BuildingsReader>('14').get(a.depotId)?.footprint ?? [];
    const { pathing } = ctx.readers;
    const at = a.merchants.filter((id) => ctx.world.entities.alive(id)).map((id) => ctx.world.services.movement?.tileOf(id) ?? -1).filter((t) => t >= 0);
    return at.length > 0 && at.every((from) => !footprint.some((t) => pathing.passable(t, 'walker') && pathing.reachable(from, t, 'walker')) && this.ring(ctx, footprint, from).length === 0);
  }

  /** § Movement step 3: the caravan sets out from `from` for a depot, each member for its own place there. */
  private setOut(ctx: TickContext, a: ActiveCaravan, depotId: EntityId, from: TileIndex): void {
    a.depotId = depotId;
    a.state = 'toDepot';
    a.stateSince = ctx.tick;
    const building = ctx.readers.of<BuildingsReader>('14').get(depotId);
    if (building) {
      const footprint = building.footprint;
      const inside = footprint[Math.floor(footprint.length / 2)] ?? building.origin;
      const around = this.ring(ctx, footprint, from);
      a.destinations = {};
      for (let i = 0; i < a.merchants.length; i += 1) a.destinations[a.merchants[i] as EntityId] = footprint[i % footprint.length] ?? inside;
      for (let i = 0; i < a.guards.length; i += 1) a.destinations[a.guards[i] as EntityId] = around[i % around.length] ?? inside;
      for (let i = 0; i < a.animals.length; i += 1) a.destinations[a.animals[i] as EntityId] = around[(i + a.guards.length) % around.length] ?? inside;
    }
    const party = ctx.world.entities.get(a.partyId, C.Party);
    if (party) party.state = 'toDepot';
  }

  private depotStands(ctx: TickContext, a: ActiveCaravan): boolean {
    return ctx.readers.of<BuildingsReader>('14').depots().includes(a.depotId);
  }

  /**
   * § Movement step 4, a depot lost (T-1577), and step 3, shut out of one: the caravan takes its goods up again and
   * goes to the next depot it can reach from where it stands; with none it waits there for one, on the clock of its
   * stay, and says so once.
   */
  private loseDepot(ctx: TickContext, a: ActiveCaravan, reason: 'depot_lost' | 'shut_out' = 'depot_lost'): void {
    this.cancelTradeJob(ctx, a.depotId);
    this.sessionState = null;
    const carrier = a.animals.find((id) => ctx.world.entities.alive(id)) ?? 0;
    for (const id of carrier === 0 ? [] : a.goods) {
      const it = ctx.world.entities.get(id, C.Item);
      if (it !== undefined && (it.flags & ItemFlag.Merchant) !== 0 && (it.containerId ?? 0) === 0 && it.carriedBy === 0) ctx.world.services.items?.putIn(id, carrier);
    }
    a.state = 'stranded';
    const party = ctx.world.entities.get(a.partyId, C.Party);
    if (party) party.state = 'waiting';
    if (!this.nextDepot(ctx, a)) ctx.emit({ type: 'CaravanWaiting', civ: a.civ, partyId: a.partyId, reason, edge: party?.edge ?? 'n', days: this.daysLeft(a, ctx.tick), ...(reason === 'shut_out' ? { depotId: a.depotId } : {}) });
  }

  /** A stranded caravan sets out for the first depot it can reach from where it stands; false with none. */
  private nextDepot(ctx: TickContext, a: ActiveCaravan): boolean {
    const member = [...a.merchants, ...a.guards, ...a.animals].find((id) => ctx.world.entities.alive(id)) ?? 0;
    const from = ctx.world.services.movement?.tileOf(member) ?? -1;
    const depotId = from < 0 ? 0 : this.depot(ctx, from);
    if (depotId === 0) return false;
    a.stayed = ctx.tick - a.stateSince;
    this.setOut(ctx, a, depotId, from);
    return true;
  }

  private daysLeft(a: ActiveCaravan, tick: number): number {
    return Math.max(0, Math.ceil((a.stateSince + (a.state === 'waiting' ? DEPOT_WAIT_DAYS : CARAVAN_STAY_DAYS) * TICKS_PER_DAY - tick) / TICKS_PER_DAY));
  }

  /**
   * § Movement step 5, raiders at the depot (T-1582): the raiders of a band sent to wreck it (18 § Wrecking) that
   * have come up to it. The guards go for the nearest; a caravan with no guard left packs up and leaves.
   */
  private defendDepot(ctx: TickContext, a: ActiveCaravan): void {
    const { entities, map, services } = ctx.world;
    const footprint = ctx.readers.of<BuildingsReader>('14').get(a.depotId)?.footprint ?? [];
    const threats = ctx.readers.has('18') ? ctx.readers.of<ThreatsReader>('18') : null;
    if (threats === null || footprint.length === 0) return;
    const at = (id: EntityId): TileIndex => services.movement?.tileOf(id) ?? -1;
    const up = (id: EntityId): boolean => entities.alive(id) && entities.get(id, C.Body)?.conscious !== false && (entities.get(id, C.Creature)?.cagedIn ?? 0) === 0 && at(id) >= 0;
    const apart = (p: TileIndex, q: TileIndex): number => (map.zOf(p) === map.zOf(q) ? Math.max(Math.abs(map.xOf(p) - map.xOf(q)), Math.abs(map.yOf(p) - map.yOf(q))) : Infinity);
    const raiders = threats.activeParties()
      .flatMap((id) => threats.party(id)?.wreck?.bands.filter((band) => band.kind === 'building' && band.id === a.depotId).flatMap((band) => band.crew) ?? [])
      .filter((id) => up(id) && footprint.some((t) => apart(t, at(id)) <= DEPOT_DEFEND_RADIUS));
    if (raiders.length === 0) return;
    const guards = a.guards.filter(up);
    if (guards.length === 0) {
      ctx.emit({ type: 'CaravanLeaving', civ: a.civ, partyId: a.partyId, depotId: a.depotId, reason: 'raiders' });
      this.pack(ctx, a);
      return;
    }
    for (const guard of guards) {
      if ((services.combat?.targetOf(guard) ?? 0) !== 0) continue;
      const nearest = raiders.map((id) => ({ id, far: apart(at(id), at(guard)) })).sort((p, q) => p.far - q.far || p.id - q.id)[0];
      if (nearest !== undefined) services.combat?.setTarget(guard, nearest.id);
    }
  }

  private seekDepot(ctx: TickContext): void {
    const a = this.active;
    if (!a) return;
    const depotId = this.depot(ctx, a.edgeTile);
    if (depotId) this.setOut(ctx, a, depotId, a.edgeTile);
    else if (a.state !== 'waiting') {
      a.state = 'waiting';
      a.stateSince = ctx.tick;
      const party = ctx.world.entities.get(a.partyId, C.Party);
      if (party) party.state = 'waiting';
      // § Movement step 2: with a depot built that the caravan cannot reach, the line names it and the edge.
      // § Movement step 6: it also carries where the way breaks, when the search finds it.
      const buildings = ctx.readers.of<BuildingsReader>('14');
      const built = buildings.depots()[0];
      const edge = ctx.world.entities.get(a.partyId, C.Party)?.edge ?? this.spec?.civEdges[a.civ] ?? 'n';
      const gap = built === undefined ? null : wayGap(ctx.world.map, ctx.readers.pathing, [a.edgeTile], buildings.get(built)?.footprint ?? []);
      ctx.emit(built === undefined
        ? { type: 'CaravanWaiting', civ: a.civ, partyId: a.partyId, reason: 'no_depot', edge, days: DEPOT_WAIT_DAYS }
        : { type: 'CaravanWaiting', civ: a.civ, partyId: a.partyId, reason: 'unreachable', edge, days: DEPOT_WAIT_DAYS, depotId: built, ...(gap === null ? {} : { tile: gap.tile, depotSide: gap.depotSide }) });
    }
  }

  /**
   * § Requests: what the fortress can afford, its trade of the last year (the valuation of the goods
   * it gave), at least `REQUEST_AFFORD_MIN`.
   */
  private affordable(tick: number, prune = true): number {
    const since = tick - DAYS_PER_YEAR * TICKS_PER_DAY;
    const recent = this.recentTrades.filter((t) => t.tick > since);
    if (prune) this.recentTrades = recent;
    return Math.max(REQUEST_AFFORD_MIN, recent.reduce((sum, t) => sum + t.given, 0));
  }

  private arrive(ctx: TickContext, civ: Civ): void {
    const renown = ctx.readers.of<ThreatsReader>('18').renown();
    const rep = ctx.world.fortress.reputation[civ] ?? 0;
    const distance = this.spec?.civDistance;
    const site = { wildwoodFarther: distance !== undefined && distance.wildwood > distance.hillfolk, ...(this.spec ? { biome: this.spec.biome } : {}) };
    const goods = generateGoods(ctx.registry, civ, renown, rep, this.requestsState[civ] ?? [], this.rng, ctx.world.rngFor('25'), site,
      this.affordable(ctx.tick), () => ctx.world.rngFor(REQUEST_STREAM));
    const misread = misreadOrder(ctx.registry, civ, rep, goods, site);
    // § Blasting oil: a cask on top of the goods, last, on its own stream; or the wagon lost on the road.
    const oil = rollBlastingOil(yearOf(ctx.tick), () => ctx.world.rngFor(OIL_STREAM));
    const cask = oil === 'carried' ? blastingOilGood(ctx.registry) : null;
    if (cask !== null) goods.push(cask);
    const edge = this.spec?.civEdges[civ] ?? 'n';
    this.active = spawnCaravan(ctx, civ, edge, this.spec?.peril ?? 0, this.spec?.traits.includes('twilight_pass') ?? false, rep, goods, this.rng, this.furs[civ]);
    if (this.furs[civ] !== undefined) this.furs[civ] = 'again';
    if (misread !== null && this.active) this.active.misread = misread;
    if (oil === 'lost' && this.active) ctx.emit({ type: 'CaravanOilLost', civ, partyId: this.active.partyId });
    this.bringOldWork(ctx, civ, rep);
    this.sessionState = null;
    if (civ === 'hillfolk' && this.active) {
      const bandit = ctx.registry.table('creatures').index('hillfolk_bandit');
      let carrier = 0;
      const taken: EntityId[] = [];
      let led = 0;
      for (const id of this.active.animals) if (ctx.world.entities.alive(id)) { carrier = id; break; }
      // The caged bandits: among the items that hold a creature, in entity order.
      if (carrier) for (const id of ctx.readers.of<ItemsReader>('13').occupiedCages()) {
        const item = ctx.world.entities.get(id, C.Item);
        const creature = ctx.world.entities.get(item?.occupantId ?? 0, C.Creature);
        if (!item || !creature || creature.species !== bandit || !ctx.world.entities.alive(item.occupantId ?? 0) || (item.flags & ItemFlag.Merchant) !== 0) continue;
        if ((item.flags & ItemFlag.Installed) !== 0) {
          // One in a cage the hall has built is led out of it, and the cage stands, empty.
          const beast = item.occupantId as EntityId;
          for (const at of ctx.world.entities.with(C.Building)) {
            const built = ctx.world.entities.get(at, C.Building);
            if (built?.settings['occupantId'] === beast) ctx.world.entities.add(at, C.Building, { ...built, settings: { ...built.settings, occupantId: 0 } });
          }
          ctx.world.services.items?.setOccupant?.(id, 0);
          this.sellOccupant(ctx, beast, civ);
          led += 1;
          this.reputation(ctx, civ, REP_BANDIT_CAGED, 'bandit_caged');
          continue;
        }
        if (!ctx.world.services.items?.putIn(id, carrier)) continue;
        ctx.world.services.items?.setFlag(id, ItemFlag.AtDepot, false);
        ctx.world.services.items?.setFlag(id, ItemFlag.Merchant, true);
        this.active.goods.push(id);
        taken.push(id);
        this.reputation(ctx, civ, REP_BANDIT_CAGED, 'bandit_caged');
      }
      if (taken.length > 0) this.active.outlaws = taken;
      if (taken.length + led > 0) ctx.emit({ type: 'BanditsHandedOver', civ, count: taken.length + led });
    }
    this.lastBroughtState[civ] = goods.map((good) => good.species === undefined
      ? ctx.registry.table('items').idOf(good.type) : ctx.registry.table('creatures').idOf(good.species));
    this.seekDepot(ctx);
  }

  /**
   * § Old work: the artifact this people's last caravan took home unsold comes once more, whatever they
   * think of the fortress now; else a new one is rolled. It lies with the first pack animal's load, the
   * last of the goods.
   */
  private bringOldWork(ctx: TickContext, civ: Civ, reputation: number): void {
    const a = this.active;
    const items = ctx.world.services.items;
    if (!a || !items?.layArtifact) return;
    const held = this.heldArtifact[civ];
    delete this.heldArtifact[civ];
    const work = held ?? rollOldWork(ctx.registry, items, civ, yearOf(ctx.tick), reputation, ctx.tick, () => ctx.world.rngFor(ARTIFACT_STREAMS.trader));
    const carrier = a.animals[0];
    if (work === null || carrier === undefined) return;
    const itemId = items.layArtifact(work.design, work.quality, { containerId: carrier }, { ...work, flags: ItemFlag.Merchant });
    if (itemId === 0) return;
    a.goods.push(itemId);
    a.oldWork = { itemId, ...(held === undefined ? {} : { last: true as const }) };
    const { name, type, material } = work.design;
    ctx.emit({ type: 'TraderArtifactShown', itemId, civ, name, itemType: type, material, price: Math.round(this.readerRef.price(civ, itemId)), last: held !== undefined });
  }

  private unload(ctx: TickContext, a: ActiveCaravan): void {
    if (!ctx.world.entities.has(a.depotId, C.Container)) {
      ctx.world.entities.add(a.depotId, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
    }
    // A dead pack animal's load lies where it fell and is no longer the merchants' (13, T-579).
    // A good packed in a container stays in it (§ Party).
    ctx.world.services.items?.putAllIn(a.goods.filter((id) => {
      const it = ctx.world.entities.get(id, C.Item);
      return it !== undefined && (it.flags & ItemFlag.Merchant) !== 0 && !this.packed(ctx, id);
    }), a.depotId);
    a.state = 'atDepot';
    // § Movement step 4: at the depot that took a lost one's place the stay goes on, a day of it left at the least.
    a.stateSince = ctx.tick - Math.min(a.stayed ?? 0, (CARAVAN_STAY_DAYS - CARAVAN_LEAVING_WARN_DAYS) * TICKS_PER_DAY);
    if (a.stayed !== undefined) delete a.leavingWarned;
    if (a.stayed === undefined || a.broughtPrice === undefined) a.broughtPrice = Math.round(this.priceOnOffer(ctx, a));
    delete a.stayed;
    const party = ctx.world.entities.get(a.partyId, C.Party);
    if (party) { party.state = 'wait'; party.stateSince = ctx.tick; }
    ctx.emit({ type: 'CaravanAtDepot', civ: a.civ, partyId: a.partyId, depotId: a.depotId });
    // § Requests: a trader who misread the order says so over his crates.
    if (a.misread !== undefined) {
      ctx.emit({ type: 'RequestMisread', civ: a.civ, partyId: a.partyId, ...a.misread, say: ctx.world.rngFor(REQUEST_STREAM).int(1, REQUEST_MISREAD_LINES) });
      delete a.misread;
    }
    // § The session: a trade asked for on the way is sent now.
    if (a.tradeAsked === true) {
      delete a.tradeAsked;
      this.repairTradeJob(ctx, true);
    }
  }

  /**
   * § The session: a day before a stay ends, a caravan nothing was traded with (no trade, no gift, no
   * trader on the way, none of the fortress's goods at the depot) says it leaves tomorrow, once a
   * stay. An open session with an empty depot is no trade going on, and does not keep it quiet.
   * With every merchant unconscious it says that, for nobody can trade (`reason: merchants_down`).
   */
  private warnLeaving(ctx: TickContext, a: ActiveCaravan): void {
    if (a.leavingWarned === true || ctx.tick - a.stateSince < (CARAVAN_STAY_DAYS - CARAVAN_LEAVING_WARN_DAYS) * TICKS_PER_DAY) return;
    a.leavingWarned = true;
    // A stay already over (a loaded clock) leaves without the warning.
    if (ctx.tick - a.stateSince >= CARAVAN_STAY_DAYS * TICKS_PER_DAY) return;
    if (a.boughtValue > 0 || a.soldValue > 0 || (a.giftedThisCaravan ?? 0) > 0) return;
    if (ctx.readers.of<JobsReader>('11').byKey(`trade:${a.depotId}`)) return;
    if (this.depotHoldsGoods(ctx, a.depotId)) return;
    ctx.emit({ type: 'CaravanLeaving', civ: a.civ, partyId: a.partyId, depotId: a.depotId, ...(this.merchantsDown(ctx, a) ? { reason: 'merchants_down' } : {}) });
  }

  /**
   * § Movement step 2: `CARAVAN_LEAVING_WARN_DAYS` before a caravan waiting at the edge gives up, it
   * says it leaves tomorrow (`CaravanLeaving` with `reason: waiting`). Asked on each `DayPassed`
   * while it waits: exactly one falls in the day before its wait ends, so it says so once a wait,
   * with nothing to save.
   */
  private warnWaiting(ctx: TickContext): void {
    const a = this.active;
    if (a?.state !== 'waiting') return;
    const waited = ctx.tick - a.stateSince;
    const from = (DEPOT_WAIT_DAYS - CARAVAN_LEAVING_WARN_DAYS) * TICKS_PER_DAY;
    if (waited < from || waited >= from + TICKS_PER_DAY || waited >= DEPOT_WAIT_DAYS * TICKS_PER_DAY) return;
    ctx.emit({ type: 'CaravanLeaving', civ: a.civ, partyId: a.partyId, depotId: a.depotId, reason: 'waiting' });
  }

  /** Whether the depot holds any of the fortress's goods, brought there for trade (`AtDepot`, not the merchants'). */
  private depotHoldsGoods(ctx: TickContext, depotId: EntityId): boolean {
    const contents = ctx.world.entities.get(depotId, C.Container)?.contents ?? [];
    return contents.some((id) => {
      const flags = ctx.world.entities.get(id, C.Item)?.flags ?? 0;
      return (flags & ItemFlag.AtDepot) !== 0 && (flags & ItemFlag.Merchant) === 0;
    });
  }

  /**
   * § The session: a stay that ends with a trade request still waiting (its job not done, no session
   * open) says so, naming the dwarf the job waited for (its worker, else the Broker it was for, else 0).
   * So does one whose merchants all lie unconscious with a trade asked for (`reason: merchants_down`).
   */
  private missed(ctx: TickContext, a: ActiveCaravan): void {
    const job = ctx.readers.of<JobsReader>('11').byKey(`trade:${a.depotId}`);
    if (this.sessionState) return;
    if ((job !== undefined || a.tradeAsked === true) && this.merchantsDown(ctx, a)) {
      ctx.emit({ type: 'TradeMissed', civ: a.civ, depotId: a.depotId, traderId: 0, reason: 'merchants_down' });
      return;
    }
    if (!job) return;
    const assigned = job.data['assignedWorker'];
    const traderId = job.workerId !== 0 ? job.workerId : typeof assigned === 'number' ? assigned : 0;
    ctx.emit({ type: 'TradeMissed', civ: a.civ, depotId: a.depotId, traderId });
  }

  private pack(ctx: TickContext, a: ActiveCaravan): void {
    this.cancelTradeJob(ctx, a.depotId);
    this.sessionState = null;
    delete a.tradeAsked;
    let carrier = 0;
    for (const id of a.animals) if (ctx.world.entities.alive(id)) { carrier = id; break; }
    for (const id of a.goods) {
      const it = ctx.world.entities.get(id, C.Item);
      if (!it || (it.flags & ItemFlag.Merchant) === 0 || it.containerId !== a.depotId) continue;
      if (a.lost) continue;
      if (carrier) ctx.world.services.items?.putIn(id, carrier);
      else ctx.world.services.items?.dropAt(id, ctx.readers.of<BuildingsReader>('14').holderTile(a.depotId));
    }
    // A merchant's death during a leave packs again, but the leave's clock keeps its start (T-517).
    if (a.state !== 'leave') a.stateSince = ctx.tick;
    a.state = 'leave';
    const party = ctx.world.entities.get(a.partyId, C.Party);
    if (party) { party.state = 'leave'; party.stateSince = a.stateSince; }
  }

  /**
   * § Reputation effects, a settlement robbed: their next `CARAVAN_BAN_YEARS` visits do not come, this year's among them if
   * it was still to come, and one that is here has heard of it too: it packs up at once.
   */
  private robbed(civ: Civ, ctx: TickContext): void {
    this.reputation(ctx, civ, SETTLEMENT_REP, 'settlement_robbed');
    const entry = this.scheduleState[civ];
    if (entry !== undefined) entry.banUntilYear = Math.max(entry.banUntilYear, yearOf(Math.max(ctx.tick, entry.nextArrivalTick)) + CARAVAN_BAN_YEARS - 1);
    const a = this.active;
    if (a === null || a.civ !== civ || a.state === 'leave' || a.lost) return;
    ctx.emit({ type: 'CaravanLeaving', civ, partyId: a.partyId, depotId: a.depotId, reason: 'robbed' });
    if (a.state === 'waiting') this.depart(ctx, 'robbed');
    else this.pack(ctx, a);
  }

  /** § Movement step 5, a missile gone astray (T-1607): told, and a small loss of standing once a visit. */
  private hitAstray(ctx: TickContext, a: ActiveCaravan, id: EntityId, shooterId: EntityId): void {
    const first = a.astray === undefined;
    a.astray = { ...a.astray, [id]: shooterId };
    const launcher = weaponOf(ctx.world.entities, ctx.registry, shooterId)?.weaponDef.launcher;
    ctx.emit({ type: 'CaravanHitAstray', civ: a.civ, partyId: a.partyId, id, shooterId, missile: launcher?.ammo ?? 'spell' });
    if (first) this.reputation(ctx, a.civ, REP_STRAY_HIT, 'stray_hit');
  }

  private down(ctx: InitContext, id: EntityId): boolean {
    return ctx.world.entities.get(id, C.Body)?.conscious === false;
  }

  /** Whether it is the cold that has laid a member low: more than half of its pain is frostbite's (17 § Wound creation, Heat and cold). */
  private frozen(ctx: TickContext, id: EntityId): boolean {
    let frost = 0;
    let all = 0;
    for (const part of ctx.world.entities.get(id, C.Body)?.parts ?? []) for (const w of part.wounds) {
      all += w.pain;
      if (w.type === 'frost') frost += w.pain;
    }
    return frost * 2 > all;
  }

  /** The caravan's living members on the map. */
  private present(ctx: TickContext, a: ActiveCaravan): EntityId[] {
    return [...a.merchants, ...a.guards, ...a.animals].filter((id) => ctx.world.entities.alive(id) && !a.dead.includes(id) && ctx.world.entities.has(id, C.Position));
  }

  /** § Movement step 4: some of the caravan live, on the map, and every one of them lies senseless. */
  private allDown(ctx: TickContext, a: ActiveCaravan): boolean {
    const here = this.present(ctx, a);
    return here.length > 0 && here.every((id) => this.down(ctx, id));
  }

  /**
   * § Movement step 4, held up by its unconscious (T-1605). On its way in it waits `CARAVAN_LEAVE_DAYS` for one
   * who does not get up, then turns back with everyone. With nobody awake for `CARAVAN_GIVE_UP_DAYS`, wherever it
   * is, it is over: its people come for it, and all that is still the merchants' goes home. True when it is over.
   */
  private givenUp(ctx: TickContext, a: ActiveCaravan): boolean {
    const here = this.present(ctx, a);
    const down = here.filter((id) => this.down(ctx, id)).length;
    const all = down > 0 && down === here.length;
    if (!all && (down === 0 || a.state !== 'toDepot')) {
      delete a.downSince;
      return false;
    }
    a.downSince ??= ctx.tick;
    const days = (ctx.tick - a.downSince) / TICKS_PER_DAY;
    if (all) {
      if (days < CARAVAN_GIVE_UP_DAYS) return false;
      if (here.filter((id) => this.frozen(ctx, id)).length * 2 > here.length) this.furs[a.civ] ??= 'first';
      if (a.state === 'atDepot') this.missed(ctx, a);
      this.depart(ctx, 'given_up');
      return true;
    }
    if (days >= CARAVAN_LEAVE_DAYS) {
      ctx.emit({ type: 'CaravanLeaving', civ: a.civ, partyId: a.partyId, depotId: a.depotId, reason: 'downed' });
      delete a.downSince;
      this.pack(ctx, a);
    }
    return false;
  }

  private depart(ctx: TickContext, reason?: string): void {
    const a = this.active;
    if (!a) return;
    this.cancelTradeJob(ctx, a.depotId);
    const inDepot = (itemId: EntityId): boolean => {
      let holder = ctx.world.entities.get(itemId, C.Item)?.containerId ?? 0;
      let depth = 0;
      while (holder !== 0 && depth < 4) {
        if (holder === a.depotId) return true;
        holder = ctx.world.entities.get(holder, C.Item)?.containerId ?? 0;
        depth += 1;
      }
      return false;
    };
    // § Old work: shown once and still the merchants', it goes home to come again; one left on the map does not.
    const unsold = a.oldWork?.last === true ? undefined : a.oldWork?.itemId;
    const held = heldByAll(ctx.world);
    ctx.world.entities.destroyTogether(() => {
      for (const id of a.goods) {
        const it = ctx.world.entities.get(id, C.Item);
        if (!it) continue;
        if (a.lost && inDepot(id)) {
          ctx.world.services.items?.setFlag(id, ItemFlag.Merchant, false);
          if (it.occupantId) {
            const creature = ctx.world.entities.get(it.occupantId, C.Creature);
            if (creature) ctx.world.entities.add(it.occupantId, C.Creature, { ...creature, faction: this.ownFaction(ctx, it.occupantId) });
          }
          continue;
        }
        if ((it.flags & ItemFlag.Merchant) !== 0) {
          const kept = id === unsold ? ctx.world.services.items?.artifactOf?.(id) : undefined;
          if (kept !== undefined) this.heldArtifact[a.civ] = kept;
          if (it.occupantId && ctx.world.entities.alive(it.occupantId)) this.sellOccupant(ctx, it.occupantId, a.civ, held);
          ctx.world.services.items?.destroy(id, 'caravan_departed');
        }
      }
      for (const id of [...a.merchants, ...a.guards, ...a.animals]) {
        if (!ctx.world.entities.alive(id) || a.dead.includes(id)) continue;
        removeLeavingEquipment(ctx.world, id, [], held);
        ctx.world.entities.destroy(id);
      }
      if (ctx.world.entities.alive(a.partyId)) ctx.world.entities.destroy(a.partyId);
    });
    ctx.emit({ type: 'CaravanDeparted', civ: a.civ, boughtValue: a.boughtValue, soldValue: a.soldValue, reason: reason ?? 'completed' });
    if (reason === 'no_depot') this.reputation(ctx, a.civ, REP_NO_DEPOT, 'no_depot');
    this.active = null;
    this.sessionState = null;
    this.returnDepotGoods(ctx);
    this.freeLooseGoods(ctx);
    this.freeStrays(ctx);
  }

  /** § Movement step 4: what a caravan that is gone leaves on the map (a dead guard's arms, arrows shot) is nobody's but the hall's. */
  private freeStrays(ctx: TickContext): void {
    const items = ctx.readers.of<ItemsReader>('13');
    for (const id of ctx.world.entities.with(C.Item)) {
      const item = ctx.world.entities.get(id, C.Item);
      if (item === undefined || (item.flags & ItemFlag.Merchant) === 0) continue;
      ctx.world.services.items?.setFlag(id, ItemFlag.Merchant, false);
      if (item.containerId === 0 && item.carriedBy === 0 && items.tileOf(id) >= 0) ctx.world.services.items?.dropAt(id, items.tileOf(id));
    }
  }

  /** § Party: whose a caged creature is that comes from the merchants to the hall: a tame beast is the hall's, any other its own kind's still. */
  private ownFaction(ctx: TickContext, id: EntityId): string {
    if (ctx.world.entities.has(id, C.Tame)) return 'fortress';
    const own = ctx.registry.table<{ id: string; factionDefault?: string }>('creatures').byIndex(ctx.world.entities.get(id, C.Creature)?.species ?? 0)?.factionDefault ?? 'wild';
    // A yak of a wild herd is of a tame kind, and wild.
    return own === 'fortress' ? 'wild' : own;
  }

  /** 19 § Caged creatures: what a creature sold in its cage wears goes with it; an artifact among it is `sold`. */
  private sellOccupant(ctx: TickContext, id: EntityId, civ: Civ, held?: HeldByAll): void {
    for (const { itemId } of ctx.readers.of<ItemsReader>('13').artifacts()) {
      if (itemId !== 0 && ctx.world.entities.get(itemId, C.Item)?.carriedBy === id) ctx.world.services.items?.loseArtifact?.(itemId, 'sold', civ);
    }
    removeLeavingEquipment(ctx.world, id, [], held);
    ctx.world.entities.destroy(id);
  }

  /** A raiding party (a raid, a siege, bandits or a great beast) is warned of and still to come, or on the map (18). */
  private raidOn(ctx: Pick<TickContext, 'readers'>): boolean {
    if (!ctx.readers.has('18')) return false;
    const threats = ctx.readers.of<ThreatsReader>('18');
    if (threats.coming().some((party) => RAIDING.includes(party.kind)) || (threats.beasts()?.coming ?? null) !== null) return true;
    return threats.activeParties().some((id) => {
      const party = threats.party(id);
      return party !== undefined && RAIDING.includes(party.purpose);
    });
  }

  override tick(ctx: TickContext): void {
    const a = this.active;
    if (!a) return;
    if (ctx.tick % CARAVAN_THINK_TICKS === 0 && this.givenUp(ctx, a)) return;
    if (a.state === 'waiting') {
      if (ctx.tick - a.stateSince >= DEPOT_WAIT_DAYS * TICKS_PER_DAY && !this.allDown(ctx, a)) this.depart(ctx, 'no_depot');
      return;
    }
    if ((a.state === 'toDepot' || a.state === 'unload') && !this.depotStands(ctx, a)) {
      // The depot fell while it walked there: one that had a depot before goes on with its stay, a new one looks again.
      if (a.stayed === undefined) this.seekDepot(ctx);
      else {
        a.stateSince = ctx.tick - a.stayed;
        delete a.stayed;
        this.loseDepot(ctx, a);
      }
      return;
    }
    // A save from before T-1577 may hold a caravan at a depot long gone: it is found out here too.
    if (a.state === 'atDepot' && !this.depotStands(ctx, a)) this.loseDepot(ctx, a);
    if (a.state === 'stranded') {
      if (ctx.tick % CARAVAN_THINK_TICKS === 0 && this.nextDepot(ctx, a)) return;
      if (this.raidOn(ctx)) a.stateSince += 1;
      else if (ctx.tick - a.stateSince >= CARAVAN_STAY_DAYS * TICKS_PER_DAY) this.pack(ctx, a);
      return;
    }
    if (a.state === 'atDepot') {
      if (ctx.tick % CARAVAN_THINK_TICKS === 0) this.defendDepot(ctx, a);
      if (a.state !== 'atDepot') return;
      // § Movement step 4: the stay's clock waits while a raid is warned or on the map.
      if (this.raidOn(ctx)) { a.stateSince += 1; return; }
      this.warnLeaving(ctx, a);
      if (ctx.tick - a.stateSince >= CARAVAN_STAY_DAYS * TICKS_PER_DAY) {
        this.missed(ctx, a);
        this.pack(ctx, a);
      }
      return;
    }
    if (a.state === 'unload') { this.unload(ctx, a); return; }
    const leaving = a.state === 'leave' || a.state === 'pack';
    // § Movement step 4: with nobody awake to take the others along, the caravan goes nowhere yet.
    if (a.state === 'leave' && this.allDown(ctx, a)) {
      a.stateSince += 1;
      return;
    }
    // § Movement step 4: a leave has a limit; whoever is still on the map then goes with the caravan.
    if (a.state === 'leave' && ctx.tick - a.stateSince >= CARAVAN_LEAVE_DAYS * TICKS_PER_DAY) {
      this.depart(ctx, a.lost ? 'lost' : undefined);
      return;
    }
    const movement = ctx.world.services.movement;
    if (!movement) return;
    const goal = leaving ? a.edgeTile : ctx.readers.of<BuildingsReader>('14').get(a.depotId)?.origin ?? a.edgeTile;
    const done = leaving && ctx.tick - a.stateSince >= CARAVAN_GUARD_FIGHT_DAYS * TICKS_PER_DAY;
    let remaining = 0;
    for (const id of [...a.merchants, ...a.guards, ...a.animals]) {
      if (!ctx.world.entities.alive(id)) continue;
      if (leaving && a.guards.includes(id) && ctx.world.services.combat?.targetOf(id)) {
        if (!done) { remaining += 1; continue; }
        ctx.world.services.combat.clearTarget(id);
      }
      // One still at the raiders who broke the last depot comes after.
      if (!leaving && a.stayed !== undefined && a.guards.includes(id) && (ctx.world.services.combat?.targetOf(id) ?? 0) !== 0) { remaining += 1; continue; }
      const target = leaving ? a.edgeTile : a.destinations[id] ?? goal;
      // One knocked senseless walks nowhere (22 § Movement helper): on a leave the others take it along from the
      // edge, or at the leave's end; on the way in they wait for it (`givenUp`).
      const status = movement.walkTo(id, target, leaving ? 'flee' : 'caravan', ctx);
      if (status === 'unreachable' && !leaving) {
        if (a.merchants.includes(id) && this.shutOut(ctx, a)) {
          a.stateSince = ctx.tick - (a.stayed ?? 0);
          delete a.stayed;
          this.loseDepot(ctx, a, 'shut_out');
          return;
        }
        this.redestine(ctx, a, id);
      }
      if (status !== 'arrived') remaining += 1;
    }
    if (remaining === 0) {
      if (a.state === 'leave') this.depart(ctx, a.lost ? 'lost' : undefined);
      else a.state = 'unload';
    } else if (ctx.tick % CARAVAN_THINK_TICKS === 0) {
      const party = ctx.world.entities.get(a.partyId, C.Party);
      if (party) party.goalTile = goal;
    }
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'DayPassed') {
      this.tellFaded(ctx, event);
      if (this.active?.state === 'waiting') {
        this.seekDepot(ctx);
        this.warnWaiting(ctx);
      }
      for (const civ of TRADE_CIVS) {
        const entry = this.scheduleState[civ];
        if (!entry || entry.nextArrivalTick > ctx.tick) continue;
        const year = yearOf(ctx.tick);
        if (this.active) { entry.nextArrivalTick += TICKS_PER_DAY; continue; }
        if (this.roadHeld(ctx, civ, entry)) continue;
        entry.nextArrivalTick = arrivalTick(civ, year + 1, this.rng);
        if (skipCaravan(ctx.world.fortress.reputation[civ] ?? 0, year, entry.banUntilYear, this.spec?.temper ?? 0, this.rng)) {
          // One that would have come: the passes stopped it, and the hall is told not to wait.
          if (!this.banned(civ, ctx.world.fortress.reputation[civ] ?? 0, year)) ctx.emit({ type: 'CaravanTurnedBack', civ, edge: this.spec?.civEdges[civ] ?? 'n', reason: 'passes' });
          continue;
        }
        this.arrive(ctx, civ);
      }
    } else if (event.type === 'YearPassed') {
      for (const civ of TRADE_CIVS) {
        const rep = ctx.world.fortress.reputation[civ] ?? 0;
        // Favours fade slowly and grudges faster (20 § Reputation effects).
        if (rep !== 0) this.reputation(ctx, civ, -Math.sign(rep) * Math.min(Math.abs(rep), rep > 0 ? REP_DRIFT_FAVOUR_PER_YEAR : REP_DRIFT_GRUDGE_PER_YEAR), 'yearly_drift');
      }
    } else if (event.type === 'RaidEnded') {
      this.roadCleared(event, ctx);
    } else if (event.type === 'StrangerFreed') {
      if (event['how'] !== 'stays') this.reputation(ctx, event['civ'] as Civ, FREED_REP[String(event['civ'])] ?? 0, 'freed_theirs');
    } else if (event.type === 'PlaceSacked') {
      // § Reputation events: a bandit killed abroad is a bandit killed.
      const bandits = (event['slain'] as readonly { readonly species: string; readonly n: number }[]).reduce((n, s) => (s.species === 'hillfolk_bandit' ? n + s.n : n), 0);
      if (bandits > 0) this.reputation(ctx, 'hillfolk', REP_BANDIT_KILLED * bandits, 'bandits_abroad');
      // Their graves abroad are their graves.
      if (Number(event['mounds'] ?? 0) > 0) this.reputation(ctx, 'hillfolk', BARROW_REP * Number(event['mounds']), 'barrow_opened');
      // Old root is the Wildwood's kin wherever it stands.
      if (event['beast'] === 'old_root' && event['standing'] === 0) this.reputation(ctx, 'wildwood', OLD_ROOT_REP, 'old_root_felled');
      if (event['kind'] === 'settlement') this.robbed(event['civ'] as Civ, ctx);
    } else if (event.type === 'GraveWalkerGone') {
      // § Reputation effects: it has all that was its own again.
      if (event['how'] === 'has') this.reputation(ctx, 'hillfolk', BARROW_AMENDS, 'barrow_amends');
    } else if (event.type === 'BeastLeft') {
      // § Reputation effects: old root is the Wildwood's kin.
      if (event['species'] === 'old_root' && event['outcome'] === 'slain') this.reputation(ctx, 'wildwood', OLD_ROOT_REP, 'old_root_felled');
    } else if (event.type === 'BarrowOpened') {
      this.reputation(ctx, 'hillfolk', BARROW_REP, 'barrow_opened', Number(event['barrow']));
    } else if (event.type === 'BarrowQuieted' || event.type === 'BarrowDisturbed') {
      // § Reputation effects: the amends are given once a barrow, and taken back once if it is robbed again.
      if (event['amends'] !== true) return;
      if (event.type === 'BarrowQuieted') this.reputation(ctx, 'hillfolk', BARROW_AMENDS, 'barrow_amends', Number(event['barrow']));
      else this.reputation(ctx, 'hillfolk', -BARROW_AMENDS, 'barrow_disturbed', Number(event['barrow']));
    } else if (event.type === 'BuildingRemoved') {
      if (event['buildingType'] === 'trade_depot') this.freeLooseGoods(ctx);
    } else if (event.type === 'BuildingCompleted' && this.active?.state === 'waiting') {
      this.seekDepot(ctx);
    } else if (event.type === 'AttackResolved') {
      const a = this.active;
      const defender = event['defenderId'] as EntityId;
      const attacker = event['attackerId'] as EntityId;
      const members = a ? ctx.world.entities.get(a.partyId, C.Party)?.members : undefined;
      if (!a || !members?.includes(defender)) return;
      // § Movement step 5: a comrade's stray shot is not an attack; the caravan never turns on its own (T-517).
      if (members.includes(attacker)) return;
      // Nor is a missile of the fortress's that was meant for another than one of the caravan (T-1607).
      const byHall = ctx.world.entities.get(attacker, C.Creature)?.faction === 'fortress';
      if (byHall && wentAstray(ctx.world.entities, event) && !members.includes(event['aimedAt'] as EntityId)) {
        if (event['outcome'] === 'hit') this.hitAstray(ctx, a, defender, attacker);
        return;
      }
      if (byHall && a.astray !== undefined) delete a.astray[defender];
      if (!a.attacked) ctx.emit({ type: 'CaravanAttacked', civ: a.civ, partyId: a.partyId });
      a.attacked = true;
      this.cancelTradeJob(ctx, a.depotId);
      this.sessionState = null;
      if (a.state !== 'leave') {
        a.state = 'leave';
        a.stateSince = ctx.tick;
        const party = ctx.world.entities.get(a.partyId, C.Party);
        if (party) { party.state = 'leave'; party.stateSince = ctx.tick; }
      }
      // Guards turn on the attacker until the leave's fighting time is over (§ Movement step 5).
      if (ctx.tick - a.stateSince < CARAVAN_GUARD_FIGHT_DAYS * TICKS_PER_DAY) {
        for (const guard of a.guards) if (ctx.world.entities.alive(guard)) ctx.world.services.combat?.setTarget(guard, attacker);
      }
    } else if (event.type === 'TitleAssigned' && event['title'] === 'broker') {
      this.repairTradeJob(ctx);
    } else if (event.type === 'CreatureDied') {
      this.repairTradeJob(ctx);
      // The dead creature is already a corpse when this system hears of it (items, 13, runs
      // first), so its species comes from the event, as every other death handler reads it.
      const species = event['species'] ?? ctx.world.entities.get(event['id'] as EntityId, C.Creature)?.species;
      // § Reputation events: a bandit's death costs the fortress only when it caused it, by the
      // caravan member's blame rule (another bandit, a raider, a wild animal or a fall cost nothing).
      if (typeof species === 'number' && ctx.registry.table('creatures').idOf(species) === 'hillfolk_bandit'
        && fortressKilled(ctx, event['killerId'] as EntityId)) this.reputation(ctx, 'hillfolk', REP_BANDIT_KILLED, 'bandit_killed');
      const a = this.active;
      const id = event['id'] as EntityId;
      if (!a || !ctx.world.entities.get(a.partyId, C.Party)?.members.includes(id)) return;
      if (a.dead.includes(id)) return;
      a.dead.push(id);
      // § Movement step 5, blame: only a death the fortress caused counts against it; a comrade's
      // stray arrow, a raider's blow or a wild animal's bite costs the fortress nothing.
      // One who dies of a missile gone astray is mourned, at a lower price and with no ban, and nothing of the
      // caravan's falls to the fortress: it takes its goods home.
      const killer = event['killerId'] as EntityId;
      const mishap = killer !== 0 && a.astray?.[id] === killer;
      const blamed = !mishap && fortressKilled(ctx, killer);
      if (mishap) {
        this.reputation(ctx, a.civ, REP_STRAY_KILL, 'stray_kill');
        if (a.merchants.includes(id) && !a.lost && a.state !== 'leave') {
          ctx.emit({ type: 'CaravanLeaving', civ: a.civ, partyId: a.partyId, depotId: a.depotId, reason: 'stray' });
          this.pack(ctx, a);
        }
        return;
      }
      if (blamed) {
        this.reputation(ctx, a.civ, REP_FORTRESS_KILL, 'caravan_member_killed');
        const schedule = this.scheduleState[a.civ];
        if (schedule) schedule.banUntilYear = yearOf(ctx.tick) + CARAVAN_BAN_YEARS;
      }
      if (a.merchants.includes(id) && !a.lost) {
        a.lost = true;
        if (blamed) this.reputation(ctx, a.civ, REP_CARAVAN_LOST, 'caravan_lost');
        ctx.emit({ type: 'CaravanLost', civ: a.civ, partyId: a.partyId });
        this.pack(ctx, a);
      }
    }
  }

  serialize(): TradeStateV1 {
    return {
      stateVersion: 1, schedule: structuredClone(this.scheduleState), activeCaravan: this.active && structuredClone(this.active),
      requests: structuredClone(this.requestsState), lastBrought: structuredClone(this.lastBroughtState), rng: this.rng.state(),
      session: this.sessionState && structuredClone(this.sessionState), reputationLog: structuredClone(this.reputationEntries),
      ...(this.recentTrades.length > 0 ? { recentTrades: structuredClone(this.recentTrades) } : {}),
      ...(Object.keys(this.furs).length > 0 ? { furs: { ...this.furs } } : {}),
      ...(Object.keys(this.heldArtifact).length > 0 ? { heldArtifact: structuredClone(this.heldArtifact) } : {}),
    };
  }

  deserialize(state: TradeStateV1, ctx: InitContext): void {
    if (!this.readerRef) this.init(ctx);
    this.retryTradeRequest = false;
    this.retryAway = false;
    this.hauls = null;
    this.scheduleState = structuredClone(state.schedule);
    this.active = state.activeCaravan && structuredClone(state.activeCaravan);
    this.requestsState = structuredClone(state.requests);
    this.lastBroughtState = structuredClone(state.lastBrought);
    this.sessionState = state.session ? structuredClone(state.session) : null;
    this.reputationEntries = structuredClone(state.reputationLog ?? []);
    this.recentTrades = structuredClone(state.recentTrades ?? []);
    this.heldArtifact = structuredClone(state.heldArtifact ?? {});
    this.furs = { ...state.furs };
    this.rng.setState(state.rng);
  }
}

/**
 * 20 § Movement step 5, blame: a caravan member's death (and a Hillfolk bandit's, § Reputation
 * events) is the fortress's doing when its killer is a fortress creature (a dwarf, a tame or war animal, a called summon) or a building (a trap). A
 * killer already gone, a caravan member, a raider, a wild or deep creature, or no killer at all
 * (a fall, a drowning) is not the fortress.
 */
function fortressKilled(ctx: TickContext, killerId: EntityId): boolean {
  if (killerId === 0) return false;
  const killer = ctx.world.entities.get(killerId, C.Creature);
  if (killer !== undefined) return killer.faction === 'fortress';
  return ctx.world.entities.get(killerId, C.Building) !== undefined;
}
