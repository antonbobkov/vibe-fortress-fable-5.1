/**
 * Threats, Monsters & Raids system: `02-systems/18-threats-monsters-and-raids.md`.
 */

import { seasonOf, yearOf } from '@core/calendar';
import { C, type BeastTook } from '@core/components';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import {
  BaseSystem,
  type InitContext,
  type ReaderSetLike,
  type SystemId,
  type TickContext,
} from '@core/system';
import type { Edge, EntityId, Tick, TileIndex } from '@core/types';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { ArtifactRecord } from '@systems/items/artifact-list';
import { ARTIFACT_STREAMS } from '@systems/items/artifacts';
import type { DefenseReader } from '@systems/defense/reader';
import type { ItemsReader } from '@systems/items/reader';
import { heldBy } from '@systems/health/wounds';
import type { JobsReader } from '@systems/jobs';
import type { SortiesReader } from '@systems/sorties/reader';
import type { TradeReader } from '@systems/trade/reader';
import type { WeatherReader } from '@systems/weather/reader';
import type { LocalMapSpec } from '@systems/embark/spec';
import { isDue } from '@core/scheduler';
import { noteBlow, noteTrap } from './deeds';
import {
  BANDIT_REPUTATION_LIMIT,
  CALL_GEAR_TIER,
  ENGINE_MIN_SIZE,
  LULL_DAYS,
  PARTY_HISTORY_DAYS,
  POWDER_WITH_ROCKGNAW_YEAR,
  RENOWN_HOLD_TAKEN,
  RENOWN_PORTABLE_CAP,
  RENOWN_TRADE_DAYS,
  RENOWN_TREASURE_VAULT,
  RENOWN_WORD_KEPT,
  REPRISAL_WARNING_DAYS,
  ROCKGNAW_ROLE,
  SIEGE_REST_DAYS,
  THREATS_CADENCE,
  THREATS_PHASE,
  WARNING_DAYS,
} from './constants';
import { captainArtifact, captainArtSeen, rollCaptainArt, type CaptainArt } from './captain-art';
import { calculateGearTier } from './gear';
import { arrivalGround, arriveParty, bonecallerCount, calculatePartyComposition, forgetDestroyedLoot, spawnHostileMember } from './parties';
import { breakerPreview, breakersFor } from './breakers';
import { POWDER_ROLE, powderBlasted, powderHit, powderWatch } from './powder';
import { ENGINE_ROLE, engineSmashed, watchLadders } from './siege';
import { OpenHallView } from './open-hall';
import { animalFelled, lineBroken, lineOpened, watchWrecks } from './wreck';
import { humOfTheHidden } from './hum';
import { leftInFrost } from './frost';
import { answerOffer, offerStands, truceStruck } from './shut-in';
import { countCasualty, killPercent, sawThePyre, shakeByOwnFire, shakeByTrap, steadyPartiesThatFelled } from './morale';
import { hiddenEyes } from './hidden-eyes';
import { addGroundOf } from '@systems/dwarves/foe-ground';
import { aboutIn, cavernOf, hearthSide, runsOf, shutOffBy, tilesOf, WaysUp, type KeepOutView } from './keep-out';
import { makeThreatsReader, sizeBandOf, type DueParty, type KeepOutLook, type ThreatsReader } from './reader';
import {
  applyScheduleStep,
  calculatePartySize,
  initScheduleAtEmbark,
  mostOfRaid,
  isQuietRegion,
  nextRenownStep,
  renownForNextStep,
  renownSample,
  renownTotal,
  setScheduleRows,
  smoothRenown,
  type RenownParts,
  type ThreatScheduleEntry,
} from './schedule';
import {
  checkPartyCasualties,
  chooseGoal,
  dropLoot,
  releaseStolenAnimals,
  springAmbush,
  spottedBySentry,
  stepThreatMembers,
  stepThreatParties,
  strikeBackAtTrader,
  wayFound,
} from './ai';
import { AIM_STREAM, breakTruce, chooseAim, isOldHall, type AimHall, type AimPlan, type AimState } from './aims';
import { answerTo, quietUntil, takenOfLate, winterShuts } from './answer';
import type {
  OwedRaid,
  PendingArrivalState,
  PendingSpawnState,
  ThreatsStateV1,
} from './state';

export * from './constants';
export * from './state';
export * from './reader';
export * from './schedule';
export * from './parties';
export * from './gear';
export * from './ai';
export * from './caverns';
export * from './deep';
export * from './beast-schedule';
export type { HallWay, OpenHall } from './open-hall';

import { TileFlag, type Map3D } from '@core/map3d';
import type { EntityReader } from '@core/readers';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import { CAVERN_BANDS, cavernAt } from '@systems/terrain/api';
import {
  breachedOf,
  type CavernMonsterInfo,
  dailyCavernRespawn,
  handleWebEntangle,
  heraldReached,
  reachOf,
  spawnInitialCavernMonsters,
  spawnTraitCreatures,
  type TraitCreature,
  spawnVaultGuardian,
  spinSpiderWebs,
  stepCavernMonsters,
  clearTheBreach,
  cavernDrewBlood,
  settleHallPiece,
  wakeCavernMonsters,
  wakeNearBlast,
} from './caverns';
import { raiseKeeper, rouseKeeper, settleKeeper } from './barrow-keeper';
import { handleRisingsHour } from './risings';
import { BEAST_KIND, BEAST_STREAM, beastAbroad, beastAfterHerd, beastDay, beastOutlook, firstBeastState, beastVisitOver, seasonCount, takesSeason, type BeastHall, type BeastState } from './beast-schedule';
import { beastDived, watchBeastFires } from './beast-air';
import { beastCatches } from './beast-root';
import { markedAway, markedHour, markedOut } from './beast-marked';
import { beastsAtDusk, beastsAtSunrise } from './beast-nights';
import { pointMade } from './beast-ground';
import { beastArrives, beastDayOver, beastKilled, dropSack, engageBeast } from './beasts';
import { gatherWebs, heldInWeb, type WebsHeld } from './web-chore';
import { graveRobbed, gravesHour, graveStruck, graveWalkerDied, graveWalks, type GraveDebt } from './grave-walk';
import { handleRevenantHour, meetRevenant, prowl, revenantDied, revenantDue, type RevenantState, skullLost } from './revenant';
import { buryBody, copyMist, loseBody, mistDawn, mistDusk, mistRises, mistSeen, startMist, type MistState } from './mist';
import type { HollowDoorTold } from './hollow-doors';
import {
  type DeepState,
  checkHollowWave,
  findEmergenceBaseTile,
  handleDeepsilverMined,
  handleDeepsilverWorked,
  spawnedHollowBorn,
  nextDeepThreshold,
  openHollowVault,
  stepHollowBorn,
} from './deep';

/**
 * The dwarf population of `10` (`18` § Renown, F-17c). Without `10` (a threats-only world) it is
 * the living fortress creatures of the dwarf species.
 */
function dwarfPopulation(ctx: TickContext): number {
  if (ctx.readers.has('10')) return ctx.readers.of<DwarvesReader>('10').population();
  const entities = ctx.world.entities;
  const dwarf = ctx.registry.table('creatures').index('dwarf');
  let pop = 0;
  for (const id of entities.with(C.Creature)) {
    const c = entities.get(id, C.Creature);
    if (entities.alive(id) && c?.faction === 'fortress' && c.species === dwarf) pop += 1;
  }
  return pop;
}

/** 13's list of artifacts; none without 13. */
function artifactRecords(ctx: Pick<TickContext, 'readers'>): readonly ArtifactRecord[] {
  return ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').artifacts() : [];
}

/**
 * 18 § Party AI: an ended party's entity is destroyed after `PARTY_HISTORY_DAYS`. A member still
 * naming it then is one that left it in a cage (every other member is dead or off the map): it is
 * nobody's from then on (`partyId` 0), so no creature names a party that is gone.
 */
function forgetParty(partyId: EntityId, ctx: TickContext): void {
  const entities = ctx.world.entities;
  for (const m of entities.with(C.Hostile)) {
    const H = entities.get(m, C.Hostile);
    if (H?.partyId !== partyId) continue;
    H.partyId = 0;
    // Nor is there a truce any more, or a visit in which it let the hall be.
    delete H.quiet;
  }
  entities.destroy(partyId);
}

/** The schedule in its order, but the siege just before the raid (18 § Schedule, After a siege). */
function siegeFirst(schedule: ReadonlyMap<string, ThreatScheduleEntry>): [string, ThreatScheduleEntry][] {
  const siege = schedule.get('siege');
  return Array.from(schedule).flatMap(([kind, entry]): [string, ThreatScheduleEntry][] =>
    (siege === undefined ? [[kind, entry]] : kind === 'siege' ? [] : kind === 'raid' ? [['siege', siege], [kind, entry]] : [[kind, entry]]));
}

export class ThreatsSystem extends BaseSystem<ThreatsStateV1> {
  override readonly id: SystemId = '18';
  override readonly order: number = 18;
  override readonly cadence: number = 1;
  override readonly phase: number = 0;

  override readonly ownsCommands: readonly CommandType[] = ['AnswerRaiders', 'KeepOutOfCavern'];
  override readonly subscribes: readonly EventType[] = [
    'DayPassed',
    'HourPassed',
    'TradeCompleted',
    'WeatherChanged',
    'CreatureDied',
    'CreatureUnconscious',
    'TrapTriggered',
    'AttackResolved',
    'DoorBroken',
    'WallBroken',
    'LockPicked',
    'TunnelBroke',
    'PowderBlown',
    // 18 § Party AI, Loiter: a door that the hall opens itself.
    'AlertLocksCleared',
    'BuildingStateChanged',
    'BuildingRemoved',
    'EntitiesMoved',
    'TilesChanged',
    'CavernBreached',
    'CavernOpened',
    'Blasted',
    'VaultOpened',
    'BarrowOpened',
    'BarrowQuieted',
    'BarrowDisturbed',
    'DeepsilverMined',
    'DeepsilverWorked',
    'SummonTurned',
    // 18 § The revenant: his skull at embark, its burial, and what else becomes of it (§ Mist nights: a bog body's too).
    'Embarked',
    'RemainsBuried',
    'ItemDestroyed',
    'CaravanDeparted',
    // 18 § Great beasts: what takes a season from them, a spell that strikes one, and its visit's end.
    'ThreatWarning',
    'RaidArrived',
    'RestlessRose',
    'RestlessNear',
    'RevenantRose',
    'MistGathering',
    'SpellCast',
    'BeastLeft',
    // Old root: fire that has touched it.
    'DamageDealt',
    'BurnDamage',
    // 08 § Habits: a sentry animal called at someone hidden.
    'SentryCalled',
    // 18 § The answer: a raid of the hall's on a far place.
    'PlaceSacked',
    'GraveRobbed',
    // 18 § Party AI, Shut in: raiders let go by the hall's word came home.
    'RaidersShutIn',
    // 18 § What an old hall is worth: how the road went.
    'RaidEnded',
  ];

  private releaseDestroyObserver: (() => void) | null = null;
  private rng!: RngStream;
  private spec: LocalMapSpec | null = null;
  private peril = 0;
  private traits: readonly string[] = [];
  private schedule = new Map<string, ThreatScheduleEntry>();
  private renownVal = 0;
  /** 18 § Schedule peril: the perils renown lifts the schedule above the region's. */
  private renownStep = 0;
  /** 18 § Renown: renown earned by deeds (a treasure vault opened), kept on top of wealth and population. */
  private renownEarned = 0;
  /** 18 § Siege breakers, the rockgnaw (T-825): the year a party was last named with one (at most one a year); 0: none yet. */
  private rockgnawYear = 0;
  /** 18 § Party AI, Heard of the gateway: the peoples that lost a captain to a trap of this hall. */
  private heardOfTraps = new Set<string>();
  /** 18 § Renown: the smoothed parts; null until the first day's parts start the mean. */
  private renownParts: RenownParts | null = null;
  /** 18 § Renown: `[day, marks]` of each trade within `RENOWN_TRADE_DAYS`. */
  private trades: [number, number][] = [];
  private deepsilverTiles: number[] = [];
  private pendingArrivals: PendingArrivalState[] = [];
  /** 18 § The answer: the raids that will come for what the hall did abroad, and the quiet a camp taken brought. */
  private owed: OwedRaid[] = [];
  private lull: ThreatsStateV1['lull'];
  /** 18 § Schedule, After a siege: until when no raid is warned of. */
  private siegeRest: Tick | undefined;
  /** When the hall took a camp of the goblins', within the last year. */
  private taken: Tick[] = [];
  private pendingSpawns: PendingSpawnState[] = [];
  /** 18 § What an old hall is worth. */
  private aims: AimState = {};
  /** § Cavern monsters, Keep out: the caverns nobody goes to until what is about there is gone, with the tiles that shuts off. */
  private keptOut = new Map<number, ReadonlySet<TileIndex>>();
  /** What {@link shutOff} last worked out, and the reader for {@link keepOutReader}. Derived; not saved. */
  private readonly shutMemo = new Map<number, { readonly key: string; readonly tiles: ReadonlySet<TileIndex> }>();
  private upMemo: { readonly tick: Tick; readonly ways: WaysUp } | null = null;
  private groundMemo: { readonly key: string; readonly ground: ReadonlySet<TileIndex> | null } | null = null;
  private seenWays: { readonly key: string; readonly ways: WaysUp } | null = null;
  private readerRef: ThreatsReader | null = null;

  private entities!: EntityStore;
  private registry!: Registry;
  private monsterInfo = new Map<EntityId, CavernMonsterInfo>();
  private webs = new Map<TileIndex, EntityId>();
  /** § Cavern monsters, *Webs in the hall*: who was held today, and when the hall was last told. */
  private webHeld: WebsHeld | null = null;
  /** The map, to keep only the webs still spun when saving. */
  private webMap: Map3D | null = null;
  private wasDaylight = true;
  /** 18 § The revenant; null: none. */
  private revenant: RevenantState | null = null;
  /** § What a grave wants back. */
  private graves: GraveDebt[] = [];
  /** His skull left with the caravan whose `CaravanDeparted` comes next in this dispatch. */
  private skullSold = false;
  /** 18 § Mist nights; null on a map without a black mere, and before its first hour. */
  private mist: MistState | null = null;
  /** 18 § Great beasts: their schedule; null before the first day one could be due, and for good at peril 0. */
  private beasts: BeastState | null = null;
  private hollowBorn = new Set<EntityId>();
  /** 18 § The Deep, Behind a shut door: what the hall was told of each door they stand at. */
  private hollowDoors = new Map<EntityId, HollowDoorTold>();
  private deepState: DeepState = {
    pressure: 0,
    level: 0,
    nextHollowWaveTick: 0,
    hollowWaveIndex: 0,
  };

  /**
   * `spawns`: the local map's spawn list (`LocalMapResult.spawns`), whose creature entries 18 lays
   * at generation (§ Cavern monsters, the spawn list's creatures); absent, none.
   */
  constructor(private readonly options: { spec?: LocalMapSpec; spawns?: readonly TraitCreature[] } = {}) {
    super();
  }

  override init(ctx: InitContext): void {
    this.releaseDestroyObserver?.();
    this.releaseDestroyObserver = ctx.world.entities.onBeforeDestroy((id) => forgetDestroyedLoot(ctx.world.entities, id));
    this.entities = ctx.world.entities;
    this.webMap = ctx.world.map;
    this.registry = ctx.registry;
    this.rng = ctx.rng;
    this.spec = this.options.spec ?? null;
    this.peril = this.spec?.peril ?? 0;
    this.traits = this.spec?.traits ?? [];

    this.schedule = initScheduleAtEmbark(ctx.registry, this.peril, this.traits, this.rng);
    this.renownStep = 0;
    this.renownEarned = 0;
    this.rockgnawYear = 0;
    this.heardOfTraps.clear();
    this.renownParts = null;
    this.trades = [];
    this.owed = [];
    this.lull = undefined;
    this.siegeRest = undefined;
    this.taken = [];
    this.mist = null;
    this.beasts = null;
    this.aims = {};
    this.keptOut.clear();
    this.shutMemo.clear();
    this.upMemo = null;
    this.groundMemo = null;
    this.seenWays = null;

    this.deepState.pressure = ctx.world.fortress?.deepPressure ?? 0;
    this.deepState.level = ctx.world.fortress?.deepLevel ?? 0;

    // The edge every raid and siege comes over (§ Schedule).
    const openHall = new OpenHallView(ctx.readers, ctx.world, () => (this.spec?.civEdges?.gloam ?? 'n') as Edge);
    this.readerRef = makeThreatsReader(
      ctx.world.entities,
      () => this.renownVal,
      () => this.schedule,
      () => this.deepState.pressure,
      () => this.deepState.level,
      (n: number) => this.cavernMonsters(n).length,
      () => nextDeepThreshold(this.deepState.level),
      () => this.pendingArrivals,
      (n: number) => this.cavernMonsters(n),
      () => Array.from(this.hollowBorn).filter((id) => ctx.world.entities.alive(id)).sort((a, b) => a - b),
      () => findEmergenceBaseTile(ctx.world.map, this.deepsilverTiles),
      () => renownForNextStep(this.peril, this.traits, this.renownStep),
      () => ({
        goods: this.renownParts?.goods ?? 0,
        trade: this.renownParts?.trade ?? 0,
        people: this.renownParts?.people ?? 0,
        deeds: this.renownEarned,
      }),
      // 18 § Siege breakers: the schedule preview's breakers, at the schedule peril.
      () => breakerPreview(this.registry, this.peril + this.renownStep, this.traits, this.schedule),
      () => (this.revenant === null ? null : { ...this.revenant, due: revenantDue(this.revenant, ctx.world.calendar.tick, !this.wasDaylight) }),
      () => this.graves.map(({ place, due, walks, things, rests }) => ({ place, due, walks: walks?.id ?? 0, things: things.length, ...(rests === undefined ? {} : { rests }) })),
      () => mistSeen(this.mist, ctx.world.entities),
      (art) => captainArtSeen(ctx.registry, art, artifactRecords(ctx)),
      () => beastOutlook(this.beasts, this.hall(ctx.readers), ctx.world.calendar.tick, ctx.registry),
      (days) => this.dueWithin(days, ctx.world.calendar.tick, ctx.world.entities),
      () => hiddenEyes(ctx.world.entities, ctx.world.map, ctx.readers, ctx.registry),
      (partyId) => this.pendingSpawns.filter((s) => s.partyId === partyId).length,
      (now) => openHall.get(ctx.world.calendar.tick, now),
      () => markedOut(this.beasts, ctx.readers, ctx.world),
      () => beastAfterHerd(this.beasts, ctx.world.entities, ctx.world.calendar.tick, ctx.registry),
      () => openHall.way(ctx.world.calendar.tick),
      () => openHall.frontDoor(ctx.world.calendar.tick),
      () => ({ owed: this.owed.map(({ place, notBefore }) => ({ place, notBefore })), ...(this.lull === undefined || this.lull.until <= ctx.world.calendar.tick ? {} : { lull: { ...this.lull } }), ...(this.siegeRest === undefined || this.siegeRest <= ctx.world.calendar.tick ? {} : { rest: this.siegeRest }), ifTaken: (tick) => quietUntil(this.taken, this.lull?.until, tick) }),
      this.keepOutReader(ctx),
    );
    ctx.register.panel({ id: 'threats', title: 'Threats', hotkey: 't' });
    // § Cavern monsters, Keep out.
    ctx.register.announcement('CavernKeptOut', { severity: 'note', stringKey: 'announce.cavern_kept_out' });
    ctx.register.announcement('WoundedCutOff', { severity: 'alert', stringKey: 'announce.wounded_cut_off' });
    ctx.register.announcement('CavernFreed', { severity: 'note', stringKey: 'announce.cavern_freed', keyField: 'how' });
    ctx.register.announcement('ThreatWarning', {
      severity: 'alert',
      stringKey: 'announce.threat_warning',
    });
    // 18 § What an old hall is worth.
    ctx.register.announcement('CaptainCalls', { severity: 'danger', stringKey: 'announce.captain_calls' });
    ctx.register.announcement('CaptainAnswered', { severity: 'alert', stringKey: 'announce.captain_answered', keyField: 'how' });
    // 18 § The answer.
    ctx.register.announcement('ReprisalOwed', { severity: 'alert', stringKey: 'announce.reprisal.owed' });
    ctx.register.announcement('GoblinsQuiet', { severity: 'note', stringKey: 'announce.reprisal.quiet', keyField: 'how' });
    // 18 § What a grave wants back; § Great beasts, A lair robbed.
    ctx.register.announcement('WebsHold', { severity: 'alert', stringKey: 'announce.webs_hold', keyField: 'of' });
    ctx.register.announcement('GraveRobbed', { severity: 'alert', stringKey: 'announce.grave.robbed' });
    ctx.register.announcement('GraveWalkerCame', { severity: 'alert', stringKey: 'announce.grave.came', keyField: 'how' });
    ctx.register.announcement('GraveWalkerGone', { severity: 'note', stringKey: 'announce.grave.gone', keyField: 'how' });
    ctx.register.announcement('BeastRobbed', { severity: 'alert', stringKey: 'announce.beast.robbed' });
    // 25 § Hexers, The bone-caller: said under the warning, with the bodies it could raise.
    ctx.register.announcement('ArtifactHums', { severity: 'note', stringKey: 'announce.artifact.hums' });
    ctx.register.announcement('BonecallerWarned', { severity: 'alert', stringKey: 'announce.threat.bonecaller_drawn', oneOf: { field: 'drawn', values: [true] } });
    ctx.register.announcement('BonecallerWarned', { severity: 'alert', stringKey: 'announce.threat.bonecaller.none', oneOf: { field: 'bodies', values: [0] } });
    ctx.register.announcement('BonecallerWarned', { severity: 'alert', stringKey: 'announce.threat.bonecaller' });
    // 18 § Artifacts in captains' hands: said under the warning, with what it does, or that it was ours.
    ctx.register.announcement('CaptainArtifactWarned', { severity: 'alert', stringKey: 'announce.captain_artifact', oneOf: { field: 'returned', values: [false] } });
    ctx.register.announcement('CaptainArtifactWarned', { severity: 'alert', stringKey: 'announce.captain_artifact.returned', oneOf: { field: 'returned', values: [true] } });
    ctx.register.announcement('CaptainArtifactLeft', { severity: 'note', stringKey: 'announce.captain_artifact.left' });
    ctx.register.announcement('PyreFeared', { severity: 'note', stringKey: 'announce.pyre_feared' });
    // A raid, a siege or bandits say who came and from where; a thief comes unseen and is
    // announced when spotted (`ThiefSpotted`), an ambush when sprung.
    ctx.register.announcement('RaidArrived', {
      severity: 'danger',
      stringKey: 'announce.raid_arrived',
      keyField: 'kind',
      oneOf: { field: 'kind', values: ['raid', 'siege', 'bandits'] },
    });
    ctx.register.announcement('RaidEnded', {
      severity: 'note',
      stringKey: 'announce.raid_ended',
    });
    // 18 § Siege breakers: the ram crew lost a member and dropped its ram.
    ctx.register.announcement('RamDropped', { severity: 'note', stringKey: 'announce.ram_dropped' });
    ctx.register.announcement('RamAtFace', { severity: 'alert', stringKey: 'announce.ram_at' });
    // 18 § Siege breakers, the picklock (T-823): heard at a lock (by a dwarf, or a dog that barks, or
    // seen in candle light), and the lock that gives.
    ctx.register.announcement('LockPickHeard', { severity: 'alert', stringKey: 'announce.lock_pick_heard' });
    ctx.register.announcement('LockPicked', { severity: 'danger', stringKey: 'announce.lock_picked' });
    // 18 § Siege breakers, the sapper (T-824): digging heard, heard close, and the tunnel's breakthrough.
    ctx.register.announcement('TunnelHeard', { severity: 'alert', stringKey: 'announce.tunnel_heard' });
    ctx.register.announcement('TunnelClose', { severity: 'danger', stringKey: 'announce.tunnel_close' });
    ctx.register.announcement('TunnelBroke', { severity: 'danger', stringKey: 'announce.tunnel_broke' });
    // 18 § Siege breakers, the rockgnaw (T-825): it slips its chain, burrows away, and its driver defaces an engraving.
    ctx.register.announcement('RockgnawLoose', { severity: 'alert', stringKey: 'announce.rockgnaw_loose' });
    ctx.register.announcement('RockgnawGone', { severity: 'note', stringKey: 'announce.rockgnaw_gone' });
    ctx.register.announcement('EngravingDefaced', { severity: 'alert', stringKey: 'announce.engraving_defaced' });
    // 18 § Siege breakers, the powder crew (T-826): packing begun, the fuse lit, the face blown open,
    // the charge gone off early, and the charge drowned.
    ctx.register.announcement('PowderPacking', { severity: 'alert', stringKey: 'announce.powder_packing' });
    ctx.register.announcement('PowderFuseLit', { severity: 'danger', stringKey: 'announce.powder_fuse_lit' });
    ctx.register.announcement('PowderBlown', { severity: 'danger', stringKey: 'announce.powder_blown' });
    ctx.register.announcement('PowderMisfired', { severity: 'alert', stringKey: 'announce.powder_misfired' });
    ctx.register.announcement('PowderDrowned', { severity: 'alert', stringKey: 'announce.powder_drowned' });
    // 18 § Siege breakers, ladders and the catapult.
    ctx.register.announcement('LadderRaised', { severity: 'danger', stringKey: 'announce.ladder_raised' });
    ctx.register.announcement('LadderClimbed', { severity: 'danger', stringKey: 'announce.ladder_climbed' });
    ctx.register.announcement('LadderPushed', { severity: 'alert', stringKey: 'announce.ladder_pushed' });
    ctx.register.announcement('LadderDropped', { severity: 'note', stringKey: 'announce.ladder_dropped' });
    ctx.register.announcement('EngineSet', { severity: 'danger', stringKey: 'announce.engine_set' });
    ctx.register.announcement('EngineSmashed', { severity: 'alert', stringKey: 'announce.engine_smashed' });
    ctx.register.announcement('EngineTaken', { severity: 'alert', stringKey: 'announce.engine_taken' });
    // 18 § Siege breakers, Wrecking (T-1563): no way in, each thing wrecked, and what was lost.
    ctx.register.announcement('RaidShutOut', { severity: 'alert', stringKey: 'announce.raid_shut_out' });
    // 18 § Party AI, Freezing (T-1632): once a party.
    ctx.register.announcement('LeftToFrost', { severity: 'note', stringKey: 'announce.left_to_frost' });
    ctx.register.announcement('PartyFreezing', { severity: 'alert', stringKey: 'announce.party_freezing' });
    ctx.register.announcement('OutdoorWrecked', { severity: 'note', stringKey: 'announce.wrecked', keyField: 'how', oneOf: { field: 'how', values: ['alight', 'broken', 'trampled', 'torn_down'] } });
    ctx.register.announcement('YardLost', { severity: 'alert', stringKey: 'announce.yard_lost' });
    // 18 § Party AI, Shut in: raiders on their way home behind a shut gate.
    ctx.register.announcement('RaidersShutIn', { severity: 'alert', stringKey: 'announce.shut_in', keyField: 'what', oneOf: { field: 'what', values: ['work', 'cornered', 'waited', 'broken'] } });
    ctx.register.announcement('RaidersShutIn', { severity: 'danger', stringKey: 'announce.shut_in', keyField: 'what', oneOf: { field: 'what', values: ['rush'] } });
    ctx.register.announcement('RaidersShutIn', { severity: 'note', stringKey: 'announce.shut_in', keyField: 'what', oneOf: { field: 'what', values: ['fed', 'paid', 'starved', 'kept'] } });
    ctx.register.announcement('RaidersOffer', { severity: 'alert', stringKey: 'announce.raiders_offer' });
    ctx.register.announcement('SiegeTalk', { severity: 'note', stringKey: 'announce.siege_talk' });
    // 18 § Morale, Nerve: "A gloam warrior has lost its nerve and runs." (a flight on blood is not announced).
    ctx.register.announcement('HostileFled', {
      severity: 'note',
      stringKey: 'announce.raider_lost_nerve',
      oneOf: { field: 'nerve', values: [true] },
    });
    ctx.register.announcement('ThiefSpotted', {
      severity: 'alert',
      stringKey: 'announce.thief_spotted',
    });
    ctx.register.announcement('ThiefEscaped', {
      severity: 'alert',
      stringKey: 'announce.thief_escaped',
    });
    ctx.register.announcement('AmbushSprung', {
      severity: 'danger',
      stringKey: 'announce.ambush_sprung',
    });
    // T-1783: one that wakes, comes, or is let in can now walk to the hall, and that is an alert.
    ctx.register.announcement('MonsterSpawned', { severity: 'alert', stringKey: 'announce.monster_came', oneOf: { field: 'how', values: ['way', 'woke', 'came'] } });
    ctx.register.announcement('MonsterSpawned', {
      severity: 'note',
      stringKey: 'announce.monster_spawned',
    });
    ctx.register.announcement('DeepStirred', {
      severity: 'danger',
      stringKey: 'announce.deep_stirred',
    });
    ctx.register.announcement('MonsterEmerged', {
      severity: 'danger',
      stringKey: 'announce.monster_emerged',
    });
    ctx.register.announcement('HollowAtDoor', { severity: 'danger', stringKey: 'announce.hollow_at_door' });
    ctx.register.announcement('BarrowUnkept', { severity: 'note', stringKey: 'announce.barrow.unkept' });
    ctx.register.announcement('RestlessRose', {
      severity: 'alert',
      stringKey: 'announce.restless_rose',
    });
    ctx.register.announcement('RestlessNear', { severity: 'alert', stringKey: 'announce.restless_near' });
    // 18 § The revenant.
    ctx.register.announcement('RevenantKnown', { severity: 'alert', stringKey: 'announce.revenant.known' });
    ctx.register.announcement('RevenantStirs', { severity: 'alert', stringKey: 'announce.revenant.stirs' });
    ctx.register.announcement('RevenantRose', { severity: 'alert', stringKey: 'announce.revenant.rose' });
    ctx.register.announcement('RevenantFell', { severity: 'note', stringKey: 'announce.revenant.fell', keyField: 'by', oneOf: { field: 'by', values: ['dawn', 'slain'] } });
    ctx.register.announcement('RevenantRested', { severity: 'note', stringKey: 'announce.revenant.rested' });
    ctx.register.announcement('RevenantGone', { severity: 'note', stringKey: 'announce.revenant.gone', keyField: 'reason', oneOf: { field: 'reason', values: ['sold', 'stolen', 'destroyed'] } });
    // 18 § Mist nights.
    ctx.register.announcement('MistGathering', { severity: 'alert', stringKey: 'announce.mist.gathering' });
    ctx.register.announcement('MistPassed', { severity: 'note', stringKey: 'announce.mist.passed', keyField: 'reason', oneOf: { field: 'reason', values: ['frozen', 'no_way'] } });
    ctx.register.announcement('BogBodySurfaced', { severity: 'note', stringKey: 'announce.bog_body.surfaced' });
    ctx.register.announcement('MereQuiet', { severity: 'note', stringKey: 'announce.mere.quiet' });
    // 18 § Great beasts. Its warning is a `ThreatWarning`, worded by its species.
    ctx.register.announcement('BeastArrived', { severity: 'danger', stringKey: 'announce.beast.arrived' });
    ctx.register.announcement('BeastEngaged', { severity: 'alert', stringKey: 'announce.beast.engaged' });
    ctx.register.announcement('BeastMark', { severity: 'alert', stringKey: 'announce.beast.mark', oneOf: { field: 'out', values: [false] } });
    ctx.register.announcement('BeastMark', { severity: 'danger', stringKey: 'announce.beast.mark_out', oneOf: { field: 'out', values: [true] } });
    ctx.register.announcement('BeastSpotted', { severity: 'alert', stringKey: 'announce.beast.spotted' });
    ctx.register.announcement('BeastCalledOff', { severity: 'note', stringKey: 'announce.beast.called_off' });
    ctx.register.announcement('BeastWentUnder', { severity: 'note', stringKey: 'announce.beast.went_under' });
    ctx.register.announcement('BeastRose', { severity: 'alert', stringKey: 'announce.beast.rose' });
    ctx.register.announcement('BeastFed', { severity: 'note', stringKey: 'announce.beast.fed' });
    ctx.register.announcement('BeastLeft', { severity: 'alert', stringKey: 'announce.beast.gone', keyField: 'outcome', oneOf: { field: 'outcome', values: ['dawn', 'left', 'sated', 'driven_off', 'slain'] } });
    ctx.register.announcement('PerilRose', {
      severity: 'alert',
      stringKey: 'announce.peril_rose',
    });
    if (ctx.loading !== true) {
      const pathing =
        ctx.readers && typeof ctx.readers.has === 'function' && ctx.readers.has('pathing')
          ? ctx.readers.pathing
          : undefined;
      spawnInitialCavernMonsters(
        ctx.world,
        ctx.registry,
        this.rng,
        this.monsterInfo,
        this.webs,
        pathing,
      );
      spawnTraitCreatures(ctx.world, ctx.registry, this.options.spawns ?? [], this.monsterInfo);
    }
  }

  override reader(): ThreatsReader {
    if (!this.readerRef) throw new Error('18 threats: reader requested before init');
    return this.readerRef;
  }

  /** What the great beasts' schedule reads: the region's own peril and biome, and today's renown. */
  private hall(readers: ReaderSetLike): BeastHall {
    const raids = readers.has('27') ? readers.of<Pick<SortiesReader, 'current' | 'place'>>('27') : undefined;
    const away = raids?.current();
    const abroad = away === undefined ? undefined : raids?.place(away.order.place)?.beast;
    return { peril: this.peril, biome: this.spec?.biome ?? '', traits: this.traits, renown: this.renownVal, ...(abroad === undefined ? {} : { abroad }),
      siegeComing: this.pendingArrivals.some((a) => a.kind === 'siege') };
  }

  /** `threats.cavernMonsters(n)`: the living monsters of cavern `n` not held in a cage, ascending. */
  private cavernMonsters(n: number): EntityId[] {
    const out: EntityId[] = [];
    for (const [id, info] of this.monsterInfo) {
      if (info.tier === n && this.entities.alive(id) && (this.entities.get(id, C.Creature)?.cagedIn ?? 0) === 0) out.push(id);
    }
    return out.sort((a, b) => a - b);
  }

  /**
   * 18 § Siege breakers: the breaker roles a party of `kind` brings at `tick` (`breakersFor`). A
   * rockgnaw comes at most once a year: the first party named with one marks its year (T-825).
   */
  private breakersFor(kind: string, tick: number, size: number): string[] {
    const sieges = (this.schedule.get('siege')?.earliestTick ?? -1) >= 0;
    const year = yearOf(tick);
    // The schedule peril (§ Schedule peril), as trollkin and hexers read it.
    const out = breakersFor(this.registry, kind, this.peril + this.renownStep, tick, this.renownVal, this.traits, sieges,
      this.rockgnawYear === year ? [ROCKGNAW_ROLE] : []);
    if (out.includes(ROCKGNAW_ROLE)) this.rockgnawYear = year;
    // 18 § Siege breakers, the catapult: only a horde drags one.
    if (size < ENGINE_MIN_SIZE && out.includes(ENGINE_ROLE)) out.splice(out.indexOf(ENGINE_ROLE), 1);
    // T-826: a party never brings both a rockgnaw and a powder crew before POWDER_WITH_ROCKGNAW_YEAR.
    if (out.includes(ROCKGNAW_ROLE) && year < POWDER_WITH_ROCKGNAW_YEAR) return out.filter((r) => r !== POWDER_ROLE);
    return out;
  }

  /** Whether an entity is a trap of this hall: a ruin's old trap (19's mode `anyone`) is no one's. */
  private ownTrap(id: EntityId, ctx: TickContext): boolean {
    if (id === 0 || !ctx.readers.has('19')) return false;
    const mode = ctx.readers.of<DefenseReader>('19').trapMode(id);
    return mode !== null && mode !== 'anyone';
  }

  /** 18 § Artifacts in captains' hands: what the first captain of a party warned of today will carry; null for nothing. */
  private captainArtFor(kind: string, year: number, ctx: TickContext, sure = false): CaptainArt | null {
    if (ctx.world.services.items?.layArtifact === undefined) return null;
    const pending = this.pendingArrivals.flatMap((a) => (a.captainArt === undefined ? [] : [a.captainArt]));
    return rollCaptainArt(ctx.registry, {
      kind, schedulePeril: this.peril + this.renownStep, year, tier: sure ? CALL_GEAR_TIER : calculateGearTier(this.peril, kind, true), records: artifactRecords(ctx), pending, ...(sure ? { sure: true as const } : {}),
    }, () => ctx.world.rngFor(ARTIFACT_STREAMS.captain));
  }

  /**
   * 18 § Renown, once a day: the day's goods, trade and people, folded into their season's
   * exponential mean, plus renown earned by deeds.
   */
  private updateRenown(ctx: TickContext): void {
    const day = Math.floor(ctx.tick / TICKS_PER_DAY);
    while (this.trades.length > 0 && (this.trades[0] as [number, number])[0] <= day - RENOWN_TRADE_DAYS) this.trades.shift();
    const traded = this.trades.reduce((sum, [, marks]) => sum + marks, 0);
    // Without 13 (a threats-only world) the cached wealth stands for the goods.
    const portable = ctx.readers.has('13')
      ? ctx.readers.of<ItemsReader>('13').portableWealth(RENOWN_PORTABLE_CAP)
      : { goods: ctx.world.fortress.wealthCached, food: 0 };
    // F-17c (`18` § Renown): the population term is the dwarf population (`10`, `21`), so tame
    // animals, pets and livestock add nothing.
    this.renownParts = smoothRenown(this.renownParts, renownSample(portable, traded, dwarfPopulation(ctx)));
    this.renownVal = renownTotal(this.renownParts, this.renownEarned);
  }

  /** 08 § Habits: `ThreatsReader.dueWithin`. A kind goes out on the first day at or after its `nextTick`. */
  private dueWithin(days: number, now: Tick, entities: Pick<EntityReader, 'get'>): DueParty[] {
    const out: DueParty[] = [];
    for (const kind of ['siege', 'raid', 'ambush']) {
      const entry = this.schedule.get(kind);
      if (entry === undefined || entry.earliestTick < 0 || entry.pendingSpawnTick > 0) continue;
      const tick = Math.ceil((kind === 'raid' ? Math.max(entry.nextTick, this.raidsRestUntil(entities)) : entry.nextTick) / TICKS_PER_DAY) * TICKS_PER_DAY;
      if (tick <= now || tick > now + days * TICKS_PER_DAY) continue;
      // One due with the siege or after it waits till well after these days.
      if (kind === 'raid' && out.some((o) => o.kind === 'siege' && o.tick <= tick && tick < o.tick + (WARNING_DAYS + SIEGE_REST_DAYS) * TICKS_PER_DAY)) continue;
      // The passes are closed in winter (§ Schedule peril): nobody comes, whatever the schedule says.
      if (kind !== 'ambush' && this.peril <= 2 && seasonOf(tick + (entry.warningDays > 0 ? WARNING_DAYS * TICKS_PER_DAY : 0)) === 3) continue;
      out.push({ kind, edge: this.spec?.civEdges?.gloam ?? 'n', tick });
    }
    return out.sort((a, b) => a.tick - b.tick);
  }

  /**
   * 18 § Schedule peril: on the day renown first reaches a step, the schedule reads the rows of the
   * new peril, for good, and the rise is announced (`PerilRose`).
   */
  private stepSchedule(ctx: TickContext): void {
    const step = nextRenownStep(this.peril, this.traits, this.renownVal, this.renownStep);
    if (step <= this.renownStep) return;
    this.renownStep = step;
    applyScheduleStep(this.schedule, ctx.registry, this.peril + step, this.traits, ctx.tick, this.rng);
    ctx.emit({ type: 'PerilRose', peril: this.peril + step });
  }

  /** 18 § The answer: a camp of the goblins' struck and left standing sends a raid; a camp taken buys a quiet, less the oftener, and what it owed is off. */
  private sacked(event: GameEvent, ctx: TickContext): void {
    if (typeof event['beast'] === 'string') {
      this.beasts ??= firstBeastState(ctx, this.hall(ctx.readers));
      beastAbroad(this.beasts, { species: event['beast'], tick: ctx.tick, slain: event['standing'] === 0, robbed: (event['seen'] === true || event['out'] === true) && Number(event['loot']) > 0, out: event['out'] === true, place: String(event['place']) }, this.hall(ctx.readers), ctx);
      return;
    }
    if (event['civ'] !== 'gloam') return;
    // § Renown: the first time the hall takes a hold it is talked of like a treasure vault.
    if (event['first'] === true) {
      this.renownEarned += RENOWN_HOLD_TAKEN;
      this.renownVal = renownTotal(this.renownParts, this.renownEarned);
    }
    const answer = answerTo(event, ctx.tick, { peril: this.peril, most: mostOfRaid(ctx.registry, this.peril + this.renownStep) }, this.rng);
    const place = String(event['place']);
    if (answer === null) return;
    if ('owed' in answer) {
      this.owed.push(answer.owed);
      ctx.emit({ type: 'ReprisalOwed', place, notBefore: answer.owed.notBefore });
      return;
    }
    const owed = this.owed.length;
    this.owed = this.owed.filter((o) => o.place !== place);
    const raids = this.schedule.get('raid');
    if (raids === undefined || raids.earliestTick < 0) {
      // No raid comes to this valley but one that is owed.
      if (this.owed.length < owed) ctx.emit({ type: 'GoblinsQuiet', place, until: ctx.tick, how: 'settled' });
      return;
    }
    const until = quietUntil(this.taken, this.lull?.until, ctx.tick);
    this.taken = [...takenOfLate(this.taken, ctx.tick), ctx.tick];
    if (until === null) {
      ctx.emit({ type: 'GoblinsQuiet', place, until: ctx.tick, how: 'used' });
      return;
    }
    raids.nextTick = Math.max(raids.nextTick, until);
    this.lull = { place, until };
    ctx.emit({ type: 'GoblinsQuiet', place, until, how: 'lull' });
  }

  /** 18 § What an old hall is worth: what the choice of an aim reads of the hall. */
  private aimHall(): AimHall {
    return { peril: this.peril, renown: this.renownVal, edges: this.spec?.civEdges ?? {} };
  }

  /** The same: what its warning says of it, and that is all that is ever said of the road's paying. */
  private warnedAim({ aim, easy }: AimPlan): Record<string, unknown> {
    delete this.aims.easy;
    return aim.kind === 'road' ? { aim: 'road', people: aim.people, tile: aim.tile, ...(easy === true ? { easy } : {}) }
      : { aim: 'call', dwarfId: aim.dwarfId, name: aim.name, captain: aim.captain, ...(aim.brother === true ? { brother: true } : {}) };
  }

  /** The same: the dwarf who killed a captain of theirs is remembered by an old hall's goblins. */
  private slewCaptain(by: EntityId, ctx: TickContext): void {
    if (!isOldHall(this.aimHall()) || !ctx.world.entities.has(by, C.Attributes) || ctx.world.entities.get(by, C.Creature)?.faction !== 'fortress') return;
    this.aims.slayers = [...(this.aims.slayers ?? []).filter((id) => id !== by), by];
  }

  /**
   * 18 § Schedule, After a siege: the tick before which no raid is warned of, 0 for none: `SIEGE_REST_DAYS` from the last siege's end,
   * and from the coming of one that is warned of or at the hall, so that one shut in for good keeps no raid away.
   */
  private raidsRestUntil(entities: Pick<EntityReader, 'get'>): Tick {
    const rest = SIEGE_REST_DAYS * TICKS_PER_DAY;
    let until = this.siegeRest ?? 0;
    for (const coming of this.pendingArrivals) if (coming.kind === 'siege') until = Math.max(until, coming.arrivalTick + rest);
    for (const id of this.readerRef?.activeParties() ?? []) {
      const party = entities.get(id, C.Party);
      if (party?.purpose === 'siege') until = Math.max(until, party.arrivedTick + rest);
    }
    return until;
  }

  /** The same: a road that nobody came out to is held again. And a siege that is over keeps the raids off for a while. */
  private raidOver(event: GameEvent, ctx: TickContext): void {
    if (ctx.world.entities.get(event['partyId'] as EntityId, C.Party)?.purpose === 'siege') this.siegeRest = ctx.tick + SIEGE_REST_DAYS * TICKS_PER_DAY;
    if (ctx.world.entities.get(event['partyId'] as EntityId, C.Party)?.aim?.kind !== 'road' || (event['outcome'] !== 'withdrew' && event['outcome'] !== 'looted')) return;
    this.aims.next = 'road';
    this.aims.easy = true;
  }

  /** 18 § The answer: the first raid owed is warned of when its day has come and nobody else is about. */
  private owedDay(ctx: TickContext): void {
    if (this.lull !== undefined && ctx.tick >= this.lull.until) this.lull = undefined;
    if (this.siegeRest !== undefined && ctx.tick >= this.siegeRest) this.siegeRest = undefined;
    const next = this.owed[0];
    const arrivalTick = ctx.tick + REPRISAL_WARNING_DAYS * TICKS_PER_DAY + 1;
    if (next === undefined || ctx.tick < Math.max(next.notBefore, this.raidsRestUntil(ctx.world.entities)) || winterShuts(this.peril, arrivalTick) || this.pendingArrivals.length > 0 || (this.readerRef?.activeParties() ?? []).length > 0) return;
    this.owed.shift();
    const edge = (this.spec?.civEdges?.gloam ?? 'n') as Edge;
    const schedulePeril = this.peril + this.renownStep;
    const caller = bonecallerCount('raid', schedulePeril, yearOf(arrivalTick)) > 0 ? { bonecaller: true as const } : {};
    const members = calculatePartyComposition('raid', next.size, this.renownVal, schedulePeril, this.traits.includes('twilight_pass'), yearOf(arrivalTick)).length;
    ctx.emit({ type: 'ThreatWarning', kind: 'raid', civ: 'gloam', sizeBand: sizeBandOf(members), edge, breakers: [], ...caller, cause: next.place });
    this.pendingArrivals.push({ kind: 'raid', civ: 'gloam', size: next.size, arrivalTick, edge, warningEmitted: true, members, breakers: [], ...caller, cause: next.place });
  }

  private processArrivalsAndSpawns(ctx: TickContext): void {
    // 1. Process pending party arrivals
    const readyArrivals: PendingArrivalState[] = [];
    const remainingArrivals: PendingArrivalState[] = [];
    for (const a of this.pendingArrivals) {
      if (a.arrivalTick <= ctx.tick) {
        readyArrivals.push(a);
      } else {
        remainingArrivals.push(a);
      }
    }
    this.pendingArrivals = remainingArrivals;

    for (const a of readyArrivals) {
      const { partyId, pendingSpawns } = arriveParty(
        ctx.world,
        ctx.registry,
        this.rng,
        a.kind,
        a.civ,
        a.size,
        a.edge,
        ctx.tick,
        this.renownVal,
        this.peril,
        this.traits.includes('twilight_pass'),
        this.peril + this.renownStep,
        a.breakers ?? this.breakersFor(a.kind, ctx.tick, a.size),
        a.captainArt === undefined ? undefined : captainArtifact(a.captainArt, artifactRecords(ctx), ctx.tick),
        a.bonecaller === true,
        a.aim,
      );
      this.pendingSpawns.push(...pendingSpawns);
      const entry = a.cause === undefined ? this.schedule.get(a.kind) : undefined;
      if (entry) {
        entry.pendingSpawnTick = 0;
      }
      const pComp = ctx.world.entities.get(partyId, C.Party);
      if (pComp) {
        if (a.wary === true) pComp.wary = true;
        sawThePyre(partyId, pComp, ctx);
        chooseGoal(pComp, ctx);
      }
    }

    // 2. Process pending creature spawns
    const readySpawns: PendingSpawnState[] = [];
    const remainingSpawns: PendingSpawnState[] = [];
    for (const s of this.pendingSpawns) {
      if (s.tick <= ctx.tick) {
        readySpawns.push(s);
      } else {
        remainingSpawns.push(s);
      }
    }
    this.pendingSpawns = remainingSpawns;

    for (const s of readySpawns) {
      // 18 § Arrival and warning: a member still to come when its party has ended does not come.
      const party = ctx.world.entities.get(s.partyId, C.Party);
      if (party === undefined || party.state === 'gone') continue;
      spawnHostileMember(
        ctx.world,
        ctx.registry,
        this.rng,
        s.partyId,
        s.species,
        s.role,
        arrivalGround(ctx.world, s.tile),
        s.gearTier,
        s.isCaptain,
      );
    }
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (this.beasts !== null && takesSeason(event)) this.beasts.held = seasonCount(ctx.tick);
    if (event.type === 'BeastLeft') {
      if (this.beasts !== null) {
        beastVisitOver(this.beasts, { species: String(event['species']), tick: ctx.tick, outcome: String(event['outcome']), took: event['took'] as BeastTook[] }, this.hall(ctx.readers), ctx.registry);
      }
    } else if (event.type === 'SpellCast') {
      if (Number(event['targetId'] ?? 0) !== 0) engageBeast(ctx, event['targetId'] as EntityId, event['casterId'] as EntityId);
    } else if (event.type === 'DayPassed') {
      this.updateRenown(ctx);
      this.stepSchedule(ctx);

      // The siege before the raid: of two that fall due on one day (the first of Spring, when winter has held both) the raid waits.
      for (const [kind, entry] of siegeFirst(this.schedule)) {
        if (entry.earliestTick < 0) continue;
        if (entry.pendingSpawnTick > 0) continue;
        if (ctx.tick < entry.nextTick) continue;
        // § Schedule, After a siege: it stays due, and comes once the days are over.
        if (kind === 'raid' && ctx.tick < this.raidsRestUntil(ctx.world.entities)) continue;
        if (kind === 'bandits' && ctx.readers.has('20') &&
          ctx.readers.of<TradeReader>('20').reputation('hillfolk') >= BANDIT_REPUTATION_LIMIT) continue;

        // Check lead time with fog
        let visMod = 100;
        if (ctx.readers.has('06')) {
          const weather = ctx.readers.of<WeatherReader>('06');
          visMod = weather.visibilityModifier();
        }
        // A kind with a warning (its rows' `warningDays` > 0: raids and sieges) is warned
        // `WARNING_DAYS` ahead (18 § Arrival and warning, T-1416); fog shortens it.
        const leadTicks = entry.warningDays > 0
          ? Math.floor((WARNING_DAYS * TICKS_PER_DAY * visMod) / 100)
          : 0;

        // Raids and sieges never come in winter at a region peril <= 2 (passes are closed), whatever
        // renown makes of the schedule (§ Schedule peril).
        if ((kind === 'raid' || kind === 'siege') && this.peril <= 2) {
          const arrivalSeason = seasonOf(ctx.tick + leadTicks);
          if (arrivalSeason === 3) continue;
        }

        // 18 § What an old hall is worth: a raid may have something of its own to come for, and wait for its day.
        const chosen = kind === 'raid' ? chooseAim(ctx, this.aimHall(), this.aims, () => ctx.world.rngFor(AIM_STREAM)) : null;
        if (chosen !== null && 'until' in chosen) {
          entry.nextTick = chosen.until;
          continue;
        }

        const civ = kind === 'bandits' ? 'hillfolk' : 'gloam';
        const edge = chosen?.edge ?? (this.spec?.civEdges?.[civ as 'gloam' | 'hillfolk'] ?? 'n') as Edge;
        const size = calculatePartySize(entry.base, entry.perRenown, entry.max, this.renownVal);

        if (entry.warningDays > 0) {
          // 18 § Siege breakers: the roles that come are fixed when the warning names them.
          const breakers = chosen?.aim.kind === 'road' ? [] : this.breakersFor(kind, ctx.tick, size);
          const lead = chosen === null ? leadTicks : chosen.days * TICKS_PER_DAY;
          // 18 § Arrival and warning: the band counts every member that comes, those on top of
          // `size` (captains, trollkin, hexers, breakers) too.
          const year = yearOf(ctx.tick + lead + 1);
          // 25 § Hexers, Who comes: the peril brings a bone-caller, or the bodies that lie in the open today do.
          const schedulePeril = this.peril + this.renownStep;
          const bodies = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').bodiesInTheOpen() : 0;
          const callers = bonecallerCount(kind, schedulePeril, year, bodies);
          const caller = callers > 0 ? { bonecaller: true as const } : {};
          const members = calculatePartyComposition(kind, size, this.renownVal, schedulePeril,
            this.traits.includes('twilight_pass'), year, breakers, callers).length;
          const sizeBand = sizeBandOf(members);
          const wary = this.heardOfTraps.has(civ) && (kind === 'raid' || kind === 'siege') ? { wary: true as const } : {};
          // The edge as its id (`n`); the announcement words it (`ui.edge.side.<edge>`).
          ctx.emit({
            type: 'ThreatWarning',
            kind,
            civ,
            sizeBand,
            edge,
            breakers,
            ...caller,
            ...wary,
            ...(chosen === null ? {} : this.warnedAim(chosen)),
          });
          if (caller.bonecaller === true) {
            const drawn = bonecallerCount(kind, schedulePeril, year) === 0 ? { drawn: true as const } : {};
            ctx.emit({ type: 'BonecallerWarned', kind, edge, bodies, ...drawn });
          }
          const art = this.captainArtFor(kind, year, ctx, chosen?.aim.kind === 'call');
          if (art !== null) ctx.emit({ type: 'CaptainArtifactWarned', kind, edge, ...captainArtSeen(ctx.registry, art, artifactRecords(ctx)) });

          entry.pendingSpawnTick = ctx.tick + lead + 1;
          this.pendingArrivals.push({
            kind,
            civ,
            size,
            arrivalTick: entry.pendingSpawnTick,
            edge,
            warningEmitted: true,
            members,
            ...(breakers.length > 0 || chosen !== null ? { breakers } : {}),
            ...caller,
            ...wary,
            ...(art === null ? {} : { captainArt: art }),
            ...(chosen === null ? {} : { aim: chosen.aim }),
          });
          if (chosen !== null) this.aims.last = chosen.aim.kind;

          // Roll next interval
          const intervalDays = this.rng.int(entry.intervalMin, entry.intervalMax);
          entry.nextTick = ctx.tick + intervalDays * TICKS_PER_DAY;
        } else {
          // Immediate arrival
          this.pendingArrivals.push({
            kind,
            civ,
            size,
            arrivalTick: ctx.tick,
            edge,
            warningEmitted: false,
          });

          // Roll next interval
          const intervalDays = this.rng.int(entry.intervalMin, entry.intervalMax);
          entry.nextTick = ctx.tick + intervalDays * TICKS_PER_DAY;
        }
      }

      this.owedDay(ctx);
      beastDayOver(ctx);
      this.beasts = beastDay(this.beasts, this.hall(ctx.readers), ctx);
      this.processArrivalsAndSpawns(ctx);
      dailyCavernRespawn(ctx, this.rng, this.traits, this.monsterInfo, this.webs);
      spinSpiderWebs(ctx, this.monsterInfo, this.webs);
      if (this.webs.size > 0) gatherWebs(ctx, this.webs, this.monsterInfo);
    } else if (event.type === 'RaidersShutIn') {
      if (event['what'] !== 'kept') return;
      this.renownEarned += RENOWN_WORD_KEPT;
      this.renownVal = renownTotal(this.renownParts, this.renownEarned);
    } else if (event.type === 'RaidEnded') {
      this.raidOver(event, ctx);
    } else if (event.type === 'GraveRobbed') {
      this.graves.push(...graveRobbed(ctx, event));
    } else if (event.type === 'PlaceSacked') {
      this.sacked(event, ctx);
    } else if (event.type === 'HourPassed') {
      this.processArrivalsAndSpawns(ctx);
      const weather = ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06') : undefined;
      const isDaylight = weather ? weather.isDaylight() : (ctx.readers.calendar.hour >= 6 && ctx.readers.calendar.hour < 18);
      const night = { ctx, rng: this.rng, renown: this.renownVal };
      this.mist ??= startMist(night);
      const mist = this.mist;
      handleRisingsHour(
        {
          ...night, traits: this.traits, arrivalEdge: this.spec?.arrivalEdge ?? 'n',
          ...(mist === null ? {} : { mist: () => mistRises(mist, night) }),
        },
        this.wasDaylight, isDaylight,
      );
      if (mist !== null && this.wasDaylight && !isDaylight) mistDusk(mist, night);
      if (mist !== null && !this.wasDaylight && isDaylight) mistDawn(mist, night);
      if (this.revenant !== null) handleRevenantHour(ctx, this.revenant, this.wasDaylight, isDaylight);
      if (this.graves.length > 0) this.graves = gravesHour(ctx, this.graves, this.wasDaylight, isDaylight);
      markedAway(ctx);
      if (this.wasDaylight && !isDaylight) beastsAtDusk(ctx);
      if (!this.wasDaylight && isDaylight) beastsAtSunrise(ctx);
      markedHour(this.beasts, ctx);
      this.wasDaylight = isDaylight;
      humOfTheHidden(ctx);
      leftInFrost(ctx);
      if (this.keptOut.size > 0) this.keepOutHour(ctx);
    } else if (event.type === 'Embarked') {
      this.revenant = meetRevenant(ctx, this.traits);
    } else if (event.type === 'RemainsBuried') {
      if (this.revenant?.state === 'unburied' && event['itemId'] === this.revenant.skullId) this.revenant.state = 'buried';
      // 18 § Mist nights: a bog body buried is the mere's no more; one destroyed any other way is gone.
      if (this.mist !== null) buryBody(this.mist, event['itemId'] as EntityId, ctx);
    } else if (event.type === 'ItemDestroyed') {
      if (event['id'] === this.revenant?.skullId) this.skullSold = skullLost(ctx, this.revenant as RevenantState, String(event['reason']));
      if (this.mist !== null && event['reason'] !== 'buried') loseBody(this.mist, event['id'] as EntityId, ctx);
    } else if (event.type === 'CaravanDeparted') {
      if (this.skullSold && this.revenant !== null) ctx.emit({ type: 'RevenantGone', name: this.revenant.name, reason: 'sold', civ: event['civ'] });
      this.skullSold = false;
    } else if (event.type === 'CavernBreached') {
      const tier = event['cavern'] as number;
      clearTheBreach(ctx, this.rng, tier, event['tile'] as TileIndex, this.monsterInfo);
      settleHallPiece(ctx, this.rng, tier, event['tile'] as TileIndex, event['open'] !== false, true, this.monsterInfo);
      wakeCavernMonsters(ctx.world, tier, this.monsterInfo, reachOf(ctx));
    } else if (event.type === 'CavernOpened') {
      // Its first way in: one that has been open before has had its own.
      if (event['first'] === true) settleHallPiece(ctx, this.rng, event['cavern'] as number, event['tile'] as TileIndex, true, false, this.monsterInfo);
    } else if (event.type === 'Blasted') {
      wakeNearBlast(ctx.world, event['tile'] as TileIndex, this.monsterInfo, breachedOf(ctx), reachOf(ctx));
      // T-826: a blast that holds a lit Gloam charge's face spends it.
      powderBlasted(Array.isArray(event['tiles']) ? (event['tiles'] as TileIndex[]) : [], ctx);
    } else if (event.type === 'VaultOpened') {
      // 18 § Renown: a treasure vault's riches are talked of: renown rises by `RENOWN_TREASURE_VAULT`, for good.
      if (event['kind'] === 'treasure') {
        this.renownEarned += RENOWN_TREASURE_VAULT;
        this.renownVal = renownTotal(this.renownParts, this.renownEarned);
      }
      const centre = typeof event['centre'] === 'number' ? event['centre'] : event['tile'] as TileIndex;
      // 18 § Cavern monsters: a king's tomb's guardian wakes on its tomb.
      if (event['kind'] === 'tomb' && typeof event['species'] === 'string') spawnVaultGuardian(ctx.world, ctx.registry, event['species'], centre, this.monsterInfo);
      // 18 § The Deep: a Hollow vault's pressure, and the Hollow coming up inside it.
      if (event['kind'] === 'hollow') openHollowVault(centre, ctx, this.deepsilverTiles, this.deepState, this.hollowBorn);
    } else if (event.type === 'BarrowOpened') {
      // 18 § Cavern monsters: a barrow's keeper wakes; it lies down when its goods are back, and is up again when they are not.
      raiseKeeper(ctx, ctx.registry, event['barrow'] as number, event['centre'] as TileIndex, this.monsterInfo);
    } else if (event.type === 'BarrowQuieted' || event.type === 'BarrowDisturbed') {
      settleKeeper(ctx, event['barrow'] as number, event.type === 'BarrowQuieted');
    } else if (event.type === 'TradeCompleted') {
      // 18 § Renown: traders talk of what the fortress traded, both ways, for `RENOWN_TRADE_DAYS`.
      const marks = (event['givenValue'] as number) + (event['receivedValue'] as number);
      if (marks > 0) this.trades.push([Math.floor(ctx.tick / TICKS_PER_DAY), marks]);
    } else if (event.type === 'EntitiesMoved') {
      const moves = event['moves'] as [EntityId, TileIndex, TileIndex][];
      for (const [id, tile] of handleWebEntangle(ctx, moves)) this.webHeld = heldInWeb(ctx, id, tile, this.webHeld, this.monsterInfo);
    } else if (event.type === 'CreatureDied' || event.type === 'CreatureUnconscious') {
      const cId = event['id'] as EntityId;
      if (event.type === 'CreatureDied') {
        const beast = this.monsterInfo.delete(cId);
        // § Cavern monsters, Keep out: the last beast about is dead.
        if (beast && this.keptOut.size > 0) for (const c of [...this.keptOut.keys()].sort((a, b) => a - b)) if (this.aboutCavern(ctx, c).length === 0) this.freeCavern(c, 'gone', ctx);
        this.hollowBorn.delete(cId);
        if (this.revenant !== null) revenantDied(ctx, this.revenant, event);
        if (this.graves.length > 0) this.graves = graveWalkerDied(ctx, this.graves, cId, event);
      }
      let partyId = 0;
      const H = ctx.world.entities.get(cId, C.Hostile);
      if (H && H.partyId !== 0) {
        partyId = H.partyId;
      } else {
        for (const pId of ctx.world.entities.with(C.Party)) {
          const P = ctx.world.entities.get(pId, C.Party);
          if (P && P.members.includes(cId)) {
            partyId = pId;
            break;
          }
        }
      }
      if (event.type === 'CreatureDied') beastKilled(ctx, Number(event['killerId'] ?? 0), event['faction'], event['species']);
      if (event.type === 'CreatureDied' && H?.keeper !== undefined && H.home !== undefined) {
        ctx.emit({ type: 'BarrowUnkept', barrow: H.keeper.barrow, tile: H.home });
      }
      // 18 § Siege breakers, the catapult: one smashed leaves its wreck.
      if (event.type === 'CreatureDied') engineSmashed(cId, H, event['tile'] as TileIndex, ctx);
      if (event.type === 'CreatureDied' && ctx.world.entities.alive(cId) &&
          ctx.world.entities.has(cId, C.Creature) &&
          !ctx.world.entities.has(cId, C.Attributes) &&
          !ctx.world.entities.has(cId, C.Tame) &&
          !ctx.world.entities.has(cId, C.Wild)) {
        ctx.world.entities.destroy(cId);
      }
      if (partyId !== 0) {
        const P = ctx.world.entities.get(partyId, C.Party);
        if (P) {
          if (P.purpose === BEAST_KIND && event.type === 'CreatureDied') dropSack(P, event['tile'] as TileIndex, ctx, () => ctx.world.rngFor(BEAST_STREAM));
          if (event.type === 'CreatureDied' && P.captainIds?.includes(cId) === true && this.ownTrap(Number(event['killerId'] ?? 0), ctx)) this.heardOfTraps.add(P.civ);
          if (event.type === 'CreatureDied' && P.captainIds?.includes(cId) === true && P.civ === 'gloam') this.slewCaptain(Number(event['killerId'] ?? 0), ctx);
          if (event.type === 'CreatureDied') releaseStolenAnimals(cId, event['tile'] as TileIndex, P, ctx);
          if (event.type === 'CreatureDied' && event['mistake'] === undefined) {
            const killer = Number(event['killerId'] ?? 0) as EntityId;
            if (this.ownTrap(killer, ctx)) noteTrap(P, killer, ctx);
            else noteBlow(P, killer, ctx);
          }
          // 18 § Morale: a member killed or downed costs its party morale (its worst counts once).
          if (H !== undefined && event.type === 'CreatureDied') countCasualty(P, H, 'dead', ctx.tick, killPercent(ctx, Number(event['killerId'] ?? 0)));
          else if (H !== undefined) countCasualty(P, H, 'down', ctx.tick);
          checkPartyCasualties(partyId, P, ctx);
        }
      } else if (event['faction'] === 'fortress' || ctx.world.entities.get(cId, C.Creature)?.faction === 'fortress') {
        if (event.type === 'CreatureDied') animalFelled(ctx, cId, Number(event['killerId'] ?? 0));
        steadyPartiesThatFelled(ctx, cId, event.type === 'CreatureDied' ? Number(event['killerId'] ?? 0) : 0);
      }
    } else if (event.type === 'SummonTurned') {
      // 25 § Summons: a turned summon is Hollow-born from the tile it came through on, and comes through hidden.
      const id = event['id'] as EntityId;
      const pos = ctx.world.entities.get(id, C.Position);
      if (pos !== undefined) spawnedHollowBorn(ctx, id, ctx.world.map.index(pos.x, pos.y, pos.z), this.hollowBorn, true);
    } else if (event.type === 'DeepsilverMined') {
      const tile = event['tile'] as TileIndex;
      handleDeepsilverMined(tile, ctx, this.deepsilverTiles, this.deepState, this.hollowBorn);
    } else if (event.type === 'DeepsilverWorked') {
      handleDeepsilverWorked(Number(event['amount']), event['tile'] as TileIndex, ctx, this.deepsilverTiles, this.deepState, this.hollowBorn);
    } else if (event.type === 'SentryCalled') {
      if (event['cause'] === 'hidden') spottedBySentry(event['targetId'] as EntityId, ctx);
    } else if (event.type === 'TrapTriggered') {
      const cId = event['creatureId'] as EntityId;
      if (typeof cId === 'number') {
        const H = ctx.world.entities.get(cId, C.Hostile);
        if (H) {
          // 18 § Great beasts: a trap that hits it engages it, as a blow does.
          if (H.role === BEAST_KIND && event['outcome'] === 'hit') engageBeast(ctx, cId, 0);
          const P = H.partyId !== 0 ? ctx.world.entities.get(H.partyId, C.Party) : undefined;
          // 18 § Party AI: what the one in the cage had taken lies on the trap; the cage holds him alone.
          const trap = event['outcome'] === 'caged' ? ctx.world.entities.get(event['trapId'] as EntityId, C.Building) : undefined;
          if (P !== undefined && trap !== undefined) {
            dropLoot(cId, P, trap.origin, ctx);
            releaseStolenAnimals(cId, trap.origin, P, ctx);
          }
          if (P?.purpose === 'ambush') {
            // 19 marks the trap victim spotted before delivering this event.
            springAmbush(H.partyId, P, ctx, cId);
          } else if (H.stealthed) {
            H.stealthed = false;
            H.spotted = true;
            if (P?.purpose === 'thief') {
              ctx.emit({ type: 'ThiefSpotted', id: cId });
              if (P.state !== 'retreat') P.stateSince = ctx.tick;
              P.state = 'retreat';
              P.outcome = P.loot.length > 0 || (P.escapedLootCount ?? 0) > 0 ? 'looted' : 'withdrew';
            }
          }
          // 18 § Party AI, Retreat: a caged member is a casualty at once, as a death or a fall is.
          // 18 § Morale: a trap that springs and does not miss shakes the party.
          if (P !== undefined) {
            const outcome = event['outcome'];
            const own = this.ownTrap(Number(event['trapId'] ?? 0), ctx) ? Number(event['trapId']) : 0;
            if (outcome !== 'miss' && outcome !== 'parried' && outcome !== 'blocked') shakeByTrap(P, own);
            if (outcome === 'caged' && P.captainIds?.includes(cId) === true && own !== 0) this.heardOfTraps.add(P.civ);
            if (own !== 0 && (outcome === 'hit' || outcome === 'caged')) noteTrap(P, own, ctx);
            if (outcome === 'caged') countCasualty(P, H, 'caged', ctx.tick);
            checkPartyCasualties(H.partyId, P, ctx);
          }
        }
      }
    } else if (event.type === 'DamageDealt' || event.type === 'BurnDamage') {
      const struck = event.type === 'DamageDealt';
      if (!struck || event['damageType'] === 'ember' || event['damageType'] === 'burn') beastCatches(ctx, Number(event[struck ? 'defenderId' : 'id']) as EntityId, struck);
    } else if (event.type === 'AttackResolved') {
      if (this.graves.length > 0) graveStruck(ctx, this.graves, event['defenderId'] as EntityId);
      rouseKeeper(ctx, event['attackerId'] as EntityId, event['defenderId'] as EntityId);
      engageBeast(ctx, event['defenderId'] as EntityId, event['attackerId'] as EntityId);
      strikeBackAtTrader(ctx, event['defenderId'] as EntityId, event['attackerId'] as EntityId);
      truceStruck(ctx, event['defenderId'] as EntityId, event['attackerId'] as EntityId);
      // 18 § What an old hall is worth: a blow at one of a party that holds its hand, hit or miss; one gone astray is none.
      const party = ctx.world.entities.get(event['defenderId'] as EntityId, C.Hostile)?.partyId ?? 0;
      if (party !== 0 && event['aimedAt'] === undefined) breakTruce(party, ctx.world.entities.get(party, C.Party), event['attackerId'] as EntityId, event['defenderId'] as EntityId, ctx);
      // 18 § Morale: a hit from one of its own (a careless archer's arrow) shakes the party.
      if (event['outcome'] !== 'hit') return;
      beastDived(ctx, event['attackerId'] as EntityId);
      pointMade(ctx, event['attackerId'] as EntityId);
      if (Number(event['amount']) > 0) cavernDrewBlood(ctx, event['attackerId'] as EntityId, event['defenderId'] as EntityId, this.peril, this.monsterInfo);
      // T-826: a blow on a powder crew's packer at work may set its charge off.
      powderHit(event['defenderId'] as EntityId, ctx);
      const a = ctx.world.entities.get(event['attackerId'] as EntityId, C.Hostile);
      const d = ctx.world.entities.get(event['defenderId'] as EntityId, C.Hostile);
      const struck = d === undefined || d.partyId === 0 || event['aimedAt'] !== undefined || !(Number(event['amount']) > 0) ? undefined : ctx.world.entities.get(d.partyId, C.Party);
      if (struck !== undefined) noteBlow(struck, event['attackerId'] as EntityId, ctx);
      if (a === undefined || d === undefined || a.partyId === 0 || a.partyId !== d.partyId) return;
      const P = ctx.world.entities.get(a.partyId, C.Party);
      if (P !== undefined) {
        shakeByOwnFire(P);
        checkPartyCasualties(a.partyId, P, ctx);
      }
    } else if (event.type === 'DoorBroken' || event.type === 'WallBroken') {
      const doorId = event['id'] as EntityId;
      for (const m of ctx.world.entities.with(C.Hostile)) {
        const H = ctx.world.entities.get(m, C.Hostile);
        if (H && H.breakingDoorId === doorId) {
          H.breakingDoorId = 0;
          H.breakingSince = 0;
        }
      }
      lineBroken(ctx);
    } else if (event.type === 'LockPicked' || event.type === 'TunnelBroke' || event.type === 'PowderBlown') {
      lineBroken(ctx);
    } else if (event.type === 'AlertLocksCleared') {
      lineOpened(ctx);
    } else if (event.type === 'BuildingStateChanged') {
      if (this.openedByHall(event['id'] as EntityId, String(event['state']), ctx)) lineOpened(ctx);
    } else if (event.type === 'BuildingRemoved') {
      // One taken apart is a way opened too; one that was broken says so next (`DoorBroken`), with a broken line's own rule.
      if (ctx.registry.table<{ id: string; tags?: readonly string[] }>('buildings').byId(String(event['buildingType']))?.tags?.some((tag) => tag === 'door' || tag === 'hatch' || tag === 'blocks_fluid') === true) lineOpened(ctx);
    } else if (event.type === 'TilesChanged') {
      // 18 § Cavern monsters: a dug tile that joins a sealed pocket to the halls heralds its monsters.
      heraldReached(ctx, this.monsterInfo, Array.isArray(event['tiles']) ? event['tiles'] as TileIndex[] : []);
      for (const pId of ctx.world.entities.with(C.Party)) {
        const P = ctx.world.entities.get(pId, C.Party);
        // A party whose own walk failed is not sent back by any terrain change (18 § Loiter): the
        // labels may join what its movers cannot pass, and each retry would restart its loiter time.
        if (P && P.purpose !== BEAST_KIND && (P.state === 'approach' || P.state === 'loiter') && P.walkUnreachable !== true) {
          const wasUnreachable = P.goalUnreachable === true;
          const previousGoal = P.goalTile;
          chooseGoal(P, ctx);
          if (P.goalTile !== previousGoal) delete P.goalIdleSince;
          if (P.state === 'loiter' && wasUnreachable && !P.goalUnreachable) wayFound(P, ctx);
        }
      }
    }
  }

  /**
   * 18 § Party AI, Loiter: the hall has opened or unlocked a door, a hatch or a floodgate, or let a bridge down. The doors
   * an alert's end opens come as `AlertLocksCleared`: the `open` that 14 gives each of them says so at a raised alert too.
   */
  private openedByHall(id: EntityId, state: string, ctx: TickContext): boolean {
    if (state !== 'open' && state !== 'no_pets' && state !== 'lock_on_alert' && state !== 'lowered') return false;
    const b = ctx.world.entities.get(id, C.Building);
    if (b === undefined || (state === 'open' && b.mode === 'lock_on_alert')) return false;
    return ctx.readers.of<BuildingsReader>('14').mechanismState(id) !== 'locked';
  }

  /** Who is about in cavern `n`: its own monsters, wherever they walk, and those of another cavern that stand in it; none that a trainer has won over. Ascending. */
  private aboutCavern(ctx: KeepOutView, n: number): EntityId[] {
    const of: EntityId[] = [];
    for (const [id, { tier }] of this.monsterInfo) {
      const creature = this.entities.get(id, C.Creature);
      if (creature === undefined || (creature.cagedIn ?? 0) !== 0 || creature.faction === 'fortress' || tier <= 0) continue;
      if (tier === n || cavernOf(ctx, id) === n) of.push(id);
    }
    return aboutIn(ctx, of.sort((a, b) => a - b));
  }

  /** The beasts that the caverns kept out of now are kept out of for, ascending. */
  private keptBeasts(ctx: KeepOutView): EntityId[] {
    return [...new Set([...this.keptOut.keys()].flatMap((n) => this.aboutCavern(ctx, n)))].sort((a, b) => a - b);
  }

  /** § Cavern monsters, Keep out: the ground of the beasts kept away from, for 22's paths and 10's food and drink; null while there is none. */
  keptBeastGround(): ReadonlySet<TileIndex> | null {
    return this.readerRef?.keptBeastGround() ?? null;
  }

  /** § Cavern monsters, Keep out: nobody goes to a cavern until what is about there is gone; or they do again. */
  private keepOutOf(cmd: Command, ctx: TickContext): CommandResult {
    const cavern = cmd['cavern'];
    const on = cmd['on'];
    if (typeof on !== 'boolean') return reject('bad_setting');
    if (typeof cavern !== 'number' || this.keptOut.has(cavern) === on) return reject('not_found');
    if (!on) {
      this.freeCavern(cavern, 'lifted', ctx);
      return OK;
    }
    const about = this.aboutCavern(ctx, cavern);
    if (about.length === 0) return reject('not_found');
    const tiles = this.shutOff(ctx, cavern);
    if (tiles.size === 0) return reject('not_found');
    this.keptOut.set(cavern, tiles);
    this.upMemo = null;
    this.groundMemo = null;
    ctx.emit({ type: 'CavernKeptOut', cavern, id: about[0] as EntityId });
    this.tellCutOff(ctx, true);
    return OK;
  }

  /** The cavern is open to the hall again: `gone` with the last beast that was about, or `lifted` by the player. */
  private freeCavern(cavern: number, how: 'gone' | 'lifted', ctx: TickContext): void {
    this.keptOut.delete(cavern);
    this.upMemo = null;
    this.groundMemo = null;
    for (const id of this.cavernMonsters(cavern)) delete ctx.world.entities.get(id, C.Hostile)?.strayed;
    ctx.emit({ type: 'CavernFreed', cavern, how });
  }

  /** Each hour: what is kept out of ends with the beast, and else is looked at as the map stands now. */
  private keepOutHour(ctx: TickContext): void {
    for (const cavern of [...this.keptOut.keys()].sort((a, b) => a - b)) {
      if (this.aboutCavern(ctx, cavern).length === 0) this.freeCavern(cavern, 'gone', ctx);
      else this.keptOut.set(cavern, this.shutOff(ctx, cavern));
    }
    this.tellStrays(ctx);
    this.tellCutOff(ctx);
    this.upMemo = null;
  }

  /** One of a cavern that is kept out of has gone into another that is not: the player is told, once for each such cavern, with the key that shuts it too. */
  private tellStrays(ctx: TickContext): void {
    for (const id of this.keptBeasts(ctx)) {
      const at = cavernOf(ctx, id);
      const minds = ctx.world.entities.get(id, C.Hostile);
      if (at === 0 || minds === undefined || this.keptOut.has(at) || minds.strayed === at) continue;
      minds.strayed = at;
      ctx.emit({ type: 'MonsterSpawned', id, cavern: at, how: 'came' });
    }
  }

  /**
   * A wounded dwarf in a cavern that is kept out of, whom nobody can fetch but past the beasts: the player is told, once a day for each,
   * and who is with it. Where others wait below too the line of the word itself (`word`) is left to the hour, until one of them is there.
   */
  private tellCutOff(ctx: TickContext, word = false): void {
    if (this.keptOut.size === 0 || this.readerRef === null) return;
    for (const id of ctx.world.entities.with(C.Patient, C.Brain)) {
      const patient = ctx.world.entities.get(id, C.Patient);
      const p = ctx.world.entities.get(id, C.Position);
      if (patient === undefined || p === undefined || ctx.world.entities.get(id, C.Body)?.conscious !== false || (patient.cutOffTold !== undefined && ctx.tick - patient.cutOffTold < TICKS_PER_DAY)) continue;
      const at = ctx.world.map.index(p.x, p.y, p.z);
      if (!this.readerRef.keptOut(at) || this.readerRef.wayClear(at)) continue;
      const binds = ctx.readers.of<JobsReader>('11').byKey(`stop_bleeding:${id}`);
      const friendId = binds !== undefined && binds.workerId !== 0 ? binds.workerId : heldBy(ctx.readers, id);
      if (friendId === 0 && (word || ctx.tick - patient.admittedTick < TICKS_PER_HOUR) && this.othersBelow(ctx, id)) continue;
      patient.cutOffTold = ctx.tick;
      ctx.emit({ type: 'WoundedCutOff', dwarfId: id, ...(friendId === 0 ? {} : { friendId }) });
    }
  }

  /** Whether another dwarf on its feet is in a cavern that is kept out of. */
  private othersBelow(ctx: TickContext, id: EntityId): boolean {
    return ctx.world.entities.with(C.Brain, C.Position).some((other) => {
      const p = ctx.world.entities.get(other, C.Position);
      return other !== id && p !== undefined && !ctx.world.entities.has(other, C.Patient) && ctx.world.entities.get(other, C.Body)?.conscious !== false && this.readerRef?.keptOut(ctx.world.map.index(p.x, p.y, p.z)) === true;
    });
  }

  /**
   * The tiles a cavern shuts off ({@link shutOffBy}), walked again only once a walk or the hearth has changed: with three
   * caverns kept out of, the walks of a grown hall held one tick of every hour for 60 ms. With a change that the walks have
   * not taken up yet it is always walked, so that the answer is the same whoever asked before.
   */
  private shutOff(ctx: KeepOutView, cavern: number): ReadonlySet<TileIndex> {
    const { map } = ctx.world;
    for (let c = 0; c < map.chunkCount; c += 1) if (map.chunk(c)?.dirtyPath === true) return new Set(shutOffBy(ctx, cavern));
    const key = `${ctx.readers.pathing.connectivityRevision()}|${hearthSide(ctx) ?? -1}`;
    const memo = this.shutMemo.get(cavern);
    if (memo?.key === key) return memo.tiles;
    const tiles = new Set(shutOffBy(ctx, cavern));
    this.shutMemo.set(cavern, { key, tiles });
    return tiles;
  }

  private keepOutReader(ctx: InitContext): KeepOutLook {
    const kept = (): readonly number[] => [...this.keptOut.keys()].sort((a, b) => a - b);
    const ways = (): WaysUp => new WaysUp(ctx, this.keptOut.values(), this.keptBeasts(ctx));
    const now = (): WaysUp => {
      const tick = ctx.world.calendar.tick;
      if (this.upMemo?.tick !== tick) this.upMemo = { tick, ways: ways() };
      return this.upMemo.ways;
    };
    const has = (tile: TileIndex): boolean => CAVERN_BANDS.some((_, n) => this.keptOut.get(n + 1)?.has(tile) === true);
    return {
      about: (n) => this.aboutCavern(ctx, n),
      caverns: kept,
      has,
      shutOff: (n) => this.keptOut.get(n) ?? this.shutOff(ctx, n),
      wayUp: (from) => now().leg(from),
      wayClear: (from) => this.keptOut.size === 0 || now().leads(from),
      // Asked for by the screen: kept apart from what the tick reads, so that who looks changes nothing.
      cutOff: (tiles) => {
        if (tiles.length === 0 || this.keptOut.size === 0) return [];
        const key = `${ctx.world.calendar.tick}|${this.entities.revision(C.Position)}|${ctx.readers.pathing.connectivityRevision()}|${kept().join()}`;
        if (this.seenWays?.key !== key) this.seenWays = { key, ways: ways() };
        const seen = this.seenWays.ways;
        return tiles.filter((t) => !seen.leads(t));
      },
      beastGround: () => {
        if (this.keptOut.size === 0) return null;
        const key = `${ctx.world.calendar.tick}|${this.entities.revision(C.Position)}|${ctx.readers.pathing.connectivityRevision()}`;
        if (this.groundMemo?.key !== key) {
          const ground = new Set<TileIndex>();
          for (const id of this.keptBeasts(ctx)) addGroundOf(ctx, id, ground);
          this.groundMemo = { key, ground: ground.size === 0 ? null : ground };
        }
        return this.groundMemo.ground;
      },
    };
  }

  /** 18 § Party AI, Shut in: the hall's answer to raiders who offer to pay their way out. */
  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    if (cmd.type === 'KeepOutOfCavern') return this.keepOutOf(cmd, ctx);
    if (cmd.type !== 'AnswerRaiders') return reject('not_found');
    const answer = cmd['answer'];
    if (answer !== 'yes' && answer !== 'no') return reject('bad_setting');
    const partyId = cmd['partyId'];
    const P = typeof partyId === 'number' && ctx.world.entities.alive(partyId) ? ctx.world.entities.get(partyId, C.Party) : undefined;
    if (P === undefined || !offerStands(P, ctx.tick)) return reject('not_found');
    answerOffer(P, answer === 'yes', ctx);
    return OK;
  }

  override tick(ctx: TickContext): void {
    for (const id of ctx.world.entities.with(C.Party)) {
      const party = ctx.world.entities.get(id, C.Party);
      if (party?.state === 'gone' && ctx.tick - party.stateSince >= PARTY_HISTORY_DAYS * TICKS_PER_DAY) forgetParty(id, ctx);
    }
    this.processArrivalsAndSpawns(ctx);
    // One whose lair our raid is on its way to waits at home for it.
    if (this.beasts?.coming !== undefined && this.hall(ctx.readers).abroad !== this.beasts.coming.species) beastArrives(this.beasts, ctx);
    // T-826: a Gloam charge whose fuse burns is watched for water.
    for (const id of ctx.world.entities.with(C.Party)) {
      const party = ctx.world.entities.get(id, C.Party);
      if (party?.breach?.[POWDER_ROLE] !== undefined) powderWatch(id, party, ctx);
    }
    // 18 § Siege breakers, ladders: a fortress dwarf at a raised ladder's head pushes it down.
    watchLadders(ctx);
    stepThreatMembers(ctx);
    if (this.revenant !== null) prowl(ctx, this.revenant);
    if (this.graves.length > 0) this.graves = this.graves.filter((d) => graveWalks(ctx, d));
    stepCavernMonsters(ctx, this.rng, this.monsterInfo);
    stepHollowBorn(ctx, this.hollowBorn, this.hollowDoors);
    checkHollowWave(ctx, this.deepsilverTiles, this.deepState, this.hollowBorn);
    if (isDue(ctx.tick, THREATS_CADENCE, THREATS_PHASE)) {
      stepThreatParties(ctx);
      watchWrecks(ctx);
      watchBeastFires(ctx);
    }
  }

  serialize(): ThreatsStateV1 {
    const schedEntries: [string, { nextTick: number; earliestTick: number; pendingSpawnTick: number }][] = [];
    for (const [k, e] of this.schedule) {
      schedEntries.push([k, { nextTick: e.nextTick, earliestTick: e.earliestTick, pendingSpawnTick: e.pendingSpawnTick }]);
    }

    const cavernSpawnCounts: [number, number][] = [];
    const speciesTable = this.registry?.table<{ id: string }>('creatures');
    if (speciesTable) {
      const speciesCounts = new Map<number, number>();
      for (const [id, info] of this.monsterInfo) {
        if (this.entities.alive(id) && (this.entities.get(id, C.Creature)?.cagedIn ?? 0) === 0) {
          const idx = speciesTable.index(info.species);
          if (idx >= 0) {
            speciesCounts.set(idx, (speciesCounts.get(idx) ?? 0) + 1);
          }
        }
      }
      for (const [sp, c] of speciesCounts) {
        cavernSpawnCounts.push([sp, c]);
      }
    }

    // T-1450: the monsters' cavern, lair and return clock in their own (spawn) order; the species is the creature's.
    const cavernMonsters: [EntityId, number, TileIndex, number][] = [];
    for (const [id, info] of this.monsterInfo) {
      if (this.entities.alive(id)) cavernMonsters.push([id, info.tier, info.lairTile, info.noTargetTicks]);
    }

    return {
      stateVersion: 1,
      schedule: schedEntries,
      renown: this.renownVal,
      ...(this.renownStep > 0 ? { renownStep: this.renownStep } : {}),
      ...(this.renownEarned > 0 ? { renownEarned: this.renownEarned } : {}),
      ...(this.rockgnawYear > 0 ? { rockgnawYear: this.rockgnawYear } : {}),
      ...(this.heardOfTraps.size > 0 ? { heardOfTraps: [...this.heardOfTraps].sort() } : {}),
      ...(this.renownParts !== null ? { renownParts: { ...this.renownParts } } : {}),
      ...(this.trades.length > 0 ? { trades: this.trades.map(([d, m]): [number, number] => [d, m]) } : {}),
      deepsilverTiles: [...this.deepsilverTiles],
      cavernSpawnCounts,
      ...(cavernMonsters.length > 0 ? { cavernMonsters } : {}),
      // A web gathered (09) is gone from the map; only the webs still spun are kept.
      webs: Array.from(this.webs.entries()).filter(([tile]) => this.webMap?.hasFlag(tile, TileFlag.Web) !== false),
      namedCaptains: [],
      ...(this.owed.length > 0 ? { owed: this.owed.map((o) => ({ ...o })) } : {}),
      ...(this.lull === undefined ? {} : { lull: { ...this.lull } }),
      ...(this.siegeRest === undefined ? {} : { siegeRest: this.siegeRest }),
      ...(this.taken.length > 0 ? { taken: [...this.taken] } : {}),
      ...(this.keptOut.size > 0 ? { keptOut: [...this.keptOut].sort((a, b) => a[0] - b[0]).map(([c, tiles]): [number, [number, number][]] => [c, runsOf([...tiles])]) } : {}),
      pendingArrivals: [...this.pendingArrivals],
      pendingSpawns: [...this.pendingSpawns],
      ...(this.deepState.nextHollowWaveTick > 0 ? { nextHollowWaveTick: this.deepState.nextHollowWaveTick } : {}),
      ...(this.wasDaylight ? {} : { night: true as const }),
      ...(this.hollowDoors.size > 0 ? { hollowDoors: [...this.hollowDoors] } : {}),
      ...(this.deepState.hollowWaveIndex > 0 ? { hollowWaveIndex: this.deepState.hollowWaveIndex } : {}),
      ...(this.revenant === null ? {} : { revenant: { ...this.revenant } }),
      ...(this.graves.length === 0 ? {} : { graves: structuredClone(this.graves) }),
      ...(this.webHeld === null ? {} : { webHeld: structuredClone(this.webHeld) }),
      ...(this.mist !== null ? { mist: copyMist(this.mist) } : {}),
      ...(this.beasts !== null ? { beasts: structuredClone(this.beasts) } : {}),
      ...(Object.keys(this.aims).length === 0 ? {} : { aims: structuredClone(this.aims) }),
      rng: this.rng.state(),
    };
  }

  deserialize(state: ThreatsStateV1, ctx: InitContext): void {
    if (!this.readerRef) this.init(ctx);
    this.renownVal = state.renown;
    this.deepsilverTiles = [...state.deepsilverTiles];
    this.pendingArrivals = state.pendingArrivals ? [...state.pendingArrivals] : [];
    this.pendingSpawns = state.pendingSpawns ? [...state.pendingSpawns] : [];

    this.deepState.nextHollowWaveTick = state.nextHollowWaveTick ?? 0;
    this.deepState.hollowWaveIndex = state.hollowWaveIndex ?? 0;
    this.hollowDoors = new Map(state.hollowDoors ?? []);
    // T-1451: a load on an autumn night does not take the next night hour for a new dusk.
    this.wasDaylight = state.night !== true;
    this.revenant = state.revenant === undefined ? null : { ...state.revenant };
    this.graves = structuredClone(state.graves ?? []);
    this.webHeld = structuredClone(state.webHeld ?? null);
    this.skullSold = false;
    this.mist = state.mist === undefined ? null : copyMist(state.mist);
    this.beasts = state.beasts === undefined ? null : structuredClone(state.beasts);
    this.aims = structuredClone(state.aims ?? {});
    this.keptOut = new Map((state.keptOut ?? []).map(([c, runs]) => [c, new Set(tilesOf(runs))]));
    this.shutMemo.clear();
    this.upMemo = null;
    this.deepState.pressure = ctx.world.fortress?.deepPressure ?? 0;
    this.deepState.level = ctx.world.fortress?.deepLevel ?? 0;

    // The rows of the saved schedule peril, then the saved ticks over them.
    // A quiet hall's save from before T-1565 may hold a step, a raid or bandits: they are let go.
    const quiet = isQuietRegion(this.peril, this.traits);
    this.renownStep = quiet ? 0 : state.renownStep ?? 0;
    if (quiet) this.pendingArrivals = this.pendingArrivals.filter((a) => a.kind === 'thief' || a.cause !== undefined);
    this.owed = (state.owed ?? []).map((o) => ({ ...o }));
    this.lull = state.lull === undefined ? undefined : { ...state.lull };
    this.siegeRest = state.siegeRest;
    // A save from before the goblins grew used to it: the quiet that runs was bought by the one camp it names.
    this.taken = [...(state.taken ?? (state.lull === undefined ? [] : [state.lull.until - (LULL_DAYS[0] as number) * TICKS_PER_DAY]))];
    this.renownEarned = state.renownEarned ?? 0;
    this.rockgnawYear = state.rockgnawYear ?? 0;
    this.heardOfTraps = new Set(state.heardOfTraps ?? []);
    this.renownParts = state.renownParts ? { ...state.renownParts } : null;
    this.trades = (state.trades ?? []).map(([d, m]): [number, number] => [d, m]);
    setScheduleRows(this.schedule, ctx.registry, this.peril + this.renownStep, this.traits);
    for (const [k, s] of state.schedule) {
      const entry = this.schedule.get(k);
      if (entry) {
        entry.nextTick = s.nextTick;
        entry.earliestTick = quiet && k !== 'thief' ? -1 : s.earliestTick;
        entry.pendingSpawnTick = quiet && k !== 'thief' ? 0 : s.pendingSpawnTick;
      }
    }

    this.webs = new Map(state.webs ?? []);
    for (const [tile] of this.webs) {
      ctx.world.map.setFlag(tile, TileFlag.Web, true);
    }
    this.monsterInfo.clear();
    this.hollowBorn.clear();
    const spTable = ctx.registry.table<{ id: string }>('creatures');
    // T-1450: the saved monsters as they were, in their order; a monster the save does not name (an older save) is
    // rebuilt below from where it stands.
    for (const [id, tier, lairTile, noTargetTicks] of state.cavernMonsters ?? []) {
      if (!ctx.world.entities.alive(id)) continue;
      const species = ctx.world.entities.get(id, C.Creature)?.species;
      this.monsterInfo.set(id, { tier, species: species === undefined ? '' : (spTable.byIndex(species)?.id ?? ''), lairTile, noTargetTicks });
    }
    for (const id of ctx.world.entities.with(C.Hostile)) {
      const H = ctx.world.entities.get(id, C.Hostile);
      if (H && H.role === 'cavern_monster') {
        const pos = ctx.world.entities.get(id, C.Position);
        const c = ctx.world.entities.get(id, C.Creature);
        // An older save's sleeping guardian (the halls' stalker) is a creature of the spawn list.
        if (pos && c && H.home !== undefined && H.keeper === undefined && H.behaviorState === 'asleep' && H.wakesNear === undefined) H.wakesNear = true;
        if (pos && c && !this.monsterInfo.has(id)) {
          const tier = cavernAt(pos.z);
          const spRow = spTable.byIndex(c.species);
          // A king's tomb's guardian is of no cavern, and keeps its tomb.
          this.monsterInfo.set(id, {
            tier: H.home !== undefined ? 0 : tier > 0 ? tier : 1,
            species: spRow?.id ?? '',
            lairTile: H.home ?? ctx.world.map.index(pos.x, pos.y, pos.z),
            noTargetTicks: 0,
          });
        }
      } else if (H && H.role === 'hollow' && ctx.world.entities.alive(id)) {
        this.hollowBorn.add(id);
      }
    }

    this.rng.setState(state.rng);
  }
}
