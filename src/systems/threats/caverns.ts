/**
 * Cavern monsters and webs.
 * `02-systems/18-threats-monsters-and-raids.md` § Cavern monsters,
 * `03-content/creatures.md` cavern monster rows.
 */

import { isBodiless } from '@core/species-flags';
import { C, type Hostile } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TickContext, WorldLike } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { PERCEPTION_RADIUS } from '@systems/combat/constants';
import { CAVERN_BANDS, CAVERN_GROUND_BELOW, cavernAt, cavernOver } from '@systems/terrain/api';
import { cavernGround, cavernLedges, onCavernGround } from '@systems/terrain/cavern-way';
import { BLAST_WAKE_RADIUS } from '@systems/terrain/constants';
import type { TerrainReader } from '@systems/terrain/reader';
import type { PathingReader } from '@core/readers';
import type { BuildingsReader } from '@systems/buildings/reader';
import {
  CAVE_BALK_TICKS,
  CAVE_WAY_TICKS,
  CAVE_HEARS_LEVELS,
  CAVE_ENOUGH_DAYS,
  CAVE_FAR_SHORE,
  CAVE_FILL,
  CAVE_HOME_LEAST,
  CAVE_RETURN_TICKS,
  CAVE_SEEK_RADIUS,
  CAVE_SLEEP_HOURS,
  MONSTER_WAKE_RADIUS,
  VAULT_GUARDIAN_REACH,
  WEB_TICKS,
} from './constants';
import { SPAWN_MIN_DISTANCE } from '@systems/animals/constants';
import { findAdjacentLockedDoor } from './ai';
import { stepKeeper } from './barrow-keeper';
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
 * 18 § Cavern monsters: a respawn tile is at least `SPAWN_MIN_DISTANCE` (08) from every dwarf, in
 * Chebyshev distance with levels counted (T-1416).
 */
export function farFromDwarves(map: Map3D, tile: TileIndex, dwarfTiles: readonly TileIndex[]): boolean {
  return dwarfTiles.every((dt) => tilesApart(map, tile, dt) >= SPAWN_MIN_DISTANCE);
}

/** The Chebyshev distance of two tiles, levels counted. */
function tilesApart(map: Map3D, a: TileIndex, b: TileIndex): number {
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)), Math.abs(map.zOf(a) - map.zOf(b)));
}

/** Whether a tile belongs to cavern `tier`: in its band, or its ground under the band (03 § Discovery). */
function inCavern(map: Map3D, tile: TileIndex, tier: number): boolean {
  return cavernOver(map, tile) === tier;
}

/**
 * 18 § Cavern monsters: where a cavern's creatures are laid as the map is made. All but the spider lie on its ground (T-1762), of a region
 * a dwarf's stair would come down to; the spider, and every one in a cavern without ground, on the shelves of its band.
 */
export function layingTiles(map: Map3D, pathing: PathingReader | undefined, tier: number, species: string): TileIndex[] {
  if (species !== SPIDER && pathing !== undefined && typeof map.kindAt === 'function') {
    const out = groundTiles(map, pathing, tier);
    if (out.length > 0) return out;
  }
  return getWalkableCavernTiles(map, pathing, tier);
}

/**
 * 18 § Cavern monsters, by a way that stands open (T-1821): where a cavern's creatures are laid once the fortress is there.
 * As {@link layingTiles}, but for the ledges: those of the cavern's own ({@link cavernLedges}), and no floor that the
 * fortress dug at that depth. Where the hall walks the cavern's ground and none of its ledges, a spider may also come down
 * to that ground. So a hall whose every opening is shut has no such tile.
 */
export function comingTiles(map: Map3D, pathing: PathingReader, tier: number, species: string, hall: number): TileIndex[] {
  if (species !== SPIDER) {
    const ground = groundTiles(map, pathing, tier);
    return ground.length > 0 ? ground : cavernLedges(map, pathing, tier);
  }
  const ledges = cavernLedges(map, pathing, tier);
  if (hall === 0 || ledges.some((t) => pathing.labelOf(t, 'walker') === hall)) return ledges;
  return [...groundTiles(map, pathing, tier).filter((t) => pathing.labelOf(t, 'walker') === hall), ...ledges];
}

/** The dry tiles of a cavern's ground, of its walks of `CAVERN_GROUND_LEAST` tiles or more. */
function groundTiles(map: Map3D, pathing: PathingReader, tier: number): TileIndex[] {
  const labels = cavernGround(map, pathing, tier);
  const level = map.w * map.h;
  const low = (CAVERN_BANDS[tier]?.[0] ?? 0) * level;
  const out: TileIndex[] = [];
  if (labels.size === 0) return out;
  for (let i = Math.max(0, low - CAVERN_GROUND_BELOW * level); i < low; i += 1) {
    if (map.kindAt(i) === TileKind.Floor && map.fluidLevelAt(i) === 0 && !vaultFloor(map, i) && labels.has(pathing.labelOf(i, 'walker')) && onCavernGround(map, i, tier)) out.push(i);
  }
  return out;
}

/** All walkable floor tiles in the band of a cavern: the shelves up its walls, on a map nobody has dug in. */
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
    const rows = spawns.filter((r) => r.tier === tier);
    for (const r of rows) {
      const tiles = layingTiles(world.map, pathing, tier, r.species);
      if (tiles.length === 0) continue;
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

/** How a cavern monster comes to be told: by its cavern's breach, by a way that was made to it (at a tile, when it is known), by waking, or by coming to the cavern. */
type Heard = 'breach' | 'way' | 'woke' | 'came';

/**
 * 18 § Cavern monsters: emits a cavern monster's `MonsterSpawned`. One that cannot walk to the fortress
 * now makes no line by it (24 drops it), so it is `unheralded` until it can ({@link heraldReached}).
 */
function herald(world: WorldLike, id: EntityId, tier: number, H: { unheralded?: boolean }, reach: ReachFn, how: Heard, tile: TileIndex = -1): void {
  world.emit({ type: 'MonsterSpawned', id, cavern: tier, how, ...(tile < 0 ? {} : { tile }) });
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
  H: { behaviorState: string; unheralded?: boolean; wakesAt?: Tick },
  breached: BreachedFn,
  reach: ReachFn,
): void {
  H.behaviorState = 'wander';
  delete H.wakesAt;
  if (info.tier <= 0) return;
  if (breached(info.tier)) herald(world, id, info.tier, H, reach, 'woke');
  else H.unheralded = true;
}

/**
 * 18 § Cavern monsters, the far shore (T-1762): a sleeper of the breached cavern within `CAVE_FAR_SHORE` tiles of the
 * breach is laid farther off, a pack together, so that nothing walks in with the first dwarf. In a cavern with no room so
 * far off, `SPAWN_MIN_DISTANCE` does. One on a shelf or in a pocket, and a creature of the spawn list, keep their beds.
 */
export function clearTheBreach(ctx: TickContext, rng: RngStream, tier: number, breach: TileIndex, monsterInfo: Map<EntityId, CavernMonsterInfo>): void {
  // A breach told without its cavern or its tile names no shore.
  if (CAVERN_BANDS[tier] === undefined || !(breach >= 0)) return;
  const { map, entities, services } = ctx.world;
  const ground = cavernGround(map, ctx.readers.pathing, tier);
  const off = (t: TileIndex): number => tilesApart(map, t, breach);
  const shores = new Map<string, TileIndex[]>();
  const shoreOf = (species: string): TileIndex[] => {
    let far = shores.get(species);
    if (far === undefined) {
      const tiles = comingTiles(map, ctx.readers.pathing, tier, species, hallWalk(ctx));
      far = tiles.filter((t) => off(t) >= CAVE_FAR_SHORE);
      if (far.length === 0) far = tiles.filter((t) => off(t) >= SPAWN_MIN_DISTANCE);
      shores.set(species, far);
    }
    return far;
  };
  let bed: TileIndex[] = [];
  let last = -1;
  for (const [id, info] of monsterInfo) {
    const H = entities.get(id, C.Hostile);
    if (info.tier !== tier || H?.behaviorState !== 'asleep' || H.wakesNear === true || off(info.lairTile) >= CAVE_FAR_SHORE
      || !ground.has(ctx.readers.pathing.labelOf(info.lairTile, 'walker'))) continue;
    const far = shoreOf(info.species);
    if (far.length === 0) continue;
    // One pack's members lie side by side: they keep together.
    if (bed.length === 0 || last < 0 || tilesApart(map, last, info.lairTile) > 2) {
      const centre = far[rng.int(0, far.length - 1)] as TileIndex;
      const good = new Set(far);
      bed = [centre, ...map.neighbors8(centre).filter((t) => good.has(t))];
    }
    last = info.lairTile;
    const to = bed.shift() as TileIndex;
    services.movement?.teleport(id, to);
    info.lairTile = to;
  }
}

/** A creature of a cavern laid at a tile; a spider's webs round it. Returns its id, or 0. */
function layMonster(ctx: TickContext, tier: number, species: string, tile: TileIndex, how: Pick<Hostile, 'behaviorState'> & Partial<Hostile>, monsterInfo: Map<EntityId, CavernMonsterInfo>, webs?: Map<TileIndex, EntityId>): EntityId {
  const { world } = ctx;
  const table = ctx.registry.table<{ id: string; flags?: { stealth?: boolean } }>('creatures');
  const row = table.index(species);
  const id = world.services.spawn.creature(row, tile, 'hostile:cavern');
  if (id === 0) return 0;
  world.entities.add(id, C.Hostile, { partyId: 0, role: 'cavern_monster', stealthed: table.byIndex(row)?.flags?.stealth === true, spotted: false, breakingDoorId: 0, breakingSince: 0, ...how });
  monsterInfo.set(id, { tier, species, lairTile: tile, noTargetTicks: 0 });
  if (species === SPIDER && webs !== undefined) {
    for (const n of world.map.neighbors8(tile)) {
      if (world.map.kindAt(n) !== TileKind.Floor || world.map.fluidLevelAt(n) !== 0) continue;
      hang(world.map, n, id, webs);
    }
  }
  return id;
}

/** The hall as a walk (03 § Discovery), 0 with no terrain to ask. It keeps no answer, so a screen that asked before does not matter. */
function hallWalk(ctx: TickContext): number {
  return ctx.readers.has('03') ? ctx.readers.of<TerrainReader>('03').hallWalk() : 0;
}

/** The kinds of a cavern that walk its ground and come again: all but the spider, who keeps her shelf, and the wyrm. */
function walkers(ctx: TickContext, tier: number): CavernSpawnRow[] {
  return ctx.registry.derived<readonly CavernSpawnRow[]>('cavernSpawns').filter((r) => r.tier === tier && r.species !== SPIDER && r.respawnPermille > 0);
}

/** The living monsters of a kind in a cavern, not in a cage, each with the walk it stands on. */
function kindOf(ctx: TickContext, tier: number, species: string, monsterInfo: Map<EntityId, CavernMonsterInfo>): { id: EntityId; walk: number }[] {
  const { map, entities } = ctx.world;
  const out: { id: EntityId; walk: number }[] = [];
  for (const [id, info] of monsterInfo) {
    if (info.tier !== tier || info.species !== species || !entities.alive(id) || isCaged(ctx.world, id)) continue;
    const at = entities.get(id, C.Position);
    out.push({ id, walk: at === undefined ? 0 : ctx.readers.pathing.labelOf(map.index(at.x, at.y, at.z), 'walker') });
  }
  return out;
}

/**
 * 18 § Cavern monsters, the hall's own piece (T-1782). Lakes and rock cut a cavern into pieces, and what lies in another
 * than the hall's can never come. So of each kind that walks, one lies in the piece the hall came down to, asleep at its
 * far end; it wakes `CAVE_SLEEP_HOURS` after the way is open, or when a dwarf comes near. The others keep their shores.
 *
 * `breach`: the cavern has just been seen, so one of those there is laid over; with the way not open yet, in the piece
 * nearest under the breach. Else a new one comes, since all there are have been seen. A piece under `CAVE_HOME_LEAST`
 * tiles, or none of whose tiles lies out of a sleeper's hearing, gets none.
 */
export function settleHallPiece(ctx: TickContext, rng: RngStream, tier: number, way: TileIndex, open: boolean, breach: boolean, monsterInfo: Map<EntityId, CavernMonsterInfo>): void {
  if (CAVERN_BANDS[tier] === undefined || !(way >= 0)) return;
  const { map, entities, services } = ctx.world;
  const { pathing } = ctx.readers;
  const ground = cavernGround(map, pathing, tier);
  const home = (label: number): boolean => (ground.get(label) ?? 0) >= CAVE_HOME_LEAST;
  const hall = hallWalk(ctx);
  const sleep = (): Tick => ctx.tick + rng.int(...CAVE_SLEEP_HOURS) * TICKS_PER_HOUR;
  // Whatever sleeps there already sleeps on as they do, each to its own hour, and so does one that waited for the way.
  if (open && home(hall)) for (const [id, info] of monsterInfo) {
    const H = entities.get(id, C.Hostile);
    const at = entities.get(id, C.Position);
    if (info.tier !== tier || H?.behaviorState !== 'asleep' || at === undefined || (H.wakesAt ?? 0) !== 0 || (H.wakesNear === true && H.wakesAt === undefined)
      || pathing.labelOf(map.index(at.x, at.y, at.z), 'walker') !== hall) continue;
    Object.assign(H, { wakesNear: true, wakesAt: sleep() });
    delete H.unheralded;
  }
  for (const { species } of walkers(ctx, tier)) {
    const tiles = comingTiles(map, pathing, tier, species, hall);
    const piece = open ? hall : nearestPiece(map, pathing, tiles.filter((t) => home(pathing.labelOf(t, 'walker'))), way);
    if (!home(piece)) continue;
    const wakesAt = open ? sleep() : 0;
    const kind = kindOf(ctx, tier, species, monsterInfo);
    if (kind.some((m) => m.walk === piece)) continue;
    const far = farEnd(map, tiles.filter((t) => pathing.labelOf(t, 'walker') === piece), way);
    if (far.length === 0) continue;
    const bed = far[rng.int(0, far.length - 1)] as TileIndex;
    // A creature of the spawn list keeps its place.
    const over = breach ? kind.find(({ id }) => entities.get(id, C.Hostile)?.wakesNear !== true)?.id : undefined;
    if (over === undefined) { layMonster(ctx, tier, species, bed, { behaviorState: 'asleep', wakesNear: true, wakesAt }, monsterInfo); continue; }
    services.movement?.teleport(over, bed);
    (monsterInfo.get(over) as CavernMonsterInfo).lairTile = bed;
    const H = entities.get(over, C.Hostile) as Hostile;
    Object.assign(H, { behaviorState: 'asleep', wakesNear: true, wakesAt });
    delete H.unheralded;
  }
}

/** The far end of a piece of ground, seen from the way in: the far shore, else what lies `SPAWN_MIN_DISTANCE` off, else its farthest tiles out of a sleeper's hearing. */
function farEnd(map: Map3D, tiles: readonly TileIndex[], way: TileIndex): TileIndex[] {
  const off = tiles.map((t) => tilesApart(map, t, way));
  const most = off.reduce((a, b) => Math.max(a, b), 0);
  const from = most >= CAVE_FAR_SHORE ? CAVE_FAR_SHORE : most >= SPAWN_MIN_DISTANCE ? SPAWN_MIN_DISTANCE : Math.max(MONSTER_WAKE_RADIUS + 1, most - 2);
  return tiles.filter((_, k) => (off[k] as number) >= from);
}

/** The walk of the tile nearest to a place, the lowest of equals; 0 with none. */
function nearestPiece(map: Map3D, pathing: PathingReader, tiles: readonly TileIndex[], to: TileIndex): number {
  let best = 0;
  let least = Infinity;
  for (const t of tiles) {
    const d = tilesApart(map, t, to);
    if (d < least) { least = d; best = pathing.labelOf(t, 'walker'); }
  }
  return best;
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
      if (H && H.behaviorState === 'asleep' && H.wakesAt === undefined) {
        H.behaviorState = 'wander';
        herald(world, id, tier, H, reach, 'breach');
      } else if (H && H.unheralded === true && reach(id)) {
        herald(world, id, tier, H, reach, 'breach');
      }
    }
  }
}

/**
 * 18 § Cavern monsters, on `TilesChanged`: each `unheralded` cavern monster that can now walk to the
 * fortress (a dug tile joined its sealed pocket to the halls) has its `MonsterSpawned`, once, ascending id, with the
 * tile of those changed that lets it in.
 */
export function heraldReached(ctx: TickContext, monsterInfo: Map<EntityId, CavernMonsterInfo>, changed: readonly TileIndex[] = []): void {
  const entities = ctx.world.entities;
  const waiting: [EntityId, number][] = [];
  for (const [id, info] of monsterInfo) {
    if (info.tier > 0 && entities.alive(id) && entities.get(id, C.Hostile)?.unheralded === true) waiting.push([id, info.tier]);
  }
  if (waiting.length === 0) return;
  const reach = reachOf(ctx);
  for (const [id, tier] of waiting.sort((a, b) => a[0] - b[0])) {
    const H = entities.get(id, C.Hostile);
    if (H === undefined || !reach(id)) continue;
    takesItsTime(monsterInfo.get(id));
    herald(ctx.world, id, tier, H, reach, 'way', letsIn(ctx, id, changed));
  }
}

/** One that the hall is told of as able to come goes for nobody out of its sight for `CAVE_WAY_TICKS`: the time to shut a door on it. */
function takesItsTime(info: CavernMonsterInfo | undefined): void {
  if (info !== undefined) info.noTargetTicks = -CAVE_WAY_TICKS;
}

/** The tile of `changed` by which a monster's walk and the hall are one, the nearest to it: without them it could not come. -1 when it can all the same, or there is none. */
function letsIn(ctx: TickContext, id: EntityId, changed: readonly TileIndex[]): TileIndex {
  const { map, entities } = ctx.world;
  const { pathing } = ctx.readers;
  const at = entities.get(id, C.Position);
  if (at === undefined || changed.length === 0) return -1;
  const from = map.index(at.x, at.y, at.z);
  const label = pathing.labelOf(from, 'walker');
  const gone = new Set(changed);
  const on = (t: TileIndex): boolean => pathing.labelOf(t, 'walker') === label;
  const hall = new Set<TileIndex>();
  for (const d of entities.with(C.Brain, C.Position)) {
    const p = entities.get(d, C.Position);
    if (p !== undefined && entities.get(d, C.Creature)?.faction === 'fortress' && on(map.index(p.x, p.y, p.z))) hall.add(map.index(p.x, p.y, p.z));
  }
  const steps = pathing.searchEdges('walker');
  const met = new Set<TileIndex>([from]);
  for (const t of met) {
    if (hall.has(t)) return -1;
    steps(t, (to) => { if (!gone.has(to)) met.add(to); });
  }
  let best = -1;
  for (const t of gone) if (on(t) && (best < 0 || tilesApart(map, t, from) < tilesApart(map, best, from))) best = t;
  return best;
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
    // One in the hall's own piece has slept its time.
    if (H.wakesAt !== undefined && H.wakesAt > 0 && ctx.tick >= H.wakesAt) {
      breached ??= breachedOf(ctx);
      takesItsTime(info);
      wakeMonster(ctx.world, id, info, H, breached, reachOf(ctx));
      continue;
    }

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
      // One with an hour of its own hears who walks its ground, and not the hall above it.
      if (dist <= MONSTER_WAKE_RADIUS && (H.wakesAt === undefined || Math.abs(dPos.z - mPos.z) <= CAVE_HEARS_LEVELS)) {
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
  const { map, entities } = ctx.world;
  const { pathing } = ctx.readers;
  const dwarfTiles: TileIndex[] = [];
  for (const d of entities.with(C.Brain, C.Position)) {
    const p = entities.get(d, C.Position);
    if (p) dwarfTiles.push(map.index(p.x, p.y, p.z));
  }
  for (let tier = 1; tier <= 3; tier++) {
    if (!terrain.cavernBreached(tier)) continue;
    const hall = hallWalk(ctx);
    const homely = hall !== 0 && (cavernGround(map, pathing, tier).get(hall) ?? 0) >= CAVE_HOME_LEAST;
    for (const r of ctx.registry.derived<readonly CavernSpawnRow[]>('cavernSpawns').filter((row) => row.tier === tier && row.respawnPermille > 0)) {
      // The cap counts those who can walk to the hall, and as many again may live where they cannot.
      const cap = cavernCap(r.cap, traits);
      const kind = kindOf(ctx, tier, r.species, monsterInfo);
      const near = kind.filter((m) => m.walk !== 0 && m.walk === hall).length;
      const room = (own: boolean): boolean => (own ? near : kind.length - near) < cap;
      if (!room(true) && !room(false)) continue;
      if (!rng.chance(r.respawnPermille)) continue;
      // While none of its kind lives in the hall's piece, the next one comes there; else to any shore with room.
      const own = homely && near === 0 && r.species !== SPIDER;
      const tiles = comingTiles(map, pathing, tier, r.species, hall).filter((t) => {
        const here = pathing.labelOf(t, 'walker') === hall;
        return own ? here : room(here);
      });
      const candidates = tiles.filter((t) => farFromDwarves(map, t, dwarfTiles));
      // A spider on the hall's own walk comes far from everybody or not that day: the ledge the hall has a door to may be a small one.
      const spawnTiles = candidates.length > 0 ? candidates : r.species === SPIDER ? tiles.filter((t) => pathing.labelOf(t, 'walker') !== hall) : tiles;
      if (spawnTiles.length === 0) continue;
      const id = layMonster(ctx, tier, r.species, spawnTiles[rng.int(0, spawnTiles.length - 1)] as TileIndex, { behaviorState: 'wander' }, monsterInfo, webs);
      const H = entities.get(id, C.Hostile);
      takesItsTime(monsterInfo.get(id));
      if (H !== undefined) herald(ctx.world, id, tier, H, reachOf(ctx), 'came');
    }
  }
}

/**
 * A giant cave spider spins web on the 8 tiles around its lair each day, wherever it is itself: one that comes up into
 * the hall leaves none there, where every step into one costs the whole hall `WEB_TICKS`.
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
    spinAround(ctx, id, info.lairTile, webs);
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

export const SPIDER = 'giant_cave_spider';

/** Held in a cage (an item or a building): out of the cavern's count, its respawn and its lair. */
export function isCaged(world: WorldLike, id: EntityId): boolean {
  return (world.entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0;
}

/** A web hangs on a tile. One gathered there before is not in a save, so it leaves its place in the list here too. */
function hang(map: Map3D, tile: TileIndex, owner: EntityId, webs: Map<TileIndex, EntityId>): void {
  if (!map.hasFlag(tile, TileFlag.Web)) webs.delete(tile);
  map.setFlag(tile, TileFlag.Web, true);
  webs.set(tile, owner);
}

/** Web the dry floors among the 8 tiles around `center`, owned by `owner`. */
function spinAround(ctx: TickContext, owner: EntityId, center: TileIndex, webs: Map<TileIndex, EntityId>): void {
  const webbed: TileIndex[] = [];
  for (const n of ctx.world.map.neighbors8(center)) {
    if (ctx.world.map.kindAt(n) === TileKind.Floor && ctx.world.map.fluidLevelAt(n) === 0) {
      hang(ctx.world.map, n, owner, webs);
      webbed.push(n);
    }
  }
  if (webbed.length > 0) ctx.emit({ type: 'WebSpun', tiles: webbed });
}

/**
 * Web entangles creatures that step on it for WEB_TICKS. Returns the dwarves of the hall it holds now, each with its tile.
 */
export function handleWebEntangle(
  ctx: TickContext,
  moves: readonly [EntityId, TileIndex, TileIndex][],
): [EntityId, TileIndex][] {
  const held: [EntityId, TileIndex][] = [];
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
            if (creature.faction === 'fortress' && ctx.world.entities.has(id, C.Labors)) held.push([id, to]);
          }
        }
      }
    }
  }
  return held;
}

/** Whether a monster may walk to a tile on its own walk: the same walker label, or with no label to go by any passable one. */
function onWalk(ctx: TickContext, tile: TileIndex, label: number): boolean {
  const { map } = ctx.world;
  if (map.kindAt(tile) !== TileKind.Floor || map.fluidLevelAt(tile) !== 0 || vaultFloor(map, tile)) return false;
  const pathing = ctx.readers.pathing;
  return !pathing || (label !== 0 ? pathing.labelOf(tile, 'walker') === label : pathing.passable(tile, 'walker'));
}

/** The nearest tile of its cavern that a monster outside it can walk to, within 15 tiles; else its lair; -1 when neither. */
function wayHome(myTile: TileIndex, info: CavernMonsterInfo, ctx: TickContext): TileIndex {
  const map = ctx.world.map;
  const [low, high] = CAVERN_BANDS[info.tier] as readonly [number, number];
  const label = ctx.readers.pathing?.labelOf(myTile, 'walker') ?? 0;
  const myX = map.xOf(myTile);
  const myY = map.yOf(myTile);
  let bestTile = -1;
  let bestDist = Infinity;
  for (let z = Math.max(0, low - CAVERN_GROUND_BELOW); z <= high; z++) {
    for (let dy = -15; dy <= 15; dy++) {
      for (let dx = -15; dx <= 15; dx++) {
        const dist = Math.abs(dx) + Math.abs(dy);
        if (dist >= bestDist || !map.inBounds(myX + dx, myY + dy, z)) continue;
        const i = map.index(myX + dx, myY + dy, z);
        if (!onWalk(ctx, i, label) || !inCavern(map, i, info.tier)) continue;
        bestDist = dist;
        bestTile = i;
      }
    }
  }
  return bestTile < 0 && onWalk(ctx, info.lairTile, label) ? info.lairTile : bestTile;
}

/**
 * Picks a random tile of its cavern on the monster's level within ten tiles, of its own walkable region: one it can walk
 * to (T-1259: a cavern broken into pockets made most picks unreachable). Not the tile it stands on; -1 when there is
 * none (a pocket of one tile).
 */
function pickRandomCavernTile(myTile: TileIndex, tier: number, ctx: TickContext, rng: RngStream): TileIndex {
  const map = ctx.world.map;
  const myX = map.xOf(myTile);
  const myY = map.yOf(myTile);
  const myZ = map.zOf(myTile);
  const label = ctx.readers.pathing?.labelOf(myTile, 'walker') ?? 0;
  const candidates: TileIndex[] = [];
  for (let dy = -10; dy <= 10; dy++) {
    for (let dx = -10; dx <= 10; dx++) {
      if ((dx === 0 && dy === 0) || !map.inBounds(myX + dx, myY + dy, myZ)) continue;
      const i = map.index(myX + dx, myY + dy, myZ);
      if (onWalk(ctx, i, label) && inCavern(map, i, tier)) candidates.push(i);
    }
  }
  if (candidates.length === 0) return -1;
  return candidates[rng.int(0, candidates.length - 1)] ?? candidates[0] ?? -1;
}

/**
 * 18 § Cavern monsters, it has its fill (T-1782): a blow of a cavern's creature has wounded a dwarf. When that is the last of
 * `CAVE_FILL` by the region's peril it lets go, goes home, and for `CAVE_ENOUGH_DAYS` goes for nobody who does not go for it.
 * Soldiers on duty are none of them, but in a region of peril 0, where the first blood of anybody is enough, as it is for a
 * wild animal of the surface (08 § Wild behavior, *Loses its nerve*). The wyrm is never filled.
 */
export function cavernDrewBlood(ctx: TickContext, id: EntityId, victim: EntityId, peril: number, monsterInfo: Map<EntityId, CavernMonsterInfo>): void {
  const { entities, services } = ctx.world;
  const info = monsterInfo.get(id);
  const H = entities.get(id, C.Hostile);
  if (info === undefined || H === undefined || info.tier === 0 || info.species === 'magma_wyrm' || !entities.has(victim, C.Brain)) return;
  if (peril > 0 && entities.get(victim, C.Soldier)?.onDuty === true) return;
  const first = H.hadEnough === undefined;
  if (first && H.bloodied?.includes(victim) !== true) H.bloodied = [...(H.bloodied ?? []), victim];
  if (first && (H.bloodied?.length ?? 0) < (CAVE_FILL[Math.min(peril, CAVE_FILL.length - 1)] as number)) return;
  delete H.bloodied;
  H.hadEnough = ctx.tick;
  services.combat?.setTarget(id, 0);
  services.movement?.stopWalking(id);
  info.noTargetTicks = CAVE_RETURN_TICKS;
  if (first) ctx.emit({ type: 'AnimalLostNerve', id, dwarfId: victim, species: info.species, count: 1, how: peril === 0 ? 'one' : 'fill' });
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
    if (entities.get(id, C.Creature)?.faction !== 'fortress' || isBodiless(entities, id)) continue;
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
    if (!H) continue;
    // The keeper of a barrow has a step of its own.
    if (H.keeper !== undefined) {
      const at = entities.get(m, C.Position);
      if (at !== undefined) stepKeeper(ctx, m, H, info, at, fortress);
      continue;
    }
    if (H.behaviorState === 'asleep') continue;

    const pos = entities.get(m, C.Position);
    if (!pos) continue;
    const myTile = map.index(pos.x, pos.y, pos.z);
    const creature = entities.get(m, C.Creature);
    const spRow = creature ? spTable.byIndex(creature.species) : undefined;
    const breaksDoors = spRow?.flags?.breaksDoors === true || spRow?.breaksDoors === true;

    // One that has had enough goes for nobody but who goes for it.
    if (H.hadEnough !== undefined && ctx.tick - H.hadEnough >= CAVE_ENOUGH_DAYS * TICKS_PER_DAY) delete H.hadEnough;
    const combat = ctx.world.services.combat;
    if (H.hadEnough !== undefined && combat !== null && combat.targetOf(m) !== 0 && combat.targetOf(combat.targetOf(m)) !== m) combat.setTarget(m, 0);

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

    // 3. An aggressive one goes for the nearest fortress creature on its own walk within CAVE_SEEK_RADIUS tiles of it, any
    // level; not again for a while after no way led there (a shut door, a stair for the large).
    if (spRow?.temper === 'aggressive' && info.noTargetTicks > 0 && H.hadEnough === undefined) {
      let bestTarget = 0;
      let bestDist = CAVE_SEEK_RADIUS + 1;
      const label = ctx.readers.pathing.labelOf(myTile, 'walker');
      for (const { id: c, pos: cPos } of label === 0 ? [] : fortress.get(label) ?? []) {
        const dist = Math.max(Math.abs(cPos.x - pos.x), Math.abs(cPos.y - pos.y), Math.abs(cPos.z - pos.z));
        if (dist < bestDist) { bestDist = dist; bestTarget = c; }
      }

      if (bestTarget !== 0) {
        info.noTargetTicks = 0;
        const to = entities.get(bestTarget, C.Position);
        // In sight of it; else the walk goes round, or finds that there is none.
        const near = to !== undefined && Math.max(Math.abs(to.x - pos.x), Math.abs(to.y - pos.y)) <= PERCEPTION_RADIUS && Math.abs(to.z - pos.z) <= 2
          && ctx.world.services.combat?.lineOfSight(myTile, map.index(to.x, to.y, to.z)) !== false;
        if (near || to === undefined) {
          ctx.world.services.combat?.setTarget(m, bestTarget);
        } else {
          // 16 keeps no target out of perception: until it is in reach of one, the monster walks.
          const movement = ctx.world.services.movement;
          if (H.behaviorState !== 'seek') movement?.stopWalking(m);
          const walking = movement?.walkTarget(m) ?? -1;
          if (movement?.walkTo(m, walking >= 0 ? walking : map.index(to.x, to.y, to.z), 'wander', ctx) === 'unreachable') {
            // It lets it be, and out of its cavern it turns home.
            movement.stopWalking(m);
            info.noTargetTicks = -CAVE_BALK_TICKS;
            H.behaviorState = 'return';
            continue;
          }
        }
        H.behaviorState = 'seek';
        continue;
      }
    }

    // 4. Out of its cavern with no target for CAVE_RETURN_TICKS, or after no way led to one: home.
    const movement = ctx.world.services.movement;
    const walkTarget = movement?.walkTarget(m) ?? -1;
    const homeward = walkTarget >= 0 && inCavern(map, walkTarget, info.tier);
    if (!inCavern(map, myTile, info.tier)) {
      if (H.behaviorState !== 'return' && info.noTargetTicks < CAVE_RETURN_TICKS) { H.behaviorState = 'wander'; continue; }
      const returnTile = homeward && H.behaviorState === 'return' ? walkTarget : wayHome(myTile, info, ctx);
      H.behaviorState = 'return';
      // A door shut behind it: it waits, and tries again.
      if (returnTile < 0 || movement?.walkTo(m, returnTile, 'wander', ctx) === 'unreachable') { info.noTargetTicks = 0; H.behaviorState = 'wander'; }
      continue;
    }

    // 5. In its cavern it wanders, within the walkable region it stands on. T-1259: the walk goes on each tick (`walkTo`
    // follows the path); once it arrives or cannot, the walk is gone and the next tick picks another tile.
    H.behaviorState = 'wander';
    const to = homeward ? walkTarget : pickRandomCavernTile(myTile, info.tier, ctx, rng);
    if (to >= 0) movement?.walkTo(m, to, 'wander', ctx);
  }
}
