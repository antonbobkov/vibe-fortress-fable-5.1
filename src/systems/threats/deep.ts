/**
 * The Deep implementation.
 * `02-systems/18-threats-monsters-and-raids.md` § The Deep,
 * `03-content/threat-schedules.md` § The Deep.
 */

import { C, type Hostile } from '@core/components';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { TICKS_PER_DAY } from '@core/constants';
import { atArmsLength } from '@core/pathfinding';
import { isDue } from '@core/scheduler';
import {
  DEEP_PRESSURE_PER_TILE,
  DEEP_THRESHOLDS,
  EMERGENCE_TILES,
  HOLLOW_WAVE_DAYS,
  THREATS_CADENCE,
  VAULT_HOLLOW_TILES,
} from './constants';
import { TerrainFacts } from '@systems/terrain/facts';
import { findAdjacentLockedDoor } from './ai';
import { atShutDoor, besideIt, breaksDoors, doorStands, lookForWay, type Grounds, type HollowDoorTold } from './hollow-doors';

export interface DeepThresholdRow {
  readonly level: number;
  readonly pressure: number;
  readonly emergence: readonly { readonly species: string; readonly count: number }[];
  readonly text: string;
}

export interface DeepState {
  pressure: number;
  level: number;
  nextHollowWaveTick: number;
  hollowWaveIndex: number;
}

export function nextDeepThreshold(level: number): number {
  if (level < DEEP_THRESHOLDS.length) {
    return DEEP_THRESHOLDS[level] ?? 500;
  }
  return 500;
}

/**
 * Checks if any living magma wyrm exists in the world.
 */
export function magmaWyrmLives(ctx: TickContext): boolean {
  const speciesTable = ctx.registry.table<{ id: string }>('creatures');
  const wyrmIdx = speciesTable.index('magma_wyrm');
  if (wyrmIdx < 0) return false;
  for (const id of ctx.world.entities.with(C.Creature)) {
    if (!ctx.world.entities.alive(id)) continue;
    const c = ctx.world.entities.get(id, C.Creature);
    if (c && c.species === wyrmIdx) return true;
  }
  return false;
}

/**
 * Finds the emergence base tile: the most recently recorded base (a mined deepsilver tile, or the
 * tile of the building that worked a bar before any was mined) still adjacent to rock; else the
 * last one. -1 for an empty list: there is no base and no emergence.
 */
export function findEmergenceBaseTile(
  map: Map3D,
  deepsilverTiles: readonly TileIndex[],
): TileIndex {
  for (let k = deepsilverTiles.length - 1; k >= 0; k--) {
    const t = deepsilverTiles[k];
    if (t === undefined || !map.validIndex(t)) continue;
    const neighbors =
      typeof map.neighbors26 === 'function'
        ? map.neighbors26(t)
        : typeof map.neighbors6 === 'function'
          ? map.neighbors6(t)
          : [];
    const hasAdjacentRock = neighbors.some((n) => map.kindAt(n) === TileKind.Wall);
    if (hasAdjacentRock) {
      return t;
    }
  }
  return deepsilverTiles[deepsilverTiles.length - 1] ?? -1;
}

/**
 * 18 § The Deep: where the rock cracks. A breadth-first walk through natural walls on the base's level,
 * from the base and its walkable face neighbours (or, when the base is not walkable, from its first
 * walkable neighbour on its level), each step to a face neighbour. The first `count` walls it meets crack, so every cracked tile is joined to the base's
 * open side by the ones before it. A wall that `spared` names (deepsilver: the Hollow do not break the
 * pale metal) and a constructed wall are neither cracked nor walked through. `spawn` is the cracked
 * tiles, or, with none, the walk's first root (the base itself when it is walkable), or the base.
 */
export function findCrackTiles(
  map: Map3D,
  baseTile: TileIndex,
  count: number,
  walkable: (tile: TileIndex) => boolean,
  spared: (material: number) => boolean = () => false,
): { cracked: TileIndex[]; spawn: TileIndex[] } {
  if (!map.validIndex(baseTile)) return { cracked: [], spawn: [] };
  const z = map.zOf(baseTile);
  const face = (t: TileIndex): TileIndex[] => {
    const x = map.xOf(t);
    const y = map.yOf(t);
    const out: TileIndex[] = [];
    for (const [dx, dy] of FACE_STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (map.inBounds(nx, ny, z)) out.push(map.index(nx, ny, z));
    }
    return out;
  };
  let roots: TileIndex[];
  if (walkable(baseTile)) roots = [baseTile, ...face(baseTile).filter(walkable)];
  else {
    const first = map.neighbors8(baseTile).filter((t) => map.zOf(t) === z && walkable(t)).sort((a, b) => a - b)[0];
    roots = first === undefined ? [] : [first];
  }
  const crackable = (t: TileIndex): boolean =>
    map.kindAt(t) === TileKind.Wall && !map.hasFlag(t, TileFlag.Constructed) && !spared(map.materialAt(t));
  const cracked: TileIndex[] = [];
  const seen = new Set<TileIndex>(roots);
  const queue = [...roots];
  for (let head = 0; head < queue.length && cracked.length < count; head += 1) {
    for (const n of face(queue[head] as TileIndex)) {
      if (cracked.length >= count) break;
      if (seen.has(n)) continue;
      seen.add(n);
      if (!crackable(n)) continue;
      cracked.push(n);
      queue.push(n);
    }
  }
  return { cracked, spawn: cracked.length > 0 ? cracked : [roots[0] ?? baseTile] };
}

/** Face steps on a level, in a fixed order: west, east, north, south. */
const FACE_STEPS: readonly (readonly [number, number])[] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/**
 * Finds the nearest living fortress creature anywhere on the map.
 */
export function findNearestFortressTarget(
  fromTile: TileIndex,
  ctx: TickContext,
): EntityId {
  const map = ctx.world.map;
  const entities = ctx.world.entities;
  const fx = map.xOf(fromTile);
  const fy = map.yOf(fromTile);
  const fz = map.zOf(fromTile);

  let bestTarget = 0;
  let bestDist = Infinity;

  for (const c of entities.with(C.Creature, C.Position)) {
    if (!entities.alive(c)) continue;
    const comp = entities.get(c, C.Creature);
    if (!comp || comp.faction !== 'fortress' || comp.bodiless === true) continue;

    const pos = entities.get(c, C.Position);
    if (!pos) continue;

    const dist = Math.max(Math.abs(pos.x - fx), Math.abs(pos.y - fy)) + Math.abs(pos.z - fz) * 2;
    if (dist < bestDist) {
      bestDist = dist;
      bestTarget = c;
    }
  }

  return bestTarget;
}

/**
 * Triggers a Deep emergence at the deepsilver location:
 * - Cracks up to EMERGENCE_TILES (4) wall tiles joined to the base into floor via terrain API
 * - Spawns Hollow-born in them with faction 'deep'
 * - Targets nearest fortress creature anywhere on map
 * - Emits MonsterEmerged { ids, tile }
 */
export function triggerDeepEmergence(
  ctx: TickContext,
  deepsilverTiles: readonly TileIndex[],
  emergenceList: readonly { readonly species: string; readonly count: number }[],
  hollowBorn: Set<EntityId>,
): EntityId[] {
  const map = ctx.world.map;
  const baseTile = findEmergenceBaseTile(map, deepsilverTiles);
  if (baseTile < 0) return [];
  const facts = new TerrainFacts(ctx.registry);
  // The Hollow break neither the pale metal nor the old folk's wardstone (03 § Sealed vaults).
  const { cracked, spawn } = findCrackTiles(map, baseTile, EMERGENCE_TILES, (t) => ctx.readers.map.isWalkable(t, 'walker'),
    (m) => facts.isDeepsilver(m) || facts.isWardstone(m));

  // "The rock cracks": each cracked wall becomes what digging makes (03 § Tile transitions), a floor of
  // its own material, the tile below kept; nothing drops.
  for (const wt of cracked) {
    ctx.terrain.setKind(wt, TileKind.Floor, map.materialAt(wt));
  }

  const emergenceTiles = spawn;
  const speciesTable = ctx.registry.table<{
    id: string;
    flags?: { stealth?: boolean; breaksDoors?: boolean };
  }>('creatures');

  // Build full list of species to spawn
  const wyrmActive = magmaWyrmLives(ctx);
  const toSpawn: string[] = [];
  for (const item of emergenceList) {
    let sp = item.species;
    if (sp === 'magma_wyrm' && wyrmActive) {
      sp = 'hollow_stalker';
    }
    for (let c = 0; c < item.count; c++) {
      toSpawn.push(sp);
    }
  }

  const spawnedIds: EntityId[] = [];

  for (let k = 0; k < toSpawn.length; k++) {
    const sp = toSpawn[k] ?? 'hollow_crawler';
    const spawnTile = emergenceTiles[k % emergenceTiles.length] ?? baseTile;
    const spIdx = speciesTable.index(sp);
    const id = ctx.world.services.spawn.creature(spIdx, spawnTile, 'deep');
    if (id !== 0) {
      spawnedHollowBorn(ctx, id, spawnTile, hollowBorn);
      spawnedIds.push(id);
    }
  }

  ctx.emit({ type: 'MonsterEmerged', ids: spawnedIds, tile: baseTile });
  return spawnedIds;
}

/**
 * A creature of the `deep` faction that has just appeared becomes Hollow-born: `Hostile` (role
 * `hollow`, attacking, stealthed when its species has stealth or `hidden` says so), a member of
 * `hollowBorn`, and the nearest fortress creature as its target. The emergence and 25's turned
 * summon (`SummonTurned`, which comes through hidden) both come through here.
 */
export function spawnedHollowBorn(ctx: TickContext, id: EntityId, tile: TileIndex, hollowBorn: Set<EntityId>, hidden = false): void {
  const creature = ctx.world.entities.get(id, C.Creature);
  if (creature === undefined || !ctx.world.entities.alive(id)) return;
  const species = ctx.registry.table<{ id: string; flags?: { stealth?: boolean } }>('creatures').byIndex(creature.species);
  ctx.world.entities.add(id, C.Hostile, {
    partyId: 0,
    role: 'hollow',
    behaviorState: 'attack',
    stealthed: hidden || species?.flags?.stealth === true,
    spotted: false,
    breakingDoorId: 0,
    breakingSince: 0,
  });
  hollowBorn.add(id);
  const target = findNearestFortressTarget(tile, ctx);
  if (target !== 0) {
    ctx.world.services.combat?.setTarget(id, target);
  }
}

/**
 * Handles DeepsilverMined event: the tile becomes an emergence base, and the pressure rises by
 * DEEP_PRESSURE_PER_TILE (10).
 */
export function handleDeepsilverMined(
  tile: TileIndex,
  ctx: TickContext,
  deepsilverTiles: TileIndex[],
  deepState: DeepState,
  hollowBorn: Set<EntityId>,
): void {
  if (tile >= 0 && !deepsilverTiles.includes(tile)) {
    deepsilverTiles.push(tile);
  }
  addDeepPressure(DEEP_PRESSURE_PER_TILE, ctx, deepsilverTiles, deepState, hollowBorn);
}

/**
 * Handles DeepsilverWorked (25 § Deepsilver): a bar worked at a `rune_work` building raises the
 * pressure by the event's amount. With no deepsilver tile mined yet, the building's tile becomes the
 * emergence base, so a fortress that bought its bar still has one.
 */
export function handleDeepsilverWorked(
  amount: number,
  tile: TileIndex,
  ctx: TickContext,
  deepsilverTiles: TileIndex[],
  deepState: DeepState,
  hollowBorn: Set<EntityId>,
): void {
  if (!(amount > 0)) return;
  if (deepsilverTiles.length === 0 && ctx.world.map.validIndex(tile)) deepsilverTiles.push(tile);
  addDeepPressure(amount, ctx, deepsilverTiles, deepState, hollowBorn);
}

/**
 * Adds pressure, then for every threshold crossed (levels 1..4) emits DeepStirred { level } and
 * triggers its emergence.
 */
export function addDeepPressure(
  amount: number,
  ctx: TickContext,
  deepsilverTiles: readonly TileIndex[],
  deepState: DeepState,
  hollowBorn: Set<EntityId>,
): void {
  deepState.pressure += amount;
  if (ctx.world.fortress) {
    ctx.world.fortress.deepPressure = deepState.pressure;
  }

  const thresholds = ctx.registry.derived<readonly DeepThresholdRow[]>('deepThresholds');

  while (deepState.level < 4) {
    const nextLevel = deepState.level + 1;
    const row = thresholds.find((r) => r.level === nextLevel);
    if (!row || deepState.pressure < row.pressure) {
      break;
    }

    deepState.level = nextLevel;
    if (ctx.world.fortress) {
      ctx.world.fortress.deepLevel = deepState.level;
    }

    ctx.emit({ type: 'DeepStirred', level: deepState.level });
    triggerDeepEmergence(ctx, deepsilverTiles, row.emergence, hollowBorn);

    if (deepState.level === 4) {
      deepState.nextHollowWaveTick = ctx.tick + HOLLOW_WAVE_DAYS * TICKS_PER_DAY;
      deepState.hollowWaveIndex = 1;
    }
  }
}

/**
 * 18 § The Deep, a Hollow vault opened (03 § Sealed vaults): its chamber's middle tile becomes the
 * most recent emergence base, and the pressure rises by `VAULT_HOLLOW_TILES` deepsilver tiles' worth,
 * so the emergence of each threshold it crosses comes up inside the vault. When it crosses none, the
 * vault brings an emergence of its own there all the same: the row of the Deep's level then (level
 * 1's when the Deep has not stirred).
 */
export function openHollowVault(
  centre: TileIndex,
  ctx: TickContext,
  deepsilverTiles: TileIndex[],
  deepState: DeepState,
  hollowBorn: Set<EntityId>,
): void {
  if (!ctx.world.map.validIndex(centre)) return;
  deepsilverTiles.push(centre);
  const level = deepState.level;
  addDeepPressure(VAULT_HOLLOW_TILES * DEEP_PRESSURE_PER_TILE, ctx, deepsilverTiles, deepState, hollowBorn);
  if (deepState.level > level) return;
  const thresholds = ctx.registry.derived<readonly DeepThresholdRow[]>('deepThresholds');
  const row = thresholds.find((r) => r.level === Math.max(1, deepState.level));
  if (row !== undefined) triggerDeepEmergence(ctx, deepsilverTiles, row.emergence, hollowBorn);
}

/**
 * Steps living Hollow-born creatures:
 * - Seeks nearest fortress creature anywhere on map
 * - Breaks doors if adjacent to locked door and has breaksDoors flag
 * - Paths towards target
 * - With no way open to it, looked for every `THREATS_CADENCE` ticks: to whom there is a way, else to the shut door
 *   nearest its goal (`hollow-doors.ts`). `told`: what the hall was told of each door
 */
export function stepHollowBorn(
  ctx: TickContext,
  hollowBorn: Set<EntityId>,
  told: Map<EntityId, HollowDoorTold> = new Map(),
): void {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const combat = ctx.world.services.combat;
  const looks = isDue(ctx.tick, THREATS_CADENCE, 0);
  const grounds: Grounds = [];
  for (const door of [...told.keys()].sort((a, b) => a - b)) if (hollowBorn.size === 0 || !doorStands(ctx, door)) told.delete(door);

  for (const id of hollowBorn) {
    if (!entities.alive(id)) {
      hollowBorn.delete(id);
      continue;
    }

    const H = entities.get(id, C.Hostile);
    if (!H) continue;

    const pos = entities.get(id, C.Position);
    if (!pos) continue;
    const myTile = map.index(pos.x, pos.y, pos.z);

    // One that lies senseless or sits in a cage does nothing at a door.
    if (H.way !== undefined && (entities.get(id, C.Body)?.conscious === false || (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0)) {
      H.breakingDoorId = 0;
      continue;
    }
    // Measurement only: of those once shut out by a door, the kinds that break none stay on their side of it.
    const few = (globalThis as unknown as { T1887?: { few?: Set<EntityId> } }).T1887?.few;
    if (few !== undefined && !breaksDoors(ctx, id)) {
      if (H.way !== undefined && H.way.door !== 0) few.add(id);
      if (few.has(id) && (H.way === undefined || !doorStands(ctx, H.way.door))) {
        const foe = besideIt(ctx, myTile);
        if (foe !== 0) combat?.setTarget(id, foe);
        else if ((combat?.targetOf(id) ?? 0) !== 0) combat?.clearTarget(id);
        continue;
      }
    }
    if (H.way !== undefined) {
      const foe = besideIt(ctx, myTile);
      if (foe !== 0 || (H.way.door !== 0 && !doorStands(ctx, H.way.door))) {
        openWay(H);
        if (foe !== 0) combat?.setTarget(id, foe);
      } else if (!looks) {
        if ((combat?.targetOf(id) ?? 0) !== 0) combat?.clearTarget(id);
        atShutDoor(ctx, id, H, myTile, hollowBorn, told);
        continue;
      }
    }

    let target = combat?.targetOf(id) ?? 0;
    if (target === 0 || !entities.alive(target)) {
      target = findNearestFortressTarget(myTile, ctx);
      if (target !== 0) {
        combat?.setTarget(id, target);
      }
    }

    if (target === 0) {
      if (H.way !== undefined) openWay(H);
      continue;
    }

    if (looks) {
      const seen = lookForWay(ctx, id, myTile, target, grounds);
      if (seen !== null && 'way' in seen) {
        H.way = seen.way;
        combat?.clearTarget(id);
        atShutDoor(ctx, id, H, myTile, hollowBorn, told);
        continue;
      }
      if (H.way !== undefined) openWay(H);
      if (seen !== null) {
        target = seen.target;
        combat?.setTarget(id, target);
      }
    }

    const targetPos = entities.get(target, C.Position);
    if (!targetPos) continue;

    if (breaksDoors(ctx, id)) {
      const lockedDoor = findAdjacentLockedDoor(myTile, ctx);
      if (lockedDoor !== 0) {
        H.breakingDoorId = lockedDoor;
        ctx.emit({ type: 'DoorBreakAttempt', id, doorId: lockedDoor });
      } else {
        H.breakingDoorId = 0;
      }
    }

    const targetTile = map.index(targetPos.x, targetPos.y, targetPos.z);
    if (!atArmsLength(map, ctx.readers.pathing, myTile, targetTile)) {
      ctx.world.services.movement?.walkTo(id, targetTile, 'combat', ctx);
    }
  }
}

/** It is shut out no longer: it goes for its quarry again. */
function openWay(H: Hostile): void {
  delete H.way;
  H.breakingDoorId = 0;
  H.behaviorState = 'attack';
}

/**
 * Checks and triggers recurring Hollow waves after level 4 every HOLLOW_WAVE_DAYS (28).
 * Wave n brings 3 + n crawlers, 1 + floor(n / 2) stalkers, and a maw every third wave.
 */
export function checkHollowWave(
  ctx: TickContext,
  deepsilverTiles: readonly TileIndex[],
  deepState: DeepState,
  hollowBorn: Set<EntityId>,
): void {
  if (
    deepState.level >= 4 &&
    deepState.nextHollowWaveTick > 0 &&
    ctx.tick >= deepState.nextHollowWaveTick
  ) {
    const n = deepState.hollowWaveIndex;
    const emergenceList: { species: string; count: number }[] = [
      { species: 'hollow_crawler', count: 3 + n },
      { species: 'hollow_stalker', count: 1 + Math.floor(n / 2) },
    ];
    if (n % 3 === 0) {
      emergenceList.push({ species: 'hollow_maw', count: 1 });
    }

    triggerDeepEmergence(ctx, deepsilverTiles, emergenceList, hollowBorn);

    deepState.hollowWaveIndex += 1;
    deepState.nextHollowWaveTick = ctx.tick + HOLLOW_WAVE_DAYS * TICKS_PER_DAY;
  }
}
