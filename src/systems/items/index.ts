import { UNBURIED_DAYS } from '@systems/morale/constants';
import { unmarkSale } from '@systems/trade/depot-goods';
import { RENOWN_PORTABLE_CAP } from '@systems/threats/constants';
/**
 * 13 Items & storage: the system. `02-systems/13-items-and-storage.md`, `04-implementation/
 * tick-order.md` (13 items runs at `(tick − 1) % 10`: "haul job creation, rot queue, miasma,
 * counts, wealth") and `schemas/system-state.md` `ItemsState`.
 *
 * At `init` 13 installs its item API as the world's `items` service and its creator behind
 * `spawn.item` (D-068), so every system that makes or moves items goes through one place.
 */

import { reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { TileFlag, TileKind } from '@core/map3d';
import { ItemCore } from './api';
import { breakCarried, fragileMaterials } from './breakage';
import { applyClaimItem, applyDumpItem, applyForbidItem, applyMeltItem, type ItemCommandHost } from './commands';
import {
  applyLinkStockpile,
  applySetStockpileArtifacts,
  applySetStockpileCellar,
  applySetStockpileContainers,
  applySetStockpileFilter,
  applySetStockpilePriority,
  type StockpileCommandHost,
} from './stockpile-commands';
import { StockpileStore } from './stockpiles';
import { GraveReturns, returnKey } from './grave-returns';
import { Hauling, type HolderWant, type JobsView } from './hauling';
import { wieldedItem } from './item-effects';
import { AUTO_HAUL_REFUSE, BODY_DOOR_RADIUS, WEALTH_EVENT_STEP } from './constants';
import { removeLeavingEquipment } from './leaving';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import { dayIndexOf } from '@core/calendar';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import { cavernAt } from '@systems/terrain/api';
import { speciesHas } from '@core/species-flags';
import { C, ItemFlag } from '@core/components';
import type { MaterialsReader } from '@systems/materials/reader';
import { RotQueue } from './rot';
import { PowderHazards } from './powder';
import { bodiesInTheOpen, foeStones, outdoorTile, raisableAt, raisableBodies, risenRemains } from './bodies';
import { cellarDay, judgeCellar, type CellarHost } from './cellar';
import { compostHour } from './compost';
import { ItemFacts } from './facts';
import { makeReader, type ItemsReader } from './reader';
import { ItemSearch } from './search';
import type { ItemsStateV1 } from './state';

export { ItemCore, type ItemChange, type ItemListener } from './api';
export { BY_NAME_MATERIALS, leaveByName, leftByName } from './by-name';
export { ItemFacts, categoryUnder, type ItemTypeRow } from './facts';
export { artifactValue, isCraftCategory, itemValue, qualityPermille } from './value';
export { isAvailable } from './counts';
export { ARTIFACT_STREAMS, ArtifactFacts, artifactFacts, ofKind, type ArtifactPart, type ArtifactParts, type ItemArtEffect } from './artifacts';
export { artifactEffects, borneArtEffects, itemEffect, kindPercent, wieldedItem } from './item-effects';
export type { ArtifactRecord } from './artifact-list';
export type { HaulState, ItemsReader, RoomWanted, RotOutlook, StockCountView } from './reader';
export { ItemSearch, matches, type ItemFilter, type SearchOptions } from './search';
export {
  StockpileStore,
  STOCKPILE_PRESETS,
  STOCKPILE_MATERIAL_TAGS,
  CATEGORY_TREE,
  emptyFilter,
  defaultStockpile,
  presetFilter,
  type Slot,
  type ContainerNeeded,
} from './stockpiles';

export { Hauling, haulKey, dumpKey, stripKey } from './hauling';
export { returnKey, type ReturnOrder } from './grave-returns';

export const ITEMS_ID = '13';

const COMMAND_HANDLERS: Partial<Record<CommandType, (host: ItemCommandHost, cmd: Command) => CommandResult>> = {
  ForbidItem: applyForbidItem,
  ClaimItem: applyClaimItem,
  DumpItem: applyDumpItem,
  MeltItem: applyMeltItem,
};

const STOCKPILE_HANDLERS: Partial<Record<CommandType, (host: StockpileCommandHost, cmd: Command) => CommandResult>> = {
  SetStockpileFilter: applySetStockpileFilter,
  SetStockpileContainers: applySetStockpileContainers,
  SetStockpilePriority: applySetStockpilePriority,
  LinkStockpile: applyLinkStockpile,
  SetStockpileCellar: applySetStockpileCellar,
  SetStockpileArtifacts: applySetStockpileArtifacts,
};

interface ZoneViewLike {
  readonly type: string;
  readonly tiles: readonly TileIndex[];
}

export class ItemsSystem extends BaseSystem<ItemsStateV1> {
  readonly id = ITEMS_ID;
  readonly order = 13;
  override readonly cadence = 10;
  override readonly phase = 1;
  override readonly subscribes: readonly EventType[] = ['TilesChanged', 'BuildingCompleted', 'BuildingRemoved', 'ZoneChanged', 'ItemMelted', 'CreatureDied', 'CorpseCreated', 'SeasonChanged', 'ThiefEscaped', 'AttackResolved', 'DayPassed', 'HourPassed', 'IceMelted',
    'DamageDealt', 'Fell', 'CreatureStunned', 'CreatureUnconscious', 'FireHit',
    'KillRecorded', 'ArtifactBit', 'ArtifactHums', 'ArtifactStood'];
  override readonly ownsCommands: readonly CommandType[] = [
    'ForbidItem',
    'ClaimItem',
    'DumpItem',
    'MeltItem',
    'SetStockpileFilter',
    'SetStockpileContainers',
    'SetStockpilePriority',
    'LinkStockpile',
    'SetStockpileCellar',
    'SetStockpileArtifacts',
    'ReturnGraveGood',
  ];

  private coreRef: ItemCore | null = null;
  private search: ItemSearch | null = null;
  private storeRef: StockpileStore | null = null;
  private stockpileHost: StockpileCommandHost | null = null;
  private haulingRef: Hauling | null = null;
  private returnsRef: GraveReturns | null = null;
  private readerRef: ItemsReader | null = null;
  private rng: RngStream | null = null;
  private entitiesAt: (i: TileIndex) => readonly number[] = () => [];
  private wealthLastEmitted = 0;
  private rotRef: RotQueue | null = null;
  private powderRef: PowderHazards | null = null;
  private cellarRef: CellarHost | null = null;
  private readonly pendingDeaths = new Map<number, ItemsStateV1['pendingDeaths'][number]>();

  get core(): ItemCore {
    if (this.coreRef === null) throw new Error('13 items: used before init');
    return this.coreRef;
  }

  get stockpiles(): StockpileStore {
    if (this.storeRef === null) throw new Error('13 items: used before init');
    return this.storeRef;
  }

  get hauling(): Hauling {
    if (this.haulingRef === null) throw new Error('13 items: used before init');
    return this.haulingRef;
  }

  /** A stockpile's filter, containers, priority, links or tiles changed: `noHome` and its items are looked at again. */
  private stockpileChanged(id: number, tiles?: readonly TileIndex[]): void {
    this.hauling.stockpileChanged(id, tiles ?? this.stockpiles.tilesOf(id));
  }

  override init(ctx: InitContext): void {
    const world = ctx.world;
    const facts = new ItemFacts(ctx.registry);
    const core = new ItemCore({
      map: world.map,
      entities: world.entities,
      facts,
      spatial: () => world.services.spatial,
      emit: (event) => world.emit(event),
      tick: () => world.calendar.tick,
      // The wagon holds the embark supplies in its own container (D-074).
      holderTile: (id) => (ctx.readers.has('14') ? ctx.readers.of<{ holderTile(id: number): TileIndex }>('14').holderTile(id) : -1),
      destroyed: (id) => world.services.jobs.itemDestroyed?.(id),
      letOut: (creature, tile) => {
        const c = world.entities.get(creature, C.Creature);
        if (c === undefined || !world.entities.alive(creature)) return;
        world.entities.add(creature, C.Creature, { ...c, cagedIn: 0 });
        const tame = world.entities.get(creature, C.Tame);
        if (tame?.forSale === false) world.entities.add(creature, C.Tame, unmarkSale(tame));
        world.services.movement?.teleport(creature, tile);
      },
      gone: (creature) => {
        // One the merchants bought is off the map already (20 § Departure).
        if (!world.entities.alive(creature)) return;
        removeLeavingEquipment(world, creature);
        world.entities.destroy(creature);
      },
      thoughtOf: (name) => ctx.readers.has('10') && ctx.readers.of<{ hasIdeaNamed?(name: string): boolean }>('10').hasIdeaNamed?.(name) === true,
    });
    this.coreRef = core;
    this.rng = ctx.rng;
    this.entitiesAt = (i) => ctx.readers.entities.at(i);
    world.services.items = core;
    world.services.spawn.setItemCreator?.((type, material, at, count, quality, flags) => core.create(type, material, at, count, quality, flags));
    const readers = ctx.readers;
    const isItem = (id: EntityId): boolean => core.isItem(id);
    const itemsOn = (i: TileIndex): number[] => readers.entities.at(i).filter(isItem);
    const store = new StockpileStore({
      core,
      zone: (id) => (readers.has('14') ? readers.of<{ zone(id: number): ZoneViewLike | undefined }>('14').zone(id) : undefined),
      itemsOn,
      anyItemOn: (i) => (readers.has('spatial') ? readers.spatial.someAt(i, isItem) : itemsOn(i).length > 0),
      eachItemOn: (i, fn) => {
        if (!readers.has('spatial')) {
          for (const id of itemsOn(i)) fn(id);
          return;
        }
        readers.spatial.eachAt(i, (id) => { if (core.isItem(id)) fn(id); });
      },
      buildingAt: (i) => world.map.buildingAtTile(i),
      // 13 § Stockpiles: solid or open terrain, or a built building that blocks walkers, leaves no place to stand.
      standable: (i) => {
        const kind = world.map.kindAt(i);
        if (kind === TileKind.Wall || kind === TileKind.Tree || kind === TileKind.Boulder || kind === TileKind.Open || kind === TileKind.Fortification) return false;
        return !readers.has('14') || !readers.of<{ blocksMovementAt(i: TileIndex, cls: 'walker'): boolean }>('14').blocksMovementAt(i, 'walker');
      },
      wagon: () => (readers.has('14') ? readers.of<{ wagon(): EntityId }>('14').wagon() : 0),
    });
    this.storeRef = store;
    const classes = new Set<string>();
    const materials = ctx.registry.table<{ id: string; class: string }>('materials');
    for (let m = 1; m <= materials.size; m += 1) classes.add(materials.byIndex(m)?.class ?? '');
    // 13 § Aging in a cellar: dark is no `lit` flag and no comfort light (14), warm is 05's temperature.
    const cellar: CellarHost = {
      core,
      store,
      dark: (i) => !world.map.hasFlag(i, TileFlag.Lit) &&
        !(readers.has('14') && readers.of<{ comfortLightAt(i: TileIndex): boolean }>('14').comfortLightAt(i)),
      temperature: (i) => readers.of<MaterialsReader>('05').temperatureAt(i),
      emit: (event) => world.emit(event),
    };
    this.cellarRef = cellar;
    this.stockpileHost = {
      store,
      materialClasses: classes,
      changed: (id) => {
        this.hauling.refused(id);
        this.stockpileChanged(id);
      },
      judgeCellar: (id) => judgeCellar(cellar, store.tilesOf(id)),
    };
    this.search = new ItemSearch({
      core,
      entities: readers.entities,
      spatial: () => (readers.has('spatial') ? readers.spatial : null),
      pathing: () => (readers.has('pathing') ? readers.pathing : null),
      stockpileAt: (i) => store.stockpileAt(i),
    });
    this.rotRef = new RotQueue(core, store, (tile) => readers.of<MaterialsReader>('05').temperatureAt(tile),
      () => (readers.has('14') ? readers.of<{ wagon(): EntityId }>('14').wagon() : 0));
    this.powderRef = new PowderHazards(core);
    const returns = new GraveReturns(core, readers, () => (readers.has('11') ? readers.of<JobsView>('11') : null));
    this.returnsRef = returns;
    this.readerRef = makeReader(core, readers.entities, this.search, store, () => this.hauling.wants.length,
      (tile) => this.rotRef?.miasma.has(tile) ?? false,
      (tick) => world.entities.with(C.Corpse, C.Item).some((id) => {
        const corpse = world.entities.get(id, C.Corpse);
          return corpse?.dwarfName !== null && corpse?.dwarfName !== undefined && corpse.memorialized !== true && tick - corpse.diedTick > UNBURIED_DAYS * TICKS_PER_DAY;
      }),
      (id) => this.rotRef?.outlook(id, world.calendar.tick) ?? null,
      (id) => this.hauling.haulState(id),
      { beyond: () => this.hauling.beyondCount(), waitsForRoom: (id) => this.hauling.waitsForRoom(id), wantRoom: () => this.hauling.wantRoom(Math.floor(world.calendar.tick / TICKS_PER_HOUR)) },
      {
        raisableAt: (id) => raisableAt(core, ctx.registry, world.entities, id),
        raisableBodies: () => raisableBodies(core, ctx.registry, world.entities),
        bodiesInTheOpen: () => bodiesInTheOpen(core, ctx.registry, world.entities, (tile) => outdoorTile(world.map, tile)),
      },
      { inGrave: (id) => returns.inGrave(id), returnable: (id) => returns.returnable(id), returnOrdered: (id) => returns.ordered(id) });
    type BuildingsView = {
      zoneAt(i: TileIndex): number;
      zone(id: number): { readonly type: string; readonly tiles: readonly TileIndex[] } | undefined;
      zonesOfType(type: string): number[];
      doorAt(i: TileIndex): boolean;
    };
    const b = (): BuildingsView | null => (readers.has('14') ? readers.of<BuildingsView>('14') : null);
    const zoneTypes = new Map<EntityId, string>();
    let zoneTypesAt = -1;
    /** The areas the hall's dwarves stand in, read once a tick, when hauling first asks. */
    let peopled: ReadonlySet<number> | null = null;
    let peopledAt = -1;
    /** 14's side of 13 § Buildings that want items. */
    type HoldersView = { withWants(): EntityId[]; holderWants(id: EntityId): HolderWant[] };
    const hauling = new Hauling({
      core,
      store,
      cadence: this.cadence,
      jobs: () => world.services.jobs,
      jobsView: () => (readers.has('11') ? readers.of<JobsView>('11') : null),
      haulsRefuse: () => !readers.has('11') || readers.of<{ standingOrder?(name: string): boolean }>('11').standingOrder?.(AUTO_HAUL_REFUSE) !== false,
      zoneTypeAt: (i) => {
        const v = b();
        if (v === null) return '';
        const z = v.zoneAt(i);
        if (z === 0) return '';
        // 14's view of a zone is a fresh copy of its tiles and settings: its type is kept until a zone is written.
        const revision = world.entities.revision(C.Zone);
        if (revision !== zoneTypesAt) {
          zoneTypes.clear();
          zoneTypesAt = revision;
        }
        let type = zoneTypes.get(z);
        if (type === undefined) {
          type = v.zone(z)?.type ?? '';
          zoneTypes.set(z, type);
        }
        return type;
      },
      zonesOfType: (type) => {
        const v = b();
        if (v === null) return [];
        return v.zonesOfType(type).map((id) => ({ id, tiles: v.zone(id)?.tiles ?? [] }));
      },
      walkable: (i) => !readers.has('pathing') || readers.pathing.passable(i, 'walker', { faction: 'fortress' }),
      sameArea: (a, b) => {
        if (!readers.has('pathing')) return true;
        const label = readers.pathing.labelOf(a, 'walker');
        return label !== 0 && label === readers.pathing.labelOf(b, 'walker');
      },
      areaOf: (t) => (readers.has('pathing') ? readers.pathing.labelOf(t, 'walker') : 1),
      peopled: () => {
        if (!readers.has('pathing')) return null;
        if (peopledAt !== world.calendar.tick) {
          peopledAt = world.calendar.tick;
          const areas = new Set<number>();
          for (const id of world.entities.with(C.Brain, C.Creature, C.Position)) {
            const p = world.entities.get(id, C.Position);
            if (p === undefined || world.entities.get(id, C.Creature)?.faction !== 'fortress' || !world.map.inBounds(p.x, p.y, p.z)) continue;
            areas.add(readers.pathing.labelOf(world.map.index(p.x, p.y, p.z), 'walker'));
          }
          areas.delete(0);
          peopled = areas.size === 0 ? null : areas;
        }
        return peopled;
      },
      emit: (event) => world.emit(event),
      inTheWay: (diedTick, from, to) => {
        const { map } = world;
        if (world.calendar.tick - diedTick < TICKS_PER_DAY) return false;
        if (map.hasFlag(from, TileFlag.Outdoor)) {
          // (Out of doors it gives no miasma: nobody hurries it in under a roof.)
          if (to >= 0 && !map.hasFlag(to, TileFlag.Outdoor)) return false;
        } else if (cavernAt(map.zOf(from)) === 0) return true;
        const v = b();
        if (v === null) return false;
        for (let dy = -BODY_DOOR_RADIUS; dy <= BODY_DOOR_RADIUS; dy += 1) for (let dx = -BODY_DOOR_RADIUS; dx <= BODY_DOOR_RADIUS; dx += 1) {
          const near = map.offset(from, dx, dy, 0);
          if (near >= 0 && v.doorAt(near)) return true;
        }
        return false;
      },
      holders: () => (readers.has('14') ? readers.of<HoldersView>('14').withWants() : []),
      holderWants: (id) => {
        const v = readers.has('14') ? readers.of<HoldersView>('14') : null;
        const bld = world.entities.get(id, C.Building);
        if (v === null || bld === undefined || bld.state !== 'built') return null;
        const wants = v.holderWants(id);
        if (wants.length === 0) return null;
        // An impassable holder (a drying rack, a nitre bed) is searched from, and worked beside, a walkable
        // tile next to it: next to its origin first, then next to each other tile of its footprint.
        const passable = (i: TileIndex): boolean => !readers.has('pathing') || readers.pathing.passable(i, 'walker', { faction: 'fortress' });
        let tile = bld.origin;
        if (!passable(tile)) {
          const footprint = new Set(bld.footprint);
          search: for (const from of [bld.origin, ...bld.footprint.filter((t) => t !== bld.origin)]) {
            for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
              const next = world.map.offset(from, dx, dy, 0);
              if (next >= 0 && !footprint.has(next) && passable(next)) { tile = next; break search; }
            }
          }
        }
        return { wants, tile };
      },
      wishedHolder: () => (readers.has('10') ? readers.of<{ whimBed?(): { id: EntityId; stuffing: number } | null }>('10').whimBed?.() ?? null : null),
      nearestOf: (types, from, count, materials) =>
        this.search?.findItems(materials === undefined ? { types: types.slice() } : { types: types.slice(), materialIds: materials.slice() }, count, from) ?? [],
    });
    this.haulingRef = hauling;
    core.listen((id, change) => hauling.onChange(id, change));
    core.listen((id, change) => {
      // 13 § The compost heap: an item picked up or put in a container loses its count.
      if ((change === 'lifted' || change === 'contained') && (core.get(id)?.compostAt ?? 0) > 0) core.setCompostAt(id, 0);
      this.rotRef?.changed(id, change);
      if (change === 'placed' || change === 'lifted' || change === 'contained')
        for (const child of core.container(id)?.contents ?? []) this.rotRef?.changed(child, 'placed');
    });
    // `13` § Registrations: the stocks panel and the `StockpileFull` note.
    ctx.register.panel({ id: 'stocks', title: 'Stocks', hotkey: 's' });
    ctx.register.announcement('StockpileFull', { severity: 'note', stringKey: 'announce.stockpile_full' });
    ctx.register.announcement('MiasmaSpread', { severity: 'alert', stringKey: 'announce.miasma_from' });
    // § Artifacts: how one came or went is its line's key; `made` has 10's line.
    const artifactLine = (event: 'ArtifactGained' | 'ArtifactLost', severity: 'note' | 'alert', values: readonly string[]): void =>
      ctx.register.announcement(event, { severity, stringKey: event === 'ArtifactGained' ? 'announce.artifact.gained' : 'announce.artifact.lost', keyField: 'how', oneOf: { field: 'how', values } });
    artifactLine('ArtifactGained', 'alert', ['vault', 'taken', 'regained']);
    artifactLine('ArtifactGained', 'note', ['bought', 'found']);
    artifactLine('ArtifactLost', 'alert', ['stolen', 'looted', 'carried_off', 'destroyed', 'left_abroad']);
    artifactLine('ArtifactLost', 'note', ['sold', 'gifted']);
    // 16 § Bearing an artifact: one its bearer no longer holds, by no order; an order is told by the view it was given in.
    ctx.register.announcement('BearerSet', { severity: 'alert', stringKey: 'announce.artifact.fell', keyField: 'fell', oneOf: { field: 'fell', values: ['death', 'dropped'] } });
    // 03 § Blasting, the hazards: water or rain spoiled powder or a keg.
    ctx.register.announcement('PowderSpoiled', { severity: 'note', stringKey: 'announce.powder_spoiled' });
    // `13` § Registrations: job producer `items` (`haul_to_stockpile`, `haul_to_dump`, `strip_corpse`, `return_grave_good`).
    ctx.register.jobProducer({
      id: 'items',
      produce: () => {},
      onComplete: (done) => {
        const job = done as Parameters<Hauling['complete']>[0];
        if (job.key === returnKey(job.target.ref)) returns.laid(job.target.ref);
        else hauling.complete(job);
      },
      onStandingOrder: (name, on) => {
        if (name === AUTO_HAUL_REFUSE) hauling.refuseOrder(on);
      },
      onJobEvent: (event) => {
        if (event.type !== 'JobCancelled') return;
        const jobId = event['jobId'] as number;
        for (const key of Array.from(store.reservations.keys())) if (store.reservations.get(key) === jobId) store.releaseKey(key);
      },
    });
  }

  /** The items tick: `StocksChanged` for the types whose counts moved; `WealthChanged` past the step. */
  override tick(ctx: TickContext): void {
    const core = this.core;
    for (const death of Array.from(this.pendingDeaths.values()).sort((a, b) => a.id - b.id)) {
      if (ctx.world.map.validIndex(death.tile)) this.rotRef?.createCorpse(ctx, death.id, death.species, death.tile, death.name, death.wornItems, death.foreign);
    }
    this.pendingDeaths.clear();
    this.rotRef?.tick(ctx);
    // 13 § Items and hazards: powder that fire or heat reaches goes off, and water spoils it.
    this.powderRef?.tick(ctx);
    this.hauling.tick(ctx);
    this.returnsRef?.tick(ctx);
    const types = core.counts.takeDirty();
    if (types.length > 0) ctx.emit({ type: 'StocksChanged', types });
    const wealth = core.wealth + core.buildingWealth;
    ctx.world.fortress.wealthCached = wealth;
    if (Math.abs(wealth - this.wealthLastEmitted) > WEALTH_EVENT_STEP) {
      this.wealthLastEmitted = wealth;
      ctx.emit({ type: 'WealthChanged', wealth });
    }
  }

  /**
   * 13 § Corpses: a dead creature's `remains` (its species row) appear with it as `foreign` items,
   * each made of the material that shares its id, and go onto the corpse with its worn gear, so
   * `strip_corpse` recovers them. No rng.
   */
  private spawnRemains(ctx: TickContext, species: number, tile: TileIndex): number[] {
    const row = ctx.registry.table<{ id: string; remains?: readonly { item: string; count: number }[] }>('creatures').byIndex(species);
    if (row?.remains === undefined || !ctx.world.map.validIndex(tile)) return [];
    const items = ctx.registry.table('items');
    const materials = ctx.registry.table('materials');
    const out: number[] = [];
    for (const { item, count } of row.remains) {
      if (!items.has(item) || !materials.has(item) || count <= 0) continue;
      const id = ctx.spawn.item(items.index(item), materials.index(item), tile, count);
      if (id === 0) continue;
      this.core.setFlag(id, ItemFlag.Foreign, true);
      out.push(id);
    }
    return out;
  }

  /** § Corpses: a death with no corpse by its species: what it wore and carried, and its row's `bones`, lie on its tile as unowned stock. */
  private layDown(ctx: TickContext, id: EntityId, species: number, tile: TileIndex, worn: readonly EntityId[]): void {
    const core = this.core;
    if (core === null || !ctx.world.map.validIndex(tile)) return;
    for (const itemId of new Set([...worn, ...core.carriedItems(id)])) {
      const it = core.get(itemId);
      if (it !== undefined && (it.carriedBy === 0 || it.carriedBy === id) && it.containerId === 0) core.dropAt(itemId, tile);
    }
    const bones = ctx.registry.table<{ id: string; bones?: { item: string; count: number } }>('creatures').byIndex(species)?.bones;
    if (bones !== undefined) ctx.world.services.spawn.item(ctx.registry.table('items').index(bones.item), ctx.registry.table('materials').index('bone'), tile, bones.count);
  }

  /**
   * 13 § Containers in play (T-579): a creature that holds a load in its own `Container` (a caravan's
   * pack animal, 20) and dies drops it on its death tile, where it lies as unowned stock that is no
   * longer the merchants'; a load with no tile to fall on goes with the creature, as `left_map`.
   */
  private dropLoad(ctx: TickContext, creature: EntityId, tile: TileIndex): void {
    const core = this.core;
    const load = core.container(creature)?.contents;
    if (load === undefined || load.length === 0) return;
    const onMap = ctx.world.map.validIndex(tile);
    for (const itemId of load.slice()) {
      if (!core.isItem(itemId)) continue;
      if (!onMap) {
        core.destroy(itemId, 'left_map');
        continue;
      }
      core.setFlag(itemId, ItemFlag.Merchant, false);
      core.setFlag(itemId, ItemFlag.AtDepot, false);
      core.dropAt(itemId, tile);
    }
  }

  /** The stones that split at a holder's death (derived from content, never saved). */
  private foeStones: ReadonlySet<number> | null = null;
  /** The `fragile` material indices (derived from content, never saved). */
  private fragile: ReadonlySet<number> | null = null;

  override handle(event: GameEvent, ctx: TickContext): void {
    const core = this.core;
    // 03 § Blasting, blasting oil: a carrier hit, fallen or knocked down sets off the casks it carries.
    // 03 § Blasting, the hazards: a fire hit (`ignite`) sets off the powder its target carries.
    if (event.type === 'FireHit') {
      const carrier = event['id'];
      if (typeof carrier === 'number' && carrier !== 0) this.powderRef?.fireHit(ctx, carrier);
      return;
    }
    if (event.type === 'DamageDealt' || event.type === 'Fell' || event.type === 'CreatureStunned' || event.type === 'CreatureUnconscious') {
      if (event.type === 'DamageDealt' && !(Number(event['amount']) > 0)) return;
      const carrier = event.type === 'DamageDealt' ? event['defenderId'] : event['id'];
      if (typeof carrier === 'number' && carrier !== 0) this.powderRef?.jolt(ctx, carrier);
      return;
    }
    // § Artifacts, State: what an artifact has done, a foe killed with it and a dwarf it has cut.
    if (event.type === 'KillRecorded') {
      const killer = event['killerId'];
      if (event['hostile'] !== true || typeof killer !== 'number' || core.host.entities.get(killer, C.Creature)?.faction !== 'fortress') return;
      core.countKill(wieldedItem(core.host.entities, killer));
      return;
    }
    if (event.type === 'ArtifactBit' || event.type === 'ArtifactHums' || event.type === 'ArtifactStood') {
      const art = core.get(event['itemId'] as EntityId)?.art;
      if (art === undefined) return;
      if (event.type === 'ArtifactBit') art.bitten = [...(art.bitten ?? []), event['dwarfId'] as EntityId];
      else if (event.type === 'ArtifactHums') art.humDay = dayIndexOf(ctx.tick);
      else art.stoodDay = dayIndexOf(ctx.tick);
      return;
    }
    if (event.type === 'CreatureDied') {
      const id = event['id']; const tile = event['tile'];
      const species = event['species'] ?? (typeof id === 'number' ? core.host.entities.get(id, C.Creature)?.species : undefined);
      const faction = event['faction'] ?? (typeof id === 'number' ? core.host.entities.get(id, C.Creature)?.faction : undefined);
      if (typeof id === 'number') core.dying = id;
      if (typeof id === 'number' && !core.isItem(id)) this.dropLoad(ctx, id, typeof tile === 'number' ? tile : -1);
      if (typeof id === 'number') {
        for (const itemId of core.host.entities.with(C.Item)) {
          const item = core.get(itemId);
          if (item?.ownerId === id) core.setOwner(itemId, 0);
          // Older saves may retain a personal reservation after its activity plan was lost.
          if (item?.reservedBy === id) {
            core.release(itemId);
            ctx.emit({ type: 'ItemReleased', itemId, jobId: id });
          }
        }
      }
      // § Corpses: a foe's stone in what it held splits (`spells.wielder`), and a risen leaves its own remains.
      if (typeof id === 'number') {
        const held = Array.isArray(event['wornItems']) ? (event['wornItems'] as number[]) : [];
        this.foeStones ??= foeStones(ctx.registry);
        for (const itemId of new Set([...held, ...core.carriedItems(id)])) if (this.foeStones.has(core.get(itemId)?.stone ?? -1)) core.splitStone(itemId);
        const risen = core.host.entities.get(id, C.Risen);
        if (risen !== undefined && typeof tile === 'number' && typeof species === 'number') risenRemains(ctx, core, id, risen, species, tile, held, String(event['cause'] ?? ''));
      }
      // § Corpses: a species of the word `noCorpse` lays down what it bore and its row's bones. At a dawn (18) it is already done.
      if (typeof id === 'number' && typeof tile === 'number' && typeof species === 'number' && event['cause'] !== 'dawn' && speciesHas(ctx.registry, species, 'noCorpse')) {
        this.layDown(ctx, id, species, tile, Array.isArray(event['wornItems']) ? (event['wornItems'] as number[]) : []);
      }
      // 25 § Summons: a summoned species leaves no corpse. Nor does a death whose emitter left its own
      // remains (`noCorpse`: 08's slaughter made its corpse, 18's restless dead collapsed to bones).
      const summoned = typeof species === 'number' &&
        ctx.registry.table<{ id: string; flags?: { summoned?: boolean } }>('creatures').byIndex(species)?.flags?.summoned === true;
      if (typeof id === 'number' && typeof tile === 'number' && typeof species === 'number' && !summoned && event['noCorpse'] !== true) {
        const equip = core.host.entities.get(id, C.Equipment);
        const wornItems = Array.isArray(event['wornItems']) ? (event['wornItems'] as number[]).slice() : equip === undefined ? [] :
          [equip.weapon, equip.shield, equip.quiver, ...Object.values(equip.armor), ...Object.values(equip.clothing)]
            .filter((itemId) => itemId !== 0 && core.isItem(itemId));
        // A body it was dragging off (08 § Habits) and a great beast's hoard (18) lie beside its own; anything else it held lies with it.
        const hoard = core.host.entities.get(id, C.Hostile)?.role === 'beast';
        for (const itemId of core.carriedItems(id)) {
          if ((hoard || core.host.entities.has(itemId, C.Corpse)) && ctx.world.map.validIndex(tile)) core.dropAt(itemId, tile);
          else wornItems.push(itemId);
        }
        // § Corpses: the event's list was taken at the death; what has left the creature since (its
        // kit fell from arms it lost and another soldier took it up, 16 § Equipment) is no longer its.
        const stillIts = wornItems.filter((itemId) => {
          const it = core.get(itemId);
          return it === undefined || ((it.carriedBy === 0 || it.carriedBy === id) && it.containerId === 0);
        });
        wornItems.length = 0;
        wornItems.push(...stillIts, ...this.spawnRemains(ctx, species, tile));
        const death = { id, tile, species, name: typeof event['name'] === 'string' ? event['name'] : core.host.entities.get(id, C.Creature)?.name ?? null,
          wornItems: Array.from(new Set(wornItems)).sort((a, b) => a - b),
          ...(typeof faction === 'string' && faction !== 'fortress' ? { foreign: true } : {}) };
        // 13 § Corpses: a dwarf's child is never raised, so its body says it is one's.
        const child = species === ctx.registry.table('creatures').index('dwarf') && Number(event['ageTicks'] ?? Infinity) < ADULT_AGE_YEARS * TICKS_PER_YEAR;
        // A removed creature cannot remain the carrier until the next items cadence.
        // Keep queued deaths readable for older saves and initialization-only callers.
        if (this.rotRef !== null && ctx.world.map.validIndex(tile)) {
          this.pendingDeaths.delete(id);
          this.rotRef.createCorpse(ctx, id, species, tile, death.name, death.wornItems, death.foreign, child);
        } else this.pendingDeaths.set(id, death);
      }
      core.dying = 0;
    } else if (event.type === 'AttackResolved') {
      // § Containers in play: a pot or a clay jug a struck creature carries breaks.
      const defender = event['defenderId'];
      if (event['outcome'] === 'hit' && typeof defender === 'number') {
        this.fragile ??= fragileMaterials(ctx.registry);
        breakCarried(core, this.fragile, defender);
      }
    } else if (event.type === 'CorpseCreated') {
      const id = event['creatureId'];
      if (typeof id === 'number') this.pendingDeaths.delete(id);
    } else if (event.type === 'ThiefEscaped') {
      const itemId = event['itemId'] as number | undefined;
      if (typeof itemId === 'number' && core.host.entities.alive(itemId)) {
        const partyId = Number(event['partyId'] ?? 0);
        const party = ctx.world.entities.get(partyId, C.Party);
        ctx.world.services.losses?.carriedOff(itemId, partyId, ctx);
        // What lies in a bin goes with it, and how it went is told of it as of the bin.
        if (party !== undefined && party.purpose !== 'thief') for (const id of [itemId, ...core.container(itemId)?.contents ?? []]) core.loseArtifact(id, 'looted');
        core.destroy(itemId, 'stolen');
      }
    } else if (event.type === 'DayPassed') {
      if (this.cellarRef !== null) cellarDay(this.cellarRef);
      // 13 § Rot: rot speeds are sampled again each day, so a larder that warms or cools (a forge
      // beside it, its fire gone out) rots at its new speed from the next day.
      this.rotRef?.resampleMoved();
      this.hauling.sweepContainers();
      core.settleHanging();
    } else if (event.type === 'HourPassed') {
      compostHour(core, this.stockpiles, ctx);
      this.hauling.restockHospitals();
      this.hauling.sweepRefuse();
      this.hauling.sweepForeign();
      this.hauling.drawArtifacts();
      this.hauling.letGoBeyond();
      this.hauling.hurryBodies(ctx.tick);
    } else if (event.type === 'SeasonChanged' || event.type === 'IceMelted') {
      // 13 § Rot: a season's weather, or an ice larder's walls gone (05), changes rot speeds.
      this.rotRef?.resample();
    } else if (event.type === 'TilesChanged') {
      for (const t of event['tiles'] as readonly TileIndex[]) core.settleTile(t, this.entitiesAt);
      this.hauling.groundChanged(event['tiles'] as readonly TileIndex[]);
    } else if (event.type === 'ItemMelted') {
      // 13 § Events consumed: "`MagmaContact` (04): items with `meltsAt ≤ MAGMA_C` are destroyed with
      // `ItemMelted` (05 decides; this system destroys)".
      const id = event['id'] as number;
      if (core.host.entities.alive(id)) core.destroy(id, 'melted');
    } else if (event.type === 'BuildingCompleted') {
      // 14 § Value: "Each built building contributes `materialValue + type.valueBonus`".
      core.buildingWealth += typeof event['value'] === 'number' ? (event['value'] as number) : 0;
      // A built container in a stockpile or hospital (a hospital's chest) gives it slots.
      const building = core.host.entities.get(event['id'] as number, C.Building);
      // A building that blocks walkers takes the slot of the tile it stands on.
      if (building !== undefined) this.hauling.groundChanged(building.footprint);
      if (building !== undefined && building.itemId !== 0 && core.container(building.itemId) !== undefined &&
        building.footprint.some((t) => this.stockpiles.stockpileAt(t) !== 0)) this.hauling.slotsGained();
    } else if (event.type === 'BuildingRemoved') {
      core.buildingWealth -= typeof event['value'] === 'number' ? (event['value'] as number) : 0;
    } else if (event.type === 'ZoneChanged') {
      if (event['zoneType'] !== 'stockpile' && event['zoneType'] !== 'hospital' && event['zoneType'] !== 'compost') return;
      const id = event['zoneId'] as number;
      const change = event['change'];
      const tiles = (event['tiles'] as readonly TileIndex[] | undefined) ?? [];
      if (change === 'removed') {
        this.stockpiles.removed(id);
        this.hauling.cancelBoundFor(id);
      } else {
        this.stockpiles.ensure(id);
        if (change === 'resized') this.stockpiles.syncTiles(id);
      }
      this.stockpileChanged(id, tiles);
      this.rotRef?.resample();
    }
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    const spHandler = STOCKPILE_HANDLERS[cmd.type];
    if (spHandler !== undefined) return spHandler(this.stockpileHost as StockpileCommandHost, cmd);
    if (cmd.type === 'ReturnGraveGood') return this.returnsRef?.order(cmd, ctx) ?? reject('not_found');
    const handler = COMMAND_HANDLERS[cmd.type];
    if (handler === undefined) return reject('not_found');
    return handler({ core: this.core, entities: ctx.readers.entities, jobs: ctx.jobs, inGrave: (id) => this.returnsRef?.inGrave(id) === true, keep: (id) => this.hauling.keep(id) }, cmd);
  }

  override reader(): ItemsReader {
    if (this.readerRef === null) throw new Error('13 items: reader before init');
    return this.readerRef;
  }

  serialize(): ItemsStateV1 {
    const core = this.core;
    return {
      stateVersion: 1,
      wantsHauling: this.hauling.wants.slice(),
      noHome: this.hauling.noHome.slice(),
      slotReservations: Array.from(this.stockpiles.reservations.keys())
        .sort()
        .map((k): [string, number] => [k, this.stockpiles.reservations.get(k) as number]),
      rotQueue: this.rotRef?.serializeQueue() ?? [],
      rotRecords: Array.from(this.rotRef?.records.values() ?? []).sort((a, b) => a.id - b.id).map((r) => ({ ...r })),
      miasmaTiles: Array.from(this.rotRef?.miasma ?? []).sort((a, b) => a[0] - b[0]),
      pendingDeaths: Array.from(this.pendingDeaths.values()).sort((a, b) => a.id - b.id),
      counts: core.counts.serialize(),
      wealthCached: core.wealth,
      wealthLastEmitted: this.wealthLastEmitted,
      stockpileTiles: Array.from(this.stockpiles.tiles.keys())
        .sort((a, b) => a - b)
        .map((t): [TileIndex, number] => [t, this.stockpiles.tiles.get(t) as number]),
      rng: (this.rng as RngStream).state(),
      dirtyTypes: core.counts.dirty.slice(),
      fullStockpiles: this.hauling.full.slice(),
      buildingWealth: core.buildingWealth,
      explicitPriority: this.stockpiles.explicitPriority.slice(),
      incomingContainers: Array.from(this.stockpiles.incomingContainers.keys())
        .sort((a, b) => a - b)
        .map((c): [number, number] => [c, this.stockpiles.incomingContainers.get(c) as number]),
      ...(core.artifacts.records.length > 0 ? { artifacts: core.artifacts.serialize() } : {}),
      ...(this.hauling.review !== null ? { noHomeReview: { ...this.hauling.review } } : {}),
    };
  }

  /** 14 § Value: the built buildings' sum, as `BuildingCompleted` and `BuildingRemoved` keep it (T-1452). */
  private recountBuildingWealth(ctx: InitContext): number {
    const buildings = ctx.readers.of<{ value(id: EntityId): number }>('14');
    let sum = 0;
    for (const id of ctx.world.entities.with(C.Building)) sum += buildings.value(id);
    return sum;
  }

  /**
   * T-1452, at a load once the saved queue is back (save-format.md § Load procedure): a `BuildingCompleted` or
   * `BuildingRemoved` still queued had not yet reached the running sum the save kept, while the recount above sees
   * the building as it now stands; this takes each such step back out, so a same-build save keeps its sum to the
   * mark and the queued event moves it as it would have.
   */
  queuedAtLoad(events: readonly GameEvent[]): void {
    for (const event of events) {
      const value = typeof event['value'] === 'number' ? (event['value'] as number) : 0;
      if (event.type === 'BuildingCompleted') this.core.buildingWealth -= value;
      else if (event.type === 'BuildingRemoved') this.core.buildingWealth += value;
    }
  }

  deserialize(state: ItemsStateV1, ctx: InitContext): void {
    if (this.coreRef === null) this.init(ctx);
    const core = this.core;
    core.artifacts.restore(state.artifacts ?? []);
    core.rebuildStockCounts();
    // T-1161: each item's portable term at renown's cap is written at the load, not by the first new day's renown (18),
    // which read 25,000 items in a loop run once.
    core.portableWealth(RENOWN_PORTABLE_CAP);
    core.resetSearchIndex();
    core.counts.dirty.length = 0;
    core.counts.dirty.push(...state.dirtyTypes);
    // T-1452: the item wealth is recounted above and the furniture's here, at this build's values (a save from before
    // a value change kept the old ones for good); a same-build save gives the saved sums. The last emitted stays as
    // saved, so the next `WealthChanged` reports the step.
    core.buildingWealth = ctx.readers.has('14') ? this.recountBuildingWealth(ctx) : state.buildingWealth;
    this.wealthLastEmitted = state.wealthLastEmitted;
    const hauling = this.hauling;
    hauling.forgetParked();
    hauling.wants.length = 0;
    hauling.wants.push(...state.wantsHauling);
    hauling.noHome.length = 0;
    hauling.noHome.push(...state.noHome);
    hauling.restored();
    hauling.full.length = 0;
    hauling.full.push(...state.fullStockpiles);
    hauling.review = state.noHomeReview !== undefined ? { ...state.noHomeReview } : null;
    const store = this.stockpiles;
    store.reservations.clear();
    for (const [k, j] of state.slotReservations) store.reservations.set(k, j);
    store.tiles.clear();
    for (const [t, id] of state.stockpileTiles) store.tiles.set(t, id);
    store.explicitPriority.length = 0;
    store.explicitPriority.push(...state.explicitPriority);
    store.incomingContainers.clear();
    for (const [c, sp] of state.incomingContainers) store.incomingContainers.set(c, sp);
    this.rng?.setState(state.rng);
    this.rotRef?.records.clear();
    for (const rec of state.rotRecords ?? []) this.rotRef?.records.set(rec.id, { ...rec });
    this.rotRef?.deserializeQueue(state.rotQueue);
    this.rotRef?.rebuildSources();
    this.rotRef?.miasma.clear();
    for (const [tile, expiry] of state.miasmaTiles) this.rotRef?.miasma.set(tile, expiry);
    this.pendingDeaths.clear();
    for (const death of state.pendingDeaths ?? []) this.pendingDeaths.set(death.id, death);
  }
}
