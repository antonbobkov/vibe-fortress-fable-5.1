/**
 * 18 § Great beasts, The black hound: it comes for one dwarf, named in its warning, and for nobody else. A shut door
 * between them is enough, any night: it breaks none.
 */

import { hourOf } from '@core/calendar';
import { C, type Hostile } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Map3D } from '@core/map3d';
import { TICKS_PER_HOUR } from '@core/constants';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { classWalksTo, strikeTile } from '@systems/combat/threats';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { checkSpotted, chebyshevDist, positionOf, type FortressTarget } from './ai';
import { goTo } from './beast-air';
import type { Beast } from './beast-aims';
import { sunset, vanish, visits } from './beast-nights';
import type { BeastState } from './beast-schedule';
import { BEAST_MARK_HOURS, BEAST_SPRING_TILES } from './constants';
import { findEdgeTiles } from './parties';

/** The aim of a beast that wants one dwarf (`greatBeasts.aim`). */
export const MARKED = 'marked';

/** Whom it wants: the best hunter of the hall, and where nobody hunts, or among equals, the dwarf longest in it; 0 for a hall with no grown dwarf. */
export function markDwarf(ctx: TickContext): { id: EntityId; name: string } | null {
  if (!ctx.readers.has('10')) return null;
  const dwarves = ctx.readers.of<DwarvesReader>('10');
  const hunts = (id: EntityId): number => dwarves.skill(id, 'hunting');
  const id = [...dwarves.adults()].sort((a, b) => hunts(b) - hunts(a) || a - b)[0];
  return id === undefined ? null : { id, name: ctx.world.entities.get(id, C.Creature)?.name ?? '' };
}

/** Whether the dwarf is still there to come for. */
export function stillHere(ctx: TickContext, id: EntityId): boolean {
  const { entities } = ctx.world;
  return entities.alive(id) && !entities.has(id, C.Corpse) && entities.get(id, C.Creature)?.faction === 'fortress';
}

/** The tile it goes to for its dwarf, theirs or, for one in a doorway, the one before it, if it has a way there through no door; -1 for none. */
function wayTo(ctx: TickContext, beast: EntityId, pos: TileIndex, dwarf: EntityId): TileIndex {
  const at = positionOf(dwarf, ctx);
  return at < 0 ? -1 : strikeTile(ctx.readers, ctx.world.entities, beast, pos, at);
}

/** Hidden, it is seen as a thief is (§ Stealth); once it is, it stays seen until the next dusk. */
export function lookedAt(b: Beast, targets: readonly FortressTarget[]): void {
  const { ctx, id, H, visit, pos } = b;
  if (!H.stealthed || !checkSpotted(id, pos, ctx, targets)) return;
  comeOut(H);
  ctx.emit({ type: 'BeastSpotted', partyId: H.partyId, id, species: visit.species, tile: pos });
}

function comeOut(H: Hostile): void {
  H.stealthed = false;
  H.spotted = true;
}

/** With its dwarf dead, by it or not, it is gone for good from where it is, before it lies up for the day. */
export function dwarfGone(b: Pick<Beast, 'ctx' | 'id' | 'H' | 'P' | 'visit'>): boolean {
  const { ctx, visit } = b;
  if (visit.marked === undefined || stillHere(ctx, visit.marked)) return false;
  vanish(b, (visit.killed ?? 0) > 0 ? 'sated' : 'left');
  return true;
}

/** Each hour, before dusk brings any back: one that is away for the day, and whose dwarf has died, does not come again. */
export function markedAway(ctx: TickContext): void {
  for (const { id, P, visit } of [...visits(ctx)]) {
    const H = ctx.world.entities.get(id, C.Hostile);
    if (visit.under !== undefined && H !== undefined) dwarfGone({ ctx, id, H, P, visit });
  }
}

/**
 * It goes for its dwarf wherever it can come at them, unseen until it is `BEAST_SPRING_TILES` away. False while a
 * door stands between them.
 */
export function seek(b: Beast): boolean {
  const { ctx, id, H, P, visit, pos } = b;
  const dwarf = visit.marked ?? 0;
  const combat = ctx.world.services.combat;
  const at = wayTo(ctx, id, pos, dwarf);
  if (at < 0) {
    if (combat?.targetOf(id) === dwarf) combat.clearTarget(id);
    if (visit.engaged === undefined) H.quiet = true;
    return false;
  }
  P.goalEntity = 0;
  if (chebyshevDist(pos, at, ctx.world.map) > BEAST_SPRING_TILES || !ctx.readers.pathing.lineOfSight(pos, at)) {
    H.behaviorState = 'stalk';
    return goTo(b, at) !== 'unreachable';
  }
  comeOut(H);
  delete H.quiet;
  H.behaviorState = 'attack';
  if (combat?.targetOf(id) !== dwarf) combat?.setTarget(id, dwarf);
  return true;
}

/**
 * Each hour: `BEAST_MARK_HOURS` before every dusk it comes at, the player is told again for whom; and in the night,
 * once each time, that this dwarf is where it can come at them.
 */
export function markedHour(state: BeastState | null, ctx: TickContext): void {
  const soon = hourOf(ctx.tick) === sunset(ctx) - BEAST_MARK_HOURS;
  const say = (species: string, id: EntityId, out: boolean): void => {
    if (stillHere(ctx, id)) ctx.emit({ type: 'BeastMark', species, id, name: ctx.world.entities.get(id, C.Creature)?.name ?? '', out });
  };
  const coming = state?.coming;
  if (soon && coming?.marked !== undefined && coming.arrivalTick - ctx.tick <= BEAST_MARK_HOURS * TICKS_PER_HOUR) say(coming.species, coming.marked, false);
  for (const { id, P, visit } of [...visits(ctx)]) {
    if (visit.marked === undefined || P.state === 'retreat') continue;
    if (visit.under !== undefined) {
      if (soon) say(visit.species, visit.marked, false);
      continue;
    }
    const pos = positionOf(id, ctx);
    const out = pos >= 0 && wayTo(ctx, id, pos, visit.marked) >= 0;
    if (out && visit.markOut !== true) say(visit.species, visit.marked, true);
    if (out) visit.markOut = true;
    else delete visit.markOut;
  }
}


/**
 * `threats.markedOut()`: whether the dwarf a beast comes for is where it could come at them this moment, through no
 * door: from where it is, from where it was at sunrise, or, while it is still to come, from its edge. Null with none.
 */
export function markedOut(state: BeastState | null, readers: ReaderSetLike, world: { readonly map: Map3D; readonly entities: EntityStore }): boolean | null {
  const { map, entities } = world;
  const tileOf = (id: EntityId): TileIndex => {
    const p = entities.alive(id) ? entities.get(id, C.Position) : undefined;
    return p === undefined ? -1 : map.index(p.x, p.y, p.z);
  };
  let from: TileIndex[] = [];
  let dwarf = state?.coming?.marked;
  if (dwarf !== undefined) from = findEdgeTiles(map, state?.coming?.edge ?? 'n', map.w + map.h);
  for (const partyId of dwarf === undefined ? entities.with(C.Party) : []) {
    const P = entities.get(partyId, C.Party);
    if (P?.beast?.marked === undefined || P.state === 'gone' || P.state === 'retreat') continue;
    dwarf = P.beast.marked;
    from = [P.beast.under ?? tileOf(P.leaderId)];
  }
  const at = dwarf === undefined ? -1 : tileOf(dwarf);
  if (at < 0 || !readers.has('pathing')) return null;
  return from.some((t) => t >= 0 && classWalksTo(readers, 'large', t, at));
}
