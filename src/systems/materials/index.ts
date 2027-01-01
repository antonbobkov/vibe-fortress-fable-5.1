/**
 * 05 Materials & temperature: the system. `02-systems/05-materials-and-temperature.md`,
 * `04-implementation/algorithms/environment.md` § Temperature, `tick-order.md` (05 runs at
 * `(tick − 3) % 10`: fire, the override recompute of dirty chunks, `TemperatureTick`) and
 * `schemas/system-state.md` `MaterialsState`.
 */

import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import type { Map3D } from '@core/map3d';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import type { ChunkIndex, EntityId, TileIndex } from '@core/types';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import { MAGMA_C, THAW_C } from '@systems/fluids/constants';
import { floorUnderConstruction } from '@systems/terrain/rules/transitions';
import { Fire } from './fire';
import { ICE_CONSTRUCTION_DAYS, MATERIALS_CADENCE, MATERIALS_PHASE, SMOKE_RADIUS, SMOKE_TICKS, UNDERGROUND_BASE_C } from './constants';
import type { AlloyInput, MaterialsReader, OreYield } from './reader';
import type { BurningState, MaterialsStateV1 } from './state';
import { baseTemperature, chunkTiles, magmaSignature, overrideAt, reachOf, recomputeChunk, temperatureOf, type OverrideSources } from './temperature';

export type { MaterialsReader, MaterialProperty, OreYield, AlloyInput } from './reader';

/** The id 05 registers its reader under. */
export const MATERIALS_ID = '05';

/** 06's reader as far as 05 reads it. */
interface WeatherLike {
  surfaceTempC(): number;
  seasonDayTempsC?(season?: number): readonly [number, number];
  state?(): string;
}

interface MaterialRow {
  readonly id: string;
  readonly class: string;
  readonly value: number;
  readonly density: number;
  readonly hardness: number;
  readonly sharpness?: number;
  readonly meltsAtC: number;
  readonly burnable: boolean;
  readonly burnTicks: number;
  readonly color: string;
  readonly tags?: readonly string[];
}

export interface MaterialsOptions {
  /** `gemsprings` warm spring tiles of the generated map (`LocalMapResult.warmSprings`). */
  readonly warmSprings?: readonly TileIndex[];
}

const WEATHER_ID = '06';

export class MaterialsSystem extends BaseSystem<MaterialsStateV1> {
  readonly id = MATERIALS_ID;
  readonly order = 5;
  override readonly cadence = MATERIALS_CADENCE;
  override readonly phase = MATERIALS_PHASE;
  override readonly subscribes: readonly EventType[] = ['FluidsChanged', 'MagmaContact', 'LightningStrike', 'SnowCoverChanged', 'Mishap', 'SmokyFuelBurned', 'TileIgnited', 'TilesChanged', 'DayPassed', 'ColdMoved'];

  private readonly options: MaterialsOptions;
  private mapRef: Map3D | null = null;
  private rng: RngStream | null = null;
  private readerRef: MaterialsReader | null = null;
  private weather: () => WeatherLike | null = () => null;
  /** 14's `warmthAt`: what a hearth, or a pyre on fire, adds to a tile's degrees. */
  private warmthAt: (i: TileIndex) => number = () => 0;
  /** 14's `cropLitAt`, turned round: the tile's light is a glowstone lamp's and no daylight. */
  private lampLit: (i: TileIndex) => boolean = () => false;

  // Property arrays (`05` § Material properties), rebuilt from the registry; not saved.
  hardnessOf = new Int32Array(0);
  meltsAtOf = new Int32Array(0);
  burnableOf = new Uint8Array(0);
  /** By material index: a plant species whose `plants` row is tagged `fireproof` (the salt crust). */
  fireproofOf = new Uint8Array(0);
  valueTable = new Int32Array(0);
  burnTicksOf = new Int32Array(0);
  private rows: (MaterialRow | undefined)[] = [];
  private yields = new Map<number, OreYield[]>();
  private alloys = new Map<number, AlloyInput[]>();

  // State.
  private fireRef: Fire | null = null;
  readonly warmSprings: TileIndex[] = [];
  private springSet = new Set<TileIndex>();
  readonly magmaSourceChunks = new Set<ChunkIndex>();
  /** Per chunk with magma, a signature of where its magma lies (D-095). */
  readonly magmaSignatures = new Map<ChunkIndex, number>();
  started = false;
  /** `05` § Temperature model: the cold round each rime wyrm, by its id. */
  readonly colds = new Map<EntityId, { tile: TileIndex; radius: number }>();
  /** `05` § Smoke: each smoky workshop's centre tile and the tick its smoke clears. */
  readonly smoke = new Map<TileIndex, number>();
  private now: () => number = () => 0;
  readonly pendingChunks = new Set<ChunkIndex>();
  readonly forced = new Map<TileIndex, number>();
  /** `05` § Ice constructions: each standing ice wall or floor and the tick it was built (`iceBuilt`). */
  readonly iceBuilt = new Map<TileIndex, number>();
  /** A `DayPassed` came since the last materials tick: the underground ice is checked. */
  iceDayDue = false;
  /** The day of the last `IceMelted` (one a day), or -1. */
  iceMeltedDay = -1;
  /** The material index of `ice`, 0 without one. */
  private iceMaterial = 0;
  /** How many chunk recomputes ran (a debug counter for the tests; not state). */
  recomputes = 0;

  constructor(options: MaterialsOptions = {}) {
    super();
    this.options = options;
  }

  /** Fire (T-M3-04); valid after `init`. */
  get fire(): Fire {
    if (this.fireRef === null) throw new Error('05 materials: used before init');
    return this.fireRef;
  }

  get burning(): Map<TileIndex, BurningState> {
    return this.fire.burning;
  }

  get map(): Map3D {
    if (this.mapRef === null) throw new Error('05 materials: used before init');
    return this.mapRef;
  }

  override init(ctx: InitContext): void {
    this.mapRef = ctx.world.map;
    this.now = () => ctx.world.calendar.tick;
    this.rng = ctx.rng;
    const table = ctx.registry.table<MaterialRow>('materials');
    const n = table.size + 1;
    this.hardnessOf = new Int32Array(n);
    this.meltsAtOf = new Int32Array(n);
    this.burnableOf = new Uint8Array(n);
    this.valueTable = new Int32Array(n);
    this.burnTicksOf = new Int32Array(n);
    this.rows = [];
    this.iceMaterial = table.has('ice') ? table.index('ice') : 0;
    for (let m = 1; m < n; m += 1) {
      const row = table.byIndex(m);
      this.rows[m] = row;
      if (row === undefined) continue;
      this.hardnessOf[m] = row.hardness;
      this.meltsAtOf[m] = row.meltsAtC;
      this.burnableOf[m] = row.burnable ? 1 : 0;
      this.valueTable[m] = row.value;
      this.burnTicksOf[m] = row.burnTicks;
    }
    // `plants.md`: a species tagged `fireproof` (the salt crust) is a tile that never burns (05 § Fire).
    this.fireproofOf = new Uint8Array(n);
    if (ctx.registry.hasTable('plants')) {
      const plants = ctx.registry.table<{ id: string; tags?: readonly string[] }>('plants');
      for (const id of plants.ids()) {
        if (table.has(id) && plants.byId(id)?.tags?.includes('fireproof') === true) this.fireproofOf[table.index(id)] = 1;
      }
    }
    // Derived tables: `oreYields` and `alloyInputs` (`05` § Material properties).
    this.yields = new Map();
    this.alloys = new Map();
    if (ctx.registry.hasTable('minerals')) {
      const minerals = ctx.registry.table<{ id: string; yields?: { metal: string; count: number }[] }>('minerals');
      for (const id of minerals.ids()) {
        if (!table.has(id)) continue;
        const out = (minerals.byId(id)?.yields ?? []).filter((y) => table.has(y.metal)).map((y) => ({ metal: table.index(y.metal), count: y.count }));
        this.yields.set(table.index(id), out);
      }
    }
    if (ctx.registry.hasTable('metals')) {
      const metals = ctx.registry.table<{ id: string; alloy?: { inputs: { material: string; count: number }[] } }>('metals');
      for (const id of metals.ids()) {
        const alloy = metals.byId(id)?.alloy;
        if (alloy === undefined || !table.has(id)) continue;
        this.alloys.set(
          table.index(id),
          alloy.inputs.filter((i) => table.has(i.material)).map((i) => ({ material: table.index(i.material), count: i.count })),
        );
      }
    }
    const readers = ctx.readers;
    this.weather = () => (readers.has(WEATHER_ID) ? readers.of<WeatherLike>(WEATHER_ID) : null);
    this.warmthAt = (i) => (readers.has('14') ? readers.of<{ warmthAt(tile: TileIndex): number }>('14').warmthAt(i) : 0);
    this.lampLit = (i) => readers.has('14') && !readers.of<{ cropLitAt(tile: TileIndex): boolean }>('14').cropLitAt(i);
    this.warmSprings.length = 0;
    for (const s of [...(this.options.warmSprings ?? [])].sort((a, b) => a - b)) this.warmSprings.push(s);
    this.springSet = new Set(this.warmSprings);
    const world = ctx.world;
    this.fireRef = new Fire({
      map: world.map,
      entities: world.entities,
      rng: ctx.rng,
      classOf: (m) => this.rows[m]?.class ?? '',
      burnable: (m) => this.burnableOf[m] === 1,
      burnTicks: (m) => this.burnTicksOf[m] ?? 0,
      fireResistant: (m) => this.rows[m]?.tags?.includes('fire_resistant') === true,
      fireproof: (m) => this.fireproofOf[m] === 1,
      entitiesAt: (i) => readers.entities.at(i),
      raining: () => {
        const state = this.weather()?.state?.();
        return state === 'rain' || state === 'storm';
      },
      sourceChanged: (i) => this.markSourceChanged(i),
    });
    this.readerRef = this.makeReader();
    // `05` § Registrations: overlay `temperature`, inspector section `tile › temperature`.
    ctx.register.overlay({ id: 'temperature', label: 'Temperature', defaultOn: false });
    ctx.register.inspector('tile', { id: 'temperature', order: 20 });
    // `05` § Registrations: "announcements for `FireStarted` (alert …)"; one text, as D-065 does.
    ctx.register.announcement('FireStarted', { severity: 'alert', stringKey: 'announce.fire_started' });
    // `05` § Player-facing behavior: "fire out as a note" (T-M7-10).
    ctx.register.announcement('FireOut', { severity: 'note', stringKey: 'announce.fire_out' });
    // `05` § Ice constructions: "The ice walls of {place} have melted.", a note, at most once a day.
    ctx.register.announcement('IceMelted', { severity: 'note', stringKey: 'announce.ice_melted' });
  }

  // ---------- temperature ----------

  /** 06's `surfaceTempC()`, or {@link SURFACE_FALLBACK_C} while no weather system exists (D-093). */
  surfaceTempC(): number {
    return this.weather()?.surfaceTempC() ?? SURFACE_FALLBACK_C;
  }

  temperatureAt(i: TileIndex): number {
    const forced = this.forced.get(i);
    if (forced !== undefined) return forced;
    return temperatureOf(this.map, i, this.surfaceTempC(), this.lampLit) + this.warmthAt(i);
  }

  /**
   * A tile's temperature at the coldest and at the warmest hour of a clear day of a season (this
   * one when none is given): as `temperatureAt`, with 06's `seasonDayTempsC(season)` for the
   * surface's (the surface's now, or the fallback, while no weather system exists); a pinned tile's
   * both ends are its pin.
   */
  seasonTempRangeAt(i: TileIndex, season?: number): readonly [number, number] {
    const forced = this.forced.get(i);
    if (forced !== undefined) return [forced, forced];
    const now = this.surfaceTempC();
    const [low, high] = this.weather()?.seasonDayTempsC?.(season) ?? [now, now];
    const hearth = this.warmthAt(i);
    return [temperatureOf(this.map, i, low, this.lampLit) + hearth, temperatureOf(this.map, i, high, this.lampLit) + hearth];
  }

  /** `TestWorld.forceTemperature(tile, c)`: pin a tile's temperature (null releases it). D-093. */
  forceTemperature(i: TileIndex, c: number | null): void {
    if (c === null) this.forced.delete(i);
    else this.forced.set(i, c);
  }

  private get sources(): OverrideSources {
    return {
      isBurning: (i) => this.burning.has(i),
      isWarmSpring: (i) => this.springSet.has(i),
      isIce: this.iceBuilt.size === 0 ? null : (i) => this.isIceConstruction(i),
      ...this.cold,
    };
  }

  private get cold(): Pick<OverrideSources, 'colds'> {
    return this.colds.size === 0 ? {} : { colds: Array.from(this.colds.values()) };
  }

  /** 18's rime wyrm has moved, or is gone (`tile` -1): the reach of where it was and of where it is is queued, its level and the ones beside it. */
  private coldMoved(id: EntityId, tile: TileIndex, radius: number): void {
    const was = this.colds.get(id)?.tile ?? -1;
    if (tile >= 0) this.colds.set(id, { tile, radius });
    else this.colds.delete(id);
    for (const t of [was, tile]) {
      if (t < 0) continue;
      this.markSourceChanged(t);
      const below = this.map.offset(t, 0, 0, -1);
      if (below >= 0) this.markSourceChanged(below);
    }
  }

  /** A constructed wall or floor of `ice` (`05` § Ice constructions). */
  isIceConstruction(i: TileIndex): boolean {
    const map = this.map;
    if (this.iceMaterial === 0 || map.materialAt(i) !== this.iceMaterial || !map.hasFlag(i, TileFlag.Constructed)) return false;
    const kind = map.kindAt(i);
    return kind === TileKind.Wall || kind === TileKind.Floor;
  }

  /**
   * The temperature a tile would have without the cold of the ice constructions: an outdoor ice
   * wall melts by the weather, not by its own cold (`05` § Ice constructions).
   */
  private warmthWithoutIce(i: TileIndex): number {
    const forced = this.forced.get(i);
    if (forced !== undefined) return forced;
    const sources: OverrideSources = { isBurning: (j) => this.burning.has(j), isWarmSpring: (j) => this.springSet.has(j), isIce: null, ...this.cold };
    return baseTemperature(this.map, i, this.surfaceTempC(), this.lampLit) + overrideAt(this.map, i, sources) * 5 + this.warmthAt(i);
  }

  /**
   * `TilesChanged`: an ice wall or floor built joins `iceBuilt`, one gone leaves it; either way its
   * reach is queued for override work, as a fire's is.
   */
  private iceChanged(tiles: readonly TileIndex[], tick: number): void {
    if (this.iceMaterial === 0) return;
    for (const t of tiles) {
      const ice = this.isIceConstruction(t);
      if (ice === this.iceBuilt.has(t)) continue;
      if (ice) this.iceBuilt.set(t, tick);
      else this.iceBuilt.delete(t);
      this.markSourceChanged(t);
    }
  }

  /**
   * `05` § Ice constructions: an outdoor ice wall or floor melts on the first materials tick its
   * tile is above `THAW_C` (without the ice's own cold); an underground one on the first materials
   * tick after the `DayPassed` that reaches `ICE_CONSTRUCTION_DAYS` from its building. It is removed
   * as a burned wooden construction is, with no item and no water.
   */
  private meltIce(ctx: TickContext): void {
    const dayDue = this.iceDayDue;
    this.iceDayDue = false;
    if (this.iceBuilt.size === 0) return;
    const map = this.map;
    const melted: TileIndex[] = [];
    for (const t of Array.from(this.iceBuilt.keys()).sort((a, b) => a - b)) {
      const built = this.iceBuilt.get(t) as number;
      const outdoor = map.hasFlag(t, TileFlag.Outdoor);
      const melts = outdoor ? this.warmthWithoutIce(t) > THAW_C : dayDue && ctx.tick - built >= ICE_CONSTRUCTION_DAYS * TICKS_PER_DAY;
      if (melts) melted.push(t);
    }
    if (melted.length === 0) return;
    const terrain = ctx.terrain;
    for (const t of melted) {
      const floor = terrain.floorUnder?.(t) ?? floorUnderConstruction(map, t);
      terrain.setFlag(t, TileFlag.Constructed, false);
      if (floor >= 0) terrain.setKind(t, TileKind.Floor, floor);
      else terrain.setKind(t, TileKind.Open, 0);
      this.iceBuilt.delete(t);
      this.markSourceChanged(t);
    }
    const day = Math.floor(ctx.tick / TICKS_PER_DAY);
    if (day !== this.iceMeltedDay) {
      this.iceMeltedDay = day;
      ctx.emit({ type: 'IceMelted', tiles: melted });
    }
  }

  /** Recompute a set of chunks, ascending. */
  recompute(chunks: Iterable<ChunkIndex>): void {
    const map = this.map;
    const sources = this.sources;
    for (const c of Array.from(chunks).sort((a, b) => a - b)) {
      recomputeChunk(map, c, sources);
      this.recomputes += 1;
    }
  }

  /** Queue the chunks a source change at a tile can reach (fire and snow use this too). */
  markSourceChanged(i: TileIndex): void {
    reachOf(this.map, this.map.chunkOf(i), this.pendingChunks);
  }

  /**
   * The first tick: every chunk that holds magma or a warm spring, and the chunks those reach, get
   * their overrides (D-095). Lazily, so a loaded game (whose grid is saved) does not repeat it.
   */
  private start(): void {
    this.started = true;
    const map = this.map;
    const n = map.tileCount;
    for (let i = 0; i < n; i += 1) {
      const f = map.fluid[i] as number;
      if ((f & 7) > 0 && (f & 8) !== 0) this.magmaSourceChunks.add(map.chunkOf(i));
    }
    const due = new Set<ChunkIndex>();
    for (const c of Array.from(this.magmaSourceChunks).sort((a, b) => a - b)) {
      this.magmaSignatures.set(c, magmaSignature(map, c));
      reachOf(map, c, due);
    }
    for (const s of this.warmSprings) reachOf(map, map.chunkOf(s), due);
    this.recompute(due);
  }

  override tick(ctx: TickContext): void {
    if (!this.started) this.start();
    for (const [tile, until] of Array.from(this.smoke)) if (until <= ctx.tick) this.smoke.delete(tile);
    this.tickFire(ctx);
    this.meltIce(ctx);
    if (this.pendingChunks.size > 0) {
      const due = Array.from(this.pendingChunks);
      this.pendingChunks.clear();
      this.recompute(due);
    }
    ctx.emit({ type: 'TemperatureTick' });
  }

  /** `05` § Fire, each materials tick. */
  private tickFire(ctx: TickContext): void {
    this.fire.tick({ terrain: ctx.terrain, items: ctx.world.services.items, emit: (e) => ctx.emit(e) });
  }

  /** Burnable tiles beside a chunk's magma (cardinal, or the tile above it) wait to ignite (`05` § Fire, Ignition). */
  private magmaIgnition(c: ChunkIndex): void {
    const map = this.map;
    const fire = this.fire;
    for (const i of chunkTiles(map, c)) {
      const f = map.fluid[i] as number;
      if ((f & 7) === 0 || (f & 8) === 0) continue;
      for (const [dx, dy, dz] of [
        [0, -1, 0],
        [1, 0, 0],
        [0, 1, 0],
        [-1, 0, 0],
        [0, 0, 1],
      ] as const) {
        const j = map.offset(i, dx, dy, dz);
        if (j >= 0 && !fire.burning.has(j) && fire.burnableTile(j)) fire.pendingIgnite.add(j);
      }
    }
  }

  /**
   * `FluidsChanged { chunks }`: a chunk whose magma tiles are not where they were at its last look
   * has its reach queued for the next materials tick (`magmaSourceChunks`, `05` § State); water
   * alone never recomputes. D-095.
   */
  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'SmokyFuelBurned') {
      // `05` § Smoke: the workshop is smoky for `SMOKE_TICKS` from the job's completion. Tallow smoke
      // (14 § Candle stands and lanterns, a `dwarfId` and no workshop) is that dwarf's alone, and not drawn.
      if (typeof event['dwarfId'] === 'number') return;
      this.smoke.set(event['tile'] as TileIndex, ctx.tick + SMOKE_TICKS);
      return;
    }
    if (event.type === 'TileIgnited') {
      // § Fire, A set fire: raiders burn a thing, not the ground it stands on.
      if (event['set'] === true) {
        this.fire.pendingSet.add(event['tile'] as TileIndex);
        return;
      }
      // `05` § Fire, Fire on purpose: a dwarf's firebrand lights the tile at the next materials tick, as lightning does.
      this.fire.pendingIgnite.add(event['tile'] as TileIndex);
      return;
    }
    if (event.type === 'ColdMoved') {
      this.coldMoved(event['id'] as EntityId, event['tile'] as TileIndex, event['radius'] as number);
      return;
    }
    if (event.type === 'TilesChanged') {
      this.iceChanged(event['tiles'] as readonly TileIndex[], ctx.tick);
      return;
    }
    if (event.type === 'DayPassed') {
      if (this.iceBuilt.size > 0) this.iceDayDue = true;
      return;
    }
    if (event.type === 'LightningStrike') {
      // `05` § Fire: "a `LightningStrike` names it" (06); ignites at the next materials tick.
      this.fire.pendingIgnite.add(event['tile'] as TileIndex);
      return;
    }
    if (event.type === 'Mishap') {
      // 25: a mishap that names a tile lights it: a sanctum's `fire` beside the circle, a `blaze` hit's tile.
      if (typeof event['tile'] === 'number') this.fire.pendingIgnite.add(event['tile'] as TileIndex);
      return;
    }
    if (event.type === 'SnowCoverChanged') {
      // Snow adds `SNOW_OVERRIDE` on its own tile only (D-095): the chunk is recomputed next tick.
      for (const c of event['chunks'] as readonly ChunkIndex[]) this.pendingChunks.add(c);
      return;
    }
    if (event.type === 'MagmaContact') {
      this.melt(event['entities'] as readonly number[], ctx);
      return;
    }
    if (event.type !== 'FluidsChanged') return;
    const map = this.map;
    for (const c of event['chunks'] as readonly ChunkIndex[]) {
      const before = this.magmaSignatures.get(c) ?? 0;
      const after = magmaSignature(map, c);
      if (before === after) continue;
      if (after === 0) {
        this.magmaSignatures.delete(c);
        this.magmaSourceChunks.delete(c);
      } else {
        this.magmaSignatures.set(c, after);
        this.magmaSourceChunks.add(c);
      }
      reachOf(map, c, this.pendingChunks);
      if (after !== 0) this.magmaIgnition(c);
    }
  }

  /**
   * `05` § Melting: on `MagmaContact { entities }`, every item whose material melts at or below
   * `MAGMA_C` is destroyed with `ItemMelted { id }` (13 destroys it); the rest are unharmed.
   */
  private melt(entities: readonly number[], ctx: TickContext): void {
    const store = ctx.world.entities;
    for (const id of entities) {
      if (!store.alive(id) || store.kind(id) !== 'item') continue;
      const item = store.get(id, C.Item);
      if (item === undefined) continue;
      if ((this.meltsAtOf[item.material] ?? 0) <= MAGMA_C) ctx.emit({ type: 'ItemMelted', id });
    }
  }

  // ---------- the reader ----------

  private makeReader(): MaterialsReader {
    return {
      temperatureAt: (i) => this.temperatureAt(i),
      seasonTempRangeAt: (i, season) => this.seasonTempRangeAt(i, season),
      surfaceTempC: () => this.surfaceTempC(),
      isBurning: (i) => this.burning.has(i),
      burningTiles: () => Array.from(this.burning.keys()).sort((a, b) => a - b),
      burnableTile: (i) => this.fire.burnableTile(i),
      propertyOf: (m, p) => {
        const row = this.rows[m];
        if (row === undefined) return undefined;
        if (p === 'magmaSafe') return row.meltsAtC > MAGMA_C;
        return row[p];
      },
      hardness: (m) => this.hardnessOf[m] ?? 0,
      meltsAt: (m) => this.meltsAtOf[m] ?? 0,
      burnable: (m) => this.burnableOf[m] === 1,
      value: (m) => this.valueTable[m] ?? 0,
      classOf: (m) => this.rows[m]?.class ?? '',
      isMagmaSafe: (m) => (this.meltsAtOf[m] ?? 0) > MAGMA_C,
      yieldsOf: (m) => this.yields.get(m) ?? [],
      alloyInputs: (m) => this.alloys.get(m) ?? [],
      isWarmSpring: (i) => this.springSet.has(i),
      isSmoky: (i) => this.isSmoky(i),
      smokyTiles: () => this.smokyTiles(),
    };
  }

  /** `05` § Smoke: the tile is within `SMOKE_RADIUS` (Chebyshev, same level) of a smoky workshop's centre. */
  isSmoky(i: TileIndex): boolean {
    if (this.smoke.size === 0) return false;
    const map = this.map;
    const now = this.now();
    const x = map.xOf(i);
    const y = map.yOf(i);
    const z = map.zOf(i);
    for (const [tile, until] of this.smoke) {
      if (until <= now || map.zOf(tile) !== z) continue;
      if (Math.max(Math.abs(map.xOf(tile) - x), Math.abs(map.yOf(tile) - y)) <= SMOKE_RADIUS) return true;
    }
    return false;
  }

  /** `materials.smokyTiles()`: the tiles within `SMOKE_RADIUS` of a smoky workshop on its level, each once. */
  smokyTiles(): TileIndex[] {
    if (this.smoke.size === 0) return [];
    const map = this.map;
    const now = this.now();
    const out = new Set<TileIndex>();
    for (const [tile, until] of this.smoke) {
      if (until <= now) continue;
      const x = map.xOf(tile);
      const y = map.yOf(tile);
      const z = map.zOf(tile);
      for (let dy = -SMOKE_RADIUS; dy <= SMOKE_RADIUS; dy += 1) {
        for (let dx = -SMOKE_RADIUS; dx <= SMOKE_RADIUS; dx += 1) if (map.inBounds(x + dx, y + dy, z)) out.add(map.index(x + dx, y + dy, z));
      }
    }
    return [...out];
  }

  override reader(): MaterialsReader {
    if (this.readerRef === null) throw new Error('05 materials: reader before init');
    return this.readerRef;
  }

  serialize(): MaterialsStateV1 {
    return {
      stateVersion: 1,
      burning: Array.from(this.burning.keys())
        .sort((a, b) => a - b)
        .map((t): [TileIndex, BurningState] => [t, { ...(this.burning.get(t) as BurningState) }]),
      warmSprings: this.warmSprings.slice(),
      magmaSourceChunks: Array.from(this.magmaSourceChunks).sort((a, b) => a - b),
      magmaSignatures: Array.from(this.magmaSignatures.keys())
        .sort((a, b) => a - b)
        .map((c): [ChunkIndex, number] => [c, this.magmaSignatures.get(c) as number]),
      rng: (this.rng as RngStream).state(),
      started: this.started,
      pendingChunks: Array.from(this.pendingChunks).sort((a, b) => a - b),
      forced: Array.from(this.forced.keys())
        .sort((a, b) => a - b)
        .map((t): [TileIndex, number] => [t, this.forced.get(t) as number]),
      itemBurn: this.serializeItemBurn(),
      pendingIgnite: this.serializePendingIgnite(),
      ...(this.fire.pendingSet.size > 0 ? { pendingSet: Array.from(this.fire.pendingSet).sort((a, b) => a - b) } : {}),
      ...(this.smoke.size === 0 ? {} : { smoke: Array.from(this.smoke).sort((a, b) => a[0] - b[0]) }),
      ...(this.colds.size === 0 ? {} : { colds: Array.from(this.colds).sort((a, b) => a[0] - b[0]) }),
      ...(this.iceBuilt.size === 0 ? {} : { iceBuilt: Array.from(this.iceBuilt).sort((a, b) => a[0] - b[0]) }),
      ...(this.iceDayDue ? { iceDayDue: true as const } : {}),
      ...(this.iceMeltedDay < 0 ? {} : { iceMeltedDay: this.iceMeltedDay }),
    };
  }

  private serializeItemBurn(): MaterialsStateV1['itemBurn'] {
    const burn = this.fire.itemBurn;
    return Array.from(burn.keys())
      .sort((a, b) => a - b)
      .map((id): [number, number] => [id, burn.get(id) as number]);
  }

  private serializePendingIgnite(): MaterialsStateV1['pendingIgnite'] {
    return Array.from(this.fire.pendingIgnite).sort((a, b) => a - b);
  }

  deserialize(state: MaterialsStateV1, ctx: InitContext): void {
    if (this.mapRef === null) this.init(ctx);
    this.burning.clear();
    for (const [t, s] of state.burning) this.burning.set(t, { ...s });
    this.warmSprings.length = 0;
    for (const s of state.warmSprings) this.warmSprings.push(s);
    this.springSet = new Set(this.warmSprings);
    this.magmaSourceChunks.clear();
    for (const c of state.magmaSourceChunks) this.magmaSourceChunks.add(c);
    this.magmaSignatures.clear();
    for (const [c, sig] of state.magmaSignatures) this.magmaSignatures.set(c, sig);
    this.started = state.started;
    this.pendingChunks.clear();
    for (const c of state.pendingChunks) this.pendingChunks.add(c);
    this.forced.clear();
    for (const [t, c] of state.forced) this.forced.set(t, c);
    this.deserializeFire(state);
    this.smoke.clear();
    for (const [t, until] of state.smoke ?? []) this.smoke.set(t, until);
    this.colds.clear();
    for (const [id, cold] of state.colds ?? []) this.colds.set(id, { ...cold });
    this.iceBuilt.clear();
    for (const [t, built] of state.iceBuilt ?? []) this.iceBuilt.set(t, built);
    this.iceDayDue = state.iceDayDue === true;
    this.iceMeltedDay = state.iceMeltedDay ?? -1;
    this.rng?.setState(state.rng);
  }

  private deserializeFire(state: MaterialsStateV1): void {
    const fire = this.fire;
    fire.itemBurn.clear();
    for (const [id, t] of state.itemBurn) fire.itemBurn.set(id, t);
    fire.pendingIgnite.clear();
    for (const t of state.pendingIgnite) fire.pendingIgnite.add(t);
    fire.pendingSet.clear();
    for (const t of state.pendingSet ?? []) fire.pendingSet.add(t);
  }
}

/**
 * D-093: while no weather system (06, T-M3-06) is registered, the surface temperature is
 * `UNDERGROUND_BASE_C`, the one neutral temperature 05 itself defines.
 */
export const SURFACE_FALLBACK_C = UNDERGROUND_BASE_C;
