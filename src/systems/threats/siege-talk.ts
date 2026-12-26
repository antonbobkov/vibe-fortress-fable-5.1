/**
 * What is said on either side of the door while a siege that found no way in waits (T-1749):
 * `02-systems/18-threats-monsters-and-raids.md` § Siege breakers, Wrecking, Said through the door.
 *
 * Nothing here draws on a stream: which lines a siege has follows from its party's id.
 */
import { C, type Party } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { chebyshevDist, fortressTargets, positionOf } from './ai';
import { SIEGE_TALK_HEARTH_TILES, SIEGE_TALK_LINES, SIEGE_TALK_TICKS } from './constants';

/** The lines there are of each kind, in `strings.ts` (`announce.siege_talk.<how>.<n>`). */
const POOL = 5;

/** The awake dwarf nearest the fortress's hearth on its level, or 0: the raiders are talked of there, and nowhere else. */
function atHearth(ctx: TickContext): EntityId {
  const buildings = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
  const hearth = buildings?.get(buildings.hearth())?.origin;
  if (hearth === undefined) return 0;
  const map = ctx.world.map;
  let best = 0;
  let near = SIEGE_TALK_HEARTH_TILES + 1;
  for (const t of fortressTargets(ctx)) {
    if (!t.dwarf || t.z !== map.zOf(hearth) || ctx.world.entities.get(t.id, C.Brain)?.activity === 'sleep') continue;
    const d = chebyshevDist(t.tile, hearth, map);
    if (d < near) [best, near] = [t.id, d];
  }
  return best;
}

/** A siege shut out for a while: every `SIEGE_TALK_TICKS` one side has a word, in turn, the raiders first, `SIEGE_TALK_LINES` in all. */
export function siegeTalk(partyId: EntityId, P: Party, alive: readonly EntityId[], ctx: TickContext): void {
  const W = P.wreck;
  const said = W?.talk ?? 0;
  if (P.purpose !== 'siege' || W?.shutOut === undefined || said >= SIEGE_TALK_LINES || ctx.tick - W.shutOut < SIEGE_TALK_TICKS * (said + 1)) return;
  W.talk = said + 1;
  const how = said % 2 === 0 ? 'shout' : 'hearth';
  // The one before the gate shouts; the bands are out at their work.
  const out = new Set(W.bands.flatMap((band) => band.crew));
  const id = how === 'hearth' ? atHearth(ctx) : alive.find((m) => m === P.leaderId) ?? alive.find((m) => !out.has(m)) ?? 0;
  const tile: TileIndex = id === 0 ? -1 : positionOf(id, ctx);
  // Nobody to say it: the turn goes by.
  if (tile < 0) return;
  ctx.emit({ type: 'SiegeTalk', partyId, id, tile, how, line: (partyId + (said >> 1)) % POOL + 1, count: alive.length });
}
