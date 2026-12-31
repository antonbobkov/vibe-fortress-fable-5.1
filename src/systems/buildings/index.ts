/**
 * 14 Buildings & rooms: the system. `02-systems/14-buildings-and-rooms.md`,
 * `04-implementation/tick-order.md` (14 buildings runs at `(tick − 9) % 10`) and
 * `schemas/system-state.md` `BuildingsState`.
 *
 * T-M2-03: zones (`CreateZone`, `ResizeZone`, `RemoveZone`, `SetZoneSetting`, `zoneAt`, overlap and
 * per-type tile rules). T-M2-05: placement, the `build` and `deconstruct` jobs, constructions
 * through the terrain API, `buildingAt`, passability for 22, `BuildingPlaced/Completed/Removed`.
 */

import { isBodiless } from '@core/species-flags';
import { C } from '@core/components';
import { itemEffect } from '@systems/items/item-effects';
import { reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { workshopHasWork } from '@core/workshop-use';
import { BuildingStore } from './build';
import { BurialStore, CUT_KEY, type JobsView } from './burial';
import { makeReader, type BuildingsReader } from './reader';
import type { BuildingsStateV1 } from './state';
import { ZoneStore } from './zones';
import { RoomStore } from './rooms';
import { RackStore } from './racks';
import { CandleStore } from './candles';
import { PYRE_KEY, PyreStore } from './pyre';
import { TombKeeper } from './tombs';
import { RememberedStore } from './remembered';
import { RoomPlans } from './room-plans';
import { MOOD_BASELINE } from '@core/constants';
import { breakTicksOf } from './breaking';
import { LINK_DELAY_TICKS, RAM_STRIKES } from './constants';
import type { Job, JobsReader } from '@systems/jobs';
import { fortressLabels } from '@systems/threats/reach';

export { ZoneStore, settingKey, type ZoneTypeRow } from './zones';
export { BuildingStore, buildKey, buildTicksOf, deconstructKey, inputsOf, isLamp, LAMP_BUILDING, LAMP_MATERIAL, linksItem, mayBeOfBlocks, type Bedding, type BuildGhost, type BuildingRow, type WantView } from './build';
export { CONSTRUCTION_KIND, onRuleOf, onRuleHolds, type OnRule } from './constructions';
export { RoomStore, ROOM_TYPES, type RoomScore, type RoomDiagnostics, type RoomGrowth } from './rooms';
export type { MemorialDead, MemorialSoon, RemainsOrder, SlabCut, SlabTaken, StrangerHeld } from './burial';
export type { BuildingsReader, RoomPlanView, ZoneView, BuildingView } from './reader';
export { RackStore, RACK_TAG, type DryingRow, type HolderWantView, type RackItemView } from './racks';
export { PYRE_TAG, type PyreLook, type PyreView } from './pyre';
export { CandleStore, CANDLE_STAND, LANTERN, type StandView } from './candles';
export type { DeathFacts, Remembered } from './remembered';
export { COFFINS_READY_SETTING, TombKeeper, type TombShortfall } from './tombs';

export const BUILDINGS_ID = '14';

export class BuildingsSystem extends BaseSystem<BuildingsStateV1> {
  readonly id = BUILDINGS_ID;
  readonly order = 14;
  override readonly cadence = 10;
  override readonly phase = 9;
  override readonly subscribes: readonly EventType[] = [
    'TilesChanged',
    'Blasted',
    'AlertChanged',
    'DayPassed',
    'MagmaContact',
    'SulkHappened',
    'DoorBreakAttempt',
    'LockPicked',
    'HearthMoved',
    'OutdoorWrecked',
    'BeastBuilt',
    'HarvestFire',
    'MechanismTriggered',
    'MistProduced',
    'CorpseCreated',
    'ItemCrafted',
    'CreatureDied',
    'ItemDestroyed',
    'BuildingCompleted',
    'Mishap',
    'WeatherChanged',
    'Buried',
    'BuildingRemoved',
    'PyreWatched',
  ];
  override readonly ownsCommands: readonly CommandType[] = [
    'CreateZone',
    'ResizeZone',
    'RemoveZone',
    'SetZoneSetting',
    'PlaceBuilding',
    'CancelBuilding',
    'DeconstructBuilding',
    'SetBuildingPriority',
    'UseKeptCloth',
    'SetDoorMode',
    'SetHatchMode',
    'AssignRoom',
    'LinkMechanism',
    'UnlinkMechanism',
    'SetPlateTrigger',
    'ReleaseCage',
    'AssignCoffin',
    'BuryRemains',
    'NameSlab',
    'ReleaseHeld',
    'SetRackDrying',
    'PlanRoom',
    'CancelRoomPlan',
    'ChangePlannedBeds',
  ];
  readonly pendingToggles: { id: EntityId; on: boolean; atTick: number }[] = [];

  private zonesRef: ZoneStore | null = null;
  private buildingsRef: BuildingStore | null = null;
  private roomsRef: RoomStore | null = null;
  private readerRef: BuildingsReader | null = null;
  private rng: RngStream | null = null;
  private burialRef: BurialStore | null = null;
  private rememberedRef: RememberedStore | null = null;
  private racksRef: RackStore | null = null;
  private candlesRef: CandleStore | null = null;
  private pyresRef: PyreStore | null = null;
  private tombsRef: TombKeeper | null = null;
  private plansRef: RoomPlans | null = null;
  readonly brokenFurniture: EntityId[] = [];
  readonly doorBreakProgress = new Map<EntityId, number>();
  /** The id of the zone the last accepted `CreateZone` made (for setup helpers and the UI). */
  lastCreatedZone = 0;
  /** The id of the building the last accepted `PlaceBuilding` made. */
  lastPlacedBuilding = 0;

  get zones(): ZoneStore {
    if (this.zonesRef === null) throw new Error('14 buildings: used before init');
    return this.zonesRef;
  }

  get buildings(): BuildingStore {
    if (this.buildingsRef === null) throw new Error('14 buildings: used before init');
    return this.buildingsRef;
  }

  get plans(): RoomPlans {
    if (this.plansRef === null) throw new Error('14 buildings: room plans before init');
    return this.plansRef;
  }

  get burial(): BurialStore {
    if (this.burialRef === null) throw new Error('14 buildings: burial before init');
    return this.burialRef;
  }

  get remembered(): RememberedStore {
    if (this.rememberedRef === null) throw new Error('14 buildings: remembered before init');
    return this.rememberedRef;
  }

  get racks(): RackStore {
    if (this.racksRef === null) throw new Error('14 buildings: racks before init');
    return this.racksRef;
  }

  get candles(): CandleStore {
    if (this.candlesRef === null) throw new Error('14 buildings: candles before init');
    return this.candlesRef;
  }

  get rooms(): RoomStore {
    if (this.roomsRef === null) throw new Error('14 buildings: used before init');
    return this.roomsRef;
  }

  override init(ctx: InitContext): void {
    const world = ctx.world;
    const readers = ctx.readers;
    this.zonesRef = new ZoneStore({
      map: world.map,
      entities: world.entities,
      registry: ctx.registry,
      pathing: () => (readers.has('pathing') ? readers.pathing : null),
      assignRoom: (zoneId, dwarfId) => this.rooms.assign({ type: 'AssignRoom', zoneId, dwarfId }),
      cropLitAt: (tile) => this.reader().cropLitAt(tile),
      lampCoveredAt: (tile) => this.reader().lampCoveredAt(tile),
      beetleLitAt: (tile) => this.reader().beetleLitAt(tile),
      emit: (event) => world.emit(event),
    });
    const store = new BuildingStore({
      map: world.map,
      entities: world.entities,
      registry: ctx.registry,
      services: world.services,
      emit: (event) => world.emit(event),
      creaturesAt: (i) => readers.entities.at(i).filter((id) => world.entities.kind(id) === 'creature' && !isBodiless(world.entities, id)),
      itemsAt: (i) => readers.entities.at(i).filter((id) => world.entities.has(id, C.Item) && world.entities.has(id, C.Position)),
      walkable: (i) => readers.pathing.passable(i, 'walker'),
      shrubReady: (i) => readers.has('07') && readers.of<{ shrubReady(i: number): boolean }>('07').shrubReady(i),
      regionOf: (i) => readers.pathing.labelOf(i, 'walker'),
      searchSteps: () => readers.pathing.searchEdges('walker'),
      dwarvesAlive: () => world.entities.with(C.Labors).some((id) => world.entities.get(id, C.Creature)?.faction === 'fortress'),
      alert: () => world.fortress.alert,
      tick: () => world.calendar.tick,
      waterBelow: (i, depth) =>
        readers.has('04') ? readers.of<{ waterBelow(i: number, d: number): number }>('04').waterBelow(i, depth) : null,
      linkJobs: (id) => (!readers.has('11') ? [] : readers.of<JobsReader>('11').list()
        .filter((job) => job.key.startsWith('link_mechanism:') && (job.data['sourceId'] === id || job.data['targetId'] === id))
        .map((job) => ({ id: job.id, ...(typeof job.data['material'] === 'number' ? { material: job.data['material'] } : {}) }))),
      jobIdByKey: (key) => (readers.has('11') ? (readers.of<{ byKey(k: string): { id: number } | undefined }>('11').byKey(key)?.id ?? 0) : 0),
      knowsWorkshop: (type) => !readers.has('12') || readers.of<{ knowsWorkshop(workshopType: string): boolean }>('12').knowsWorkshop(type),
    });
    this.buildingsRef = store;
    store.alertAsHandled();
    // 03's `remove` and collapses return the item a construction was built from (D-050).
    world.services.terrain.setConstructionItemSource?.((tile) => store.constructionItemAt(tile));
    // And give back the floor a construction was built on, over a room.
    world.services.terrain.setConstructionFloors?.(store.floors);
    // `14` § Registrations: panels `build` and `zones`; the announcements.
    ctx.register.panel({ id: 'build', title: 'Build', hotkey: 'b' });
    ctx.register.panel({ id: 'zones', title: 'Zones', hotkey: 'z' });
    ctx.register.announcement('HearthLit', { severity: 'note', stringKey: 'announce.hearth_lit' });
    // 18 § Siege breakers (T-822): a broken door is a danger line, and so is a wall the ram breaks.
    ctx.register.announcement('DoorBroken', { severity: 'danger', stringKey: 'announce.door_broken' });
    ctx.register.announcement('WallBroken', { severity: 'danger', stringKey: 'announce.wall_broken' });
    ctx.register.announcement('FortressShutOut', { severity: 'danger', stringKey: 'announce.fortress_shut_out' });
    ctx.register.announcement('AlertLocksHeld', { severity: 'note', stringKey: 'announce.alert_locks_held' });
    ctx.register.announcement('AlertLocksCleared', { severity: 'note', stringKey: 'announce.alert_locks_cleared' });
    ctx.register.announcement('Buried', { severity: 'note', stringKey: 'announce.buried' });
    ctx.register.announcement('SlabNamed', { severity: 'note', stringKey: 'announce.slab_named', oneOf: { field: 'where', values: ['stock'] } });
    ctx.register.announcement('RemainsBuried', { severity: 'note', stringKey: 'announce.remains_buried', keyField: 'kind', oneOf: { field: 'kind', values: ['skull', 'bog_body'] } });
    // § The pyre: a great one is an alert, the rest a note.
    ctx.register.announcement('PyreLit', { severity: 'alert', stringKey: 'announce.pyre_lit.great', oneOf: { field: 'great', values: [true] } });
    ctx.register.announcement('PyreLit', { severity: 'note', stringKey: 'announce.pyre_lit', oneOf: { field: 'great', values: [false] } });
    ctx.register.announcement('PyreBurnt', { severity: 'note', stringKey: 'announce.pyre_burnt' });
    // § Room behaviors, Bedroom (T-1643): a room of several beds that the daily assignment gives to one dwarf.
    ctx.register.announcement('RoomAssigned', { severity: 'note', stringKey: 'announce.bedroom_taken', atLeast: { field: 'beds', value: 2 } });
    ctx.register.announcement('RoomQualityChanged', { severity: 'alert', stringKey: 'announce.room_quality', atLeast: { field: 'tier', value: 4 } });
    const items = (): { value(id: number): number; get(id: number): { quality: number } | undefined } | null =>
      readers.has('13') ? readers.of('13') : null;
    const bars = ctx.registry.table<{ id: string; mult: number }>('items');
    const barMult = bars.has('bar') ? (bars.byId('bar')?.mult ?? 1000) : 1000;
    this.roomsRef = new RoomStore({
      map: world.map,
      entities: world.entities,
      registry: ctx.registry,
      zones: this.zones,
      buildings: store,
      emit: (event) => world.emit(event),
      // 25 § Enchantments in combat, `room_value_percent`: an artifact that counts for more in its room than it is worth.
      itemValue: (id) => ((items()?.value(id) ?? 0) * (100 + itemEffect(world.entities, ctx.registry, id, 'room_value_percent'))) / 100,
      itemQuality: (id) => items()?.get(id)?.quality ?? 0,
      engravingQuality: (i) =>
        readers.has('03') ? (readers.of<{ engravingAt(i: number): { quality: number } | null }>('03').engravingAt(i)?.quality ?? 0) : 0,
      inFall: (i) => readers.has('04') && readers.of<{ inFall(i: TileIndex): boolean }>('04').inFall(i),
      isBalcony: (i) => readers.has('03') && readers.of<{ isBalcony(i: TileIndex): boolean }>('03').isBalcony(i),
      mood: (id) => readers.has('15') ? readers.of<{ mood(id: EntityId): number }>('15').mood(id) : MOOD_BASELINE,
      barMult: () => barMult,
      sleepingBedHolder: (id) => readers.has('10') ? readers.of<{ bedHolder(id: EntityId): EntityId }>('10').bedHolder(id) : 0,
    });
    this.burialRef = new BurialStore(store, this.roomsRef, this.zones);
    this.rememberedRef = new RememberedStore(store, this.roomsRef, this.zones, this.burialRef);
    this.racksRef = new RackStore(store, () => (readers.has('06') ? readers.of<{ state(): string }>('06').state() : null));
    const racks = this.racksRef;
    this.candlesRef = new CandleStore(store);
    this.candlesRef.ordersNeed = (types) => (readers.has('12') ? readers.of<{ ordersNeed(types: readonly number[]): number }>('12').ordersNeed(types) : 0);
    const pyres = new PyreStore(store, {
      weather: () => (readers.has('06') ? readers.of<{ state(): string; daylightHours(): readonly [number, number] }>('06') : null),
      items: () => (readers.has('13') ? readers.of<{ rotStage(id: EntityId): number }>('13') : null),
      ordersNeed: this.candlesRef.ordersNeed,
      jobs: () => (readers.has('11') ? readers.of<JobsReader>('11') : null),
      burnable: (tile) => readers.has('05') && readers.of<{ burnableTile(i: TileIndex): boolean }>('05').burnableTile(tile),
      passable: (tile) => readers.pathing.passable(tile, 'walker'),
    });
    this.pyresRef = pyres;
    store.landingBeside = (b) => (pyres.isPyre(b) ? pyres.landing(b) : undefined);
    this.tombsRef = new TombKeeper(this.zones, store, (filter) =>
      readers.has('13') ? readers.of<{ countAvailable(f: Record<string, unknown>): number }>('13').countAvailable(filter) : 0);
    const plans = new RoomPlans({ map: world.map, zones: this.zones, buildings: store, terrain: () => world.services.terrain, emit: (event) => world.emit(event) });
    this.plansRef = plans;
    // § Zones, A room in one order: what a plan could not do, once its digging is done.
    ctx.register.announcement('RoomPlanShort', { severity: 'note', stringKey: 'announce.room_plan_short', keyField: 'missed', oneOf: { field: 'missed', values: ['door', 'piece', 'room'] } });
    const buildProducer = store.producer();
    const burial = this.burialRef;
    burial.outOfReach = (tile) => {
      const labels = fortressLabels(readers);
      return labels !== null && labels.size > 0 && !labels.has(readers.pathing.labelOf(tile, 'walker'));
    };
    burial.jobs = () => (readers.has('11') ? readers.of<JobsView>('11') : null);
    const slabTypes = ctx.registry.table('items').has('memorial_slab') ? [ctx.registry.table('items').index('memorial_slab')] : [];
    burial.slabs = () => (slabTypes.length > 0 && readers.has('13') ? readers.of<{ ofTypes(types: readonly number[]): EntityId[] }>('13').ofTypes(slabTypes) : []);
    burial.ordered = () => (!readers.has('12') ? [] : readers.of<{ allOrders(): readonly { readonly order: { readonly memorialDwarfId?: EntityId } }[] }>('12')
      .allOrders().flatMap(({ order }) => (order.memorialDwarfId === undefined ? [] : [order.memorialDwarfId])));
    store.slabsToLeave = (material) => burial.slabsToLeave(material);
    ctx.register.jobProducer({ ...buildProducer,
      produce: (tick, sink) => { buildProducer.produce(tick, sink); burial.produce(tick); pyres.produce(tick); },
      onComplete: (job, tick) => {
        if ((job as Job).key.startsWith('bury:') || (job as Job).key.startsWith(CUT_KEY)) burial.complete(job as Job, tick);
        else if ((job as Job).key.startsWith(PYRE_KEY)) pyres.complete(job as Job);
        else buildProducer.onComplete?.(job, tick);
      },
    });
    // A building completed or removed inside a room, or on its border, dirties it.
    const rooms = this.roomsRef;
    store.onFootprintChanged = (tiles) => rooms.markTiles(tiles);
    this.zones.onChange = (zoneId, typeId, change) => rooms.onZoneChanged(zoneId, typeId, change);
    this.rng = ctx.rng;
    this.readerRef = makeReader(this.zones, store, this.roomsRef, burial, (id) => {
      // 13's hauls to a building that holds items name it as `holder` (14 § Building wants).
      if (!readers.has('11')) return [];
      return readers.of<{ list(): readonly { readonly target: { readonly ref: number }; readonly data: Readonly<Record<string, unknown>> }[] }>('11').list()
        .filter((job) => job.data['holder'] === id).map((job) => job.target.ref);
    }, racks, this.candlesRef, this.tombsRef, (id) => {
      // 18 § Siege breakers: how far a breaker is through a building (the Threats panel's ram line).
      const b = store.get(id);
      const need = b === undefined || b.state !== 'built' ? 0 : breakTicksOf(b, true, ctx.registry) * RAM_STRIKES;
      return need === 0 ? null : { done: this.doorBreakProgress.get(id) ?? 0, need };
    }, this.rememberedRef, (id) => this.pendingToggles.reduce<{ on: boolean; atTick: number } | undefined>(
      (last, next) => next.id === id && next.atTick >= (last?.atTick ?? 0) ? next : last, undefined)?.on, pyres, plans);
  }

  override handle(event: GameEvent, _ctx: TickContext): void {
    const rooms = this.rooms;
    this.burial.handle(event, _ctx);
    this.remembered.handle(event, _ctx);
    this.pyresRef?.handle(event);
    if (event.type === 'CreatureDied') {
      rooms.ownerDied(event['id'] as EntityId);
    } else if (event.type === 'TilesChanged') {
      const tiles = event['tiles'] as readonly TileIndex[];
      this.buildings.onTilesChanged(tiles);
      this.buildings.refreshLampLight();
      rooms.markTiles(tiles);
    } else if (event.type === 'MistProduced') {
      // § Rooms and quality: a fall that begins to run closes the border it comes down in.
      rooms.markTiles(event['tiles'] as readonly TileIndex[]);
    } else if (event.type === 'AlertChanged') {
      this.buildings.onAlertChanged();
    } else if (event.type === 'Blasted') {
      // 03 § Blasting: the blast takes the buildings on its tiles with it.
      this.buildings.blasted(event['tiles'] as readonly TileIndex[]);
    } else if (event.type === 'MagmaContact') {
      // 14 § Events consumed: "`MagmaContact` (destroy non-magma-safe buildings)", at 14's next tick.
      this.buildings.magmaTouched(event['tile'] as TileIndex);
    } else if (event.type === 'SulkHappened' && event['kind'] === 'break' && typeof event['buildingId'] === 'number') {
      const id = event['buildingId'] as EntityId;
      if (!this.brokenFurniture.includes(id)) this.brokenFurniture.push(id);
    } else if (event.type === 'Mishap' && event['kind'] === 'scorched_circle' && typeof event['buildingId'] === 'number') {
      // 25 § The sanctum, Mishaps: the circle is destroyed and nothing comes back (it links no item).
      const id = event['buildingId'] as EntityId;
      if (this.buildings.get(id)?.state === 'built') this.buildings.remove(id);
    } else if (event.type === 'WeatherChanged') {
      this.racks.weatherChanged(String(event['from']), String(event['to']));
    } else if (event.type === 'DayPassed') {
      this.racks.dayPassed(_ctx);
      this.candles.dayPassed(_ctx);
      rooms.markAll();
      rooms.recompute();
      rooms.autoAssign();
      // 14 § Burial, Coffins ready: each tomb places coffins from stock up to its setting.
      this.tombsRef?.dayPassed((origin, buildingType) =>
        this.buildings.place({ type: 'PlaceBuilding', buildingType, origin, orientation: 0, materialChoice: 0 }).ok);
    } else if (event.type === 'DoorBreakAttempt') {
      // 14 § Doors and hatches; 18 § Siege breakers (T-822): the time is set by the material, and a
      // ram also breaks a built wall or fortification. Work is kept in strikes without a ram: a
      // ram's strike counts RAM_STRIKES of them (T-841), so a lone trollkin takes twice the ram's time.
      const doorId = event['doorId'] as EntityId;
      const b = this.buildings.get(doorId);
      // 18 § Siege breakers, the catapult: a stone that hits counts its `strikes`, and breaks walls as a ram does.
      const engine = event['engine'] === true;
      const ram = event['ram'] === true || engine;
      const strikes = typeof event['strikes'] === 'number' && event['strikes'] > 0 ? event['strikes'] : ram ? RAM_STRIKES : 1;
      // 08 § Habits, `eats_metal`: a door (or hatch) eaten is gone at once, and nobody broke it.
      if (event['eaten'] === true) {
        this.doorBreakProgress.delete(doorId);
        if (b?.state === 'built') this.buildings.remove(doorId);
        return;
      }
      const need = b === undefined || b.state !== 'built' ? 0 : breakTicksOf(b, ram, _ctx.registry) * RAM_STRIKES;
      if (b !== undefined && need > 0) {
        const progress = (this.doorBreakProgress.get(doorId) ?? 0) + strikes;
        if (progress >= need) {
          this.doorBreakProgress.delete(doorId);
          const tile = b.footprint[0] ?? -1;
          const material = _ctx.registry.table<{ id: string }>('materials').byIndex(b.material)?.id ?? '';
          if (this.buildings.typeIdOf(doorId) === 'door') {
            this.buildings.remove(doorId);
            _ctx.emit({ type: 'DoorBroken', id: doorId, tile, material, by: engine ? 'engine' : ram ? 'ram' : 'breaker' });
          } else if (_ctx.world.services.terrain.breakConstruction?.(tile) === true) {
            // The construction's building goes on the `TilesChanged` that shows its tile changed (§ Constructions).
            _ctx.emit({ type: 'WallBroken', id: doorId, tile, material, ...(engine ? { by: 'engine' } : {}) });
          }
        } else {
          this.doorBreakProgress.set(doorId, progress);
        }
      }
    } else if (event.type === 'OutdoorWrecked') {
      // 18 § Siege breakers, Wrecking: a building broken by hand, or burnt down.
      if (event['how'] === 'broken' || event['how'] === 'burned') this.buildings.wreck(event['buildingId'] as EntityId);
    } else if (event.type === 'BeastBuilt') {
      // 18 § Great beasts, By night: the heap of stones a troll sleeps under, and the statue it is in the sun.
      this.buildings.placeLeft(String(event['buildingType']), event['tile'] as TileIndex, event['inputs'] as readonly string[], Number(event['under']) as EntityId);
    } else if (event.type === 'HarvestFire') {
      // 10 § The harvest evening: the fire out of doors, and the grass again when it has burnt out.
      const tile = event['tile'] as TileIndex;
      if (event['lit'] === true) this.buildings.placeLeft('harvest_fire', tile, [], 0);
      else for (const id of this.buildings.byType('harvest_fire')) this.buildings.remove(id);
    } else if (event.type === 'HearthMoved') {
      this.buildings.hearthMoved(event['id'] as EntityId);
    } else if (event.type === 'LockPicked') {
      // 14 § Doors and hatches; 18 § Siege breakers, the picklock (T-823): the lock is open, not
      // broken. The door (or hatch) is set `open`, as by hand, and can be locked again.
      const id = event['doorId'] as EntityId;
      const b = this.buildings.get(id);
      const tag = this.buildings.typeIdOf(id) === 'hatch' ? 'hatch' : 'door';
      if (b !== undefined && b.state === 'built' && b.mode !== 'open' && b.mode !== 'no_pets') {
        this.buildings.setMode({ type: tag === 'hatch' ? 'SetHatchMode' : 'SetDoorMode', buildingId: id, mode: 'open' }, tag);
      }
    } else if (event.type === 'MechanismTriggered') {
      const source = this.buildings.get(event['sourceId'] as EntityId);
      if (source?.state !== 'built') return;
      for (const id of source.linkedIds.slice().sort((a, b) => a - b)) {
        if (this.buildings.get(id)?.state === 'built') this.pendingToggles.push({ id, on: event['on'] === true, atTick: _ctx.tick + LINK_DELAY_TICKS });
      }
    }
  }

  /** 14's tick: dirty rooms are scored again (`economy.md` § Room quality, "on dirty rooms and daily"). */
  override tick(_ctx: TickContext): void {
    for (const pending of this.pendingToggles.splice(0).sort((a, b) => a.atTick - b.atTick || a.id - b.id)) {
      if (pending.atTick > _ctx.tick) { this.pendingToggles.push(pending); continue; }
      this.buildings.applyMechanism(pending.id, pending.on, _ctx, this.rng as RngStream);
    }
    for (const id of this.brokenFurniture.splice(0).sort((a, b) => a - b)) {
      const b = this.buildings.get(id);
      if (b === undefined || b.state !== 'built') continue;
      const item = b.itemId;
      this.buildings.remove(id);
      if (item !== 0) _ctx.world.services.items?.destroy(item, 'sulk');
    }
    this.buildings.destroyMagmaTouched();
    this.buildings.tickAlertDoors();
    this.buildings.tickLockedDoors();
    this.plans.tick();
    this.rooms.recompute();
    this.pyresRef?.tick(_ctx);
  }

  override applyCommand(cmd: Command, _ctx: TickContext): CommandResult {
    const zones = this.zones;
    const buildings = this.buildings;
    const handlers: Partial<Record<CommandType, () => CommandResult>> = {
      CreateZone: () =>
        zones.create(cmd, (id) => {
          this.lastCreatedZone = id;
        }),
      ResizeZone: () => zones.resize(cmd),
      RemoveZone: () => zones.remove(cmd),
      SetZoneSetting: () => zones.setSetting(cmd),
      PlaceBuilding: () =>
        buildings.place(cmd, (id) => {
          this.lastPlacedBuilding = id;
        }, (type) => {
          if (!_ctx.readers.has('12')) return true;
          const workshops = _ctx.readers.of<{ recipesFor(workshopType: string): readonly unknown[] }>('12');
          return workshopHasWork(_ctx.registry, type, workshops.recipesFor(type).length);
        }),
      CancelBuilding: () => buildings.cancel(cmd),
      DeconstructBuilding: () => buildings.deconstruct(cmd),
      SetBuildingPriority: () => buildings.setPriority(cmd),
      UseKeptCloth: () => buildings.useKeptCloth(cmd),
      SetDoorMode: () => buildings.setMode(cmd, 'door'),
      SetHatchMode: () => buildings.setMode(cmd, 'hatch'),
      AssignRoom: () => this.rooms.assign(cmd),
      LinkMechanism: () => buildings.link(cmd, _ctx),
      UnlinkMechanism: () => buildings.unlink(cmd, _ctx),
      SetPlateTrigger: () => buildings.setPlateTrigger(cmd),
      ReleaseCage: () => buildings.releaseCage(cmd),
      AssignCoffin: () => this.burial.assign(cmd, _ctx),
      BuryRemains: () => this.burial.order(cmd, _ctx),
      NameSlab: () => this.burial.nameSlab(cmd, _ctx),
      ReleaseHeld: () => buildings.releaseHeld(cmd),
      SetRackDrying: () => this.racks.setDrying(cmd),
      ChangePlannedBeds: () => this.plans.changeBeds(cmd, _ctx.readers.has('11') ? _ctx.readers.of<JobsReader>('11') : null),
      PlanRoom: () => this.plans.plan(cmd),
      CancelRoomPlan: () => this.plans.cancel(cmd),
    };
    const handler = handlers[cmd.type];
    return handler === undefined ? reject('not_found') : handler();
  }

  /**
   * `TestWorld.build`: complete a placed building at once through the job's completion path;
   * `linked` is the furniture item to link (else one is made).
   */
  completeNow(id: EntityId, material: number, linked: EntityId = 0): void {
    const store = this.buildings;
    const b = store.get(id);
    if (b === undefined || b.state === 'built') return;
    store.complete(id, [], material, linked);
    if (store.get(id)?.state !== 'built' && store.coldHearth() !== id) return;
    const at = store.pending.indexOf(id);
    if (at >= 0) store.pending.splice(at, 1);
  }

  override reader(): BuildingsReader {
    if (this.readerRef === null) throw new Error('14 buildings: reader before init');
    return this.readerRef;
  }

  serialize(): BuildingsStateV1 {
    return {
      stateVersion: 1,
      zoneAt: this.zones.serialize(),
      hearthId: this.buildings.hearthId,
      ...(this.buildings.nextHearthId === 0 ? {} : { nextHearthId: this.buildings.nextHearthId }),
      ...(this.buildings.hearthMovedAt === null ? {} : { hearthMovedAt: this.buildings.hearthMovedAt }),
      depots: this.buildings.depots.slice(),
      coffins: this.buildings.coffins.slice(),
      dirtyRooms: this.rooms.dirty.slice(),
      pendingToggles: this.pendingToggles.slice(),
      rng: (this.rng as RngStream).state(),
      pendingJobs: this.buildings.pending.slice(),
        magmaTouched: this.buildings.magmaPending.slice(),
        brokenFurniture: this.brokenFurniture.slice(),
        ...(this.buildings.lampLight.size > 0 ? { lampLight: Array.from(this.buildings.lampLight,
          ([tile, value]) => ({ tile, ...value })).sort((a, b) => a.tile - b.tile) } : {}),
      doorBreakProgress: Array.from(this.doorBreakProgress.entries()),
      ...(this.burial.dead.size > 0 ? { deadDwarves: this.burial.serialize() } : {}),
      ...(this.burial.assignments.size > 0 ? { burialAssignments: Array.from(this.burial.assignments.entries()).sort((a, b) => a[0] - b[0]) } : {}),
      ...(this.burial.remains.length > 0 ? { remainsOrders: this.burial.remains.slice() } : {}),
      ...(this.burial.cuts.size > 0 ? { slabNames: Array.from(this.burial.cuts.entries()).sort((a, b) => a[0] - b[0]) } : {}),
      ...(this.racks.day === null ? {} : { rackDay: { ...this.racks.day } }),
      ...this.remembered.serialize(),
      ...this.plans.serialize(),
      ...(this.buildings.alertUnheard() === null ? {} : { alertHandled: this.buildings.alertUnheard() as string }),
    };
  }

  /** Load step: a save from before 14 wrote down those who fell far away learns them from 27's book of what was left there. */
  learnFallenAbroad(dead: readonly { readonly id: EntityId; readonly name: string }[]): void {
    for (const { id, name } of dead) if (!this.buildings.host.entities.alive(id)) this.burial.withoutBody(id, name);
  }

  deserialize(state: BuildingsStateV1, ctx: InitContext): void {
    if (this.zonesRef === null) this.init(ctx);
    this.zones.deserialize(state.zoneAt);
    this.buildings.numberOlder();
    this.buildings.rebuildCovered();
    this.buildings.hearthId = state.hearthId;
    this.buildings.nextHearthId = state.nextHearthId ?? 0;
    this.buildings.hearthMovedAt = state.hearthMovedAt ?? null;
    this.buildings.depots.splice(0, this.buildings.depots.length, ...state.depots);
    this.buildings.coffins.splice(0, this.buildings.coffins.length, ...state.coffins);
    this.rooms.dirty.splice(0, this.rooms.dirty.length, ...state.dirtyRooms);
    this.pendingToggles.splice(0, this.pendingToggles.length, ...state.pendingToggles);
    this.burial.restore(state.deadDwarves ?? [], state.burialAssignments ?? [], state.remainsOrders ?? [], state.slabNames ?? []);
    this.remembered.restore(state.remembered ?? [], state.deathFacts ?? []);
    this.buildings.pending.length = 0;
    this.buildings.pending.push(...state.pendingJobs);
    this.buildings.magmaPending.length = 0;
      this.buildings.magmaPending.push(...(state.magmaTouched ?? []));
      this.brokenFurniture.splice(0, this.brokenFurniture.length, ...(state.brokenFurniture ?? []));
    this.buildings.lampLight.clear();
    for (const { tile, count, baseLit } of state.lampLight ?? []) this.buildings.lampLight.set(tile, { count, baseLit });
    this.doorBreakProgress.clear();
    if (state.doorBreakProgress) {
      for (const [id, count] of state.doorBreakProgress) {
        this.doorBreakProgress.set(id, count);
      }
    }
    this.racks.day = state.rackDay === undefined ? null : { ...state.rackDay };
    this.plans.deserialize(state.roomPlans);
    this.rng?.setState(state.rng);
    this.buildings.alertAsHandled(state.alertHandled);
  }
}
