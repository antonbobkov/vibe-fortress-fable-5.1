/**
 * 16 § Squads, one of theirs is fought: whether a foe fights one of a squad on duty, wherever that is, or has come near the
 * squad's station. 10 ends the breaks, the meals and the walk to bed of the rest of the squad by it, as for a foe inside the doors.
 */
import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { Alert, EntityId, Tick } from '@core/types';
import { COMRADE_FOE_SIZE, COMRADE_ODDS_PERCENT, INSIDE_LOOK_TICKS, RAID_QUIET_TICKS, RAID_UP_TICKS, STATION_FOE_TILES } from './constants';
import { foeAfoot, type InsideCall } from './foe-inside';
import { nearPrey } from './muster';
import { goesToKill, isSquadEffectiveActive } from './squads';
import type { TargetManager } from './targets';
import { classWalksTo, walksTo } from './threats';

/**
 * Saved while there is one, and for `RAID_QUIET_TICKS` after. `since`: when it was first called; `last`: the last look that found a
 * foe; `foes`: they, by id; `who`: those of the squad who are fought, by id; `loud`: they are too few for the foes, and who sleeps is woken.
 */
export interface SquadCall { readonly since: Tick; readonly last: Tick; readonly foes: readonly EntityId[]; readonly who: readonly EntityId[]; readonly loud: boolean }

export type SquadCalls = ReadonlyMap<EntityId, SquadCall>;
export const NO_CALLS: SquadCalls = new Map();

/** The foe has come near the station of the squad: within `STATION_FOE_TILES`, a level counting two, and it can walk there. */
function atStation(ctx: TickContext, squad: Squad, foe: EntityId): boolean {
  if (squad.station === null) return false;
  const { map, entities } = ctx.world;
  const p = entities.get(foe, C.Position);
  if (p === undefined) return false;
  const s = map.unpack(squad.station);
  return Math.max(Math.abs(p.x - s.x), Math.abs(p.y - s.y)) + 2 * Math.abs(p.z - s.z) <= STATION_FOE_TILES &&
    walksTo(ctx.readers, entities as EntityStore, foe, map.index(p.x, p.y, p.z), squad.station);
}

/** What a squad's own fight asks now, or null: nobody is fought and nobody is at its station, or they are plainly outnumbered. */
function look(ctx: TickContext, squad: Squad, afoot: readonly EntityId[], targets: TargetManager): Omit<SquadCall, 'since' | 'last'> | null {
  const entities = ctx.world.entities as EntityStore;
  const { map } = ctx.world;
  const species = ctx.registry.table<{ id: string; size: number }>('creatures');
  const here = squad.members.filter((m) => entities.alive(m) && entities.has(m, C.Position) && entities.get(m, C.Soldier)?.onDuty === true);
  const fights = (m: EntityId, foe: EntityId): boolean => (targets.targetOf(foe) === m || targets.targetOf(m) === foe) && nearPrey(entities, foe, m) && entities.get(m, C.Soldier)?.duel !== foe;
  const who = here.filter((m) => afoot.some((foe) => fights(m, foe)));
  // Whoever is by the one who is fought counts too, as for one who goes to a comrade.
  const foes = afoot.filter((foe) => who.some((m) => fights(m, foe) || nearPrey(entities, foe, m)) || atStation(ctx, squad, foe));
  if (foes.length === 0) return null;
  const worth = foes.reduce((sum, foe) => sum + Math.max(100, Math.floor(((species.byIndex(entities.get(foe, C.Creature)?.species ?? 0)?.size ?? 0) * 100) / COMRADE_FOE_SIZE)), 0);
  const fit = (id: EntityId): boolean => entities.get(id, C.Body)?.conscious !== false && goesToKill(entities, ctx.registry, id, ctx.readers);
  const comes = (id: EntityId): boolean => {
    const p = entities.get(id, C.Position);
    return p !== undefined && !entities.has(id, C.Patient) && fit(id) && foes.some((foe) => {
      const q = entities.get(foe, C.Position);
      return q !== undefined && classWalksTo(ctx.readers, 'walker', map.index(p.x, p.y, p.z), map.index(q.x, q.y, q.z));
    });
  };
  const others = entities.with(C.Soldier).filter((id) => !squad.members.includes(id) && foes.includes(targets.targetOf(id)) && nearPrey(entities, id, targets.targetOf(id)) && fit(id)).length;
  if (worth > (here.filter(comes).length + others) * COMRADE_ODDS_PERCENT) return null;
  const there = here.filter((m) => fit(m) && foes.includes(targets.targetOf(m)) && nearPrey(entities, m, targets.targetOf(m))).length + others;
  return { foes, who, loud: who.length > 0 && worth > there * 100 };
}

/**
 * One tick of the watch: a look every `INSIDE_LOOK_TICKS`, for each squad that is `active`, stands to under an alert, or has a
 * station or a kill order. Not while a raid is in view: up for a raid says who stays up then, and nobody leaves the walls for it.
 */
export function stepSquadCalls(ctx: TickContext, was: SquadCalls, targets: TargetManager, alert: Alert, raid: boolean): SquadCalls {
  if ((globalThis as { T1854_OFF?: string }).T1854_OFF === 'help') return NO_CALLS; // probe only
  if (ctx.tick % INSIDE_LOOK_TICKS !== 0) return was;
  const entities = ctx.world.entities as EntityStore;
  const squads = entities.with(C.Squad);
  if (raid || squads.length === 0) return was.size === 0 ? was : NO_CALLS;
  const afoot = [...new Set([...entities.with(C.Hostile), ...entities.with(C.Wild)])].filter((id) => foeAfoot(entities, id)).sort((a, b) => a - b);
  if (afoot.length === 0 && was.size === 0) return was;
  const now = new Map<EntityId, SquadCall>();
  for (const squadId of squads) {
    const squad = entities.get(squadId, C.Squad);
    if (squad === undefined || !isSquadEffectiveActive(squad, alert)) continue;
    if (alert === 'calm' && squad.mode === 'train' && squad.station === null && !squad.orders.some((o) => o.kind === 'kill')) continue;
    const before = was.get(squadId);
    const found = look(ctx, squad, afoot, targets);
    if (found !== null) now.set(squadId, { since: before?.since ?? ctx.tick, last: ctx.tick, ...found });
    else if (before !== undefined && ctx.tick - before.last < RAID_QUIET_TICKS) now.set(squadId, before.foes.length === 0 ? before : { ...before, foes: [], who: [], loud: false });
  }
  return now.size === 0 ? NO_CALLS : now;
}

/** What it asks of one of the squad on duty: nothing when he can walk to none of the foes. */
export function squadCall(ctx: Pick<TickContext, 'readers'>, call: SquadCall | undefined, id: EntityId, now: Tick): InsideCall {
  if (call === undefined || call.foes.length === 0) return 'none';
  const { entities, map } = ctx.readers;
  const p = entities.get(id, C.Position);
  if (p === undefined) return 'none';
  const at = map.index(p.x, p.y, p.z);
  const walks = call.foes.some((foe) => {
    const q = entities.get(foe, C.Position);
    return q !== undefined && entities.alive(foe) && classWalksTo(ctx.readers, entities.get(id, C.Motion)?.movementClass ?? 'walker', at, map.index(q.x, q.y, q.z));
  });
  if (!walks) return 'none';
  return now - call.since >= RAID_UP_TICKS ? 'turns' : call.loud ? 'near' : 'up';
}

/** For whom a soldier's squad calls him: the first of it who is fought, not himself, and the foe; `who` 0 for a foe near its station; null when it is not called. */
export function calledFor(call: SquadCall | undefined, id: EntityId, targetOf: (id: EntityId) => EntityId): { readonly who: EntityId; readonly foe: EntityId } | null {
  if (call === undefined || call.foes.length === 0) return null;
  const who = call.who.find((m) => m !== id);
  if (who === undefined) return { who: 0, foe: call.foes[0] ?? 0 };
  return { who, foe: call.foes.find((foe) => targetOf(foe) === who) ?? targetOf(who) };
}
