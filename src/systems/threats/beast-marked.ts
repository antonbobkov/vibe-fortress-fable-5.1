/**
 * 18 § Great beasts, The black hound: it comes for one dwarf, named in its warning, and for nobody else. A shut door
 * between them is enough, any night: it breaks none.
 */

import { hourOf } from '@core/calendar';
import { C, type Hostile } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { strikeTile } from '@systems/combat/threats';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { checkSpotted, chebyshevDist, positionOf, type FortressTarget } from './ai';
import { goTo } from './beast-air';
import type { Beast } from './beast-aims';
import { sunset, vanish, visits } from './beast-nights';
import type { BeastState } from './beast-schedule';
import { BEAST_MARK_HOURS, BEAST_SPRING_TILES } from './constants';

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

/**
 * It goes for its dwarf wherever it can come at them, unseen until it is `BEAST_SPRING_TILES` away. False while a
 * door stands between them. With that dwarf dead, by it or not, it is gone where it stands.
 */
export function seek(b: Beast): boolean {
  const { ctx, id, H, P, visit, pos } = b;
  const dwarf = visit.marked ?? 0;
  if (!stillHere(ctx, dwarf)) {
    vanish(b, (visit.killed ?? 0) > 0 ? 'sated' : 'left');
    return true;
  }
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

