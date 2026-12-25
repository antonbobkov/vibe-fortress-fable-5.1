/**
 * Tame animals: `02-systems/08-animals-and-domestication.md` § Tame behavior, § Pastures and
 * feeding, § Breeding, § Products, § Pets, § Slaughter, and `algorithms/creature-brains.md`
 * § Animal brain (the `T:` branch).
 *
 * ```
 * brain:   a pet far from its dwarf follows it; a grazer over condition 40 walks to grass inside
 *          its pasture (or within 6 with none) and eats it; otherwise it wanders near the pasture;
 *          with no pasture it ambles about the wagon before the hall (T-675), and after it a grazer
 *          grazes about the wagon by day and a cat prowls the halls by day (T-683)
 *          a hungry grazer whose pasture has nothing left for it breaks out, as if unassigned (T-1346);
 *          before the hall only a starving one does (T-1371)
 * hourly:  condition += CONDITION_PER_HOUR (×2 in a cold snap); 100 → AnimalStarving once per
 *          season; ANIMAL_STARVE_DAYS at 100 → CreatureDied { starvation }
 * daily:   pregnancies come due (AnimalBorn, juveniles); breeding rolls under the breeding cap;
 *          product timers (milk, wool, eggs in a nest box) and their hatching
 * seasonal: each cat that is not a pet adopts a dwarf with ADOPT_PERMILLE (PetAdopted)
 * ```
 *
 * `08` owns `Tame`; grass is 07's, so a grazed tile is handed over, never written here (D-089).
 */

import { C, type Tame } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { isQuiet } from '@core/keeper';
import { TileFlag } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import {
  ADOPT_PERMILLE,
  ANIMAL_STARVE_DAYS,
  BREED_PERMILLE,
  BREED_RADIUS,
  CONDITION_PER_GRASS,
  CONDITION_PER_HOUR,
  GRAZE_SEARCH_RADIUS,
  GRAZE_SKIP_TICKS,
  CAT_ROAM_RADIUS,
  PET_FOLLOW_RADIUS,
  TAME_AMBLE_PERMILLE,
  TAME_AMBLE_RADIUS,
  TAME_AMBLE_SHY_RADIUS,
  TAME_GRAZE_WARY_RADIUS,
  WAR_ANIMAL_RADIUS,
  RATTER_MAX_SIZE,
} from './constants';
import { hashInts } from '@core/noise';
import { fleeTile, grassNear, movementClassOf, tileOf, type BrainHost } from './brain';
import type { BuildingsReader } from '../buildings/reader';

export function isDoorTile(host: BrainHost, tile: TileIndex): boolean {
  if (tile < 0 || !host.readers.has('14')) return false;
  return host.readers.of<BuildingsReader>('14').doorAt(tile);
}

export function findStepOffDoorTile(
  host: BrainHost,
  doorTile: TileIndex,
  headingToTile: TileIndex = -1,
): TileIndex {
  const map = host.map;
  const pathing = host.readers.pathing;
  const buildings = host.readers.has('14') ? host.readers.of<BuildingsReader>('14') : null;
  const x = map.xOf(doorTile);
  const y = map.yOf(doorTile);
  const z = map.zOf(doorTile);

  const deltas: readonly [number, number][] = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ];

  const targetX = headingToTile >= 0 ? map.xOf(headingToTile) : -1;
  const targetY = headingToTile >= 0 ? map.yOf(headingToTile) : -1;

  let bestTile = -1;
  let bestScore = Infinity;

  for (const [dx, dy] of deltas) {
    const nx = x + dx;
    const ny = y + dy;
    if (!map.inBounds(nx, ny, z)) continue;
    const nTile = map.index(nx, ny, z);
    if (buildings && buildings.doorAt(nTile)) continue;
    if (!pathing.passable(nTile, 'walker', { tame: true })) continue;

    let score = 0;
    if (headingToTile >= 0) {
      const dist = Math.max(Math.abs(nx - targetX), Math.abs(ny - targetY));
      const isDiag = Math.abs(dx) === 1 && Math.abs(dy) === 1;
      score = dist * 10 + (isDiag ? 1 : 0);
    } else {
      const isDiag = Math.abs(dx) === 1 && Math.abs(dy) === 1;
      score = isDiag ? 1 : 0;
    }

    if (score < bestScore) {
      bestScore = score;
      bestTile = nTile;
    }
  }

  return bestTile;
}

export function stepOffDoor(
  host: BrainHost,
  id: EntityId,
  doorTile: TileIndex,
  headingToTile: TileIndex = -1,
  ctx: TickContext,
): void {
  const stepOff = findStepOffDoorTile(host, doorTile, headingToTile);
  if (stepOff >= 0) {
    host.movement?.walkTo(id, stepOff, 'wander', ctx);
  }
}

/** `08` § Pastures and feeding: "at 100 the animal is `starving`". */
export const CONDITION_MAX = 100;
/** `creature-brains.md`: "if `T.condition > 40` … walkTo(grass)". */
export const CONDITION_EAT_ABOVE = 40;

export interface TameHost extends BrainHost {
  /** The tiles of a pasture zone, or an empty list. */
  pastureTiles(zoneId: EntityId): readonly TileIndex[];
  /** The idle anchor for a tame animal with no pasture: the hearth hall, else the wagon tile. */
  homeTile(): TileIndex;
  /** Where an idle tame animal with no pasture stands: a tile of the hearth hall or beside it, else the anchor. */
  standTile(animalId: EntityId): TileIndex;
  /** The spot where this pet heaps (T-482): the pets' spot beside the hearth, or the cats' corner for a cat (T-510); else -1. */
  petSpot(animalId: EntityId): TileIndex;
  /** True for a tile of the hearth hall or beside it. */
  byHall(tile: TileIndex): boolean;
  /** T-675, *Before the hall*: the tile an idle tame animal with no pasture ambles about (the wagon) while there is no hearth hall; -1 once there is one. */
  ambleAnchor(): TileIndex;
  /** T-683, *After the hall*: the wagon's tile, where an unpastured grazer grazes by day, while there is a hearth hall; -1 before it or with no wagon. */
  grazeGround(): TileIndex;
  /** T-683: night, or an alert above `calm`: the unpastured grazers come in to the hall and the cats to their corner. */
  calledIn(): boolean;
  /** One grass tile feeds one grazer: `true` when this call took the tile, `false` when it is already held. */
  claimGraze(tile: TileIndex): boolean;
  /** A tile some grazer holds until 07 has cleared its grass. */
  grazeClaimed(tile: TileIndex): boolean;
  /** True while this grazer passes over the tile because its walk there came back unreachable. */
  grazeSkipped(animalId: EntityId, tile: TileIndex, tick: Tick): boolean;
  /** This grazer passes over the tile until `until`. */
  skipGraze(animalId: EntityId, tile: TileIndex, until: Tick): void;
  /** `08` § Grazing shrubs: a mature shrub whose plant row has `graze` stands on the tile. */
  grazableShrub(tile: TileIndex): boolean;
  /** `08` § Vermin: the nearest vermin a ratter at `at` can come to within `RATTER_RADIUS`; 0 for none. */
  verminNear?(animalId: EntityId, at: TileIndex, tick: Tick): EntityId;
  /** `06` weather: a cold snap doubles the condition rise. */
  isColdSnap(): boolean;
  /** 19 § War animals: chain, squad or hearth entrance. */
  stationTile(animalId: EntityId, assignedTo: EntityId): TileIndex;
  /** T-1346: this grazer is out of its bare pasture; `PastureBrokenOut` goes out once per pasture per season. */
  brokeOut(zoneId: EntityId, animalId: EntityId, ctx: TickContext): void;
  /** T-1355, *Resting*: the pasture's grass is under its rest mark, so its grazers that are out stay out. */
  pastureResting(zoneId: EntityId, tick: Tick): boolean;
  /** *Kept in*: a great beast that takes animals is here, or due within the day (18). */
  beastAfterHerd?(tick: Tick): boolean;
  /** How long an animal has been starving, in ticks; 0 for one that is not. */
  starvedFor?(animalId: EntityId, tick: Tick): Tick;
}

export function tameOf(host: BrainHost, id: EntityId): Tame | undefined {
  return host.entities.get(id, C.Tame);
}

/**
 * The grass a grazer passes over: a tile in another region of its movement class (shut in by trees), a tile
 * a grazer holds, and a tile its last walk found unreachable (behind a `no_pets` door, which the regions,
 * computed without a faction, do not show). An animal with no region of its own (label 0) shuts nothing out.
 */
function passedOver(host: TameHost, id: EntityId, tick: Tick): (tile: TileIndex) => boolean {
  const at = tileOf(host, id);
  const cls = movementClassOf(host, id);
  const region = at < 0 ? 0 : host.readers.pathing.labelOf(at, cls);
  return (tile) => host.grazeClaimed(tile) || host.grazeSkipped(id, tile, tick) ||
    (region !== 0 && host.readers.pathing.labelOf(tile, cls) !== region);
}

/**
 * A grass tile a tame grazer may eat and can reach: inside its pasture, or within 6 tiles with no
 * pasture; see {@link passedOver} for what it skips.
 */
export function grassForTame(host: TameHost, id: EntityId, t: Tame, tick: Tick): TileIndex {
  const at = tileOf(host, id);
  if (at < 0) return -1;
  const skip = passedOver(host, id, tick);
  if (t.pastureId === 0) return grassNear(host, at, GRAZE_SEARCH_RADIUS, skip);
  let best = -1;
  let bestD = Number.MAX_SAFE_INTEGER;
  const map = host.map;
  for (const tile of host.pastureTiles(t.pastureId)) {
    if (!map.hasFlag(tile, TileFlag.Grass) || map.hasFlag(tile, TileFlag.Snow) || skip(tile)) continue;
    const d = Math.max(Math.abs(map.xOf(tile) - map.xOf(at)), Math.abs(map.yOf(tile) - map.yOf(at)));
    if (d >= bestD) continue;
    bestD = d;
    best = tile;
  }
  return best;
}

/**
 * `08` § Grazing shrubs: a mature grazable shrub a tame grazer may eat and can reach, in its pasture
 * or within 6 tiles with none, nearest first; the same tiles are passed over as for grass.
 */
export function shrubForTame(host: TameHost, id: EntityId, t: Tame, tick: Tick): TileIndex {
  const at = tileOf(host, id);
  if (at < 0) return -1;
  const skip = passedOver(host, id, tick);
  const map = host.map;
  const ax = map.xOf(at);
  const ay = map.yOf(at);
  const az = map.zOf(at);
  let best = -1;
  let bestD = Number.MAX_SAFE_INTEGER;
  const consider = (tile: TileIndex): void => {
    if (!host.grazableShrub(tile) || skip(tile)) return;
    const d = Math.max(Math.abs(map.xOf(tile) - ax), Math.abs(map.yOf(tile) - ay));
    if (d >= bestD) return;
    bestD = d;
    best = tile;
  };
  if (t.pastureId !== 0) {
    for (const tile of host.pastureTiles(t.pastureId)) consider(tile);
    return best;
  }
  for (let dy = -GRAZE_SEARCH_RADIUS; dy <= GRAZE_SEARCH_RADIUS; dy += 1) {
    for (let dx = -GRAZE_SEARCH_RADIUS; dx <= GRAZE_SEARCH_RADIUS; dx += 1) {
      if (map.inBounds(ax + dx, ay + dy, az)) consider(map.index(ax + dx, ay + dy, az));
    }
  }
  return best;
}

/**
 * The tile a grazer is walking to is still grass for it: uneaten, unclaimed, not passed over, in its pasture
 * (or within 6 tiles with no pasture) and in its region.
 */
function grassStillFor(host: TameHost, id: EntityId, t: Tame, tile: TileIndex, tick: Tick): boolean {
  const map = host.map;
  if (!map.hasFlag(tile, TileFlag.Grass) || map.hasFlag(tile, TileFlag.Snow) || passedOver(host, id, tick)(tile)) return false;
  if (t.pastureId !== 0 && !host.pastureTiles(t.pastureId).includes(tile)) return false;
  const at = tileOf(host, id);
  if (at < 0) return false;
  return t.pastureId !== 0 || Math.max(Math.abs(map.xOf(tile) - map.xOf(at)), Math.abs(map.yOf(tile) - map.yOf(at))) <= GRAZE_SEARCH_RADIUS;
}

/**
 * T-1380, *Resting*: the tile that says which side of its pasture a grazer is on: where its walk goes
 * while it walks, else where it stands. A grazer walking to its pasture's grass across a tile the pasture
 * leaves out is still in, and one walking across the pasture to grass outside is still out; judged by
 * the tile it stands on, each step over the pasture's edge turned it back, and a herd starved at the edge.
 */
export function pastureSide(host: BrainHost, id: EntityId): TileIndex {
  const at = tileOf(host, id);
  const walking = host.movement?.walkTarget(id) ?? -1;
  return walking >= 0 && walking !== at ? walking : at;
}

/** A pasture with no tile under the open sky. */
function underRoof(host: TameHost, zoneId: EntityId): boolean {
  const tiles = host.pastureTiles(zoneId);
  return tiles.length > 0 && tiles.every((t) => !host.map.hasFlag(t, TileFlag.Outdoor));
}

/** One think of a tame animal. */
export function thinkTame(host: TameHost, ctx: TickContext, id: EntityId, t: Tame): Tame {
  const next: Tame = { ...t, lastProductTick: { ...t.lastProductTick } };
  // A pet lies curled on the pets' spot only while this think leaves it there (T-482).
  delete next.curled;
  const at = tileOf(host, id);
  if (at < 0) return next;
  const movement = host.movement;
  const species = host.entities.get(id, C.Creature)?.species ?? 0;
  const hostiles = host.readers.spatial.inRadius(at, host.facts.perceptionOf(species), 'creature').filter((other) => {
    const creature = host.entities.get(other, C.Creature);
    const to = tileOf(host, other);
    return creature !== undefined && (creature.faction.startsWith('hostile') || creature.faction === 'deep') && host.entities.get(other, C.Hostile)?.quiet !== true && to >= 0 && host.map.zOf(to) === host.map.zOf(at) && host.readers.pathing.lineOfSight(at, to);
  });
  if (next.trained === 'war') {
    const station = host.stationTile(id, next.assignedTo);
    const target = hostiles.find((other) => {
      const to = tileOf(host, other);
      return station >= 0 && Math.max(Math.abs(host.map.xOf(to) - host.map.xOf(station)), Math.abs(host.map.yOf(to) - host.map.yOf(station))) <= WAR_ANIMAL_RADIUS;
    });
    if (target !== undefined) {
      host.setTarget(id, target);
      return next;
    }
  }
  if (next.trained === 'hunting' && next.assignedTo !== 0) {
    const hunterTarget = host.targetOf ? host.targetOf(next.assignedTo) : 0;
    if (hunterTarget !== 0 && host.entities.alive(hunterTarget)) {
      host.setTarget(id, hunterTarget);
      return next;
    }
  }
  const station = host.stationTile(id, next.assignedTo);
  if (next.trained === 'war' && station >= 0) {
    const distance = Math.max(Math.abs(host.map.xOf(station) - host.map.xOf(at)), Math.abs(host.map.yOf(station) - host.map.yOf(at)));
    const limit = next.assignedTo !== 0 ? 1 : 0;
    if (host.map.zOf(station) !== host.map.zOf(at) || distance > limit) movement?.walkTo(id, station, 'wander', ctx);
    else if (isDoorTile(host, at)) stepOffDoor(host, id, at, station, ctx);
    else movement?.stopWalking(id);
    return next;
  }
  if (host.facts.temperOf(species) === 'timid' && hostiles.length > 0) {
    const away = fleeTile(host, id, hostiles);
    if (away >= 0) movement?.walkTo(id, away, 'flee', ctx);
    return next;
  }

  // 08 § Vermin, Ratters: a small hunter goes for the vermin near it, hungry or not.
  if (host.facts.isRatter(species) && host.facts.sizeOf(species) <= RATTER_MAX_SIZE && host.verminNear !== undefined) {
    const quarry = host.verminNear(id, at, ctx.tick);
    if (quarry !== 0) {
      host.setTarget(id, quarry);
      return next;
    }
    // It has gone where the ratter cannot follow.
    const old = host.targetOf ? host.targetOf(id) : 0;
    if (old !== 0 && host.facts.isVermin(host.entities.get(old, C.Creature)?.species ?? 0)) host.setTarget(id, 0);
  }

  // A pet follows its dwarf loosely (within `PET_FOLLOW_RADIUS`). T-510: while its dwarf is in or beside the
  // hearth hall, the pet is idle in the hall like any tame animal there (its club's spot, or a tile of its own).
  if (next.petOf !== 0 || next.assignedTo !== 0) {
    const owner = next.petOf !== 0 ? next.petOf : next.assignedTo;
    const to = tileOf(host, owner);
    if (to >= 0 && !host.byHall(to)) {
      const d = Math.max(Math.abs(host.map.xOf(to) - host.map.xOf(at)), Math.abs(host.map.yOf(to) - host.map.yOf(at)));
      if (d > PET_FOLLOW_RADIUS) {
        movement?.walkTo(id, to, 'wander', ctx);
      } else if (d <= 2) {
        if (isDoorTile(host, at)) {
          stepOffDoor(host, id, at, to, ctx);
        } else {
          movement?.stopWalking(id);
        }
      } else if (isDoorTile(host, at)) {
        stepOffDoor(host, id, at, to, ctx);
      }
      return next;
    }
  }

  const grazer = host.facts.dietOf(species) === 'grazer';
  // T-1346, *Breaking out*: once there is a grazing ground (the wagon, after the hall), a grazer whose pasture
  // has no grass or grazing shrub left for it does as an unassigned grazer does once it is hungry, and keeps
  // to that while it is out and the pasture still has nothing for it. Its assignment stays, so it goes back
  // when the pasture regrows (or the player moves it). Before the hall only a starving one breaks out (T-1371):
  // a merely hungry one stays, since out it would eat the grass about the fence that the pasture regrows from,
  // but a herd kept in a bare pasture with no hall starves beside grass.
  // T-1355, *Resting*: one that is out stays out, as an unassigned grazer, until the pasture's grass is
  // back to its rest mark, and leaves the pasture's grass alone meanwhile (`grazeSkipped`), so the few
  // tufts it regrows from are not eaten as they come; before the hall as after it, but a starving one is not
  // held out before the hall, where no grazing ground promises grass outside: it eats what the pasture regrows.
  // *Kept in*: from a pasture under a roof none goes out to a beast that would take it, hungry or not, until half
  // the days it can starve are over; one that is out goes in.
  const kept = grazer && next.pastureId !== 0 && host.beastAfterHerd?.(ctx.tick) === true && (host.starvedFor?.(id, ctx.tick) ?? 0) < STARVE_TICKS / 2 &&
    underRoof(host, next.pastureId);
  const hasGround = host.grazeGround() >= 0;
  const starving = next.condition >= CONDITION_MAX;
  // Out or in by where it is going (T-1380, `pastureSide`), so a walk over the pasture's edge is not turned back.
  const outside = grazer && next.pastureId !== 0 && !host.pastureTiles(next.pastureId).includes(pastureSide(host, id));
  const resting = !kept && outside && (hasGround || !starving) && host.pastureResting(next.pastureId, ctx.tick);
  const leaves = starving || (next.condition > CONDITION_EAT_ABOVE && hasGround);
  const brokeOut = !kept && !resting && grazer && next.pastureId !== 0 && (leaves || outside) &&
    grassForTame(host, id, next, ctx.tick) < 0 && shrubForTame(host, id, next, ctx.tick) < 0;
  if (brokeOut) host.brokeOut(next.pastureId, id, ctx);
  // What it grazes by: its own Tame, or with no pasture while it is out.
  const free: Tame = brokeOut || resting ? { ...next, pastureId: 0 } : next;

  // T-683, *After the hall*: an unpastured grazer grazes about the wagon by day and comes in to the hall at
  // night, under an alert, or while a threat stands near the wagon; shut out of the hall, it stays out.
  const ground = grazer && free.pastureId === 0 ? host.grazeGround() : -1;
  const comeIn = ground >= 0 && (host.calledIn() || threatNear(host, ground)) && !apart(host, id, at, host.standTile(id));

  // A hungry grazer eats (not while it comes in).
  if (grazer && !comeIn && next.condition > CONDITION_EAT_ABOVE) {
    // One held out of its resting pasture passes over the pasture's grass it walks across (T-1380).
    const inPasture = resting ? !host.pastureTiles(next.pastureId).includes(at) : free.pastureId === 0 || host.pastureTiles(free.pastureId).includes(at);
    if (inPasture && host.map.hasFlag(at, TileFlag.Grass) && !host.map.hasFlag(at, TileFlag.Snow) && host.claimGraze(at)) {
      next.condition = Math.max(0, next.condition - CONDITION_PER_GRASS);
      if (isDoorTile(host, at)) stepOffDoor(host, id, at, -1, ctx);
      else movement?.stopWalking(id);
      return next;
    }
    // `08` § Grazing shrubs: grass first; a grazable shrub only when no grass in reach is free for it.
    if (inPasture && host.grazableShrub(at) && grassForTame(host, id, free, ctx.tick) < 0 && host.claimGraze(at)) {
      next.condition = Math.max(0, next.condition - CONDITION_PER_GRASS);
      movement?.stopWalking(id);
      return next;
    }
    // A grazer keeps walking to the tile it is walking to while that tile is still grass for it: chosen
    // again by straight distance on every think, it would turn back and forth around an obstacle.
    const walking = movement?.walkTarget(id) ?? -1;
    const grass = walking >= 0 && grassStillFor(host, id, free, walking, ctx.tick) ? walking : grassForTame(host, id, free, ctx.tick);
    if (grass >= 0) {
      // A walk that comes back unreachable (a `no_pets` door in the way) is not tried again at once.
      if (movement?.walkTo(id, grass, 'wander', ctx) === 'unreachable') host.skipGraze(id, grass, ctx.tick + GRAZE_SKIP_TICKS);
      return next;
    }
    const shrub = shrubForTame(host, id, free, ctx.tick);
    if (shrub >= 0) {
      if (movement?.walkTo(id, shrub, 'wander', ctx) === 'unreachable') host.skipGraze(id, shrub, ctx.tick + GRAZE_SKIP_TICKS);
      return next;
    }
  }

  // Otherwise it stays in its pasture, or near the hearth.
  const tiles = free.pastureId === 0 ? [] : host.pastureTiles(free.pastureId);
  if (tiles.length > 0) {
    if (!tiles.includes(at)) movement?.walkTo(id, tiles[host.rng.int(0, tiles.length - 1)] as TileIndex, 'wander', ctx);
    else if (isDoorTile(host, at)) stepOffDoor(host, id, at, -1, ctx);
    else movement?.stopWalking(id);
    return next;
  }
  // T-675, *Before the hall*: with no hearth hall to stand in, it ambles about the wagon.
  const anchor = host.ambleAnchor();
  if (anchor >= 0) {
    amble(host, ctx, id, at, anchor, hostiles);
    return next;
  }
  // T-683, *After the hall*: out to the wagon's ground by day (or kept out, shut out of the hall).
  if (ground >= 0 && !comeIn) {
    amble(host, ctx, id, at, ground, hostiles);
    return next;
  }
  // T-683: a cat prowls the fortress's halls by day and heaps in its corner at night and under an alert.
  if (host.facts.adopts(species) && !host.calledIn()) {
    const spot = host.petSpot(id);
    const hall = spot >= 0 ? spot : host.homeTile();
    if (hall >= 0) {
      amble(host, ctx, id, at, hall, hostiles, true);
      return next;
    }
  }
  const home = host.standTile(id);
  if (home >= 0 && movement !== null && movement.tileOf(id) !== home) movement.walkTo(id, home, 'wander', ctx);
  else if (isDoorTile(host, at)) stepOffDoor(host, id, at, home, ctx);
  else {
    if (movement !== null && home >= 0 && movement.walkTarget(id) >= 0) movement.stopWalking(id);
    if (home >= 0 && home === at && host.petSpot(id) === at) next.curled = true;
  }
  return next;
}

/** The salt of the amble's hashes: a decision of this rule draws on no stream (T-675). */
const AMBLE_SALT = 0x7a6b1e;
/** Tries an amble makes for a tile. */
const AMBLE_TRIES = 8;

function chebyshev(host: BrainHost, a: TileIndex, b: TileIndex): number {
  const map = host.map;
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
}

/**
 * `08` § Tame behavior, *Before the hall* (T-675): an idle tame animal with no pasture, while the fortress has
 * no hearth hall, ambles about the anchor (the wagon). Under way, it keeps going. Standing (or with its walk
 * found unreachable), at each think it sets off with `TAME_AMBLE_PERMILLE` (half that for a grazer standing on
 * grass; at once when it stands farther than its radius from the anchor, or within `TAME_AMBLE_SHY_RADIUS` of a
 * hostile it sees) to {@link ambleTile}. Its rolls and tiles are hashes of its id and the tick, so the rule draws
 * on no stream.
 */
function amble(host: TameHost, ctx: TickContext, id: EntityId, at: TileIndex, anchor: TileIndex, hostiles: readonly EntityId[], indoors = false): void {
  const movement = host.movement;
  if (movement === null) return;
  const near = (tile: TileIndex): boolean => hostiles.some((other) => {
    const to = tileOf(host, other);
    return to >= 0 && host.map.zOf(to) === host.map.zOf(tile) && chebyshev(host, to, tile) <= TAME_AMBLE_SHY_RADIUS;
  });
  const heading = movement.walkTarget(id);
  // Under way it keeps going, unless a hostile it sees now stands near where it is going: each think asks
  // for the walk again, which follows the path once it is found.
  if (heading >= 0 && heading !== at && !near(heading) && movement.walkTo(id, heading, 'wander', ctx) !== 'unreachable') return;
  const species = host.entities.get(id, C.Creature)?.species ?? 0;
  const radius = host.facts.adopts(species) ? CAT_ROAM_RADIUS : TAME_AMBLE_RADIUS;
  const shy = near(at);
  const away = chebyshev(host, at, anchor) > radius;
  // A grazer on grass grazes there longer.
  const grazing = host.facts.dietOf(species) === 'grazer' && host.map.hasFlag(at, TileFlag.Grass) && !host.map.hasFlag(at, TileFlag.Snow);
  const go = shy || away || hashInts(AMBLE_SALT, id, ctx.tick) % 1000 < (grazing ? TAME_AMBLE_PERMILLE >> 1 : TAME_AMBLE_PERMILLE);
  const to = go ? ambleTile(host, id, at, anchor, radius, hostiles, ctx.tick, indoors) : -1;
  if (to >= 0) movement.walkTo(id, to, 'wander', ctx);
  else if (isDoorTile(host, at)) stepOffDoor(host, id, at, anchor, ctx);
  else if (heading >= 0) movement.stopWalking(id);
}

/**
 * `08` § Tame behavior, *After the hall* (T-683): a hostile or deep creature, or a wild carnivore not in a cage,
 * stands outdoors within `TAME_GRAZE_WARY_RADIUS` of the wagon's tile.
 */
function threatNear(host: TameHost, ground: TileIndex): boolean {
  return host.readers.spatial.inRadius(ground, TAME_GRAZE_WARY_RADIUS, 'creature').some((other) => {
    const creature = host.entities.get(other, C.Creature);
    const to = tileOf(host, other);
    if (creature === undefined || creature.cagedIn || to < 0 || !host.map.hasFlag(to, TileFlag.Outdoor)) return false;
    // A great beast let be eats what is pastured, by the day, and never a loose animal at the wagon (18 § Great beasts).
    if (isQuiet(host.entities.get(other, C.Hostile))) return false;
    if (creature.faction.startsWith('hostile') || creature.faction === 'deep') return true;
    return creature.faction === 'wild' && host.facts.dietOf(creature.species) === 'carnivore';
  });
}

/** The hall tile lies in another region of the animal's movement class than it stands in: a locked gate shuts it out. */
function apart(host: TameHost, id: EntityId, at: TileIndex, home: TileIndex): boolean {
  if (home < 0) return true;
  const cls = movementClassOf(host, id);
  const a = host.readers.pathing.labelOf(at, cls);
  const b = host.readers.pathing.labelOf(home, cls);
  return a !== 0 && b !== 0 && a !== b;
}

/**
 * The tile of an amble: of `AMBLE_TRIES` hashed tiles within `radius` (Chebyshev) of the anchor, on the
 * anchor's level or, for a column where that is no floor, the column's surface, the first that the animal
 * can stand on and reach (its region), is not a door, holds no fluid and nothing burning, lies inside the
 * map's edge and is farther than `TAME_AMBLE_SHY_RADIUS` from every hostile it sees; a grazer takes the first
 * such tile with grass it may eat (uneaten, unclaimed, unsnowed) if any of the tries has one: it grazes. -1
 * when no try serves.
 */
export function ambleTile(host: TameHost, id: EntityId, at: TileIndex, anchor: TileIndex, radius: number, hostiles: readonly EntityId[], tick: Tick, indoors = false): TileIndex {
  const map = host.map;
  const pathing = host.readers.pathing;
  const cls = movementClassOf(host, id);
  const region = pathing.labelOf(at, cls);
  const species = host.entities.get(id, C.Creature)?.species ?? 0;
  const skip = host.facts.dietOf(species) === 'grazer' ? passedOver(host, id, tick) : null;
  const threats = hostiles.map((other) => tileOf(host, other)).filter((tile) => tile >= 0);
  const ax = map.xOf(anchor);
  const ay = map.yOf(anchor);
  const az = map.zOf(anchor);
  const span = radius * 2 + 1;
  let first: TileIndex = -1;
  for (let k = 0; k < AMBLE_TRIES; k += 1) {
    const h = hashInts(AMBLE_SALT, id, tick, k + 1);
    const x = ax + ((h % span) - radius);
    const y = ay + ((Math.floor(h / span) % span) - radius);
    if (x < 1 || y < 1 || x >= map.w - 1 || y >= map.h - 1) continue;
    let tile = map.index(x, y, az);
    if (!pathing.passable(tile, cls)) {
      if (indoors) continue;
      const surface = map.columnSurfaceZ(x, y);
      if (surface < 0 || surface === az) continue;
      tile = map.index(x, y, surface);
    }
    if (tile === at || !pathing.passable(tile, cls) || (region !== 0 && pathing.labelOf(tile, cls) !== region)) continue;
    if (isDoorTile(host, tile) || map.fluidLevelAt(tile) > 0 || map.hasFlag(tile, TileFlag.Burning)) continue;
    if (indoors && map.hasFlag(tile, TileFlag.Outdoor)) continue;
    if (threats.some((threat) => map.zOf(threat) === map.zOf(tile) && chebyshev(host, threat, tile) <= TAME_AMBLE_SHY_RADIUS)) continue;
    if (skip === null) return tile;
    if (map.hasFlag(tile, TileFlag.Grass) && !map.hasFlag(tile, TileFlag.Snow) && !skip(tile)) return tile;
    if (first < 0) first = tile;
  }
  return first;
}

/** `08` § Pastures and feeding: the hourly condition rise, ×2 in a cold snap. */
export function conditionRise(coldSnap: boolean): number {
  return coldSnap ? CONDITION_PER_HOUR * 2 : CONDITION_PER_HOUR;
}

/** The ticks an animal must stay at `CONDITION_MAX` before it dies. */
export const STARVE_TICKS = ANIMAL_STARVE_DAYS * TICKS_PER_DAY;

/** `08` § Breeding: an adult of the species, not a juvenile. */
export function isAdult(t: Tame, tick: number): boolean {
  return t.juvenileUntil <= tick;
}

/** The breeding roll of one eligible female (`BREED_PERMILLE` per day). */
export function breedRadiusOk(host: TameHost, a: EntityId, b: EntityId, samePasture: boolean): boolean {
  if (samePasture) return true;
  const pa = tileOf(host, a);
  const pb = tileOf(host, b);
  if (pa < 0 || pb < 0) return false;
  const map = host.map;
  return Math.max(Math.abs(map.xOf(pa) - map.xOf(pb)), Math.abs(map.yOf(pa) - map.yOf(pb))) <= BREED_RADIUS;
}

export { ADOPT_PERMILLE, BREED_PERMILLE };
