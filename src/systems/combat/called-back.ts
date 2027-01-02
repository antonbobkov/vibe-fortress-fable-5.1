/**
 * 16 § Squads, *Called back* (T-1969): a soldier who bleeds to death leaves a fight when the player calls his squad back, by `off` or
 * by a post on hold elsewhere. He turns his back on his foes and goes where the wounded go; 10 walks him. Nothing of it without a call.
 */
import type { Command } from '@core/commands';
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { bedridden, bleedsOn, foeClose, roofTile, ticksToBleedOut } from '@systems/health/wounds';
import { CALLED_BACK_TICKS, CALLED_POST_TILES } from './constants';
import type { TargetManager } from './targets';

type Entities = Pick<ReaderSetLike['entities'], 'get'>;

/** The tile of the post a squad on hold is given: its `station` order's, else its station. */
function postOfSquad(squad: Squad): TileIndex | null {
  if (squad.stance !== 'hold') return null;
  const order = squad.orders.find((o) => o.kind !== 'kill');
  return order === undefined ? squad.station : order.kind === 'station' ? order.tile : null;
}

/** What a command of the player's that was taken says to a squad that fights: come back (`off`, or a post on hold), or, by any other, no more of it. */
export function hearCall(entities: EntityStore, squad: Squad, cmd: Command, targets: TargetManager, now: Tick): void {
  const order = (cmd['order'] as { kind?: string } | undefined)?.kind;
  if (cmd.type === 'SquadOrder' && (order === 'cancel' || order === 'duel')) return;
  const by = cmd.type === 'SetSquadMode' ? (cmd['mode'] === 'off' ? 'off' : null) : postOfSquad(squad) === null ? null : 'post';
  if (by === null) {
    // Who has left it already bleeds to death all the same, and goes on.
    if (squad.calledBack?.who.length) squad.calledBack.by = 'over';
    else delete squad.calledBack;
  } else if (squad.calledBack !== undefined) squad.calledBack.by = by;
  else if (squad.members.some((m) => entities.alive(m) && targets.targetOf(m) !== 0)) squad.calledBack = { by, since: now, who: [] };
}

/** Whether a dwarf has left a fight, called back, and still bleeds: 10 walks him, and foes strike at his back (§ Fleeing and morale in combat). */
export function leftFight(entities: Entities, id: EntityId): boolean {
  const squadId = entities.get(id, C.Soldier)?.squadId ?? 0;
  return squadId !== 0 && entities.get(squadId, C.Squad)?.calledBack?.who.includes(id) === true;
}

/** Where one who leaves a fight goes: his bed, or with none the hall's roof, or the post he was called to; -1 when he can walk to none of them. */
export function wayBack(readers: ReaderSetLike, id: EntityId): TileIndex {
  const { entities, map, pathing } = readers;
  const p = entities.get(id, C.Position);
  if (p === undefined) return -1;
  const from = map.index(p.x, p.y, p.z);
  const walks = (tile: TileIndex): boolean => tile >= 0 && pathing.reachable(from, tile, 'walker');
  const bedId = entities.get(id, C.Patient)?.bedId ?? 0;
  const bed = bedId === 0 || !readers.has('14') ? undefined : readers.of<BuildingsReader>('14').get(bedId);
  if (bed?.state === 'built' && walks(bed.origin)) return bed.origin === from ? -1 : bed.origin;
  const roof = roofTile(readers, id);
  if (roof >= 0 && roof !== from) return roof;
  const squad = entities.get(entities.get(id, C.Soldier)?.squadId ?? 0, C.Squad);
  const post = squad === undefined ? null : postOfSquad(squad);
  return post !== null && post !== from && walks(post) ? post : -1;
}

/** Whether a dwarf who fights would leave it, called back now with `off`: up, his wound kills him within `CALLED_BACK_TICKS`, and he has somewhere to go. */
export function wouldLeave(readers: ReaderSetLike, id: EntityId): boolean {
  const { entities } = readers;
  const body = entities.get(id, C.Body);
  const soldier = entities.get(id, C.Soldier);
  return soldier !== undefined && soldier.squadId !== 0 && soldier.duel === undefined && body?.conscious === true && !bedridden(body) && entities.has(id, C.Patient) && bleedsOn(body) &&
    ticksToBleedOut(readers, id) <= CALLED_BACK_TICKS && wayBack(readers, id) >= 0;
}

/** Whether the call reaches a member: one with a foe who would leave, and for a post the one who is not at it. */
function heeds(readers: ReaderSetLike, squad: Squad, id: EntityId, targets: TargetManager): boolean {
  const { entities, map } = readers;
  const p = entities.get(id, C.Position);
  if (targets.targetOf(id) === 0 || p === undefined) return false;
  const post = postOfSquad(squad);
  if (squad.calledBack?.by === 'post') {
    if (post === null) return false;
    const q = map.unpack(post);
    if (Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) + 2 * Math.abs(q.z - p.z) <= CALLED_POST_TILES) return false;
  }
  return wouldLeave(readers, id);
}

/** One tick of it for a squad that was called back: who leaves now, who has done with it, and whether the fight is over. */
export function stepCalledBack(ctx: TickContext, squad: Squad, targets: TargetManager): void {
  const call = squad.calledBack;
  if (call === undefined) return;
  const entities = ctx.world.entities as EntityStore;
  // With a foe at him and nowhere left to go he turns round, and fights as he did.
  const who = call.who.filter((id) => entities.alive(id) && squad.members.includes(id) && bleedsOn(entities.get(id, C.Body)) &&
    (!foeClose(ctx.readers, id) || wayBack(ctx.readers, id) >= 0));
  for (const id of call.by === 'over' ? [] : squad.members) {
    if (who.includes(id) || !entities.alive(id) || !heeds(ctx.readers, squad, id, targets)) continue;
    who.push(id);
    targets.clearTarget(id);
    const p = entities.get(id, C.Position);
    ctx.emit({ type: 'LeftTheFight', dwarfId: id, tile: p === undefined ? -1 : ctx.world.map.index(p.x, p.y, p.z) });
  }
  if (who.length === 0 && (call.by === 'over' || !squad.members.some((m) => targets.targetOf(m) !== 0))) delete squad.calledBack;
  else if (who.length !== call.who.length || who.some((id, k) => id !== call.who[k])) squad.calledBack = { ...call, who };
}
