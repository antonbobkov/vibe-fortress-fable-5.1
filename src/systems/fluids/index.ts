/**
 * 04 Fluids: the system. `02-systems/04-fluids.md`, `04-implementation/algorithms/fluids.md`,
 * `tick-order.md` (04 runs every second tick: the water step, and the magma step every fourth
 * tick) and `schemas/system-state.md` `FluidsState`.
 */

import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import { isBodiless } from '@core/species-flags';
import { C } from '@core/components';
import type { TileIndex } from '@core/types';
import { FLUID_TICK_CADENCE_WATER } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings/reader';
import { shutsWay } from '@systems/buildings/shuts-way';
import { killCreature } from '@systems/health/tick';
import { makeReader, type FluidsReader } from './reader';
import { FluidSim } from './step';
import { Freezer } from './freeze';
import { tellOutbreaks, type Outbreak } from './outbreak';
import type { MaterialsReader } from '@systems/materials/reader';
import type { MovementClass } from '@core/types';
import type { FluidsStateV1 } from './state';

export { FluidSim } from './step';
export type { FluidsReader, FluidTypeName } from './reader';

/** The id 04 registers its reader under. */
export const FLUIDS_ID = '04';

export interface FluidsOptions {
  /** River outflow tiles of the generated map (`LocalMapResult.sinks`). */
  readonly sinks?: readonly TileIndex[];
}

const BUILDINGS_ID = '14';

export class FluidsSystem extends BaseSystem<FluidsStateV1> {
  readonly id = FLUIDS_ID;
  readonly order = 4;
  override readonly cadence = FLUID_TICK_CADENCE_WATER;
  override readonly phase = 0;
  override readonly subscribes: readonly EventType[] = ['TilesChanged', 'BuildingStateChanged', 'EntitiesMoved', 'TemperatureTick', 'HabitActed'];

  private readonly options: FluidsOptions;
  private simRef: FluidSim | null = null;
  private freezerRef: Freezer | null = null;
  private readerRef: FluidsReader | null = null;
  private rng: RngStream | null = null;
  /** The building types a fluid waits behind: floodgates, bridges and hatches. */
  private readonly gates = new Set<number>();
  /** The magma that has lately run out where dwarves walk, by where it began. */
  private readonly outbreaks: Outbreak[] = [];

  constructor(options: FluidsOptions = {}) {
    super();
    this.options = options;
  }

  /** The live simulation; valid after `init`. */
  get sim(): FluidSim {
    if (this.simRef === null) throw new Error('04 fluids: used before init');
    return this.simRef;
  }

  /** Freezing and thawing (T-M3-05); valid after `init`. */
  get freezer(): Freezer {
    if (this.freezerRef === null) throw new Error('04 fluids: used before init');
    return this.freezerRef;
  }

  override init(ctx: InitContext): void {
    const world = ctx.world;
    const materials = ctx.registry.table<{ id: string; class: string }>('materials');
    const mudClass: boolean[] = [];
    for (let m = 1; m <= materials.size; m += 1) {
      const cls = materials.byIndex(m)?.class;
      mudClass[m] = cls === 'soil' || cls === 'stone';
    }
    if (ctx.registry.hasTable('buildings')) {
      const rows = ctx.registry.table<{ id: string; tags?: readonly string[] }>('buildings');
      for (const id of rows.ids()) if (rows.byId(id)?.tags?.some((t) => t === 'blocks_fluid' || t === 'hatch') === true) this.gates.add(rows.index(id));
    }
    const readers = ctx.readers;
    let buildings: BuildingsReader | null | undefined;
    const buildingsReader = (): BuildingsReader | null => {
      if (buildings === undefined || buildings === null) buildings = readers.has(BUILDINGS_ID) ? readers.of<BuildingsReader>(BUILDINGS_ID) : null;
      return buildings;
    };
    this.rng = ctx.rng;
    const sim = new FluidSim({
      map: world.map,
      rng: ctx.rng,
      terrain: () => world.services.terrain,
      // 14 answers from the building on the tile (T-1161: a tile with none, nearly every one, asks no further).
      blocksFluidAt: (i) => world.map.buildingAtTile(i) !== 0 && buildingsReader()?.blocksFluidAt(i) === true,
      blocksFallAt: (i) => world.map.buildingAtTile(i) !== 0 && buildingsReader()?.blocksFallAt(i) === true,
      mudMaterial: (m) => mudClass[m] === true,
      // `04` § Water and magma contact names the material.
      obsidian: materials.has('obsidian') ? materials.index('obsidian') : 0,
      entitiesAt: (i) => readers.entities.at(i),
      creatureSize: (id) => (world.entities.kind(id) === 'creature' && !isBodiless(world.entities, id) ? (world.entities.get(id, C.Creature)?.sizeClass ?? 0) : -1),
      emit: (event) => world.emit(event),
    });
    sim.scanSources();
    sim.rescanDrained();
    for (const s of [...(this.options.sinks ?? [])].sort((a, b) => a - b)) sim.sinks.push(s);
    this.simRef = sim;
    const materialsReader = (): MaterialsReader | null => (readers.has('05') ? readers.of<MaterialsReader>('05') : null);
    const freezer = new Freezer(sim, {
      temperatureAt: (i) => materialsReader()?.temperatureAt(i) ?? null,
      isWarmSpring: (i) => materialsReader()?.isWarmSpring(i) === true,
      // `04` § Freezing and thawing names the material.
      ice: materials.has('ice') ? materials.index('ice') : 0,
      creaturesAt: (i) => readers.entities.at(i).filter((id) => world.entities.kind(id) === 'creature' && !isBodiless(world.entities, id)),
      movementClassOf: (id) => (world.entities.get(id, C.Motion)?.movementClass ?? 'walker') as MovementClass,
      walkable: (i, cls) => readers.map.isWalkable(i, cls),
      shutsWay: (tiles) => shutsWay(readers, tiles),
      movement: () => world.services.movement,
    });
    freezer.scan();
    sim.onLevel = (i) => freezer.note(i);
    this.freezerRef = freezer;
    this.readerRef = makeReader(sim, (i) => sim.isMisty(i), () => sim.mistyTiles());
    // `04` § Registrations: overlay `fluid levels`, inspector section `tile › fluid`.
    ctx.register.overlay({ id: 'fluid_levels', label: 'Fluid levels', defaultOn: false });
    ctx.register.inspector('tile', { id: 'fluid', order: 10 });
    // `04` § Player-facing behavior: "`ObsidianFormed` as a note".
    ctx.register.announcement('ObsidianFormed', { severity: 'note', stringKey: 'announce.obsidian_formed' });
    // § Magma where dwarves walk: once for each outbreak, then its first corridor and its first stair.
    ctx.register.announcement('MagmaLoose', { severity: 'alert', stringKey: 'announce.magma_loose', keyField: 'way' });
    // `04` § Player-facing behavior: "`MistProduced` once per mist area as a note" (T-M7-10).
    ctx.register.announcement('MistProduced', { severity: 'note', stringKey: 'announce.mist_produced' });
  }

  override tick(ctx: TickContext): void {
    const sim = this.sim;
    this.freezer.run({ terrain: ctx.terrain, emit: (e) => ctx.emit(e), kill: (id, cause) => killCreature(ctx, id, cause) });
    sim.run(ctx.tick);
    if (sim.magmaOnto.length > 0 || this.outbreaks.length > 0) tellOutbreaks(this.outbreaks, sim.magmaOnto.splice(0), ctx);
    const chunks = sim.takeTouchedChunks();
    if (chunks.length > 0) ctx.emit({ type: 'FluidsChanged', chunks });
  }

  /**
   * `04` § Step algorithm: "Any `TilesChanged` event from 03 or a building state change from 14/19
   * touches the changed tiles and their neighbors", and wakes the bodies a tile it opened joins.
   */
  override handle(event: GameEvent, ctx: TickContext): void {
    const sim = this.sim;
    if (event.type === 'TilesChanged') {
      const tiles = event['tiles'] as readonly TileIndex[];
      // Only a change that lets a fluid move wakes it: not a mark, moss or mud. Ice dug out leaves its tile open too.
      const dug = this.freezer.tilesChanged(tiles);
      sim.opened([...((event['opened'] as readonly TileIndex[] | undefined) ?? []), ...dug]);
    } else if (event.type === 'HabitActed') {
      if (event['act'] === 'dam') sim.builtOver(ctx.world.map.below(event['tile'] as TileIndex));
    } else if (event.type === 'TemperatureTick') {
      // `04` § Events consumed: "`TemperatureTick` (from 05: freeze and thaw list processing)", run
      // at 04's next tick (D-099).
      this.freezer.pending = true;
    } else if (event.type === 'BuildingStateChanged') {
      const b = ctx.readers.entities.get(event['id'] as number, C.Building);
      // A floodgate opened, a bridge lowered or a hatch unlocked wakes the bodies it joins; shut, it only touches. No other building stops a fluid.
      if (b !== undefined && this.gates.has(b.type)) sim.opened(b.footprint);
    } else if (event.type === 'EntitiesMoved') {
      // `tick-order.md`: 04 consumes `EntitiesMoved`; a creature that fell or was pushed into deep
      // water or magma is checked where it landed (`04` § Creatures and items in fluid).
      for (const [id, , to] of event['moves'] as readonly (readonly [number, number, number])[]) {
        if (to >= 0) sim.checkEntities(to, id);
      }
    }
  }

  override reader(): FluidsReader {
    if (this.readerRef === null) throw new Error('04 fluids: reader before init');
    return this.readerRef;
  }

  serialize(): FluidsStateV1 {
    const sim = this.sim;
    const active: number[] = [];
    const offsets: number[] = [0];
    const idle: number[] = [];
    for (let c = 0; c < sim.active.length; c += 1) {
      const list = sim.active[c] as number[];
      for (let k = 0; k < list.length; k += 1) {
        const t = list[k] as number;
        active.push(t);
        idle.push(sim.idle[t] as number);
      }
      offsets.push(active.length);
    }
    const equalizeCounts: [TileIndex, number][] = [];
    for (let i = 0; i < sim.eqCount.length; i += 1) {
      const count = sim.eqCount[i] as number;
      if (count > 0) equalizeCounts.push([i, count]);
    }
    const touched = sim.pendingTouchedChunks();
    return {
      stateVersion: 1,
      active,
      activeChunkOffsets: offsets,
      idleCounter: idle,
      waterSources: sim.waterSources.slice(),
      magmaSources: sim.magmaSources.slice(),
      sinks: sim.sinks.slice(),
      outdoorWaterTiles: this.freezer.outdoor.slice(),
      frozenOriginalKind: Array.from(this.freezer.original.keys())
        .sort((a, b) => a - b)
        .map((t) => [t, (this.freezer.original.get(t) as { kind: number }).kind]),
      frozenOriginalMaterial: Array.from(this.freezer.original.keys())
        .sort((a, b) => a - b)
        .map((t) => [t, (this.freezer.original.get(t) as { material: number }).material]),
      frozenIceKind: Array.from(this.freezer.original.keys())
        .sort((a, b) => a - b)
        .map((t) => [t, (this.freezer.original.get(t) as { ice?: number }).ice ?? 0]),
      mistTiles: Array.from(sim.mist.keys())
        .sort((a, b) => a - b)
        .map((t): [TileIndex, number] => [t, sim.mist.get(t) as number]),
      mistNow: sim.now,
      stepParity: sim.parity,
      spreadRotation: sim.rotation,
      rng: (this.rng as RngStream).state(),
      freezePending: this.freezer.pending,
      ...(equalizeCounts.length > 0 ? { equalizeCounts } : {}),
      ...(touched.length > 0 ? { touched } : {}),
      ...(this.outbreaks.length > 0 ? { outbreaks: this.outbreaks.map((o) => ({ tile: o.tile, last: o.last, told: o.told.slice() })) } : {}),
    };
  }

  deserialize(state: FluidsStateV1, ctx: InitContext): void {
    if (this.simRef === null) this.init(ctx);
    const sim = this.sim;
    const map = sim.map;
    sim.eqCount.fill(0);
    for (const [t, count] of state.equalizeCounts ?? []) {
      sim.eqCount[t] = count;
    }
    for (let c = 0; c < sim.active.length; c += 1) {
      const list = sim.active[c] as number[];
      for (const t of list) {
        sim.isActive[t] = 0;
        sim.idle[t] = 0;
      }
      list.length = 0;
    }
    for (let c = 0; c < sim.active.length; c += 1) {
      const from = state.activeChunkOffsets[c] ?? 0;
      const to = state.activeChunkOffsets[c + 1] ?? from;
      const list = sim.active[c] as number[];
      for (let k = from; k < to; k += 1) {
        const t = state.active[k] as number;
        list.push(t);
        sim.isActive[t] = 1;
        sim.idle[t] = state.idleCounter[k] ?? 0;
      }
      const rec = map.chunk(c);
      if (rec !== undefined) rec.activeFluidCount = list.length;
    }
    const copy = (to: number[], from: readonly number[]): void => {
      to.length = 0;
      for (let k = 0; k < from.length; k += 1) to.push(from[k] as number);
    };
    copy(sim.waterSources, state.waterSources);
    copy(sim.magmaSources, state.magmaSources);
    copy(sim.sinks, state.sinks);
    sim.parity = state.stepParity;
    sim.rotation = state.spreadRotation;
    sim.rescanDrained();
    const freezer = this.freezer;
    copy(freezer.outdoor, state.outdoorWaterTiles);
    freezer.original.clear();
    const materialOf = new Map(state.frozenOriginalMaterial ?? []);
    const iceOf = new Map(state.frozenIceKind ?? []);
    for (const [t, kind] of state.frozenOriginalKind) {
      const ice = iceOf.get(t);
      freezer.original.set(t, { kind, material: materialOf.get(t) ?? 0, ...(ice === undefined ? {} : { ice }) });
    }
    // Ice under a roof was left out of the list of an older save, and never thawed.
    for (const [t] of state.frozenOriginalKind) freezer.note(t);
    freezer.pending = state.freezePending;
    sim.mist.clear();
    for (const [t, until] of state.mistTiles) sim.mist.set(t, until);
    sim.now = state.mistNow ?? 0;
    // T-1449: the chunks touched after 04's last tick, for its next `FluidsChanged`; none in an older save.
    sim.restoreTouchedChunks(state.touched ?? []);
    this.outbreaks.length = 0;
    for (const o of state.outbreaks ?? []) this.outbreaks.push({ tile: o.tile, last: o.last, told: o.told.slice() });
    this.rng?.setState(state.rng);
  }
}
