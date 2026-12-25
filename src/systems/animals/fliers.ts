/**
 * The fliers' brain: `02-systems/08-animals-and-domestication.md` § Fliers, over 22's `flier` class
 * (`22-pathfinding-and-spatial.md` § Flight).
 *
 * ```
 * thinkFlier(id):                       // in place of thinkWild for a creature of the flier class
 *   below its flee percent: a roost flier flees to its roost, any other leaves the map
 *   leave:  fly to the nearest edge tile; despawn on arrival
 *   flee:   flit away from what startled it until stateUntil, then idle
 *   attack: a dive (16 drives it to its target and strikes); it ends at its first blow that lands, at
 *           swoopUntil, or when the target is down, gone indoors (a surface flier) or out of sight:
 *           then it circles again (wander) and rests SWOOP_REST_TICKS before the next
 *   sleep:  a cave bat startles (the colony with it) when a threat it could reach or sees comes within BAT_STARTLE_RADIUS;
 *           at the end of its rest time it wakes; a roost flier wakes hungry
 *   else:   rest time: a roost flier flies to its roost and sleeps there; a surface one sleeps where it is.
 *           A timid flier startled flees. A hungry predator rested from its last swoop picks the
 *           nearest quarry it sees within SWOOP_RADIUS (under the open sky for a surface flier) and
 *           dives (attack). Else it flits (a roost flier, about its roost) or circles (a surface one,
 *           about its home) to a tile of its own; a flitting bat may foul the floor where it stops.
 * ```
 *
 * The brain writes `Wild` and the mover's path, sets 16's target for a dive and emits `FlierSwooped`
 * for a flier's first dive at a fortress creature; 16 does the rest.
 */

import { C, type Wild } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { groundUnder } from '@core/movement';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import {
  BAT_GUANO_PERMILLE,
  BAT_STARTLE_RADIUS,
  BAT_STARTLE_TICKS,
  CIRCLE_RADIUS,
  FLIT_RADIUS,
  IDLE_MAX_TICKS,
  IDLE_MIN_TICKS,
  SLEEP_TICKS,
  SOAR_LEVELS,
  SWOOP_RADIUS,
  SWOOP_REST_TICKS,
  SWOOP_SIZE_PERCENT,
  SWOOP_TICKS,
  SWOOPS_BEFORE_LEAVING,
  WANDER_TIMEOUT_TICKS,
} from './constants';
import { chunkCentre, edgeTile, isDwarf, isEdgeTile, isRestTime, movementClassOf, senseless, thinkInterval, tileOf, woundedToFlee, type BrainHost } from './brain';

/** A creature of 22's `flier` class. */
export function isFlier(host: Pick<BrainHost, 'entities'>, id: EntityId): boolean {
  return host.entities.get(id, C.Motion)?.movementClass === 'flier';
}

function speciesOf(host: BrainHost, id: EntityId): number {
  return host.entities.get(id, C.Creature)?.species ?? 0;
}

/** A species of the roost colonies (`creatures.md` § Roost colonies): it lives at a roost, not on the surface. */
export function roostsAt(host: Pick<BrainHost, 'facts'>, species: number): boolean {
  return host.facts.row(species)?.roost !== undefined;
}

function chebyshev3(host: BrainHost, a: TileIndex, b: TileIndex): number {
  const map = host.map;
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)), Math.abs(map.zOf(a) - map.zOf(b)));
}

function walk(host: BrainHost, ctx: TickContext, id: EntityId, target: TileIndex, urgency: 'wander' | 'flee' = 'wander'): 'pending' | 'moving' | 'arrived' | 'unreachable' {
  const movement = host.movement;
  if (movement === null || target < 0) return 'unreachable';
  if (tileOf(host, id) === target) return 'arrived';
  return movement.walkTo(id, target, urgency, ctx);
}

/**
 * `08` § Fliers: a tile to fly to next: a roost flier's within `FLIT_RADIUS` of its roost on the roost's
 * level, a surface flier's `SOAR_LEVELS` over the ground (under the open sky) within `CIRCLE_RADIUS` of its home. -1 after eight tries find none.
 */
export function flightTile(host: BrainHost, id: EntityId, w: Wild): TileIndex {
  const map = host.map;
  const at = tileOf(host, id);
  if (at < 0) return -1;
  const roost = w.roost !== undefined && map.validIndex(w.roost) ? w.roost : -1;
  const home = roost >= 0 ? roost : chunkCentre(map, w.homeChunk);
  const anchor = home < 0 ? at : home;
  const radius = roost >= 0 ? FLIT_RADIUS : CIRCLE_RADIUS;
  for (let tries = 0; tries < 8; tries += 1) {
    const x = map.xOf(anchor) + host.rng.int(-radius, radius);
    const y = map.yOf(anchor) + host.rng.int(-radius, radius);
    const ground = map.columnSurfaceZ(x, y);
    const z = roost >= 0 ? map.zOf(roost) : Math.min(map.d - 1, ground + SOAR_LEVELS);
    if (z < 0 || ground < 0 || !map.inBounds(x, y, z)) continue;
    const i = map.index(x, y, z);
    if (roost < 0 && !map.hasFlag(i, TileFlag.Outdoor)) continue;
    if (host.readers.pathing.passable(i, 'flier')) return i;
  }
  return -1;
}

/**
 * What frightens a timid flier: a dwarf, a hostile or a carnivore within `BAT_STARTLE_RADIUS` (any
 * level) that could reach it or that it sees: one that may walk to the ground under it, or in its line
 * of sight (22). Rock between them is a wall to its ears too: a creature sealed in a pocket under the
 * roost does not stir it (T-1475).
 */
export function startledBy(host: BrainHost, id: EntityId): EntityId {
  const at = tileOf(host, id);
  if (at < 0) return 0;
  let best = 0;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (const other of host.readers.spatial.inRadius(at, BAT_STARTLE_RADIUS, 'creature')) {
    if (other === id || !host.entities.alive(other)) continue;
    const creature = host.entities.get(other, C.Creature);
    if (creature === undefined || creature.bodiless === true || host.entities.get(other, C.Body)?.conscious === false) continue;
    const scary = (host.entities.has(other, C.Brain) && creature.faction === 'fortress') || creature.faction.startsWith('hostile') ||
      creature.faction === 'deep' || (host.facts.dietOf(creature.species) === 'carnivore' && !isFlier(host, other));
    if (!scary) continue;
    const there = tileOf(host, other);
    if (there < 0 || !couldReach(host, at, other, there)) continue;
    const d = chebyshev3(host, at, there);
    if (d < bestD || (d === bestD && other < best)) {
      best = other;
      bestD = d;
    }
  }
  return best;
}

/**
 * T-1475: whether a creature at `there` could reach a timid flier at `at` or is seen by it: it may
 * walk (by its own class) to the ground under the flier, or the flier has it in its line of sight.
 */
function couldReach(host: BrainHost, at: TileIndex, other: EntityId, there: TileIndex): boolean {
  const pathing = host.readers.pathing;
  return pathing.reachable(there, groundUnder(host.map, at), movementClassOf(host, other)) || pathing.lineOfSight(at, there);
}

/**
 * `08` § Fliers, the quarry: the nearest creature (Chebyshev, any level, then lowest id) within
 * `SWOOP_RADIUS` that the predator sees (22's line of sight, the sky's included), conscious, uncaged,
 * no flier, of no hostile party, at most `SWOOP_SIZE_PERCENT` of its size; for a surface flier, on an
 * `outdoor` tile only: a roof keeps the eagle off. 0 when none.
 */
export function findQuarry(host: BrainHost, id: EntityId): EntityId {
  const at = tileOf(host, id);
  if (at < 0) return 0;
  const species = speciesOf(host, id);
  const surface = !roostsAt(host, species);
  const limit = (host.facts.sizeOf(species) * SWOOP_SIZE_PERCENT) / 100;
  let best = 0;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (const other of host.readers.spatial.inRadius(at, SWOOP_RADIUS, 'creature')) {
    if (!quarryFor(host, id, other, surface, limit)) continue;
    const d = chebyshev3(host, at, tileOf(host, other));
    if (d < bestD || (d === bestD && other < best)) {
      best = other;
      bestD = d;
    }
  }
  return best;
}

function quarryFor(host: BrainHost, id: EntityId, other: EntityId, surface: boolean, limit: number): boolean {
  if (other === id || !host.entities.alive(other)) return false;
  const creature = host.entities.get(other, C.Creature);
  if (creature === undefined || creature.bodiless === true || (creature.cagedIn ?? 0) !== 0) return false;
  if (creature.faction !== 'fortress' && creature.faction !== 'wild') return false;
  if (host.entities.get(other, C.Body)?.conscious === false || isFlier(host, other)) return false;
  // T-1623: one that has lost its nerve dives at no dwarf.
  if (host.entities.get(id, C.Wild)?.nerveLost !== undefined && isDwarf(host, other)) return false;
  if (host.facts.sizeOf(creature.species) > limit) return false;
  const to = tileOf(host, other);
  if (to < 0) return false;
  if (surface && !host.map.hasFlag(to, TileFlag.Outdoor)) return false;
  return host.readers.pathing.lineOfSight(tileOf(host, id), to);
}

/** A dive's target is still good: alive, conscious, seen, and for a surface flier still under the open sky. */
function stillQuarry(host: BrainHost, id: EntityId, target: EntityId): boolean {
  if (target === 0 || !host.entities.alive(target) || host.entities.get(target, C.Body)?.conscious === false) return false;
  const to = tileOf(host, target);
  if (to < 0) return false;
  if (!roostsAt(host, speciesOf(host, id)) && !host.map.hasFlag(to, TileFlag.Outdoor)) return false;
  return true;
}

function toIdle(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): void {
  delete w.swoopUntil;
  w.state = 'idle';
  w.stateUntil = ctx.tick + host.rng.int(IDLE_MIN_TICKS, IDLE_MAX_TICKS);
  host.movement?.stopWalking(id);
}

/** Fly on: flit or circle to a tile of its own. */
function flyOn(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): void {
  w.state = 'wander';
  w.stateUntil = ctx.tick + WANDER_TIMEOUT_TICKS;
  host.movement?.stopWalking(id);
  walk(host, ctx, id, flightTile(host, id, w));
}

/** The end of a dive: let the target go and circle again, resting `SWOOP_REST_TICKS` before the next. */
function endSwoop(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): void {
  delete w.roused;
  host.setTarget(id, 0);
  w.restUntil = ctx.tick + SWOOP_REST_TICKS;
  flyOn(host, ctx, id, w);
}

function startFlee(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, from: EntityId, until: number): void {
  delete w.swoopUntil;
  delete w.roused;
  host.setTarget(id, 0);
  ctx.emit({ type: 'CreatureFled', id, from });
  w.state = 'flee';
  w.stateUntil = until;
  host.movement?.stopWalking(id);
  walk(host, ctx, id, flightTile(host, id, w), 'flee');
}

function startLeave(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): void {
  delete w.swoopUntil;
  delete w.roused;
  host.setTarget(id, 0);
  w.state = 'leave';
  host.movement?.stopWalking(id);
  walk(host, ctx, id, edgeTile(host, id));
}

/**
 * `08` § Fliers: a cave bat startled at its roost bursts out with its colony: every sleeping timid flier
 * of the same roost flees with it, for `BAT_STARTLE_TICKS`. Returns the colony's records to write.
 */
function startleColony(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, from: EntityId): void {
  const until = ctx.tick + BAT_STARTLE_TICKS;
  startFlee(host, ctx, id, w, from, until);
  if (w.roost === undefined) return;
  for (const mate of host.entities.with(C.Wild)) {
    if (mate === id || !host.entities.alive(mate)) continue;
    const m = host.entities.get(mate, C.Wild);
    if (m === undefined || m.state !== 'sleep' || m.roost !== w.roost) continue;
    if (host.facts.temperOf(speciesOf(host, mate)) !== 'timid') continue;
    const next: Wild = { ...m };
    startFlee(host, ctx, mate, next, from, until);
    host.entities.add(mate, C.Wild, next);
  }
}

/** One think of a flier; the caller writes the returned record back. */
export function thinkFlier(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): Wild {
  const next: Wild = { ...w, lastThinkTick: ctx.tick };
  // A flier takes no meal: the hunger a kill ends is all a kill does for it (08 § Fliers).
  delete next.pendingMeal;
  delete next.mealId;
  const at = tileOf(host, id);
  if (at < 0) return next;
  const species = speciesOf(host, id);
  const temper = host.facts.temperOf(species);
  const dweller = roostsAt(host, species);
  const predator = temper === 'aggressive';
  // 08 § Habits: whatever took it from its errand, it drops what it carried.
  if (next.forage !== undefined && next.state !== 'forage') host.foraging?.giveUp(ctx, host, id, next);

  // Hurt below its flee percent: a roost flier goes home to its roost, any other leaves the map.
  if (next.state !== 'leave' && next.state !== 'flee' && woundedToFlee(host, id)) {
    if (dweller) startFlee(host, ctx, id, next, host.provokedBy(id), ctx.tick + BAT_STARTLE_TICKS);
    else startLeave(host, ctx, id, next);
    if (dweller && next.roost !== undefined) walk(host, ctx, id, next.roost, 'flee');
    return next;
  }

  switch (next.state) {
    case 'leave': {
      const walking = host.movement?.walkTarget(id) ?? -1;
      const edge = walking >= 0 && isEdgeTile(host.map, walking) ? walking : edgeTile(host, id);
      if (edge < 0 || walk(host, ctx, id, edge) === 'arrived' || isEdgeTile(host.map, at)) host.despawn(id);
      return next;
    }
    case 'flee': {
      if (ctx.tick >= next.stateUntil) {
        toIdle(host, ctx, id, next);
        return next;
      }
      // Fly on along the way (a walk is followed only while it is asked for), and on again from its end.
      const going = host.movement?.walkTarget(id) ?? -1;
      const outcome = going < 0 ? 'arrived' : walk(host, ctx, id, going, 'flee');
      if (outcome === 'arrived' || outcome === 'unreachable') walk(host, ctx, id, flightTile(host, id, next), 'flee');
      return next;
    }
    case 'attack': {
      const target = host.targetOf ? host.targetOf(id) : 0;
      if (next.swoopUntil === undefined || ctx.tick >= next.swoopUntil || !stillQuarry(host, id, target)) {
        delete next.swoopUntil;
        endSwoop(host, ctx, id, next);
      }
      return next;
    }
    case 'sleep': {
      if (temper === 'timid') {
        const fright = startledBy(host, id);
        if (fright !== 0) {
          startleColony(host, ctx, id, next, fright);
          return next;
        }
      }
      if (!isRestTime(host, species)) {
        // A roost flier wakes hungry at dusk.
        if (dweller && predator) {
          next.hungry = true;
          next.swoops = 0;
        }
        toIdle(host, ctx, id, next);
      } else if (ctx.tick >= next.stateUntil) {
        next.stateUntil = ctx.tick + SLEEP_TICKS;
      }
      return next;
    }
    default:
      break;
  }

  // Awake: idle or wander.
  if (temper === 'timid') {
    const fright = startledBy(host, id);
    if (fright !== 0) {
      startFlee(host, ctx, id, next, fright, ctx.tick + BAT_STARTLE_TICKS);
      return next;
    }
  }
  // 08 § Habits, `forage`: an errand is finished before it rests; one is begun by its waking hours.
  if (next.state === 'forage') {
    if (host.foraging?.think(host, ctx, id, next) !== true) flyOn(host, ctx, id, next);
    return next;
  }
  if (host.foraging?.start(host, ctx, id, next) === true) return next;
  if (isRestTime(host, species)) {
    delete next.swoopUntil;
    // A roost flier sleeps at its roost; any other comes down to the ground under it.
    const roost = next.roost !== undefined && host.map.validIndex(next.roost) ? next.roost : groundUnder(host.map, at);
    if (at === roost) {
      host.movement?.stopWalking(id);
      next.state = 'sleep';
      next.stateUntil = ctx.tick + SLEEP_TICKS;
      return next;
    }
    // Home to the roost; a roost that cannot be flown to is slept away from.
    next.state = 'idle';
    if (walk(host, ctx, id, roost) === 'unreachable') {
      host.movement?.stopWalking(id);
      next.state = 'sleep';
      next.stateUntil = ctx.tick + SLEEP_TICKS;
    }
    return next;
  }
  if (predator && next.hungry && ctx.tick >= (next.restUntil ?? 0)) {
    const quarry = findQuarry(host, id);
    if (quarry !== 0) {
      // A surface flier unfed after enough dives gives up on the place.
      if (!dweller && (next.swoops ?? 0) >= SWOOPS_BEFORE_LEAVING) {
        startLeave(host, ctx, id, next);
        return next;
      }
      next.state = 'attack';
      next.swoopUntil = ctx.tick + SWOOP_TICKS;
      next.swoops = (next.swoops ?? 0) + 1;
      host.movement?.stopWalking(id);
      host.setTarget(id, quarry);
      if (next.swooped !== true && host.entities.get(quarry, C.Creature)?.faction === 'fortress') {
        next.swooped = true;
        ctx.emit({ type: 'FlierSwooped', id, dwarfId: quarry, species: host.facts.idOf(species) });
      }
      return next;
    }
  }
  if (next.state === 'wander') {
    const target = host.movement?.walkTarget(id) ?? -1;
    const outcome = target < 0 || ctx.tick >= next.stateUntil ? 'arrived' : walk(host, ctx, id, target);
    if (outcome === 'pending' || outcome === 'moving') return next;
    // Arrived (or the way failed): a flitting bat may foul the floor below it.
    if (dweller && temper === 'timid' && host.rng.chance(BAT_GUANO_PERMILLE)) host.foul?.(ctx, groundUnder(host.map, at));
    toIdle(host, ctx, id, next);
    return next;
  }
  if (ctx.tick < next.stateUntil) return next;
  flyOn(host, ctx, id, next);
  return next;
}

/**
 * `08` § Fliers, struck: a flier struck awake (any outcome) by a creature: a timid one flees (the colony
 * with it, at its roost); a predator dives at the striker when it sees it, else flies off and rests.
 * Returns the record to write, or the same record when nothing changes.
 */
export function flierStruck(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, striker: EntityId): Wild {
  if (w.state === 'leave' || w.state === 'flee') return w;
  const next: Wild = { ...w };
  const temper = host.facts.temperOf(speciesOf(host, id));
  if (temper !== 'aggressive' || woundedToFlee(host, id)) {
    if (w.state === 'sleep') startleColony(host, ctx, id, next, striker);
    else startFlee(host, ctx, id, next, striker, ctx.tick + BAT_STARTLE_TICKS);
    return next;
  }
  if (w.state === 'attack' && (host.targetOf?.(id) ?? 0) === striker) return w;
  const at = tileOf(host, id);
  const to = tileOf(host, striker);
  if (at >= 0 && to >= 0 && host.readers.pathing.lineOfSight(at, to)) {
    next.state = 'attack';
    next.swoopUntil = ctx.tick + SWOOP_TICKS;
    if (host.quietRegion === true) next.roused = true;
    host.movement?.stopWalking(id);
    host.setTarget(id, striker);
    return next;
  }
  endSwoop(host, ctx, id, next);
  return next;
}

/** `08` § Fliers: a dive ends at its first blow that lands; a roost predator's bite that draws blood feeds it. */
export function flierLanded(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, drewBlood: boolean): Wild {
  if (w.state !== 'attack') return w;
  const next: Wild = { ...w };
  delete next.swoopUntil;
  if (drewBlood && roostsAt(host, speciesOf(host, id))) {
    next.hungry = false;
    delete next.swoops;
  }
  endSwoop(host, ctx, id, next);
  return next;
}

/** `08` § Fliers: a flier knocked senseless in the air falls (17's `Fell` follows). */
export function dropIfDown(host: BrainHost, ctx: TickContext, id: EntityId): void {
  const at = tileOf(host, id);
  if (at < 0 || host.map.kindAt(at) !== TileKind.Open) return;
  if (host.entities.get(id, C.Body)?.conscious !== false) return;
  host.fall?.(ctx, id);
}

/** The per-tick entry point for a flier, as `tickAnimal` is for the rest. */
export function tickFlier(host: BrainHost, ctx: TickContext, id: EntityId): void {
  const w = host.entities.get(id, C.Wild);
  if (w === undefined) return;
  dropIfDown(host, ctx, id);
  if (senseless(host, id)) return;
  const due = w.state === 'attack' && w.swoopUntil !== undefined && ctx.tick >= w.swoopUntil;
  if (due || ctx.tick >= w.lastThinkTick + thinkInterval(host, id)) host.entities.add(id, C.Wild, thinkFlier(host, ctx, id, w));
  host.movement?.moveAlongPath(id, ctx);
}

/**
 * `08` § Fliers, colonies: roost `k`'s colony, hanging in the open tile over its drop tile, for a roost of
 * cavern `tier` at schedule peril `peril`. Species in table order; each draws its count once.
 */
export function roostColony(
  host: BrainHost,
  ctx: TickContext,
  k: number,
  drop: TileIndex,
  tier: number,
  peril: number,
  spawn: (species: number, at: TileIndex) => EntityId,
): { species: number; ids: EntityId[] }[] {
  const map = host.map;
  const above = map.zOf(drop) + 1 < map.d ? map.index(map.xOf(drop), map.yOf(drop), map.zOf(drop) + 1) : -1;
  const hang = above >= 0 && map.kindAt(above) === TileKind.Open ? above : drop;
  const out: { species: number; ids: EntityId[] }[] = [];
  for (let s = 1; s <= host.facts.size; s += 1) {
    for (const colony of host.facts.row(s)?.roost ?? []) {
      if (colony.cavern !== tier) continue;
      const extra = colony.perPeril === undefined || colony.perPeril <= 0 ? 0 : Math.floor(peril / colony.perPeril);
      const count = host.rng.int(colony.count[0], colony.count[1]) + extra;
      const ids: EntityId[] = [];
      for (let n = 0; n < count; n += 1) {
        const id = spawn(s, hang);
        if (id === 0) continue;
        const w = host.entities.get(id, C.Wild);
        if (w !== undefined) {
          const resting = isRestTime(host, s);
          host.entities.add(id, C.Wild, { ...w, roost: hang, state: resting ? 'sleep' : 'idle', stateUntil: ctx.tick + (resting ? SLEEP_TICKS : IDLE_MIN_TICKS) });
        }
        ids.push(id);
      }
      if (ids.length > 0) out.push({ species: s, ids });
    }
  }
  void k;
  return out;
}

export { movementClassOf };
