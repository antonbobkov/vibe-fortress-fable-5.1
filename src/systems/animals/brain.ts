/**
 * The wild animal brain: `02-systems/08-animals-and-domestication.md` § Perception and brains,
 * § Wild behavior, and `04-implementation/algorithms/creature-brains.md` § Animal brain.
 *
 * ```
 * tickAnimal(id):
 *   if tick < lastThink + thinkInterval(id): moveAlongPath(id); return
 *   lastThink = tick; threats = perceivedThreats(id)
 *   idle:   threats → flee (none for territorial or aggressive); aggressive carnivore and hungry with a quarry → hunt (the pack's
 *           quarry, else the nearest animal prey, else the nearest dwarf); territorial with a
 *           dwarf within TERRITORY_RADIUS → attack; rest time → sleep; grazer with grass within 6
 *           → graze; else wander
 *   graze:  walk to grass; on arrival GrassGrazed, wait GRAZE_TICKS, idle
 *   wander: walk to a random tile within WANDER_RADIUS of the home chunk; on arrival or timeout idle
 *   flee:   the tile of 8 directions × 6 steps that maximises the distance to the threats; an edge
 *           within perception means leave; FLEE_TICKS without a threat means idle
 *   hunt:   combat.setTarget(prey) (16 resolves it); no longer hungry (the pack has eaten) → idle
 *   attack: 16 drives; the target dead or lost means idle (a kill ends the hunger); a defending
 *           attack (provoked, not hunting) breaks off into wander when its target is beyond the
 *           provoke radius of the tile where the attack began, or unconscious
 *   eat:    walk to the saved corpse; wait EAT_CORPSE_TICKS there, consume through 13, idle
 *   sleep:  stay until stateUntil; a threat wakes it; hit (wakeStruck): below the flee percent
 *           flee the striker, territorial defend against it from its tile, aggressive attack it
 *           back from its tile (T-538), else idle; a miss, parry or block on it wakes it the same
 *           way on a NOISE_MISS_PERMILLE roll (T-540); every NOISE_LISTEN_TICKS each dwarf within
 *           NOISE_RADIUS rolls (louder in metal armour), as does any fight within it (index.ts):
 *           woken so (wakeToNoise), below the flee percent flee the noise, else idle; a heavy
 *           sleeper's noise chances are a tenth
 *   leave:  walk to the nearest edge tile; despawn on arrival (AnimalLeft), or where it is with no way to one and no dwarf in sight
 *   struck (strikeBack, T-538): an aggressive animal in idle, graze, wander or eat attacks the
 *           striker, defending the striker's tile; below a species flee percent it flees instead
 * ```
 *
 * An unconscious animal thinks nothing and goes nowhere (17): it neither walks off the map nor carries
 * anything off it, and goes on with what it was at when it wakes.
 *
 * The brain reads the map and the spatial index and writes only `Wild` and the mover's path; the
 * tile a grazer clears is handed to 07, which owns grass (D-089).
 */

import { C, type Wild } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { GameEvent } from '@core/events';
import { CHUNK_SIZE } from '@core/constants';
import { HARMLESS_FIGHT_TICKS } from '@systems/combat/constants';
import { TileFlag, type Map3D } from '@core/map3d';
import { atArmsLength } from '@core/pathfinding';
import { splitmix32, type RngStream } from '@core/rng';
import type { MovementApi, ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import {
  APPROACH_RADIUS,
  STEALTH_NOTICE_RADIUS,
  ATTACK_PERCEPTION_GRACE_TICKS,
  EAT_CORPSE_TICKS,
  FLEE_BLOOD_PERCENT,
  FLEE_SAMPLE_DIRECTIONS,
  FLEE_SAMPLE_STEPS,
  FLEE_TICKS,
  GRAZE_SEARCH_RADIUS,
  GRAZE_TICKS,
  HEAVY_SLEEPER_NOISE_DIVISOR,
  HEAVY_SLEEPER_PERMILLE,
  IDLE_MAX_TICKS,
  IDLE_MIN_TICKS,
  NEAR_DWARF_RADIUS,
  NOISE_DWARF_METAL_PERMILLE,
  NOISE_DWARF_PERMILLE,
  NOISE_LISTEN_TICKS,
  NOISE_RADIUS,
  PREY_PACK_MAX_MEMBERS,
  PREY_SIZE_PERMILLE,
  SLEEP_TICKS,
  TERRITORY_RADIUS,
  WANDER_RADIUS,
  WANDER_TIMEOUT_TICKS,
  WILD_THINK_TICKS,
} from './constants';
import type { AnimalFacts } from './facts';
import type { Foraging } from './forage';
import { crossing } from './passage';
import type { Works } from './works';

/** `08` § Wild behavior: the nine states, and § Habits' `forage`, `work` and `cross`. */
export type WildState = 'idle' | 'graze' | 'wander' | 'flee' | 'hunt' | 'attack' | 'eat' | 'sleep' | 'leave' | 'forage' | 'work' | 'cross';

export const WILD_STATES: readonly WildState[] = Object.freeze([
  'idle',
  'graze',
  'wander',
  'flee',
  'hunt',
  'attack',
  'eat',
  'sleep',
  'leave',
  'forage',
  'work',
  'cross',
]);

/** The eight directions the flee sample walks. */
const DIRECTIONS: readonly (readonly [number, number])[] = Object.freeze([
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
]);

export interface BrainHost {
  farWildThinkTicks?(): number;
  readonly map: Map3D;
  readonly entities: EntityStore;
  readonly facts: AnimalFacts;
  readonly rng: RngStream;
  readonly readers: ReaderSetLike;
  readonly movement: MovementApi | null;
  /** Daylight now; a diurnal species rests at night, a nocturnal one by day. */
  isDaylight(): boolean;
  /** 16's targeting. A stub until M6 records the call (`08` § Wild behavior). */
  setTarget(id: EntityId, targetId: EntityId): void;
  targetOf?(id: EntityId): EntityId;
  /** 16 § Targeting: ticks since a blow by or on the animal did damage in its fight with its target. */
  harmlessFor?(id: EntityId): number;
  /** `08` § Habits: the `forage` hook. */
  readonly foraging?: Foraging;
  /** `08` § Habits: the `works_terrain` hook. */
  readonly works?: Works;
  /** The creature that attacked this one, or 0 (a `neutral` animal fears only that). */
  provokedBy(id: EntityId): EntityId;
  /** 07 owns grass: the tile a grazer cleared is handed over, not written here. */
  grazed(tile: TileIndex): void;
  /** `AnimalLeft` and the entity's removal. */
  despawn(id: EntityId): void;
  /**
   * T-446: the home chunk a territorial surface animal keeps: `chunk` itself when its centre lies
   * farther than `TERRITORY_AVOID_RADIUS` from the fortress, else the nearest chunk on its level
   * that does, or -1 when none does.
   */
  homeAwayFromFortress?(chunk: number): number;
  /** Whether the region's peril is 0: there an animal that draws a dwarf's blood loses its nerve (T-1623, `nerve.ts`). */
  readonly quietRegion?: boolean;
  /** T-540: whether the creature wears any armour piece or shield of a `metal` material (a loud walker). */
  wearsMetal?(id: EntityId): boolean;
  /** 08 § Fliers: a flitting bat fouls the floor (one `guano` on the tile). */
  foul?(ctx: TickContext, tile: TileIndex): void;
  /** 22's `fall(id)`: a flier knocked senseless in the air drops. */
  fall?(ctx: TickContext, id: EntityId): void;
}

export function tileOf(host: BrainHost, id: EntityId): TileIndex {
  const p = host.entities.get(id, C.Position);
  return p === undefined ? -1 : host.map.index(p.x, p.y, p.z);
}

function speciesOf(host: BrainHost, id: EntityId): number {
  return host.entities.get(id, C.Creature)?.species ?? 0;
}

export function movementClassOf(host: BrainHost, id: EntityId): MovementClass {
  return host.entities.get(id, C.Motion)?.movementClass ?? 'walker';
}

/** `08` § Perception and brains: `1` near a dwarf, `WILD_THINK_TICKS` otherwise. */
export function thinkInterval(host: BrainHost, id: EntityId): number {
  const at = tileOf(host, id);
  const farInterval = host.farWildThinkTicks?.() ?? WILD_THINK_TICKS;
  if (at < 0) return farInterval;
  return nearestDwarf(host, at, NEAR_DWARF_RADIUS) === 0 ? farInterval : 1;
}

export function isDwarf(host: BrainHost, id: EntityId): boolean {
  return host.entities.has(id, C.Brain) && host.entities.get(id, C.Creature)?.faction === 'fortress';
}

function isHostile(host: BrainHost, id: EntityId): boolean {
  return (host.entities.get(id, C.Creature)?.faction ?? '').startsWith('hostile');
}

export function nearestDwarf(host: BrainHost, at: TileIndex, radius: number): EntityId {
  // `visible` takes only the dwarves on `at`'s level: the level alone is read (T-1436).
  const found = host.readers.spatial.onLevel(at, radius, 'creature').filter((other) => isDwarf(host, other));
  for (const id of found) if (visible(host, at, id)) return id;
  return 0;
}

/** Perception: the same z-level, inside the radius, with a line of sight (`08` § Perception). */
function visible(host: BrainHost, at: TileIndex, other: EntityId): boolean {
  const to = tileOf(host, other);
  if (to < 0 || host.map.zOf(to) !== host.map.zOf(at)) return false;
  return host.readers.pathing.lineOfSight(at, to);
}

/**
 * `08` § Wild behavior: "a *threat* is any creature of a faction the species fears: for `timid`,
 * dwarves, hostiles and carnivores; for `neutral`, anything that attacked it; for `territorial`
 * and `aggressive`, nothing". An aggressive animal struck strikes back instead (`strikeBack`, T-538).
 */
export function perceivedThreats(host: BrainHost, id: EntityId): EntityId[] {
  const at = tileOf(host, id);
  if (at < 0) return [];
  const species = speciesOf(host, id);
  const temper = host.facts.temperOf(species);
  if (temper === 'territorial' || temper === 'aggressive') return [];
  if (temper === 'neutral') {
    const attacker = host.provokedBy(id);
    return attacker !== 0 && visible(host, at, attacker) ? [attacker] : [];
  }
  // 08 § Habits, `shy`: what lives beside dwarves bears them nearer.
  const radius = host.facts.habitOf(species)?.params.shy ?? host.facts.perceptionOf(species);
  const vermin = host.facts.isVermin(species);
  const out: EntityId[] = [];
  for (const other of host.readers.spatial.inRadius(at, radius, 'creature')) {
    const otherSpecies = speciesOf(host, other);
    if (otherSpecies === 0) continue;
    const scary = isDwarf(host, other) || isHostile(host, other) || host.facts.dietOf(otherSpecies) === 'carnivore' || (vermin && host.facts.isRatter(otherSpecies));
    if (!scary || other === id) continue;
    if (!visible(host, at, other)) continue;
    // 08 § Fauna: what hunts by stealth is noticed only near.
    if (host.facts.isStealthy(otherSpecies) && host.entities.has(other, C.Wild) && chebyshev(host, at, tileOf(host, other)) > STEALTH_NOTICE_RADIUS) continue;
    out.push(other);
  }
  return out;
}

/** The candidate nearest to `at` (Chebyshev distance, then ascending id), or 0. */
function nearestOf(host: BrainHost, at: TileIndex, ids: readonly EntityId[]): EntityId {
  let best: EntityId = 0;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (const id of ids) {
    const d = chebyshev(host, at, tileOf(host, id));
    if (d < bestD || (d === bestD && id < best)) {
      best = id;
      bestD = d;
    }
  }
  return best;
}

/** Whether it can come at another: beside it, or by a way it can walk. What stands across a chasm is no quarry. */
function comesTo(host: BrainHost, id: EntityId, other: EntityId): boolean {
  const at = tileOf(host, id);
  const to = tileOf(host, other);
  return at >= 0 && to >= 0 && (host.readers.pathing.reachable(at, to, movementClassOf(host, id)) || atArmsLength(host.map, host.readers.pathing, at, to));
}

/** An animal (wild or tame) within this predator pack's current prey-size limit, that it can come at. */
function isAnimalPrey(host: BrainHost, id: EntityId, other: EntityId): boolean {
  if (!host.entities.has(other, C.Wild) && !host.entities.has(other, C.Tame)) return false;
  const s = speciesOf(host, other);
  if (s === 0 || host.facts.dietOf(s) === 'carnivore' || host.facts.isVermin(s)) return false;
  const species = speciesOf(host, id);
  const singleLimit = (host.facts.sizeOf(species) * PREY_SIZE_PERMILLE) / 1000;
  const size = host.facts.sizeOf(s);
  if (size >= singleLimit * PREY_PACK_MAX_MEMBERS) return false;
  const quarryTile = tileOf(host, other);
  if (quarryTile < 0) return false;
  const radius = host.facts.perceptionOf(species);
  let members = 0;
  for (const member of [id, ...packOf(host, id)]) {
    if (!host.entities.alive(member)) continue;
    const at = tileOf(host, member);
    if (at < 0 || chebyshev(host, at, quarryTile) > radius || !visible(host, at, other)) continue;
    members += 1;
    if (members === PREY_PACK_MAX_MEMBERS) break;
  }
  return size < singleLimit * members && comesTo(host, id, other);
}

/** A dwarf it would hunt: one it can come at, and none for one that has lost its nerve (T-1623). */
function isDwarfPrey(host: BrainHost, id: EntityId, other: EntityId): boolean {
  return isDwarf(host, other) && host.entities.get(id, C.Wild)?.nerveLost === undefined && comesTo(host, id, other);
}

function isHuntQuarry(host: BrainHost, id: EntityId, target: EntityId): boolean {
  return isDwarfPrey(host, id, target) || isAnimalPrey(host, id, target);
}

/**
 * `08` § Wild behavior: a *pack* is the wild animals of one species that arrived on the map in the
 * same group (the same species and the same `arrivedTick`). The other living members, ascending id.
 */
export function packOf(host: BrainHost, id: EntityId): EntityId[] {
  const w = host.entities.get(id, C.Wild);
  const species = speciesOf(host, id);
  if (w === undefined || species === 0) return [];
  return host.entities.with(C.Wild).filter((other) => other !== id && host.entities.alive(other) &&
    speciesOf(host, other) === species && host.entities.get(other, C.Wild)?.arrivedTick === w.arrivedTick);
}

/** The quarry a hungry member of the pack is hunting (`hunt`, or an `attack` a hunt led to), or 0. */
export function packQuarry(host: BrainHost, id: EntityId): EntityId {
  for (const mate of packOf(host, id)) {
    const w = host.entities.get(mate, C.Wild);
    if (w === undefined || !w.hungry) continue;
    if (w.state !== 'hunt' && !(w.state === 'attack' && w.defendFrom === undefined)) continue;
    const quarry = host.targetOf ? host.targetOf(mate) : 0;
    if (quarry !== 0 && host.entities.alive(quarry)) return quarry;
  }
  return 0;
}

/**
 * `08` § Wild behavior, the hungry predator's quarry: the quarry its pack already hunts, if it
 * perceives it (else none); otherwise the nearest animal prey in perception, wild or tame; a dwarf
 * in perception only when no animal prey is.
 */
export function findHuntTarget(host: BrainHost, id: EntityId): EntityId {
  const at = tileOf(host, id);
  if (at < 0) return 0;
  const species = speciesOf(host, id);
  const radius = host.facts.perceptionOf(species);
  const shared = packQuarry(host, id);
  if (shared !== 0) {
    const to = tileOf(host, shared);
    return to >= 0 && chebyshev(host, at, to) <= radius && visible(host, at, shared) &&
      isHuntQuarry(host, id, shared) ? shared : 0;
  }
  const near = host.readers.spatial.inRadius(at, radius, 'creature').filter((o) => o !== id && host.entities.alive(o));
  // 08 § Habits, quarry_order: the first kind that is there, before a nearer one of a later kind.
  const habit = host.facts.habitOf(species);
  if (habit?.hooks.includes('quarry_order') === true) {
    for (const kind of habit.params.order ?? []) {
      const found = nearestOf(host, at, near.filter((o) => visible(host, at, o) &&
        (kind === 'dwarves' ? isDwarfPrey(host, id, o) : (kind === 'tame') === host.entities.has(o, C.Tame) && isAnimalPrey(host, id, o))));
      if (found !== 0) return found;
    }
    return 0;
  }
  const prey = near.filter((o) => visible(host, at, o) && isAnimalPrey(host, id, o));
  if (prey.length > 0) return nearestOf(host, at, prey);
  return nearestOf(host, at, near.filter((o) => isDwarfPrey(host, id, o) && visible(host, at, o)));
}

/** "sleep if it is the species' rest time (night for diurnal, day for nocturnal)". */
export function isRestTime(host: BrainHost, species: number): boolean {
  return host.facts.isNocturnal(species) === host.isDaylight();
}

/** A grass tile within `radius` on the animal's level, nearest first, or -1. */
export function grassNear(host: BrainHost, at: TileIndex, radius: number, skip?: (tile: TileIndex) => boolean): TileIndex {
  const map = host.map;
  const x = map.xOf(at);
  const y = map.yOf(at);
  const z = map.zOf(at);
  let best = -1;
  let bestD = radius + 1;
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (!map.inBounds(x + dx, y + dy, z)) continue;
      const i = map.index(x + dx, y + dy, z);
      if (!map.hasFlag(i, TileFlag.Grass)) continue;
      if (map.hasFlag(i, TileFlag.Snow)) continue;
      if (skip !== undefined && skip(i)) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      if (d >= bestD) continue;
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** 17 § Consciousness: it lies unconscious, and does nothing. */
export function senseless(host: Pick<BrainHost, 'entities'>, id: EntityId): boolean {
  return host.entities.get(id, C.Body)?.conscious === false;
}

export function isEdgeTile(map: Map3D, i: TileIndex): boolean {
  const x = map.xOf(i);
  const y = map.yOf(i);
  return x === 0 || y === 0 || x === map.w - 1 || y === map.h - 1;
}

/** The nearest map-edge tile on the animal's level, in a straight line, that it can reach (T-427), or -1. */
export function edgeTile(host: BrainHost, id: EntityId): TileIndex {
  const map = host.map;
  const at = tileOf(host, id);
  if (at < 0) return -1;
  const cls = movementClassOf(host, id);
  const x = map.xOf(at);
  const y = map.yOf(at);
  const z = map.zOf(at);
  const candidates: TileIndex[] = [map.index(0, y, z), map.index(map.w - 1, y, z), map.index(x, 0, z), map.index(x, map.h - 1, z)];
  let best = -1;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (const c of candidates) {
    if (!host.readers.pathing.passable(c, cls)) continue;
    const d = Math.max(Math.abs(map.xOf(c) - x), Math.abs(map.yOf(c) - y));
    if (d >= bestD || !host.readers.pathing.reachable(at, c, cls)) continue;
    bestD = d;
    best = c;
  }
  return best;
}

/** An edge tile within the animal's perception (`flee` turns into `leave`). */
export function edgeWithinPerception(host: BrainHost, id: EntityId): boolean {
  const map = host.map;
  const at = tileOf(host, id);
  if (at < 0) return false;
  const r = host.facts.perceptionOf(speciesOf(host, id));
  const x = map.xOf(at);
  const y = map.yOf(at);
  return x <= r || y <= r || x >= map.w - 1 - r || y >= map.h - 1 - r;
}

/** `creature-brains.md` `flee`: the sampled tile that maximises the distance to the threats. */
export function fleeTile(host: BrainHost, id: EntityId, threats: readonly EntityId[]): TileIndex {
  const map = host.map;
  const at = tileOf(host, id);
  if (at < 0 || threats.length === 0) return -1;
  const cls = movementClassOf(host, id);
  const x = map.xOf(at);
  const y = map.yOf(at);
  const z = map.zOf(at);
  const spots = threats.map((t) => tileOf(host, t)).filter((t) => t >= 0);
  let best = -1;
  let bestScore = -1;
  for (let d = 0; d < FLEE_SAMPLE_DIRECTIONS; d += 1) {
    const dir = DIRECTIONS[d] as readonly [number, number];
    for (let step = 1; step <= FLEE_SAMPLE_STEPS; step += 1) {
      const nx = x + dir[0] * step;
      const ny = y + dir[1] * step;
      if (!map.inBounds(nx, ny, z)) break;
      const i = map.index(nx, ny, z);
      if (!host.readers.pathing.passable(i, cls)) break;
      let score = 0;
      for (const s of spots) score += Math.max(Math.abs(map.xOf(s) - nx), Math.abs(map.yOf(s) - ny));
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
  }
  return best;
}

/** The middle tile of a chunk, the anchor `Wild.homeChunk` stands for. */
export function chunkCentre(map: Map3D, chunk: number): TileIndex {
  const perLevel = map.chunksPerRow * map.chunksPerCol;
  if (chunk < 0 || chunk >= perLevel * map.d) return -1;
  const z = Math.floor(chunk / perLevel);
  const rest = chunk % perLevel;
  const x = Math.min(map.w - 1, (rest % map.chunksPerRow) * CHUNK_SIZE + (CHUNK_SIZE >> 1));
  const y = Math.min(map.h - 1, Math.floor(rest / map.chunksPerRow) * CHUNK_SIZE + (CHUNK_SIZE >> 1));
  return map.index(x, y, z);
}

/** A random walkable tile within `WANDER_RADIUS` of the home chunk, or -1. */
export function wanderTile(host: BrainHost, id: EntityId, home: number): TileIndex {
  const map = host.map;
  const at = tileOf(host, id);
  if (at < 0) return -1;
  const cls = movementClassOf(host, id);
  const centre = chunkCentre(map, home);
  const anchor = centre < 0 ? at : centre;
  const x = map.xOf(anchor);
  const y = map.yOf(anchor);
  const z = map.zOf(at);
  for (let tries = 0; tries < 8; tries += 1) {
    const nx = x + host.rng.int(-WANDER_RADIUS, WANDER_RADIUS);
    const ny = y + host.rng.int(-WANDER_RADIUS, WANDER_RADIUS);
    if (!map.inBounds(nx, ny, z)) continue;
    const i = map.index(nx, ny, z);
    if (host.readers.pathing.passable(i, cls)) return i;
  }
  return -1;
}

function walk(host: BrainHost, ctx: TickContext, id: EntityId, target: TileIndex): 'pending' | 'moving' | 'arrived' | 'unreachable' {
  const movement = host.movement;
  if (movement === null || target < 0) return 'unreachable';
  if (tileOf(host, id) === target) return 'arrived';
  return movement.walkTo(id, target, 'wander', ctx);
}

/** How near a dwarf comes before a `territorial` animal drives it off: `TERRITORY_RADIUS`, or its habit's `ground` (a charge needs room). */
function groundOf(host: BrainHost, species: number): number {
  return host.facts.habitOf(species)?.params.ground ?? TERRITORY_RADIUS;
}

/** How near a dwarf comes before an animal goes for it: a `territorial` one's ground, `APPROACH_RADIUS` for an `aggressive` one; 0 for any other, and for one that has lost its nerve (T-1623). */
function provokeRadiusOf(host: BrainHost, species: number, w: Wild): number {
  const temper = host.facts.temperOf(species);
  if (w.nerveLost !== undefined) return 0;
  return temper === 'territorial' ? groundOf(host, species) : temper === 'aggressive' ? APPROACH_RADIUS : 0;
}

/** One think of a wild animal; the caller writes the returned record back. */
export function thinkWild(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): Wild {
  const next: Wild = { ...w, lastThinkTick: ctx.tick };
  const species = speciesOf(host, id);
  const at = tileOf(host, id);
  if (at < 0) return next;
  const temper = host.facts.temperOf(species);
  const threats = perceivedThreats(host, id);
  // 13 creates the corpse during death dispatch; CorpseCreated arrives next tick.
  if (next.pendingMeal !== undefined) return next;
  // 08 § Habits: whatever took it from its errand, it drops what it carried.
  if (next.forage !== undefined && next.state !== 'forage') host.foraging?.giveUp(ctx, host, id, next);
  if (next.work !== undefined && next.state !== 'work') delete next.work;
  if (next.mealId !== undefined && ['idle', 'wander', 'hunt'].includes(next.state)) {
    next.state = 'eat'; next.stateUntil = 0;
    host.setTarget(id, 0); host.movement?.stopWalking(id);
  }

  // Ground away from the fortress (T-446): a territorial animal moves its home off the fortress, or leaves.
  if (temper === 'territorial' && host.homeAwayFromFortress !== undefined && host.facts.row(species)?.cavern === undefined &&
      (next.state === 'idle' || next.state === 'graze' || next.state === 'wander' || next.state === 'sleep')) {
    const home = host.homeAwayFromFortress(next.homeChunk);
    if (home < 0) {
      delete next.defendFrom; delete next.unseenSince;
      next.state = 'leave';
      host.movement?.stopWalking(id);
      walk(host, ctx, id, edgeTile(host, id));
      return next;
    }
    if (home !== next.homeChunk) {
      next.homeChunk = home;
      delete next.defendFrom; delete next.unseenSince;
      next.state = 'wander';
      next.stateUntil = ctx.tick + WANDER_TIMEOUT_TICKS;
      host.movement?.stopWalking(id);
      walk(host, ctx, id, wanderTile(host, id, home));
      return next;
    }
  }

  host.foraging?.watch(host, ctx, id, next);
  switch (next.state as WildState) {
    case 'idle': {
      if (threats.length > 0) {
        startFlee(host, ctx, id, next, threats);
        break;
      }
      if (temper === 'aggressive' && host.facts.dietOf(species) === 'carnivore' && next.hungry) {
        const huntTarget = findHuntTarget(host, id);
        if (huntTarget !== 0) {
          next.state = 'hunt';
          host.setTarget(id, huntTarget);
          break;
        }
      }
      // "for `territorial`, … any dwarf within `TERRITORY_RADIUS` triggers `attack`"; an
      // aggressive animal "ignores dwarves unless approached within 3 tiles".
      const provokeRadius = provokeRadiusOf(host, species, next);
      if (provokeRadius > 0) {
        const dwarf = nearestDwarf(host, at, provokeRadius);
        if (dwarf !== 0) {
          next.state = 'attack';
          next.defendFrom = at;
          host.setTarget(id, dwarf);
          break;
        }
      }
      if (next.cross !== undefined && !isRestTime(host, species)) {
        next.state = 'cross';
        break;
      }
      if (host.foraging?.start(host, ctx, id, next) === true || host.works?.start(host, ctx, id, next) === true) break;
      if (ctx.tick < next.stateUntil) break;
      if (isRestTime(host, species)) {
        next.state = 'sleep';
        next.stateUntil = ctx.tick + SLEEP_TICKS;
        break;
      }
      const grass = host.facts.dietOf(species) === 'grazer' ? grassNear(host, at, GRAZE_SEARCH_RADIUS) : -1;
      if (grass >= 0) {
        next.state = 'graze';
        next.stateUntil = ctx.tick + GRAZE_TICKS + IDLE_MAX_TICKS;
        walk(host, ctx, id, grass);
        break;
      }
      next.state = 'wander';
      next.stateUntil = ctx.tick + WANDER_TIMEOUT_TICKS;
      walk(host, ctx, id, wanderTile(host, id, next.homeChunk));
      break;
    }
    case 'graze': {
      if (threats.length > 0) {
        startFlee(host, ctx, id, next, threats);
        break;
      }
      // Snow may have covered the grass while the grazer walked to it: snowed grass cannot be eaten (08), so it looks again.
      if (host.map.hasFlag(at, TileFlag.Grass) && !host.map.hasFlag(at, TileFlag.Snow)) {
        host.grazed(at);
        toIdle(host, ctx, id, next);
        break;
      }
      const grass = grassNear(host, at, GRAZE_SEARCH_RADIUS);
      if (grass < 0 || ctx.tick >= next.stateUntil || walk(host, ctx, id, grass) === 'unreachable') toIdle(host, ctx, id, next);
      break;
    }
    case 'wander': {
      if (threats.length > 0) {
        startFlee(host, ctx, id, next, threats);
        break;
      }
      const target = host.movement?.walkTarget(id) ?? -1;
      if (ctx.tick >= next.stateUntil || target < 0 || walk(host, ctx, id, target) !== 'moving') toIdle(host, ctx, id, next);
      break;
    }
    case 'forage': {
      // 08 § Habits: a habit never overrides flight, nor a temper: what would flee flees, what would attack attacks.
      const provokeRadius = provokeRadiusOf(host, species, next);
      const dwarf = provokeRadius > 0 ? nearestDwarf(host, at, provokeRadius) : 0;
      if (threats.length > 0) {
        host.foraging?.giveUp(ctx, host, id, next);
        startFlee(host, ctx, id, next, threats);
      } else if (dwarf !== 0) {
        host.foraging?.giveUp(ctx, host, id, next);
        host.movement?.stopWalking(id);
        next.state = 'attack';
        next.defendFrom = at;
        host.setTarget(id, dwarf);
      } else if (host.foraging?.think(host, ctx, id, next) !== true) toIdle(host, ctx, id, next);
      break;
    }
    case 'work': {
      if (threats.length > 0) {
        delete next.work;
        startFlee(host, ctx, id, next, threats);
      } else if (host.works?.think(host, ctx, id, next) !== true) {
        delete next.work;
        toIdle(host, ctx, id, next);
      }
      break;
    }
    case 'cross': {
      if (threats.length > 0) startFlee(host, ctx, id, next, threats);
      else if (next.cross === undefined || isRestTime(host, species)) toIdle(host, ctx, id, next);
      else if (crossing(host, ctx, id, next) === 'over') {
        delete next.cross;
        next.state = 'leave';
        host.movement?.stopWalking(id);
      }
      break;
    }
    case 'flee': {
      const edge = edgeToFleeTo(host, id);
      if (edge >= 0) {
        next.state = 'leave';
        walk(host, ctx, id, edge);
        break;
      }
      if (threats.length === 0) {
        if (ctx.tick >= next.stateUntil) toIdle(host, ctx, id, next);
        break;
      }
      next.stateUntil = ctx.tick + FLEE_TICKS;
      walk(host, ctx, id, fleeTile(host, id, threats));
      break;
    }
    case 'hunt': {
      if (!next.hungry) {
        // The pack's kill ended the hunger (index.ts).
        toIdle(host, ctx, id, next);
        host.setTarget(id, 0);
        break;
      }
      let target = host.targetOf ? host.targetOf(id) : 0;
      if (target === 0 || !host.entities.alive(target)) {
        target = findHuntTarget(host, id);
      }
      if (target === 0 || !host.entities.alive(target) || !isHuntQuarry(host, id, target)) {
        toIdle(host, ctx, id, next);
        host.setTarget(id, 0);
        break;
      }
      host.setTarget(id, target);
      const to = tileOf(host, target);
      if (to < 0 || host.map.zOf(to) !== host.map.zOf(at)) {
        toIdle(host, ctx, id, next);
        host.setTarget(id, 0);
        break;
      }
      if (atArmsLength(host.map, host.readers.pathing, at, to)) {
        next.state = 'attack';
      } else {
        walk(host, ctx, id, to);
      }
      break;
    }
    case 'attack': {
      if (woundedToFlee(host, id)) {
        const currentTarget = host.targetOf ? host.targetOf(id) : 0;
        host.setTarget(id, 0);
        startFlee(host, ctx, id, next, currentTarget !== 0 ? [currentTarget] : threats);
        break;
      }
      const target = host.targetOf ? host.targetOf(id) : 0;
      if (target === 0 || !host.entities.alive(target)) {
        // "the animal returns to `idle` when the target dies" (a kill ends the hunger: index.ts).
        toIdle(host, ctx, id, next);
        host.setTarget(id, 0);
        break;
      }
      if (next.hungry && next.defendFrom === undefined && !isHuntQuarry(host, id, target)) {
        toIdle(host, ctx, id, next);
        host.setTarget(id, 0);
        break;
      }
      // An attack loaded from before the field existed: a fed animal was defending where it stands.
      if (next.defendFrom === undefined && !next.hungry) next.defendFrom = at;
      const to = tileOf(host, target);
      if (next.defendFrom !== undefined) {
        // A defending animal drives the intruder out and leaves a beaten one alone.
        const from = next.defendFrom;
        const radius = temper === 'aggressive' ? APPROACH_RADIUS : groundOf(host, species);
        const out = host.map.zOf(to) !== host.map.zOf(from) || chebyshev(host, to, from) > radius;
        if (out || host.entities.get(target, C.Body)?.conscious === false) {
          host.setTarget(id, 0);
          breakOff(host, ctx, id, next);
          break;
        }
      }
      // 08 § Wild behavior: a fight in which no blow has done damage for `HARMLESS_FIGHT_TICKS` (16)
      // is let go, as a beaten intruder is: neither side can hurt the other (a wooden sword against a
      // badger's bites on plate).
      if ((host.harmlessFor?.(id) ?? 0) >= HARMLESS_FIGHT_TICKS) {
        host.setTarget(id, 0);
        breakOff(host, ctx, id, next);
        break;
      }
      const seen = to >= 0 && host.map.zOf(to) === host.map.zOf(at) &&
        chebyshev(host, to, at) <= host.facts.perceptionOf(species) && visible(host, at, target);
      if (seen) delete next.unseenSince;
      else {
        next.unseenSince ??= ctx.tick;
        if (ctx.tick - next.unseenSince >= ATTACK_PERCEPTION_GRACE_TICKS) {
          toIdle(host, ctx, id, next); host.setTarget(id, 0); break;
        }
      }
      host.setTarget(id, target);
      break;
    }
    case 'eat': {
      const meal = next.mealId;
      const pos = meal === undefined ? undefined : host.entities.get(meal, C.Position);
      if (meal === undefined || pos === undefined || !host.entities.has(meal, C.Corpse)) {
        delete next.mealId; toIdle(host, ctx, id, next); break;
      }
      const mealTile = host.map.index(pos.x, pos.y, pos.z);
      if (at !== mealTile) {
        next.stateUntil = 0;
        if (walk(host, ctx, id, mealTile) === 'unreachable') {
          delete next.mealId; toIdle(host, ctx, id, next);
        }
      } else if (next.stateUntil === 0) {
        host.movement?.stopWalking(id);
        next.stateUntil = ctx.tick + EAT_CORPSE_TICKS;
      } else if (ctx.tick >= next.stateUntil) {
        // 08 § Habits, What is said: a dwarf's body eaten is told by name.
        const body = host.entities.get(meal, C.Corpse);
        if (body !== undefined && body.dwarfName !== null) {
          ctx.emit({ type: 'HabitActed', id, species: host.facts.idOf(speciesOf(host, id)), habit: 'hunt', act: 'eat', count: 1, tile: mealTile, of: host.facts.idOf(body.species), name: body.dwarfName, told: 'eaten' });
        }
        ctx.world.services.items?.consume(meal, 1);
        delete next.mealId; toIdle(host, ctx, id, next);
      }
      break;
    }
    case 'sleep': {
      // A sleeper struck wakes at once, on the strike's AttackResolved (wakeStruck, T-535); a
      // missed attack on it or a fight near it may wake it there too (T-540, index.ts).
      if (threats.length > 0) {
        startFlee(host, ctx, id, next, threats);
        break;
      }
      if (ctx.tick >= next.stateUntil) {
        toIdle(host, ctx, id, next);
        break;
      }
      // T-540: it listens for dwarves near it once every NOISE_LISTEN_TICKS (a sleeper near a
      // dwarf thinks every tick); a dwarf in metal armour is louder.
      if ((ctx.tick + id) % NOISE_LISTEN_TICKS === 0) {
        const dwarf = noisyDwarf(host, at, next);
        if (dwarf !== 0) return wakeToNoise(host, ctx, id, next, dwarf);
      }
      break;
    }
    case 'leave': {
      // One saved on its way out before it was kept from leaving stays after all.
      if (host.facts.isOnly(species)) { toIdle(host, ctx, id, next); break; }
      // The edge tile chosen for this leave is kept while the walk to it lasts (T-427): picked again
      // from each tile, the nearest edge changed with the animal's row, and where the way winds the
      // animal walked to and fro between two edge tiles.
      const walking = host.movement?.walkTarget(id) ?? -1;
      const edge = walking >= 0 && isEdgeTile(host.map, walking) ? walking : edgeTile(host, id);
      if (edge < 0) {
        // T-1868: with no way out it is gone where it is, but not before a dwarf's eyes: there it runs from him, or stays.
        if (nearestDwarf(host, at, NEAR_DWARF_RADIUS) === 0) host.despawn(id);
        else if (threats.length > 0) startFlee(host, ctx, id, next, threats);
        break;
      }
      if (walk(host, ctx, id, edge) === 'arrived' || isEdgeTile(host.map, at)) host.despawn(id);
      break;
    }
    default:
      toIdle(host, ctx, id, next);
      break;
  }
  return next;
}

/** The states in which an `aggressive` animal that is struck awake strikes back (T-538). */
const STRIKE_BACK_STATES: readonly string[] = Object.freeze(['idle', 'graze', 'wander', 'eat', 'forage', 'work']);

/**
 * `08` § Wild behavior (T-538): an `aggressive` animal fears no attacker. Struck (any outcome)
 * while it is awake and not already fighting, hunting, fleeing or leaving (`idle`, `graze`,
 * `wander`, `eat`), it attacks the striker back: a defending attack whose ground is the tile the
 * striker stood on, so it charges an archer and lets go of one that runs more than
 * `APPROACH_RADIUS` from where it shot. Below a species' own flee percent it flees the striker
 * instead. Any other record is returned unchanged.
 */
export function strikeBack(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, striker: EntityId): Wild {
  if (!STRIKE_BACK_STATES.includes(w.state)) return w;
  const species = speciesOf(host, id);
  const temper = host.facts.temperOf(species);
  if (striker === 0 || striker === id || !host.entities.alive(striker)) return w;
  const at = tileOf(host, id);
  if (at < 0) return w;
  // T-1623: a territorial one that has lost its nerve minds nobody on its ground but who strikes it there.
  const stung = temper === 'territorial' && w.nerveLost !== undefined && chebyshev(host, at, tileOf(host, striker)) <= groundOf(host, species);
  if (temper !== 'aggressive' && !stung) return w;
  const next: Wild = { ...w };
  host.movement?.stopWalking(id);
  if (woundedToFlee(host, id)) {
    host.setTarget(id, 0);
    startFlee(host, ctx, id, next, [striker]);
    return next;
  }
  const from = tileOf(host, striker);
  next.state = 'attack';
  next.defendFrom = from >= 0 ? from : at;
  delete next.unseenSince;
  host.setTarget(id, striker);
  return next;
}

/**
 * `08` § Wild behavior: wounded animals (blood below the species' `flee` percent, defaulting to
 * 16's `FLEE_BLOOD_PERCENT`) flee unless `aggressive` (a species percent applies to any temper).
 */
export function woundedToFlee(host: BrainHost, id: EntityId): boolean {
  const species = speciesOf(host, id);
  const body = host.entities.get(id, C.Body);
  const fleeThresh = host.facts.fleeBloodPercentOf(species) ?? (host.facts.temperOf(species) === 'aggressive' ? null : FLEE_BLOOD_PERCENT);
  if (!body || body.maxBlood <= 0 || fleeThresh === null) return false;
  return (body.blood / body.maxBlood) * 100 < fleeThresh;
}

/**
 * `08` § Wild behavior, `sleep` (T-535): an animal struck in its sleep wakes at once. Below its
 * flee percent it flees the striker (an aggressive one only below a percent of its own), as in
 * `attack`; a territorial one defends against the striker from its own tile, as `idle`'s provoke
 * rule starts a defence; an aggressive one attacks back as `strikeBack` does (T-538); any other
 * wakes to `idle` with no wait, where its threats decide (none, at rest time: it sleeps again).
 * Called on a `hit` `AttackResolved` against the animal; a record not in `sleep` is returned unchanged.
 */
export function wakeStruck(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, striker: EntityId): Wild {
  if (w.state !== 'sleep') return w;
  const next: Wild = { ...w };
  const at = tileOf(host, id);
  const temper = host.facts.temperOf(speciesOf(host, id));
  if (woundedToFlee(host, id)) {
    host.setTarget(id, 0);
    startFlee(host, ctx, id, next, striker !== 0 ? [striker] : []);
  } else if (at >= 0 && striker !== 0 && striker !== id && host.entities.alive(striker) &&
      (temper === 'territorial' || temper === 'aggressive')) {
    // T-538: an aggressive one attacks back as when struck awake, defending the striker's tile.
    const from = temper === 'aggressive' ? tileOf(host, striker) : at;
    next.state = 'attack';
    next.defendFrom = from >= 0 ? from : at;
    delete next.unseenSince;
    host.setTarget(id, striker);
  } else {
    // Awake at once, with no idle wait: at its next think its threats decide, and with none it
    // goes back to sleep if it is still its rest time.
    delete next.defendFrom; delete next.unseenSince;
    next.state = 'idle';
    next.stateUntil = ctx.tick;
  }
  return next;
}

/**
 * `08` § Wild behavior, `sleep` (T-540): a heavy sleeper or not, from the creature's id alone, so
 * the choice moves no stream. About `HEAVY_SLEEPER_PERMILLE` in a thousand are.
 */
export function isHeavySleeperId(id: EntityId): boolean {
  return splitmix32(id ^ 0x5133_9e7d)() % 1000 < HEAVY_SLEEPER_PERMILLE;
}

/**
 * `08` § Wild behavior, `sleep` (T-540): the chance in permille that a sleeper wakes from a noise of
 * `loudness` (its chance one tile away) `distance` tiles from it. It falls by a quarter of the
 * loudness a tile, to 0 beyond `NOISE_RADIUS`; distance 0 (an attack on the sleeper) is as loud as 1.
 * A heavy sleeper's chance is a `HEAVY_SLEEPER_NOISE_DIVISOR`th of it.
 */
export function noiseWakeChance(loudness: number, distance: number, heavy: boolean): number {
  if (distance > NOISE_RADIUS) return 0;
  const near = Math.floor((loudness * (NOISE_RADIUS + 1 - Math.max(1, distance))) / NOISE_RADIUS);
  return heavy ? Math.floor(near / HEAVY_SLEEPER_NOISE_DIVISOR) : near;
}

/** Whether a sleeper hears a noise and wakes: one draw on the animals' stream, only when the chance is above 0. */
export function hearsNoise(host: BrainHost, w: Wild, loudness: number, distance: number): boolean {
  const chance = noiseWakeChance(loudness, distance, w.heavySleeper === true);
  return chance > 0 && host.rng.chance(chance);
}

/** The first dwarf (ascending id) within `NOISE_RADIUS` on the sleeper's level whose noise wakes it, or 0. */
function noisyDwarf(host: BrainHost, at: TileIndex, w: Wild): EntityId {
  const z = host.map.zOf(at);
  for (const other of host.readers.spatial.inRadius(at, NOISE_RADIUS, 'creature')) {
    if (!isDwarf(host, other) || host.entities.get(other, C.Body)?.conscious === false) continue;
    const to = tileOf(host, other);
    if (to < 0 || host.map.zOf(to) !== z) continue;
    const loudness = host.wearsMetal?.(other) === true ? NOISE_DWARF_METAL_PERMILLE : NOISE_DWARF_PERMILLE;
    if (hearsNoise(host, w, loudness, chebyshev(host, at, to))) return other;
  }
  return 0;
}

/**
 * `08` § Wild behavior, `sleep` (T-540): a sleeper woken by a noise that is not an attack on it.
 * Below its flee percent it flees the noise's maker, as a struck sleeper does; any other wakes to
 * `idle` with the ordinary idle wait, where its next think decides: a territorial one defends
 * against a dwarf within `TERRITORY_RADIUS`, an aggressive one within `APPROACH_RADIUS`, a timid one
 * flees what it sees, and with nothing to do it sleeps again after the wait if it is still its rest
 * time. A record not in `sleep` is returned unchanged.
 */
export function wakeToNoise(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, source: EntityId): Wild {
  if (w.state !== 'sleep') return w;
  const next: Wild = { ...w };
  if (source !== 0 && woundedToFlee(host, id)) {
    host.setTarget(id, 0);
    startFlee(host, ctx, id, next, [source]);
  } else {
    toIdle(host, ctx, id, next);
  }
  return next;
}

/**
 * T-540: a fight's noise at `at` (the struck creature's tile): each wild sleeper within
 * `NOISE_RADIUS` on its level, but the two fighters, may wake (ascending id). Returns the sleepers
 * woken with their new records; the caller writes them.
 */
export function fightNoise(host: BrainHost, ctx: TickContext, at: TileIndex, loudness: number, fighters: readonly EntityId[], source: EntityId): [EntityId, Wild][] {
  const out: [EntityId, Wild][] = [];
  if (at < 0) return out;
  const z = host.map.zOf(at);
  for (const other of host.readers.spatial.inRadius(at, NOISE_RADIUS, 'creature')) {
    if (fighters.includes(other)) continue;
    const w = host.entities.get(other, C.Wild);
    if (w === undefined || w.state !== 'sleep' || host.entities.get(other, C.Creature)?.cagedIn) continue;
    const to = tileOf(host, other);
    if (to < 0 || host.map.zOf(to) !== z) continue;
    if (!hearsNoise(host, w, loudness, chebyshev(host, at, to))) continue;
    out.push([other, wakeToNoise(host, ctx, other, w, source)]);
  }
  return out;
}

function chebyshev(host: BrainHost, a: TileIndex, b: TileIndex): number {
  const map = host.map;
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
}

/** A defending animal lets go and wanders; a `wander` ignores dwarves until it ends. */
function breakOff(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): void {
  delete w.defendFrom;
  delete w.unseenSince;
  w.state = 'wander';
  w.stateUntil = ctx.tick + WANDER_TIMEOUT_TICKS;
  host.movement?.stopWalking(id);
  walk(host, ctx, id, wanderTile(host, id, w.homeChunk));
}

function toIdle(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): void {
  delete w.defendFrom;
  delete w.unseenSince;
  w.state = 'idle';
  w.stateUntil = ctx.tick + host.rng.int(IDLE_MIN_TICKS, IDLE_MAX_TICKS);
  host.movement?.stopWalking(id);
}

/**
 * The edge tile that one that runs with an edge in sight makes for, off the map; -1 when it can come to none and runs on
 * (T-1868), and for vermin, which lives here (08 § Vermin), and the one of its kind (the pale hart).
 */
function edgeToFleeTo(host: BrainHost, id: EntityId): TileIndex {
  const species = speciesOf(host, id);
  if (host.facts.isVermin(species) || host.facts.isOnly(species) || !edgeWithinPerception(host, id)) return -1;
  return edgeTile(host, id);
}

export function startFlee(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, threats: readonly EntityId[]): void {
  const from = threats.length > 0 ? (threats[0] as EntityId) : 0;
  delete w.defendFrom;
  delete w.unseenSince;
  ctx.emit({ type: 'CreatureFled', id, from });
  const edge = edgeToFleeTo(host, id);
  if (edge >= 0) {
    w.state = 'leave';
    walk(host, ctx, id, edge);
    return;
  }
  w.state = 'flee';
  w.stateUntil = ctx.tick + FLEE_TICKS;
  walk(host, ctx, id, fleeTile(host, id, threats));
}

/** The per-tick entry point (`creature-brains.md` `tickAnimal`). */
export function tickAnimal(host: BrainHost, ctx: TickContext, id: EntityId): void {
  const w = host.entities.get(id, C.Wild);
  if (w === undefined || senseless(host, id)) return;
  const deadlineDue = (w.state === 'eat' && w.stateUntil > 0 && ctx.tick >= w.stateUntil) ||
    (w.state === 'attack' && w.unseenSince !== undefined && ctx.tick >= w.unseenSince + ATTACK_PERCEPTION_GRACE_TICKS);
  if (deadlineDue || ctx.tick >= w.lastThinkTick + thinkInterval(host, id)) {
    host.entities.add(id, C.Wild, thinkWild(host, ctx, id, w));
  }
  host.movement?.moveAlongPath(id, ctx);
}

/** The event an animal that walked off the map leaves behind. */
export function animalLeftEvent(id: EntityId, species: string): GameEvent {
  return { type: 'AnimalLeft', id, species } as GameEvent;
}

/** `APPROACH_RADIUS` is re-exported so the table-driven state test can name it. */
export { APPROACH_RADIUS };
