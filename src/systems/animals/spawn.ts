/**
 * Wild spawning and leaving: `02-systems/08-animals-and-domestication.md` § Wild spawning and the
 * `leave` rule of § Wild behavior; `03-content/creatures.md` (the cap rule and the biome and
 * cavern weight columns); `03-content/regions-biomes-and-traits.md` § Traits (the `08` hooks).
 *
 * ```
 * each DayPassed, for each species of the biome's list for this season, below its cap:
 *   with SPAWN_PERMILLE × weight, spawn a group at a walkable outdoor edge tile at least
 *   SPAWN_MIN_DISTANCE from any dwarf, with `home` set to the spawn chunk
 * a dangerous species neither rolls nor spawns within DANGEROUS_QUIET_DAYS of the last dangerous
 *   group's arrival, except on a `beastwood` map (T-545)
 * cavern fauna respawns by the same rule at random walkable cavern tiles once breached
 * the global MAX_CREATURES cap applies
 * leaving: over the species cap, or longer on the map than WILD_LIFETIME_DAYS
 * wild herds (domestic species that also live wild): the same rule with HERD_SPAWN_PERMILLE and the
 *   herd's group, on a stream of their own, after the ordinary spawning
 * the later fauna (the `fauna` flag): the same rules on `FAUNA_STREAM`, last, so no older draw moves
 * ```
 */

import { C } from '@core/components';
import { MAX_CREATURES, TICKS_PER_DAY } from '@core/constants';
import { TileFlag, type Map3D } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { MovementClass, EntityId, TileIndex } from '@core/types';
import type { PathingReader } from '@core/readers';
import {
  BEASTWOOD_ALL_FACTOR_PERCENT,
  BEASTWOOD_SPECIES,
  BEASTWOOD_SPECIES_FACTOR_PERCENT,
  DANGEROUS_QUIET_DAYS,
  FROSTMARROW_SNOW_LEOPARD,
  FROSTMARROW_SNOW_LEOPARD_CAP_BONUS,
  FROSTMARROW_YAK,
  FROSTMARROW_YAK_GROUP,
  FROSTMARROW_YAK_WEIGHT,
  FUNGAL_DEPTHS_CAVERN_FACTOR_PERCENT,
  HERD_SPAWN_PERMILLE,
  SERENE_VALE_BANNED,
  SERENE_VALE_HERBIVORE_FACTOR_PERCENT,
  SPAWN_MIN_DISTANCE,
  SPAWN_PERMILLE,
  WILD_LIFETIME_DAYS,
  FLIER_PERIL_STEP,
} from './constants';
import type { AnimalFacts } from './facts';

export interface SpawnHost {
  readonly map: Map3D;
  readonly facts: AnimalFacts;
  readonly rng: RngStream;
  readonly pathing: PathingReader;
  /** The embark region's biome, its `wildlifeDensity` (Fixed) and its traits. */
  readonly biome: string;
  readonly wildlifeDensity: number;
  readonly traits: readonly string[];
  /** Wild creatures of a species now. */
  countWild(species: number): number;
  /** Every living creature, for `MAX_CREATURES`. */
  creatureCount(): number;
  /** Dwarf tiles, for `SPAWN_MIN_DISTANCE`. */
  dwarfTiles(): readonly TileIndex[];
  /** The breached caverns, ascending tier. */
  breachedCaverns(): readonly number[];
  /** Walkable floor tiles of a cavern tier. */
  cavernTiles(tier: number): readonly TileIndex[];
  /** Create the creature through the spawn API; returns its id. */
  spawn(species: number, at: TileIndex): EntityId;
  /** 18's schedule peril (0 without 18): a dangerous flier's group and cap grow with it (08 § Fliers). */
  peril?(): number;
  /** T-545: the tick the last dangerous surface group arrived, -1 for none; `dailySpawn` sets it. */
  lastDangerousTick: number;
  /** `08` § Fauna: the tick the last dangerous group of the later fauna arrived, -1 for none. */
  lastFaunaDangerousTick?: number;
  /** `08` § Fauna: what the region's traits do to a species of the later fauna (`regions-biomes-and-traits.md`, `fauna`). */
  faunaRule?(species: number): FaunaRule | undefined;
  /** `08` § Fauna: whether the region has this later species at all, its own set and its habit's water and peril looked at; absent: it has. */
  hasFauna?(species: number): boolean;
  /** 13's `bodiesInTheOpen()`, which a habit's `drawnBy` waits for; 0 without 13. */
  bodiesInTheOpen?(): number;
}

/** A trait's hold on one later species: its cap in place of its own (0: it never comes), or its weight so many times over. */
export interface FaunaRule {
  readonly cap?: number;
  readonly times?: number;
  /** It comes at this weight where the biome does not have it. */
  readonly comes?: number;
  /** What its habit asks of the region's peril is waived. */
  readonly anyPeril?: boolean;
}

/**
 * T-545: whether dangerous species keep quiet at `tick`, within `DANGEROUS_QUIET_DAYS` of the last
 * dangerous group's arrival. A `beastwood` map has no quiet spell.
 */
export function dangerousQuiet(host: Pick<SpawnHost, 'traits' | 'lastDangerousTick'>, tick: number): boolean {
  if (host.traits.includes('beastwood') || host.lastDangerousTick < 0) return false;
  return tick - host.lastDangerousTick < DANGEROUS_QUIET_DAYS * TICKS_PER_DAY;
}

/** `SPAWN_PERMILLE` at weight 100, scaled by the species' weight in the biome (D-110). */
export function spawnPermille(weight: number): number {
  return Math.min(1000, Math.floor((SPAWN_PERMILLE * weight) / 100));
}

/** A percentage multiplier applied to a cap, rounded up so a trait never lowers one. */
function scale(value: number, percent: number): number {
  return Math.ceil((value * percent) / 100);
}

/** `creatures.md` and the region trait hooks: the live cap of a surface species. */
export function surfaceCap(host: SpawnHost, species: number, weight: number): number {
  const id = host.facts.idOf(species);
  if (host.traits.includes('serene_vale') && SERENE_VALE_BANNED.includes(id)) return 0;
  const rule = host.faunaRule?.(species);
  if (rule?.cap !== undefined) return rule.cap;
  let cap = scale(host.facts.baseCap(weight), Math.max(1, Math.round(host.wildlifeDensity / 10)));
  if (host.traits.includes('beastwood')) {
    cap = scale(cap, BEASTWOOD_ALL_FACTOR_PERCENT);
    if (BEASTWOOD_SPECIES.includes(id)) cap = scale(cap, BEASTWOOD_SPECIES_FACTOR_PERCENT);
  }
  if (host.traits.includes('serene_vale') && host.facts.dietOf(species) === 'grazer') {
    cap = scale(cap, SERENE_VALE_HERBIVORE_FACTOR_PERCENT);
  }
  if (host.traits.includes('frostmarrow') && id === FROSTMARROW_SNOW_LEOPARD && cap > 0) cap += FROSTMARROW_SNOW_LEOPARD_CAP_BONUS;
  if (cap > 0) cap += perilFliers(host, species);
  return cap;
}

/** `08` § Fliers: one more dangerous flier for each `FLIER_PERIL_STEP` steps of the schedule peril, in a group and in the cap. */
export function perilFliers(host: Pick<SpawnHost, 'facts'> & { peril?(): number }, species: number): number {
  if (host.facts.row(species)?.movementClass !== 'flier' || !host.facts.isDangerous(species)) return 0;
  return Math.floor((host.peril?.() ?? 0) / FLIER_PERIL_STEP);
}

/**
 * The wild surface species of the region in a season, `[species, weight]`, ascending species: the
 * biome's list, and on a `frostmarrow` map the wild yak (T-445).
 */
export function regionSurfaceSpecies(host: Pick<SpawnHost, 'facts' | 'biome' | 'traits'>, season: number): (readonly [number, number])[] {
  const list = host.facts.surfaceSpecies(host.biome, season);
  if (!host.traits.includes('frostmarrow')) return list;
  const yak = host.facts.indexOf(FROSTMARROW_YAK);
  if (yak <= 0 || list.some(([s]) => s === yak)) return list;
  return [...list, [yak, FROSTMARROW_YAK_WEIGHT] as const].sort((a, b) => a[0] - b[0]);
}

/** The cavern fauna cap of a species: the row's own `cap`, ×1.5 with `fungal_depths`. */
export function cavernCap(host: SpawnHost, species: number): number {
  const row = host.facts.row(species);
  const base = host.faunaRule?.(species)?.cap ?? row?.cavern?.cap ?? 0;
  return host.traits.includes('fungal_depths') ? scale(base, FUNGAL_DEPTHS_CAVERN_FACTOR_PERCENT) : base;
}

/** The group size of a spawn; `beastwood` doubles the wolf's and the bear's. */
export function groupSize(host: SpawnHost, species: number): number {
  const row = host.facts.row(species);
  const frostYak = host.traits.includes('frostmarrow') && host.facts.idOf(species) === FROSTMARROW_YAK;
  const [lo, hi] = frostYak ? FROSTMARROW_YAK_GROUP : row?.herd?.group ?? row?.group ?? [1, 1];
  const n = host.rng.int(lo, hi);
  const doubled = host.traits.includes('beastwood') && BEASTWOOD_SPECIES.includes(host.facts.idOf(species));
  return (doubled ? n * BEASTWOOD_SPECIES_FACTOR_PERCENT / 100 : n) + perilFliers(host, species);
}

/** Chebyshev distance on the x/y plane. */
function planarDistance(map: Map3D, a: TileIndex, b: TileIndex): number {
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
}

/** "at least `SPAWN_MIN_DISTANCE` from any dwarf". */
export function farFromDwarves(host: SpawnHost, tile: TileIndex): boolean {
  for (const d of host.dwarfTiles()) if (planarDistance(host.map, tile, d) < SPAWN_MIN_DISTANCE) return false;
  return true;
}

/** Every walkable outdoor tile on a map edge column, for a movement class. */
export function edgeSpawnTiles(host: SpawnHost, cls: MovementClass): TileIndex[] {
  const map = host.map;
  const out: TileIndex[] = [];
  const consider = (x: number, y: number): void => {
    const z = map.columnSurfaceZ(x, y);
    if (z < 0) return;
    const i = map.index(x, y, z);
    if (!map.hasFlag(i, TileFlag.Outdoor)) return;
    if (!host.pathing.passable(i, cls)) return;
    if (!farFromDwarves(host, i)) return;
    out.push(i);
  };
  for (let x = 0; x < map.w; x += 1) {
    consider(x, 0);
    consider(x, map.h - 1);
  }
  for (let y = 1; y < map.h - 1; y += 1) {
    consider(0, y);
    consider(map.w - 1, y);
  }
  return out;
}

/** The tiles around an anchor a group spawns on, the anchor first. */
export function groupTiles(host: SpawnHost, anchor: TileIndex, n: number, cls: MovementClass): TileIndex[] {
  const map = host.map;
  const out: TileIndex[] = [anchor];
  const x = map.xOf(anchor);
  const y = map.yOf(anchor);
  const z = map.zOf(anchor);
  for (let r = 1; r <= 3 && out.length < n; r += 1) {
    for (let dy = -r; dy <= r && out.length < n; dy += 1) {
      for (let dx = -r; dx <= r && out.length < n; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!map.inBounds(x + dx, y + dy, z)) continue;
        const i = map.index(x + dx, y + dy, z);
        if (out.includes(i) || !host.pathing.passable(i, cls)) continue;
        out.push(i);
      }
    }
  }
  return out;
}

export interface SpawnedGroup {
  readonly species: number;
  readonly ids: readonly EntityId[];
}

/** The content's initial individuals, once at first breach; ordinary caps still apply. */
export function initialCavernSpawn(host: SpawnHost, tier: number): SpawnedGroup[] {
  const out: SpawnedGroup[] = [];
  for (const [species] of host.facts.cavernSpecies(tier)) {
    const initial = host.facts.row(species)?.cavern?.initial ?? 0;
    const n = Math.min(initial, Math.max(0, cavernCap(host, species) - host.countWild(species)),
      Math.max(0, MAX_CREATURES - host.creatureCount()));
    if (n <= 0) continue;
    const cls = (host.facts.row(species)?.movementClass ?? 'walker') as MovementClass;
    const pool = host.cavernTiles(tier).filter((tile) => host.pathing.passable(tile, cls));
    if (pool.length === 0) continue;
    const ids: EntityId[] = [];
    for (let k = 0; k < n; k++) ids.push(host.spawn(species, pool[host.rng.int(0, pool.length - 1)] as TileIndex));
    out.push({ species, ids });
  }
  return out;
}

/**
 * One day's wild spawning, surface and breached caverns, at `tick`. A dangerous species draws nothing
 * while dangerous species keep quiet; one whose group arrives starts the quiet spell (T-545).
 */
export function dailySpawn(host: SpawnHost, season: number, tick: number): SpawnedGroup[] {
  const out: SpawnedGroup[] = [];
  const surface = regionSurfaceSpecies(host, season);
  let edges: TileIndex[] | null = null;
  for (const [species, weight] of surface) {
    const dangerous = host.facts.isDangerous(species);
    if (dangerous && dangerousQuiet(host, tick)) continue;
    const cap = surfaceCap(host, species, weight);
    if (cap <= 0 || host.countWild(species) >= cap) continue;
    if (host.creatureCount() >= MAX_CREATURES) break;
    if (!host.rng.chance(spawnPermille(weight))) continue;
    const cls = (host.facts.row(species)?.movementClass ?? 'walker') as MovementClass;
    edges ??= edgeSpawnTiles(host, 'walker');
    const pool = cls === 'walker' ? edges : edgeSpawnTiles(host, cls);
    if (pool.length === 0) continue;
    const anchor = pool[host.rng.int(0, pool.length - 1)] as TileIndex;
    const group = spawnGroup(host, species, anchor, cls, cap);
    if (dangerous && group.ids.length > 0) host.lastDangerousTick = tick;
    out.push(group);
  }
  for (const tier of host.breachedCaverns()) {
    const tiles = host.cavernTiles(tier);
    if (tiles.length === 0) continue;
    for (const [species, weight] of host.facts.cavernSpecies(tier)) {
      const cap = cavernCap(host, species);
      if (cap <= 0 || host.countWild(species) >= cap) continue;
      if (host.creatureCount() >= MAX_CREATURES) break;
      if (!host.rng.chance(spawnPermille(weight))) continue;
      const cls = (host.facts.row(species)?.movementClass ?? 'walker') as MovementClass;
      const anchor = tiles[host.rng.int(0, tiles.length - 1)] as TileIndex;
      out.push(spawnGroup(host, species, anchor, cls, cap));
    }
  }
  return out.filter((g) => g.ids.length > 0);
}

/** `08` § Wild herds: `HERD_SPAWN_PERMILLE` at weight 100, scaled by the herd's weight in the biome. */
export function herdPermille(weight: number): number {
  return Math.min(1000, Math.floor((HERD_SPAWN_PERMILLE * weight) / 100));
}

/**
 * `08` § Wild herds: one day's herds (`creatures.md` § Wild herds) by the rules of wild spawning,
 * every draw on the herds' own stream. `stream` is called only on a map whose biome has a herd, so
 * a map without one never makes the stream.
 */
export function dailyHerds(host: SpawnHost, stream: () => RngStream, season: number): SpawnedGroup[] {
  const herds = host.facts.herdSpecies(host.biome, season);
  if (herds.length === 0) return [];
  const rng = stream();
  const out: SpawnedGroup[] = [];
  for (const [species, weight] of herds) {
    const cap = surfaceCap(host, species, weight);
    if (cap <= 0 || host.countWild(species) >= cap) continue;
    if (host.creatureCount() >= MAX_CREATURES) break;
    if (!rng.chance(herdPermille(weight))) continue;
    const row = host.facts.row(species);
    const cls = (row?.movementClass ?? 'walker') as MovementClass;
    const pool = edgeSpawnTiles(host, cls);
    if (pool.length === 0) continue;
    const anchor = pool[rng.int(0, pool.length - 1)] as TileIndex;
    const [lo, hi] = row?.herd?.group ?? [1, 1];
    const room = Math.max(0, cap - host.countWild(species));
    const n = Math.min(rng.int(lo, hi), room, Math.max(0, MAX_CREATURES - host.creatureCount()));
    const ids: EntityId[] = [];
    for (const tile of groupTiles(host, anchor, n, cls)) {
      if (ids.length >= n) break;
      ids.push(host.spawn(species, tile));
    }
    if (ids.length > 0) out.push({ species, ids });
  }
  return out;
}

/** `08` § Fauna: a later species' weight in the biome, with the region's traits. */
export function faunaWeight(host: Pick<SpawnHost, 'faunaRule'>, species: number, weight: number): number {
  return weight * (host.faunaRule?.(species)?.times ?? 1);
}

/** The later species of one of the biome's lists that come here, with what the traits bring (`comes`), ascending species. */
function comers(host: SpawnHost, list: readonly (readonly [number, number])[], herd: boolean, season: number): (readonly [number, number])[] {
  const out = new Map(list);
  for (const s of host.facts.fauna()) {
    const row = host.facts.row(s);
    const n = host.faunaRule?.(s)?.comes;
    const seasons = herd ? row?.herd?.season : row?.season;
    if (n === undefined || out.has(s) || (row?.herd !== undefined) !== herd || (seasons !== undefined && !seasons.includes(season))) continue;
    out.set(s, n);
  }
  return Array.from(out).filter(([s]) => host.hasFauna?.(s) !== false).sort((a, b) => a[0] - b[0]);
}

/** `08` § Fauna: the later surface species of the region in a season. One that comes in passage only is not among them. */
export function faunaSurface(host: SpawnHost, season: number): (readonly [number, number])[] {
  return comers(host, host.facts.surfaceSpecies(host.biome, season, true), false, season).filter(([s]) => host.facts.habitOf(s)?.hooks.includes('passage') !== true);
}

/** `08` § Fauna: the later herds of the region in a season. */
export function faunaHerds(host: SpawnHost, season: number): (readonly [number, number])[] {
  return comers(host, host.facts.herdSpecies(host.biome, season, true), true, season);
}

/** `08` § Habits, `drawnBy`: while so many bodies lie in the open, a species drawn by them comes `drawnTimes` as readily. */
function drawnTimes(host: SpawnHost, species: number): number {
  const p = host.facts.habitOf(species)?.params;
  if (p?.drawnBy === undefined || p.drawnTimes === undefined) return 1;
  return (host.bodiesInTheOpen?.() ?? 0) >= p.drawnBy ? p.drawnTimes : 1;
}

/** `08` § Fauna: whether a dangerous species of the later fauna keeps quiet: the spell of any dangerous arrival holds it. */
function faunaQuiet(host: SpawnHost, tick: number): boolean {
  return dangerousQuiet(host, tick) || dangerousQuiet({ traits: host.traits, lastDangerousTick: host.lastFaunaDangerousTick ?? -1 }, tick);
}

/**
 * `08` § Fauna: one day's arrivals of the later fauna, on `stream` alone: the surface species, the
 * herds, and the fauna of each breached cavern, by the rules of the older ones. `stream` is asked for
 * only on a map that has a later species, so a map without one never makes the stream.
 */
export function dailyFauna(base: SpawnHost, stream: () => RngStream, season: number, tick: number): SpawnedGroup[] {
  const surface = faunaSurface(base, season);
  const herds = faunaHerds(base, season);
  const caverns = base.breachedCaverns().map((tier) => ({ tier, list: base.facts.cavernSpecies(tier, true).filter(([s]) => base.hasFauna?.(s) !== false) })).filter((c) => c.list.length > 0);
  if (surface.length === 0 && herds.length === 0 && caverns.length === 0) return [];
  const rng = stream();
  const host = Object.create(base, { rng: { value: rng } }) as SpawnHost;
  const out: SpawnedGroup[] = [];
  const come = (species: number, permille: number, cap: number, tiles: (cls: MovementClass) => readonly TileIndex[]): SpawnedGroup | null => {
    if (cap <= 0 || host.countWild(species) >= cap || host.creatureCount() >= MAX_CREATURES) return null;
    if (!rng.chance(Math.min(1000, permille))) return null;
    const cls = (host.facts.row(species)?.movementClass ?? 'walker') as MovementClass;
    const pool = tiles(cls);
    if (pool.length === 0) return null;
    const group = spawnGroup(host, species, pool[rng.int(0, pool.length - 1)] as TileIndex, cls, cap);
    if (group.ids.length === 0) return null;
    out.push(group);
    return group;
  };
  for (const [species, own] of surface) {
    const dangerous = host.facts.isDangerous(species);
    if (dangerous && faunaQuiet(host, tick)) continue;
    const weight = faunaWeight(host, species, own);
    const group = come(species, spawnPermille(weight) * drawnTimes(host, species), surfaceCap(host, species, weight), (cls) => edgeSpawnTiles(host, cls));
    if (dangerous && group !== null) base.lastFaunaDangerousTick = tick;
  }
  for (const [species, own] of herds) {
    const weight = faunaWeight(host, species, own);
    come(species, herdPermille(weight), surfaceCap(host, species, weight), (cls) => edgeSpawnTiles(host, cls));
  }
  for (const { tier, list } of caverns) {
    for (const [species, own] of list) come(species, spawnPermille(faunaWeight(host, species, own)), cavernCap(host, species), () => host.cavernTiles(tier));
  }
  return out;
}

export function spawnGroup(host: SpawnHost, species: number, anchor: TileIndex, cls: MovementClass, cap: number): SpawnedGroup {
  const room = Math.max(0, cap - host.countWild(species));
  const n = Math.min(groupSize(host, species), room, Math.max(0, MAX_CREATURES - host.creatureCount()));
  const ids: EntityId[] = [];
  for (const tile of groupTiles(host, anchor, n, cls)) {
    if (ids.length >= n) break;
    ids.push(host.spawn(species, tile));
  }
  return { species, ids };
}

/**
 * The wild animals that should walk off the map: over their species cap, or on the map longer
 * than `WILD_LIFETIME_DAYS`.
 */
export function leavers(host: SpawnHost, season: number, tick: number, wild: readonly EntityId[], entities: { get(id: EntityId): { species: number; arrivedTick: number } | undefined }): EntityId[] {
  const caps = new Map<number, number>();
  for (const [species, weight] of regionSurfaceSpecies(host, season)) caps.set(species, surfaceCap(host, species, weight));
  for (const [species, weight] of host.facts.herdSpecies(host.biome, season)) caps.set(species, surfaceCap(host, species, weight));
  for (const list of [faunaSurface(host, season), faunaHerds(host, season)]) {
    for (const [species, own] of list) caps.set(species, surfaceCap(host, species, faunaWeight(host, species, own)));
  }
  const over = new Map<number, number>();
  const out: EntityId[] = [];
  const lifetime = WILD_LIFETIME_DAYS * TICKS_PER_DAY;
  for (const id of wild) {
    const info = entities.get(id);
    if (info === undefined) continue;
    // A colony is its roost's, and vermin the larder's (08 § Fliers, § Vermin).
    if (host.facts.row(info.species)?.roost !== undefined || host.facts.isVermin(info.species)) continue;
    // One in passage goes when it has crossed (08 § Habits, passage).
    if (host.facts.habitOf(info.species)?.hooks.includes('passage') === true) continue;
    if (tick - info.arrivedTick > lifetime) {
      out.push(id);
      continue;
    }
    const row = host.facts.row(info.species);
    const cap = row?.cavern !== undefined ? cavernCap(host, info.species) : (caps.get(info.species) ?? 0);
    const seen = (over.get(info.species) ?? 0) + 1;
    over.set(info.species, seen);
    if (seen > cap) out.push(id);
  }
  return out;
}

/** A living creature of the fortress-visible world, for `MAX_CREATURES`. */
export function livingCreatures(entities: { with(...types: unknown[]): EntityId[] }): number {
  return (entities.with(C.Creature) as EntityId[]).length;
}
