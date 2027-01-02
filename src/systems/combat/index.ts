/**
 * Combat system: `02-systems/16-combat.md`.
 */

import { dayIndexOf } from '@core/calendar';
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import { TICKS_PER_HOUR } from '@core/constants';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import { atArmsLength } from '@core/pathfinding';
import type { RngStream } from '@core/rng';
import {
  BaseSystem,
  type InitContext,
  type SystemId,
  type TickContext,
  type WorldLike,
} from '@core/system';
import type { Alert, EntityId, TileIndex } from '@core/types';
import { speciesHas } from '@core/species-flags';
import type { BuildingsReader } from '@systems/buildings';
import { moverOf } from '@systems/dwarves/shut-away';
import type { ItemsReader } from '@systems/items';
import {
  COMBAT_CADENCE,
  COMBAT_PHASE,
  FLEE_BLOOD_PERCENT,
  GO_ROUND_STEPS,
  GUEST_HOLD_TICKS,
  HELD_SHOT_TILES_PAST,
  REEQUIP_CHECK_DAYS,
  TRAIN_IDLE_HOURS,
} from './constants';
import { isCreatureHostile, isFactionHostile } from './factions';
import { bloodBelowPercent, getSkill, outOfPerception, resolveMelee, targetLost, weaponOf } from './melee';
import { advanceProjectiles, blocksProjectile, bresenhamRay, findAmmoForShooter, fireRanged, lineOfSightRanged, shotCooldownTicks, stepShut } from './ranged';
import { NOBODY, type ToComrade } from './to-comrade';
import { insideCall, stepFoesInside, type FoesInside } from './foe-inside';
import { beastHelp, stepBeastAid } from './beast-aid';
import { bearsIn } from './carry-in';
import { hearCall } from './called-back';
import { onTheHunt } from './gather';
import { calledFor, NO_CALLS, squadCall, stepSquadCalls, type SquadCall, type SquadCalls } from './squad-call';
import { raidCall, stepRaidWatch, type RaidWatch } from './raid-watch';
import { makeCombatReader, type CombatReader } from './reader';
import {
  createSquad,
  disbandSquad,
  dropOrdersOf,
  renameSquad,
  setSquadStance,
  setSquadEquipment,
  setSquadLeader,
  setSquadMembers,
  setSquadMode,
  standDown,
  standDownLate,
  setSquadPatrol,
  setSquadStation,
  memberPost,
  squadOrder,
  stepSquads,
  updateSquadDuty,
} from './squads';
import type { CombatStateV1 } from './state';
import type { JobsReader } from '@systems/jobs/reader';
import { TargetManager } from './targets';
import { rangeOf, strikeTile, threatScan } from './threats';
import { clearLineTile, kitingTile } from './kiting';
import { artifactFetched, bearerRefusal, borneBy, fetchedFor, putsDown, setBearer } from './bearer';
import { bearerWorth } from './bearer-worth';
import { lacksShots, shareAmmunition } from './ammunition';
import { clearDestroyedEquipment, clearGearNotHeld, dropWhatArmsCannotHold, handInKit, holdsTrainingWeapon, itemsNamedByEquipment, realWeaponFree, reequipAllSquads, reequipSoldier, reequipSquad } from './equipment';
import { getBarracksForSquad, stepTraining, wardenOf } from './training';
import { canCastBolt, castSupport, drinkVial, heldSpellKind, otherBoltTarget, runeCovers, type CastHost } from '@systems/magic/cast';
import { allyOn, allyOnLine, carelessThisTime, meleeOnLine, mindsMelee, nearestClearTarget, otherFoes, type RayTo } from './clear-shot';
import { CASTER_HOLD_DISTANCE } from '@systems/magic/constants';
import { FLEE_TICKS, QUIET_REGION_HARM_PERCENT, WAR_ANIMAL_RADIUS } from '@systems/animals/constants';
import type { AnimalsReader } from '@systems/animals/reader';
import { foeAtBay } from './at-bay';
import { inFront } from './front';
import { GoRound } from './go-round';
import { stepFled } from './fled';
import { chargeOf, Charges } from './charge';

export type { CombatReader, SquadWithId } from './reader';
export type { BearerMeasure, BearerWorth, WorthUnit } from './bearer-worth';
export * from './constants';
export * from './equipment';
export * from './factions';
export * from './melee';
export * from './ranged';
export * from './squads';
export * from './state';
export * from './targets';
export * from './threats';
export * from './training';

/** The species' natural ranged attack (the wyrm's breath), if it has one. */
function naturalRangedOf(ctx: TickContext, id: EntityId): { range?: number } | undefined {
  const creature = ctx.world.entities.get(id, C.Creature);
  if (creature === undefined) return undefined;
  const row = ctx.registry.table<{ id: string; attacks?: { range?: number }[] }>('creatures').byIndex(creature.species);
  return row?.attacks?.find((a) => typeof a.range === 'number' && a.range > 0);
}

export class CombatSystem extends BaseSystem<CombatStateV1> {
  override readonly id: SystemId = '16';
  override readonly order: number = 16;
  override readonly cadence: number = COMBAT_CADENCE;
  override readonly phase: number = COMBAT_PHASE;

  override readonly ownsCommands: readonly CommandType[] = [
    'CreateSquad',
    'DisbandSquad',
    'SetSquadMembers',
    'SetSquadLeader',
    'SetSquadMode',
    'SetSquadEquipment',
    'SetSquadStation',
    'SetSquadPatrol',
    'SquadOrder',
    'RenameSquad',
    'SetSquadStance',
    'SetAlert',
    'SetBearer',
  ];

  override readonly subscribes: readonly EventType[] = [
    'CreatureDied',
    'CreatureUnconscious',
    'AlertChanged',
    'HourPassed',
    'DayPassed',
    'ItemCreated',
    'ItemDestroyed',
    'LimbLost',
    'ZoneChanged',
    'AttackResolved',
    'ArtifactGained',
    'DoorBroken',
  ];

  /** `toComrades` false: squads go to no comrade by themselves (a raid's fight, where the party's own conduct says who goes where). */
  constructor(private readonly options: { readonly toComrades?: boolean } = {}) {
    super();
  }

  private releaseDestroyObserver: (() => void) | null = null;
  private world: WorldLike | null = null;
  private initCtx: InitContext | null = null;
  private currentCtx: TickContext | null = null;
  private rngRef: RngStream | null = null;
  private readerRef: CombatReader | null = null;
  /**
   * What the equipment slots named at the first item gone of a tick's dispatch of `ItemDestroyed` (the items of the others
   * were gone by then too, and nobody puts on what is gone) or of a `destroyTogether`. Not saved.
   */
  private named: { readonly when: string; readonly items: ReadonlySet<EntityId> } | null = null;

  private namedAt(entities: EntityStore, when: string): ReadonlySet<EntityId> {
    if (this.named?.when !== when) this.named = { when, items: itemsNamedByEquipment(entities) };
    return this.named.items;
  }

  private alertState: Alert = 'calm';
  private targetManager: TargetManager | null = null;
  private readonly threatThrottles = new Map<EntityId, number>();
  /** § Squads, `patrol`: the point of the route each member goes to next. Saved, but for the first. */
  private readonly patrolIndices = new Map<EntityId, number>();
  /** This tick's posts of `hold` soldiers that hold a target (§ Squads); rebuilt by every squad step, not saved. */
  private readonly holdPosts = new Map<EntityId, TileIndex>();
  /** § Squads, to a comrade: who went for whom at the last tick. Derived; not saved. */
  private comrades: ToComrade = NOBODY;
  /** § Squads, up for a raid. Saved, omitted when no raid is in view. */
  private raid: RaidWatch | null = null;
  /** § Squads, a foe inside the doors. Saved, omitted when nobody is in. */
  private inside: FoesInside | null = null;
  /** § Squads, one of theirs is fought: the squads that are called. */
  private calls: SquadCalls = NO_CALLS;
  /**
   * § Training: the tick from which each member may start its next session. Saved (T-1448): the
   * entries still to come, which are all that a later tick can tell from an absent one.
   */
  private readonly sessionEnds = new Map<EntityId, number>();
  /**
   * § Equipment: the day refresh runs on the `DayPassed` of each day whose index plus this phase is a
   * multiple of `REEQUIP_CHECK_DAYS`; that is every `REEQUIP_CHECK_DAYS`-th day since the game began
   * (the phase is set from the first tick at init). Saved (T-1448), omitted at 0, which is every game
   * begun on a day whose index is a multiple of `REEQUIP_CHECK_DAYS` (day 0).
   */
  private reequipPhase = 0;
  /**
   * § Equipment (T-1515): the dwarves who left a squad in danger and still hold its kit; each dawn those
   * out of danger hand it in. Saved, omitted when none.
   */
  private readonly kitOwed = new Set<EntityId>();
  /** § Squads, a breach: the tiles of the doors broken in. Saved, omitted when none. */
  private readonly brokenDoors = new Set<TileIndex>();
  /** § Melee resolution, The charge: the runs of the creatures that charge. */
  private readonly charges = new Charges();
  private readonly round = new GoRound();
  /** Event dispatch sees all items created by the previous tick before any ItemCreated handler. */
  private lastItemReequipTick = -1;

  get targets(): TargetManager {
    if (this.targetManager === null) throw new Error('16 combat: targets before init');
    return this.targetManager;
  }

  get rng(): RngStream {
    if (this.rngRef === null) throw new Error('16 combat: used before init');
    return this.rngRef;
  }

  override init(ctx: InitContext): void {
    this.releaseDestroyObserver?.();
    this.releaseDestroyObserver = ctx.world.entities.onBeforeDestroy((id, kind) => {
      const item = kind === 'item' ? ctx.world.entities.get(id, C.Item) : undefined;
      const { entities } = ctx.world;
      if (item !== undefined) clearDestroyedEquipment(entities, ctx.registry, id, ctx.registry.table<{ id: string }>('items').byIndex(item.type)?.id,
        entities.together === 0 ? undefined : () => this.namedAt(entities, `together ${entities.together}`));
      if (kind === 'creature') dropOrdersOf(ctx.world.entities, id);
    });
    this.world = ctx.world;
    this.initCtx = ctx;
    this.reequipPhase = (REEQUIP_CHECK_DAYS - (dayIndexOf(ctx.world.calendar.tick) % REEQUIP_CHECK_DAYS)) % REEQUIP_CHECK_DAYS;
    ctx.world.services.combat = this;
    this.rngRef = ctx.rng;
    this.targetManager = new TargetManager(ctx.world.entities);

    this.readerRef = makeCombatReader(
      ctx.world.entities,
      ctx.registry,
      this.targetManager,
      () => this.alertState,
      (from, to) => this.lineOfSight(from, to),
      () => this.world?.calendar.tick ?? 0,
      (id) => this.world === null ? null : memberPost({ world: this.world, readers: ctx.readers, registry: ctx.registry, tick: this.world.calendar.tick }, this.alertState, id),
      {
        bearerRefusal: (itemId, dwarfId) => bearerRefusal(ctx, itemId, dwarfId),
        bearerPutsDown: (itemId, dwarfId) => putsDown(ctx, itemId, dwarfId),
        bearerWorth: (itemId, dwarfId) => bearerWorth(ctx, itemId, dwarfId, this.world?.calendar.tick ?? 0),
        borneBy: (dwarfId) => borneBy(ctx, dwarfId),
        fetchedFor: (itemId) => fetchedFor(ctx, itemId),
      },
      (id) => this.shotHeldFor(id),
      (hunterId, quarryId) => this.onHuntLine(hunterId, quarryId),
      (tile) => this.brokenDoors.has(tile),
      (id) => this.comrades.aid.get(id) ?? null,
      () => raidCall(this.raid, this.world?.calendar.tick ?? 0),
      (id) => {
        const now = this.world?.calendar.tick ?? 0;
        const within = insideCall(ctx, this.inside, id, now);
        if (within === 'near' || within === 'up') return within;
        const squad = squadCall(ctx, this.callOf(id), id, now);
        return squad === 'none' ? within : squad;
      },
      (id) => insideCall(ctx, this.inside, id, this.world?.calendar.tick ?? 0) !== 'none' ? null : calledFor(this.callOf(id), id, (e) => this.targets.targetOf(e)),
      (beast, dwarf) => this.world === null ? null
        : beastHelp({ world: this.world, readers: ctx.readers, registry: ctx.registry, tick: this.world.calendar.tick }, beast, dwarf, this.alertState, this.postFirst(this.world.entities)),
      (id) => {
        const squad = this.world?.entities.get(this.world.entities.get(id, C.Soldier)?.squadId ?? 0, C.Squad);
        return squad !== undefined && this.world !== null && onTheHunt(this.world.entities, ctx.readers.map, squad, id);
      },
      (id) => bearsIn(ctx.readers, id) !== 0,
    );

    // Registrations
    ctx.register.panel({ id: 'military', title: 'Military', hotkey: 'm' });
    ctx.register.inspector('creature', { id: 'combat', order: 11 });
    ctx.register.announcement('AlertChanged', {
      severity: 'note',
      stringKey: 'announce.alert_changed',
    });
    ctx.register.announcement('KillRecorded', {
      severity: 'note',
      stringKey: 'announce.kill_recorded',
      category: 'combat',
      oneOf: { field: 'hunted', values: [false] },
    });
    // § Bearing an artifact, Fetched first: the job is over when its item is in hand (`ArtifactGained`), so nothing is left to complete.
    ctx.register.jobProducer({ id: 'combat', produce: () => {} });
    ctx.register.announcement('ArtifactTakenUp', { severity: 'note', stringKey: 'announce.artifact.taken_up' });
    // § Squads, giving ground (T-1593): the post is left, for a while.
    ctx.register.announcement('SquadGaveGround', { severity: 'alert', stringKey: 'announce.squad_gave_ground' });
    ctx.register.announcement('SquadGoesForBeast', { severity: 'note', stringKey: 'announce.squad_goes_for_beast' });
    ctx.register.announcement('CarryInBegan', { severity: 'note', stringKey: 'announce.carry_in', keyField: 'how', oneOf: { field: 'how', values: ['carried', 'walks'] } });
    ctx.register.announcement('LeftTheFight', { severity: 'note', stringKey: 'announce.left_the_fight' });
    ctx.register.announcement('CarryInStopped', { severity: 'danger', stringKey: 'announce.carry_in_stopped' });
    ctx.register.announcement('SquadHoldsStair', { severity: 'note', stringKey: 'announce.squad_holds_stair', keyField: 'end', oneOf: { field: 'end', values: ['foot', 'head'] } });
    ctx.register.announcement('SquadsStoodDown', { severity: 'note', stringKey: 'announce.squads_stood_down' });
    ctx.register.announcement('TrainingIdle', { severity: 'alert', stringKey: 'announce.training_idle' });
    // A blow is a note of the Combat tab; the fortress's engagement line is the alert (16 § Combat log).
    ctx.register.announcement('AttackResolved', {
      severity: 'note',
      stringKey: 'announce.attack_resolved',
      keyField: 'outcome',
      category: 'combat',
    });
  }

  override reader(): CombatReader {
    if (this.readerRef === null) throw new Error('16 combat: reader before init');
    return this.readerRef;
  }

  setTarget(id: EntityId, targetId: EntityId): void {
    this.targets.setTarget(id, targetId);
  }

  targetOf(id: EntityId): EntityId {
    return this.targets.targetOf(id);
  }

  clearTarget(id: EntityId): void {
    this.setTarget(id, 0);
  }

  harmlessFor(id: EntityId): number {
    return this.targets.harmlessFor(id, this.world?.calendar.tick ?? 0);
  }

  toothlessFor(id: EntityId): number {
    return this.targets.toothlessFor(id, this.world?.calendar.tick ?? 0);
  }

  alert(): Alert {
    return this.alertState;
  }

  /** Perception, targeting and spotting: a constructed glass wall does not block sight (`22`). */
  lineOfSight(from: TileIndex, to: TileIndex): boolean {
    return this.line(from, to, true);
  }

  /** Firing: the sight line with glass walls blocking, as every wall blocks (`22` `lineOfFire`). */
  lineOfFire(from: TileIndex, to: TileIndex): boolean {
    return this.line(from, to, false);
  }

  /**
   * § Targeting, a breaker at work (T-839): the nearest hostile breaking a door or wall
   * (`Hostile.breakingDoorId` set) that the soldier's launcher, with ammunition for it, reaches
   * from where it stands, in range and line of fire (distance, then id), or 0.
   */
  breakerInShot(ctx: TickContext, id: EntityId, tileA: TileIndex, breakers: readonly EntityId[]): EntityId {
    if (breakers.length === 0) return 0;
    const entities = ctx.world.entities;
    const launcher = weaponOf(entities, ctx.registry, id)?.weaponDef.launcher;
    if (launcher?.ammo === undefined) return 0;
    const carried = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').carriedItems(id) : undefined;
    if (findAmmoForShooter(entities, ctx.registry, id, launcher.ammo, carried) === 0) return 0;
    const map = ctx.world.map;
    const range = launcher.range ?? 12;
    const a = map.unpack(tileA);
    let best = 0;
    let bestDist = Infinity;
    for (const other of breakers) {
      const p = entities.get(other, C.Position);
      if (p === undefined) continue;
      const dist = Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) + Math.abs(a.z - p.z) * 2;
      if (dist > range || dist > bestDist || (dist === bestDist && other > best)) continue;
      if (!isCreatureHostile(entities, id, other, (e) => this.targets.targetOf(e))) continue;
      if (!this.lineOfFire(tileA, map.index(p.x, p.y, p.z))) continue;
      best = other;
      bestDist = dist;
    }
    return best;
  }

  /** The breakers on the map, awake and not stealthed, by id (§ Targeting, T-839). */
  private breakersAtWork(ctx: TickContext): EntityId[] {
    const entities = ctx.world.entities;
    const out: EntityId[] = [];
    for (const id of entities.with(C.Hostile)) {
      const h = entities.get(id, C.Hostile);
      if (h === undefined || h.stealthed || !entities.alive(id)) continue;
      // A breaker: one breaking a door or wall now, or one of a breaker role its party came with
      // (the ram's crew while they carry it), on the way to its face too. Of a rockgnaw's crew the
      // breaker shot is its driver, not the beast (18 § Siege breakers, T-825); of a powder crew,
      // its blaster and its porter (T-826).
      const roles = entities.get(h.partyId, C.Party)?.breakers ?? [];
      const role = h.role === 'driver' && roles.includes('rockgnaw') ? 'rockgnaw'
        : (h.role === 'blaster' || h.role === 'porter') && roles.includes('powder') ? 'powder' : h.role === 'rockgnaw' ? '' : h.role;
      if (h.breakingDoorId === 0 && !roles.includes(role)) continue;
      if (entities.get(id, C.Body)?.conscious === false || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) continue;
      out.push(id);
    }
    return out.sort((x, y) => x - y);
  }

  private line(from: TileIndex, to: TileIndex, throughGlass: boolean): boolean {
    if (this.world === null) return false;
    const bReader = this.initCtx?.readers.has('14')
      ? this.initCtx.readers.of<BuildingsReader>('14')
      : undefined;
    return lineOfSightRanged(this.world.map, from, to, 14, bReader, throughGlass);
  }

  /**
   * The `combat.fireAt` service (09's hunt): shoot now, or false. A launcher with ammunition holds
   * its shot while one of the shooter's own faction stands on the ray (§ Ranged resolution); the
   * caller has no other target to give it, so it waits.
   */
  fireAt(shooterId: EntityId, targetId: EntityId, options?: { skipXp?: boolean }): boolean {
    const ctx = this.shotCtx();
    if (ctx === null || this.shotHeld(ctx, shooterId, targetId)) return false;
    return fireRanged(ctx, shooterId, targetId, this.targets.cooldownUntil, options);
  }

  /** § Ranged resolution, Held shot, a hunt: the line of a hunter's shot at its quarry from `from` (its own tile when absent), as {@link shotHeld} takes it. */
  private huntLine(ctx: TickContext, id: EntityId, quarry: EntityId, from?: TileIndex): { tile: TileIndex; ray: readonly TileIndex[] } | null {
    const entities = ctx.world.entities;
    const launcher = weaponOf(entities, ctx.registry, id)?.weaponDef.launcher;
    const pos = entities.get(id, C.Position);
    if (launcher?.ammo === undefined || pos === undefined) return null;
    const map = ctx.world.map;
    const at = from ?? map.index(pos.x, pos.y, pos.z);
    const line = this.rayFrom(ctx, at, launcher.range)(quarry);
    if (line === null) return null;
    const far = Math.max(Math.abs(map.xOf(at) - map.xOf(line.tile)), Math.abs(map.yOf(at) - map.yOf(line.tile))) + Math.abs(map.zOf(at) - map.zOf(line.tile)) * 2;
    return far > launcher.range ? null : line;
  }

  /** `combat.onHuntLine`: who stands on the line of a hunter's shot at its quarry; 0 for nobody, or for no line at all. */
  onHuntLine(hunterId: EntityId, quarryId: EntityId): EntityId {
    const ctx = this.shotCtx();
    const line = ctx === null ? null : this.huntLine(ctx, hunterId, quarryId);
    return ctx === null || line === null ? 0 : allyOn(ctx, hunterId, line.tile, line.ray);
  }

  /** `combat.clearHuntTile`: breadth first over a fortress walker's steps on the hunter's level, so the nearest, the first found on a tie. */
  clearHuntTile(hunterId: EntityId, quarryId: EntityId, steps: number): TileIndex {
    const ctx = this.shotCtx();
    const pos = ctx?.world.entities.get(hunterId, C.Position);
    if (ctx === null || pos === undefined) return -1;
    const map = ctx.world.map;
    const from = map.index(pos.x, pos.y, pos.z);
    const walked = new Map<TileIndex, number>([[from, 0]]);
    for (const [at, n] of walked) {
      if (at !== from) {
        const line = this.huntLine(ctx, hunterId, quarryId, at);
        if (line !== null && allyOn(ctx, hunterId, line.tile, line.ray) === 0) return at;
      }
      if (n >= steps) continue;
      for (const [to] of ctx.readers.pathing.edges(at, 'walker', { faction: 'fortress' })) {
        if (map.zOf(to) === pos.z && !walked.has(to)) walked.set(to, n + 1);
      }
    }
    return -1;
  }

  /** Shoot at a target this system has chosen, its line already checked. */
  private shoot(shooterId: EntityId, targetId: EntityId): boolean {
    const ctx = this.shotCtx();
    if (ctx === null) return false;
    return fireRanged(ctx, shooterId, targetId, this.targets.cooldownUntil);
  }

  /**
   * The context of a service another system calls: this tick's. 09's hunters shoot before 16 has had its tick, so the one it
   * keeps is the last tick's then, or none after a load: a shot takes its time and gives its events from now, not from those.
   */
  private shotCtx(): TickContext | null {
    const { world } = this;
    const tick = world?.calendar.tick ?? 0;
    if (world === null || this.initCtx === null || this.currentCtx?.tick === tick) return this.currentCtx;
    return { ...(this.currentCtx ?? this.initCtx), world, rng: this.rng, tick, emit: (event) => world.emit(event) } as TickContext;
  }

  /** What 25's casting rules read from 16. */
  private castHost(ctx: TickContext): CastHost {
    return {
      cooldownUntil: this.targets.cooldownUntil,
      isHostile: (a, b) => isCreatureHostile(ctx.world.entities, a, b, (e) => this.targets.targetOf(e)),
      // A spell is fired: it does not pass a glass wall.
      lineOfSight: (from, to) => this.lineOfFire(from, to),
    };
  }

  /**
   * The tiles of 16's projectile ray from `from` toward a creature that a held shot looks at: up to
   * `HELD_SHOT_TILES_PAST` tiles past it, within `range`, and no farther than what would stop the
   * missile there. Null without line of sight.
   */
  private rayFrom(ctx: TickContext, from: TileIndex, range: number): RayTo {
    const map = ctx.world.map;
    const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : undefined;
    return (other) => {
      const p = ctx.world.entities.get(other, C.Position);
      if (p === undefined) return null;
      const tile = map.index(p.x, p.y, p.z);
      if (!this.lineOfFire(from, tile)) return null;
      const apart = Math.max(Math.abs(map.xOf(tile) - map.xOf(from)), Math.abs(map.yOf(tile) - map.yOf(from)));
      const ray = bresenhamRay(map, from, tile, Math.min(range, apart + HELD_SHOT_TILES_PAST));
      const stop = ray.findIndex((t, i) => i >= apart && (blocksProjectile(map, t, from, tile, buildings) || (i > 0 && stepShut(map, ray[i - 1] as TileIndex, t, from, tile, buildings))));
      return { tile, ray: stop < 0 ? ray : ray.slice(0, stop) };
    };
  }

  /**
   * § Ranged resolution: the target a launcher's shot goes to this tick: the held one with no ally
   * on the ray or close behind it, the nearest other hostile it can reach with a clear line, or 0 (it waits). A
   * launcher with ammunition and a channel's bolt hold; a burst or a single goes to the held target.
   */
  private clearShotTarget(ctx: TickContext, id: EntityId, w: ReturnType<typeof weaponOf>, target: EntityId, from: TileIndex): EntityId {
    const launcher = w?.weaponDef.launcher;
    if (launcher === undefined) return target;
    const channel = launcher.ammo === undefined;
    if (channel && heldSpellKind(ctx, w) !== 'bolt') return target;
    const rayTo = this.rayFrom(ctx, from, launcher.range);
    const held = rayTo(target);
    if (held !== null && !allyOnLine(ctx, id, held.tile, held.ray)) {
      this.targets.guestHeld.delete(id);
      return target;
    }
    // An ally on the line: one draw on the shooter's own stream decides whether it is careless.
    const weigh = held === null ? { drew: false, careless: false } : this.weighShot(ctx, id, w, channel, target, held);
    if (weigh.careless) return target;
    const isHostile = (a: EntityId, b: EntityId): boolean => isCreatureHostile(ctx.world.entities, a, b, (e) => this.targets.targetOf(e));
    const other = channel
      ? otherBoltTarget(ctx, id, w, target, isHostile, rayTo)
      : nearestClearTarget(ctx, id, target, launcher.range, isHostile, () => true, rayTo, true);
    if (other !== 0) {
      this.targets.guestHeld.delete(id);
      return other;
    }
    if (held !== null && this.guestsLongEnough(ctx, id, target, held)) return target;
    if (weigh.drew) this.holdAim(ctx, id, w);
    return 0;
  }

  /**
   * § Held shot, guests (T-1607): no foe is safe for long behind a caravan's people. A shooter that has waited
   * `GUEST_HOLD_TICKS` for guests alone, with nothing else to shoot, sends one shot through at a foe of the hall
   * or at a beast beside the one it is after, and then waits again. A beast out of reach of anybody it leaves be.
   */
  private guestsLongEnough(ctx: TickContext, id: EntityId, target: EntityId, line: { tile: TileIndex; ray: readonly TileIndex[] }): boolean {
    const held = this.targets.guestHeld;
    const entities = ctx.world.entities;
    const { map } = ctx.world;
    const a = entities.get(target, C.Position);
    const b = entities.get(this.targets.targetOf(target), C.Position);
    const foe = isFactionHostile('fortress', entities.get(target, C.Creature)?.faction ?? '') ||
      (a !== undefined && b !== undefined && atArmsLength(map, ctx.readers.pathing, map.index(a.x, a.y, a.z), map.index(b.x, b.y, b.z)));
    if (!foe || allyOn(ctx, id, line.tile, line.ray, false) !== 0) {
      held.delete(id);
      return false;
    }
    const since = held.get(id);
    if (since === undefined || since.target !== target) held.set(id, { target, since: ctx.tick });
    else if (ctx.tick - since.since >= GUEST_HOLD_TICKS) {
      held.delete(id);
      return true;
    }
    return false;
  }

  /**
   * § Ranged resolution, Held shot, for Look: the ally who keeps a creature from shooting the target it
   * holds, or 0: the target is in range, one of its own is on the line and no other target is clear.
   * Draws nothing and says nothing of a careless shot.
   */
  private shotHeldFor(id: EntityId): EntityId {
    const ctx = this.shotCtx();
    const target = this.targets.targetOf(id);
    if (ctx === null || target === 0) return 0;
    const entities = ctx.world.entities;
    const a = entities.get(id, C.Position);
    const b = entities.get(target, C.Position);
    const w = weaponOf(entities, ctx.registry, id);
    const launcher = w?.weaponDef.launcher;
    if (a === undefined || b === undefined || launcher === undefined) return 0;
    const channel = launcher.ammo === undefined;
    if (channel ? heldSpellKind(ctx, w) !== 'bolt' : naturalRangedOf(ctx, id) !== undefined) return 0;
    const across = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    const levels = Math.abs(a.z - b.z);
    if ((levels === 0 && across <= 1) || across + levels * 2 > launcher.range) return 0;
    const map = ctx.world.map;
    const rayTo = this.rayFrom(ctx, map.index(a.x, a.y, a.z), launcher.range);
    const held = rayTo(target);
    const ally = held === null ? 0 : allyOn(ctx, id, held.tile, held.ray);
    if (ally === 0) return 0;
    const isHostile = (x: EntityId, y: EntityId): boolean => isCreatureHostile(entities, x, y, (e) => this.targets.targetOf(e));
    const other = channel
      ? otherBoltTarget(ctx, id, w, target, isHostile, rayTo)
      : nearestClearTarget(ctx, id, target, launcher.range, isHostile, () => true, rayTo, true);
    return other === 0 ? ally : 0;
  }

  /**
   * § Ranged resolution, Held shot: where a soldier on duty that is not shooting steps, or null.
   * Only while one of its own stands on its held target's ray (or close behind it) and it has no other clear target
   * from where it stands; then the first adjacent tile that `clearLineTile` allows from which the
   * held target, or another hostile in range, has a clear line. Draws nothing.
   */
  private clearLineStep(ctx: TickContext, id: EntityId, w: ReturnType<typeof weaponOf>, target: EntityId,
    from: TileIndex, targetTile: TileIndex): TileIndex | null {
    const launcher = w?.weaponDef.launcher;
    if (launcher === undefined) return null;
    const channel = launcher.ammo === undefined;
    if (channel && heldSpellKind(ctx, w) !== 'bolt') return null;
    const here = this.rayFrom(ctx, from, launcher.range);
    const held = here(target);
    if (held === null || !allyOnLine(ctx, id, held.tile, held.ray)) return null;
    const isHostile = (a: EntityId, b: EntityId): boolean => isCreatureHostile(ctx.world.entities, a, b, (e) => this.targets.targetOf(e));
    // Once for where it stands and the tiles beside it (T-1797).
    const foes = otherFoes(ctx, id, target, from, launcher.range + 1, isHostile);
    const other = channel
      ? otherBoltTarget(ctx, id, w, target, isHostile, here)
      : nearestClearTarget(ctx, id, target, launcher.range, isHostile, () => true, here, true, from, foes);
    if (other !== 0) return null;
    const map = ctx.world.map;
    const clearFrom = (tile: TileIndex): boolean => {
      const rayTo = this.rayFrom(ctx, tile, launcher.range);
      const line = rayTo(target);
      const dist = Math.max(Math.abs(map.xOf(tile) - map.xOf(targetTile)), Math.abs(map.yOf(tile) - map.yOf(targetTile))) +
        Math.abs(map.zOf(tile) - map.zOf(targetTile)) * 2;
      if (line !== null && dist <= launcher.range && !allyOnLine(ctx, id, line.tile, line.ray)) return true;
      return nearestClearTarget(ctx, id, target, launcher.range, isHostile, () => true, rayTo, true, tile, foes) !== 0;
    };
    return clearLineTile(ctx, id, from, targetTile, (other) => this.targets.targetOf(other),
      (a, b) => this.lineOfSight(a, b), clearFrom);
  }

  /**
   * § Ranged resolution, Held shot: the one draw of a shooter with an ally on its line, on 16's
   * stream for a launcher with ammunition and on 25's for a caster, by its shooting skill. Nobody of the hall is careless, and
   * nothing is drawn, past one of its own in a melee (T-1626).
   */
  private weighShot(ctx: TickContext, id: EntityId, w: ReturnType<typeof weaponOf>, channel: boolean,
    target: EntityId, line: { tile: TileIndex; ray: readonly TileIndex[] }): { drew: boolean; careless: boolean } {
    if (mindsMelee(ctx.world.entities, id) && meleeOnLine(ctx, id, target, line.tile, line.ray, (a, b) => isCreatureHostile(ctx.world.entities, a, b, (e) => this.targets.targetOf(e)))) return { drew: false, careless: false };
    const skill = w === null ? 0 : getSkill(ctx.world.entities, ctx.registry, id, w.weaponDef.skill);
    return carelessThisTime(channel ? ctx.world.rngFor('25') : this.rng, skill);
  }

  /** A careful shooter that weighed a shot and holds it takes aim again one attack cooldown later. */
  private holdAim(ctx: TickContext, id: EntityId, w: ReturnType<typeof weaponOf>): void {
    this.targets.cooldownUntil.set(id, ctx.tick + shotCooldownTicks(ctx, id, w?.weaponDef.size ?? 0));
  }

  /**
   * A launcher with ammunition shooting at `target` would send its missile past one of the
   * shooter's own faction and is held (§ Ranged resolution). A shooter weighs such a shot only once
   * its attack cooldown has elapsed; a careless one fires. A natural ranged attack has no such rule.
   */
  private shotHeld(ctx: TickContext, shooterId: EntityId, target: EntityId): boolean {
    const entities = ctx.world.entities;
    const w = weaponOf(entities, ctx.registry, shooterId);
    const launcher = w?.weaponDef.launcher;
    if (launcher?.ammo === undefined || naturalRangedOf(ctx, shooterId) !== undefined) return false;
    const pos = entities.get(shooterId, C.Position);
    if (pos === undefined) return false;
    const line = this.rayFrom(ctx, ctx.world.map.index(pos.x, pos.y, pos.z), launcher.range)(target);
    if (line === null || !allyOnLine(ctx, shooterId, line.tile, line.ray)) return false;
    if ((this.targets.cooldownUntil.get(shooterId) ?? 0) > ctx.tick) return true;
    const weigh = this.weighShot(ctx, shooterId, w, false, target, line);
    if (weigh.careless) return false;
    if (weigh.drew) this.holdAim(ctx, shooterId, w);
    return true;
  }

  /**
   * 25 § Casting, for a channel whose spell is no bolt, where the creature would walk to its target:
   * a burst or a single that cannot take the held target throws at another it can; and a caster
   * with the rune for its spell stops `CASTER_HOLD_DISTANCE` from its target rather than closing to
   * club it. True when the creature cast or stood.
   */
  private castInstead(ctx: TickContext, id: EntityId, w: ReturnType<typeof weaponOf>, target: EntityId, from: TileIndex, dist: number): boolean {
    const kind = heldSpellKind(ctx, w);
    if (kind === undefined || kind === 'bolt') return false;
    if ((kind === 'burst' || kind === 'single') && (this.targets.cooldownUntil.get(id) ?? 0) <= ctx.tick) {
      const map = ctx.world.map;
      const other = otherBoltTarget(ctx, id, w, target, (a, b) => isCreatureHostile(ctx.world.entities, a, b, (e) => this.targets.targetOf(e)), (o) => {
        const p = ctx.world.entities.get(o, C.Position);
        if (p === undefined) return null;
        const tile = map.index(p.x, p.y, p.z);
        return this.lineOfFire(from, tile) ? { tile, ray: [] } : null;
      });
      if (other !== 0) {
        this.targets.engagements.set(id, ctx.tick);
        this.shoot(id, other);
        return true;
      }
    }
    if (dist > CASTER_HOLD_DISTANCE || !runeCovers(ctx, id, w)) return false;
    ctx.world.services.movement?.stopWalking(id);
    return true;
  }

  /**
   * § Attack cooldown, the front of a tile: a step on `id`'s way round to a tile beside its target with room to strike. A soldier
   * on hold goes to the tile that closing up has for it, or back to its post. False for one who has no way, and for one who does
   * not go: a civilian, a chained animal, one with a launcher.
   */
  private stepRound(ctx: TickContext, id: EntityId, from: TileIndex, target: EntityId, to: TileIndex): boolean {
    const entities = ctx.world.entities;
    const soldier = entities.get(id, C.Soldier);
    if (soldier?.onDuty === true && soldier.stance === 'hold') {
      const post = this.holdPosts.get(id);
      if (post === undefined || post === from) return false;
      ctx.world.services.movement?.walkTo(id, post, 'combat', ctx);
      return true;
    }
    if (soldier?.onDuty !== true && entities.has(id, C.Brain)) return false;
    if ((entities.get(id, C.Tame)?.assignedTo ?? 0) !== 0 || rangeOf(entities, ctx.registry, id) !== undefined) return false;
    const next = this.round.step(ctx, id, from, target, to, (e) => this.targets.targetOf(e), () => moverOf(ctx, id).mover);
    if (next < 0) return false;
    ctx.world.services.movement?.walkTo(id, next, 'combat', ctx);
    return true;
  }

  /** § Squads, a beast at one of ours: whether the post comes before a beast outside: a raid is in view, or a foe who is no wild beast is inside the doors. */
  private postFirst(entities: TickContext['world']['entities']): boolean {
    return this.raid !== null || (this.inside?.foes.some((id) => entities.alive(id) && !entities.has(id, C.Wild)) ?? false);
  }

  override tick(ctx: TickContext): void {
    this.currentCtx = ctx;
    const entities = ctx.world.entities;
    const map = ctx.world.map;
    const tick = ctx.tick;

    // Advance active projectiles
    advanceProjectiles(ctx, this.rng);

    // § Squads, a beast at one of ours: a rule of the hall, as going to a comrade is.
    if (this.options.toComrades !== false) stepBeastAid(ctx, this.alertState, this.targets, this.postFirst(entities));

    // Step squads: updates duty, order execution, perception scans, and positioning
    const breakers = this.breakersAtWork(ctx);
    this.comrades = stepSquads(
      ctx,
      this.alertState,
      this.targets,
      (from, to) => this.lineOfSight(from, to),
      this.patrolIndices,
      this.holdPosts,
      (m, tile) => this.breakerInShot(ctx, m, tile, breakers),
      this.options.toComrades,
      this.calls,
      this.raid === null && this.inside === null,
    );

    // Step barracks & archery range training
    stepTraining(ctx, this.rng, this.sessionEnds, this.alertState);

    // § Targeting: a fight that harms no one is counted from the tick a creature takes up its target.
    this.targets.refreshHarmless(tick);
    this.charges.prune((id) => this.targets.targetOf(id));

    for (const id of this.targets.allWithTarget()) {
      if (entities.get(id, C.Creature)?.cagedIn) { this.targets.clearTarget(id); continue; }
      if (!entities.alive(id)) {
        this.targets.clearTarget(id);
        continue;
      }

      const target = this.targets.targetOf(id);
      if (entities.get(target, C.Creature)?.cagedIn) { this.targets.clearTarget(id); continue; }
      if (
        target === 0 ||
        !entities.alive(target) ||
        // Off the map, raiding (27 § Being away): nobody is after one who is not here.
        !entities.has(target, C.Position) ||
        !isCreatureHostile(entities, id, target, (e) => this.targets.targetOf(e))
      ) {
        this.targets.clearTarget(id);
        continue;
      }

      const bodyA = entities.get(id, C.Body);
      if (bodyA !== undefined && !bodyA.conscious) continue;

      // 25 § Effects: under a `flee` effect the creature keeps its target, does not attack, and runs.
      // A soldier with nowhere to run strikes who stands beside it.
      if (stepFled(ctx, id, target) && foeAtBay(ctx, id, this.targets) !== target) continue;

      if (bodyA !== undefined && bodyA.maxBlood > 0) {
        const soldier = entities.get(id, C.Soldier);
        const creature = entities.get(id, C.Creature);
        // 16 § Fleeing and morale in combat: the blood rule is for animals and hostiles. A dwarf
        // (a brain) that holds a target was cornered or caught, and fights on until 10 ends it (T-1400);
        // a mindless creature (the dead) fights on whatever it has lost.
        if (creature && (!soldier || !soldier.onDuty) && creature.faction !== 'deep' && !entities.has(id, C.Brain) && entities.get(id, C.Hostile)?.cornered !== true) {
          const spTable = ctx.registry.table<{
            id: string;
            temper: string;
            fleeBloodPercent: number | null;
          }>('creatures');
          const sp = spTable.byIndex(creature.species);
          const fleeThresh =
            speciesHas(ctx.registry, creature.species, 'mindless') ? null : sp?.fleeBloodPercent ?? (sp?.temper === 'aggressive' ? null : FLEE_BLOOD_PERCENT);
          if (fleeThresh !== null && bloodBelowPercent(bodyA.blood, bodyA.maxBlood, fleeThresh)) {
            this.targets.clearTarget(id);
            ctx.emit({ type: 'CreatureFled', id, from: target });
            const wild = entities.get(id, C.Wild);
            if (wild !== undefined) {
              entities.add(id, C.Wild, {
                ...wild,
                state: 'flee',
                stateUntil: ctx.tick + FLEE_TICKS,
              });
            }
            continue;
          }
        }
      }

      const posA = entities.get(id, C.Position);
      const posT = entities.get(target, C.Position);
      if (posA === undefined || posT === undefined) continue;

      const zA = posA.z;
      const zT = posT.z;
      const xA = posA.x;
      const xT = posT.x;
      const yA = posA.y;
      const yT = posT.y;

      const dx = Math.abs(xA - xT);
      const dy = Math.abs(yA - yT);
      const dz = Math.abs(zA - zT);
      // 08 owns a wild attack's species perception and saved loss-of-sight grace.
      if (entities.get(id, C.Wild)?.state !== 'attack' && outOfPerception(dx, dy, dz)) {
        this.targets.clearTarget(id);
        continue;
      }
      const tileA = map.index(xA, yA, zA);
      const tileT = map.index(xT, yT, zT);
      // Past a corner that two walls close nobody strikes: he goes round, as for one farther off.
      const inReach = atArmsLength(map, ctx.readers.pathing, tileA, tileT);

      // 16 § Training: a training weapon is for drill. A soldier on duty who holds one with a
      // hostile in hand takes up a real weapon from stock, as a look at its kit claims one.
      const onDuty = entities.get(id, C.Soldier);
      if (onDuty?.onDuty === true && holdsTrainingWeapon(entities, ctx.registry, id)) {
        const squad = entities.get(onDuty.squadId, C.Squad);
        if (squad !== undefined && realWeaponFree(ctx, squad.equipment.ranged)) reequipSoldier(ctx, squad, id);
      }

      const w = weaponOf(entities, ctx.registry, id);
      const creatureA = entities.get(id, C.Creature);
      const naturalRanged = naturalRangedOf(ctx, id);

      const launcher = w?.weaponDef.launcher;
      // 25 § Casting: a channel's ammunition is its holder's rune. With none, a channel is a club.
      const channel = launcher !== undefined && launcher.ammo === undefined;
      // 25 § Vials: below cost, with a hostile held, the caster drinks before anything else.
      if (channel && (this.targets.cooldownUntil.get(id) ?? 0) <= tick && drinkVial(ctx, id, w, this.targets.cooldownUntil)) continue;
      const hasAmmo = channel
        ? canCastBolt(ctx, id, w, target)
        : launcher?.ammo !== undefined && findAmmoForShooter(entities, ctx.registry, id, launcher.ammo,
          ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').carriedItems(id) : undefined) !== 0;
      const isRanged = hasAmmo || naturalRanged !== undefined;
      const maxRangedDist = w?.weaponDef.launcher?.range ?? naturalRanged?.range ?? 12;
      const dist = Math.max(dx, dy) + dz * 2;

      if (launcher !== undefined && hasAmmo && entities.get(id, C.Soldier)?.onDuty === true) {
        const kite = kitingTile(ctx, id, tileA, (other) => this.targets.targetOf(other), (from, to) => this.lineOfSight(from, to));
        if (kite !== null) {
          ctx.world.services.movement?.walkTo(id, kite, 'combat', ctx);
          continue;
        }
      }

      // 25 § Casting: a ward, mend or dread staff casts for its held target when its row's rule holds.
      if (channel && (this.targets.cooldownUntil.get(id) ?? 0) <= tick && castSupport(ctx, id, w, target, this.castHost(ctx))) {
        this.targets.engagements.set(id, tick);
        continue;
      }

      // § The charge: a creature whose row has one, with nothing in its hands, runs its line.
      const charge = w === null && creatureA !== undefined ? chargeOf(ctx.registry, creatureA.species) : undefined;
      const ready = (this.targets.cooldownUntil.get(id) ?? 0) <= tick;
      const charging = charge === undefined ? 'none' : this.charges.step(ctx, id, tileA, tileT, charge.trait, ready, (from, to) => this.lineOfSight(from, to));
      if (charging === 'runs') {
        this.targets.unreachableSince.delete(id);
        continue;
      }

      if (inReach) {
        this.targets.unreachableSince.delete(id);
        // § Attack cooldown, the front of a tile: whoever stands behind it goes round, or waits. A charge has come at a run and strikes.
        const behind = charging !== 'strikes' && !inFront(ctx.readers, id, tileA, (e) => this.targets.targetOf(e));
        if (ready) this.targets.engagements.set(id, tick);
        if (behind) this.stepRound(ctx, id, tileA, target, tileT);
        else if (ready) {
          resolveMelee(ctx, id, target, this.targets.cooldownUntil, {
            ...(charging === 'strikes' && charge !== undefined ? { charge: charge.attack } : {}),
            ...((entities.has(id, C.Wild) || entities.get(id, C.Hostile)?.role === 'cavern_monster') && this.initCtx?.readers.has('08') === true && this.initCtx.readers.of<AnimalsReader>('08').holdsBack(id, target) ? { harmPercent: QUIET_REGION_HARM_PERCENT } : {}),
          });
        }
      } else if (
        isRanged &&
        dist <= maxRangedDist &&
        this.lineOfFire(tileA, tileT)
      ) {
        this.targets.unreachableSince.delete(id);
        const cooldown = this.targets.cooldownUntil.get(id) ?? 0;
        // § Ranged resolution: a launcher's shot (a channel's bolt, 25 § Casting) is held while
        // one of the shooter's own stands on the ray, and goes to another target with a clear
        // line, or the shooter waits. A natural ranged attack has no such rule.
        const launcherShot = channel || (hasAmmo && naturalRanged === undefined);
        let shot = 0;
        if (cooldown <= tick) {
          shot = launcherShot ? this.clearShotTarget(ctx, id, w, target, tileA) : target;
          if (shot !== 0) {
            this.targets.engagements.set(id, tick);
            this.shoot(id, shot);
          }
        }
        // Held shot: a soldier on duty that does not shoot steps aside to a tile with a clear line.
        if (shot === 0 && launcherShot && entities.get(id, C.Soldier)?.onDuty === true) {
          const step = this.clearLineStep(ctx, id, w, target, tileA, tileT);
          if (step !== null) ctx.world.services.movement?.walkTo(id, step, 'combat', ctx);
        }
      } else {
        // A civilian who fights back (10) strikes only what is in reach; it does not chase.
        if (entities.has(id, C.Brain) && creatureA?.faction === 'fortress' && entities.get(id, C.Soldier)?.onDuty !== true) continue;
        if (channel && this.castInstead(ctx, id, w, target, tileA, dist)) continue;
        // Approach toward target
        const soldier = entities.get(id, C.Soldier);
        if (soldier?.stance !== 'hold') {
          const tame = entities.get(id, C.Tame);
          let isChained = false;
          let chainTile = -1;
          if (tame?.assignedTo && ctx.readers.has('14')) {
            const buildings = ctx.readers.of<BuildingsReader>('14');
            if (buildings.byTag('chain').includes(tame.assignedTo)) {
              isChained = true;
              chainTile = buildings.get(tame.assignedTo)?.origin ?? -1;
            }
          }

          if (isChained && chainTile >= 0) {
            // Drop target if hostile moves beyond WAR_ANIMAL_RADIUS (08) or different z
            if (Math.max(Math.abs(xT - map.xOf(chainTile)), Math.abs(yT - map.yOf(chainTile))) > WAR_ANIMAL_RADIUS || zT !== map.zOf(chainTile)) {
              this.targets.clearTarget(id);
              continue;
            }

            let bestTile = chainTile;
            let bestDist = Math.max(Math.abs(map.xOf(chainTile) - xT), Math.abs(map.yOf(chainTile) - yT));
            for (const n of map.neighbors8(chainTile)) {
              if (!ctx.readers.pathing.passable(n, 'walker')) continue;
              const d = Math.max(Math.abs(map.xOf(n) - xT), Math.abs(map.yOf(n) - yT));
              if (d < bestDist) {
                bestDist = d;
                bestTile = n;
              }
            }
            if (tileA !== bestTile) {
              ctx.world.services.movement?.walkTo(id, bestTile, 'combat', ctx);
            } else {
              ctx.world.services.movement?.stopWalking(id);
            }
            continue;
          }

          // § Attack cooldown, the front of a tile: where a tile beside the foe is full, straight to one with room.
          if (dz === 0 && dist <= GO_ROUND_STEPS && this.stepRound(ctx, id, tileA, target, tileT)) {
            this.targets.unreachableSince.delete(id);
            continue;
          }

          // § Targeting: what no door lets in comes up beside one who stands in a doorway.
          const stand = creatureA?.faction === 'fortress' ? tileT : strikeTile(ctx.readers, entities, id, tileA, tileT, moverOf(ctx, id).mover);
          const outcome = ctx.world.services.movement?.walkTo(id, stand < 0 ? tileT : stand, 'combat', ctx);
          if (outcome === 'unreachable') {
            if (!this.targets.unreachableSince.has(id)) this.targets.unreachableSince.set(id, tick);
          } else if (outcome === 'arrived' || (outcome === 'moving' && ctx.world.services.movement?.tileOf(id) !== tileA)) {
            this.targets.unreachableSince.delete(id);
          }
          // A pending retry does not prove recovery. Count elapsed ticks from the failure,
          // resetting only on an actual step or an attack opportunity.
          const since = this.targets.unreachableSince.get(id);
          if (since !== undefined && targetLost(tick, since)) {
            this.targets.clearTarget(id);
            ctx.world.services.movement?.stopWalking(id);
          }
        } else {
          // § Squads: on `hold`, a soldier off its post that cannot strike its target from where it
          // stands walks back to the post, keeping the target (T-502).
          const post = this.holdPosts.get(id);
          if (post !== undefined && post !== tileA) {
            ctx.world.services.movement?.walkTo(id, post, 'combat', ctx);
          }
        }
      }
    }

    // § Squads, up for a raid: a rule of the hall, as going to a comrade is.
    if (this.options.toComrades !== false) {
      this.raid = stepRaidWatch(ctx, this.raid, this.targets);
      this.inside = stepFoesInside(ctx, this.inside);
      this.calls = stepSquadCalls(ctx, this.calls, this.targets, this.alertState, this.raid !== null);
      this.standDownLate(ctx);
    }

    threatScan(ctx, this.threatThrottles, (e: EntityId) => this.targets.targetOf(e));
  }

  /**
   * § Squads, Standing down: whether a foe is about for whom a squad stays on duty at a calm alert: one inside the doors or one it fights,
   * and for a squad the player made `active` also a raid in view.
   */
  private foeAbout(squad: Squad): boolean {
    return (this.inside?.foes.length ?? 0) > 0 || squad.members.some((m) => this.targets.targetOf(m) !== 0) || (squad.mode === 'active' && this.raid !== null);
  }

  /** § Squads, one of theirs is fought: the call of the squad a soldier is in. */
  private callOf(id: EntityId): SquadCall | undefined {
    return this.calls.size === 0 ? undefined : this.calls.get(this.world?.entities.get(id, C.Soldier)?.squadId ?? 0);
  }

  private standDownLate(ctx: TickContext): void {
    if (this.alertState !== 'calm') return;
    const squads = standDownLate(ctx.world.entities, (squad) => this.foeAbout(squad));
    if (squads.length === 0) return;
    updateSquadDuty(ctx.world.entities, 'calm', ctx.registry, ctx.readers);
    ctx.emit({ type: 'SquadsStoodDown', squads });
  }

  /** § Training: a squad set to train with no barracks is told of once, `TRAIN_IDLE_HOURS` after it could have begun. */
  private watchTraining(ctx: TickContext): void {
    if (this.alertState !== 'calm') return;
    for (const squadId of ctx.world.entities.with(C.Squad)) {
      const squad = ctx.world.entities.get(squadId, C.Squad);
      if (squad === undefined) continue;
      if (squad.mode !== 'train' || squad.members.length === 0 || (getBarracksForSquad(ctx, squadId, squad.barracksZoneId)?.tiles.length ?? 0) > 0) { delete squad.idleSince; continue; }
      if (squad.idleSince === undefined) squad.idleSince = ctx.tick;
      else if (squad.idleSince >= 0 && ctx.tick - squad.idleSince >= TRAIN_IDLE_HOURS * TICKS_PER_HOUR) {
        squad.idleSince = -1;
        ctx.emit({ type: 'TrainingIdle', squadId });
      }
    }
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'ItemDestroyed') {
      clearDestroyedEquipment(ctx.world.entities, ctx.registry, event['id'] as EntityId, event['itemType'] as string | undefined, () => this.namedAt(ctx.world.entities, `tick ${ctx.tick}`));
      return;
    }
    if (event.type === 'LimbLost') {
      const id = event['id'] as EntityId;
      if (ctx.world.entities.alive(id)) {
        dropWhatArmsCannotHold(ctx, id);
        const squadId = ctx.world.entities.get(id, C.Soldier)?.squadId ?? 0;
        const squad = squadId !== 0 ? ctx.world.entities.get(squadId, C.Squad) : undefined;
        if (squad) reequipSoldier(ctx, squad, id);
      }
      return;
    }
    if (event.type === 'ZoneChanged' && event['zoneType'] === 'barracks' && event['change'] === 'settings') {
      const entities = ctx.world.entities;
      for (const squadId of entities.with(C.Squad)) {
        const squad = entities.get(squadId, C.Squad);
        if (squad === undefined) continue;
        const zoneId = getBarracksForSquad(ctx, squadId, 0)?.zoneId ?? 0;
        if (squad.barracksZoneId !== zoneId) entities.add(squadId, C.Squad, { ...squad, barracksZoneId: zoneId });
      }
      return;
    }
    if (event.type === 'AttackResolved') {
      // § Targeting: a blow that does damage makes the fight of both creatures a harmful one.
      if (typeof event['amount'] === 'number' && event['amount'] > 0) {
        this.targets.harmed(event['attackerId'] as EntityId, ctx.tick, true);
        this.targets.harmed(event['defenderId'] as EntityId, ctx.tick, false);
      }
      return;
    }
    if (event.type === 'CreatureDied') {
      const id = event['id'] as EntityId;
      const killer = (event['killer'] ?? event['killerId'] ?? 0) as EntityId;
      this.threatThrottles.delete(id);
      this.sessionEnds.delete(id);
      this.kitOwed.delete(id);
      this.targets.onCreatureDied(id);
      // § Squads: a dead member leaves its squad at once, not at the squads' next step.
      for (const squadId of ctx.world.entities.with(C.Squad)) {
        const squad = ctx.world.entities.get(squadId, C.Squad);
        if (squad === undefined) continue;
        if (squad.members.includes(id)) squad.members = squad.members.filter((m) => m !== id);
        if (squad.leaderId === id) squad.leaderId = 0;
      }
      if (killer !== 0 && ctx.world.entities.alive(killer)) {
        const killerCreature = ctx.world.entities.get(killer, C.Creature);
        // The victim is already gone: its faction and, for a wild animal, its state come from the death event.
        const victimFaction = typeof event['faction'] === 'string' ? event['faction'] : '';
        const hostile = killerCreature !== undefined &&
          (isFactionHostile(killerCreature.faction, victimFaction) || (victimFaction === 'wild' && event['wildState'] === 'attack'));
        // The victim is already gone, so the names come from the death event. The kill of a hunt job's quarry is the
        // hunt's, and `HuntKill` announces it. A killer that is not a creature, a trap, is named by its building.
        const victimSpecies = typeof event['species'] === 'number' ? event['species'] : 0;
        const hunted = ctx.readers.has('11') && ctx.readers.of<JobsReader>('11').isHuntQuarry(id);
        const trap = killerCreature === undefined ? ctx.world.entities.get(killer, C.Building) : undefined;
        const killerName = killerCreature?.name ?? (trap === undefined ? '' : ctx.registry.table<{ id: string; name: string }>('buildings').byIndex(trap.type)?.name ?? '');
        ctx.emit({
          type: 'KillRecorded', killerId: killer, victimId: id, hostile, hunted,
          killerName, killerSpecies: killerCreature?.species ?? 0,
          victimName: typeof event['name'] === 'string' ? event['name'] : '', victimSpecies,
          ...(typeof event['mistake'] === 'string' ? { mistake: event['mistake'] } : {}),
        });
      }
      return;
    }

    if (event.type === 'AlertChanged') {
      this.alertState = (event['to'] as Alert) ?? 'calm';
      ctx.world.fortress.alert = this.alertState;
      updateSquadDuty(ctx.world.entities, this.alertState, ctx.registry, ctx.readers);
      return;
    }

    if (event.type === 'DoorBroken') {
      this.brokenDoors.add(event['tile'] as TileIndex);
      return;
    }
    if (event.type === 'HourPassed') {
      this.watchTraining(ctx);
      if (this.brokenDoors.size > 0 && ctx.readers.has('14')) {
        const buildings = ctx.readers.of<BuildingsReader>('14');
        for (const tile of [...this.brokenDoors]) if (buildings.doorAt(tile)) this.brokenDoors.delete(tile);
      }
      // § Equipment: those who owe a kit look again each hour; what they put down goes to the soldiers who lack it.
      if (this.kitOwed.size > 0 && this.leaveKit(ctx, [...this.kitOwed].sort((a, b) => a - b))) reequipAllSquads(ctx);
      // And a squad with a shooter that has nothing left to shoot looks for ammunition, and shares what it has (T-1597).
      for (const squadId of ctx.world.entities.with(C.Squad)) {
        const squad = ctx.world.entities.get(squadId, C.Squad);
        if (squad !== undefined && lacksShots(ctx.readers, ctx.world.entities, ctx.registry, squad)) shareAmmunition(ctx, squad);
      }
      return;
    }

    if (event.type === 'DayPassed') {
      if ((dayIndexOf(ctx.tick) + this.reequipPhase) % REEQUIP_CHECK_DAYS === 0) {
        reequipAllSquads(ctx);
      }
      return;
    }

    if (event.type === 'ArtifactGained') {
      artifactFetched(ctx, event['itemId'] as EntityId);
      return;
    }

    if (event.type === 'ItemCreated') {
      if (this.lastItemReequipTick !== ctx.tick) {
        this.lastItemReequipTick = ctx.tick;
        reequipAllSquads(ctx);
      }
      return;
    }
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    if (cmd.type === 'SetAlert') {
      const rawLevel = cmd['level'];
      if (rawLevel !== 'calm' && rawLevel !== 'watchful' && rawLevel !== 'hearth') {
        return reject('out_of_range');
      }
      const from = this.alertState;
      const to = rawLevel as Alert;
      this.alertState = to;
      ctx.world.fortress.alert = to;
      const { back, stay } = standDown(ctx.world.entities, from, to, (squad) => this.foeAbout(squad));
      updateSquadDuty(ctx.world.entities, to, ctx.registry, ctx.readers);
      ctx.emit({ type: 'AlertChanged', from, to, ...(back.length === 0 ? {} : { back }), ...(stay.length === 0 ? {} : { stay }) });
      return OK;
    }

    if (cmd.type === 'CreateSquad') {
      return createSquad(ctx.world.entities, cmd, this.alertState, ctx.tick, wardenOf(ctx));
    }
    // 27 § Being away: who is in a squad waits until all of it is home.
    if ((cmd.type === 'DisbandSquad' || cmd.type === 'SetSquadMembers') && this.membersOf(ctx, cmd).some((id) => ctx.world.entities.has(id, C.Away))) return reject('on_sortie');
    if (cmd.type === 'DisbandSquad') {
      const left = this.membersOf(ctx, cmd);
      const res = disbandSquad(ctx.world.entities, cmd);
      if (res.ok) this.leaveKit(ctx, left);
      return res;
    }
    if (cmd.type === 'SetSquadMembers') {
      const before = this.membersOf(ctx, cmd);
      const res = setSquadMembers(ctx.world.entities, cmd, this.alertState, ctx.tick);
      if (res.ok) {
        // The kit of those who leave is stock before those who join look for theirs.
        this.leaveKit(ctx, before);
        reequipSquad(ctx, cmd['squadId'] as EntityId);
      }
      return res;
    }
    if (cmd.type === 'SetSquadLeader') {
      return setSquadLeader(ctx.world.entities, cmd);
    }
    if (cmd.type === 'SetSquadMode') {
      return this.heard(ctx, cmd, setSquadMode(ctx.world.entities, cmd, this.alertState));
    }
    if (cmd.type === 'SetSquadEquipment') {
      const res = setSquadEquipment(ctx.world.entities, cmd, ctx.registry);
      if (res.ok) {
        reequipSquad(ctx, cmd['squadId'] as EntityId);
      }
      return res;
    }
    if (cmd.type === 'SetSquadStation') {
      return this.heard(ctx, cmd, setSquadStation(ctx.world.map, ctx.readers.pathing, ctx.world.entities, cmd));
    }
    if (cmd.type === 'SetSquadPatrol') {
      return setSquadPatrol(ctx.world.map, ctx.readers.pathing, ctx.world.entities, cmd);
    }
    if (cmd.type === 'SquadOrder') {
      const res = squadOrder(
        ctx.world.map,
        ctx.readers.pathing,
        ctx.world.entities,
        this.targets,
        cmd,
        (e) => ctx.emit(e),
        ctx.registry,
        ctx.readers,
      );
      // § Squads, standing by the wounded: the player's new order comes first.
      const squad = ctx.world.entities.get(cmd['squadId'] as EntityId, C.Squad);
      if (res.ok && squad?.standBy !== undefined) squad.standBy = { ...squad.standBy, over: true };
      return this.heard(ctx, cmd, res);
    }
    if (cmd.type === 'RenameSquad') {
      return renameSquad(ctx.world.entities, cmd);
    }
    if (cmd.type === 'SetSquadStance') {
      return this.heard(ctx, cmd, setSquadStance(ctx.world.entities, cmd));
    }
    if (cmd.type === 'SetBearer') {
      return setBearer(ctx, cmd);
    }

    return reject('not_found');
  }

  /** § Squads, called back: what a command that was taken says to a squad that fights. */
  private heard(ctx: TickContext, cmd: Command, res: CommandResult): CommandResult {
    const squad = res.ok ? ctx.world.entities.get(cmd['squadId'] as EntityId, C.Squad) : undefined;
    if (squad !== undefined) hearCall(ctx.world.entities, squad, cmd, this.targets, ctx.tick);
    return res;
  }

  private membersOf(ctx: TickContext, cmd: Command): readonly EntityId[] {
    return [...(ctx.world.entities.get(cmd['squadId'] as EntityId, C.Squad)?.members ?? [])];
  }

  /** § Equipment: each of these dwarves that is in no squad hands in its kit, now or what it keeps in danger or in care at a later hour. Whether any put something down. */
  private leaveKit(ctx: TickContext, ids: readonly EntityId[]): boolean {
    const put: EntityId[] = [];
    for (const id of ids) {
      const owes = ctx.world.entities.alive(id) && !ctx.world.entities.has(id, C.Soldier) && !handInKit(ctx, id, this.targets.targetOf(id), put);
      if (owes) this.kitOwed.add(id);
      else this.kitOwed.delete(id);
    }
    return put.length > 0;
  }

  override serialize(): CombatStateV1 {
    // T-1448: a session end at or before the next tick reads as none (§ Training starts a session
    // when the tick has reached it), so only those still to come are saved.
    const now = this.world?.calendar.tick ?? 0;
    const sessionEnds = Array.from(this.sessionEnds).filter(([, end]) => end > now).sort((a, b) => a[0] - b[0]);
    const patrolAt = Array.from(this.patrolIndices).filter(([id, at]) => at > 0 && this.world?.entities.alive(id) === true).sort((a, b) => a[0] - b[0]);
    return {
      version: 1,
      ...(sessionEnds.length > 0 ? { sessionEnds } : {}),
      ...(patrolAt.length > 0 ? { patrolAt } : {}),
      ...(this.reequipPhase !== 0 ? { reequipPhase: this.reequipPhase } : {}),
      ...(this.kitOwed.size > 0 ? { kitOwed: Array.from(this.kitOwed).sort((a, b) => a - b) } : {}),
      ...(this.brokenDoors.size > 0 ? { brokenDoors: Array.from(this.brokenDoors).sort((a, b) => a - b) } : {}),
      ...(this.threatThrottles.size > 0 ? { threatThrottles: Array.from(this.threatThrottles).sort((a, b) => a[0] - b[0]) } : {}),
      ...(this.charges.runs.size > 0 ? { charges: this.charges.save() } : {}),
      ...(this.raid !== null ? { raid: this.raid } : {}),
      ...(this.inside !== null ? { inside: this.inside } : {}),
      ...(this.calls.size > 0 ? { calls: [...this.calls].sort((a, b) => a[0] - b[0]) } : {}),
      alert: this.alertState,
      targets: this.targetManager ? Array.from(this.targetManager.targets.entries()) : [],
      cooldownUntil: this.targetManager ? Array.from(this.targetManager.cooldownUntil.entries()) : [],
      engagements: this.targetManager ? Array.from(this.targetManager.engagements.entries()) : [],
      ...(this.targetManager?.guestHeld.size ? { guestHeld: Array.from(this.targetManager.guestHeld).sort((a, b) => a[0] - b[0]).map(([id, h]): [EntityId, EntityId, number] => [id, h.target, h.since]) } : {}),
      ...(this.targetManager?.unreachableSince.size ? { unreachableSince: Array.from(this.targetManager.unreachableSince) } : {}),
      ...(this.targetManager?.harmless.size ? { harmless: Array.from(this.targetManager.harmless).sort((a, b) => a[0] - b[0])
        .map(([id, e]): [EntityId, EntityId, number] | [EntityId, EntityId, number, number] => e.struck === e.since ? [id, e.target, e.since] : [id, e.target, e.since, e.struck]) } : {}),
    };
  }

  override deserialize(state: CombatStateV1): void {
    if (state.version !== 1) return;
    this.threatThrottles.clear();
    for (const [id, tick] of state.threatThrottles ?? []) this.threatThrottles.set(id, tick);
    this.alertState = state.alert ?? 'calm';
    if (this.world) this.world.fortress.alert = this.alertState;
    // T-1448: absent in an older save, no session waits and the refresh days follow the calendar.
    this.sessionEnds.clear();
    for (const [id, end] of state.sessionEnds ?? []) this.sessionEnds.set(id, end);
    this.patrolIndices.clear();
    for (const [id, at] of state.patrolAt ?? []) this.patrolIndices.set(id, at);
    this.reequipPhase = state.reequipPhase ?? 0;
    this.kitOwed.clear();
    for (const id of state.kitOwed ?? []) this.kitOwed.add(id);
    this.brokenDoors.clear();
    for (const tile of state.brokenDoors ?? []) this.brokenDoors.add(tile);
    this.charges.load(state.charges);
    this.raid = state.raid ?? null;
    this.inside = state.inside ?? null;
    this.calls = state.calls === undefined ? NO_CALLS : new Map(state.calls);
    if (this.targetManager !== null) {
      this.targetManager.targets.clear();
      for (const [k, v] of state.targets ?? []) this.targetManager.targets.set(k, v);
      this.targetManager.cooldownUntil.clear();
      for (const [k, v] of state.cooldownUntil ?? []) this.targetManager.cooldownUntil.set(k, v);
      this.targetManager.guestHeld.clear();
      for (const [k, target, since] of state.guestHeld ?? []) this.targetManager.guestHeld.set(k, { target, since });
      this.targetManager.engagements.clear();
      for (const [k, v] of state.engagements ?? []) this.targetManager.engagements.set(k, v);
      this.targetManager.unreachableSince.clear();
      for (const [k, v] of state.unreachableSince ?? []) this.targetManager.unreachableSince.set(k, v);
      this.targetManager.harmless.clear();
      // A save without the struck tick (T-871) counts a fight it cannot win from the harmless count.
      for (const [k, target, since, struck] of state.harmless ?? []) this.targetManager.harmless.set(k, { target, since, struck: struck ?? since });
    }
    if (this.world) clearGearNotHeld(this.world.entities);
  }
}
