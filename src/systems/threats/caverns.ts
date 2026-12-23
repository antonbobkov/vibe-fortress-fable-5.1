/**
 * Cavern monsters, webs, and restless dead implementation.
 * `02-systems/18-threats-monsters-and-raids.md` § Cavern monsters,
 * `03-content/creatures.md` cavern monster rows.
 */

import { C } from '@core/components';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TickContext, WorldLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { PERCEPTION_RADIUS } from '@systems/combat/constants';
import { CAVERN_BANDS, cavernAt } from '@systems/terrain/api';
import { BATTLEFIELD_BAND_MAX, BATTLEFIELD_BAND_MIN, BLAST_WAKE_RADIUS } from '@systems/terrain/constants';
import type { TerrainReader } from '@systems/terrain/reader';
import type { PathingReader } from '@core/readers';
import type { BuildingsReader } from '@systems/buildings/reader';
import { SEASON_NAMES, seasonOf } from '@core/calendar';
import {
  CAVE_RETURN_TICKS,
  CAVE_SEEK_RADIUS,
  MONSTER_WAKE_RADIUS,
  RESTLESS_PER_NIGHT_MAX,
  RESTLESS_PER_NIGHT_MIN,
  VAULT_GUARDIAN_REACH,
  WEB_TICKS,
} from './constants';
import { SPAWN_MIN_DISTANCE } from '@systems/animals/constants';
import { findAdjacentLockedDoor } from './ai';
import { killCreature } from '@systems/health/tick';
import { fortressLabels, reachesFortress } from './reach';

export interface CavernMonsterInfo {
  tier: number;
  species: string;
  lairTile: TileIndex;
  noTargetTicks: number;
}

export interface CavernSpawnRow {
  tier: number;
  species: string;
  initial?: string;
  cap: number;
  respawnPermille: number;
}

/** A floor of wardstone: a sealed vault's chamber (03 § Sealed vaults), which no cavern scan counts. */
function vaultFloor(map: Map3D, i: TileIndex): boolean {
  return typeof map.isVaultStoneAt === 'function' && map.isVaultStoneAt(i);
}

/**
 * Returns all walkable floor tiles in the given cavern tier band.
 */
/**
 * 18 § Cavern monsters: a respawn tile is at least `SPAWN_MIN_DISTANCE` (08) from every dwarf, in
 * Chebyshev distance with levels counted (T-1416).
 */
export function farFromDwarves(map: Map3D, tile: TileIndex, dwarfTiles: readonly TileIndex[]): boolean {
  const tx = map.xOf(tile);
  const ty = map.yOf(tile);
  const tz = map.zOf(tile);
  for (const dt of dwarfTiles) {
    const d = Math.max(Math.abs(map.xOf(dt) - tx), Math.abs(map.yOf(dt) - ty), Math.abs(map.zOf(dt) - tz));
    if (d < SPAWN_MIN_DISTANCE) return false;
  }
  return true;
}

export function getWalkableCavernTiles(
  map: Map3D,
  pathing: PathingReader | undefined,
  tier: number,
): TileIndex[] {
  if (!map || typeof map.kindAt !== 'function' || typeof map.index !== 'function') return [];
  const band = CAVERN_BANDS[tier];
  if (!band) return [];
  const out: TileIndex[] = [];
  for (let z = band[0]; z <= band[1]; z++) {
    for (let y = 0; y < map.h; y++) {
      for (let x = 0; x < map.w; x++) {
        const i = map.index(x, y, z);
        const fluid = typeof map.fluidLevelAt === 'function' ? map.fluidLevelAt(i) : 0;
        // 03 § Sealed vaults: a vault's chamber lies in the band but is no part of the cavern.
        if (map.kindAt(i) === TileKind.Floor && fluid === 0 && !vaultFloor(map, i)) {
          if (!pathing || pathing.passable(i, 'walker')) {
            out.push(i);
          }
        }
      }
    }
  }
  return out;
}

/**
 * 18 § Cavern monsters (T-1419): a row's `initial` cell as packs of a size range: "2" is two of one,
 * "2 packs of 3–5" two packs of 3 to 5. Any other cell (the wyrm's "1 with wyrm_roost, else 0",
 * whose creature the spawn list places) is none.
 */
export function initialSpawns(initial: string | undefined): { packs: number; min: number; max: number } {
  const cell = (initial ?? '').trim();
  const packs = /^(\d+) packs of (\d+)[–-](\d+)$/.exec(cell);
  if (packs !== null) return { packs: Number(packs[1]), min: Number(packs[2]), max: Number(packs[3]) };
  return /^\d+$/.test(cell) ? { packs: Number(cell), min: 1, max: 1 } : { packs: 0, min: 1, max: 1 };
}

/**
 * Spawns initial cavern spawns placed asleep at random walkable tiles in each cavern band.
 */
export function spawnInitialCavernMonsters(
  world: WorldLike,
  registry: Registry,
  rng: RngStream,
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
  webs: Map<TileIndex, EntityId>,
  pathing?: PathingReader,
): void {
  const spawns = registry.derived<readonly CavernSpawnRow[]>('cavernSpawns');
  const speciesTable = registry.table<{
    id: string;
    flags?: { stealth?: boolean; breaksDoors?: boolean; magmaSafe?: boolean };
  }>('creatures');

  for (let tier = 1; tier <= 3; tier++) {
    const tiles = getWalkableCavernTiles(world.map, pathing, tier);
    if (tiles.length === 0) continue;

    const rows = spawns.filter((r) => r.tier === tier);
    for (const r of rows) {
      if (r.species === 'cave_crawler') {
        // "2 packs of 3–5"
        const pack = initialSpawns(r.initial);
        for (let p = 0; p < pack.packs; p++) {
          const center = tiles[rng.int(0, tiles.length - 1)] ?? tiles[0] ?? 0;
          const packSize = rng.int(pack.min, pack.max);
          const neighbors =
            typeof world.map.neighbors8 === 'function' ? world.map.neighbors8(center) : [];
          const packTiles = [center, ...neighbors].filter((t) => {
            const fluid = typeof world.map.fluidLevelAt === 'function' ? world.map.fluidLevelAt(t) : 0;
            return world.map.kindAt(t) === TileKind.Floor && fluid === 0;
          });
          for (let k = 0; k < packSize; k++) {
            const tile = packTiles[k % packTiles.length] ?? center;
            const spIdx = speciesTable.index(r.species);
            const id = world.services.spawn.creature(spIdx, tile, 'hostile:cavern');
            if (id !== 0) {
              world.entities.add(id, C.Hostile, {
                partyId: 0,
                role: 'cavern_monster',
                behaviorState: 'asleep',
                stealthed: false,
                spotted: false,
                breakingDoorId: 0,
                breakingSince: 0,
              });
              monsterInfo.set(id, { tier, species: r.species, lairTile: tile, noTargetTicks: 0 });
            }
          }
        }
      } else if (r.species === 'giant_cave_spider') {
        // "2"
        for (let k = 0; k < initialSpawns(r.initial).packs; k++) {
          const tile = tiles[rng.int(0, tiles.length - 1)] ?? tiles[0] ?? 0;
          const spIdx = speciesTable.index(r.species);
          const id = world.services.spawn.creature(spIdx, tile, 'hostile:cavern');
          if (id !== 0) {
            world.entities.add(id, C.Hostile, {
              partyId: 0,
              role: 'cavern_monster',
              behaviorState: 'asleep',
              stealthed: true,
              spotted: false,
              breakingDoorId: 0,
              breakingSince: 0,
            });
            monsterInfo.set(id, { tier, species: r.species, lairTile: tile, noTargetTicks: 0 });
            // Spin initial webs around lair
            const neighbors =
              typeof world.map.neighbors8 === 'function' ? world.map.neighbors8(tile) : [];
            for (const n of neighbors) {
              const fluid = typeof world.map.fluidLevelAt === 'function' ? world.map.fluidLevelAt(n) : 0;
              if (world.map.kindAt(n) === TileKind.Floor && fluid === 0) {
                if (typeof world.map.setFlag === 'function') {
                  world.map.setFlag(n, TileFlag.Web, true);
                }
                webs.set(n, id);
              }
            }
          }
        }
      } else if (r.species === 'blind_stalker') {
        // "3"
        for (let k = 0; k < initialSpawns(r.initial).packs; k++) {
          const tile = tiles[rng.int(0, tiles.length - 1)] ?? tiles[0] ?? 0;
          const spIdx = speciesTable.index(r.species);
          const id = world.services.spawn.creature(spIdx, tile, 'hostile:cavern');
          if (id !== 0) {
            world.entities.add(id, C.Hostile, {
              partyId: 0,
              role: 'cavern_monster',
              behaviorState: 'asleep',
              stealthed: true,
              spotted: false,
              breakingDoorId: 0,
              breakingSince: 0,
            });
            monsterInfo.set(id, { tier, species: r.species, lairTile: tile, noTargetTicks: 0 });
          }
        }
      } else if (r.species === 'troll') {
        // "2"
        for (let k = 0; k < initialSpawns(r.initial).packs; k++) {
          const tile = tiles[rng.int(0, tiles.length - 1)] ?? tiles[0] ?? 0;
          const spIdx = speciesTable.index(r.species);
          const id = world.services.spawn.creature(spIdx, tile, 'hostile:cavern');
          if (id !== 0) {
            world.entities.add(id, C.Hostile, {
              partyId: 0,
              role: 'cavern_monster',
              behaviorState: 'asleep',
              stealthed: false,
              spotted: false,
              breakingDoorId: 0,
              breakingSince: 0,
            });
            monsterInfo.set(id, { tier, species: r.species, lairTile: tile, noTargetTicks: 0 });
          }
        }
      }
      // `magma_wyrm`, "1 with wyrm_roost, else 0": the roost's wyrm is its spawn list's creature,
      // asleep in its chamber (`spawnTraitCreatures`), not one at a random tile of the band.
    }
  }
}

/** A creature entry of the local map's spawn list (`LocalMapResult.spawns`, 03 stage 10). */
export interface TraitCreature {
  readonly kind: 'item' | 'creature';
  readonly type: string;
  readonly tile: TileIndex;
  readonly asleep?: boolean;
}

/**
 * 18 § Cavern monsters, the spawn list's creatures: each creature entry of the local map's spawn list
 * lies at its tile, asleep when the entry says so (`wyrm_roost`'s wyrm, `sunken_halls`' blind stalker),
 * in list order, after the caverns' initial spawns, drawing nothing. One whose tile lies in a cavern
 * band is a monster of that cavern; one elsewhere is a guardian of no cavern whose home is its tile,
 * as a king's tomb's. Stealth is the species'. A sleeping one wakes when a dwarf comes near
 * (`wakesNear`, {@link checkProximityWake}). Returns the ids spawned.
 */
export function spawnTraitCreatures(
  world: WorldLike,
  registry: Registry,
  spawns: readonly TraitCreature[],
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
): EntityId[] {
  const table = registry.table<{ id: string; flags?: { stealth?: boolean } }>('creatures');
  const out: EntityId[] = [];
  for (const s of spawns) {
    if (s.kind !== 'creature' || !table.has(s.type) || !world.map.validIndex(s.tile)) continue;
    const species = table.index(s.type);
    const id = world.services.spawn.creature(species, s.tile, 'hostile:cavern');
    if (id === 0) continue;
    const tier = cavernAt(world.map.zOf(s.tile));
    world.entities.add(id, C.Hostile, {
      partyId: 0,
      role: 'cavern_monster',
      behaviorState: s.asleep === true ? 'asleep' : 'wander',
      stealthed: table.byIndex(species)?.flags?.stealth === true,
      spotted: false,
      breakingDoorId: 0,
      breakingSince: 0,
      ...(tier === 0 ? { home: s.tile } : {}),
      ...(s.asleep === true ? { wakesNear: true } : {}),
    });
    monsterInfo.set(id, { tier, species: s.type, lairTile: s.tile, noTargetTicks: 0 });
    out.push(id);
  }
  return out;
}

/**
 * 18 § Cavern monsters, a king's tomb's guardian (03 § Sealed vaults): when the tomb opens its guardian
 * wakes, a cavern monster of no cavern (tier 0, so no cavern counts it, wakes it or respawns it) whose
 * home is the tomb's middle tile, where it rises. It is awake at once. Returns its id, or 0.
 */
export function spawnVaultGuardian(
  world: WorldLike,
  registry: Registry,
  species: string,
  tile: TileIndex,
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
): EntityId {
  const table = registry.table<{ id: string; flags?: { stealth?: boolean } }>('creatures');
  if (!table.has(species)) return 0;
  const id = world.services.spawn.creature(table.index(species), tile, 'hostile:cavern');
  if (id === 0) return 0;
  world.entities.add(id, C.Hostile, {
    partyId: 0,
    role: 'cavern_monster',
    behaviorState: 'wander',
    stealthed: false,
    spotted: false,
    breakingDoorId: 0,
    breakingSince: 0,
    home: tile,
  });
  monsterInfo.set(id, { tier: 0, species, lairTile: tile, noTargetTicks: 0 });
  return id;
}

/**
 * A guardian's step with no target (18 § Cavern monsters): the nearest fortress creature it can walk
 * to within `VAULT_GUARDIAN_REACH` of its tomb is its target (taken when in perception, else walked
 * to); with none, it walks home and keeps to it.
 */
function stepGuardian(
  ctx: TickContext,
  m: EntityId,
  info: CavernMonsterInfo,
  H: { behaviorState: string },
  pos: { x: number; y: number; z: number },
  fortress: Map<number, { id: EntityId; pos: { x: number; y: number; z: number } }[]>,
): void {
  const map = ctx.world.map;
  const movement = ctx.world.services.movement;
  const myTile = map.index(pos.x, pos.y, pos.z);
  const hx = map.xOf(info.lairTile);
  const hy = map.yOf(info.lairTile);
  const hz = map.zOf(info.lairTile);
  let best = 0;
  let bestDist = Infinity;
  let bestPos: { x: number; y: number; z: number } | null = null;
  for (const { id, pos: c } of fortress.get(ctx.readers.pathing.labelOf(myTile, 'walker')) ?? []) {
    if (Math.max(Math.abs(c.x - hx), Math.abs(c.y - hy), Math.abs(c.z - hz)) > VAULT_GUARDIAN_REACH) continue;
    const d = Math.max(Math.abs(c.x - pos.x), Math.abs(c.y - pos.y), Math.abs(c.z - pos.z));
    if (d < bestDist) { bestDist = d; best = id; bestPos = c; }
  }
  if (best !== 0 && bestPos !== null) {
    info.noTargetTicks = 0;
    const near = Math.max(Math.abs(bestPos.x - pos.x), Math.abs(bestPos.y - pos.y)) <= PERCEPTION_RADIUS && Math.abs(bestPos.z - pos.z) <= 2;
    if (near) ctx.world.services.combat?.setTarget(m, best);
    else movement?.walkTo(m, map.index(bestPos.x, bestPos.y, bestPos.z), 'wander', ctx);
    H.behaviorState = 'seek';
    return;
  }
  if (myTile === info.lairTile) {
    H.behaviorState = 'wander';
    return;
  }
  H.behaviorState = 'return';
  movement?.walkTo(m, info.lairTile, 'wander', ctx);
}

/** Whether cavern `n` has been breached (03's `cavernBreached`); with no terrain reader, yes. */
export type BreachedFn = (cavern: number) => boolean;

/** The terrain's breach record as a {@link BreachedFn}. */
export function breachedOf(ctx: TickContext): BreachedFn {
  if (!ctx.readers.has('03')) return () => true;
  const terrain = ctx.readers.of<TerrainReader>('03');
  return (n) => terrain.cavernBreached(n);
}

/** Whether a cavern monster can walk to the fortress now ({@link reachesFortress}); with no pathing, yes. */
export type ReachFn = (id: EntityId) => boolean;

/** The fortress's reach as a {@link ReachFn}: the dwarves' labels are read once, at the first ask. */
export function reachOf(ctx: TickContext): ReachFn {
  let labels: ReadonlySet<number> | null | undefined;
  return (id) => {
    if (labels === undefined) labels = fortressLabels(ctx.readers);
    return reachesFortress(ctx.readers, id, labels);
  };
}

/**
 * 18 § Cavern monsters: emits a cavern monster's `MonsterSpawned`. One that cannot walk to the fortress
 * now makes no line by it (24 drops it), so it is `unheralded` until it can ({@link heraldReached}).
 */
function herald(world: WorldLike, id: EntityId, tier: number, H: { unheralded?: boolean }, reach: ReachFn): void {
  world.emit({ type: 'MonsterSpawned', id, cavern: tier });
  if (reach(id)) delete H.unheralded;
  else H.unheralded = true;
}

/**
 * Wakes a sleeping cavern monster other than by its cavern's breach (a blast, a dwarf near). A guardian,
 * of no cavern, wakes with no line. A monster of a cavern not yet breached wakes with no line too, since
 * it cannot walk to the fortress, and is `unheralded`: its cavern's breach announces it
 * ({@link wakeCavernMonsters}). Any other is heralded ({@link herald}).
 */
function wakeMonster(
  world: WorldLike,
  id: EntityId,
  info: CavernMonsterInfo,
  H: { behaviorState: string; unheralded?: boolean },
  breached: BreachedFn,
  reach: ReachFn,
): void {
  H.behaviorState = 'wander';
  if (info.tier <= 0) return;
  if (breached(info.tier)) herald(world, id, info.tier, H, reach);
  else H.unheralded = true;
}

/**
 * 18 § Cavern monsters, `CavernBreached`: wakes every sleeping monster of the cavern and heralds it
 * ({@link herald}: one in a pocket the breach did not open is unheralded), and heralds every
 * `unheralded` one that can now walk to the fortress, one `MonsterSpawned` each.
 */
export function wakeCavernMonsters(
  world: WorldLike,
  tier: number,
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
  reach: ReachFn = () => true,
): void {
  for (const [id, info] of monsterInfo) {
    if (!world.entities.alive(id)) continue;
    if (info.tier === tier) {
      const H = world.entities.get(id, C.Hostile);
      if (H && H.behaviorState === 'asleep') {
        H.behaviorState = 'wander';
        herald(world, id, tier, H, reach);
      } else if (H && H.unheralded === true && reach(id)) {
        herald(world, id, tier, H, reach);
      }
    }
  }
}

/**
 * 18 § Cavern monsters, on `TilesChanged`: each `unheralded` cavern monster that can now walk to the
 * fortress (a dug tile joined its sealed pocket to the halls) has its `MonsterSpawned`, once, ascending id.
 */
export function heraldReached(ctx: TickContext, monsterInfo: Map<EntityId, CavernMonsterInfo>): void {
  const entities = ctx.world.entities;
  const waiting: [EntityId, number][] = [];
  for (const [id, info] of monsterInfo) {
    if (info.tier > 0 && entities.alive(id) && entities.get(id, C.Hostile)?.unheralded === true) waiting.push([id, info.tier]);
  }
  if (waiting.length === 0) return;
  const reach = reachOf(ctx);
  for (const [id, tier] of waiting.sort((a, b) => a[0] - b[0])) {
    const H = entities.get(id, C.Hostile);
    if (H !== undefined && reach(id)) herald(ctx.world, id, tier, H, reach);
  }
}

/**
 * 03 § Blasting, noise: a blast wakes every sleeping cavern creature within `BLAST_WAKE_RADIUS`
 * tiles of it (any level), as a breach of its cavern would ({@link wakeMonster}).
 */
export function wakeNearBlast(
  world: WorldLike,
  tile: TileIndex,
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
  breached: BreachedFn = () => true,
  reach: ReachFn = () => true,
): void {
  const map = world.map;
  if (!map.validIndex(tile)) return;
  const x = map.xOf(tile);
  const y = map.yOf(tile);
  const z = map.zOf(tile);
  for (const [id, info] of [...monsterInfo].sort((a, b) => a[0] - b[0])) {
    if (!world.entities.alive(id)) continue;
    const H = world.entities.get(id, C.Hostile);
    const p = world.entities.get(id, C.Position);
    if (H === undefined || H.behaviorState !== 'asleep' || p === undefined) continue;
    if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y), Math.abs(p.z - z)) > BLAST_WAKE_RADIUS) continue;
    wakeMonster(world, id, info, H, breached, reach);
  }
}

/**
 * 18 § Cavern monsters: a sleeping creature of the spawn list (`wakesNear`: the roost's wyrm, the
 * halls' stalker) wakes when a dwarf comes within `MONSTER_WAKE_RADIUS` of it (Chebyshev, any level,
 * through rock), by {@link wakeMonster}. A cavern's own sleepers wake only by its breach or a blast.
 */
export function checkProximityWake(
  ctx: TickContext,
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
): void {
  const entities = ctx.world.entities;
  let dwarves: { x: number; y: number; z: number }[] | undefined;
  let breached: BreachedFn | undefined;

  for (const [id, info] of monsterInfo) {
    if (!entities.alive(id)) continue;
    const H = entities.get(id, C.Hostile);
    if (!H || H.behaviorState !== 'asleep' || H.wakesNear !== true) continue;

    const mPos = entities.get(id, C.Position);
    if (!mPos) continue;

    dwarves ??= entities.with(C.Brain, C.Position).flatMap((d) => {
      const pos = entities.get(d, C.Position);
      return pos === undefined ? [] : [pos];
    });
    for (const dPos of dwarves) {
      const dist = Math.max(
        Math.abs(dPos.x - mPos.x),
        Math.abs(dPos.y - mPos.y),
        Math.abs(dPos.z - mPos.z),
      );
      if (dist <= MONSTER_WAKE_RADIUS) {
        breached ??= breachedOf(ctx);
        wakeMonster(ctx.world, id, info, H, breached, reachOf(ctx));
        break;
      }
    }
  }
}

/** A cavern species' cap on this map: `fungal_depths` multiplies it by 1.5, rounded up as every cap multiplier is (08). */
export function cavernCap(cap: number, traits: readonly string[]): number {
  return traits.includes('fungal_depths') ? Math.ceil(cap * 1.5) : cap;
}

/**
 * Daily respawn for breached caverns toward species caps.
 */
export function dailyCavernRespawn(
  ctx: TickContext,
  rng: RngStream,
  traits: readonly string[],
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
  webs: Map<TileIndex, EntityId>,
): void {
  if (!ctx.readers.has('03')) return;
  const terrain = ctx.readers.of<TerrainReader>('03');
  const registry = ctx.registry;
  const spawns = registry.derived<readonly CavernSpawnRow[]>('cavernSpawns');
  const speciesTable = registry.table<{
    id: string;
    flags?: { stealth?: boolean; breaksDoors?: boolean };
  }>('creatures');

  // Collect dwarf positions
  const dwarfTiles: TileIndex[] = [];
  for (const d of ctx.world.entities.with(C.Brain, C.Position)) {
    const p = ctx.world.entities.get(d, C.Position);
    if (p) dwarfTiles.push(ctx.world.map.index(p.x, p.y, p.z));
  }

  for (let tier = 1; tier <= 3; tier++) {
    if (!terrain.cavernBreached(tier)) continue;

    const tiles = getWalkableCavernTiles(ctx.world.map, ctx.readers.pathing, tier);
    if (tiles.length === 0) continue;

    const rows = spawns.filter((r) => r.tier === tier);
    for (const r of rows) {
      if (r.respawnPermille <= 0) continue;

      const cap = cavernCap(r.cap, traits);

      // Count living monsters of this species in this tier
      let currentCount = 0;
      for (const [id, info] of monsterInfo) {
        if (ctx.world.entities.alive(id) && !isCaged(ctx.world, id) && info.tier === tier && info.species === r.species) {
          currentCount++;
        }
      }

      if (currentCount >= cap) continue;

      if (!rng.chance(r.respawnPermille)) continue;

      const candidates = tiles.filter((t) => farFromDwarves(ctx.world.map, t, dwarfTiles));

      const spawnTiles = candidates.length > 0 ? candidates : tiles;
      const spawnTile = spawnTiles[rng.int(0, spawnTiles.length - 1)] ?? spawnTiles[0] ?? 0;

      const spIdx = speciesTable.index(r.species);
      const id = ctx.world.services.spawn.creature(spIdx, spawnTile, 'hostile:cavern');
      if (id !== 0) {
        const hasStealth = speciesTable.byIndex(spIdx)?.flags?.stealth === true;
        ctx.world.entities.add(id, C.Hostile, {
          partyId: 0,
          role: 'cavern_monster',
          behaviorState: 'wander',
          stealthed: hasStealth,
          spotted: false,
          breakingDoorId: 0,
          breakingSince: 0,
        });
        monsterInfo.set(id, { tier, species: r.species, lairTile: spawnTile, noTargetTicks: 0 });

        if (r.species === 'giant_cave_spider') {
          for (const n of ctx.world.map.neighbors8(spawnTile)) {
            if (ctx.world.map.kindAt(n) === TileKind.Floor && ctx.world.map.fluidLevelAt(n) === 0) {
              ctx.world.map.setFlag(n, TileFlag.Web, true);
              webs.set(n, id);
            }
          }
        }

        const H = ctx.world.entities.get(id, C.Hostile);
        if (H !== undefined) herald(ctx.world, id, tier, H, reachOf(ctx));
      }
    }
  }
}

/**
 * Giant cave spider spins web on 8 tiles around its lair each day.
 */
export function spinSpiderWebs(
  ctx: TickContext,
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
  webs: Map<TileIndex, EntityId>,
): void {
  for (const [id, info] of monsterInfo) {
    if (!ctx.world.entities.alive(id) || info.species !== 'giant_cave_spider') continue;
    // A caged spider spins only around a built cage (below), never around its old lair.
    if (isCaged(ctx.world, id)) continue;
    const pos = ctx.world.entities.get(id, C.Position);
    const center = pos ? ctx.world.map.index(pos.x, pos.y, pos.z) : info.lairTile;
    spinAround(ctx, id, center, webs);
  }
  // 18 § Cavern monsters, A caged spider's lair is its cage: a living spider held in a built cage
  // building spins on the 8 tiles around the cage, ascending building id.
  if (!ctx.readers.has('14')) return;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const spider = ctx.registry.table<{ id: string }>('creatures').index(SPIDER);
  for (const cage of buildings.byTag('cage')) {
    const b = buildings.get(cage);
    if (b === undefined || b.state !== 'built') continue;
    const occupant = buildings.cageOccupant(cage);
    if (occupant === 0 || !ctx.world.entities.alive(occupant)) continue;
    if (ctx.world.entities.get(occupant, C.Creature)?.species !== spider) continue;
    spinAround(ctx, occupant, b.origin, webs);
  }
}

const SPIDER = 'giant_cave_spider';

/** Held in a cage (an item or a building): out of the cavern's count, its respawn and its lair. */
export function isCaged(world: WorldLike, id: EntityId): boolean {
  return (world.entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0;
}

/** Web the dry floors among the 8 tiles around `center`, owned by `owner`. */
function spinAround(ctx: TickContext, owner: EntityId, center: TileIndex, webs: Map<TileIndex, EntityId>): void {
  const webbed: TileIndex[] = [];
  for (const n of ctx.world.map.neighbors8(center)) {
    if (ctx.world.map.kindAt(n) === TileKind.Floor && ctx.world.map.fluidLevelAt(n) === 0) {
      ctx.world.map.setFlag(n, TileFlag.Web, true);
      webs.set(n, owner);
      webbed.push(n);
    }
  }
  if (webbed.length > 0) ctx.emit({ type: 'WebSpun', tiles: webbed });
}

/**
 * Web entangles creatures that step on it for WEB_TICKS.
 */
export function handleWebEntangle(
  ctx: TickContext,
  moves: readonly [EntityId, TileIndex, TileIndex][],
): void {
  for (const [id, _from, to] of moves) {
    if (to >= 0 && ctx.world.map.hasFlag(to, TileFlag.Web)) {
      const creature = ctx.world.entities.get(id, C.Creature);
      if (creature) {
        const spTable = ctx.registry.table<{ id: string }>('creatures');
        const spRow = spTable.byIndex(creature.species);
        if (spRow?.id !== 'giant_cave_spider') {
          const m = ctx.world.entities.get(id, C.Motion);
          if (m) {
            ctx.world.entities.add(id, C.Motion, {
              ...m,
              waitUntil: Math.max(m.waitUntil, ctx.tick + WEB_TICKS),
            });
          }
        }
      }
    }
  }
}

/**
 * Restless dead dusk rising and dawn collapse on old_battlefield autumn nights.
 */
export function handleRestlessDeadHour(
  ctx: TickContext,
  rng: RngStream,
  renown: number,
  traits: readonly string[],
  wasDaylight: boolean,
  isDaylight: boolean,
  arrivalEdge: 'n' | 'e' | 's' | 'w' = 'n',
): void {
  if (!traits.includes('old_battlefield')) return;

  const season = SEASON_NAMES[seasonOf(ctx.tick)];
  if (season !== 'autumn') return;

  // Dusk: was daylight, now night
  if (wasDaylight && !isDaylight) {
    riseRestlessDead(ctx, rng, renown, arrivalEdge);
  }
  // Dawn: was night, now daylight
  else if (!wasDaylight && isDaylight) {
    collapseRestlessDead(ctx);
  }
}

/** threat-schedules.md § Schedule by peril, Restless dead: `clamp(2, 8, 2 + renown / 12)` (T-1401). */
export function restlessPerNight(renown: number): number {
  return Math.min(RESTLESS_PER_NIGHT_MAX, Math.max(RESTLESS_PER_NIGHT_MIN, 2 + Math.floor(Math.max(0, renown) / 12)));
}

/**
 * The battlefield band of 03's `old_battlefield` (regions-biomes-and-traits.md § Region traits): the
 * dry outdoor surface floors `BATTLEFIELD_BAND_MIN`–`BATTLEFIELD_BAND_MAX` tiles inward from the
 * arrival edge, in column order (T-1401).
 */
export function battlefieldBandTiles(map: Map3D, arrivalEdge: 'n' | 'e' | 's' | 'w'): TileIndex[] {
  const tiles: TileIndex[] = [];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const d = arrivalEdge === 'n' ? y : arrivalEdge === 's' ? map.h - 1 - y : arrivalEdge === 'w' ? x : map.w - 1 - x;
      if (d < BATTLEFIELD_BAND_MIN || d > BATTLEFIELD_BAND_MAX) continue;
      const z = map.columnSurfaceZ(x, y);
      if (z < 0) continue;
      const i = map.index(x, y, z);
      if (map.kindAt(i) === TileKind.Floor && map.fluidLevelAt(i) === 0 && map.hasFlag(i, TileFlag.Outdoor)) {
        tiles.push(i);
      }
    }
  }
  return tiles;
}

/**
 * 18 § Party composition: the restless dead rise from random battlefield-band tiles, `RESTLESS_PER_NIGHT`
 * of them ({@link restlessPerNight}); with no free band tile that night, none rise.
 */
export function riseRestlessDead(
  ctx: TickContext,
  rng: RngStream,
  renown: number,
  arrivalEdge: 'n' | 'e' | 's' | 'w' = 'n',
): void {
  const count = restlessPerNight(renown);

  const map = ctx.world.map;
  const outdoorTiles = battlefieldBandTiles(map, arrivalEdge);

  if (outdoorTiles.length === 0) return;

  const spTable = ctx.registry.table<{ id: string }>('creatures');
  const spIdx = spTable.index('restless_dead');

  for (let k = 0; k < count; k++) {
    const tile = outdoorTiles[rng.int(0, outdoorTiles.length - 1)] ?? outdoorTiles[0] ?? 0;
    const id = ctx.world.services.spawn.creature(spIdx, tile, 'hostile:undead');
    if (id !== 0) {
      ctx.world.entities.add(id, C.Hostile, {
        partyId: 0,
        role: 'restless',
        behaviorState: 'attack',
        stealthed: false,
        spotted: true,
        breakingDoorId: 0,
        breakingSince: 0,
      });

      // 30% chance of rusted weapon
      if (rng.chance(300)) {
        const itemsTable = ctx.registry.table<{ id: string }>('items');
        const materialsTable = ctx.registry.table<{ id: string }>('materials');
        const swordIdx = itemsTable.index('short_sword');
        const ironIdx = materialsTable.index('iron');
        if (swordIdx >= 0 && ironIdx >= 0) {
          const weaponId = ctx.world.services.spawn.item(swordIdx, ironIdx, tile, 1, 0);
          if (weaponId !== 0) {
            ctx.world.entities.add(id, C.Equipment, {
              weapon: weaponId,
              shield: 0,
              armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
              clothing: { body: 0, legs: 0, feet: 0, over: 0 },
              quiver: 0,
            });
            ctx.world.services.items?.attachToCarrier(weaponId, id);
          }
        }
      }

      // Target nearest fortress creature
      let nearestTarget = 0;
      let minDist = Infinity;
      for (const d of ctx.world.entities.with(C.Brain, C.Position)) {
        const p = ctx.world.entities.get(d, C.Position);
        if (p) {
          const dist = Math.max(
            Math.abs(p.x - map.xOf(tile)),
            Math.abs(p.y - map.yOf(tile)),
            Math.abs(p.z - map.zOf(tile)),
          );
          if (dist < minDist) {
            minDist = dist;
            nearestTarget = d;
          }
        }
      }
      if (nearestTarget !== 0) {
        ctx.world.services.combat?.setTarget(id, nearestTarget);
      }
    }
  }

  ctx.emit({ type: 'RestlessRose', count });
}

export function collapseRestlessDead(ctx: TickContext): void {
  const toDestroy: EntityId[] = [];
  const spTable = ctx.registry.table<{ id: string }>('creatures');

  for (const id of ctx.world.entities.with(C.Creature)) {
    const c = ctx.world.entities.get(id, C.Creature);
    if (!c) continue;
    const spRow = spTable.byIndex(c.species);
    const H = ctx.world.entities.get(id, C.Hostile);
    if (spRow?.id === 'restless_dead' || H?.role === 'restless') {
      toDestroy.push(id);
    }
  }

  const itemsTable = ctx.registry.table<{ id: string }>('items');
  const materialsTable = ctx.registry.table<{ id: string }>('materials');
  const boneIdx = itemsTable.index('bone_pile');
  const matIdx = materialsTable.index('bone');

  for (const id of toDestroy) {
    // 18 § Restless dead: it returns to rest by 17's death, with every field a death carries; its
    // bones are its remains, so 13 makes no corpse. One already slain this tick dies of its blow.
    if (!killCreature(ctx, id, 'dawn', 0, { noCorpse: true })) continue;
    const pos = ctx.world.entities.get(id, C.Position);
    const tile = pos ? ctx.world.map.index(pos.x, pos.y, pos.z) : 0;
    if (tile >= 0 && boneIdx >= 0 && matIdx >= 0) {
      ctx.world.services.spawn.item(boneIdx, matIdx, tile, 1, 0);
    }
    // 18 § Party composition: what it wears and carries drops on its tile, as at any other death.
    const items = ctx.world.services.items;
    if (items !== null && items !== undefined && pos !== undefined) {
      const equip = ctx.world.entities.get(id, C.Equipment);
      const worn = equip === undefined ? [] :
        [equip.weapon, equip.shield, equip.quiver, ...Object.values(equip.armor), ...Object.values(equip.clothing)];
      const carried = ctx.readers.has('13') ? ctx.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id) : [];
      for (const itemId of new Set([...worn, ...carried])) if (itemId !== 0) items.dropAt(itemId, tile);
    }
    ctx.world.entities.destroy(id);
  }
}

/**
 * Finds the nearest walkable tile in the cavern band to return to.
 */
function findNearestWalkableTileInBand(
  myTile: TileIndex,
  band: readonly [number, number],
  ctx: TickContext,
): TileIndex {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const myX = map.xOf(myTile);
  const myY = map.yOf(myTile);

  let bestTile = -1;
  let bestDist = Infinity;

  for (let z = band[0]; z <= band[1]; z++) {
    for (let dy = -15; dy <= 15; dy++) {
      for (let dx = -15; dx <= 15; dx++) {
        const x = myX + dx;
        const y = myY + dy;
        if (!map.inBounds(x, y, z)) continue;
        const i = map.index(x, y, z);
        if (map.kindAt(i) === TileKind.Floor && map.fluidLevelAt(i) === 0 && !vaultFloor(map, i)) {
          if (!pathing || pathing.passable(i, 'walker')) {
            const dist = Math.abs(dx) + Math.abs(dy);
            if (dist < bestDist) {
              bestDist = dist;
              bestTile = i;
            }
          }
        }
      }
    }
  }

  return bestTile;
}

/**
 * Picks a random walkable tile on the monster's level (in its cavern band) within ten tiles, of its own
 * walkable region: one it can walk to (T-1259: a cavern broken into pockets made most picks unreachable).
 * Not the tile it stands on; -1 when there is none (a pocket of one tile).
 */
function pickRandomCavernTileInBand(
  myTile: TileIndex,
  band: readonly [number, number],
  ctx: TickContext,
  rng: RngStream,
): TileIndex {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const myX = map.xOf(myTile);
  const myY = map.yOf(myTile);
  const myZ = Math.max(band[0], Math.min(band[1], map.zOf(myTile)));
  const label = pathing?.labelOf(myTile, 'walker') ?? 0;

  const candidates: TileIndex[] = [];

  for (let dy = -10; dy <= 10; dy++) {
    for (let dx = -10; dx <= 10; dx++) {
      const x = myX + dx;
      const y = myY + dy;
      if (!map.inBounds(x, y, myZ)) continue;
      const i = map.index(x, y, myZ);
      if (map.kindAt(i) === TileKind.Floor && map.fluidLevelAt(i) === 0 && !vaultFloor(map, i)) {
        if (i !== myTile && (!pathing || (label !== 0 ? pathing.labelOf(i, 'walker') === label : pathing.passable(i, 'walker')))) {
          candidates.push(i);
        }
      }
    }
  }

  if (candidates.length === 0) return -1;
  return candidates[rng.int(0, candidates.length - 1)] ?? candidates[0] ?? -1;
}

/**
 * Steps cavern monsters: seeking fortress creatures, wandering in band, or returning to band.
 */
export function stepCavernMonsters(
  ctx: TickContext,
  rng: RngStream,
  monsterInfo: Map<EntityId, CavernMonsterInfo>,
): void {
  const map = ctx.world.map;
  const entities = ctx.world.entities;
  const spTable = ctx.registry.table<{
    id: string;
    temper?: string;
    breaksDoors?: boolean;
    flags?: { breaksDoors?: boolean };
  }>('creatures');

  checkProximityWake(ctx, monsterInfo);
  // Monster movement cannot move fortress targets: share their stable positions for this pass.
  const fortress = new Map<number, { id: EntityId; pos: { x: number; y: number; z: number } }[]>();
  for (const id of entities.with(C.Position, C.Creature)) {
    if (entities.get(id, C.Creature)?.faction !== 'fortress') continue;
    const pos = entities.get(id, C.Position);
    if (pos === undefined) continue;
    const label = ctx.readers.pathing.labelOf(map.index(pos.x, pos.y, pos.z), 'walker');
    if (label === 0) continue;
    let targets = fortress.get(label);
    if (targets === undefined) { targets = []; fortress.set(label, targets); }
    targets.push({ id, pos });
  }

  for (const [m, info] of monsterInfo) {
    if (!entities.alive(m)) continue;
    const H = entities.get(m, C.Hostile);
    if (!H || H.behaviorState === 'asleep') continue;

    const pos = entities.get(m, C.Position);
    if (!pos) continue;
    const myTile = map.index(pos.x, pos.y, pos.z);
    const band = CAVERN_BANDS[info.tier] ?? [pos.z, pos.z];

    const creature = entities.get(m, C.Creature);
    const spRow = creature ? spTable.byIndex(creature.species) : undefined;
    const breaksDoors = spRow?.flags?.breaksDoors === true || spRow?.breaksDoors === true;

    // 1. Check current combat target
    const currentTarget = ctx.world.services.combat?.targetOf(m) ?? 0;
    if (currentTarget !== 0 && entities.alive(currentTarget)) {
      info.noTargetTicks = 0;
      H.behaviorState = 'attack';
      if (breaksDoors) {
        const lockedDoor = findAdjacentLockedDoor(myTile, ctx);
        if (lockedDoor !== 0) {
          H.breakingDoorId = lockedDoor;
          ctx.emit({ type: 'DoorBreakAttempt', id: m, doorId: lockedDoor });
        } else {
          H.breakingDoorId = 0;
        }
      }
      continue;
    }

    // 2. No target
    info.noTargetTicks += 1;

    // A king's tomb's guardian keeps to its tomb.
    if (info.tier === 0) {
      stepGuardian(ctx, m, info, H, pos, fortress);
      continue;
    }

    // 3. Aggressive seek check:
    // Fortress creatures within CAVE_SEEK_RADIUS (30) of any cavern tile
    if (spRow?.temper === 'aggressive') {
      let bestTarget = 0;
      let bestDist = Infinity;
      const label = ctx.readers.pathing.labelOf(myTile, 'walker');

      for (const { id: c, pos: cPos } of fortress.get(label) ?? []) {

        // Distance to cavern band: z distance if outside band, 0 if inside band
        const zDist =
          cPos.z < band[0] ? band[0] - cPos.z : cPos.z > band[1] ? cPos.z - band[1] : 0;
        if (zDist <= CAVE_SEEK_RADIUS) {
          // Check reachability
          if (
            ctx.world.services.movement &&
            label !== 0
          ) {
            const dist = Math.max(
              Math.abs(cPos.x - pos.x),
              Math.abs(cPos.y - pos.y),
              Math.abs(cPos.z - pos.z),
            );
            if (dist < bestDist) {
              bestDist = dist;
              bestTarget = c;
            }
          }
        }
      }

      if (bestTarget !== 0) {
        info.noTargetTicks = 0;
        const to = entities.get(bestTarget, C.Position);
        const near = to !== undefined && Math.max(Math.abs(to.x - pos.x), Math.abs(to.y - pos.y)) <= PERCEPTION_RADIUS && Math.abs(to.z - pos.z) <= 2;
        if (near || to === undefined) {
          ctx.world.services.combat?.setTarget(m, bestTarget);
        } else {
          // 16 keeps no target out of perception: until it is in reach of one, the monster walks.
          const movement = ctx.world.services.movement;
          if (H.behaviorState !== 'seek') movement?.stopWalking(m);
          const walking = movement?.walkTarget(m) ?? -1;
          movement?.walkTo(m, walking >= 0 ? walking : map.index(to.x, to.y, to.z), 'wander', ctx);
        }
        H.behaviorState = 'seek';
        continue;
      }
    }

    // 4. Outside cavern band and no target for CAVE_RETURN_TICKS -> return!
    const isInsideBand = pos.z >= band[0] && pos.z <= band[1];
    if (!isInsideBand && info.noTargetTicks >= CAVE_RETURN_TICKS) {
      H.behaviorState = 'return';
      const returnTile = findNearestWalkableTileInBand(myTile, band, ctx);
      if (returnTile >= 0) {
        ctx.world.services.movement?.walkTo(m, returnTile, 'wander', ctx);
      }
      continue;
    }

    // 5. Inside cavern band -> wander
    // "monsters wander their cavern", within the walkable region they stand on
    // "monsters do not leave the band without a target"
    H.behaviorState = 'wander';
    if (isInsideBand) {
      const movement = ctx.world.services.movement;
      const walkTarget = movement?.walkTarget(m) ?? -1;
      const targetZ = walkTarget >= 0 ? map.zOf(walkTarget) : -1;
      if (walkTarget < 0 || targetZ < band[0] || targetZ > band[1]) {
        const wanderTile = pickRandomCavernTileInBand(myTile, band, ctx, rng);
        if (wanderTile >= 0) {
          movement?.walkTo(m, wanderTile, 'wander', ctx);
        }
      } else {
        // T-1259: the walk goes on each tick (`walkTo` follows the path); it was begun and never
        // called again, so it stayed pending and the monster stood still for ever. Once it arrives
        // or cannot, the walk is gone and the next tick picks another tile.
        movement?.walkTo(m, walkTarget, 'wander', ctx);
      }
    }
  }
}
